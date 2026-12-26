"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, limpio } = require("../apoyo/pasos");
const guion = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function abrir(e, ancho = 390) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho, guion });
  await abrirGrupos(p, d);
  await p.evaluate(() => window.paellasNav("entries"));
  await p.click("#entradasLectorBtn");
  await p.waitForSelector("#lectorLista li");
  await p.waitForSelector("#lectorCamara.encendida");
  await p.evaluate(() => document.fonts.ready);
  return p;
}

async function cabe(p, selector) {
  const r = await p.locator(selector).first().boundingBox();
  const { width, height } = p.viewportSize();
  assert.ok(r && r.x >= -1 && r.y >= -1 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1,
    selector + " fuera de " + width + "×" + height + ": " + JSON.stringify(r));
}

async function tamano(p, width, height) {
  await p.setViewportSize({ width, height });
  await p.waitForFunction(h => Math.abs(document.getElementById("lectorCard").getBoundingClientRect().height - h) <= 1, height);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
}

module.exports = prueba => {
  prueba("girar el móvil permite leer el código y buscar sin desplazar los controles", async e => {
    const p = await abrir(e);
    for (const [w, h] of [[320,568], [520,320], [568,320], [640,360], [740,360], [844,390], [390,844]]) {
      await tamano(p, w, h);
      for (const sel of ["#lectorCloseBtn", "#lectorCamaraBtn", "#lectorHoja", "#lectorBuscar", "#lectorLista button"]) await cabe(p, sel);
      const camara = await p.locator("#lectorCamara").boundingBox();
      assert.ok(Math.min(camara.width, camara.height) >= 160);
      assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 1);
    }
    limpio(p);
  });

  prueba("con el teclado abierto queda a la vista el primer resultado y se puede tocar", async e => {
    const p = await abrir(e);
    const buscar = p.locator("#lectorBuscar");
    await buscar.tap();
    await tamano(p, 390, 396);
    const nombre = await p.locator("#lectorLista .persona-nombre").first().innerText();
    await buscar.fill(nombre);
    await cabe(p, "#lectorBuscar");
    await cabe(p, "#lectorLista button");
    await p.locator("#lectorLista button").first().tap();
    await p.waitForSelector("#lectorFicha");
    await cabe(p, "#lectorSeguirBtn");
    assert.ok((await p.textContent("#lectorFichaDatos")).includes(nombre));
    limpio(p);
  });

  prueba("apagar la cámara deja sitio para la lista y encenderla recupera la vista", async e => {
    const p = await abrir(e);
    await tamano(p, 320, 568);
    await p.tap("#lectorCamaraBtn");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    assert.equal(await p.isVisible("#lectorCamara"), false);
    await cabe(p, "#lectorLista li:nth-child(3) button");
    await p.tap("#lectorCamaraBtn");
    await p.waitForSelector("#lectorCamara.encendida");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 1);
    await cabe(p, "#lectorBuscar");
    limpio(p);
  });

  prueba("Escape devuelve el foco a la persona y luego al botón de apertura", async e => {
    const p = await abrir(e, 1280);
    const fila = p.locator("#lectorLista button").first();
    await fila.focus();
    await p.keyboard.press("Enter");
    await p.waitForSelector("#lectorFicha");
    assert.equal(await p.evaluate(() => document.activeElement.id), "lectorConfirmarBtn");
    await p.keyboard.press("Escape");
    assert.ok(await fila.evaluate(f => document.activeElement === f));
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => document.activeElement.id), "entradasLectorBtn");
    limpio(p);
  });
};
