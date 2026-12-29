const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { contar, resumen } = require("../relato.js");
const g = (t, river, autor, contra) => ({ t, river, autor, contra: !!contra });
const p = (gf, gc, goles_detalle = [], o = {}) => ({ rival: "Pajaritos", gf, gc, goles_detalle, ts: 1, ...o });
test("remontada, con el gol del triunfo y los dos seguidos", () => {
  const r = contar(p(2, 1, [g(524, false, "x"), g(826, true, "bufa"), g(837, true, "arambarri")]));
  assert.equal(r.titulo, "Lo dimos vuelta"); assert.match(r.texto, /Perdíamos 1-0 contra Pajaritos y terminó 2-1\. El gol del triunfo fue a los 13:57, de arambarri\. Metimos dos en 11 segundos\. Goles: bufa y arambarri\./);
});
test("si el detalle no coincide con el resultado, no inventa", () => { const r = contar(p(3, 0, [g(1, false, "a"), g(2, true, "b")])); assert.equal(r.titulo, "Goleada y arco en cero"); assert.equal(r.texto, "3-0 contra Pajaritos."); });
test("DF, empate que se escapó, derrota y gol en contra", () => {
  assert.deepEqual(contar(p(3, 0, [], { df: { gana: "river" } })), { titulo: "Ganado por DF", texto: "Quedó 3-0 contra Pajaritos.", figura: null });
  assert.equal(contar(p(2, 2, [g(1, true, "a"), g(99, true, "b"), g(200, false), g(300, false)])).titulo, "Se nos escapó");
  assert.equal(contar(p(2, 3, [g(1, true, "a"), g(99, true, "b"), g(200, false), g(300, false), g(400, false)])).titulo, "Lo teníamos");
  assert.match(contar(p(1, 0, [g(832, true, "k", true)])).texto, /a los 13:52, en contra\.$/);
});
test("con los datos de verdad del club, todos salen con texto", () => {
  const l = JSON.parse(fs.readFileSync(path.join(__dirname, "../datos.json"))).resultados.filter((r) => r.tipo === "ofi" && Number.isFinite(r.gf));
  for (const r of l) { const x = contar(r); assert.ok(x.titulo && x.texto && !/undefined|null|NaN/.test(x.titulo + x.texto), JSON.stringify(x)); console.log(x.titulo, "|", x.texto); }
  console.log(resumen(l)); assert.match(resumen(l), /oficial/);
});
