import { jfetch } from "./http.js";
import { layerOn } from "../ui/layers.js";
import { map } from "../map.js";
import { setStatus } from "../state.js";
import { VEH } from "../map-live.js";
import { dist, esc, ago } from "../utils.js";
import { bearing } from "../drive.js";
/* ---- kollektiv live (Entur) ---- */
const ENTUR = "https://api.entur.io/realtime/v2/vehicles/graphql";

const MODE_NO = {
  bus: "Buss",
  coach: "Ekspressbuss",
  tram: "Trikk",
  rail: "Tog",
  metro: "T-bane",
  water: "Båt",
  ferry: "Ferje",
  air: "Fly",
  unknown: "Kjøretøy",
};

let vehFull = true,
  vehBusy = false,
  vehNote = "";

async function entur(q) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await jfetch(ENTUR, {
      method: "POST",
      signal: ctl.signal,
      headers: {
        "Content-Type": "application/json",
        "ET-Client-Name": "ilievskism-veikontrolllive",
      },
      body: JSON.stringify({ query: q }),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    if (j.errors && !j.data) throw new Error(j.errors[0].message);
    return j;
  } finally {
    clearTimeout(tm);
  }
}

async function loadVeh() {
  if (!layerOn("veh") || vehBusy || document.hidden) return;
  if (map.getZoom() < 9) {
    vehNote = "Zoom inn for å se kollektivtrafikk";
    setStatus("veh", "load", "Kollektiv: zoom inn");
    return;
  }
  vehBusy = true;
  const b = map.getBounds();
  const bb = `boundingBox:{minLat:${b.getSouth().toFixed(4)},minLon:${b.getWest().toFixed(4)},maxLat:${b.getNorth().toFixed(4)},maxLon:${b.getEast().toFixed(4)}}`;
  const full = `{vehicles(${bb},maxDataAge:"PT5M"){vehicleId mode bearing delay lastUpdated destinationName location{latitude longitude} line{publicCode lineName} codespace{codespaceId}}}`;
  const mini = `{vehicles(${bb}){vehicleId bearing lastUpdated location{latitude longitude} line{publicCode lineName}}}`;
  try {
    let j;
    try {
      j = await entur(vehFull ? full : mini);
    } catch (e) {
      if (!vehFull) throw e;
      vehFull = false;
      j = await entur(mini);
    }
    if (j.errors && vehFull) {
      vehFull = false;
      j = await entur(mini);
    }
    const now = Date.now(),
      seen = new Set();
    for (const v of (j.data && j.data.vehicles) || []) {
      if (!v.location) continue;
      const id = v.vehicleId;
      seen.add(id);
      const pos = [v.location.latitude, v.location.longitude],
        old = VEH.get(id);
      const cur = old
        ? (() => {
            const k = Math.min(
              1,
              (now - old.t0) / Math.max(1, old.t1 - old.t0),
            );
            return [
              old.a[0] + (old.b[0] - old.a[0]) * k,
              old.a[1] + (old.b[1] - old.a[1]) * k,
            ];
          })()
        : pos;
      let brg = v.bearing;
      if (
        (brg == null || brg === 0) &&
        old &&
        dist(cur[0], cur[1], pos[0], pos[1]) > 0.005
      )
        brg = bearing(cur[0], cur[1], pos[0], pos[1]);
      VEH.set(id, {
        id,
        a: cur,
        b: pos,
        t0: now,
        t1: now + 11000,
        brg: brg ?? (old && old.brg) ?? 0,
        mode: String(v.mode || (old && old.mode) || "bus").toLowerCase(),
        code: (v.line && v.line.publicCode) || "",
        name: (v.line && v.line.lineName) || "",
        dest: v.destinationName || "",
        delay: v.delay,
        upd: v.lastUpdated,
        op: (v.codespace && v.codespace.codespaceId) || "",
      });
    }
    for (const id of [...VEH.keys()]) if (!seen.has(id)) VEH.delete(id);
    vehNote = "";
    setStatus("veh", "ok", "Kollektiv " + VEH.size);
  } catch (e) {
    setStatus("veh", "err", "Kollektiv");
  } finally {
    vehBusy = false;
  }
}

function vehPopup(id) {
  const v = VEH.get(id);
  if (!v) return "";
  const d = v.delay != null ? Math.round(v.delay / 60) : null;
  return `<b>${esc(MODE_NO[v.mode] || "Kjøretøy")} ${esc(v.code)}</b>${v.dest ? " → " + esc(v.dest) : ""}<br>${esc(v.name)}<br>
  <span style="color:#8d99a5">${d == null ? "" : d > 0 ? d + " min forsinket · " : d < 0 ? Math.abs(d) + " min før tiden · " : "I rute · "}${v.op ? esc(v.op) + " · " : ""}oppdatert ${esc(ago(v.upd))}</span>`;
}

export { loadVeh, vehPopup };
