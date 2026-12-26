"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const N = require("../../paellas-nucleo.js");
const { crearDelegacion } = require("../apoyo/datos");
const copia = (x) => JSON.parse(JSON.stringify(x));

module.exports = (prueba) => {
  const filas = () => { const d = crearDelegacion(); return copia(d.google.filas(d.hoja.id)); };
  prueba("sigue a los grupos cuando se borra, inserta, ordena o edita una fila", async () => {
    const antes = filas();
    assert.deepEqual(N.seguirFilas(antes, antes), [0, 1, 2, 3, 4, 5, 6]);
    let ahora = copia(antes); ahora.splice(2, 1);
    assert.deepEqual(N.seguirFilas(antes, ahora), [0, 1, -1, 2, 3, 4, 5]);
    ahora = copia(antes); ahora.splice(1, 0, ["", "Persona Nueva", "nueva@example.com"]);
    assert.deepEqual(N.seguirFilas(antes, ahora), [0, 2, 3, 4, 5, 6, 7]);
    ahora = [antes[0], antes[6], antes[2], antes[1], antes[5], antes[4], antes[3]].map(copia);
    assert.deepEqual(N.seguirFilas(antes, ahora), [0, 3, 2, 6, 5, 4, 1]);
    ahora = copia(antes); ahora[3][1] = "Otro Nombre"; ahora[3][3] = "00000000T"; ahora.splice(1, 1);
    assert.deepEqual(N.seguirFilas(antes, ahora), [0, -1, 1, 2, 3, 4, 5]);
  });
  prueba("una fila borrada nunca se confunde con la que ocupa su sitio", async () => {
    const antes = filas();
    for (let i = 1; i < antes.length; i++) { const ahora = copia(antes); ahora.splice(i, 1); assert.equal(N.seguirFilas(antes, ahora)[i], -1, "fila " + i); }
  });
  prueba("borrar el último grupo mientras llega otro no los confunde", async () => {
    const antes = filas(), ahora = copia(antes);
    ahora[6] = copia(antes[6]); ahora[6][0] = "06/03/2027 08:00:00";
    for (let c = 1; c < 5; c++) ahora[6][c] = "otro dato " + c;
    for (let c = 8; c < ahora[6].length; c++) if (/@|\d{7}|\w+ \w+ \w+/.test(ahora[6][c])) ahora[6][c] = "";
    assert.equal(N.seguirFilas(antes, ahora)[6], -1);
    const corta = [["Responsable - nombre completo", "Pago - estado"], ["Ana Uno", ""], ["Eva Dos", ""]];
    assert.deepEqual(N.seguirFilas(corta, [corta[0], ["Ana Uno Ros", ""], corta[2]]), [0, 1, 2]);
  });
  prueba("teléfonos, códigos e importes llegan intactos a Sheets", async () => {
    const { interpretarComoUsuario: ver } = require("../apoyo/google-falso");
    ["0612345678", "+34600000000", "=SUMA(A1)", "12345678Z", "1E10", "'hola", "Ana", "02/03/2027 10:00", "-", "VERDADERO"].forEach((v) => assert.equal(ver(N.comoTexto(v)), v));
    [["48", 48], ["48,50", 48.5], ["48.5", 48.5], ["1.200,50", 1200.5], ["1.200", 1200], ["12 €", 12], ["", ""], ["gratis", "gratis"]].forEach(([v, r]) => assert.equal(N.comoImporte(v), r, v));
  });
  prueba("del registro de entradas vale la primera hasta que se anula", async () => {
    const r = [N.CABECERA_REGISTRO, ["PAE-A", "10:00", "Ana", "x", "Entra", "m1"], ["pae-a", "10:00", "Ana", "y", "Entra", "m2"], ["PAE-B", "10:01", "Eva", "y", "Entra", "m3"]];
    assert.equal(N.entradaVigente(r, "PAE-A").marca, "m1");
    assert.equal(N.entradaVigente(r, "PAE-C"), null);
    r.push(["PAE-A", "10:05", "Ana", "x", "Anulada", ""]);
    assert.equal(N.entradaVigente(r, "PAE-A"), null);
    r.push(["PAE-A", "10:06", "Ana", "x", "Entra", "m4"]);
    assert.equal(N.entradaVigente(r, "PAE-A").marca, "m4");
  });
  prueba("los códigos nuevos no se repiten", async () => {
    const vistos = new Set();
    for (let i = 0; i < 3000; i++) { const c = N.codigoNuevo(vistos); assert.match(c, /^PAE-[A-Z2-9]{10}$/); assert(!vistos.has(c)); vistos.add(c); }
  });
  prueba("ninguna función de la página se llama como otra", async () => {
    // Todas comparten un solo ámbito: la segunda tapa a la primera sin avisar.
    const pagina = fs.readFileSync(path.join(__dirname, "../../index.html"), "utf8");
    const nombres = [...pagina.matchAll(/^    (?:async )?function (\w+)\(/gm)].map((m) => m[1]);
    assert(nombres.length > 300);
    assert.deepEqual(nombres.filter((n, i) => nombres.indexOf(n) !== i), []);
  });
};
