import { map, G, openPopup } from "./map.js";
import { layerOn } from "./ui/layers.js";
import { toRad } from "./utils.js";
import { vehPopup } from "./data/vehicles.js";
import { flyPopup } from "./data/aircraft.js";
import { tab } from "./ui/navigation.js";
/* ---- ikoner tegnes på canvas (pil med retning) ---- */
const MODE_COL = {
  bus: "#ff7a1a",
  coach: "#e0a21a",
  tram: "#b05cff",
  rail: "#2f8bff",
  metro: "#ff3d7f",
  water: "#19c2c2",
  ferry: "#19c2c2",
  air: "#d0d6dd",
  unknown: "#c9d1d8",
};

function arrowIcon(col, size) {
  const s = size || 44,
    c = document.createElement("canvas");
  c.width = c.height = s;
  const x = c.getContext("2d"),
    m = s / 2;
  x.beginPath();
  x.moveTo(m, 3);
  x.lineTo(m + s * 0.17, s * 0.3);
  x.lineTo(m - s * 0.17, s * 0.3);
  x.closePath();
  x.fillStyle = col;
  x.fill();
  x.beginPath();
  x.arc(m, m, s * 0.27, 0, 7);
  x.fillStyle = col;
  x.fill();
  x.lineWidth = s * 0.07;
  x.strokeStyle = "#0c0f12";
  x.stroke();
  return x.getImageData(0, 0, s, s);
}

function planeIcon(col) {
  const s = 48,
    c = document.createElement("canvas");
  c.width = c.height = s;
  const x = c.getContext("2d");
  x.translate(s / 2, s / 2);
  x.fillStyle = col;
  x.strokeStyle = "#0c0f12";
  x.lineWidth = 2;
  x.beginPath();
  const P = [
    [0, -21],
    [3, -15],
    [3, -5],
    [19, 4],
    [19, 8],
    [3, 3],
    [3, 13],
    [8, 17],
    [8, 20],
    [0, 18],
    [-8, 20],
    [-8, 17],
    [-3, 13],
    [-3, 3],
    [-19, 8],
    [-19, 4],
    [-3, -5],
    [-3, -15],
  ];
  P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])));
  x.closePath();
  x.stroke();
  x.fill();
  return x.getImageData(0, 0, s, s);
}

function addVehicleLayers() {
  for (const [k, c] of Object.entries(MODE_COL))
    if (!map.hasImage("v-" + k))
      map.addImage("v-" + k, arrowIcon(c), { pixelRatio: 2 });
  for (const [k, c] of [
    ["low", "#7ee08a"],
    ["mid", "#ffd24d"],
    ["high", "#d0d6dd"],
    ["gnd", "#7d8790"],
  ])
    if (!map.hasImage("p-" + k))
      map.addImage("p-" + k, planeIcon(c), { pixelRatio: 2 });
  const empty = { type: "FeatureCollection", features: [] };
  if (!map.getSource("radar-src")) 0;
  map.addSource("veh", { type: "geojson", data: empty });
  map.addSource("fly", { type: "geojson", data: empty });
  map.addLayer({
    id: "veh-i",
    type: "symbol",
    source: "veh",
    layout: {
      "icon-image": ["concat", "v-", ["get", "m"]],
      "icon-rotate": ["get", "b"],
      "icon-rotation-alignment": "map",
      "icon-allow-overlap": true,
      "icon-size": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        0.55,
        13,
        0.9,
        16,
        1.1,
      ],
    },
  });
  map.addLayer({
    id: "veh-t",
    type: "symbol",
    source: "veh",
    minzoom: 12.5,
    layout: {
      "text-field": ["get", "l"],
      "text-font": ["Open Sans Semibold"],
      "text-size": 11,
      "text-offset": [0, 1.5],
      "text-allow-overlap": false,
    },
    paint: {
      "text-color": "#fff",
      "text-halo-color": "#0c0f12",
      "text-halo-width": 1.5,
    },
  });
  map.addLayer({
    id: "fly-i",
    type: "symbol",
    source: "fly",
    layout: {
      "icon-image": ["get", "ic"],
      "icon-rotate": ["get", "b"],
      "icon-rotation-alignment": "map",
      "icon-allow-overlap": true,
      "icon-size": [
        "interpolate",
        ["linear"],
        ["zoom"],
        5,
        0.6,
        10,
        0.9,
        14,
        1.2,
      ],
    },
  });
  map.addLayer({
    id: "fly-t",
    type: "symbol",
    source: "fly",
    minzoom: 8,
    layout: {
      "text-field": ["get", "l"],
      "text-font": ["Open Sans Semibold"],
      "text-size": 11,
      "text-offset": [0, 1.7],
    },
    paint: {
      "text-color": "#fff",
      "text-halo-color": "#0c0f12",
      "text-halo-width": 1.5,
    },
  });
}

