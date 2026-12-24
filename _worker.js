// rivercamp.pages.dev: muestra la página que publica GitHub, al momento.
// Cloudflare Pages en el plan gratis compila 500 veces por mes y el bot sube cosas varias veces por día,
// así que en vez de compilar cada cambio, este worker trae cada archivo de GitHub Pages cuando alguien lo pide.
// Pages solo vuelve a compilar cuando cambia este archivo (Settings > Build > Build watch paths: _worker.js).

const ORIGEN = "https://cabrera-ulises.github.io/rivercamp";
const PASAN = ["Accept", "If-None-Match", "If-Modified-Since", "Range"];
const PREFIJO_VIDEOS = "gol-fecha/";
const MAX_BYTES_VIDEOS = 8 * 1024 * 1024 * 1024;
const MAX_BYTES_VIDEO = 64 * 1024 * 1024;

// ---- lo que aprende la IA en las PC (River Haxball → «La IA aprende en tu PC») ----
// Cada instalación deja, por tamaño de partido, los números que le ganaron a la IA de la app. No tiene nada personal:
// un id al azar de la instalación y números. Un proceso de GitHub los prueba jugando y suma solo los que ganan.
const PREFIJO_IA = "ia/pendientes/";
const CLASES_IA = ["pocos", "medio", "params"];
const MAX_ENVIOS_IA = 300;
function validarIA(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return "no es un objeto";
  if (!/^cerebro_v\d{1,3}\.json$/.test(d.base || "")) return "base inválida";
  if (!CLASES_IA.includes(d.clase)) return "clase inválida";
  if (!d.params || typeof d.params !== "object") return "faltan los números";
  const claves = Object.keys(d.params);
  if (!claves.length || claves.length > 160) return "cantidad de números inválida";
  for (const k of claves) {
    const v = d.params[k];
    if (!/^[a-zA-Z]{2,20}$/.test(k) || typeof v !== "number" || !Number.isFinite(v) || v < -5000 || v > 5000) return "número inválido: " + k;
  }
  return null;
}
async function recibirIA(request, env, id) {
  if (!env.CLIPS) return new Response("Almacenamiento no configurado", { status: 503 });
  if (!/^[a-z0-9-]{8,40}$/.test(id)) return new Response("id inválido", { status: 400 });
  const largo = Number(request.headers.get("Content-Length"));
  if (!Number.isSafeInteger(largo) || largo < 10 || largo > 20000) return new Response("Tamaño inválido", { status: 413 });
  let d; try { d = JSON.parse(await request.text()); } catch { return new Response("JSON inválido", { status: 400 }); }
  const error = validarIA(d);
  if (error) return new Response(error, { status: 422 });
  const clave = `${PREFIJO_IA}${id}-${d.clase}.json`;
  const ya = await env.CLIPS.head(clave);
  if (!ya) { const l = await env.CLIPS.list({ prefix: PREFIJO_IA, limit: MAX_ENVIOS_IA + 1 }); if (l.objects.length >= MAX_ENVIOS_IA) return new Response("Lleno por hoy", { status: 507 }); }
  const limpio = { base: d.base, clase: d.clase, params: d.params, partidos: Number(d.partidos) || 0, app: String(d.app || "").slice(0, 20), cuando: Date.now() };
  await env.CLIPS.put(clave, JSON.stringify(limpio), { httpMetadata: { contentType: "application/json" } });
  return Response.json({ ok: true, clave });
}
async function listaIA(env) {
  if (!env.CLIPS) return Response.json([]);
  const l = await env.CLIPS.list({ prefix: PREFIJO_IA, limit: 1000 });
  return Response.json(l.objects.map((o) => ({ clave: o.key.slice(PREFIJO_IA.length), subido: o.uploaded, tam: o.size })), { headers: { "Cache-Control": "no-store" } });
}
async function leerIA(env, nombre) {
  if (!env.CLIPS || !/^[a-z0-9-]{8,40}-(pocos|medio|params)\.json$/.test(nombre)) return new Response("No encontrado", { status: 404 });
  const o = await env.CLIPS.get(PREFIJO_IA + nombre);
  return o ? new Response(o.body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }) : new Response("No encontrado", { status: 404 });
}

function claveVideo(pathname) {
  const m = /^\/media\/gol-fecha\/(\d{4}-\d{2})\/([a-f0-9]{24})\.mp4$/.exec(pathname);
  return m ? `${PREFIJO_VIDEOS}${m[1]}/${m[2]}.mp4` : null;
}

async function servirVideo(request, env, key) {
  if (!env.CLIPS) return new Response("Almacenamiento de clips no configurado", {status: 503});
  let object;
  try {
    object = request.method === "HEAD" ? await env.CLIPS.head(key) : await env.CLIPS.get(key, {range: request.headers});
  } catch (e) {
    if (!String(e).endsWith("(10039)")) throw e;
    const head = await env.CLIPS.head(key);
    return new Response(null, {status: 416, headers: {"Content-Range": `bytes */${head?.size || 0}`, "Accept-Ranges": "bytes"}});
  }
  if (!object) return new Response("Clip no encontrado", {status: 404});
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Type", "video/mp4");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("Accept-Ranges", "bytes");
  headers.set("X-Content-Type-Options", "nosniff");
  if (object.range && typeof object.range.offset === "number" && typeof object.range.length === "number"
      && object.range.length < object.size) {
    headers.set("Content-Range", `bytes ${object.range.offset}-${object.range.offset + object.range.length - 1}/${object.size}`);
    headers.set("Content-Length", String(object.range.length));
    return new Response(request.method === "HEAD" ? null : object.body, {status: 206, headers});
  }
  headers.set("Content-Length", String(object.size));
  return new Response(request.method === "HEAD" ? null : object.body, {headers});
}

