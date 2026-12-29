// Los escudos de los rivales en la página: la imagen de img/escudos si está, o uno provisorio con sus iniciales.
// Las mismas reglas que River Haxball (app-haxball/escudos.js y noche.js).
(() => {
  const SOBRAN = new Set(["fc", "hc", "cf", "sc", "ac", "cd", "ca", "club", "haxball", "hax", "esports", "e-sports", "team", "de", "del", "el", "la", "los", "las", "the", "escudo", "logo"]);
  const COLORES = [["#1f9d5b", "#07452a"], ["#3b74d6", "#142f66"], ["#e09a1d", "#7c4a05"], ["#7b52c9", "#35205f"], ["#1c9aa6", "#0b4a50"], ["#c2506a", "#5f1e2e"], ["#5d6880", "#262c38"]];
  const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const llave = (n) => { const l = String(n || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean), q = l.filter((p) => !SOBRAN.has(p)); return (q.length ? q : l).join(""); };
  const iniciales = (n) => { const p = String(n || "").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean), q = p.filter((x) => !SOBRAN.has(x.toLowerCase())), l = (q.length ? q : p).filter((x, i, t) => t.length === 1 || !/^\d+$/.test(x)); return !l.length ? "?" : (l.length === 1 ? l[0].slice(0, /^[A-Z]{4}$/.test(l[0]) ? 4 : 3) : l.slice(0, 3).map((x) => x[0]).join("")).toUpperCase(); };
  const color = (n) => { if (!llave(n)) return COLORES[6]; let h = 7; for (const c of String(n).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; };
  const archivos = new Map(); let num = 0;
  window.Escudos = {
    llave,
    listos: fetch("img/escudos/lista.json").then((r) => (r.ok ? r.json() : [])).then((l) => { for (const x of l) archivos.set(llave(x.archivo.replace(/\.\w+$/, "")), x); }).catch(() => {}),
    river: '<img class="escudo-n" src="img/escudo.webp" alt="Escudo de River Camp" width="384" height="384">',
    de(n) {
      const x = archivos.get(llave(n));
      if (x) return `<img class="escudo-n" src="img/escudos/${encodeURIComponent(x.archivo)}?${x.bytes}" alt="Escudo de ${escapar(n)}">`;
      const [a, b] = color(n), id = "e" + ++num, i = iniciales(n);
      return `<svg class="escudo-n" viewBox="0 0 400 400" role="img" aria-label="Escudo de ${escapar(n || "rival")}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="${id}g" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="M200 28 350 66v136c0 86-62 140-150 172C112 342 50 288 50 202V66z" fill="url(#${id})" stroke="#fff" stroke-width="12" stroke-linejoin="round"/><path d="M200 40 340 75v90c-90-30-190-30-280 0V75z" fill="url(#${id}g)"/><text x="200" y="238" text-anchor="middle" style="font:800 ${i.length > 3 ? 88 : i.length > 2 ? 106 : 128}px Barlow Condensed,sans-serif" fill="#fff">${escapar(i)}</text></svg>`;
    },
    rgb(n) { const c = parseInt(color(n)[0].slice(1), 16); return `${c >> 16},${(c >> 8) & 255},${c & 255}`; },
  };
})();
