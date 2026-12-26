// Fartsgrense-oppslag for Veikontroll Live:
// 1. Egen Cloudflare Worker-proxy (/api/fartsgrense) hvis satt opp
// 2. Direkte mot NVDB API Les v4 (vegnett/posisjon + vegobjekttype 105)
// 3. Reserve: Overpass (OpenStreetMap maxspeed)
// Uten avhengigheter; fungerer både i nettleser (window.NvdbLimit) og Node.js (CommonJS).

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NvdbLimit = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const NVDB_POSISJON =
    "https://nvdbapiles.atlas.vegvesen.no/vegnett/api/v4/posisjon";
  const NVDB_105 =
    "https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter/105";
  const OVERPASS = "https://overpass-api.de/api/interpreter";
  const DEFAULT_CLIENT = "veikontroll-live";
  const CACHE_TTL_MS = 15 * 60 * 1000;
  const CACHE_MAX = 200;

  const memCache = new Map();

  function normalizeProxyUrl(raw) {
    if (!raw || typeof raw !== "string") return "";
    const trimmed = raw.trim().replace(/\/+$/, "");
    if (!trimmed) return "";
    try {
      const u = new URL(trimmed);
      const isLocal =
        u.protocol === "http:" &&
        (u.hostname === "localhost" || u.hostname === "127.0.0.1");
      if (u.protocol !== "https:" && !isLocal) return "";
      return u.origin + u.pathname.replace(/\/+$/, "");
    } catch {
      return "";
    }
  }

  function inNorwayBounds(lat, lon) {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= 57 &&
      lat <= 72 &&
      lon >= 3 &&
      lon <= 33
    );
  }

  function formatRoadShort(vsr) {
    const vs = vsr && vsr.vegsystem;
    if (!vs || !vs.vegkategori) return "";
    const kat = String(vs.vegkategori).toUpperCase();
    const num = vs.nummer != null ? String(vs.nummer) : "";
    if (kat === "E" && num) return "E" + num;
    if (kat === "R" && num) return "Rv " + num;
    if (kat === "F" && num) return "Fv " + num;
    if (kat === "K") return "Kommunal veg";
    if (kat === "P") return "Privat veg";
    if (kat === "S") return "Skogsbilveg";
    return (vsr && vsr.kortform) || "";
  }

  function extractSpeedValue(obj) {
    const props = (obj && obj.egenskaper) || [];
    const prop = props.find(
      (e) => e && (e.id === 2021 || e.navn === "Fartsgrense")
    );
    if (!prop || prop.verdi == null) return null;
    const val = parseInt(String(prop.verdi), 10);
    if (!Number.isFinite(val) || val < 10 || val > 130) return null;
    return val;
  }

  function dedupeCandidates(posList, maxCount) {
    const limit = maxCount || 3;
    if (!Array.isArray(posList)) return [];
    const seen = new Set();
    const out = [];
    for (const item of posList) {
      const vls = item && item.veglenkesekvens;
      if (!vls || !vls.veglenkesekvensid || !vls.kortform) continue;
      if (seen.has(vls.veglenkesekvensid)) continue;
      seen.add(vls.veglenkesekvensid);
      out.push(item);
      if (out.length >= limit) break;
    }
    return out;
  }

  function stedfestingCovers(st, vlsId, relPos, tol) {
    const eps = tol == null ? 0.002 : tol;
    if (!st || st.veglenkesekvensid !== vlsId) return false;
    if (
      typeof st.startposisjon === "number" &&
      typeof st.sluttposisjon === "number" &&
      typeof relPos === "number"
    ) {
      const lo = Math.min(st.startposisjon, st.sluttposisjon) - eps;
      const hi = Math.max(st.startposisjon, st.sluttposisjon) + eps;
      return relPos >= lo && relPos <= hi;
    }
    return true;
  }

  function pickSpeedLimit(candidates, objekter) {
    if (!Array.isArray(candidates) || !candidates.length) return null;
    const valid = (Array.isArray(objekter) ? objekter : [])
      .map((o) => ({
        obj: o,
        limit: extractSpeedValue(o),
        stedfestinger: (o && o.lokasjon && o.lokasjon.stedfestinger) || [],
      }))
      .filter((x) => x.limit != null);

    if (!valid.length) return null;

    const build = (cand, hit) => ({
      limit: hit.limit,
      road: (cand.vegsystemreferanse && cand.vegsystemreferanse.kortform) || "",
      roadShort: formatRoadShort(cand.vegsystemreferanse),
      distance:
        typeof cand.avstand === "number"
          ? Math.round(cand.avstand * 10) / 10
          : null,
      veglenkesekvens: cand.veglenkesekvens.kortform,
      source: "nvdb-105",
    });

    for (const cand of candidates) {
      const vls = cand.veglenkesekvens;
      const hit = valid.find((x) =>
        x.stedfestinger.some((st) =>
          stedfestingCovers(st, vls.veglenkesekvensid, vls.relativPosisjon)
        )
      );
      if (hit) return build(cand, hit);
    }

    for (const cand of candidates) {
      const vls = cand.veglenkesekvens;
      const hit = valid.find((x) =>
        x.stedfestinger.some(
          (st) => st && st.veglenkesekvensid === vls.veglenkesekvensid
        )
      );
      if (hit) return build(cand, hit);
    }

    return build(candidates[0], valid[0]);
  }

  async function fetchJsonWithTimeout(fetchImpl, url, headers, timeoutMs) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), timeoutMs || 8000);
    try {
      const res = await fetchImpl(url, { headers, signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally {
      clearTimeout(tm);
    }
  }

  async function lookupViaWorker(lat, lon, proxyUrl, fetchImpl, timeoutMs) {
    const url =
      proxyUrl +
      "/api/fartsgrense?lat=" +
      lat.toFixed(4) +
      "&lon=" +
      lon.toFixed(4);
    const data = await fetchJsonWithTimeout(
      fetchImpl,
      url,
      { Accept: "application/json" },
      timeoutMs || 7000
    );
    if (!data || typeof data !== "object") return null;
    if (typeof data.limit === "number" && data.limit >= 10 && data.limit <= 130) {
      return {
        limit: data.limit,
        road: data.road || "",
        roadShort: data.roadShort || "",
        distance: data.distance != null ? data.distance : null,
        veglenkesekvens: data.veglenkesekvens || "",
        source: data.source || "nvdb-105",
      };
    }
    return { limit: null, source: data.source || "nvdb-105" };
  }

  async function lookupDirectNvdb(lat, lon, fetchImpl, clientName, timeoutMs) {
    if (!inNorwayBounds(lat, lon)) {
      return { limit: null, source: "out_of_bounds" };
    }
    const headers = {
      Accept: "application/vnd.vegvesen.nvdb-v4+json",
      "X-Client": clientName || DEFAULT_CLIENT,
    };
    const posUrl =
      NVDB_POSISJON +
      "?lat=" +
      lat.toFixed(5) +
      "&lon=" +
      lon.toFixed(5) +
      "&srid=4326&maks_avstand=40&maks_antall=5&trafikantgruppe=K";
    const posList = await fetchJsonWithTimeout(
      fetchImpl,
      posUrl,
      headers,
      timeoutMs || 8000
    );
    const candidates = dedupeCandidates(posList, 3);
    if (!candidates.length) {
      return { limit: null, source: "nvdb-105" };
    }
    const vls = candidates.map((c) => c.veglenkesekvens.kortform).join(",");
    const objUrl =
      NVDB_105 +
      "?veglenkesekvens=" +
      encodeURIComponent(vls) +
      "&inkluder=egenskaper,lokasjon&srid=4326";
    const objData = await fetchJsonWithTimeout(
      fetchImpl,
      objUrl,
      headers,
      timeoutMs || 8000
    );
    const hit = pickSpeedLimit(candidates, objData && objData.objekter);
    return hit || { limit: null, source: "nvdb-105" };
  }

  async function lookupOverpass(lat, lon, proxyUrl, fetchImpl, timeoutMs) {
    const q =
      "[out:json][timeout:8];way(around:25," +
      lat.toFixed(5) +
      "," +
      lon.toFixed(5) +
      ")[highway][maxspeed];out tags;";
    const rawUrl = OVERPASS + "?data=" + encodeURIComponent(q);
    const url = proxyUrl
      ? proxyUrl + "/proxy?url=" + encodeURIComponent(rawUrl)
      : rawUrl;
    const j = await fetchJsonWithTimeout(
      fetchImpl,
      url,
      { Accept: "application/json" },
      timeoutMs || 9000
    );
    const vals = (j.elements || [])
      .map((e) => parseInt(e && e.tags && e.tags.maxspeed, 10))
      .filter((n) => Number.isFinite(n) && n >= 10 && n <= 130);
    return {
      limit: vals.length ? vals[0] : null,
      road: "",
      roadShort: "",
      source: "overpass",
    };
  }

  function cacheKey(lat, lon) {
    return lat.toFixed(4) + "," + lon.toFixed(4);
  }

  function getCached(key, now) {
    const entry = memCache.get(key);
    if (!entry) return null;
    if (now - entry.t > CACHE_TTL_MS) {
      memCache.delete(key);
      return null;
    }
    return entry.val;
  }

  function putCached(key, val, now) {
    if (memCache.size >= CACHE_MAX) {
      const oldest = memCache.keys().next().value;
      if (oldest !== undefined) memCache.delete(oldest);
    }
    memCache.set(key, { t: now, val });
  }

  function clearCache() {
    memCache.clear();
  }

  async function resolveSpeedLimit(lat, lon, opts) {
    const o = opts || {};
    const fetchImpl = o.fetchImpl || fetch;
    const proxyUrl = normalizeProxyUrl(o.proxyUrl || "");
    const clientName = o.clientName || DEFAULT_CLIENT;
    const useCache = o.useCache !== false;
    const fallbackOverpass = o.fallbackOverpass !== false;
    const now = Date.now();
    const key = cacheKey(lat, lon);

    if (useCache) {
      const hit = getCached(key, now);
      if (hit) return Object.assign({}, hit, { cached: true });
    }

    let result = null;
    let nvdbTried = false;

    // 1. Prøv egen Cloudflare Worker-proxy først (ett hurtiglagret kall)
    if (proxyUrl && !o.directOnly) {
      try {
        const w = await lookupViaWorker(
          lat,
          lon,
          proxyUrl,
          fetchImpl,
          o.timeoutMs
        );
        if (w) {
          nvdbTried = true;
          if (w.limit != null) {
            result = w;
          }
        }
      } catch {
        // Fall tilbake til direkte NVDB under
      }
    }

    // 2. Direkte mot NVDB v4 type 105 hvis proxy ikke var satt opp eller feilet
    if (!result && !nvdbTried) {
      try {
        const direct = await lookupDirectNvdb(
          lat,
          lon,
          fetchImpl,
          clientName,
          o.timeoutMs
        );
        if (direct && direct.limit != null) {
          result = direct;
        }
      } catch {
        // Fall tilbake til Overpass hvis aktivert
      }
    }

    // 3. Reserve: Overpass (f.eks. utenfor Norge eller privat veg uten NVDB 105)
    if (!result && fallbackOverpass) {
      try {
        const op = await lookupOverpass(
          lat,
          lon,
          proxyUrl && !o.directOnly ? proxyUrl : "",
          fetchImpl,
          o.timeoutMs
        );
        if (op && op.limit != null) {
          result = op;
        }
      } catch {
        // Ingen kilde svarte
      }
    }

    const finalVal = result || {
      limit: null,
      road: "",
      roadShort: "",
      source: "none",
    };

    if (useCache && finalVal.limit != null) {
      putCached(key, finalVal, now);
    }

    return finalVal;
  }

  return {
    normalizeProxyUrl,
    inNorwayBounds,
    formatRoadShort,
    extractSpeedValue,
    dedupeCandidates,
    pickSpeedLimit,
    lookupDirectNvdb,
    lookupOverpass,
    resolveSpeedLimit,
    clearCache,
  };
});
