import { NVDB } from "../constants.js";
import { getJSON } from "./http.js";
import { store, esc } from "../utils.js";
import { S, setStatus } from "../state.js";
import { G } from "../map.js";
import { renderKtrl, renderSummary } from "../ui/summary.js";
/* ---------- ATK / kontrollplasser (NVDB) ---------- */
function wktPts(w) {
  if (!w) return [];
  const dim = /\bZ\b/.test(w) ? 3 : 2;
  const n = (w.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const out = [];
  for (let i = 0; i + 1 < n.length; i += dim) {
    const a = n[i],
      b = n[i + 1];
    out.push(a > 50 ? [a, b] : [b, a]);
  }
  return out;
}

const eg = (o, names) => {
  for (const n of names) {
    const e = (o.egenskaper || []).find((x) => x.navn === n);
    if (e && e.verdi != null) return String(e.verdi);
  }
  return "";
};

async function nvdbAll(type) {
  let u = NVDB + type + "?inkluder=egenskaper,geometri&srid=4326&antall=1000",
    out = [];
  for (let i = 0; i < 15 && u; i++) {
    const j = await getJSON(u, 40000);
    const o = j.objekter || [];
    out = out.concat(o);
    if (o.length < 1000 || !j.metadata || !j.metadata.neste) break;
    u = j.metadata.neste.href;
  }
  return out;
}

async function loadNvdb(force) {
  const c = store.get("nvdb", null);
  if (c && !force && Date.now() - c.t < 3 * 86400e3) {
    S.atk = c.atk;
    S.satk = c.satk;
    S.kp = c.kp;
    setStatus("nvdb", "ok", "ATK");
    drawNvdb();
    return;
  }
  setStatus("nvdb", "load", "ATK");
  try {
    const [a, s, k] = await Promise.all([
      nvdbAll(162),
      nvdbAll(823),
      nvdbAll(44).catch(() => []),
    ]);
    S.atk = a
      .map((o) => {
        const p = wktPts(o.geometri && o.geometri.wkt)[0];
        return (
          p && {
            lat: p[0],
            lon: p[1],
            name: eg(o, ["Navn"]) || "ATK-punkt",
            dir: eg(o, ["Kontollretning", "Kontrollretning"]),
            typ: eg(o, ["Fartsmåler, type"]),
          }
        );
      })
      .filter(Boolean);
    S.satk = s
      .map((o) => ({
        name: eg(o, ["Navn"]) || "Streknings-ATK",
        pts: wktPts(o.geometri && o.geometri.wkt),
      }))
      .filter((x) => x.pts.length > 1);
    S.kp = k
      .map((o) => {
        const p = wktPts(o.geometri && o.geometri.wkt);
        if (!p.length) return null;
        const lat = p.reduce((s, x) => s + x[0], 0) / p.length,
          lon = p.reduce((s, x) => s + x[1], 0) / p.length;
        return {
          lat,
          lon,
          name: eg(o, ["Navn"]) || "",
          typ: eg(o, ["Type"]) || "Kontrollplass",
        };
      })
      .filter(Boolean);
    store.set("nvdb", { t: Date.now(), atk: S.atk, satk: S.satk, kp: S.kp });
    setStatus("nvdb", "ok", "ATK");
    drawNvdb();
  } catch (e) {
    setStatus("nvdb", "err", "ATK");
  }
}

function drawNvdb() {
  G.atk.clearLayers();
  G.kp.clearLayers();
  for (const s of S.satk)
    G.atk.line(
      s.pts,
      { color: "#ff4d5e", weight: 5, opacity: 0.75 },
      `<b>Streknings-ATK</b><br>${esc(s.name)}<br>Gjennomsnittsfart måles på hele strekningen.`,
    );
  for (const a of S.atk)
    G.atk.pt(
      a.lat,
      a.lon,
      {
        radius: 6,
        color: "#fff",
        weight: 1.5,
        fillColor: "#ff4d5e",
        fillOpacity: 1,
      },
      `<b>Fotoboks (ATK)</b><br>${esc(a.name)}${a.dir ? "<br>Kontrollretning: " + esc(a.dir) : ""}`,
    );
  for (const k of S.kp)
    G.kp.pt(
      k.lat,
      k.lon,
      {
        radius: 6,
        color: "#fff",
        weight: 1.5,
        fillColor: "#b26bff",
        fillOpacity: 1,
      },
      `<b>${esc(k.typ)}</b>${k.name ? "<br>" + esc(k.name) : ""}<br>Statens vegvesen bruker plassen til kjøretøy-/tungbilkontroll.`,
    );
  G.atk.flush();
  G.kp.flush();
  renderKtrl();
  renderSummary();
}

export { loadNvdb, nvdbAll, wktPts, eg };
