import { layerOn } from "../ui/layers.js";
import { map } from "../map.js";
import { dist, esc } from "../utils.js";
import { jfetch } from "./http.js";
import { FLY } from "../map-live.js";
import { setStatus } from "../state.js";
/* ---- fly live (adsb.fi, reserve airplanes.live) ---- */
let flyBusy = false;

async function loadFly() {
  if (!layerOn("fly") || flyBusy || document.hidden) return;
  flyBusy = true;
  const c = map.getCenter(),
    b = map.getBounds();
  const nm = Math.max(
    20,
    Math.min(
      250,
      Math.round(dist(c.lat, c.lng, b.getNorth(), b.getEast()) / 1.852),
    ),
  );
  const urls = [
    `https://opendata.adsb.fi/api/v3/lat/${c.lat.toFixed(3)}/lon/${c.lng.toFixed(3)}/dist/${nm}`,
    `https://api.airplanes.live/v2/point/${c.lat.toFixed(3)}/${c.lng.toFixed(3)}/${nm}`,
  ];
  try {
    let j = null,
      err;
    for (const u of urls) {
      try {
        const ctl = new AbortController();
        const tm = setTimeout(() => ctl.abort(), 12000);
        const r = await jfetch(u, { signal: ctl.signal });
        clearTimeout(tm);
        if (!r.ok) throw new Error("HTTP " + r.status);
        j = await r.json();
        break;
      } catch (e) {
        err = e;
      }
    }
    if (!j) throw err;
    const now = Date.now(),
      seen = new Set();
    for (const a of j.ac || j.aircraft || []) {
      if (a.lat == null || a.lon == null) continue;
      seen.add(a.hex);
      const gnd = a.alt_baro === "ground" || a.ground === true;
      FLY.set(a.hex, {
        hex: a.hex,
        lat: a.lat,
        lon: a.lon,
        t: now,
        trk: a.track ?? a.true_heading ?? 0,
        gs: a.gs || 0,
        gnd,
        alt: gnd ? 0 : +a.alt_baro || +a.alt_geom || 0,
        cs: (a.flight || "").trim(),
        reg: a.r || "",
        type: a.t || "",
        desc: a.desc || "",
        sq: a.squawk || "",
      });
    }
    for (const id of [...FLY.keys()]) if (!seen.has(id)) FLY.delete(id);
    setStatus("fly", "ok", "Fly " + FLY.size);
  } catch (e) {
    setStatus("fly", "err", "Fly");
  } finally {
    flyBusy = false;
  }
}

function flyPopup(id) {
  const p = FLY.get(id);
  if (!p) return "";
  return `<b>${esc(p.cs || p.reg || p.hex)}</b>${p.type ? " · " + esc(p.type) : ""}<br>${p.desc ? esc(p.desc) + "<br>" : ""}
  ${p.gnd ? "På bakken" : "Høyde " + Math.round(p.alt * 0.3048).toLocaleString("no-NO") + " m · " + Math.round(p.gs * 1.852) + " km/t"}${p.reg ? "<br>Reg. " + esc(p.reg) : ""}
  <br><span style="color:#8d99a5">Data: <a href="https://adsb.fi" target="_blank" rel="noopener">adsb.fi</a></span>`;
}

export { loadFly, flyPopup };
