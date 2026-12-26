// Tillatte oppstrømsverter, hurtiglagertider (sekunder) og påkrevde headere.
// Ingen hemmeligheter her – bare offentlige, åpne datakilder.

export const DEFAULT_ALLOWED_ORIGINS = [
  "https://ilievskism.github.io",
  "capacitor://localhost",
];

export const USER_AGENT =
  "VeikontrollLive/1.0 (+https://github.com/ilievskism/veikontroll-live)";

export const ALLOWED_HOSTS = {
  "api.politiloggen.politiet.no": {
    methods: ["GET"],
    ttl: () => 45,
    swr: 30,
    headers: () => ({ Accept: "application/json" }),
  },
  "ogckart-sn1.atlas.vegvesen.no": {
    methods: ["GET"],
    ttl: (url) => (/CctvSimple/i.test(url.search) ? 300 : 60),
    swr: 60,
    headers: () => ({ Accept: "application/json" }),
  },
  "nvdbapiles.atlas.vegvesen.no": {
    methods: ["GET"],
    ttl: (url) =>
      /\/posisjon$|\/vegobjekter\/105\b/.test(url.pathname) ? 86400 : 21600,
    swr: 3600,
    headers: (env) => ({
      "X-Client": (env && env.NVDB_CLIENT) || "veikontroll-live",
      Accept: "application/vnd.vegvesen.nvdb-v4+json",
    }),
  },
  "ws.geonorge.no": {
    methods: ["GET"],
    ttl: () => 604800,
    swr: 86400,
    headers: () => ({ Accept: "application/json" }),
  },
  "api.met.no": {
    methods: ["GET"],
    ttl: () => 300,
    swr: 120,
    headers: () => ({ Accept: "application/json" }),
  },
  "api.rainviewer.com": {
    methods: ["GET"],
    ttl: () => 180,
    swr: 60,
    headers: () => ({ Accept: "application/json" }),
  },
  "api.entur.io": {
    methods: ["GET", "POST"],
    ttl: () => 0,
    swr: 0,
    headers: () => ({
      "ET-Client-Name": "ilievskism-veikontrolllive",
      Accept: "application/json",
    }),
  },
  "opendata.adsb.fi": {
    methods: ["GET"],
    ttl: () => 8,
    swr: 5,
    headers: () => ({ Accept: "application/json" }),
  },
  "api.airplanes.live": {
    methods: ["GET"],
    ttl: () => 8,
    swr: 5,
    headers: () => ({ Accept: "application/json" }),
  },
  "overpass-api.de": {
    methods: ["GET"],
    ttl: () => 3600,
    swr: 300,
    headers: () => ({ Accept: "application/json" }),
  },
};

export function resolveCorsOrigin(origin, env) {
  if (!origin) return "*";
  const configured =
    env && env.ALLOWED_ORIGINS
      ? String(env.ALLOWED_ORIGINS)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : DEFAULT_ALLOWED_ORIGINS;
  if (configured.includes("*") || configured.includes(origin)) return origin;
  // Tillat lokal utvikling i nettleser
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return null;
}

export function corsHeaders(origin, env) {
  const allow = resolveCorsOrigin(origin, env);
  const h = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, X-Client",
    "Access-Control-Expose-Headers": "X-Proxy-Cache, X-Proxy-Source",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (allow) h["Access-Control-Allow-Origin"] = allow;
  return h;
}

export function sanitizeTargetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { error: "Mangler url-parameter", status: 400 };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { error: "Ugyldig URL", status: 400 };
  }
  if (parsed.protocol !== "https:") {
    return { error: "Bare HTTPS-adresser er tillatt", status: 400 };
  }
  if (parsed.username || parsed.password || parsed.port) {
    return { error: "Ugyldig mål-URL", status: 400 };
  }
  const host = parsed.hostname.toLowerCase();
  const rule = ALLOWED_HOSTS[host];
  if (!rule) {
    return { error: `Vert ikke tillatt: ${host}`, status: 403 };
  }
  return { url: parsed, host, rule };
}

export function buildCacheKeyUrl(targetUrl, proxyOrigin) {
  const clean = new URL(targetUrl.toString());
  clean.searchParams.delete("_t");
  clean.searchParams.delete("_");
  const sorted = [...clean.searchParams.entries()].sort((a, b) =>
    a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])
  );
  clean.search = "";
  for (const [k, v] of sorted) clean.searchParams.append(k, v);
  const key = new URL("/__cache/proxy", proxyOrigin);
  key.searchParams.set("u", clean.toString());
  return key.toString();
}
