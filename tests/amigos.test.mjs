// Amigos del club en _worker.js, con un R2 y un Discord de mentira. node --test tests/amigos.test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "_worker.js"), "utf8");
const worker = (await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"))).default;
const CLUB = { id: "1541960323425112154", app: "1577412528210845717" };
export function r2() { const m = new Map(); return { m, async put(k, v, o) { m.set(k, { key: k, uploaded: new Date(), customMetadata: o?.customMetadata }); }, async delete(k) { for (const x of [].concat(k)) m.delete(x); }, async list({ prefix }) { return { objects: [...m.values()].filter((o) => o.key.startsWith(prefix)) }; } }; }
const gente = { "llave-de-uli-1234": { u: { id: "100000000000000001", global_name: "Uli ñ 🐔", username: "pota", avatar: "a".repeat(32) }, app: CLUB.app, g: [CLUB.id] },
  "llave-de-igna-123": { u: { id: "100000000000000002", username: "igna" }, app: CLUB.app, g: ["1", CLUB.id] },
  "llave-de-afuera-1": { u: { id: "100000000000000003", username: "otro" }, app: CLUB.app, g: ["1"] },
  "llave-de-otra-app": { u: { id: "100000000000000001", username: "pota" }, app: "999", g: [CLUB.id] } };
globalThis.fetch = async (url, o = {}) => {
  if (String(url).endsWith("/datos.json")) return Response.json({ discord: CLUB, proximos: globalThis.prox || [] });
  const p = gente[(o.headers?.Authorization || "").slice(7)]; if (!p) return new Response("", { status: 401 });
  return Response.json(url.endsWith("/guilds") ? p.g.map((id) => ({ id })) : { application: { id: p.app }, user: p.u });
};
const env = { CLIPS: r2(), CLIP_UPLOAD_TOKEN: "secreto-de-prueba" };
const pedir = async (m, ruta, { pase, cuerpo, e = env } = {}) => { const r = await worker.fetch(new Request("https://x.dev/api/amigos" + ruta, { method: m, headers: pase ? { Authorization: "Bearer " + pase } : {}, body: cuerpo ? JSON.stringify(cuerpo) : undefined }), e, { waitUntil: (p) => p }); return { s: r.status, d: await r.json() }; };
const entrar = (llave) => pedir("POST", "/entrar", { cuerpo: { llave } });

test("sólo entran los del server, con la app del club", async () => {
  assert.equal((await entrar("llave-de-afuera-1")).s, 403); assert.equal((await entrar("llave-de-otra-app")).s, 403); assert.equal((await entrar("llave-que-no-existe")).s, 401); assert.equal((await entrar("x")).s, 400);
  const r = await entrar("llave-de-uli-1234"); assert.equal(r.s, 200); assert.equal(r.d.nombre, "Uli ñ 🐔"); assert.ok(!JSON.stringify(r.d).includes("llave-de"));
});
test("sin pase, o con uno tocado, vencido o de otro secreto, no se ve nada", async () => {
  const { d: { pase } } = await entrar("llave-de-uli-1234"), [c, f] = pase.split(".");
  const otro = Buffer.from(JSON.stringify({ id: "100000000000000002", n: "x", v: Date.now() + 1e9 })).toString("base64url");
  for (const p of [undefined, "a.b", `${otro}.${f}`, `${c}.${f.slice(0, -2)}AA`, "secreto-de-prueba"]) { assert.equal((await pedir("GET", "", { pase: p })).s, 401); assert.equal((await pedir("PUT", "/yo", { pase: p, cuerpo: { estado: "menu" } })).s, 401); }
  assert.equal((await pedir("GET", "", { pase, e: { ...env, CLIP_UPLOAD_TOKEN: "otro" } })).s, 401);
  const ahora = Date.now; Date.now = () => ahora() + 31 * 864e5; try { assert.equal((await pedir("GET", "", { pase })).s, 401); } finally { Date.now = ahora; }
});
test("se ve lo que cada uno manda, se borra y vence", async () => {
  const uli = (await entrar("llave-de-uli-1234")).d.pase, igna = (await entrar("llave-de-igna-123")).d.pase;
  assert.deepEqual((await pedir("GET", "", { pase: igna })).d.amigos, []);
  await pedir("PUT", "/yo", { pase: uli, cuerpo: { estado: "sala", codigo: "AbC123_x", sala: "  Ofi   vs LST  ", id: "100000000000000002" } });
  assert.deepEqual((await pedir("GET", "", { pase: igna })).d.amigos, [{ id: "100000000000000001", nombre: "Uli ñ 🐔", avatar: "a".repeat(32), estado: "sala", codigo: "AbC123_x", sala: "Ofi vs LST" }]);
  assert.deepEqual((await pedir("GET", "", { pase: uli })).d.amigos, []);  // a uno mismo no
  await pedir("PUT", "/yo", { pase: uli, cuerpo: { estado: "sala", codigo: '"><b>', sala: "Secreta" } });
  assert.deepEqual((await pedir("GET", "", { pase: igna })).d.amigos.map((x) => [x.codigo, x.sala]), [[undefined, undefined]]);  // sin código, tampoco el nombre
  assert.equal((await pedir("PUT", "/yo", { pase: uli, cuerpo: { estado: "x" } })).s, 400);
  env.CLIPS.m.get("amigos/100000000000000001").uploaded = new Date(Date.now() - 7 * 60e3); assert.deepEqual((await pedir("GET", "", { pase: igna })).d.amigos, []); assert.equal(env.CLIPS.m.size, 0);
  await pedir("PUT", "/yo", { pase: uli, cuerpo: { estado: "menu" } }); await pedir("DELETE", "/yo", { pase: uli }); assert.equal(env.CLIPS.m.size, 0);
});

test("el marcador en vivo: sólo con pase, sólo del partido programado y a su hora, y sin decir quién lo manda", async () => {
  const { d: { pase } } = await entrar("llave-de-uli-1234"), ts = Math.floor(Date.now() / 1000) - 600, guardado = new Map(), e = { ...env, CLIPS: { ...env.CLIPS, async put(k, v) { guardado.set(k, v); }, async get(k) { return guardado.has(k) ? { json: async () => JSON.parse(guardado.get(k)) } : null; } } };
  const ver = async () => (await worker.fetch(new Request("https://x.dev/api/vivo"), e, {})).json(), va = (cuerpo, p = pase) => pedir("PUT", "/vivo", { pase: p, cuerpo, e });
  assert.deepEqual(await ver(), {}); globalThis.prox = [{ ts, rival: "Boca" }, { ts: ts + 90000 }];
  assert.equal((await va({ partido: ts, gf: 1, gc: 0 }, "a.b")).s, 401); assert.equal((await va({ partido: ts, gf: -1, gc: 0 })).s, 400); assert.equal((await va({ partido: ts, gf: "1", gc: 0 })).s, 400);
  assert.equal((await va({ partido: ts + 90000, gf: 1, gc: 0 })).s, 409); assert.equal((await va({ partido: ts + 5, gf: 1, gc: 0 })).s, 409);
  assert.equal((await va({ partido: ts, gf: 2, gc: 1 })).s, 200); assert.deepEqual(await ver(), { partido: ts, gf: 2, gc: 1 });
  const ahora = Date.now; Date.now = () => ahora() + 7 * 6e4; try { assert.deepEqual(await ver(), {}); } finally { Date.now = ahora; }
});
