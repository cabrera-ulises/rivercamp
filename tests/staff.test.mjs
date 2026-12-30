// El panel del staff en _worker.js, con un R2 y un bot de mentira que firma de verdad. node --test tests/staff.test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { fileURLToPath } from "node:url";
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "_worker.js"), "utf8");
const worker = (await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"))).default;
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519"), otra = crypto.generateKeyPairSync("ed25519").privateKey;
globalThis.fetch = async () => Response.json({ staff_llave: publicKey.export({ format: "jwk" }).x });
const m = new Map(), CLIPS = { async put(k, v) { m.set(k, { key: k, v }); }, async delete(k) { m.delete(k); }, async get(k) { const o = m.get(k); return o ? { json: async () => JSON.parse(o.v) } : null; },
  async list({ prefix, limit = 1000 }) { return { objects: [...m.values()].filter((o) => o.key.startsWith(prefix)).slice(0, limit), truncated: false }; } };
const env = { CLIPS, CLIP_UPLOAD_TOKEN: "x" }, U = "https://x.dev", ULI = "100000000000000001", OTRO = "100000000000000002";
const firma = (que, t, k = privateKey) => crypto.sign(null, Buffer.from(`${que}\n${t}`), k).toString("base64url");
const pedir = async (ruta, { cuerpo, cookie, h = {}, origen = U } = {}) => { const r = await worker.fetch(new Request(U + "/api/staff" + ruta, { method: cuerpo ? "POST" : "GET", headers: { ...(cuerpo ? { "Content-Type": "application/json", ...(origen ? { Origin: origen } : {}) } : {}), ...(cookie ? { Cookie: cookie } : {}), ...h }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }), env, {}); return { s: r.status, d: await r.json(), g: r.headers.get("Set-Cookie") }; };
const bot = (ruta, cuerpo, { ts = Date.now(), k, que = "bot", firmado = cuerpo } = {}) => pedir(ruta, { cuerpo, origen: null, h: { "X-Momento": String(ts), "X-Firma": firma(que, `${ruta}\n${ts}\n${crypto.createHash("sha256").update(JSON.stringify(firmado)).digest("hex")}`, k) } });
const link = (id, { v = Date.now() + 6e5, k, que = "entrar" } = {}) => { const c = Buffer.from(JSON.stringify({ id, n: "Uli ñ", v })).toString("base64url"); return `${c}.${firma(que, c, k)}`; };
const entrar = async (id) => (await pedir("/entrar", { cuerpo: { pase: link(id) } })).g.split(";")[0];
const estado = { staff: [ULI], datos: { hola: 1 } };

test("sólo el bot puede mandar el estado y tomar los pedidos", async () => {
  assert.equal((await bot("/bot/estado", estado)).s, 200);
  for (const x of [{ k: otra }, { que: "entrar" }, { firmado: { staff: [OTRO] } }]) assert.equal((await bot("/bot/estado", estado, x)).s, 401);
  assert.equal((await bot("/bot/tomar", {}, { ts: Date.now() - 3 * 60e3 })).s, 400); assert.equal((await pedir("/bot/tomar", { cuerpo: {} })).s, 400);
});
test("se entra con un link del bot, y nada más", async () => {
  for (const p of [link(ULI, { k: otra }), link(ULI, { que: "bot" }), link(ULI, { v: Date.now() - 1 }), "a.b", null, link("x")]) assert.equal((await pedir("/entrar", { cuerpo: { pase: p } })).s, 401);
  const r = await pedir("/entrar", { cuerpo: { pase: link(ULI) } }); assert.equal(r.s, 200); assert.match(r.g, /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await pedir("")).s, 401); const cookie = r.g.split(";")[0], v = await pedir("", { cookie }); assert.deepEqual(v.d.datos, { hola: 1 }); assert.equal(v.d.yo.nombre, "Uli ñ"); assert.ok(!("staff" in v.d));
  assert.equal((await pedir("", { cookie: cookie.slice(0, -3) + "AAA" })).s, 401);
});
test("el que no está en el staff no ve ni pide, aunque tenga la cookie", async () => {
  const cookie = await entrar(OTRO); assert.equal((await pedir("", { cookie })).s, 403); assert.equal((await pedir("/pedir", { cookie, cuerpo: { tipo: "cancelar", datos: {} } })).s, 403); assert.ok(![...m.keys()].some((k) => k.startsWith("staff/cola/")));
});
test("un pedido llega una sola vez y con el nombre de quien lo hizo", async () => {
  const cookie = await entrar(ULI), p = { tipo: "cancelar", datos: { partido: "9" }, quien: OTRO };
  assert.equal((await pedir("/pedir", { cookie, cuerpo: p, origen: "https://malo.com" })).s, 403); assert.equal((await pedir("/pedir", { cookie, cuerpo: p, origen: null })).s, 403);
  for (const x of [{ tipo: "borrar", datos: {} }, { tipo: "cancelar" }, { tipo: "cancelar", datos: [] }]) assert.equal((await pedir("/pedir", { cookie, cuerpo: x })).s, 400);
  const { d } = await pedir("/pedir", { cookie, cuerpo: p }), l = (await bot("/bot/tomar", {})).d.pedidos; assert.equal(l.length, 1); assert.deepEqual([l[0].id, l[0].quien, l[0].datos], [d.id, ULI, { partido: "9" }]);
  assert.deepEqual((await bot("/bot/tomar", {})).d.pedidos, []);
  for (let i = 0; i < 10; i++) assert.equal((await pedir("/pedir", { cookie, cuerpo: p })).s, 200); assert.equal((await pedir("/pedir", { cookie, cuerpo: p })).s, 429); await bot("/bot/tomar", {});
  const ahora = Date.now; Date.now = () => ahora() + 13 * 60e3; try { assert.equal((await pedir("/pedir", { cookie, cuerpo: p })).s, 503); } finally { Date.now = ahora; }  // el bot no contesta
});

