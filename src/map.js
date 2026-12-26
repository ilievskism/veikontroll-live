import { store, toRad, $, dist } from "./utils.js";
import { showCam } from "./data/cameras.js";
import { S } from "./state.js";
import { alertBox } from "./ui/navigation.js";
import { addVehicleLayers } from "./map-live.js";
import { applyLayerPrefs } from "./ui/layers.js";
/* ---------- kart (MapLibre GL: 2D/3D, Kartverket, terreng) ---------- */
const KV = (layer) =>
  "https://cache.kartverket.no/v1/service?layer=" +
  layer +
  "&style=default&tilematrixset=webmercator&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}";

const KVA = '© <a href="https://www.kartverket.no/">Kartverket</a>';

const BASES = {
  "Mørkt kart (Kartverket)": "b-dark",
  "Lyst kart (Kartverket)": "b-light",
  "Farger (Kartverket)": "b-color",
  OpenStreetMap: "b-osm",
};

let baseName = store.get("base", "Mørkt kart (Kartverket)");

function mapStyle(base) {
  return {
    version: 8,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: {
      kv: {
        type: "raster",
        tiles: [KV("topograatone")],
        tileSize: 256,
        maxzoom: 18,
        attribution: KVA,
      },
      kvc: {
        type: "raster",
        tiles: [KV("topo")],
        tileSize: 256,
        maxzoom: 18,
        attribution: KVA,
      },
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
      dem: {
        type: "raster-dem",
        url: "https://tiles.mapterhorn.com/tilejson.json",
        encoding: "terrarium",
        tileSize: 512,
        attribution:
          'Terreng © <a href="https://mapterhorn.com/attribution">Mapterhorn</a> (Kartverket, Copernicus)',
      },
      dem2: {
        type: "raster-dem",
        url: "https://tiles.mapterhorn.com/tilejson.json",
        encoding: "terrarium",
        tileSize: 512,
      },
    },
    layers: [
      {
        id: "bg",
        type: "background",
        paint: { "background-color": "#0c0f12" },
      },
      {
        id: "b-dark",
        type: "raster",
        source: "kv",
        layout: { visibility: base === "b-dark" ? "visible" : "none" },
        paint: {
          "raster-brightness-min": 0.92,
          "raster-brightness-max": 0.06,
          "raster-hue-rotate": 180,
          "raster-contrast": -0.05,
        },
      },
      {
        id: "b-light",
        type: "raster",
        source: "kv",
        layout: { visibility: base === "b-light" ? "visible" : "none" },
      },
      {
        id: "b-color",
        type: "raster",
        source: "kvc",
        layout: { visibility: base === "b-color" ? "visible" : "none" },
      },
      {
        id: "b-osm",
        type: "raster",
        source: "osm",
        layout: { visibility: base === "b-osm" ? "visible" : "none" },
      },
      {
        id: "hill",
        type: "hillshade",
        source: "dem2",
        layout: { visibility: "none" },
        paint: {
          "hillshade-exaggeration": 0.35,
          "hillshade-shadow-color": "#000",
          "hillshade-highlight-color": "#fff",
        },
      },
    ],
  };
}

let map;

const ll = (lat, lon) => [lon, lat];

const setView = (p, z, m) =>
  (m || map).jumpTo({ center: ll(p[0], p[1]), zoom: z });

function setBase(name) {
  if (!BASES[name]) return;
  baseName = name;
  store.set("base", name);
  for (const id of Object.values(BASES))
    if (map.getLayer(id))
      map.setLayoutProperty(
        id,
        "visibility",
        id === BASES[name] ? "visible" : "none",
      );
}

