"use strict";
// Las coordenadas de una fila solo valen para la lectura con la que se calcularon.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, hasta, limpio } = require("../apoyo/pasos");

async function preparar(e, puerta) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, puerta ? "door" : "entries");
  await p.evaluate(() => stopCollabPolling());
  if (puerta) {
    await p.waitForSelector("#lectorLista li");
    await p.evaluate(async () => { clearTimeout(relojLector); await lector.turno; });
  }
  const antes = await p.evaluate(enPuerta => enPuerta ?
    lector.gente.filter(q => canEmitTicketsForPaymentStatus(q.pago.status)) :
    gruposConEntradas().flatMap(g => buildTicketPeopleFromGroup(g)), puerta);
  const generar = () => p.evaluate(async enPuerta => {
    if (!enPuerta) return emitirEntradas(gruposConEntradas().map(g => g.id));
    await enTurnoLector(lector, () => prepararUnaVez(lector));
    pintarLector();
    return lector.gente.filter(q => canEmitTicketsForPaymentStatus(q.pago.status));
  }, puerta);
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  const ordenar = (a, b) => {
    [filas[a], filas[b]] = [filas[b], filas[a]];
    d.google.tocar(d.hoja.id);
  };
  return { d, p, antes, generar, filas, ordenar };
}

module.exports = prueba => {
  for (const puerta of [false, true]) {
    const donde = puerta ? "Puerta" : "Entradas";
    for (const estado of [401, 429]) prueba(donde + " conserva los QR al ordenar las filas durante un " + estado, async e => {
      const t = await preparar(e, puerta);
      const a = t.antes[0].sheetRow;
      const b = t.antes.find(q => q.sheetRow !== a).sheetRow;
      let cambio = false;
      t.d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces: 1, estado, antes: () => {
        t.ordenar(a, b);
        cambio = true;
      } });
      const despues = await t.generar();
      assert.ok(cambio);
      assert.equal(despues.length, t.antes.length);
      for (const q of t.antes) {
        const actual = despues.find(u => u.code === q.code);
        assert.ok(actual?.guardado);
        assert.equal(actual.dni, q.dni);
        assert.equal(actual.email, q.email);
        assert.equal(actual.sheetRow, q.sheetRow === a ? b : q.sheetRow === b ? a : q.sheetRow);
      }
      limpio(t.p);
    });
  }

  prueba("una columna añadida durante una espera no se sustituye por la del QR", async e => {
    const t = await preparar(e, false);
    let columna;
    t.d.google.fallar({ si: /\/spreadsheets\/[^/]+:batchUpdate/, metodo: "POST", veces: 1, estado: 429, antes: peticion => {
      columna = JSON.parse(peticion.cuerpo).requests.find(r => r.updateCells).updateCells.start.columnIndex;
      const hoja = t.d.google.pestana(t.d.hoja.id, t.d.PESTANA);
      hoja.columnCount = Math.max(hoja.columnCount, columna + 1);
      t.filas[0][columna] = "Turno del grupo";
      t.filas[1][columna] = "Tarde";
      t.d.google.tocar(t.d.hoja.id);
    } });
    const tras = await t.generar();
    assert.ok(Number.isInteger(columna));
    assert.equal(t.filas[0][columna], "Turno del grupo");
    assert.equal(t.filas[1][columna], "Tarde");
    assert.ok(tras.length && tras.every(q => q.guardado && q.codeCol !== columna));
    limpio(t.p);
  });

  prueba("al mover una fila en la espera se anota el paso de la misma persona una sola vez", async e => {
    const t = await preparar(e, true);
    const personas = await t.generar();
    const boton = t.p.locator("#lectorLista .cobro:not(.es-hecho):not([disabled])").first();
    const persona = await boton.evaluate(b => b.closest("li").persona);
    assert.ok(Number.isInteger(persona.statusCol));
    const a = persona.sheetRow, b = personas.find(q => q.sheetRow !== a).sheetRow;
    const otra = [...t.filas[b]];
    const inicio = t.d.google.registro.length;
    let cambio = false;
    t.d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces: 1, estado: 429, antes: () => {
      t.ordenar(a, b);
      cambio = true;
    } });
    await boton.click();
    const escrituras = () => t.d.google.registro.slice(inicio).filter(r => r.metodo === "POST");
    await hasta(() => cambio && escrituras().some(r => r.url.includes("values:batchUpdate") && r.estado === 200), "anotar el paso");
    assert.equal(escrituras().filter(r => r.url.includes(":append")).length, 1);
    assert.deepEqual(t.filas[a], otra);
    assert.equal(t.filas[b][persona.statusCol], "HA ENTRADO");
    limpio(t.p);
  });
};
