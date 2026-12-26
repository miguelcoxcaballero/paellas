"use strict";
/* Pasos que repiten muchas pruebas. */
const assert = require("assert");
const { hasta } = require("./navegador");

/** Va directo a la hoja de grupos de la paella de primavera. */
async function abrirGrupos(pagina, d) {
  await pagina.evaluate((c) => loadPaellaFolder(c.id, [{ id: c.id, name: c.name }]), { id: d.primavera.id, name: d.primavera.name });
  await pagina.evaluate((h) => openDriveDocument(h), { id: d.hoja.id, name: d.hoja.name, mimeType: d.hoja.mimeType, parents: d.hoja.parents });
  await pagina.waitForSelector(".grupo-fila");
}
async function editar(pagina) {
  await pagina.click("#modeToggleBtn");
  await pagina.waitForSelector("#formularioModal.visible");
  await pagina.click("#formularioConfirmarBtn");
  await pagina.waitForFunction(() => state.editorMode === "edit" && !document.querySelector("#formularioModal.visible"));
}
async function abrirFicha(pagina, nombre) {
  await pagina.click(".grupo-fila:has-text('" + nombre + "')");
  await pagina.waitForFunction((n) => document.body.classList.contains("group-panel-open") && document.querySelector("#grupoPanel").textContent.includes(n), nombre);
}
const campo = (nombre) => "#grupoPanel [data-campo='" + nombre + "']";
async function poner(pagina, nombre, valor) {
  await pagina.fill(campo(nombre), valor);
  await pagina.press(campo(nombre), "Tab");
}
async function abrirPersona(pagina, nombre) { await pagina.click("#grupoPanel .persona-fila:has-text('" + nombre + "')"); }
/** La fila de la hoja (como { cabecera: valor }) cuyo responsable es ese. */
function grupo(d, responsable) {
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  const n = filas.findIndex((f, i) => i && f[1] === responsable);
  return n < 0 ? null : d.google.comoObjeto(d.hoja.id, d.PESTANA, n);
}
const guardado = (pagina) => pagina.waitForFunction(() => !hasPendingChanges() && !state.saveInFlight, null, { timeout: 12000 });
const aviso = (pagina, texto) => pagina.waitForSelector("text=" + texto, { timeout: 12000 });
function limpio(...paginas) { paginas.forEach((p) => assert.deepStrictEqual(p.errores, [])); }

module.exports = { abrirGrupos, editar, abrirFicha, campo, poner, abrirPersona, grupo, guardado, aviso, limpio, hasta };
