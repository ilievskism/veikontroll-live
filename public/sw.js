// Veikontroll Live: always fetch live data from the network, never from a cache.
// This worker has no fetch handler on purpose, so every request goes straight to the network.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
