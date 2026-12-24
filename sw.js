// River Camp #5: deja la página lista para abrir aunque no haya señal, con los últimos datos que bajó.
// Los datos del club (datos.json, reglas.json, tablas.json, partidos.ics) y la página siempre se piden primero a internet;
// las imágenes y las fuentes se guardan y se usan desde el celu.
const CACHE = "rivercamp-v1";
const BASE = ["./", "index.html", "manifest.webmanifest", "img/rivercamp-marca.svg", "img/rivercamp-logo-claro.svg",
              "img/rivercamp-logo-oscuro.svg", "img/escudo-rc.png", "img/rivercamp-marca-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function primeroInternet(req, clave) {
  const cache = await caches.open(CACHE);
  try {
    const r = await fetch(req);
    if (r.ok) cache.put(clave, r.clone());
    return r;
  } catch {
    return (await cache.match(clave)) || Response.error();
  }
}

async function primeroGuardado(req) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(req);
  if (guardado) return guardado;
  const r = await fetch(req);
  if (r.ok || r.type === "opaque") cache.put(req, r.clone());
  return r;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === "navigate") return e.respondWith(primeroInternet(req, "index.html"));
    if (/\/(datos\.json|reglas\.json|tablas\.json|partidos\.ics)$/.test(url.pathname)) {
      return e.respondWith(primeroInternet(req, url.pathname.split("/").pop()));  // sin el ?hora, una sola copia
    }
    if (/\/img\//.test(url.pathname)) return e.respondWith(primeroGuardado(req));
    return;
  }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(primeroGuardado(req));
  }
});
