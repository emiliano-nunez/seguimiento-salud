/* Service worker: la app funciona sin internet.
   El plan (datos/*.json) se busca primero en la red, así los cambios aparecen apenas se publican;
   sin conexión usa la última copia guardada. */
const CACHE = "plan-salud-v19";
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
  // cache: "no-cache" evita la caché del navegador (GitHub Pages guarda los archivos ~10 min).
  e.respondWith(
    fetch(new Request(e.request.url, { cache: "no-cache", credentials: "same-origin" }))
      .then((r) => (r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r))
      .then((r) => {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});

/* Notificaciones que manda GitHub Actions */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: "Plan Salud", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Plan Salud", {
    body: d.body || "", tag: d.tag, renotify: true,
    icon: "iconos/icono-192.png", badge: "iconos/icono-192.png",
    data: { url: d.url || "./" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if (w.url.startsWith(self.registration.scope)) return w.focus();
    return clients.openWindow(url);
  }));
});
