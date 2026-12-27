"use strict";
// Las dos paellas tienen una pestaña de respuestas con el mismo título.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio, hasta } = require("../apoyo/pasos");

module.exports = prueba => {
  for (const momento of ["la primera lectura", "la ampliación de columnas", "la lectura de las cabeceras", "el guardado de códigos"]) {
    prueba("Parar durante " + momento + " impide iniciar nuevas escrituras del envío", async e => {
      const d = crearDelegacion({ latencia: 4 });
      const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
      await abrirGrupos(p, d);
      await irA(p, "entries");
      await p.evaluate(() => stopCollabPolling());
      await p.click("#entradasEnviarBtn");
      await p.click("#envioTodas");
      const primera = p.locator("#envioLista li input").first();
      await primera.check();
      let soltar, ampliada = false;
      d.google.fallar({ si: new RegExp(d.hoja.id + "(/values)?:batch(Get|Update)"), despues: async peticion => {
        let paso = ampliada ? "la lectura de las cabeceras" : "la primera lectura";
        if (peticion.metodo === "POST") {
          if (peticion.cuerpo.includes("PAE-")) paso = "el guardado de códigos";
          else { ampliada = true; paso = "la ampliación de columnas"; }
        }
        if (!soltar && paso === momento) await new Promise(ok => { soltar = ok; });
      } });
      let desde;
      try {
        await p.click("#envioConfirmarBtn");
        await hasta(() => soltar, "se alcanza " + momento);
        await p.click("#envioCancelBtn");
        desde = d.google.registro.length;
      } finally { soltar?.(); }
      await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
      assert.deepEqual(d.google.registro.slice(desde).filter(r => r.metodo !== "GET").map(r => r.metodo), []);
      assert.equal(d.google.avisos.length, 0);
      assert.ok(await primera.isChecked());
      await p.click("#envioConfirmarBtn");
      await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
      assert.equal(d.google.avisos.length, 1);
      assert.ok(!await primera.isChecked());
      limpio(p);
    });
  }

  for (const momento of [
    "la espera de turno", "la primera lectura", "la ampliación de columnas", "la lectura de las cabeceras",
    "el guardado de los códigos", "la verificación final", "la confirmación de la descarga"
  ]) prueba("cambiar de paella durante " + momento + " no escribe en la otra", async e => {
    const d = crearDelegacion({ latencia: 4 });
    const p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    await irA(p, "entries");
    const otra = d.hojaCerrada.id;
    const destino = () => d.google.filas(otra, d.PESTANA);
    const antes = JSON.stringify(destino());
    let soltar, ampliada = false, codigos = false, releida = false;
    const fase = async nombre => {
      if (nombre === momento && !soltar) await new Promise(ok => { soltar = ok; });
    };
    // Espera expresamente al cambio de hoja, sin depender de cuánto tarde la red.
    await p.evaluate(() => stopCollabPolling());
    if (momento === "la espera de turno") {
      await p.evaluate(() => { enTurno(() => new Promise(ok => { window.seguir = ok; })); });
      soltar = () => p.evaluate(() => window.seguir());
    }
    d.google.fallar({ si: new RegExp(d.hoja.id + "(/values)?:batch(Get|Update)"), despues: async peticion => {
      if (peticion.metodo === "POST") {
        if (peticion.cuerpo.includes("PAE-")) {
          codigos = true;
          await fase("el guardado de los códigos");
        } else if (!ampliada) {
          ampliada = true;
          await fase("la ampliación de columnas");
        }
      } else if (codigos) {
        await fase(releida ? "la confirmación de la descarga" : "la verificación final");
        releida = true;
      } else await fase(ampliada ? "la lectura de las cabeceras" : "la primera lectura");
    } });
    const pdfs = [];
    p.on("download", a => pdfs.push(a.suggestedFilename()));
    await p.evaluate(() => {
      const descargar = descargarEntradas;
      descargarEntradas = async function (...args) {
        try { await descargar(...args); } finally { window.finDeEmision = true; }
      };
    });
    try {
      await p.click("#entradasPdfBtn");
      await hasta(() => soltar, "se alcanza " + momento);
      await p.evaluate(() => returnToDrive());
      await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
      await p.waitForFunction(id => state.spreadsheetId === id && state.currentSheetTitle, otra);
    } finally { await soltar?.(); }
    await p.waitForFunction(() => window.finDeEmision);
    await p.waitForSelector(".grupo-fila");
    const escrituras = d.google.registro.filter(r => r.url.includes("/spreadsheets/" + otra) && r.metodo !== "GET");
    assert.deepEqual(escrituras.map(r => r.url.split(otra)[1]), []);
    assert.ok(JSON.stringify(destino()) === antes);
    assert.deepEqual(pdfs, []);
    assert.equal(d.google.avisos.length, 0);
    assert.doesNotMatch(await p.textContent("#avisos"), /PDF/i);
    assert.deepEqual(await p.evaluate(() => state.sheetBase[state.currentSheetTitle]), destino().map(f => {
      const copia = f.slice();
      while (copia.length && !copia.at(-1)) copia.pop();
      return copia;
    }));
    limpio(p);
  });

  prueba("al ordenar la hoja al preparar las columnas se conservan los códigos impresos de cada persona", async e => {
    const d = crearDelegacion(), p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    await irA(p, "entries");
    const antes = await p.evaluate(() => {
      stopCollabPolling();
      return gruposConEntradas().flatMap(g => buildTicketPeopleFromGroup(g));
    });
    let cambio = false;
    d.google.fallar({ si: /:batchUpdate/, metodo: "POST", despues: peticion => {
      if (cambio || !peticion.cuerpo.includes("entrada codigo")) return;
      const filas = d.google.filas(d.hoja.id, d.PESTANA);
      const a = antes[0].sheetRow, b = antes.find(t => t.sheetRow !== a).sheetRow;
      [filas[a], filas[b]] = [filas[b], filas[a]];
      d.google.tocar(d.hoja.id);
      cambio = true;
    } });
    const tras = await p.evaluate(() => emitirEntradas(gruposConEntradas().map(g => g.id)));
    assert.ok(cambio);
    assert.equal(tras.length, antes.length);
    assert.notEqual(tras.find(q => q.email === antes[0].email).sheetRow, antes[0].sheetRow);
    for (const q of antes) {
      const actual = tras.find(a => a.email === q.email && a.name === q.name);
      assert.equal(actual.code, q.code);
      assert.equal(actual.guardado, true);
    }
    limpio(p);
  });

  prueba("si se pierde la respuesta al preparar la hoja el siguiente PDF no duplica cabeceras ni códigos", async e => {
    const d = crearDelegacion(), p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    await irA(p, "entries");
    d.google.fallar({ si: /:batchUpdate/, metodo: "POST", veces: 1, cortar: true, trasGuardar: true });
    const emitir = () => p.evaluate(async () => {
      try { return (await emitirEntradas(gruposConEntradas().map(g => g.id))).map(q => q.code); }
      catch { return []; }
    });
    const primera = await emitir();
    const segunda = await emitir();
    assert.equal(segunda.length, 23);
    assert.equal(new Set(segunda).size, segunda.length);
    if (primera.length) assert.deepEqual(primera, segunda);
    const cabeceras = d.google.filas(d.hoja.id, d.PESTANA)[0].filter(c => c && c.includes("entrada "));
    assert.ok(cabeceras.length);
    assert.equal(new Set(cabeceras).size, cabeceras.length);
    limpio(p);
  });
};
