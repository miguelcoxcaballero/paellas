"use strict";
// Una paella puede tener la hoja de otra tanda dentro de una subcarpeta. Se abre desde Archivos.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

const CARPETA = "application/vnd.google-apps.folder";
async function preparar(e, niveles = 1) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  let sub = d.primavera;
  for (let i = 0; i < niveles; i++) sub = d.google.crearArchivo("ana", { name: "Turno " + (i + 1), mimeType: CARPETA, parents: [sub.id] });
  const hoja = d.google.crearHoja("ana", "Turno de tarde", sub.id, { [d.PESTANA]: d.google.filas(d.hoja.id, d.PESTANA).map(f => f.slice()) });
  const diseno = (padre, eventName) => d.google.crearArchivo("ana", {
    name: "ticket-design.json", mimeType: "application/json", contenido: JSON.stringify({ eventName }),
    parents: [d.google.crearArchivo("ana", { name: "Archivos Entradas", mimeType: CARPETA, parents: [padre.id] }).id]
  });
  diseno(d.primavera, "Mañana");
  diseno(sub, "Tarde");
  await abrirGrupos(p, d);
  await irA(p, "settings");
  await p.click("#ajustesFilas button:has-text('Archivos')");
  for (let i = 0; i < niveles; i++) await p.click("#archivosLista .fila-abrir:has-text('Turno " + (i + 1) + "')");
  await p.click("#archivosLista .fila-abrir:has-text('Turno de tarde')");
  const abierta = id => p.waitForFunction(x => typeof state !== "undefined" && state.spreadsheetId === x && !state.activePaellaLoading && !state.hojaSuelta && hojaLeida(), id, { timeout: 15000 });
  await abierta(hoja.id);
  await p.waitForFunction(id => location.hash.includes("hoja=" + id), hoja.id);
  return { d, p, sub, hoja, abierta };
}

module.exports = prueba => {
  for (const niveles of [1, 3]) {
    prueba("recargar con la hoja de una subcarpeta abierta sigue en ella y en su diseño (" + niveles + (niveles > 1 ? " niveles)" : " nivel)"), async e => {
      const { d, p, sub, hoja, abierta } = await preparar(e, niveles);
      await irA(p, "entries");
      await p.click("#entradasDisenoBtn");
      await p.waitForFunction(() => document.querySelector("#entriesDesignEventName").value === "Tarde");
      await p.reload();
      await abierta(hoja.id);
      await p.waitForFunction(() => document.querySelector("#entriesDesignEventName").value === "Tarde");
      await p.waitForFunction(x => state.entradasParentFolderId === x, sub.id);
      assert.equal(await p.evaluate(() => state.spreadsheetViewMode), "design");
      assert.equal(await p.getByText("ya no está").count(), 0);
      await irA(p, "groups");
      await p.waitForSelector(".grupo-fila");
      assert.ok((await p.evaluate(() => location.hash)).includes("hoja=" + hoja.id));
      // Desde la portada se vuelve a la hoja principal.
      await p.evaluate(() => returnToDrive("paellas"));
      await abrirGrupos(p, d);
      await abierta(d.hoja.id);
      assert.ok(!(await p.evaluate(() => location.hash)).includes("hoja="));
      limpio(p);
    });
  }

  for (const cambio of ["otra paella", "papelera"]) {
    prueba("si la hoja de la subcarpeta ya no está en la paella, al recargar se avisa y se abre la principal (" + cambio + ")", async e => {
      const { d, p, sub, hoja, abierta } = await preparar(e);
      if (cambio === "papelera") sub.trashed = hoja.trashed = true;
      else sub.parents = [d.bienvenida.id];
      d.google.tocar(sub.id);
      await p.reload();
      await p.waitForSelector("text=Esa hoja ya no está en esta paella", { timeout: 15000 });
      await abierta(d.hoja.id);
      limpio(p);
    });
  }

  prueba("el botón atrás vuelve de la hoja de la subcarpeta a Archivos y adelante la abre otra vez", async e => {
    const { p, hoja, abierta } = await preparar(e);
    await p.goBack();
    await p.waitForFunction(() => state.spreadsheetViewMode === "files");
    await p.waitForSelector("#archivosLista .fila-abrir:has-text('Turno de tarde')");
    await p.goForward();
    await abierta(hoja.id);
    assert.equal(await p.evaluate(() => state.spreadsheetViewMode), "groups");
    limpio(p);
  });

  prueba("con dos diseños guardados no se envía ninguna entrada", async e => {
    const { d, p, sub } = await preparar(e);
    const carpeta = [...d.google.archivos.values()].find(f => f.name === "Archivos Entradas" && f.parents[0] === sub.id);
    d.google.crearArchivo("ana", { name: "ticket-design.json", mimeType: "application/json", parents: [carpeta.id], contenido: JSON.stringify({ eventName: "Otro" }) });
    await irA(p, "entries");
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista li input").first().check();
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 25000 });
    assert.match(await p.textContent("#envioEstado"), /varios diseños/);
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });
};
