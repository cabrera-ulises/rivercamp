// Arma lista.json con los escudos que hay en esta carpeta (lo corre GitHub al subir uno).
const fs = require("fs"), path = require("path");
const lista = fs.readdirSync(__dirname).filter((a) => /^[\w .()-]{1,80}\.(png|webp|jpe?g|svg|gif)$/i.test(a)).sort((a, b) => a.localeCompare(b)).map((archivo) => ({ archivo, bytes: fs.statSync(path.join(__dirname, archivo)).size }));
fs.writeFileSync(path.join(__dirname, "lista.json"), JSON.stringify(lista, null, 1) + "\n");
console.log(lista.length + " escudos");
