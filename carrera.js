// «Tu temporada»: la historia de un jugador en unas pocas pantallas, para mirar y compartir (link: #temporada-de/nombre).
// Todo sale de datos.json (plantel → stats y carrera, que arma el bot). Va después de club.js y usa $, esc, slug, plantelActual y Escudos.
const Carrera = (() => {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches, DURA = 5200;
  const uno = (n, s, p) => `${n} ${n === 1 ? s : p}`, juntar = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " y " + l.at(-1));
  const fecha = (ts) => new Date(ts * 1000).toLocaleDateString("es-AR", {day: "numeric", month: "long", timeZone: "America/Argentina/Buenos_Aires"});
  const puede = (j) => !!(j && j.stats && j.carrera);
  const LUJO = {rf: ["RF", "RF"], olesPared: ["ole con la pared", "oles con la pared"], toqueToque: ["toque-toque", "toque-toque"], pasesFiltrados: ["pase filtrado", "pases filtrados"], falseos: ["falseo", "falseos"], centrosPared: ["centro con la pared", "centros con la pared"],
    desmarques: ["desmarque", "desmarques"], cuerpeosGanados: ["cuerpo a cuerpo ganado", "cuerpos a cuerpo ganados"], aguantadas: ["aguantada", "aguantadas"], esquineos: ["esquineo", "esquineos"], tuyaMia: ["pared con un compañero", "paredes con un compañero"],
    intercepciones: ["pelota cortada", "pelotas cortadas"], duelosGanados: ["duelo ganado", "duelos ganados"], tirosCortados: ["tiro tapado", "tiros tapados"], despejes: ["despeje", "despejes"]};

  // [{chico, grande, abajo, n (si es un número que sube), escudo}] — sólo lo que de verdad pasó
  function pantallas(j) {
    const s = j.stats, c = j.carrera, p = [], rival = (x) => (x && x.replace(/[ ?]/g, "") ? x : null);
    p.push({chico: "La temporada de", grande: j.nombre, abajo: `Empezó el ${fecha(c.desde.ts)}${rival(c.desde.rival) ? ` contra ${c.desde.rival}` : ""}.`, foto: j.avatar});
    const pp = s.pj - c.pg - c.pe; p.push({chico: "Te pusiste la camiseta", grande: s.pj, n: 1, unidad: s.pj === 1 ? "vez" : "veces", abajo: `${juntar([c.pg && uno(c.pg, "ganado", "ganados"), c.pe && uno(c.pe, "empatado", "empatados"), pp > 0 && uno(pp, "perdido", "perdidos")].filter(Boolean))}.`});
    if (s.goles) p.push({chico: "La metiste", grande: s.goles, n: 1, unidad: s.goles === 1 ? "vez" : "veces", abajo: c.dobles ? `En ${uno(c.dobles, "partido", "partidos")} hiciste dos o más.` : c.victima ? `Al que más le dolió: ${c.victima.rival}.` : ""});
    if (s.asist) p.push({chico: s.goles ? "Y la diste" : "La diste", grande: s.asist, n: 1, unidad: s.asist === 1 ? "asistencia" : "asistencias", abajo: s.asist > s.goles ? "Más pases gol que goles: jugás para el equipo." : ""});
    if (c.socio && c.socio.goles > 1) p.push({chico: "Tu socio en la cancha", grande: c.socio.nombre, abajo: `Entre los dos armaron ${uno(c.socio.goles, "gol", "goles")}.`});
    const l = Object.entries(s.lujos || {}).filter(([k, v]) => LUJO[k] && v > 1), def = new Set(["intercepciones", "despejes", "duelosGanados", "tirosCortados"]), at = l.filter(([k]) => !def.has(k)).sort((a, b) => b[1] - a[1])[0], de = l.filter(([k]) => def.has(k)).sort((a, b) => b[1] - a[1])[0];
    const x = at || de; if (x) p.push({chico: "Tu marca registrada", grande: x[1], n: 1, unidad: LUJO[x[0]][x[1] === 1 ? 0 : 1], abajo: at && de ? `Y atrás, ${de[1]} ${LUJO[de[0]][1]}.` : ""});
    if (c.mejor) { const m = c.mejor, h = [m.goles && uno(m.goles, "gol", "goles"), m.asist && uno(m.asist, "asistencia", "asistencias"), m.figura && "figura del partido"].filter(Boolean); p.push({chico: "Tu mejor partido", grande: `${m.gf} - ${m.gc}`, abajo: `${rival(m.rival) ? `Contra ${m.rival}, el` : "El"} ${fecha(m.ts)}: ${juntar(h)}.`, escudo: rival(m.rival)}); }
    if (s.mvp > 1) p.push({chico: "Fuiste la figura", grande: s.mvp, n: 1, unidad: "veces", abajo: ""});
    if (c.elo) p.push({chico: "En el ranking del club", grande: `${c.elo.puesto}º`, abajo: `Con ${c.elo.elo} puntos, entre ${c.elo.de}. Sube el que rinde más de lo esperado.`});
    p.push({fin: true, chico: "La temporada de", grande: j.nombre}); return p;
  }

  const d = document.createElement("dialog"); d.id = "carrera"; d.tabIndex = -1; d.setAttribute("aria-label", "Tu temporada"); document.body.append(d);
  let lista = [], i = 0, j = null, reloj = 0, queda = 0, desde = 0, quien = "";
  const css = document.createElement("style"); css.textContent = `
.mapa-calor h4{font:700 15px Barlow,sans-serif;margin:14px 0 6px;color:var(--gris)}.mapa-calor svg{display:block;width:100%;height:auto;border-radius:10px}.mapa-calor p{font-size:14px;margin:6px 0 0}

#carrera{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;color:#fff;background:#0e0c0f;overflow:hidden}
#carrera .luz{position:absolute;inset:-20%;background:radial-gradient(60% 46% at 78% 18%,rgba(226,30,42,.62),transparent 70%),radial-gradient(56% 44% at 10% 96%,rgba(226,30,42,.4),transparent 70%)}
#carrera .banda{position:absolute;left:-30%;right:-30%;top:50%;height:clamp(120px,24vh,230px);background:linear-gradient(180deg,#e8222e,#a80c16);transform:translateY(-50%) rotate(-14deg);opacity:.94}
#carrera .barras{position:absolute;z-index:3;top:max(12px,env(safe-area-inset-top));left:14px;right:14px;display:flex;gap:5px}#carrera .barras i{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.28);overflow:hidden}#carrera .barras b{display:block;height:100%;width:0;background:#fff}
#carrera .barras .ya b{width:100%}#carrera .barras .va b{animation:cbarra var(--dura) linear forwards}#carrera.pausa .barras .va b{animation-play-state:paused}@keyframes cbarra{to{width:100%}}
#carrera .cosa{position:relative;z-index:1;height:100%;display:grid;align-content:center;justify-items:center;text-align:center;gap:10px;padding:70px 24px 90px}
#carrera p{margin:0;color:#fff;font-weight:600;font-size:clamp(20px,3vw,28px);line-height:1.3;max-width:24em;text-wrap:balance}#carrera .chico{font-size:clamp(24px,3.6vw,36px);font-weight:700}
#carrera .gra{font:800 clamp(84px,19vw,220px)/.9 "Barlow Condensed",sans-serif;color:#fff;max-width:94vw;overflow-wrap:anywhere;text-shadow:0 10px 40px rgba(0,0,0,.35);font-variant-numeric:tabular-nums}#carrera .gra.nombre{font-size:clamp(56px,12vw,150px)}
#carrera .uni{font:700 clamp(30px,5vw,54px)/1 "Barlow Condensed",sans-serif;margin-top:-4px}#carrera img.foto{width:clamp(96px,14vw,150px);height:auto;aspect-ratio:1;border-radius:50%;margin:0;box-shadow:0 0 0 5px #fff,0 20px 50px #0009}#carrera .esc svg,#carrera .esc img{width:84px;height:84px;margin:0}
#carrera .cosa>*{animation:csube .55s cubic-bezier(.2,.8,.2,1) both}#carrera .cosa>:nth-child(2){animation-delay:.09s}#carrera .cosa>:nth-child(3){animation-delay:.18s}#carrera .cosa>:nth-child(4){animation-delay:.27s}@keyframes csube{from{opacity:0;transform:translateY(26px)}}
#carrera .nums{display:grid;grid-template-columns:repeat(4,1fr);gap:8px clamp(14px,4vw,44px);margin:6px 0 14px}#carrera .nums b{display:block;font:800 clamp(44px,8vw,84px)/1 "Barlow Condensed",sans-serif}#carrera .nums span{font-size:clamp(15px,2vw,20px);font-weight:600}
#carrera button{min-height:50px;padding:0 22px;border:0;border-radius:13px;font:700 18px Barlow,sans-serif;cursor:pointer;color:#17151a;background:#fff;box-shadow:0 10px 26px -8px #000}#carrera button.osc{color:#fff;background:#211c24}#carrera .bot{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
#carrera:focus{outline:0}#carrera .cerrar{position:absolute;width:auto;height:auto;left:auto;z-index:4;top:calc(max(12px,env(safe-area-inset-top)) + 14px);right:14px;background:#0007;color:#fff;box-shadow:none;min-height:44px;padding:0 16px;font-size:16px}#carrera .lado{position:absolute;z-index:2;top:80px;bottom:0;width:36%;padding:0;background:none;box-shadow:none;border-radius:0}#carrera .atras{left:0}#carrera .sigue{right:0;width:64%}
#carrera.fin .lado{display:none}#carrera :focus-visible{outline:3px solid #fff;outline-offset:-5px}
@media (prefers-reduced-motion:reduce){#carrera .cosa>*{animation:none}#carrera .barras .va b{animation:none;width:100%}}`; document.head.append(css);

  function sube(e, hasta) {
    if (quieto || hasta < 2) return; const t0 = performance.now(), dur = Math.min(1100, 350 + hasta * 40);
    const paso = (t) => { if (!e.isConnected) return; const k = Math.min(1, (t - t0) / dur); e.textContent = Math.max(1, Math.round(hasta * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(paso); }; e.textContent = 1; requestAnimationFrame(paso);
  }
  function pintar() {
    clearTimeout(reloj); const x = lista[i], s = j.stats; d.classList.toggle("fin", !!x.fin); d.classList.remove("pausa"); d.style.setProperty("--dura", DURA + "ms");
    d.innerHTML = `<div class="luz"></div><div class="banda"></div><div class="barras" aria-hidden="true">${lista.map((_, k) => `<i class="${k < i ? "ya" : k === i ? "va" : ""}"><b></b></i>`).join("")}</div><button type="button" class="cerrar">Cerrar</button>
      <button type="button" class="lado atras" aria-label="Anterior"${i ? "" : " disabled"}></button><button type="button" class="lado sigue" aria-label="Siguiente"></button>
      <div class="cosa" aria-live="polite">${x.foto ? `<img class="foto" src="${esc(x.foto)}" alt="" width="128" height="128">` : ""}<p class="chico">${esc(x.chico)}</p><div class="gra${typeof x.grande === "number" || /^[\d º-]+$/.test(x.grande) ? "" : " nombre"}">${esc(String(x.grande))}</div>${x.unidad ? `<p class="uni">${esc(x.unidad)}</p>` : ""}${x.escudo ? `<div class="esc">${Escudos.de(x.escudo)}</div>` : ""}
      ${x.fin ? `<div class="nums"><div><b>${s.pj}</b><span>partidos</span></div><div><b>${s.goles}</b><span>goles</span></div><div><b>${s.asist}</b><span>asistencias</span></div><div><b>${s.mvp}</b><span>${s.mvp === 1 ? "figura" : "figuras"}</span></div></div><div class="bot"><button type="button" data-que="link">Compartir</button><button type="button" data-que="foto">Bajar la imagen</button><button type="button" class="osc" data-que="otra">Verla de nuevo</button></div>` : x.abajo ? `<p>${esc(x.abajo)}</p>` : ""}</div>`;
    const f = d.querySelector(".foto"); if (f) f.onerror = () => f.remove();
    if (x.n) sube(d.querySelector(".gra"), x.grande);
    d.querySelector(".cerrar").onclick = () => d.close(); d.querySelector(".atras").onclick = () => mover(-1); d.querySelector(".sigue").onclick = () => mover(1);
    d.querySelectorAll("[data-que]").forEach((b) => (b.onclick = () => ({link: compartir, foto: bajar, otra: () => { i = 0; pintar(); }})[b.dataset.que](b)));
    if (x.fin) d.querySelector("[data-que]").focus(); else { d.focus({preventScroll: true}); if (!quieto) andar(DURA); }
  }
  function andar(ms) { queda = ms; desde = performance.now(); clearTimeout(reloj); reloj = setTimeout(() => mover(1), ms); }
  function mover(k) { const n = i + k; if (n < 0 || n >= lista.length) return; i = n; pintar(); }
  // con el dedo apretado se queda quieta
  d.addEventListener("pointerdown", (e) => { if (!e.target.closest(".lado") || lista[i].fin || quieto) return; clearTimeout(reloj); queda -= performance.now() - desde; d.classList.add("pausa"); });
  for (const q of ["pointerup", "pointercancel"]) d.addEventListener(q, () => { if (d.classList.contains("pausa")) { d.classList.remove("pausa"); andar(Math.max(300, queda)); } });
  document.addEventListener("keydown", (e) => { if (!d.open) return; if (e.key === "ArrowRight") mover(1); if (e.key === "ArrowLeft") mover(-1); });
  const link = () => `${location.origin}${location.pathname}#temporada-de/${encodeURIComponent(quien)}`;
  async function compartir(b) { try { if (navigator.share) await navigator.share({title: `La temporada de ${j.nombre} · River Camp #5`, url: link()}); else { await navigator.clipboard.writeText(link()); b.textContent = "Link copiado"; } } catch { /* se canceló */ } }

  // la imagen para subir a una historia: 1080 × 1920, dibujada acá (sin la foto de Discord, que no se puede copiar a un dibujo)
  function dibujar() {
    const c = document.createElement("canvas"); c.width = 1080; c.height = 1920; const g = c.getContext("2d"), s = j.stats, k = j.carrera, F = (n, p = 800) => `${p} ${n}px "Barlow Condensed",sans-serif`;
    g.fillStyle = "#0e0c0f"; g.fillRect(0, 0, 1080, 1920);
    for (const [x, y, r, a] of [[880, 300, 900, 0.6], [80, 1840, 900, 0.42]]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(226,30,42,${a})`); q.addColorStop(1, "rgba(226,30,42,0)"); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920); }
    g.save(); g.translate(540, 700); g.rotate(-0.24); const q = g.createLinearGradient(0, -190, 0, 190); q.addColorStop(0, "#e8222e"); q.addColorStop(1, "#a80c16"); g.fillStyle = q; g.fillRect(-900, -190, 1800, 380); g.restore();
    g.fillStyle = "#fff"; g.textAlign = "center"; g.font = F(58, 700); g.fillText("La temporada de", 540, 520); let n = 210; do { g.font = F(n); n -= 6; } while (g.measureText(j.nombre).width > 980 && n > 60); g.fillText(j.nombre, 540, 760);
    [[s.pj, "partidos"], [s.goles, "goles"], [s.asist, "asistencias"], [s.mvp, s.mvp === 1 ? "vez figura" : "veces figura"]].forEach(([v, t], z) => { const x = z % 2 ? 790 : 290, y = 1130 + (z >> 1) * 260; g.font = F(190); g.fillText(v, x, y); g.font = F(48, 700); g.fillText(t, x, y + 58); });
    const abajo = [k.socio && k.socio.goles > 1 && `Socio: ${k.socio.nombre}`, k.elo && `${k.elo.puesto}º del ranking`].filter(Boolean).join("   "); g.font = F(50, 700); if (abajo) g.fillText(abajo, 540, 1600, 980);
    g.font = F(56); g.fillText("RIVER CAMP #5", 540, 1770); g.font = F(38, 700); g.fillText("rivercamp.pages.dev", 540, 1824); return c;
  }
  async function bajar(b) {
    try { await Promise.all([document.fonts.load('800 60px "Barlow Condensed"'), document.fonts.load('700 60px "Barlow Condensed"')]); } catch { /* va con otra letra */ }
    dibujar().toBlob((x) => { if (!x) return; const a = document.createElement("a"); a.href = URL.createObjectURL(x); a.download = `temporada-${quien}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); b.textContent = "Imagen bajada"; }, "image/png");
  }
  function abrir(clave) {
    const x = plantelActual.find((y) => slug(y.nombre) === clave); if (!puede(x)) return false;
    j = x; quien = clave; lista = pantallas(x); i = 0; if ($("ficha").open) $("ficha").close(); history.replaceState(history.state, "", `#temporada-de/${encodeURIComponent(clave)}`); pintar(); if (!d.open) d.showModal(); return true;
  }
  d.addEventListener("close", () => { clearTimeout(reloj); if (location.hash.startsWith("#temporada-de/")) history.replaceState(history.state, "", hashDeAca()); });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-carrera]"); if (b) abrir(b.dataset.carrera); });
  const enlace = () => { const m = /^#temporada-de\/(.+)/.exec(location.hash); if (m) abrir(decodeURIComponent(m[1])); };
  addEventListener("popstate", enlace); // el plantel se arma cuando llegan los datos: por link hay que esperarlo
  if (location.hash.startsWith("#temporada-de/")) { let n = 0; const t = setInterval(() => { if (plantelActual.length || ++n > 150) { clearInterval(t); enlace(); } }, 100); }
  // el mapa de calor de la ficha: 24 x 12 cuadros, atacando a la derecha (0 nunca, z donde más estuvo)
  function calor(c) {
    const m = String(c.mapa || ""); if (!/^[0-9a-z]{288}$/.test(m)) return "";
    let r = "", ata = 0, tot = 0; for (let i = 0; i < 288; i++) { const v = parseInt(m[i], 36) / 35, x = i % 24; tot += v; if (x >= 16) ata += v; if (v) r += `<rect x="${x * 10}" y="${Math.floor(i / 24) * 10}" width="10.4" height="10.4" fill="#ff2b3a" fill-opacity="${(v * 0.95).toFixed(2)}"/>`; }
    return `<div class="mapa-calor"><h4>Por dónde juega</h4><svg viewBox="0 0 240 120" role="img" aria-label="Mapa de calor atacando a la derecha: ${Math.round((100 * ata) / (tot || 1))}% en el último tercio"><rect width="240" height="120" fill="#1c3a1d"/><g filter="url(#difumina)">${r}</g><path d="M120 0V120M1 1H239V119H1Z" fill="none" stroke="#fff6" stroke-width="1.2"/><circle cx="120" cy="60" r="18" fill="none" stroke="#fff6" stroke-width="1.2"/><defs><filter id="difumina" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation="4"/></filter></defs></svg><p>Ataca hacia la derecha. Sus últimos ${c.pj} partidos con rec.</p></div>`;
  }
  return {abrir, puede, calor, pantallas, dibujar};
})();
