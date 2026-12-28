// El pasto y el cemento del juego, para que las recs se vean igual que en Haxball.
// concrete es el piso de adentro de las canchas de hockey y concrete2 el de afuera. Si una no carga, va su color liso.
(() => {
  const LISAS = {grass: "#749864", concrete: "#6d6d6d", concrete2: "#575757"};
  const lisa = (color) => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.fillStyle = color; x.fillRect(0, 0, 64, 64); return c; };
  const cargar = (nombre) => new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i); i.onerror = () => ok(lisa(LISAS[nombre]));
    i.src = "img/cancha/" + nombre + ".png";
  });
  let listas = null;
  window.texturasCancha = () => listas || (listas = (async () => {
    const [grass, concrete, concrete2] = await Promise.all(["grass", "concrete", "concrete2"].map(cargar));
    return {grass, concrete, concrete2};
  })());
})();