/* Punkt- og linjegrupper (erstatter Leaflet-lagene). Hver gruppe er én GeoJSON-kilde. */
class Grp {
  constructor(m, id, before) {
    this.m = m;
    this.id = id;
    this.f = [];
    this.pop = [];
    this.vis = true;
    this.before = before;
  }
  clearLayers() {
    this.f = [];
    this.pop = [];
    return this;
  }
  pt(lat, lon, o, h) {
    if (lat == null || lon == null || isNaN(lat) || isNaN(lon)) return this;
    o = o || {};
    const i = this.pop.length;
    this.pop.push(h);
    this.f.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [+lon, +lat] },
      properties: {
        i,
        r: o.radius || 6,
        c: o.color || "#fff",
        w: o.weight ?? 1.5,
        f: o.fillColor || "#3d8bff",
        o: o.fillOpacity ?? 1,
      },
    });
    return this;
  }
  line(pts, o, h) {
    o = o || {};
    const i = this.pop.length;
    this.pop.push(h);
    this.f.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: pts.map((p) => [p[1], p[0]]),
      },
      properties: {
        i,
        c: o.color || "#fff",
        w: o.weight || 3,
        op: o.opacity ?? 1,
        d: o.dash ? 1 : 0,
      },
    });
    return this;
  }
  poly(rings, o, h) {
    o = o || {};
    const i = this.pop.length;
    this.pop.push(h);
    this.f.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: rings },
      properties: { i, c: o.color || "#fff", fo: o.fillOpacity ?? 0.2 },
    });
    return this;
  }
  init() {
    const m = this.m,
      id = this.id;
    if (m.getSource(id)) return;
    m.addSource(id, {
      type: "geojson",
      data: { type: "FeatureCollection", features: this.f },
    });
    m.addLayer(
      {
        id: id + "-p",
        type: "fill",
        source: id,
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": ["get", "c"], "fill-opacity": ["get", "fo"] },
      },
      this.before,
    );
    m.addLayer(
      {
        id: id + "-po",
        type: "line",
        source: id,
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: {
          "line-color": ["get", "c"],
          "line-width": 1.5,
          "line-opacity": 0.8,
        },
      },
      this.before,
    );
    m.addLayer(
      {
        id: id + "-l",
        type: "line",
        source: id,
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "c"],
          "line-width": ["get", "w"],
          "line-opacity": ["get", "op"],
        },
      },
      this.before,
    );
    m.addLayer(
      {
        id: id + "-c",
        type: "circle",
        source: id,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": ["get", "r"],
          "circle-color": ["get", "f"],
          "circle-opacity": ["get", "o"],
          "circle-stroke-color": ["get", "c"],
          "circle-stroke-width": ["get", "w"],
          "circle-pitch-alignment": "viewport",
        },
      },
      this.before,
    );
    this.setVisible(this.vis);
  }
  handle(f, lngLat) {
    const h = this.pop[f.properties.i];
    if (h != null) openPopup(this.m, lngLat, typeof h === "function" ? h() : h);
  }
  flush() {
    const s = this.m.getSource(this.id);
    if (s) s.setData({ type: "FeatureCollection", features: this.f });
    return this;
  }
  setVisible(v) {
    this.vis = v;
    for (const l of ["-p", "-po", "-l", "-c"])
      if (this.m.getLayer(this.id + l))
        this.m.setLayoutProperty(
          this.id + l,
          "visibility",
          v ? "visible" : "none",
        );
  }
}

const popups = new Set();

export function closePopups() {
  for (const popup of popups) popup.remove();
}

function openPopup(m, lngLat, html) {
  const p = new maplibregl.Popup({ maxWidth: "280px", closeButton: true })
    .setLngLat(lngLat)
    .setHTML(html)
    .addTo(m);
  popups.add(p);
  p.on("close", () => popups.delete(p));
  const a = p.getElement().querySelector("[data-cam]");
  if (a)
    a.onclick = (ev) => {
      ev.preventDefault();
      showCam(a.dataset.cam);
    };
  return p;
}

const G = {};

let mapReady;

let radiusCircle = null;

function circleRing(c, km) {
  const pts = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * 2 * Math.PI;
    pts.push([
      c[0] + (km / 111.32) * Math.cos(a),
      c[1] + (km / (111.32 * Math.cos(toRad(c[0])))) * Math.sin(a),
    ]);
  }
  return pts;
}

