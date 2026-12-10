// Service worker: makes the site installable and lets the app shell open offline.
const VERSION = "bkm-v3";
const SHELL = [
  "index.html", "moviedetails.html", "person.html", "contactus.html",
  "index.css", "contactus.css", "config.js", "index.js", "moviedetails.js", "person.js",
  "manifest.webmanifest", "asset/logo/BKM_LOGO2-removebg-preview.png", "asset/images/no-poster.svg",
  "asset/icons/icon-192.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // Our own files: network first (always fresh), fall back to cache when offline.
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
    return;
  }

  // Posters and photos: serve from cache when we have them.
  if (url.hostname === "image.tmdb.org") {
    e.respondWith(
      caches.open(VERSION + "-img").then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) c.put(e.request, res.clone());
        return res;
      })
    );
  }
});
