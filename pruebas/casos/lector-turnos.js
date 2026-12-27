"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const camara = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

// La cámara y el selector de fotos responden cuando la prueba lo decide.
const guion = camara + `
  window.lecturas = { video: [], foto: [], liberadas: 0 };
  window.createImageBitmap = async () => ({ width: 240, height: 240, close() { lecturas.liberadas++; } });
  window.BarcodeDetector = class {
    static async getSupportedFormats() { return ["qr_code"]; }
    async detect(origen) {
      const datos = Promise.withResolvers();
      lecturas[origen instanceof HTMLVideoElement ? "video" : "foto"].push(datos);
      return datos.promise;
    }
  };`;

async function abrir(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390, guion });
  await abrirGrupos(p, d);
  await irA(p, "door");
  const filas = p.locator("#lectorLista .fila-persona");
  await filas.first().waitFor();
  const [a, b] = await filas.evaluateAll(ff => ff.slice(0, 2).map(f => f.persona));
  assert.ok(a.code && b.code && a.code !== b.code);
  return { p, d, a, b };
}

async function iniciar(p, origen) {
  if (origen === "video") await p.click("#lectorCamaraBtn");
  else await p.setInputFiles("#lectorFoto", { name: "entrada.png", mimeType: "image/png", buffer: Buffer.from([1]) });
  await p.waitForFunction(k => lecturas[k].length === 1, origen);
}

async function completar(p, origen, codigo, i = 0) {
  await p.evaluate(([k, i, rawValue]) => lecturas[k][i].resolve([{ rawValue }]), [origen, i, codigo]);
  if (origen === "video") await p.waitForFunction(i => lecturas.video.length > i + 1 || !document.querySelector("#lectorFicha.hidden"), i, { timeout: 5000 });
  else await p.waitForFunction(i => lecturas.liberadas > i, i);
}

async function seguir(p, b) {
  await p.waitForSelector("#lectorFicha:not(.hidden) strong");
  assert.equal(await p.textContent("#lectorFichaDatos strong"), b.name);
  await p.click("#lectorSeguirBtn");
  await p.waitForSelector("#lectorFicha", { state: "hidden" });
}

module.exports = prueba => {
  for (const [primera, siguiente] of [["video", "buscador"], ["video", "foto"], ["foto", "buscador"]]) {
    prueba("la lectura pendiente de " + primera + " se descarta al elegir otra persona por " + siguiente, async e => {
      const { p, d, a, b } = await abrir(e);
      await iniciar(p, primera);
      if (siguiente === "foto") {
        await iniciar(p, "foto");
        await completar(p, "foto", b.code);
      } else {
        await p.fill("#lectorBuscar", b.code);
        await p.press("#lectorBuscar", "Enter");
      }
      await seguir(p, b);
      await completar(p, primera, a.code);
      assert.equal(await p.isVisible("#lectorFicha"), false, "la lectura anterior volvió a abrir una ficha");
      assert.equal(d.google.pestana(d.hoja.id, "Registro de entradas")?.filas.length > 1, false);
      if (primera === "video") {
        await completar(p, "video", a.code, 1);
        await seguir(p, a);
        await p.click("#lectorCamaraBtn");
        assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
      } else {
        assert.doesNotMatch(await p.textContent("#lectorEstado"), /Leyendo/);
      }
      limpio(p);
    });
  }

  prueba("marcar desde la lista también descarta la foto anterior sin registrar a otra persona", async e => {
    const { p, d, b } = await abrir(e);
    await iniciar(p, "foto");
    const boton = p.locator("#lectorLista .fila-persona .cobro").first();
    await boton.click();
    await p.waitForSelector("#lectorLista .cobro.es-hecho");
    await completar(p, "foto", b.code);
    assert.equal(await p.isVisible("#lectorFicha"), false);
    assert.equal(d.google.pestana(d.hoja.id, "Registro de entradas").filas.length, 2);
    assert.doesNotMatch(await p.textContent("#lectorEstado"), /Leyendo/);
    limpio(p);
  });

  prueba("si se abandona Puerta en segundo plano, la cámara no se abre en una sesión nueva", async e => {
    const { p } = await abrir(e);
    await iniciar(p, "video");
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    await irA(p, "groups");
    await irA(p, "door");
    await p.waitForSelector("#puertaView");
    await p.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await p.waitForSelector("#lectorLista .fila-persona");
    assert.equal(await p.evaluate(() => camaraFalsa.pistas.length), 1);
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    limpio(p);
  });
};
