const CACHE_NAME = "physidigital-v11";
const ASSETS = ["/", "/index.html", "/ludo.html", "/manifest.json", "/icon.png", "/icon.svg"];

self.addEventListener("install", function(e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(ASSETS).catch(function() {});
    })
  );
});

self.addEventListener("activate", function(e) {
  e.waitUntil(clients.claim());
});

self.addEventListener("fetch", function(e) {
  e.respondWith(
    caches.match(e.request).then(function(res) {
      return res || fetch(e.request);
    })
  );
});
