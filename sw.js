// Kartfliser og norgeskartet kan ligge i hurtiglager. Live-data går alltid rett på nett.
const MAP_CACHE = "vkl-kart-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith("vkl-kart-") && k !== MAP_CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

function isMapAsset(url) {
  const host = url.hostname;
  const path = url.pathname;
  if (path.endsWith("/maps/norway.pmtiles") || path.endsWith("norway.pmtiles")) return "pmtiles";
  if (host === "tiles.openfreemap.org") return "tile";
  if (host === "protomaps.github.io") return "tile";
  if (host === "cache.kartverket.no") return "tile";
  if (host === "tile.openstreetmap.org") return "tile";
  if (host === "tiles.mapterhorn.com") return "tile";
  return "";
}

async function slicePmtiles(cached, request) {
  const range = request.headers.get("range") || request.headers.get("Range");
  if (!range) return cached;
  const buf = await cached.arrayBuffer();
  const m = /bytes=(\d+)-(\d+)?/.exec(range);
  if (!m) return cached;
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : buf.byteLength - 1;
  const slice = buf.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(slice.byteLength),
      "Content-Range": "bytes " + start + "-" + end + "/" + buf.byteLength,
      "Accept-Ranges": "bytes"
    }
  });
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  const kind = isMapAsset(url);
  if (!kind) return;
  event.respondWith((async () => {
    const cache = await caches.open(MAP_CACHE);
    if (kind === "pmtiles") {
      const cached = await cache.match(url.href);
      if (cached) return slicePmtiles(cached, req);
      return fetch(req);
    }
    const cached = await cache.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const again = await cache.match(req);
      if (again) return again;
      throw err;
    }
  })());
});
