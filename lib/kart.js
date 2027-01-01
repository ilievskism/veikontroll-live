/* Veikontroll-kart: vektorstil, PMTiles for Norge, reserver og nedlasting uten nett.
   Lastes etter maplibre-gl.js, pmtiles.js og basemaps.js. */
(function (global) {
  const OFM_TILES = "https://tiles.openfreemap.org/planet";
  const OFM_ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data fra <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const PMT_ATTR = '<a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const KVA = '© <a href="https://www.kartverket.no/">Kartverket</a>';
  const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const DEM_ATTR = 'Terreng © <a href="https://mapterhorn.com/attribution">Mapterhorn</a> (Kartverket, Copernicus)';
  const GLYPHS = "https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf";
  const SPRITE = "https://protomaps.github.io/basemaps-assets/sprites/v4/dark";
  const CACHE = "vkl-kart-v2";
  const NAME = ["coalesce", ["get", "name:nb"], ["get", "name:no"], ["get", "name"], ["get", "name:latin"], ["get", "name_en"]];

  const BASES = {
    "Mørkt vektorkart": "b-vector",
    "PMTiles Norge (oversikt)": "b-pmtiles",
    "Mørkt kart (Kartverket)": "b-dark",
    "Lyst kart (Kartverket)": "b-light",
    "Farger (Kartverket)": "b-color",
    "OpenStreetMap": "b-osm"
  };

  let protocolReady = false;

  function norwayUrl() {
    return new URL("maps/norway.pmtiles", location.href).href;
  }

  function kv(layer) {
    return "https://cache.kartverket.no/v1/service?layer=" + layer + "&style=default&tilematrixset=webmercator&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}";
  }

  function vis(on) {
    return { visibility: on ? "visible" : "none" };
  }

  function flavor() {
    const dark = global.basemaps.namedFlavor("dark");
    return Object.assign({}, dark, {
      background: "#0c0f12",
      earth: "#14191e",
      park_a: "#152018",
      park_b: "#173024",
      hospital: "#1c1a1c",
      industrial: "#1a1e22",
      school: "#1c1b1a",
      wood_a: "#132018",
      wood_b: "#15241c",
      pedestrian: "#1a1f24",
      scrub_a: "#16201a",
      scrub_b: "#17241c",
      glacier: "#1c242c",
      sand: "#1c1e1a",
      beach: "#1e2220",
      aerodrome: "#161b20",
      runway: "#2a333c",
      water: "#0a2230",
      zoo: "#16201a",
      military: "#1a1c1e",
      buildings: "#1b2025",
      other: "#2a333c",
      minor_service: "#2c3640",
      minor_a: "#3a4652",
      minor_b: "#4a5866",
      link: "#4a5866",
      major: "#6d7f90",
      highway: "#c4a35a",
      railway: "#3a4550",
      boundaries: "#5b6b7a",
      bridges_minor: "#4a5866",
      bridges_major: "#6d7f90",
      bridges_highway: "#c4a35a",
      roads_label_minor: "#9aa8b5",
      roads_label_minor_halo: "#0c0f12",
      roads_label_major: "#d5dde4",
      roads_label_major_halo: "#0c0f12",
      ocean_label: "#7aa0b8",
      subplace_label: "#9aa8b5",
      subplace_label_halo: "#0c0f12",
      city_label: "#e8edf1",
      city_label_halo: "#0c0f12",
      state_label: "#8d99a5",
      state_label_halo: "#0c0f12",
      country_label: "#8d99a5",
      regular: "Noto Sans Regular",
      bold: "Noto Sans Medium",
      italic: "Noto Sans Italic"
    });
  }

  function ofmLayers(on) {
    const layout = vis(on);
    const line = (id, extra) => Object.assign({
      id, type: "line", source: "ofm", "source-layer": "transportation",
      layout: Object.assign({ "line-cap": "round", "line-join": "round" }, layout)
    }, extra);
    return [
      { id: "ofm-landcover", type: "fill", source: "ofm", "source-layer": "landcover", layout,
        filter: ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false],
        paint: { "fill-color": ["match", ["get", "class"], "wood", "#15241c", "grass", "#173024", "ice", "#1c242c", "#14191e"], "fill-opacity": 0.85 } },
      { id: "ofm-park", type: "fill", source: "ofm", "source-layer": "park", layout,
        paint: { "fill-color": "#173024", "fill-opacity": 0.7 } },
      { id: "ofm-water", type: "fill", source: "ofm", "source-layer": "water", layout,
        filter: ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false],
        paint: { "fill-color": "#0a2230" } },
      { id: "ofm-waterway", type: "line", source: "ofm", "source-layer": "waterway", layout,
        paint: { "line-color": "#0a2230", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.6, 14, 2] } },
      { id: "ofm-building", type: "fill", source: "ofm", "source-layer": "building", minzoom: 13, layout,
        paint: { "fill-color": "#1b2025", "fill-outline-color": "#2e3740" } },
      line("ofm-path", { minzoom: 13, filter: ["==", ["get", "class"], "path"],
        paint: { "line-color": "#2a333c", "line-dasharray": [1.4, 1.2], "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.6, 18, 2] } }),
      line("ofm-minor", { minzoom: 11, filter: ["match", ["get", "class"], ["minor", "service", "track"], true, false],
        paint: { "line-color": "#3a4652", "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 12, 0.6, 16, 3.2, 18, 8] } }),
      line("ofm-major-casing", { minzoom: 8, filter: ["match", ["get", "class"], ["primary", "secondary", "tertiary", "trunk"], true, false],
        paint: { "line-color": "#0c0f12", "line-width": ["interpolate", ["exponential", 1.3], ["zoom"], 8, 1.4, 14, 6, 18, 14] } }),
      line("ofm-major", { minzoom: 6, filter: ["match", ["get", "class"], ["primary", "secondary", "tertiary", "trunk"], true, false],
        paint: { "line-color": "#7d90a0", "line-width": ["interpolate", ["exponential", 1.3], ["zoom"], 6, 0.6, 10, 1.8, 14, 4.2, 18, 11] } }),
      line("ofm-motorway-casing", { minzoom: 5, filter: ["==", ["get", "class"], "motorway"],
        paint: { "line-color": "#3a2e14", "line-width": ["interpolate", ["exponential", 1.35], ["zoom"], 5, 1.2, 10, 3.4, 14, 8, 18, 18] } }),
      line("ofm-motorway", { minzoom: 5, filter: ["==", ["get", "class"], "motorway"],
        paint: { "line-color": "#d4b46a", "line-width": ["interpolate", ["exponential", 1.35], ["zoom"], 5, 0.7, 10, 2.2, 14, 5.5, 18, 14] } }),
      line("ofm-rail", { minzoom: 10, "source-layer": "transportation", filter: ["==", ["get", "class"], "rail"],
        paint: { "line-color": "#3a4550", "line-dasharray": [2, 1.4], "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 16, 2] } }),
      { id: "ofm-boundary", type: "line", source: "ofm", "source-layer": "boundary", layout,
        filter: ["<=", ["get", "admin_level"], 4],
        paint: { "line-color": "#5b6b7a", "line-dasharray": [2, 2], "line-width": 0.8 } },
      { id: "ofm-road-name", type: "symbol", source: "ofm", "source-layer": "transportation_name", minzoom: 12, layout: Object.assign({
          "symbol-placement": "line", "text-field": NAME, "text-font": ["Noto Sans Regular"], "text-size": 11, "text-max-angle": 30
        }, layout),
        paint: { "text-color": "#c5d0d8", "text-halo-color": "#0c0f12", "text-halo-width": 1.2 } },
      { id: "ofm-water-name", type: "symbol", source: "ofm", "source-layer": "water_name", layout: Object.assign({
          "text-field": NAME, "text-font": ["Noto Sans Italic"], "text-size": 12
        }, layout),
        paint: { "text-color": "#7aa0b8", "text-halo-color": "#0a2230", "text-halo-width": 1 } },
      { id: "ofm-place", type: "symbol", source: "ofm", "source-layer": "place", layout: Object.assign({
          "text-field": NAME, "text-font": ["Noto Sans Medium"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 4, 11, 8, 14, 12, 16],
          "text-max-width": 8
        }, layout),
        filter: ["match", ["get", "class"], ["city", "town", "village", "suburb", "hamlet"], true, false],
        paint: { "text-color": "#e8edf1", "text-halo-color": "#0c0f12", "text-halo-width": 1.4 } }
    ];
  }

  function pmtilesLayers(on) {
    if (!global.basemaps) return [];
    return global.basemaps.layers("norge", flavor(), { lang: "no" }).map(layer => {
      const copy = Object.assign({}, layer, { id: "pm-" + layer.id, layout: Object.assign({}, layer.layout || {}, vis(on)) });
      return copy;
    });
  }

  function rasterLayers(base) {
    return [
      { id: "b-dark", type: "raster", source: "kv", layout: vis(base === "b-dark"),
        paint: { "raster-brightness-min": 0.92, "raster-brightness-max": 0.06, "raster-hue-rotate": 180, "raster-contrast": -0.05 } },
      { id: "b-light", type: "raster", source: "kv", layout: vis(base === "b-light") },
      { id: "b-color", type: "raster", source: "kvc", layout: vis(base === "b-color") },
      { id: "b-osm", type: "raster", source: "osm", layout: vis(base === "b-osm") }
    ];
  }

  function mapStyle(base) {
    const vectorOn = base === "b-vector";
    const pmOn = base === "b-pmtiles";
    return {
      version: 8,
      glyphs: GLYPHS,
      sprite: SPRITE,
      sources: {
        ofm: { type: "vector", url: OFM_TILES, attribution: OFM_ATTR },
        norge: { type: "vector", url: "pmtiles://" + norwayUrl(), attribution: PMT_ATTR },
        kv: { type: "raster", tiles: [kv("topograatone")], tileSize: 256, maxzoom: 18, attribution: KVA },
        kvc: { type: "raster", tiles: [kv("topo")], tileSize: 256, maxzoom: 18, attribution: KVA },
        osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19, attribution: OSM_ATTR },
        dem: { type: "raster-dem", url: "https://tiles.mapterhorn.com/tilejson.json", encoding: "terrarium", tileSize: 512, attribution: DEM_ATTR },
        dem2: { type: "raster-dem", url: "https://tiles.mapterhorn.com/tilejson.json", encoding: "terrarium", tileSize: 512 }
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#0c0f12" } },
        { id: "ofm-earth", type: "background", layout: vis(vectorOn), paint: { "background-color": "#14191e" } }
      ].concat(ofmLayers(vectorOn), pmtilesLayers(pmOn), rasterLayers(base), [
        { id: "hill", type: "hillshade", source: "dem2", layout: { visibility: "none" },
          paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#000", "hillshade-highlight-color": "#fff" } }
      ])
    };
  }

  function layerIds(map, prefix) {
    const style = map.getStyle();
    if (!style || !style.layers) return [];
    return style.layers.map(l => l.id).filter(id => id.indexOf(prefix) === 0);
  }

  function setVisible(map, ids, on) {
    for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  }

  function applyBase(map, base) {
    setVisible(map, ["ofm-earth"].concat(layerIds(map, "ofm-")), base === "b-vector");
    setVisible(map, layerIds(map, "pm-"), base === "b-pmtiles");
    for (const id of ["b-dark", "b-light", "b-color", "b-osm"]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", id === base ? "visible" : "none");
    }
  }

  function registerProtocol() {
    if (protocolReady || !global.pmtiles || !global.maplibregl) return;
    const protocol = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
    protocolReady = true;
  }

  function defaultBase() {
    return "Mørkt vektorkart";
  }

  function normalizeBase(name) {
    if (name === "PMTiles Norge (uten nett)") return "PMTiles Norge (oversikt)";
    return name;
  }

  function isVector(name) {
    const id = BASES[name];
    return id === "b-vector" || id === "b-pmtiles";
  }

  async function cacheNorwayPmtiles(onProgress) {
    const url = norwayUrl();
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      if (onProgress) onProgress(1, 1);
      return { ok: true, cached: true, bytes: Number(hit.headers.get("content-length") || 0) };
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error("Kunne ikke hente norgeskartet (" + res.status + ")");
    const total = Number(res.headers.get("content-length") || 0);
    if (!res.body || !total) {
      await cache.put(url, res.clone());
      if (onProgress) onProgress(1, 1);
      return { ok: true, cached: false, bytes: total };
    }
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const step = await reader.read();
      if (step.done) break;
      chunks.push(step.value);
      got += step.value.byteLength;
      if (onProgress) onProgress(got, total);
    }
    const blob = new Blob(chunks, { type: "application/octet-stream" });
    await cache.put(url, new Response(blob, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(blob.size) } }));
    return { ok: true, cached: false, bytes: blob.size };
  }

  async function norwayCacheStatus() {
    if (!global.caches) return { cached: false, bytes: 0 };
    const hit = await caches.open(CACHE).then(c => c.match(norwayUrl()));
    if (!hit) return { cached: false, bytes: 0 };
    const header = Number(hit.headers.get("content-length") || 0);
    if (header) return { cached: true, bytes: header };
    const blob = await hit.blob();
    return { cached: true, bytes: blob.size };
  }

  function tileXY(lon, lat, z) {
    const n = 2 ** z;
    const x = Math.floor((lon + 180) / 360 * n);
    const latRad = lat * Math.PI / 180;
    const y = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);
    return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
  }

  async function downloadArea(bounds, onProgress) {
    /* OpenFreeMap: maks 3000 fliser og 50 MB per nedlasting, startet av brukeren. */
    const ofm = await fetch(OFM_TILES).then(r => r.json());
    const tmpl = (ofm.tiles && ofm.tiles[0]) || "";
    if (!tmpl) throw new Error("Fant ikke kartfliser");
    const west = bounds.getWest(), south = bounds.getSouth(), east = bounds.getEast(), north = bounds.getNorth();
    const jobs = [];
    for (let z = 8; z <= 14; z++) {
      const a = tileXY(west, north, z), b = tileXY(east, south, z);
      for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) jobs.push([z, x, y]);
    }
    if (jobs.length > 3000) throw new Error("Området er for stort. Zoom inn eller velg mindre radius, og prøv igjen.");
    const cache = await caches.open(CACHE);
    let done = 0, bytes = 0, aborted = false, abortError = null;
    async function worker() {
      while (jobs.length && !aborted) {
        const job = jobs.shift();
        if (!job) return;
        const url = tmpl.replace("{z}", job[0]).replace("{x}", job[1]).replace("{y}", job[2]);
        const cached = await cache.match(url);
        if (!cached) {
          const res = await fetch(url);
          if (res.ok) {
            const blob = await res.blob();
            bytes += blob.size;
            if (bytes > 50 * 1024 * 1024) {
              aborted = true;
              abortError = new Error("Nedlastingen ble over 50 MB. Velg et mindre område.");
              return;
            }
            await cache.put(url, new Response(blob, { headers: { "Content-Type": res.headers.get("content-type") || "application/vnd.mapbox-vector-tile", "Content-Length": String(blob.size) } }));
          }
        }
        done++;
        if (onProgress) onProgress(done, done + jobs.length);
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (abortError) throw abortError;
    return { tiles: done, bytes };
  }

  global.VKMap = {
    BASES, mapStyle, applyBase, registerProtocol, defaultBase, normalizeBase, isVector,
    cacheNorwayPmtiles, norwayCacheStatus, downloadArea, norwayUrl
  };
})(window);
