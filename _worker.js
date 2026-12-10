// rivercamp.pages.dev: muestra la página que publica GitHub, al momento.
// Cloudflare Pages en el plan gratis compila 500 veces por mes y el bot sube cosas varias veces por día,
// así que en vez de compilar cada cambio, este worker trae cada archivo de GitHub Pages cuando alguien lo pide.
// Pages solo vuelve a compilar cuando cambia este archivo (Settings > Build > Build watch paths: _worker.js).

const ORIGEN = "https://cabrera-ulises.github.io/rivercamp";
const PASAN = ["Accept", "If-None-Match", "If-Modified-Since", "Range"];

export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Método no permitido", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const url = new URL(request.url);
    const cabeceras = new Headers();
    for (const h of PASAN) if (request.headers.has(h)) cabeceras.set(h, request.headers.get(h));
    const r = await fetch(ORIGEN + url.pathname + url.search, {
      method: request.method, headers: cabeceras, redirect: "manual",
      cf: { cacheTtl: 60, cacheEverything: true },
    });
    const salida = new Headers(r.headers);
    const destino = salida.get("Location");
    if (destino) salida.set("Location", destino.replace(/^https?:\/\/cabrera-ulises\.github\.io\/rivercamp/i, "") || "/");
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: salida });
  },
};
