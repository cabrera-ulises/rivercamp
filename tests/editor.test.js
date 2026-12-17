// El editor de recs con las recs reales de los casos A y B: ejecuta el mismo leer() de la página (con el lector de editor/hax-api.js)
// y las cuentas de editor/tiempos.js. Las recs NO están en este repo (es público): se buscan en RECS_DIR o en ../riverbot/analizador/tests/fixtures.
// Correr: node --test --test-force-exit tests/editor.test.js   (el canal de mensajes de la página mantiene vivo el proceso)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const T = require("../editor/tiempos.js");

const DIRS = [process.env.RECS_DIR, path.join(__dirname, "..", "..", "riverbot", "analizador", "tests", "fixtures")].filter(Boolean);
const dir = DIRS.find((d) => fs.existsSync(path.join(d, "ofi_ahpl.hbr2")));
const plantel = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "datos.json"), "utf8")).plantel.map((p) => p.nombre);

// ---- la página, sin navegador: se saca leer() del propio editor.html ----
let leer = null;
if (dir) {
  const html = fs.readFileSync(path.join(__dirname, "..", "editor.html"), "utf8");
  const a = html.indexOf("const inmediato = (() => {");
  const b = html.indexOf("async function abrir(");
  const codigo = html.slice(a, b);
  globalThis.window = globalThis;
  globalThis.JSON5 = globalThis.JSON5 || { parse: JSON.parse, stringify: JSON.stringify };
  const pako = require("../editor/pako.min.js");
  globalThis.pako = pako;
  const hax = require("../editor/hax-api.js");
  const abc = typeof hax === "function" ? hax : hax.abcHaxballAPI;
  const API = abc(globalThis);
  leer = new Function("API", "FPS", "lado", "performance", `${codigo}\nreturn leer;`)(API, 60, (t) => (t === 1 ? "r" : t === 2 ? "b" : ""), performance);
}

async function leerRec(nombre) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(dir, nombre)));
  return (await leer(bytes, null)).segmentos;
}
const numerar = (seg) => new Map(seg.map((s, i) => [i, i + 1]));
const marcar = (...pares) => new Map(pares.map(([i, t]) => [i - 1, t])); // por número de partido (desde 1)

test("A · los partidos y los jugadores que lee el editor", { skip: !dir }, async () => {
  const seg = await leerRec("ofi_ahpl.hbr2");
  assert.equal(seg.length, 4);
  assert.deepEqual(seg.map((s) => s.marcador.join("-")), ["0-0", "1-0", "0-2", "0-1"]);
  assert.ok(Object.keys(seg[2].jugadores).length >= 8, "debería haber visto a los jugadores de cada equipo");
});

test("A · el editor: 2+3,4 da River 2-2 (1T 1-2, 2T 1-0), con el gol del Partido 2 en disputa", { skip: !dir }, async () => {
  const seg = await leerRec("ofi_ahpl.hbr2");
  const r = T.armar(seg, numerar(seg), marcar([2, "1T"], [3, "1T"], [4, "2T"]), new Set(), { plantel });
  assert.equal(r.texto, "2+3,4");
  assert.equal(r.river.lado, "r");
  assert.deepEqual(r.tiempos.map((t) => [t.river, t.rival]), [[1, 2], [1, 0]]);
  assert.deepEqual([r.global.river, r.global.rival], [2, 2]);
  assert.deepEqual(r.disputados.map((g) => [g.autor, g.n, g.deRiver]), [["Eze_#CAI", 2, true]]);
  assert.deepEqual([r.sinDisputa.river, r.sinDisputa.rival], [1, 2]);
  assert.deepEqual(r.inciertos, []);
});

test("A · lo que mostraba antes (sumar por color) ya no pasa: 3,4 da River 1-2", { skip: !dir }, async () => {
  const seg = await leerRec("ofi_ahpl.hbr2");
  const r = T.armar(seg, numerar(seg), marcar([3, "1T"], [4, "2T"]), new Set(), { plantel });
  assert.deepEqual([r.global.river, r.global.rival], [1, 2]);
  assert.deepEqual([r.global.rojo, r.global.azul], [1, 2]); // en colores del 1T, ya con el 2T dado vuelta (antes: 0-3)
  assert.deepEqual(r.sugerencias.map((s) => [s.n, s.tiempo]), [[2, "1T"]]); // el pedazo se propone, no se suma solo
});

test("A · el orden de marcado no importa y la «i» da vuelta un pedazo", { skip: !dir }, async () => {
  const seg = await leerRec("ofi_ahpl.hbr2");
  const num = numerar(seg);
  assert.equal(T.armar(seg, num, marcar([4, "2T"], [3, "1T"], [2, "1T"]), new Set(), { plantel }).texto, "2+3,4");
  const inv = T.armar(seg, num, marcar([3, "1T"], [4, "2T"]), new Set([3]), { plantel });
  assert.equal(inv.texto, "3,4i");
  assert.deepEqual([inv.global.rojo, inv.global.azul], [0, 3]); // sumado sin dar vuelta, como el botón ↔
});

test("A · si el plantel no se conoce, pregunta de qué lado jugó River (no inventa)", { skip: !dir }, async () => {
  const seg = await leerRec("ofi_ahpl.hbr2");
  const r = T.armar(seg, numerar(seg), marcar([2, "1T"], [3, "1T"], [4, "2T"]), new Set(), { plantel: [] });
  assert.equal(r.river.lado, null);
  assert.deepEqual([r.global.rojo, r.global.azul], [2, 2]);
  const r2 = T.armar(seg, numerar(seg), marcar([2, "1T"], [3, "1T"], [4, "2T"]), new Set(), { plantel: [], river: "b" });
  assert.deepEqual([r2.global.river, r2.global.rival], [2, 2]);
});

test("B · el editor: 1+2,3 da 1T 2-2 y global 4-4 (con River azul en el 1T y rojo en el 2T)", { skip: !dir }, async () => {
  const seg = await leerRec("ofi_lihax_partidazo.hbr2");
  const r = T.armar(seg, numerar(seg), marcar([1, "1T"], [2, "1T"], [3, "2T"]), new Set(), { plantel });
  assert.equal(r.texto, "1+2,3");
  assert.equal(r.river.lado, "b");
  assert.deepEqual(r.tiempos.map((t) => [t.river, t.rival]), [[2, 2], [2, 2]]);
  assert.deepEqual([r.global.river, r.global.rival], [4, 4]);
  assert.deepEqual(r.disputados.map((g) => [g.autor, g.n]), [["gabi", 1]]);
  assert.deepEqual([r.sinDisputa.river, r.sinDisputa.rival], [3, 4]);
});

test("B · sin el Partido 1: River 3-4 y se propone sumarlo", { skip: !dir }, async () => {
  const seg = await leerRec("ofi_lihax_partidazo.hbr2");
  const r = T.armar(seg, numerar(seg), marcar([2, "1T"], [3, "2T"]), new Set(), { plantel });
  assert.deepEqual([r.global.river, r.global.rival], [3, 4]);
  assert.deepEqual(r.sugerencias.map((s) => s.n), [1]);
});

test("solo un tiempo marcado: no hay cuenta ni texto", () => {
  const seg = [{ tiempo: 420, goles: [], marcador: [0, 0], jugadores: {} }];
  const r = T.armar(seg, new Map([[0, 1]]), new Map([[0, "1T"]]), new Set(), {});
  assert.equal(r.completo, false);
  assert.equal(r.texto, null);
});
