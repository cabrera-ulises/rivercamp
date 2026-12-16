// rivercamp.pages.dev: muestra la página que publica GitHub, al momento.
// Cloudflare Pages en el plan gratis compila 500 veces por mes y el bot sube cosas varias veces por día,
// así que en vez de compilar cada cambio, este worker trae cada archivo de GitHub Pages cuando alguien lo pide.
// Pages solo vuelve a compilar cuando cambia este archivo (Settings > Build > Build watch paths: _worker.js).

const ORIGEN = "https://cabrera-ulises.github.io/rivercamp";
const PASAN = ["Accept", "If-None-Match", "If-Modified-Since", "Range"];

async function buscarGol(clave) {
  if (!/^(?:[0-9]+:[0-9]+|extra:[\w-]{1,120}|lujo:\d{4}-\d{2}:\d+)$/.test(clave || "")) return null;
  try {
    const [rDatos, rExtra] = await Promise.all([
      fetch(`${ORIGEN}/datos.json`, {cf: {cacheTtl: 60, cacheEverything: true}}),
      fetch(`${ORIGEN}/clips/goles_extra.json`, {cf: {cacheTtl: 60, cacheEverything: true}}),
    ]);
    if (!rDatos.ok || !rExtra.ok) return null;
    const [datos, extra] = await Promise.all([rDatos.json(), rExtra.json()]);
    if (clave.startsWith("lujo:")) {
      const [, semana, indice] = clave.match(/^lujo:(\d{4}-\d{2}):(\d+)$/) || [];
      const recDe = Object.fromEntries((datos.resultados || []).map((r) => [String(r.id), r.rec_pagina]));
      const clips = (datos.lujos_semana?.[semana] || []).filter((c) => recDe[String(c.r)]);
      const ordenados = [...clips.filter((c) => !c.resto), ...clips.filter((c) => c.resto)];
      const clip = ordenados[Number(indice)];
      if (!clip) return null;
      const partido = (datos.resultados || []).find((r) => String(r.id) === String(clip.r));
      return {...clip, rec: recDe[String(clip.r)], rival: clip.rival || partido?.rival, ts: clip.ts || partido?.ts, semana, jugada: true};
    }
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
    const claveGol = url.searchParams.get("clip") || url.searchParams.get("gol");
    if (request.method === "GET" && claveGol && ["/", "/index.html"].includes(url.pathname) && r.ok) {
      const gol = await buscarGol(claveGol);
      if (gol) {
        const rival = gol.rival && !/^\?+$/.test(gol.rival) ? gol.rival : "rival sin nombre";
        const nombre = gol.jugada ? `${gol.nombre || "Jugada"}${gol.jugador ? ` de ${gol.jugador}` : ""}` : `${gol.contra ? "Gol en contra de" : "Gol de"} ${gol.autor || "River Camp"}`;
        const titulo = `${nombre} vs ${rival} · River Camp #5`;
        const rango = (semana) => {
          const m = /^(\d{4})-(\d{2})$/.exec(semana || "");
          if (!m) return "";
          const lunes = new Date(Date.UTC(Number(m[1]), 0, 4));
          lunes.setUTCDate(lunes.getUTCDate() - ((lunes.getUTCDay() + 6) % 7) + (Number(m[2]) - 1) * 7);
          const fecha = (d) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
          const domingo = new Date(lunes); domingo.setUTCDate(lunes.getUTCDate() + 6);
          return `${fecha(lunes)} al ${fecha(domingo)}`;
        };
        const descripcion = [
          gol.jugada ? `Mirá ${nombre.toLowerCase()} contra ${rival} en Haxball.` : `Mirá el gol de ${gol.autor || "River Camp"} contra ${rival} en Haxball.`,
          gol.asist ? `Asistencia de ${gol.asist}.` : "",
          gol.semana ? `Fecha ${rango(gol.semana) || gol.semana}.` : "",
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
