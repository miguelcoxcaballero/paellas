"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, usuario, grupos = 6, editar) {
  const d = crearDelegacion({ grupos, latencia: 4 });
  if (editar) {
    const hoja = d.google.pestana(d.hoja.id, d.PESTANA);
    editar(hoja.filas);
    hoja.columnCount = hoja.filas[0].length;
  }
  const p = await e.persona(d.google, usuario);
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.waitForSelector("#entradasLista .fila-persona");
  await p.evaluate(() => stopCollabPolling());
  return { p, d };
}

module.exports = prueba => {
  prueba("una descarga grande respeta el orden pedido y solo prepara una vez cada grupo de la hoja", async e => {
    const { p } = await preparar(e, "carles", 120);
    const datos = await p.evaluate(async () => {
      const todos = currentSheetGroupsModel().groups, ids = gruposConEntradas().map(g => g.id).reverse();
      const leer = buildTicketPeopleFromGroup;
      let visitas = 0;
      try {
        buildTicketPeopleFromGroup = function (...args) { visitas++; return leer(...args); };
        const gente = await emitirEntradas(ids, persona => persona.role === "responsable");
        return { total: todos.length, visitas, ids, orden: gente.map(p => p.groupId), codigos: new Set(gente.map(p => p.code)).size };
      } finally { buildTicketPeopleFromGroup = leer; }
    });
    assert.ok(datos.ids.length > 60);
    assert.deepEqual(datos.orden, datos.ids);
    assert.equal(datos.codigos, datos.ids.length);
    assert.equal(datos.visitas, datos.total);
    limpio(p);
  });

  for (const usuario of ["ana", "carles"]) prueba("un grupo repetido en el lote no duplica las entradas " +
    (usuario === "ana" ? "al emitir" : "al descargar en lectura"), async e => {
    const { p } = await preparar(e, usuario);
    const { correctas, lote } = await p.evaluate(async () => {
      const [a, b] = gruposConEntradas();
      const correctas = [b, a].flatMap(g => buildTicketPeopleFromGroup(g).map(persona => persona.key));
      const lote = await emitirEntradas([b.id, a.id, b.id]);
      return { correctas, lote: lote.map(persona => ({ key: persona.key, code: persona.code })) };
    });
    assert.deepEqual(lote.map(persona => persona.key), correctas);
    assert.equal(new Set(lote.map(persona => persona.code)).size, correctas.length);
    limpio(p);
  });

  prueba("un código duplicado en un grupo no admitido sigue impidiendo imprimir ese código", async e => {
    const { p } = await preparar(e, "carles", 6, filas => {
      const col = filas[0].length;
      filas[0].push("Responsable - entrada codigo");
      filas[1][col] = filas.at(-1)[col] = "PAE-PRUEBA12345";
    });
    const error = await p.evaluate(async () => {
      const [grupo] = gruposConEntradas();
      try { await emitirEntradas([grupo.id], persona => persona.role === "responsable"); }
      catch (err) { return err.message; }
      return "";
    });
    assert.match(error, /código repetido/i);
    limpio(p);
  });
};
