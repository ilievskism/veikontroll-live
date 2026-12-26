import { layerOn } from "../ui/layers.js";
import { D } from "../drive.js";
import { setStatus, S } from "../state.js";
import { getJSON } from "./http.js";
import { G, map } from "../map.js";
import { esc, fmtDate, clock } from "../utils.js";

const AW_COL = { yellow: "#ffd400", orange: "#ff8a00", red: "#e8251a" };

async function loadAlerts() {
  if (!layerOn("alert") && !D.on) return;
  setStatus("alert", "load", "Farevarsel");
  try {
    const j = await getJSON(
      "https://api.met.no/weatherapi/metalerts/2.0/current.json?lang=no",
      25000,
    );
    S.alerts = (j.features || [])
      .filter((f) => f.geometry)
      .map((f) => {
        const p = f.properties || {};
        const lvl = String(
          p.riskMatrixColor || p.awareness_level || "",
        ).toLowerCase();
        const col = /red|rødt|3;/.test(lvl)
          ? "red"
          : /orange|oransje|2;\s*orange/.test(lvl)
            ? "orange"
            : "yellow";
        return {
          geom: f.geometry,
          col,
          title: p.title || p.eventAwarenessName || "Farevarsel",
          desc: p.description || "",
          instr: p.instruction || "",
          cons: p.consequences || "",
          area: p.area || "",
          end:
            p.eventEndingTime ||
            (f.when && f.when.interval && f.when.interval[1]) ||
            "",
          event: p.event || "",
        };
      });
    drawAlerts();
    setStatus("alert", "ok", "Farevarsel");
  } catch (e) {
    setStatus("alert", "err", "Farevarsel");
  }
}

function polysOf(g) {
  return g.type === "Polygon"
    ? [g.coordinates]
    : g.type === "MultiPolygon"
      ? g.coordinates
      : [];
}

function drawAlerts() {
  G.alert.clearLayers();
  for (const a of S.alerts)
    for (const rings of polysOf(a.geom))
      G.alert.poly(
        rings,
        { color: AW_COL[a.col], fillOpacity: a.col === "yellow" ? 0.12 : 0.2 },
        () =>
          `<b>${esc(a.title)}</b><br>${esc(a.area)}<br><br>${esc(a.desc)}${a.cons ? "<br><br><b>Konsekvenser:</b> " + esc(a.cons) : ""}${a.instr ? "<br><br><b>Råd:</b> " + esc(a.instr) : ""}${a.end ? `<br><br><span style="color:#8d99a5">Gjelder til ${esc(fmtDate(a.end))}</span>` : ""}`,
      );
  G.alert.flush();
}

function inRing(pt, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0],
      yi = r[i][1],
      xj = r[j][0],
      yj = r[j][1];
    if (
      yi > pt[1] !== yj > pt[1] &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi
    )
      ins = !ins;
  }
  return ins;
}

function alertsAt(lat, lon) {
  return S.alerts.filter((a) =>
    polysOf(a.geom).some(
      (rings) =>
        inRing([lon, lat], rings[0]) &&
        !rings.slice(1).some((h) => inRing([lon, lat], h)),
    ),
  );
}

/* ---- nedbørsradar (RainViewer) ---- */
let radarAt = 0;

async function loadRadar() {
  if (!layerOn("radar")) return;
  try {
    const j = await getJSON(
      "https://api.rainviewer.com/public/weather-maps.json",
      15000,
    );
    const fr = ((j.radar && j.radar.past) || []).slice(-1)[0];
    if (!fr) return;
    const url = j.host + fr.path + "/256/{z}/{x}/{y}/2/1_1.png";
    if (map.getLayer("radar")) map.removeLayer("radar");
    if (map.getSource("radar-src")) map.removeSource("radar-src");
    map.addSource("radar-src", {
      type: "raster",
      tiles: [url],
      tileSize: 256,
      maxzoom: 7,
      attribution:
        'Radar © <a href="https://www.rainviewer.com">RainViewer</a>',
    });
    map.addLayer(
      {
        id: "radar",
        type: "raster",
        source: "radar-src",
        layout: { visibility: !D.on && layerOn("radar") ? "visible" : "none" },
        paint: { "raster-opacity": 0.6 },
      },
      "g-alert-p",
    );
    radarAt = fr.time * 1000;
    setStatus("radar", "ok", "Radar " + clock(radarAt));
  } catch (e) {
    setStatus("radar", "err", "Radar");
  }
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initDataWeather() {
  /* ---- farevarsler fra MET ---- */
  S.alerts = [];
}

export { alertsAt, loadAlerts, loadRadar };
