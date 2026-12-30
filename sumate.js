// «Quiero jugar en River»: manda el formulario de la portada a _worker.js (/api/sumate); River Bot lo cuenta en #comisión.
(() => {
  const f = document.getElementById("form-sumate"); if (!f) return;
  const dice = f.querySelector("[role=status]"), b = f.querySelector("button[type=submit]");
  f.addEventListener("submit", async (e) => {
    e.preventDefault(); b.disabled = true; dice.textContent = "Mandando…"; dice.className = "";
    try {
      const r = await fetch("/api/sumate", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(Object.fromEntries(new FormData(f)))});
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) { f.classList.add("listo"); f.querySelector(".campos").hidden = true; dice.textContent = "Listo, le llegó al staff. Te van a escribir por Discord: entrá al server así pueden mandarte un mensaje."; return; }
      dice.textContent = d.error || "No se pudo mandar. Probá de nuevo en un rato.";
    } catch { dice.textContent = "No se pudo mandar. Fijate la conexión y probá de nuevo."; }
    dice.className = "mal"; b.disabled = false;
  });
})();
