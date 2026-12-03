/* Service worker: la app funciona sin internet.
   El plan (datos/*.json) se busca primero en la red, así los cambios aparecen apenas se publican;
   sin conexión usa la última copia guardada. */
const CACHE = "plan-salud-v8";
const BASE = [
  "./", "index.html", "estilos.css", "app.js", "manifest.webmanifest",
  "datos/alimentos.json", "datos/recetas.json", "datos/semana.json",
  "iconos/icono-192.png", "iconos/icono-512.png", "iconos/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // Red primero para todo: siempre la última versión del plan y la app; cache si no hay conexión.
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
