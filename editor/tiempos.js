/* Cuentas del editor de recs: qué partidos son el 1T y el 2T (varios pedazos por tiempo), quién es River en cada uno por los
   jugadores en cancha, el total de cada tiempo y el global, y los goles de pedazos cortados (que quedan «en disputa»).
   Es lo mismo que hace el analizador del bot (analizar_rec.js + tiempos.js): acá se ve antes de subir, allá se cuenta de verdad.
   Se usa en la página (window.TiemposRec) y en los tests (require). Los colores son los del 1T: «r» = rojo, «b» = azul. */
(function (raiz) {
  "use strict";
  const COMPLETO_S = 6 * 60 + 45; // un tiempo completo dura 6:45 o más de reloj (como en tiempos.js)
  const PEDAZO_MIN_S = 60; // un partido más corto y sin goles es un lagtest o una prueba: ni se propone

  const norm = (n) => String(n == null ? "" : n).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  function mismoNick(a, b) {
    a = norm(a); b = norm(b);
    if (!a || !b) return false;
    if (a === b) return true;
    const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
    return corto.length >= 4 && largo.includes(corto);
  }

  // jugadores: {nombre: [veces en el equipo 1, veces en el 2]} -> {nombre: 1|2}
  function equipos(seg) {
    const salida = {};
    for (const [nombre, v] of Object.entries(seg.jugadores || {})) {
      if (v[0] || v[1]) salida[nombre] = v[0] >= v[1] ? 1 : 2;
    }
    return salida;
  }

  // como comparar() de tiempos.js: «igual» / «cambiado» (se dieron vuelta los colores) / «incierto»
  function relacion(base, otro) {
    const a = equipos(base), b = equipos(otro);
    let comunes = 0, iguales = 0, opuestos = 0;
    for (const [nombre, t] of Object.entries(b)) {
      if (!(nombre in a)) continue;
      comunes += 1;
      if (a[nombre] === t) iguales += 1; else opuestos += 1;
    }
    if (comunes < 2) return "incierto";
    if (iguales >= comunes * 0.7) return "igual";
    if (opuestos >= comunes * 0.7) return "cambiado";
    return "incierto";
  }

  // De qué color jugó River en un partido, por los jugadores en cancha que están en el plantel (no por el color ni por la sala).
  function ladoDeRiver(seg, plantel) {
    const cuenta = {r: 0, b: 0};
    for (const [nombre, t] of Object.entries(equipos(seg))) {
      if ((plantel || []).some((p) => mismoNick(p, nombre))) cuenta[t === 1 ? "r" : "b"] += 1;
    }
    const [mayor, menor] = cuenta.r >= cuenta.b ? ["r", "b"] : ["b", "r"];
    const seguro = cuenta[mayor] >= 2 && cuenta[mayor] >= 2 * cuenta[menor] + 1;
    return {lado: seguro ? mayor : null, cuenta};
  }

  const deRiver = (lado, par) => (lado === "r" ? {river: par[0], rival: par[1]} : {river: par[1], rival: par[0]});

  /* segmentos: los partidos de la rec ({x, y, tiempo (s), goles, marcador, jugadores}); numeros: Map(índice -> número que va a
     contar el analizador); elegido: Map(índice -> "1T"|"2T"); invertido: Set(índice) de pedazos dados vuelta a mano. */
  function armar(segmentos, numeros, elegido, invertido, opciones) {
    opciones = opciones || {};
    const marcados = [...elegido.keys()].filter((i) => numeros.has(i)).sort((a, b) => numeros.get(a) - numeros.get(b));
    const de = (t) => marcados.filter((i) => elegido.get(i) === t);
    const t1 = de("1T"), t2 = de("2T");
    const salida = {texto: null, piezas: [], tiempos: [], global: null, river: {lado: null, cuenta: {r: 0, b: 0}, elegido: false},
                    disputados: [], inciertos: [], sugerencias: [], completo: false};
    const sufijo = (i) => (invertido && invertido.has(i) ? "i" : "");
    const grupo = (l) => l.map((i) => numeros.get(i) + sufijo(i)).join("+");
    if (t1.length && t2.length) { salida.texto = `${grupo(t1)},${grupo(t2)}`; salida.completo = true; }
    else if (t1.length || t2.length) salida.texto = null;
    if (!(t1.length && t2.length)) return salida;

    const base = t1.reduce((a, b) => (segmentos[b].tiempo > segmentos[a].tiempo ? b : a));
    const riverAuto = ladoDeRiver(segmentos[base], opciones.plantel);
    const lado = opciones.river || riverAuto.lado; // lo que eligió la persona manda
    salida.river = {lado, cuenta: riverAuto.cuenta, elegido: !!opciones.river, auto: riverAuto.lado};

    [t1, t2].forEach((lista, k) => {
      let rojo = 0, azul = 0;
      for (const i of lista) {
        const s = segmentos[i];
        const rel = relacion(segmentos[base], s);
        const vuelta = (rel === "cambiado") !== !!(invertido && invertido.has(i));
        const aporte = vuelta ? [s.marcador[1], s.marcador[0]] : [s.marcador[0], s.marcador[1]];
        const completo = s.tiempo >= COMPLETO_S;
        const goles = s.goles.map((g) => ({autor: g.autor, enContra: g.enContra, reloj: g.reloj,
                                           lado: vuelta ? (g.lado === "r" ? "b" : "r") : g.lado, disputa: !completo}));
        rojo += aporte[0]; azul += aporte[1];
        salida.piezas.push({i, n: numeros.get(i), tiempo: k + 1, duracion: Math.round(s.tiempo), marcador: s.marcador, aporte,
                            relacion: rel, invertido: !!(invertido && invertido.has(i)), completo, goles,
                            incierto: rel === "incierto" && !(invertido && invertido.has(i))});
      }
      salida.tiempos.push({rojo, azul});
    });
    const rojo = salida.tiempos.reduce((a, t) => a + t.rojo, 0), azul = salida.tiempos.reduce((a, t) => a + t.azul, 0);
    salida.global = {rojo, azul};
    salida.inciertos = salida.piezas.filter((p) => p.incierto).map((p) => p.n);
    salida.disputados = salida.piezas.flatMap((p) => p.goles.filter((g) => g.disputa).map((g) => ({...g, n: p.n})));
    if (lado) {
      salida.tiempos = salida.tiempos.map((t) => ({...t, ...deRiver(lado, [t.rojo, t.azul])}));
      salida.global = {rojo, azul, ...deRiver(lado, [rojo, azul])};
      salida.disputados = salida.disputados.map((g) => ({...g, deRiver: g.lado === lado}));
      const quitar = {r: 0, b: 0}; // lo que quedaría si ningún gol en disputa valiera
      for (const g of salida.disputados) quitar[g.lado] += 1;
      salida.sinDisputa = deRiver(lado, [rojo - quitar.r, azul - quitar.b]);
    }

    // partidos que podrían ser un pedazo más: solo se proponen, nunca se suman solos
    const usados = new Set(marcados);
    const segundo = Math.min(...t2.map((i) => numeros.get(i)));
    for (const [i, n] of numeros) {
      const s = segmentos[i];
      if (usados.has(i) || s.tiempo >= COMPLETO_S) continue;
      if (!(s.goles.length > 0 || s.tiempo >= PEDAZO_MIN_S)) continue;
      const rel = relacion(segmentos[base], s);
      if (rel === "incierto") continue;
      salida.sugerencias.push({i, n, duracion: Math.round(s.tiempo), goles: s.goles.length, relacion: rel, tiempo: n < segundo ? "1T" : "2T"});
    }
    return salida;
  }

  const api = {armar, relacion, ladoDeRiver, mismoNick, equipos, COMPLETO_S, PEDAZO_MIN_S};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.TiemposRec = api;
})(typeof window !== "undefined" ? window : this);
