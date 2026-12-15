// rivercamp.pages.dev: muestra la página que publica GitHub, al momento.
// Cloudflare Pages en el plan gratis compila 500 veces por mes y el bot sube cosas varias veces por día,
// así que en vez de compilar cada cambio, este worker trae cada archivo de GitHub Pages cuando alguien lo pide.
// Pages solo vuelve a compilar cuando cambia este archivo (Settings > Build > Build watch paths: _worker.js).

const ORIGEN = "https://cabrera-ulises.github.io/rivercamp";
const PASAN = ["Accept", "If-None-Match", "If-Modified-Since", "Range"];

async function buscarGol(clave) {
  if (!/^(?:[0-9]+:[0-9]+|extra:[\w-]{1,120})$/.test(clave || "")) return null;
  try {
    const [rDatos, rExtra] = await Promise.all([
      fetch(`${ORIGEN}/datos.json`, {cf: {cacheTtl: 60, cacheEverything: true}}),
      fetch(`${ORIGEN}/clips/goles_extra.json`, {cf: {cacheTtl: 60, cacheEverything: true}}),
    ]);
    if (!rDatos.ok || !rExtra.ok) return null;
    const [datos, extra] = await Promise.all([rDatos.json(), rExtra.json()]);
    if (clave.startsWith("extra:")) {
      const id = clave.slice(6);
      for (const [semana, info] of Object.entries(extra)) {
        const gol = (info.agregados || []).find((c) => String(c.id) === id);
        if (gol) return {...gol, semana};
      }
      return null;
    }
    const [id, indice] = clave.split(":");
    const partido = (datos.resultados || []).find((r) => String(r.id) === id);
    if (!partido) return null;
    const clips = partido.clips?.length ? partido.clips : extra._recs?.[id] || [];
    const gol = clips.find((c) => String(c.i) === indice);
    return gol ? {...gol, rival: partido.rival, ts: partido.ts, semana: partido.semana} : null;
  } catch {
    return null;
  }
}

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
    let respuesta = new Response(r.body, { status: r.status, statusText: r.statusText, headers: salida });
    const claveGol = url.searchParams.get("gol");
    if (request.method === "GET" && claveGol && ["/", "/index.html"].includes(url.pathname) && r.ok) {
      const gol = await buscarGol(claveGol);
      if (gol) {
        const titulo = `${gol.contra ? "Gol en contra de" : "Gol de"} ${gol.autor || "River Camp"} vs ${gol.rival || "rival"} · River Camp #5`;
        const descripcion = [
          `Mirá el gol de ${gol.autor || "River Camp"} contra ${gol.rival || "el rival"} en Haxball.`,
          gol.asist ? `Asistencia de ${gol.asist}.` : "",
          gol.semana ? `Fecha ${gol.semana}.` : "",
        ].filter(Boolean).join(" ");
        const urlGol = new URL(request.url);
        urlGol.searchParams.set("pantalla", "1");
        respuesta = new HTMLRewriter()
          .on("title", {element: (e) => e.setInnerContent(titulo)})
          .on('meta[name="description"]', {element: (e) => e.setAttribute("content", descripcion)})
          .on('meta[property="og:title"]', {element: (e) => e.setAttribute("content", titulo)})
          .on('meta[property="og:description"]', {element: (e) => e.setAttribute("content", descripcion)})
          .on('meta[property="og:url"]', {element: (e) => e.setAttribute("content", urlGol.href)})
          .on('meta[property="og:image:alt"]', {element: (e) => e.setAttribute("content", titulo)})
          .on('meta[name="twitter:title"]', {element: (e) => e.setAttribute("content", titulo)})
          .on('meta[name="twitter:description"]', {element: (e) => e.setAttribute("content", descripcion)})
          .on('meta[name="twitter:image:alt"]', {element: (e) => e.setAttribute("content", titulo)})
          .transform(respuesta);
      }
    }
    return respuesta;
  },
};
