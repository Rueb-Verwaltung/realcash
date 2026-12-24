// Einfacher Service Worker: App-Dateien immer zuerst frisch aus dem Netz, nur offline aus dem Cache.
// Finanzdaten (OneDrive) und Anmeldung werden NIE zwischengespeichert.
const CACHE = "realcash-v66";
const DATEIEN = ["./", "index.html", "app.css", "kern.js", "nachholen.js", "speicher.js", "export.js", "selbstauskunft.js", "verbund.js", "register.js", "abgleich.js", "fints.js", "vorschlaege.js", "ui.js", "fonts/barlow-400.woff2", "fonts/barlow-500.woff2", "fonts/barlow-600.woff2", "config.js", "manifest.webmanifest", "icons/icon-192.png", "icons/logo.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        const kopie = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, kopie));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
