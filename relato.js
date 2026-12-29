// La temporada contada: de cada oficial sale un título y dos líneas, sólo con lo que dicen los datos (goles, minutos y
// figura). Si el detalle no coincide con el resultado, se cuenta sin detalle. Prueba: node --test tests/relato.test.js
(function (raiz) {
  "use strict";
  const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const juntar = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " y " + l[l.length - 1]);
  function contar(r) {
    const g = r.gf, c = r.gc, rival = r.rival && r.rival !== "???" ? r.rival : "un rival sin nombre";
    if (r.df) return { titulo: r.df.gana === "river" ? "Ganado por DF" : "Perdido por DF", texto: `${(r.goles_detalle || []).length ? "Se jugó un rato y quedó" : "Quedó"} ${g}-${c} contra ${rival}.`, figura: r.figura || null };
    const l = [...(r.goles_detalle || [])].sort((a, b) => a.t - b.t);
    const bien = l.length && l.filter((x) => x.river).length === g && l.filter((x) => !x.river).length === c;
    let abajo = 0, arriba = 0, peor = "", mejor = "", a = 0, b = 0, decide = null;
    if (bien) for (const x of l) { x.river ? a++ : b++; if (b - a > abajo) { abajo = b - a; peor = `${b}-${a}`; } if (a - b > arriba) { arriba = a - b; mejor = `${a}-${b}`; } if (x.river && a === c + 1) decide = x; }
    const mios = bien ? l.filter((x) => x.river) : [];
    let seguidos = null; for (let i = 1; i < mios.length; i++) { const d = Math.round(mios[i].t - mios[i - 1].t); if (d <= 30 && (seguidos == null || d < seguidos)) seguidos = d; }
    const quien = (x) => (x.contra || !x.autor ? "uno en contra" : x.autor);
    let titulo, texto;
    if (g > c) {
      if (abajo) { titulo = abajo > 1 ? "Una remontada de las grandes" : "Lo dimos vuelta"; texto = `Perdíamos ${peor} contra ${rival} y terminó ${g}-${c}.`; }
      else if (g - c >= 3) { titulo = c ? "Goleada" : "Goleada y arco en cero"; texto = `${g}-${c} contra ${rival}.`; }
      else if (!c) { titulo = g === 1 ? "Uno alcanzó" : "Arco en cero"; texto = `${g}-0 contra ${rival}.`; }
      else { titulo = g - c === 1 ? "Sufrido, pero adentro" : "Bien ganado"; texto = `${g}-${c} contra ${rival}.`; }
      if (decide && g - c === 1) texto += ` El gol del triunfo fue a los ${reloj(decide.t)}${decide.contra || !decide.autor ? ", en contra" : `, de ${decide.autor}`}.`;
    } else if (g === c) {
      if (arriba > 1) { titulo = "Se nos escapó"; texto = `Ganábamos ${mejor} y ${rival} lo empató: ${g}-${c}.`; }
      else if (abajo > 1) { titulo = "Un punto con carácter"; texto = `Perdíamos ${peor} contra ${rival} y lo empatamos ${g}-${c}.`; }
      else { titulo = g ? "Palo y palo" : "Sin goles"; texto = `${g}-${c} contra ${rival}.`; }
    } else {
      if (arriba > 1) { titulo = "Lo teníamos"; texto = `Ganábamos ${mejor} y ${rival} lo dio vuelta: ${g}-${c}.`; }
      else if (c - g === 1) { titulo = "Se fue por uno"; texto = `${g}-${c} contra ${rival}.`; }
      else { titulo = "Para olvidar"; texto = `${g}-${c} contra ${rival}.`; }
    }
    if (seguidos != null) texto += ` Metimos dos en ${seguidos} segundos.`;
    if (mios.length && !(decide && g - c === 1 && g === 1)) { const n = new Map(); for (const x of mios) n.set(quien(x), (n.get(quien(x)) || 0) + 1);
      const enc = n.get("uno en contra") || 0; n.delete("uno en contra");
      const l2 = [...n].map(([q, k]) => (k > 1 ? `${q} (${k})` : q)); if (enc) l2.push(enc > 1 ? `${enc} en contra` : "uno en contra"); texto += ` Goles: ${juntar(l2)}.`; }
    return { titulo, texto, figura: r.figura || null };
  }
  // el arranque: cómo viene la temporada, en una frase
  function resumen(l) {
    const jug = l.length, gano = l.filter((r) => r.gf > r.gc).length, emp = l.filter((r) => r.gf === r.gc).length, orden = [...l].sort((a, b) => a.ts - b.ts);
    let inv = 0; for (let i = orden.length - 1; i >= 0 && orden[i].gf >= orden[i].gc; i--) inv++;
    if (!jug) return "";
    const n = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
    return `${n(jug, "oficial", "oficiales")}: ${n(gano, "ganado", "ganados")}, ${n(emp, "empatado", "empatados")} y ${n(jug - gano - emp, "perdido", "perdidos")}.${inv > 2 ? ` Llevamos ${inv} sin perder.` : ""}`;
  }
  const todo = { contar, resumen };
  if (typeof module !== "undefined" && module.exports) module.exports = todo; else raiz.Relato = todo;
})(typeof window !== "undefined" ? window : globalThis);