test("sumate: llega al bot, se borra recién cuando avisó, uno por día y sin robots", async () => {
  const mandar = async (c, { ip = "1.1.1.1", origen = U } = {}) => { const r = await worker.fetch(new Request(U + "/api/sumate", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip, ...(origen ? { Origin: origen } : {}) }, body: JSON.stringify(c) }), env, {}); return { s: r.status, d: await r.json() }; };
  const yo = { nick: "ark", discord: "pota", puesto: "volante", horarios: "a la  noche", cuenta: "x".repeat(900) };
  assert.equal((await mandar(yo, { origen: "https://malo.com" })).s, 403); assert.equal((await mandar({ nick: "a" })).s, 400);
  assert.equal((await mandar({ ...yo, web: "http://spam" }, { ip: "9.9.9.9" })).s, 200); assert.deepEqual((await bot("/bot/tomar", {})).d.sumate, []);
  assert.equal((await mandar(yo)).s, 200); assert.equal((await mandar(yo)).s, 429);
  const a = (await bot("/bot/tomar", {})).d.sumate; assert.equal(a.length, 1); assert.equal(a[0].datos.horarios, "a la noche"); assert.equal(a[0].datos.cuenta.length, 300);
  assert.equal((await bot("/bot/tomar", {})).d.sumate.length, 1); assert.deepEqual((await bot("/bot/tomar", { sumate_listos: [a[0].id, "../staff/estado"] })).d.sumate, []);
  assert.ok(![...m.keys()].some((k) => k.includes("1.1.1.1"))); assert.ok(m.has("staff/estado.json"));
  for (let i = 0; i < 20; i++) assert.equal((await mandar(yo, { ip: "2.2.2." + i })).s, 200); assert.equal((await mandar(yo, { ip: "3.3.3.3" })).s, 429);
});

test("cualquiera puede preguntar si el bot está vivo, y no se entera de nada más", async () => {
  await bot("/bot/estado", { ...estado, en: "hosting" }); const r = await (await worker.fetch(new Request(U + "/api/bot"), env, {})).json();
  assert.deepEqual(Object.keys(r).sort(), ["en", "hace"]); assert.equal(r.en, "hosting"); assert.ok(r.hace < 5);
});
