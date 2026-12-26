// Bare kart brukeren selv har lastet ned, ligger i hurtiglageret.
// Vanlig kartvisning går rett på nett. Live-data caches aldri.
const MAP_CACHE = "vkl-kart-v2";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith("vkl-kart-") && k !== MAP_CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

function assetKind(url) {
  const path = url.pathname;
  if (path.endsWith("/maps/norway.pmtiles") || path.endsWith("norway.pmtiles")) return "pmtiles";
  if (url.hostname === "tiles.openfreemap.org" && (path === "/planet" || path.endsWith(".json"))) return "tilejson";
  if (url.hostname === "tiles.mapterhorn.com" && path.endsWith("tilejson.json")) return "tilejson";
  if (url.hostname === "tiles.openfreemap.org" && path.endsWith(".pbf")) return "tile";
  if (url.hostname === "protomaps.github.io") return "font";
  return "";
}

let pmtilesBlob = null;
let pmtilesBlobUrl = "";

async function slicePmtiles(cached, request, url) {
  if (!pmtilesBlob || pmtilesBlobUrl !== url) {
    pmtilesBlob = await cached.blob();
    pmtilesBlobUrl = url;
  }
  const range = request.headers.get("range") || request.headers.get("Range");
  if (!range) return new Response(pmtilesBlob, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(pmtilesBlob.size), "Accept-Ranges": "bytes" } });
  const m = /bytes=(\d+)-(\d+)?/.exec(range);
  if (!m) return new Response(pmtilesBlob, { status: 200 });
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : pmtilesBlob.size - 1;
  const slice = pmtilesBlob.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(slice.size),
      "Content-Range": "bytes " + start + "-" + end + "/" + pmtilesBlob.size,
      "Accept-Ranges": "bytes"
    }
  });
}

async function networkFirst(request, cache) {
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  const kind = assetKind(url);
  if (!kind) return;
  event.respondWith((async () => {
    const cache = await caches.open(MAP_CACHE);
    if (kind === "pmtiles") {
      const cached = await cache.match(url.href);
      if (cached) return slicePmtiles(cached, req, url.href);
      return fetch(req);
    }
    if (kind === "tilejson" || kind === "font") return networkFirst(req, cache);
    const cached = await cache.match(req);
    if (cached) return cached;
    return fetch(req);
  })());
});
