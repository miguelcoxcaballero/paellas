"use strict";
/* Pasos que repiten muchas pruebas. */
const assert = require("assert");
const { hasta } = require("./navegador");

/** Entra en la paella de primavera desde la lista: se abre en Grupos. */
async function abrirGrupos(pagina, d) {
  await pagina.click("#paellasGrid .fila-abrir:has-text('" + d.primavera.name + "')");
  await pagina.waitForSelector(".grupo-fila");
}
/** Las cuatro secciones, tocando la que toque según el ancho. */
async function irA(pagina, seccion) {
  await pagina.locator("#viewTabs [data-view='" + seccion + "']:visible, .barra-abajo [data-nav='" + seccion + "']:visible").first().click();
  await pagina.waitForFunction((s) => state.spreadsheetViewMode === s, seccion);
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

module.exports = { abrirGrupos, irA, abrirFicha, campo, poner, abrirPersona, grupo, guardado, aviso, limpio, hasta };
