"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, limpio } = require("../apoyo/pasos");
const CAMARA = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function abrir(e, modo) {
  const d = crearDelegacion();
  const guion = CAMARA + `
    window.intentos = 0;
    window.BarcodeDetector = class {
      static async getSupportedFormats() { return ["qr_code"]; }
      detect(origen) {
        const modo = ${JSON.stringify(modo)};
        if (modo === "foto" && origen instanceof HTMLVideoElement) return Promise.resolve([]);
        intentos++;
        const error = new DOMException("Lector temporalmente no disponible", "NotSupportedError");
        if (modo === "directo") throw error;
        if (modo === "vacio") return Promise.resolve([]);
        return Promise.reject(error);
      }
    };
    if (${JSON.stringify(modo)} === "local") {
      window.BarcodeDetector = undefined;
      window.jsQR = () => {
        if (++intentos === 1) throw new DOMException("Sin imagen", "InvalidStateError");
        return { data: "LECTURA-DE-PRUEBA" };
      };
    }`;
  const p = await e.persona(d.google, "ana", { ancho: 390, guion });
  await abrirGrupos(p, d);
  await p.evaluate(() => window.paellasNav("entries"));
  if (modo === "sin-libreria") await p.route("**/lib/jsQR.js", r => r.abort());
  const qr = await p.evaluate(async () => {
    await loadTicketLibraries();
    return createQrDataUrl("LECTURA-DE-PRUEBA");
  });
  await p.click("#entradasLectorBtn");
  await p.waitForSelector("#lectorLista li");
  return { p, qr };
}
async function comprobar(p) {
  await p.waitForSelector("#lectorFicha:not(.hidden)", { timeout: 5000 });
  assert.match(await p.textContent("#lectorFichaTitulo"), /No es una entrada/);
  assert.equal(await p.evaluate(() => intentos), 1);
  await p.keyboard.press("Escape");
  await p.waitForSelector("#lectorFicha", { state: "hidden" });
  await p.click("#lectorCloseBtn");
  assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
  limpio(p);
}

module.exports = prueba => {
  for (const [modo, fallo] of [["directo", "lanza una excepción"], ["promesa", "rechaza la lectura"]]) {
    prueba("la cámara sigue leyendo cuando el detector del navegador " + fallo, async e => {
      const { p, qr } = await abrir(e, modo);
      await p.evaluate(url => camaraFalsa.ensenar(url), qr);
      await comprobar(p);
    });
  }
  prueba("una foto se procesa en el dispositivo si el detector solo admite vídeo", async e => {
    const { p, qr } = await abrir(e, "foto");
    await p.setInputFiles("#lectorFoto", {
      name: "entrada.png", mimeType: "image/png", buffer: Buffer.from(qr.split(",")[1], "base64")
    });
    await comprobar(p);
  });
  prueba("un fotograma sin código no activa dos detectores a la vez", async e => {
    const { p } = await abrir(e, "vacio");
    await p.waitForFunction(() => intentos > 2);
    assert.equal(await p.evaluate(() => typeof window.jsQR), "undefined");
    assert.equal(await p.isVisible("#lectorFicha"), false);
    await p.click("#lectorCloseBtn");
    limpio(p);
  });
  prueba("un único fotograma ilegible tampoco detiene el lector local", async e => {
    const { p } = await abrir(e, "local");
    await p.waitForSelector("#lectorFicha:not(.hidden)", { timeout: 5000 });
    assert.match(await p.textContent("#lectorFichaTitulo"), /No es una entrada/);
    assert.equal(await p.evaluate(() => intentos), 2);
    limpio(p);
  });
  prueba("si no carga el lector local se libera la cámara y se puede volver a abrir", async e => {
    const { p, qr } = await abrir(e, "sin-libreria");
    await p.waitForFunction(() => intentos > 0 && !camaraFalsa.vivas(), null, { timeout: 5000 });
    assert.equal(await p.evaluate(() => intentos), 1);
    assert.ok(await p.isVisible("#lectorCamaraTexto"));
    await p.unroute("**/lib/jsQR.js");
    await p.evaluate(url => camaraFalsa.ensenar(url), qr);
    await p.click("#lectorCamaraBtn");
    await p.waitForSelector("#lectorFicha:not(.hidden)", { timeout: 5000 });
    assert.match(await p.textContent("#lectorFichaTitulo"), /No es una entrada/);
    assert.equal(await p.evaluate(() => intentos), 2);
    limpio(p);
  });
};
