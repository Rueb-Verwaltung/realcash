// Einfacher Service Worker: App-Dateien: siehe /sw-schnell.js.
// Finanzdaten (OneDrive) und Anmeldung werden NIE zwischengespeichert.
const CACHE = "realcash-v68";
importScripts("/sw-schnell.js");   // C190: sofort aus dem Speicher, Neues über ?v=
const DATEIEN = ["./", "index.html", "app.css", "kern.js", "nachholen.js", "speicher.js", "export.js", "selbstauskunft.js", "verbund.js", "register.js", "abgleich.js", "fints.js", "vorschlaege.js", "ui.js", "fonts/barlow-400.woff2", "fonts/barlow-500.woff2", "fonts/barlow-600.woff2", "config.js", "manifest.webmanifest", "icons/icon-192.png", "icons/logo.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("realcash-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  SCHNELL.antworten(e, CACHE);
});