function drawCenter() {
  G.ring.clearLayers();
  radiusCircle = null;
  if (S.radius > 0) {
    radiusCircle = circleRing(S.center, S.radius);
    G.ring.line(radiusCircle, { color: "#2fd4e0", weight: 1.2, opacity: 0.55 });
  }
  G.ring.flush();
  G.me.clearLayers();
  if (S.gps)
    G.me.pt(
      S.gps[0],
      S.gps[1],
      { radius: 8, color: "#fff", weight: 3, fillColor: "#3d8bff" },
      "Du er her",
    );
  G.me.flush();
}

function fitRadius() {
  if (!radiusCircle) return;
  let s = 90,
    n = -90,
    w = 180,
    e = -180;
  for (const p of radiusCircle) {
    s = Math.min(s, p[0]);
    n = Math.max(n, p[0]);
    w = Math.min(w, p[1]);
    e = Math.max(e, p[1]);
  }
  map.fitBounds(
    [
      [w, s],
      [e, n],
    ],
    { padding: 20, duration: 0 },
  );
}

/* 3D-terreng */
function set3D(on, quiet) {
  store.set("3d", on);
  $("btn3d").classList.toggle("on", on);
  $("btn3d").setAttribute("aria-pressed", String(on));
  try {
    if (on) {
      map.setTerrain({ source: "dem", exaggeration: 1.5 });
      map.setLayoutProperty("hill", "visibility", "visible");
      if (!quiet || map.getPitch() < 20)
        map.easeTo({ pitch: 62, duration: quiet ? 0 : 900 });
    } else {
      map.setTerrain(null);
      map.setLayoutProperty("hill", "visibility", "none");
      map.easeTo({ pitch: 0, bearing: 0, duration: quiet ? 0 : 700 });
    }
  } catch (e) {}
}

const inRange = (lat, lon) =>
  S.radius === 0 || dist(S.center[0], S.center[1], lat, lon) <= S.radius;

const dC = (lat, lon) => dist(S.center[0], S.center[1], lat, lon);

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initMap() {
  if (!BASES[baseName]) baseName = "Mørkt kart (Kartverket)";
  map = new maplibregl.Map({
    container: "map",
    style: mapStyle(BASES[baseName]),
    center: [S.center[1], S.center[0]],
    zoom: 10,
    maxPitch: 75,
    attributionControl: { compact: true },
  });

  map.addControl(
    new maplibregl.NavigationControl({ visualizePitch: true }),
    "bottom-left",
  );

  map.addControl(
    new maplibregl.ScaleControl({ unit: "metric" }),
    "bottom-left",
  );

  map.touchZoomRotate.enableRotation();

  /* reserve: hvis Kartverket ikke svarer, bytt automatisk til OpenStreetMap */
  {
    let bad = 0,
      ok = 0;
    map.on("sourcedata", (e) => {
      if (e.sourceId === "kv" && e.tile) ok++;
    });
    map.on("error", (e) => {
      if (
        e.sourceId === "kv" &&
        !ok &&
        ++bad >= 6 &&
        baseName !== "OpenStreetMap"
      ) {
        setBase("OpenStreetMap");
        alertBox("Kartverket svarte ikke – bytter til OpenStreetMap.");
      }
    });
  }

  for (const k of [
    "alert",
    "pass",
    "bom",
    "ring",
    "vei",
    "cam",
    "atk",
    "kp",
    "pol",
    "tip",
    "me",
  ])
    G[k] = new Grp(map, "g-" + k);
  mapReady = new Promise((r) => map.on("load", r));

  mapReady.then(() => {
    for (const k in G) {
      G[k].init();
      G[k].flush();
    }
    addVehicleLayers();
    applyLayerPrefs();
    if (store.get("3d", false)) set3D(true, true);
  });
}

export {
  dC,
  setView,
  drawCenter,
  fitRadius,
  map,
  ll,
  G,
  inRange,
  mapStyle,
  Grp,
  BASES,
  baseName,
  setBase,
  set3D,
  openPopup,
  mapReady,
};