/* ---- glidende bevegelse: posisjonen tegnes mellom to oppdateringer ---- */
const VEH = new Map(),
  FLY = new Map();

function animStep() {
  const now = Date.now();
  if (layerOn("veh") && map.getSource("veh")) {
    const fs = [];
    for (const v of VEH.values()) {
      const k = Math.min(1, (now - v.t0) / Math.max(1, v.t1 - v.t0));
      const lat = v.a[0] + (v.b[0] - v.a[0]) * k,
        lon = v.a[1] + (v.b[1] - v.a[1]) * k;
      fs.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lon, lat] },
        properties: {
          id: v.id,
          m: MODE_COL[v.mode] ? v.mode : "unknown",
          b: v.brg || 0,
          l: v.code || "",
        },
      });
    }
    map.getSource("veh").setData({ type: "FeatureCollection", features: fs });
  }
  if (layerOn("fly") && map.getSource("fly")) {
    const fs = [];
    for (const p of FLY.values()) {
      const dt = Math.min(40, (now - p.t) / 1000);
      let lat = p.lat,
        lon = p.lon;
      if (!p.gnd && p.gs > 40) {
        const d = p.gs * 0.000514444 * dt;
        lat += (d / 111.32) * Math.cos(toRad(p.trk));
        lon += (d / (111.32 * Math.cos(toRad(lat)))) * Math.sin(toRad(p.trk));
      }
      fs.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lon, lat] },
        properties: {
          id: p.hex,
          b: p.trk || 0,
          ic: p.gnd
            ? "p-gnd"
            : p.alt < 10000
              ? "p-low"
              : p.alt < 25000
                ? "p-mid"
                : "p-high",
          l: p.cs || p.reg || "",
        },
      });
    }
    map.getSource("fly").setData({ type: "FeatureCollection", features: fs });
  }
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initMapLive() {
  /* ett klikk-punkt for alt på kartet */
  map.on("click", (e) => {
    const box = [
      [e.point.x - 10, e.point.y - 10],
      [e.point.x + 10, e.point.y + 10],
    ];
    const ids = [];
    for (const k in G)
      for (const l of ["-c", "-l", "-p"])
        if (map.getLayer(G[k].id + l)) ids.push(G[k].id + l);
    for (const id of ["veh-i", "fly-i"]) if (map.getLayer(id)) ids.push(id);
    const f = map.queryRenderedFeatures(box, { layers: ids })[0];
    if (!f) return;
    if (f.layer.id === "veh-i")
      return openPopup(map, e.lngLat, vehPopup(f.properties.id));
    if (f.layer.id === "fly-i")
      return openPopup(map, e.lngLat, flyPopup(f.properties.id));
    const k = f.layer.id.replace(/^g-/, "").replace(/-(c|l|p)$/, "");
    if (G[k]) G[k].handle(f, e.lngLat);
  });

  setInterval(() => {
    if (!document.hidden && tab === "kart") animStep();
  }, 120);
}

export { addVehicleLayers, VEH, FLY };
