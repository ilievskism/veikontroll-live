// Cloudflare Worker-proxy med hurtiglager for Veikontroll Live.
// Endepunkter:
//   GET  /health
//   GET  /api/fartsgrense?lat=59.9139&lon=10.7522
//   GET|POST /proxy?url=https://...  (også /?url=https://...)

import {
  ALLOWED_HOSTS,
  USER_AGENT,
  buildCacheKeyUrl,
  corsHeaders,
  resolveCorsOrigin,
  sanitizeTargetUrl,
} from "./config.js";
import { lookupNvdbSpeedLimit } from "./nvdb.js";

function jsonResponse(data, status, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

function getDefaultCache() {
  return typeof caches !== "undefined" && caches && caches.default
    ? caches.default
    : null;
}

export function createHandler({ fetchImpl = fetch, cacheOverride } = {}) {
  return async function handleRequest(request, env = {}, ctx = null) {
    const reqUrl = new URL(request.url);
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, env);

    // Avvis ukjente nettleser-origins tidlig så ingen andre sider kan misbruke proxyen
    if (origin && !resolveCorsOrigin(origin, env)) {
      return jsonResponse({ error: "Origin ikke tillatt" }, 403, {
        Vary: "Origin",
      });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const cache =
      cacheOverride !== undefined ? cacheOverride : getDefaultCache();
    const waitUntil =
      ctx && typeof ctx.waitUntil === "function"
        ? (p) => ctx.waitUntil(p)
        : () => {};

    // 1. Helsesjekk
    if (reqUrl.pathname === "/health") {
      return jsonResponse(
        {
          ok: true,
          service: "veikontroll-proxy",
          hosts: Object.keys(ALLOWED_HOSTS),
        },
        200,
        {
          ...cors,
          "Cache-Control": "no-store",
        }
      );
    }

    // 2. Kombinert og hurtiglagret fartsgrense fra NVDB type 105
    if (reqUrl.pathname === "/api/fartsgrense") {
      if (request.method !== "GET") {
        return jsonResponse({ error: "Bare GET er tillatt" }, 405, cors);
      }
      const lat = Number(reqUrl.searchParams.get("lat"));
      const lon = Number(reqUrl.searchParams.get("lon"));
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return jsonResponse(
          { error: "Ugyldige koordinater (lat og lon kreves)" },
          400,
          cors
        );
      }

      // Rund av til ~11 m rutenett (4 desimaler) for høy treffrate i hurtiglageret
      const rLat = Math.round(lat * 1e4) / 1e4;
      const rLon = Math.round(lon * 1e4) / 1e4;
      const cacheKey = new Request(
        `${reqUrl.origin}/__cache/fartsgrense?lat=${rLat.toFixed(4)}&lon=${rLon.toFixed(4)}`,
        { method: "GET" }
      );

      if (cache) {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const hit = new Response(cached.body, cached);
          for (const [k, v] of Object.entries(cors)) hit.headers.set(k, v);
          hit.headers.set("X-Proxy-Cache", "HIT");
          return hit;
        }
      }

      try {
        const result = await lookupNvdbSpeedLimit(rLat, rLon, {
          fetchImpl,
          clientName: (env && env.NVDB_CLIENT) || "veikontroll-live",
        });
        const ttl = result.limit != null ? 86400 : 3600;
        const headers = {
          ...cors,
          "Cache-Control": `public, max-age=${ttl}, stale-while-revalidate=3600`,
          "X-Proxy-Cache": "MISS",
          "X-Proxy-Source": result.source || "nvdb-105",
        };
        const resp = jsonResponse(result, 200, headers);
        if (cache) {
          waitUntil(cache.put(cacheKey, resp.clone()));
        }
        return resp;
      } catch (err) {
        return jsonResponse(
          {
            error: "Klarte ikke å hente fartsgrense fra NVDB",
            detail: String((err && err.message) || err),
          },
          502,
          { ...cors, "Cache-Control": "no-store" }
        );
      }
    }

    // 3. Generell proxy med allowlist og hurtiglager (/proxy?url=... eller /?url=...)
    if (reqUrl.pathname === "/proxy" || reqUrl.pathname === "/") {
      const rawTarget = reqUrl.searchParams.get("url");
      if (!rawTarget && reqUrl.pathname === "/") {
        return jsonResponse(
          {
            service: "veikontroll-proxy",
            endpoints: [
              "/health",
              "/api/fartsgrense?lat=59.9139&lon=10.7522",
              "/proxy?url=https://...",
            ],
          },
          200,
          { ...cors, "Cache-Control": "no-store" }
        );
      }

      const check = sanitizeTargetUrl(rawTarget);
      if (check.error) {
        return jsonResponse({ error: check.error }, check.status, cors);
      }

      const { url: targetUrl, host, rule } = check;
      if (!rule.methods.includes(request.method)) {
        return jsonResponse(
          { error: `Metode ${request.method} er ikke tillatt for ${host}` },
          405,
          cors
        );
      }

      const ttl = request.method === "GET" ? rule.ttl(targetUrl) : 0;
      const cacheKey =
        cache && ttl > 0
          ? new Request(buildCacheKeyUrl(targetUrl, reqUrl.origin), {
              method: "GET",
            })
          : null;

      if (cacheKey) {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const hit = new Response(cached.body, cached);
          for (const [k, v] of Object.entries(cors)) hit.headers.set(k, v);
          hit.headers.set("X-Proxy-Cache", "HIT");
          return hit;
        }
      }

      const upstreamHeaders = new Headers({
        "User-Agent": USER_AGENT,
        ...(rule.headers ? rule.headers(env) : {}),
      });
      if (request.method === "POST") {
        const ct = request.headers.get("Content-Type");
        if (ct) upstreamHeaders.set("Content-Type", ct);
      }

      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 20000);
      let upstream;
      try {
        upstream = await fetchImpl(targetUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: request.method === "POST" ? await request.arrayBuffer() : undefined,
          signal: ctl.signal,
        });
      } catch (err) {
        const isTimeout = err && err.name === "AbortError";
        return jsonResponse(
          {
            error: isTimeout
              ? "Tidsavbrudd mot datakilden"
              : "Klarte ikke å nå datakilden",
            host,
          },
          isTimeout ? 504 : 502,
          { ...cors, "Cache-Control": "no-store" }
        );
      } finally {
        clearTimeout(tm);
      }

      const outHeaders = new Headers(cors);
      const ct = upstream.headers.get("Content-Type");
      if (ct) outHeaders.set("Content-Type", ct);
      const etag = upstream.headers.get("ETag");
      if (etag) outHeaders.set("ETag", etag);
      const lm = upstream.headers.get("Last-Modified");
      if (lm) outHeaders.set("Last-Modified", lm);

      if (upstream.status === 200 && ttl > 0) {
        outHeaders.set(
          "Cache-Control",
          `public, max-age=${ttl}, stale-while-revalidate=${rule.swr || 0}`
        );
        outHeaders.set("X-Proxy-Cache", "MISS");
      } else {
        outHeaders.set("Cache-Control", "no-store");
        outHeaders.set("X-Proxy-Cache", "BYPASS");
      }
      outHeaders.set("X-Proxy-Source", host);

      const resp = new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: outHeaders,
      });

      if (cacheKey && upstream.status === 200) {
        waitUntil(cache.put(cacheKey, resp.clone()));
      }
      return resp;
    }

    return jsonResponse({ error: "Ukjent endepunkt" }, 404, cors);
  };
}

export default {
  fetch: createHandler(),
};
