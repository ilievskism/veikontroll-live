// Fartsgrense-oppslag mot NVDB API Les v4 (vegnett/posisjon + vegobjekttype 105).
// Dokumentasjon: https://nvdbapiles.atlas.vegvesen.no

import { USER_AGENT } from "./config.js";

export const NVDB_POSISJON_URL =
  "https://nvdbapiles.atlas.vegvesen.no/vegnett/api/v4/posisjon";
export const NVDB_105_URL =
  "https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter/105";

export function inNorwayBounds(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 57 &&
    lat <= 72 &&
    lon >= 3 &&
    lon <= 33
  );
}

export function formatRoadShort(vsr) {
  const vs = vsr && vsr.vegsystem;
  if (!vs || !vs.vegkategori) return "";
  const kat = String(vs.vegkategori).toUpperCase();
  const num = vs.nummer != null ? String(vs.nummer) : "";
  if (kat === "E" && num) return `E${num}`;
  if (kat === "R" && num) return `Rv ${num}`;
  if (kat === "F" && num) return `Fv ${num}`;
  if (kat === "K") return "Kommunal veg";
  if (kat === "P") return "Privat veg";
  if (kat === "S") return "Skogsbilveg";
  return (vsr && vsr.kortform) || "";
}

export function extractSpeedValue(obj) {
  const props = (obj && obj.egenskaper) || [];
  const prop = props.find(
    (e) => e && (e.id === 2021 || e.navn === "Fartsgrense")
  );
  if (!prop || prop.verdi == null) return null;
  const val = parseInt(String(prop.verdi), 10);
  if (!Number.isFinite(val) || val < 10 || val > 130) return null;
  return val;
}

export function dedupeCandidates(posList, maxCount = 3) {
  if (!Array.isArray(posList)) return [];
  const seen = new Set();
  const out = [];
  for (const item of posList) {
    const vls = item && item.veglenkesekvens;
    if (!vls || !vls.veglenkesekvensid || !vls.kortform) continue;
    if (seen.has(vls.veglenkesekvensid)) continue;
    seen.add(vls.veglenkesekvensid);
    out.push(item);
    if (out.length >= maxCount) break;
  }
  return out;
}

function stedfestingCovers(st, vlsId, relPos, tol = 0.002) {
  if (!st || st.veglenkesekvensid !== vlsId) return false;
  if (
    typeof st.startposisjon === "number" &&
    typeof st.sluttposisjon === "number" &&
    typeof relPos === "number"
  ) {
    const lo = Math.min(st.startposisjon, st.sluttposisjon) - tol;
    const hi = Math.max(st.startposisjon, st.sluttposisjon) + tol;
    return relPos >= lo && relPos <= hi;
  }
  return true;
}

export function pickSpeedLimit(candidates, objekter) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  const valid = (Array.isArray(objekter) ? objekter : [])
    .map((o) => ({
      obj: o,
      limit: extractSpeedValue(o),
      stedfestinger: (o && o.lokasjon && o.lokasjon.stedfestinger) || [],
    }))
    .filter((x) => x.limit != null);

  if (!valid.length) return null;

  // 1. Nøyaktig treff på nærmeste kandidat der relativPosisjon ligger i stedfestingsintervallet
  for (const cand of candidates) {
    const vls = cand.veglenkesekvens;
    const hit = valid.find((x) =>
      x.stedfestinger.some((st) =>
        stedfestingCovers(st, vls.veglenkesekvensid, vls.relativPosisjon)
      )
    );
    if (hit) {
      return {
        limit: hit.limit,
        road: (cand.vegsystemreferanse && cand.vegsystemreferanse.kortform) || "",
        roadShort: formatRoadShort(cand.vegsystemreferanse),
        distance:
          typeof cand.avstand === "number"
            ? Math.round(cand.avstand * 10) / 10
            : null,
        veglenkesekvens: vls.kortform,
        source: "nvdb-105",
      };
    }
  }

  // 2. Reserve: treff på samme veglenkesekvensid uten posisjonssjekk
  for (const cand of candidates) {
    const vls = cand.veglenkesekvens;
    const hit = valid.find((x) =>
      x.stedfestinger.some((st) => st && st.veglenkesekvensid === vls.veglenkesekvensid)
    );
    if (hit) {
      return {
        limit: hit.limit,
        road: (cand.vegsystemreferanse && cand.vegsystemreferanse.kortform) || "",
        roadShort: formatRoadShort(cand.vegsystemreferanse),
        distance:
          typeof cand.avstand === "number"
            ? Math.round(cand.avstand * 10) / 10
            : null,
        veglenkesekvens: vls.kortform,
        source: "nvdb-105",
      };
    }
  }

  // 3. Siste utvei hvis objekter mangler stedfestinger i svaret
  const firstCand = candidates[0];
  return {
    limit: valid[0].limit,
    road:
      (firstCand.vegsystemreferanse && firstCand.vegsystemreferanse.kortform) ||
      "",
    roadShort: formatRoadShort(firstCand.vegsystemreferanse),
    distance:
      typeof firstCand.avstand === "number"
        ? Math.round(firstCand.avstand * 10) / 10
        : null,
    veglenkesekvens: firstCand.veglenkesekvens.kortform,
    source: "nvdb-105",
  };
}

export async function lookupNvdbSpeedLimit(
  lat,
  lon,
  { fetchImpl = fetch, clientName = "veikontroll-live", timeoutMs = 8000 } = {}
) {
  if (!inNorwayBounds(lat, lon)) {
    return { limit: null, source: "out_of_bounds" };
  }

  const headers = {
    Accept: "application/vnd.vegvesen.nvdb-v4+json",
    "X-Client": clientName,
    "User-Agent": USER_AGENT,
  };

  const fetchJson = async (url) => {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { headers, signal: ctl.signal });
      if (!res.ok) throw new Error(`NVDB HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(tm);
    }
  };

  const posUrl =
    `${NVDB_POSISJON_URL}?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}` +
    `&srid=4326&maks_avstand=40&maks_antall=5&trafikantgruppe=K`;
  const posList = await fetchJson(posUrl);
  const candidates = dedupeCandidates(posList, 3);
  if (!candidates.length) {
    return { limit: null, source: "nvdb-105" };
  }

  const vlsParam = candidates
    .map((c) => c.veglenkesekvens.kortform)
    .join(",");
  const objUrl =
    `${NVDB_105_URL}?veglenkesekvens=${encodeURIComponent(vlsParam)}` +
    `&inkluder=egenskaper,lokasjon&srid=4326`;
  const objData = await fetchJson(objUrl);

  const hit = pickSpeedLimit(candidates, objData && objData.objekter);
  if (hit) return hit;

  const nearest = candidates[0];
  return {
    limit: null,
    road:
      (nearest.vegsystemreferanse && nearest.vegsystemreferanse.kortform) || "",
    roadShort: formatRoadShort(nearest.vegsystemreferanse),
    distance:
      typeof nearest.avstand === "number"
        ? Math.round(nearest.avstand * 10) / 10
        : null,
    veglenkesekvens: nearest.veglenkesekvens.kortform,
    source: "nvdb-105",
  };
}
