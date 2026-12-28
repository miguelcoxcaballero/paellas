"use strict";
// Al añadir columnas se escribe por identificador, aunque las filas se lean por título.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, puerta = false) {
  const d = crearDelegacion({ latencia: 4 });
  const hoja = d.google.hojas.get(d.hoja.id);
  const origen = d.google.pestana(d.hoja.id, d.PESTANA);
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, puerta ? "door" : "entries");
  await p.evaluate(() => stopCollabPolling());
  if (puerta) {
    await p.waitForSelector("#lectorLista li");
    await p.evaluate(async () => { clearTimeout(relojLector); await lector.turno; });
  }
  const duplicar = nombre => {
    const otra = d.google.nuevaPestana(nombre, origen.filas, { columnCount: origen.columnCount + 100 });
    hoja.pestanas.unshift(otra);
    return otra;
  };
  const emitir = () => p.evaluate(async enPuerta => {
    try {
      if (enPuerta) await enTurnoLector(lector, () => prepararUnaVez(lector));
      else await emitirEntradas(gruposConEntradas().map(g => g.id));
      return "";
    } catch (e) { return e.message; }
  }, puerta);
  return { p, d, origen, duplicar, emitir };
}

module.exports = prueba => {
  for (const diferencia of ["acentos", "espacios"]) {
    prueba("las columnas de Entradas van al título exacto al coincidir salvo por " + diferencia, async e => {
      const t = await preparar(e);
      const nombre = diferencia === "acentos" ? t.d.PESTANA.replace("e", "é") : t.d.PESTANA.replace(" ", "  ");
      assert.notEqual(t.d.PESTANA, nombre);
      const otra = t.duplicar(nombre);
      const fin = Math.max(...t.origen.filas.map(f => f.length));
      otra.filas[0][fin] = "Turnos";
      const antes = JSON.stringify(otra.filas);
      const actual = await t.p.evaluate(async () => {
        applySpreadsheetDocumentMeta(await fetchSpreadsheetDocumentMeta(state.spreadsheetId));
        return state.currentSheetTitle;
      });
      assert.equal(actual, t.origen.title);
      const error = await t.emitir();
      assert.equal(JSON.stringify(otra.filas) === antes, true, "se modificó la otra pestaña");
      assert.equal(error, "");
      assert.ok(t.origen.filas[0].some(c => c.includes("entrada codigo")));
      limpio(t.p);
    });
  }

  for (const puerta of [false, true]) prueba((puerta ? "Puerta" : "Entradas") +
    " no añade columnas si otra pestaña recibe el mismo nombre", async e => {
    const t = await preparar(e, puerta);
    const original = JSON.stringify(t.origen.filas);
    t.origen.title = "Inscripciones anteriores";
    const otra = t.duplicar(t.d.PESTANA);
    const error = await t.emitir();
    assert.equal(JSON.stringify(t.origen.filas) === original, true, "se modificó la pestaña anterior");
    assert.equal(JSON.stringify(otra.filas) === original, true, "se modificó la nueva");
    assert.match(error, /pestaña|grupos/);
    limpio(t.p);
  });

  // Las filas se borran por identificador: la pestaña equivocada perdería a otro grupo.
  for (const caso of ["un nombre parecido", "el mismo nombre"]) {
    prueba("eliminar un grupo no toca otra pestaña con " + caso, async e => {
      const t = await preparar(e);
      const reutilizado = caso === "el mismo nombre";
      if (reutilizado) t.origen.title = "Inscripciones anteriores";
      const otra = t.duplicar(reutilizado ? t.d.PESTANA : t.d.PESTANA.replace("e", "é"));
      const antes = JSON.stringify(otra.filas), propias = t.origen.filas.length;
      const r = await t.p.evaluate(async renovar => {
        if (renovar) applySpreadsheetDocumentMeta(await fetchSpreadsheetDocumentMeta(state.spreadsheetId));
        const grupo = currentSheetGroupsModel().groups[0];
        try { await deleteSheetGroup(grupo); return { titular: grupo.title, error: "" }; }
        catch (err) { return { titular: grupo.title, error: err.message }; }
      }, !reutilizado);
      assert.equal(JSON.stringify(otra.filas) === antes, true, "se modificó la otra pestaña");
      // El titular también puede figurar en la fila del grupo con el que comparte fuego.
      const sigue = t.origen.filas.some(f => f[1] === r.titular);
      if (reutilizado) {
        assert.match(r.error, /pestaña/);
        assert.equal(t.origen.filas.length, propias);
        assert.equal(sigue, true);
      } else {
        assert.equal(r.error, "");
        assert.equal(t.origen.filas.length, propias - 1);
        assert.equal(sigue, false);
      }
      limpio(t.p);
    });
  }
};
