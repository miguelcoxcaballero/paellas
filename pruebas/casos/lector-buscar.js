"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, ancho = 390) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho });
  await abrirGrupos(p, d);
  await irA(p, "door");
  const filas = p.locator("#lectorLista .fila-persona");
  await filas.first().waitFor();
  const [a, b] = await filas.evaluateAll(ff => ff.slice(0, 2).map(f => f.persona));
  const buscar = p.locator("#lectorBuscar");
  const ficha = p.locator("#lectorFicha");
  const registro = () => (d.google.pestana(d.hoja.id, "Registro de entradas") || { filas: [] }).filas.slice(1);
  const tecla = async texto => { await buscar.fill(texto); await buscar.press("Enter"); };
  return { p, filas, a, b, buscar, ficha, registro, tecla };
}

module.exports = prueba => {
  prueba("Intro abre la única persona por DNI y Escape devuelve el foco al buscador", async e => {
    const { p, filas, b, buscar, tecla, ficha, registro } = await preparar(e);
    await tecla(b.dni.toLowerCase());
    assert.equal(await filas.count(), 1);
    limpio(p);
    assert.ok(await ficha.isVisible());
    assert.equal(await ficha.locator("strong").textContent(), b.name);
    await p.keyboard.press("Escape");
    assert.ok(await ficha.isHidden());
    assert.ok(await buscar.evaluate(el => document.activeElement === el));
    assert.equal(registro().length, 0);
    limpio(p);
  });

  prueba("un grupo con varias personas no equivale a una sola coincidencia", async e => {
    const { p, filas, a, tecla, ficha, registro } = await preparar(e, 1280);
    await tecla(a.groupTitle);
    assert.equal(await p.locator("#lectorLista section").count(), 1);
    assert.ok(await filas.count() > 1);
    assert.ok(await ficha.isHidden());
    await tecla("sin coincidencias");
    assert.ok(await ficha.isHidden());
    assert.equal(registro().length, 0);
    limpio(p);
  });

  prueba("al salir de Puerta no se conserva la búsqueda sin resultados ni el aviso anterior", async e => {
    const { p, b, filas, buscar, registro } = await preparar(e);
    const consulta = b.dni + "9";
    await buscar.fill(consulta);
    assert.equal(await filas.count(), 0);
    assert.ok((await p.textContent("#lectorNada")).includes(consulta));
    await p.evaluate(() => estadoLector("No se ha podido abrir esa foto.", "error"));
    await irA(p, "groups");
    assert.equal(await buscar.inputValue(), "");
    assert.equal(await p.textContent("#lectorNada"), "");
    assert.equal(await p.textContent("#lectorEstado"), "");
    await irA(p, "door");
    await filas.first().waitFor();
    assert.equal(await p.textContent("#lectorNada"), "");
    assert.equal(registro().length, 0);
    limpio(p);
  });

  prueba("el botón de marcar por teclado deja seguir en la lista sin abrir una ficha", async e => {
    const { p, filas, ficha, registro } = await preparar(e, 1280);
    const boton = filas.first().locator(".cobro");
    await boton.press("Space");
    await p.waitForFunction(() => lector && !lector.marcando.size);
    await p.evaluate(async () => { await lector.turno; });
    assert.equal(registro().length, 1);
    assert.ok(await ficha.isHidden());
    assert.equal(await p.locator("#lectorLista .es-hecho").count(), 1);
    assert.ok(await boton.evaluate(el => document.activeElement === el));
    await p.keyboard.press("Tab");
    assert.ok(await filas.nth(1).locator(".persona-fila").evaluate(el => document.activeElement === el));
    limpio(p);
  });

  prueba("pulsar el nombre abre una sola ficha y da una única señal", async e => {
    const { p, filas, ficha, registro } = await preparar(e);
    await p.evaluate(() => { window.senales = []; playScanBeep = tipo => senales.push(tipo); });
    await filas.first().locator(".persona-nombre").click();
    assert.ok(await ficha.isVisible());
    assert.deepEqual(await p.evaluate(() => senales), ["valid"]);
    assert.equal(registro().length, 0);
    limpio(p);
  });

  prueba("el lector de teclado conserva la lectura del código completo y limpia la búsqueda", async e => {
    const { p, b, buscar, ficha, registro, tecla } = await preparar(e);
    assert.ok(b.code);
    await tecla(b.code.toLowerCase());
    assert.ok(await ficha.isVisible());
    assert.equal(await ficha.locator("strong").textContent(), b.name);
    assert.equal(await buscar.inputValue(), "");
    assert.equal(registro().length, 0);
    limpio(p);
  });
};
