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

// ---- amigos del club (River Haxball): quién está jugando, sólo entre los del server ----
// Para entrar, la app manda la llave que Discord le dio a esa persona: acá se comprueba que sea de la app del club y que
// esté en el server, y la llave se tira. A cambio recibe un pase firmado (30 días). Sin pase no se ve ni se publica nada.
// Lo que cada uno muestra lo elige en la app, y se borra solo a los 6 minutos sin noticias.
const PREFIJO_AMIGOS = "amigos/";
const PASE_DIAS = 30, VIGENCIA_AMIGOS = 6 * 60 * 1000;
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const respuesta = (datos, status = 200) => Response.json(datos, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
async function firmaAmigos(env) {
  // la clave sale del secreto que ya tiene la página, separada por uso: con un pase no se puede subir clips ni al revés
  return crypto.subtle.importKey("raw", new TextEncoder().encode(`amigos-v1:${env.CLIP_UPLOAD_TOKEN}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function hacerPase(env, datos) {
  const cuerpo = b64(new TextEncoder().encode(JSON.stringify(datos)));
  return `${cuerpo}.${b64(await crypto.subtle.sign("HMAC", await firmaAmigos(env), new TextEncoder().encode(cuerpo)))}`;
}
async function leerPase(request, env) {
  const m = /^Bearer ([\w-]{20,600})\.([\w-]{43})$/.exec(request.headers.get("Authorization") || "");
  if (!m) return null;
  try {
    if (!(await crypto.subtle.verify("HMAC", await firmaAmigos(env), deB64(m[2]), new TextEncoder().encode(m[1])))) return null;
    const d = JSON.parse(new TextDecoder().decode(deB64(m[1])));
    return d.v > Date.now() && /^\d{15,22}$/.test(d.id) ? d : null;
  } catch { return null; }
}
async function entrarAmigos(request) {
  let llave; try { const t = await request.text(); llave = t.length < 2000 ? JSON.parse(t).llave : null; } catch { /* abajo */ }
  if (!/^[\w.-]{10,400}$/.test(llave || "")) return { error: "Pedido inválido", status: 400 };
  const pedir = (ruta) => fetch(`https://discord.com/api/v10${ruta}`, { headers: { Authorization: `Bearer ${llave}`, "User-Agent": "RiverCamp (https://rivercamp.pages.dev, 1)" } });
  const rClub = await fetch(`${ORIGEN}/datos.json`, { cf: { cacheTtl: 300, cacheEverything: true } });
  const club = rClub.ok ? (await rClub.json()).discord : null;
  if (!club?.id || !club?.app) return { error: "No pude leer los datos del club. Probá en un rato.", status: 503 };
  const [rYo, rServers] = await Promise.all([pedir("/oauth2/@me"), pedir("/users/@me/guilds")]);
  if ([rYo, rServers].some((r) => r.status === 429 || r.status >= 500)) return { error: "Discord está ocupado. Probá en un rato.", status: 503 };
  if (!rYo.ok || !rServers.ok) return { error: "Discord no reconoció el permiso. Probá de nuevo.", status: 401 };
  const [yo, servers] = await Promise.all([rYo.json(), rServers.json()]);
  if (String(yo.application?.id) !== String(club.app) || !yo.user?.id) return { error: "Ese permiso no es de la app del club.", status: 403 };
  if (!Array.isArray(servers) || !servers.some((g) => String(g.id) === String(club.id))) return { error: "Tu cuenta no está en el Discord de River Camp.", status: 403 };
  const u = yo.user;
  return { id: String(u.id), n: String(u.global_name || u.username).slice(0, 40), a: /^(a_)?[a-f0-9]{32}$/.test(u.avatar || "") ? u.avatar : "", v: Date.now() + PASE_DIAS * 864e5 };
}
async function amigos(request, env, ctx, ruta) {
  if (!env.CLIPS || !env.CLIP_UPLOAD_TOKEN) return respuesta({ error: "Todavía no está configurado." }, 503);
  if (ruta === "/entrar" && request.method === "POST") {
    let d; try { d = await entrarAmigos(request); } catch { d = { error: "No pude hablar con Discord. Probá en un rato.", status: 503 }; }
    return d.error ? respuesta({ error: d.error }, d.status) : respuesta({ pase: await hacerPase(env, d), id: d.id, nombre: d.n, vence: d.v });
  }
  const yo = await leerPase(request, env);
  if (!yo) return respuesta({ error: "Volvé a conectarte con el club." }, 401);
  const clave = `${PREFIJO_AMIGOS}${yo.id}`;
  if (ruta === "/yo" && request.method === "DELETE") { await env.CLIPS.delete(clave); return respuesta({ ok: true }); }
  if (ruta === "/yo" && request.method === "PUT") {
    let d; try { const t = await request.text(); d = t.length < 1000 ? JSON.parse(t) : null; } catch { d = null; }
    if (!d || !["menu", "sala", "entrenar"].includes(d.estado)) return respuesta({ error: "Pedido inválido" }, 400);
    const x = { n: yo.n, a: yo.a, e: d.estado };
    if (d.estado === "sala" && /^[\w-]{6,30}$/.test(d.codigo || "")) { x.c = d.codigo; x.s = String(d.sala || "").replace(/\s+/g, " ").trim().slice(0, 60); }
    await env.CLIPS.put(clave, "", { customMetadata: { d: encodeURIComponent(JSON.stringify(x)) } });
    return respuesta({ ok: true });
  }
  if (ruta === "/vivo" && request.method === "PUT") {  // el marcador del partido que se está jugando, para la portada
    let d; try { const t = await request.text(); d = t.length < 300 ? JSON.parse(t) : null; } catch { d = null; }
    const goles = (n) => Number.isInteger(n) && n >= 0 && n <= 40, ahora = Date.now() / 1000;
    if (!d || !Number.isInteger(d.partido) || !goles(d.gf) || !goles(d.gc)) return respuesta({ error: "Pedido inválido" }, 400);
    const r = await fetch(`${ORIGEN}/datos.json`, { cf: { cacheTtl: 120, cacheEverything: true } }), prox = r.ok ? (await r.json()).proximos : null;
    if (!(prox || []).some((p) => p.ts === d.partido) || ahora < d.partido - 600 || ahora > d.partido + 80 * 60) return respuesta({ error: "No hay partido a esta hora." }, 409);
    await env.CLIPS.put(EN_VIVO, JSON.stringify({ partido: d.partido, gf: d.gf, gc: d.gc, ts: Date.now(), quien: yo.id }), { httpMetadata: { contentType: "application/json" } });
    return respuesta({ ok: true });
  }
  if (ruta === "" && request.method === "GET") {
    const l = await env.CLIPS.list({ prefix: PREFIJO_AMIGOS, limit: 500, include: ["customMetadata"] }), ahora = Date.now(), salida = [], viejos = [];
    for (const o of l.objects) {
      const hace = ahora - new Date(o.uploaded).getTime(), id = o.key.slice(PREFIJO_AMIGOS.length);
      if (hace > VIGENCIA_AMIGOS) { viejos.push(o.key); continue; }
      if (id === yo.id) continue;
      try { const x = JSON.parse(decodeURIComponent(o.customMetadata.d)); salida.push({ id, nombre: x.n, avatar: x.a, estado: x.e, codigo: x.c, sala: x.s }); } catch { /* roto */ }
    }
    if (viejos.length) ctx?.waitUntil?.(env.CLIPS.delete(viejos));
    return respuesta({ amigos: salida });
  }
  return respuesta({ error: "No existe" }, 404);
}

// ---- el panel del staff (staff.html): Capitán y Sub-Capitán ----
// Acá no se decide nada: se comprueba quién habla y se pasan mensajes entre la persona y River Bot (bot/panel_web.py).
//  · El bot firma todo lo que manda con su llave (Ed25519). La parte pública está en datos.json, que sólo puede escribir él.
//  · La persona entra con un link firmado por el bot (vale 10 minutos) y queda con una cookie que el código de la página no puede leer.
//  · Lo que se ve, sólo si el bot la tiene en la lista del staff ahora. Lo que se pide, el bot lo vuelve a revisar antes de hacerlo.
const PREFIJO_COLA = "staff/cola/", ESTADO_STAFF = "staff/estado.json", SESION_DIAS = 14, MAX_COLA = 10;
const PEDIDOS_STAFF = ["programar", "dia", "cancelar", "resultado", "host", "rival", "deshacer"];
const texto8 = (t) => new TextEncoder().encode(t);
async function deElBot(que, texto, firma) {
  if (!/^[\w-]{86}$/.test(firma || "")) return false;
  const r = await fetch(`${ORIGEN}/datos.json`, { cf: { cacheTtl: 300, cacheEverything: true } });
  const llave = r.ok ? (await r.json()).staff_llave : null;
  if (!/^[\w-]{43}$/.test(llave || "")) return false;
  const k = await crypto.subtle.importKey("raw", deB64(llave), { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify({ name: "Ed25519" }, k, deB64(firma), texto8(`${que}\n${texto}`));
}
async function claveSesion(env) {
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", texto8(`staff-sesion|${env.CLIP_UPLOAD_TOKEN}`)), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function leerSesion(request, env) {
  const m = /(?:^|;\s*)rc_staff=([\w-]{10,400})\.([\w-]{43})(?:;|$)/.exec(request.headers.get("Cookie") || ""); if (!m) return null;
  try {
    if (!(await crypto.subtle.verify("HMAC", await claveSesion(env), deB64(m[2]), texto8(m[1])))) return null;
    const x = JSON.parse(new TextDecoder().decode(deB64(m[1]))); return x.v > Date.now() && /^\d{15,22}$/.test(x.id) ? x : null;
  } catch { return null; }
}
const galleta = (valor, segundos) => `rc_staff=${valor}; Path=/api/staff; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Strict`;
const conGalleta = (datos, g) => { const r = respuesta(datos); r.headers.set("Set-Cookie", g); return r; };
async function leerCorto(request, tope) { const t = await request.text(); return t.length <= tope ? t : null; }
// ---- «Quiero jugar en River»: el formulario de la portada. El bot lo toma y lo cuenta en #comisión ----
const PREFIJO_SUMATE = "sumate/cola/", MARCA_SUMATE = "sumate/hoy/", MAX_SUMATE = 20;
// ¿está vivo el bot, y dónde? Lo pregunta River Bot de Windows antes de prender otro encima. No dice nada más
async function vivoElBot(env) {
  const x = env.CLIPS ? await env.CLIPS.get(ESTADO_STAFF) : null, e = x ? await x.json().catch(() => null) : null;
  return respuesta({ hace: e?.ts ? Math.round((Date.now() - e.ts) / 1000) : null, en: e?.en || null });
}
const EN_VIVO = "vivo/marcador.json";
async function marcadorEnVivo(env) {  // sin decir quién lo mandó; a los 6 minutos sin noticias no se muestra
  const x = env.CLIPS ? await env.CLIPS.get(EN_VIVO) : null, e = x ? await x.json().catch(() => null) : null;
  return respuesta(e && Date.now() - e.ts < 6 * 60000 ? { partido: e.partido, gf: e.gf, gc: e.gc } : {});
}
async function sumate(request, env) {
  if (!env.CLIPS) return respuesta({ error: "Todavía no está configurado." }, 503);
  if (request.method !== "POST" || request.headers.get("Origin") !== new URL(request.url).origin || !/^application\/json/.test(request.headers.get("Content-Type") || "")) return respuesta({ error: "Pedido inválido" }, 403);
  let x; try { x = JSON.parse((await leerCorto(request, 3000)) || "null"); } catch { x = null; }
  if (!x || typeof x !== "object") return respuesta({ error: "Pedido inválido" }, 400);
  if (x.web) return respuesta({ ok: true });  // una casilla que las personas no ven: la llenó un robot
  const t = (k, n) => String(typeof x[k] === "string" ? x[k] : "").replace(/\s+/g, " ").trim().slice(0, n);
  const datos = { nick: t("nick", 25), discord: t("discord", 37), puesto: t("puesto", 12), horarios: t("horarios", 100), cuenta: t("cuenta", 300) };
  if (datos.nick.length < 2 || datos.discord.length < 2) return respuesta({ error: "Falta tu nick o tu usuario de Discord." }, 400);
  // uno por día desde cada conexión: se guarda una huella que cambia todos los días, no la dirección
  const dia = new Date().toISOString().slice(0, 10), h = new Uint8Array(await crypto.subtle.digest("SHA-256", texto8(`${dia}|${request.headers.get("CF-Connecting-IP") || ""}|${env.CLIP_UPLOAD_TOKEN || ""}`))), marca = `${MARCA_SUMATE}${dia}/${[...h.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  if (await env.CLIPS.get(marca)) return respuesta({ error: "Ya mandaste uno hoy. El staff te va a escribir por Discord." }, 429);
  const l = await env.CLIPS.list({ prefix: PREFIJO_SUMATE, limit: MAX_SUMATE }); if (l.objects.length >= MAX_SUMATE) return respuesta({ error: "Hay muchos pedidos esperando. Entrá al Discord y presentate ahí." }, 429);
  const viejas = await env.CLIPS.list({ prefix: MARCA_SUMATE, limit: 50 }); for (const o of viejas.objects) if (!o.key.startsWith(MARCA_SUMATE + dia)) await env.CLIPS.delete(o.key);
  const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  await env.CLIPS.put(marca, "1"); await env.CLIPS.put(`${PREFIJO_SUMATE}${id}.json`, JSON.stringify({ id, ts: Date.now(), datos }), { httpMetadata: { contentType: "application/json" } });
  return respuesta({ ok: true });
}
async function staff(request, env, ruta) {
  if (!env.CLIPS || !env.CLIP_UPLOAD_TOKEN) return respuesta({ error: "Todavía no está configurado." }, 503);
  if (ruta.startsWith("/bot/")) {
    if (request.method !== "POST") return respuesta({ error: "No existe" }, 404);
    const cuerpo = await leerCorto(request, 300000), ts = request.headers.get("X-Momento") || "";
    if (cuerpo === null || !/^\d{13}$/.test(ts) || Math.abs(Date.now() - Number(ts)) > 120000) return respuesta({ error: "Pedido inválido" }, 400);
    const huella = [...new Uint8Array(await crypto.subtle.digest("SHA-256", texto8(cuerpo)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (!(await deElBot("bot", `${ruta}\n${ts}\n${huella}`, request.headers.get("X-Firma")))) return respuesta({ error: "No autorizado" }, 401);
    if (ruta === "/bot/estado") {
      let d; try { d = JSON.parse(cuerpo); } catch { d = null; }
      if (!Array.isArray(d?.staff) || !d.datos) return respuesta({ error: "Pedido inválido" }, 400);
      await env.CLIPS.put(ESTADO_STAFF, JSON.stringify({ staff: d.staff.map(String), datos: d.datos, en: d.en === "pc" ? "pc" : "hosting", ts: Date.now() }), { httpMetadata: { contentType: "application/json" } });
      return respuesta({ ok: true });
    }
    if (ruta === "/bot/tomar") {  // se borran antes de entregarlos: un pedido se hace una vez o ninguna, nunca dos
      const l = await env.CLIPS.list({ prefix: PREFIJO_COLA, limit: MAX_COLA }), pedidos = [];
      for (const o of l.objects) { const x = await env.CLIPS.get(o.key); if (!x) continue; const p = await x.json().catch(() => null); await env.CLIPS.delete(o.key); if (p) pedidos.push(p); }
      let listos; try { listos = JSON.parse(cuerpo).sumate_listos; } catch { listos = null; }
      for (const id of Array.isArray(listos) ? listos.slice(0, 20) : []) if (/^[\w-]{10,40}$/.test(id)) await env.CLIPS.delete(`${PREFIJO_SUMATE}${id}.json`);
      const q = await env.CLIPS.list({ prefix: PREFIJO_SUMATE, limit: 5 }), sumate = [];  // éstos se borran recién cuando el bot dice que avisó
      for (const o of q.objects) { const x = await env.CLIPS.get(o.key), p = x && await x.json().catch(() => null); if (p) sumate.push(p); else await env.CLIPS.delete(o.key); }
      return respuesta({ pedidos, sumate });
    }
    return respuesta({ error: "No existe" }, 404);
  }
  if (request.method === "POST") {  // sólo desde la página misma
    const de = request.headers.get("Origin");
    if (de !== new URL(request.url).origin || !/^application\/json/.test(request.headers.get("Content-Type") || "")) return respuesta({ error: "Pedido inválido" }, 403);
  }
  if (ruta === "/entrar" && request.method === "POST") {
    let pase; try { pase = JSON.parse((await leerCorto(request, 2000)) || "{}").pase; } catch { pase = null; }
    const m = /^([\w-]{10,600})\.([\w-]{86})$/.exec(pase || "");
    if (!m || !(await deElBot("entrar", m[1], m[2]).catch(() => false))) return respuesta({ error: "Ese link no sirve. Pedí otro con /panel en Discord." }, 401);
    let x; try { x = JSON.parse(new TextDecoder().decode(deB64(m[1]))); } catch { x = null; }
    if (!x || !/^\d{15,22}$/.test(x.id) || !(x.v > Date.now())) return respuesta({ error: "Ese link ya venció. Pedí otro con /panel en Discord." }, 401);
    const cuerpo = b64(texto8(JSON.stringify({ id: x.id, n: String(x.n || "").slice(0, 40), v: Date.now() + SESION_DIAS * 864e5 })));
    return conGalleta({ ok: true }, galleta(`${cuerpo}.${b64(await crypto.subtle.sign("HMAC", await claveSesion(env), texto8(cuerpo)))}`, SESION_DIAS * 86400));
  }
  if (ruta === "/salir" && request.method === "POST") return conGalleta({ ok: true }, galleta("", 0));
  const yo = await leerSesion(request, env); if (!yo) return respuesta({ error: "Entrá con el link del bot." }, 401);
  const guardado = await env.CLIPS.get(ESTADO_STAFF), e = guardado ? await guardado.json().catch(() => null) : null;
  if (!e) return respuesta({ error: "El bot todavía no mandó nada. Probá en un minuto." }, 503);
  if (!e.staff.includes(yo.id)) { const r = respuesta({ error: "El panel es para Capitán y Sub-Capitán." }, 403); r.headers.set("Set-Cookie", galleta("", 0)); return r; }
  if (ruta === "" && request.method === "GET") return respuesta({ yo: { id: yo.id, nombre: yo.n }, ts: e.ts, ahora: Date.now(), datos: e.datos });
  if (ruta === "/pedir" && request.method === "POST") {
    let p; try { p = JSON.parse((await leerCorto(request, 3000)) || "null"); } catch { p = null; }
    if (!p || !PEDIDOS_STAFF.includes(p.tipo) || !p.datos || typeof p.datos !== "object" || Array.isArray(p.datos)) return respuesta({ error: "Pedido inválido" }, 400);
    if (Date.now() - e.ts > 12 * 60 * 1000) return respuesta({ error: "El bot no contesta hace rato. No mandé nada: probá cuando vuelva." }, 503);
    const l = await env.CLIPS.list({ prefix: PREFIJO_COLA, limit: MAX_COLA }); if (l.objects.length >= MAX_COLA) return respuesta({ error: "Hay muchos pedidos esperando. Probá en un minuto." }, 429);
    const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    await env.CLIPS.put(`${PREFIJO_COLA}${id}.json`, JSON.stringify({ id, ts: Date.now(), quien: yo.id, tipo: p.tipo, datos: p.datos }), { httpMetadata: { contentType: "application/json" } });
    return respuesta({ id });
  }
  return respuesta({ error: "No existe" }, 404);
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
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/amigos" || url.pathname.startsWith("/api/amigos/")) return amigos(request, env, ctx, url.pathname.slice("/api/amigos".length));
    if (url.pathname === "/api/ia/lista") return listaIA(env);
    if (url.pathname.startsWith("/api/ia/")) {
      const nombre = url.pathname.slice("/api/ia/".length);
      if (request.method === "PUT") return recibirIA(request, env, nombre.replace(/\.json$/, ""));
      if (request.method === "GET") return leerIA(env, nombre);
      return new Response("Método no permitido", { status: 405, headers: { Allow: "GET, PUT" } });
    }
    if (url.pathname === "/api/vivo" && request.method === "GET") return marcadorEnVivo(env);
    if (url.pathname === "/api/bot" && request.method === "GET") return vivoElBot(env);
    if (url.pathname === "/api/sumate") return sumate(request, env);
    if (url.pathname === "/api/staff" || url.pathname.startsWith("/api/staff/")) return staff(request, env, url.pathname.slice("/api/staff".length));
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
