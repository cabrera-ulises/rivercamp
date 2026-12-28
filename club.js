// El buscador, la página de cada rival, los logros y comparar jugadores. Va después del script de index.html y usa sus funciones
// ($, esc, slug, corta, anio, dia, competencia, plantelActual, abrirFicha, abrirPartido, abrirChat) y Escudos.
const Club = (() => {
  let d = {}, rivales = [];
  const uno = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const letra = (r) => (r.gf > r.gc ? "g" : r.gf === r.gc ? "e" : "p"), COMO = {g: "Ganamos", e: "Empatamos", p: "Perdimos"};
  const cerrarAfuera = (id) => $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).close(); });
  const poner = (hash) => history.replaceState(history.state, "", hash);

  // si el bot todavía no mandó la lista completa, se arma con los partidos que hay
  function armarRivales(lista) {
    const m = new Map();
    for (const r of lista || []) {
      if (!r.rival || !["ofi", "amistoso"].includes(r.tipo)) continue;
      const k = Escudos.llave(r.rival), c = m.get(k) || {nombre: r.rival, pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, goles: {}, partidos: []};
      c.pj++; c[{g: "pg", e: "pe", p: "pp"}[letra(r)]]++; c.gf += r.gf; c.gc += r.gc; c.partidos.push(r);
      for (const g of r.goleadores || []) if (!/\(en contra\)/.test(g)) c.goles[g] = (c.goles[g] || 0) + 1;
      m.set(k, c);
    }
    return [...m.values()].map((c) => ({...c, goleadores: Object.entries(c.goles).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nombre, goles]) => ({nombre, goles}))})).sort((a, b) => b.pj - a.pj);
  }

  /* ---------- rivales ---------- */
  let todosLosRivales = false;
  function pintarRivales() {
    $("rivales").hidden = !rivales.length;
    const l = todosLosRivales ? rivales : rivales.slice(0, 8);
    $("lista-rivales").innerHTML = l.map((c) => `<li><button type="button" data-rival="${esc(slug(c.nombre))}" aria-haspopup="dialog">${Escudos.de(c.nombre)}<b>${esc(c.nombre)}</b>
      <span>${c.pj === 1 ? `${COMO[letra(c.partidos[0])]} ${c.partidos[0].gf} - ${c.partidos[0].gc}` : `${uno(c.pg, "ganado", "ganados")}, ${uno(c.pe, "empatado", "empatados")}, ${uno(c.pp, "perdido", "perdidos")}`}</span></button></li>`).join("");
    $("mas-rivales").hidden = todosLosRivales || rivales.length <= 8; $("mas-rivales").textContent = `Ver los ${rivales.length} rivales`;
  }
  function abrirRival(clave) {
    const c = rivales.find((x) => slug(x.nombre) === clave); if (!c) return false;
    const ult = c.partidos[0], prox = (d.proximos || []).find((p) => p.rival && Escudos.llave(p.rival) === Escudos.llave(c.nombre) && p.ts > Date.now() / 1000);
    const frase = c.pg > c.pp ? `Les ganamos más de lo que perdimos.` : c.pg < c.pp ? `Nos ganaron más veces ellos.` : `Venimos parejos.`;
    $("rival-cuerpo").innerHTML = `<div class="duelo-r"><div>${Escudos.river}<b>River</b></div><strong>${c.pg} - ${c.pp}<small>${c.pe ? uno(c.pe, "empate", "empates") : "partidos ganados"}</small></strong><div>${Escudos.de(c.nombre)}<b id="rival-nombre">${esc(c.nombre)}</b></div></div>
      <p>${uno(c.pj, "partido", "partidos")}, ${c.gf} goles a favor y ${c.gc} en contra. ${c.pj > 1 ? frase : ""}</p>
      ${prox ? `<p class="aviso-r">Se vuelven a cruzar el ${esc(dia(prox.ts))} a las ${esc(hora(prox.ts))}.</p>` : ""}
      ${c.goleadores.length ? `<div class="lujos"><h4>Nuestros goles contra ellos</h4><ul>${c.goleadores.map((g) => `<li><b>${g.goles}</b> ${esc(g.nombre)}</li>`).join("")}</ul></div>` : ""}
      <ul class="cruces">${c.partidos.map((r) => { const hay = r.id && todos.some((x) => x.id === r.id), dentro = `<b class="goles ${letra(r) === "p" ? "" : letra(r)}">${r.gf} - ${r.gc}</b><span>${esc(competencia(r))}${r.modo ? `, ${esc(r.modo)}` : ""}<small>${r.ts ? esc(dia(r.ts)) + " de " + anio(r.ts) : ""}</small></span>`;
        return `<li>${hay ? `<button type="button" data-ver-cruce="${esc(r.id)}">${dentro}<i>Ver</i></button>` : `<div>${dentro}</div>`}</li>`; }).join("")}</ul>
      <div class="acciones"><button type="button" data-compartir="rival/${esc(clave)}">Compartir</button><button type="button" data-cierra>Cerrar</button></div>`;
    poner(`#rival/${encodeURIComponent(clave)}`); if (!$("rival").open) $("rival").showModal(); $("rival").scrollTop = 0;
    return true;
  }

  /* ---------- logros: se ganan solos con las recs ---------- */
  // el ganador de cada semana viene como partido y número de gol; el autor está en ese partido
  const golazos = (j) => Object.values(d.goles_semana || {}).filter((s) => { const g = s?.ganador, r = g && todos.find((x) => x.id === g.r), autor = g?.autor || r?.goles_detalle?.[g.i]?.autor; return autor && slug(autor) === slug(j.nombre); }).length;
  const LOGROS = [
    {k: "pj", n: "Partidos", icono: "M5 4h14v5a7 7 0 0 1-14 0zM9 20h6M12 16v4", metas: [[1, "Debut"], [10, "De la casa"], [25, "Fijo en el equipo"], [50, "Referente"], [100, "Cien veces River"]]},
    {k: "goles", n: "Goles", icono: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l4 3-1.5 4.5h-5L8 11z", metas: [[1, "Primer gol"], [10, "Diez gritos"], [25, "Goleador"], [50, "Medio siglo"]]},
    {k: "asist", n: "Asistencias", icono: "M4 17l9-9M13 8h-6M13 8v6M15 18h5", metas: [[1, "Primer pase gol"], [10, "Socio ideal"], [25, "El que las pone"], [50, "Cerebro"]]},
    {k: "mvp", n: "Figura", icono: "M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z", metas: [[1, "Figura de la cancha"], [5, "Costumbre"], [15, "Imparable"]]},
    {k: "hat", n: "Tres goles en un partido", icono: "M4 18c0-8 16-8 16 0zM2 18h20", metas: [[1, "Hat-trick"], [3, "Se lleva la pelota"]]},
    {k: "vallas", n: "Partidos sin recibir goles", icono: "M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6z", metas: [[1, "Valla invicta"], [5, "Candado"], [15, "Muralla"]]},
    {k: "seguidas", n: "Victorias seguidas", icono: "M13 2L4 14h6l-1 8 9-12h-6z", metas: [[3, "En racha"], [5, "No para"], [10, "Diez al hilo"]]},
    {k: "golazo", n: "Gol de la fecha", icono: "M7 4h10v5a5 5 0 0 1-10 0zM4 5h3M17 5h3M9 20h6M12 14v6", metas: [[1, "Golazo votado"], [3, "Coleccionista"]]}];
  const valor = (j, k) => (k === "golazo" ? golazos(j) : (j.stats || {})[k] || 0);
  const logrosDe = (j) => LOGROS.map((l) => { const v = valor(j, l.k), g = l.metas.filter(([m]) => v >= m); return {...l, v, tiene: g[g.length - 1] || null, nivel: g.length, sigue: l.metas[g.length] || null}; });
  const medalla = (l) => `<span class="medalla n${Math.min(4, l.nivel)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${l.icono}"/></svg></span>`;
  function logrosFicha(j) {
    if (!j.stats) return "";
    const l = logrosDe(j), si = l.filter((x) => x.tiene), falta = l.filter((x) => x.sigue && x.v > 0).sort((a, b) => b.v / b.sigue[0] - a.v / a.sigue[0])[0];
    if (!si.length) return "";
    return `<div class="logros-f"><h4>Logros</h4><ul>${si.map((x) => `<li>${medalla(x)}<span><b>${esc(x.tiene[1])}</b><small>${esc(x.n)}: ${x.v}</small></span></li>`).join("")}</ul>
      ${falta ? `<p>Le ${falta.sigue[0] - falta.v === 1 ? "falta" : "faltan"} ${falta.sigue[0] - falta.v} para «${esc(falta.sigue[1])}» (${esc(falta.n.toLowerCase())}).</p>` : ""}</div>`;
  }
  function pintarLogros() {
    const con = (d.plantel || []).filter((j) => j.stats);
    const filas = LOGROS.map((l) => { const top = con.map((j) => ({j, v: valor(j, l.k)})).filter((x) => x.v >= l.metas[0][0]).sort((a, b) => b.v - a.v); return {l, top}; }).filter((x) => x.top.length);
    $("logros").hidden = !filas.length;
    $("lista-logros").innerHTML = filas.map(({l, top}) => { const x = logrosDe(top[0].j).find((y) => y.k === l.k);
      return `<li>${medalla(x)}<div><h3>${esc(l.n)}</h3><ol>${top.slice(0, 3).map((t) => { const y = logrosDe(t.j).find((z) => z.k === l.k); return `<li><button type="button" data-ficha="${esc(slug(t.j.nombre))}"><img src="${esc(t.j.avatar)}" alt="" width="32" height="32" loading="lazy"><b>${esc(t.j.nombre)}</b><span>${esc(y.tiene[1])}</span><i>${t.v}</i></button></li>`; }).join("")}</ol>
      ${top.length > 3 ? `<p>Y ${uno(top.length - 3, "jugador más lo tiene", "jugadores más lo tienen")}.</p>` : ""}</div></li>`; }).join("");
  }

  /* ---------- comparar dos jugadores ---------- */
  function comparar(a, b) {
    const con = plantelActual.filter((j) => j.stats), A = con.find((j) => slug(j.nombre) === a) || con[0]; if (!A || con.length < 2) return false;
    const B = con.find((j) => slug(j.nombre) === b && j !== A) || [...con].filter((j) => j !== A).sort((x, y) => Math.abs(x.stats.pj - A.stats.pj) - Math.abs(y.stats.pj - A.stats.pj))[0];
    const por = (j, k) => { const l = (j.stats.lujos || {})[k] || 0; return j.stats.pj_lujos ? l / j.stats.pj_lujos : 0; }, r1 = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");
    const filas = [["Partidos", (j) => j.stats.pj], ["Goles", (j) => j.stats.goles], ["Asistencias", (j) => j.stats.asist], ["Goles y asistencias por partido", (j) => (j.stats.goles + j.stats.asist) / Math.max(1, j.stats.pj), 1], ["Veces figura", (j) => j.stats.mvp],
      ["Pases filtrados por partido", (j) => por(j, "pasesFiltrados"), 1], ["Intercepciones por partido", (j) => por(j, "intercepciones"), 1], ["Duelos ganados por partido", (j) => por(j, "duelosGanados"), 1], ["Tiros cortados por partido", (j) => por(j, "tirosCortados"), 1]]
      .map(([n, f, dec]) => [n, f(A), f(B), dec]).filter(([, x, y]) => x || y);
    const elegir = (quien, otro, cual) => `<label><img src="${esc(quien.avatar)}" alt="" width="64" height="64"><select data-lado="${cual}" aria-label="Jugador ${cual === "a" ? 1 : 2}">${con.map((j) => `<option value="${esc(slug(j.nombre))}"${j === quien ? " selected" : ""}${j === otro ? " disabled" : ""}>${esc(j.nombre)}</option>`).join("")}</select></label>`;
    $("comparar-cuerpo").innerHTML = `<h3 id="comparar-titulo">Mano a mano</h3><div class="lados">${elegir(A, B, "a")}<span>contra</span>${elegir(B, A, "b")}</div>
      <table class="versus"><tbody>${filas.map(([n, x, y, dec]) => { const m = Math.max(x, y) || 1, t = (v) => (dec ? r1(v) : v); return `<tr><td class="${x > y ? "gana" : ""}"><i style="width:${100 * x / m}%"></i><b>${t(x)}</b></td><th scope="row">${esc(n)}</th><td class="${y > x ? "gana" : ""}"><i style="width:${100 * y / m}%"></i><b>${t(y)}</b></td></tr>`; }).join("")}</tbody></table>
      <p>Los números por partido salen de las recs analizadas: ${A.stats.pj_lujos || 0} de ${esc(A.nombre)} y ${B.stats.pj_lujos || 0} de ${esc(B.nombre)}.</p>
      <div class="acciones"><button type="button" data-compartir="comparar/${esc(slug(A.nombre))}/${esc(slug(B.nombre))}">Compartir</button><button type="button" data-cierra>Cerrar</button></div>`;
    $("comparar-cuerpo").querySelectorAll("select").forEach((s) => (s.onchange = () => { const [x, y] = [...$("comparar-cuerpo").querySelectorAll("select")].map((z) => z.value); comparar(x, y); $("comparar-cuerpo").querySelector(`[data-lado=${s.dataset.lado}]`).focus(); }));
    poner(`#comparar/${encodeURIComponent(slug(A.nombre))}/${encodeURIComponent(slug(B.nombre))}`); if (!$("comparar").open) $("comparar").showModal();
    return true;
  }

  /* ---------- el buscador: jugadores, rivales, partidos, secciones y, si no está, el asistente ---------- */
  const plano = (t) => String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  let indice = null, activo = 0, salieron = [];
  function armarIndice() {
    const l = [];
    for (const j of d.plantel || []) l.push({t: j.nombre, s: [j.cargo, (j.posiciones || []).map((p) => NOMBRE_POS[p] || p).join(", ")].filter(Boolean).join(". ") || "Jugador del club", img: j.avatar, p: 3, ir: () => abrirFicha(slug(j.nombre)), x: "jugador plantel"});
    for (const c of rivales) l.push({t: c.nombre, s: `Rival. ${uno(c.pj, "partido", "partidos")}`, escudo: c.nombre, p: 2, ir: () => abrirRival(slug(c.nombre)), x: "rival club contra"});
    for (const r of todos) l.push({t: `River ${r.gf} - ${r.gc} ${r.rival || "rival sin nombre"}`, s: `${competencia(r)}, ${dia(r.ts)}`, escudo: r.rival, p: 1, ir: () => abrirPartido(r.id), x: `partido resultado ${corta(r.ts)} ${dia(r.ts)} ${anio(r.ts)} ${r.modo || ""} ${(r.goleadores || []).join(" ")} ${r.figura || ""}`});
    for (const g of d.ligas || []) l.push({t: g.nombre, s: "Liga. Ver la tabla y las reglas", p: 2, hash: "#ligas", x: `liga tabla reglas ${g.abreviacion || ""}`});
    document.querySelectorAll("main>[data-pag]").forEach((s) => { const h = s.querySelector("h2"); if (h && !s.hidden && s.id) l.push({t: h.textContent, s: `Sección de ${PAGINAS[s.dataset.pag]}`, p: 1.5, hash: "#" + s.id, x: {guia: "ss firma captura", sumate: "entrar unirme fichar", goles: "clips videos", tacticas: "formacion"}[s.id] || ""}); });
    document.querySelectorAll("#glosario .glosario>div").forEach((e) => { const h = e.querySelector("dt,h3,b"); if (h) l.push({t: h.textContent, s: "Glosario", p: 1, hash: "#glosario", x: ""}); });
    l.push({t: "Comparar dos jugadores", s: "Mano a mano con sus números", p: 1.5, ir: () => comparar(), x: "versus contra"}, {t: "Editor de recs", s: "Recortar y unir recs", p: 1, url: "editor.html", x: "cortar"});
    return l.map((x) => ({...x, a: plano(x.t), b: plano(`${x.s} ${x.x}`)}));
  }
  function buscar(texto) {
    const q = plano(texto).split(" ").filter(Boolean); if (!q.length) return [];
    return (indice ||= armarIndice()).map((x) => { let n = 0; for (const p of q) { const en = ` ${x.a} `; if (en.includes(` ${p} `)) n += 6; else if (en.includes(" " + p)) n += 4; else if (p.length > 2 && x.a.includes(p)) n += 2; else if (` ${x.b}`.includes(" " + p)) n += 1; else return null; } return {x, n: n + x.p / 10}; })
      .filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 8).map((y) => y.x);
  }
  function pintarBusqueda() {
    const texto = $("buscar-texto").value.trim(); salieron = buscar(texto); activo = 0;
    const pre = texto ? "" : `<p class="ayuda-b">Escribí un nombre, un rival o una fecha. Por ejemplo: ${[(d.plantel || []).find((j) => j.stats)?.nombre, rivales[0]?.nombre, todos[0]?.ts && corta(todos[0].ts)].filter(Boolean).map((t) => `<button type="button" data-ejemplo="${esc(t)}">${esc(t)}</button>`).join(" ")}</p>`;
    $("buscar-lista").innerHTML = pre + salieron.map((x, i) => `<button type="button" role="option" id="b-${i}" data-n="${i}" aria-selected="${i === 0}">${x.img ? `<img src="${esc(x.img)}" alt="" width="40" height="40">` : x.escudo !== undefined ? Escudos.de(x.escudo) : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`}<span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span></button>`).join("")
      + `<button type="button" role="option" id="b-${salieron.length}" data-n="${salieron.length}" aria-selected="${!salieron.length}"><img src="img/rivercamp-marca.svg" alt="" width="40" height="40"><span><b>Preguntarle al asistente</b><small>${texto ? `«${esc(texto)}»` : "Contesta sobre el club con tus palabras"}</small></span></button>`;
    $("buscar-texto").setAttribute("aria-activedescendant", "b-0");
    $("buscar-cuantos").textContent = texto ? (salieron.length ? uno(salieron.length, "resultado", "resultados") : "Sin resultados en la página") : "";
  }
  function elegir(n) {
    const texto = $("buscar-texto").value.trim(), x = salieron[n]; $("buscador").close();
    if (!x) { abrirChat(true); if (!texto) return; $("pregunta").value = texto; $("form-chat").requestSubmit(); return; }
    if (x.url) location.href = x.url; else if (x.hash) { history.pushState({k: String(Date.now())}, "", x.hash); ir(); } else x.ir();
  }
  function abrirBuscador() { indice = null; $("buscar-texto").value = ""; pintarBusqueda(); $("buscador").showModal(); $("buscar-texto").focus(); }
  $("buscar-texto").addEventListener("input", pintarBusqueda);
  $("buscar-texto").addEventListener("keydown", (e) => {
    const b = [...$("buscar-lista").querySelectorAll("[role=option]")]; if (!b.length) return;
    if (e.key === "Enter") { e.preventDefault(); return elegir(activo); }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault(); activo = (activo + (e.key === "ArrowDown" ? 1 : -1) + b.length) % b.length;
    b.forEach((x, i) => x.setAttribute("aria-selected", String(i === activo))); b[activo].scrollIntoView({block: "nearest"}); $("buscar-texto").setAttribute("aria-activedescendant", b[activo].id);
  });
  $("buscar-lista").addEventListener("click", (e) => { const ej = e.target.closest("[data-ejemplo]"), b = e.target.closest("[data-n]"); if (ej) { $("buscar-texto").value = ej.dataset.ejemplo; pintarBusqueda(); $("buscar-texto").focus(); } else if (b) elegir(+b.dataset.n); });
  document.querySelectorAll("[data-buscar]").forEach((b) => b.addEventListener("click", abrirBuscador));
  addEventListener("keydown", (e) => { if ((e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !document.querySelector("dialog[open]")) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); if (!$("buscador").open) abrirBuscador(); } });

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rival],[data-ver-cruce],[data-cierra],[data-compartir],[data-ficha],[data-comparar]"); if (!b) return;
    const s = b.dataset;
    if (s.rival) abrirRival(s.rival); else if (s.verCruce) { $("rival").close(); abrirPartido(s.verCruce); } else if ("cierra" in s) b.closest("dialog").close();
    else if (s.ficha) abrirFicha(s.ficha); else if (s.comparar) { $("ficha").close(); comparar(s.comparar); }
    else if (s.compartir) { const url = `${location.origin}${location.pathname}#${s.compartir}`; try { if (navigator.share) await navigator.share({title: document.title, url}); else { await navigator.clipboard.writeText(url); b.textContent = "Link copiado"; } } catch { /* se canceló */ } }
  });
  $("mas-rivales").onclick = () => { todosLosRivales = true; pintarRivales(); };
  for (const [id, h] of [["rival", "#rival/"], ["comparar", "#comparar/"]]) { cerrarAfuera(id); $(id).addEventListener("close", () => { if (location.hash.startsWith(h)) poner(hashDeAca()); }); }
  cerrarAfuera("buscador");
  function enlace() { const [q, a, b] = location.hash.slice(1).split("/").map(decodeURIComponent); if (q === "rival") abrirRival(a); if (q === "comparar") comparar(a, b); }
  addEventListener("popstate", enlace);
  function listo(datos) { d = datos; rivales = (d.rivales || []).length ? d.rivales : armarRivales(d.resultados); indice = null; pintarRivales(); pintarLogros(); enlace(); }
  return {listo, logrosFicha, buscar, comparar, abrirRival};
})();
Promise.all([window.__datos, Escudos.listos]).then(([d]) => Club.listo(d)).catch(() => {});
