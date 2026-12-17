// Prueba manual de la página real del editor con las recs de los casos A y B (hace falta: npm i jsdom). Correr: node tests/pagina.smoke.js
// (las rutas son las de quien lo escribió: ajustá ROOT y REC)
const { JSDOM, VirtualConsole } = require("jsdom");
const fs = require("fs"), path = require("path");
const ROOT = "/home/claude/work/rivercamp";
const REC = "/home/claude/work/riverbot/analizador/tests/fixtures/";
const vc = new VirtualConsole();
const errores = [];
vc.on("jsdomError", (e) => errores.push("jsdomError: " + (e.detail && e.detail.message || e.message)));
vc.on("error", (...a) => errores.push("console.error: " + a.map(String).join(" ").slice(0, 200)));
(async () => {
  const dom = await JSDOM.fromFile(path.join(ROOT, "editor.html"), { runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.MessageChannel = MessageChannel; w.performance = performance; w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
      w.fetch = (u) => Promise.resolve({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, "datos.json"), "utf8")), arrayBuffer: async () => new ArrayBuffer(0) });
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
    } });
  const w = dom.window;
  await new Promise((r) => w.addEventListener("load", r));
  await new Promise((r) => setTimeout(r, 400)); // el fetch del plantel
  for (const [rec, marcas, quiero] of [
    ["ofi_ahpl.hbr2", [["2", "1T"]], "River 2 - 2"],
    ["ofi_lihax_partidazo.hbr2", [["1", "1T"]], "River 4 - 4"],
  ]) {
    const buf = fs.readFileSync(REC + rec);
    await w.eval("abrir")(rec, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    const t0 = w.document.getElementById("como-queda").textContent.replace(/\s+/g, " ");
    console.log(`\n== ${rec}\nANTES (marcado por defecto):`, t0.slice(0, 260));
    for (const [i, t] of marcas) {
      const sel = w.document.querySelector(`#partidos select[data-i="${+i - 1}"]`);
      sel.value = t; sel.dispatchEvent(new w.Event("change"));
    }
    const d = w.document;
    console.log("DESPUÉS:", d.getElementById("como-queda").textContent.replace(/\s+/g, " ").slice(0, 420));
    console.log("tiempos →", d.getElementById("paso-tiempos").textContent.replace(/\s+/g, " ").slice(0, 160));
    console.log("¿muestra", quiero, "?", d.getElementById("como-queda").textContent.replace(/\s+/g, " ").includes(quiero));
    console.log("botón 'solo 1T y 2T' habilitado:", !d.getElementById("solo-tiempos").disabled);
  }
  console.log("\nerrores de la página:", errores.length ? errores.slice(0, 5) : "ninguno");
  process.exit(0);
})().catch((e) => { console.log("FALLÓ", e); process.exit(1); });
setTimeout(() => { console.log("timeout"); process.exit(2); }, 120000);