async function guardarVideo(request, env, pathname) {
  const key = claveVideo(pathname.replace(/^\/api\/clips/, "/media"));
  if (!key) return new Response("Identificador de clip inválido", {status: 400});
  if (!env.CLIPS || !env.CLIP_UPLOAD_TOKEN) return new Response("Almacenamiento no configurado", {status: 503});
  if ((request.headers.get("Authorization") || "") !== `Bearer ${env.CLIP_UPLOAD_TOKEN}`)
    return new Response("No autorizado", {status: 401});
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "video/mp4")
    return new Response("Se requiere un MP4", {status: 415});
  const size = Number(request.headers.get("Content-Length"));
  if (!Number.isSafeInteger(size) || size < 1024 || size > MAX_BYTES_VIDEO)
    return new Response("Tamaño inválido (máximo 64 MiB)", {status: 413});
  let total = 0, cursor;
  do {
    const page = await env.CLIPS.list({prefix: PREFIJO_VIDEOS, cursor, limit: 1000});
    for (const item of page.objects) if (item.key !== key) total += item.size;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (total + size > MAX_BYTES_VIDEOS)
    return new Response("Límite total de almacenamiento de clips alcanzado (8 GiB)", {status: 507});
  const body = await request.arrayBuffer();
  if (body.byteLength !== size || body.byteLength < 12 || String.fromCharCode(...new Uint8Array(body.slice(4, 8))) !== "ftyp")
    return new Response("El archivo no parece un MP4 válido", {status: 400});
  await env.CLIPS.put(key, body, {httpMetadata: {contentType: "video/mp4", cacheControl: "public, max-age=31536000, immutable"}});
  return Response.json({url: new URL(pathname.replace(/^\/api\/clips/, "/media"), request.url).href, size: body.byteLength},
    {headers: {"Cache-Control": "no-store"}});
}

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
    if (!gol) return null;
    const nominado = Object.values(datos.goles_semana || {}).flatMap((s) => s.votados || [])
      .find((v) => String(v.r) === id && String(v.i) === indice && v.video);
    return {...gol, video: nominado?.video, rival: partido.rival, ts: partido.ts, semana: partido.semana};
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/ia/lista") return listaIA(env);
    if (url.pathname.startsWith("/api/ia/")) {
      const nombre = url.pathname.slice("/api/ia/".length);
      if (request.method === "PUT") return recibirIA(request, env, nombre.replace(/\.json$/, ""));
      if (request.method === "GET") return leerIA(env, nombre);
      return new Response("Método no permitido", { status: 405, headers: { Allow: "GET, PUT" } });
    }
    if (url.pathname.startsWith("/api/clips/")) {
      if (request.method !== "PUT") return new Response("Método no permitido", {status: 405, headers: {Allow: "PUT"}});
      return guardarVideo(request, env, url.pathname);
    }
    if (url.pathname.startsWith("/media/")) {
      if (request.method !== "GET" && request.method !== "HEAD")
        return new Response("Método no permitido", {status: 405, headers: {Allow: "GET, HEAD"}});
      const key = claveVideo(url.pathname);
      return key ? servirVideo(request, env, key) : new Response("Clip no encontrado", {status: 404});
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Método no permitido", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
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
          .on('meta[property="og:type"]', {element: (e) => { if (gol.video) e.setAttribute("content", "video.other"); }})
          .on('meta[property="og:video"]', {element: (e) => { if (gol.video) e.setAttribute("content", new URL(gol.video, request.url).href); }})
          .on('meta[property="og:video:url"]', {element: (e) => { if (gol.video) e.setAttribute("content", new URL(gol.video, request.url).href); }})
          .on('meta[property="og:video:secure_url"]', {element: (e) => { if (gol.video) e.setAttribute("content", new URL(gol.video, request.url).href); }})
          .on('meta[property="og:video:type"]', {element: (e) => { if (gol.video) e.setAttribute("content", "video/mp4"); }})
          .on('meta[property="og:video:width"]', {element: (e) => { if (gol.video) e.setAttribute("content", "640"); }})
          .on('meta[property="og:video:height"]', {element: (e) => { if (gol.video) e.setAttribute("content", "360"); }})
          .on('meta[name="twitter:title"]', {element: (e) => e.setAttribute("content", titulo)})
          .on('meta[name="twitter:description"]', {element: (e) => e.setAttribute("content", descripcion)})
          .on('meta[name="twitter:image:alt"]', {element: (e) => e.setAttribute("content", titulo)})
          .transform(respuesta);
      }
    }
    return respuesta;
  },
};
