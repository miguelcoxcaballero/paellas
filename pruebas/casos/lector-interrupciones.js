"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const CAMARA = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function abrir(e, guion) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390, guion: CAMARA + "\n" + guion });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForSelector("#lectorLista li");
  return { p, d };
}

// Los fotogramas se completan bajo demanda, sin abrir la cámara ni leer fotos del dispositivo.
const FOTOS = `
  window.fotos = [];
  window.createImageBitmap = async () => {
    const foto = { width: 240, height: 240, cerrada: false,
      close() { this.cerrada = true; }, datos: Promise.withResolvers() };
    fotos.push(foto);
    return foto;
  };
  window.BarcodeDetector = class {
    static async getSupportedFormats() { return ["qr_code"]; }
    async detect(origen) {
      if (!origen.datos) return [];
      origen.leyendo = true;
      return origen.datos.promise;
    }
  };
`;
async function foto(p, i) {
  await p.setInputFiles("#lectorFoto", { name: "entrada.png", mimeType: "image/png", buffer: Buffer.from([1]) });
  await p.waitForFunction(n => fotos[n]?.leyendo, i);
}
async function resolver(p, i, texto) {
  await p.evaluate(([n, valor]) => fotos[n].datos.resolve(valor ? [{ rawValue: valor }] : []), [i, texto]);
  // El contraste con el lector local puede necesitar más de un fotograma al cargar la librería.
  await p.waitForFunction(n => fotos[n].cerrada, i);
}
const recursosLibres = async p => assert.ok(await p.evaluate(() => fotos.every(f => f.cerrada)), "Queda una foto en memoria");

module.exports = prueba => {
  prueba("un fallo de reproducción libera la cámara y permite encenderla de nuevo", async e => {
    const { p } = await abrir(e, `
      const reproducir = HTMLVideoElement.prototype.play;
      HTMLVideoElement.prototype.play = function () {
        HTMLVideoElement.prototype.play = reproducir;
        return Promise.reject(new DOMException("Bloqueado", "NotAllowedError"));
      };`);
    await p.click("#lectorCamaraBtn");
    await p.waitForSelector("text=/No se ha podido iniciar la lectura/");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1 && document.getElementById("lectorVideo").readyState >= 2);
    await irA(p, "groups");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    limpio(p);
  });

  prueba("si no llega vídeo se vuelve a conectar la misma pista una vez", async e => {
    const { p } = await abrir(e, `
      window.inicios = [];
      HTMLVideoElement.prototype.play = function () {
        const inicio = Promise.withResolvers();
        inicios.push({ inicio, pista: this.srcObject.getVideoTracks()[0] });
        return inicio.promise;
      };`);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => inicios.length === 2);
    assert.ok(await p.evaluate(() => inicios[0].pista === inicios[1].pista && camaraFalsa.pistas.length === 1));
    await p.evaluate(() => {
      inicios[0].inicio.reject(new DOMException("Interrumpido", "AbortError"));
      inicios[1].inicio.resolve();
    });
    await p.waitForSelector("#lectorCamara.encendida");
    assert.equal(await p.textContent("#lectorCamaraTexto"), "");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 1);
    await p.click("#lectorCamaraBtn");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    limpio(p);
  });

  prueba("si el vídeo no arranca en dos intentos se libera la cámara y se puede reintentar", async e => {
    const { p } = await abrir(e, `
      const reproducir = HTMLVideoElement.prototype.play;
      window.inicios = 0;
      HTMLVideoElement.prototype.play = function () {
        if (++inicios === 2) HTMLVideoElement.prototype.play = reproducir;
        return new Promise(() => {});
      };`);
    await p.click("#lectorCamaraBtn");
    await p.waitForSelector("text=/No se ha podido iniciar la lectura/", { timeout: 12000 });
    assert.deepEqual(await p.evaluate(() => [inicios, camaraFalsa.vivas(), document.querySelector("#lectorVideo").srcObject]), [2, 0, null]);
    assert.match(await p.textContent("#lectorCamaraBtn"), /Escanear/);
    await p.click("#lectorCamaraBtn");
    await p.waitForSelector("#lectorCamara.encendida");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 1);
    await irA(p, "groups");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    limpio(p);
  });
  prueba("elegir una segunda foto descarta la primera y libera ambas", async e => {
    const { p } = await abrir(e, FOTOS);
    await foto(p, 0);
    await foto(p, 1);
    await resolver(p, 0, "anterior");
    assert.equal(await p.isVisible("#lectorFicha"), false);
    await resolver(p, 1, "");
    assert.match(await p.textContent("#lectorEstado"), /código/);
    await recursosLibres(p);
    limpio(p);
  });

  prueba("salir o cambiar de paella durante una foto libera la imagen y descarta el resultado", async e => {
    const { p, d } = await abrir(e, FOTOS);
    await foto(p, 0);
    await p.evaluate(() => returnToDrive());
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
    await irA(p, "door");
    await p.waitForSelector("#lectorLista li");
    await resolver(p, 0, "anterior");
    assert.equal(await p.isVisible("#lectorFicha"), false);
    await foto(p, 1);
    await irA(p, "groups");
    await resolver(p, 1, "anterior");
    assert.equal(await p.isVisible("#lectorFicha"), false);
    await recursosLibres(p);
    limpio(p);
  });

  prueba("una foto ilegible se libera y el lector continúa funcionando", async e => {
    const { p } = await abrir(e, FOTOS);
    await foto(p, 0);
    await p.evaluate(() => fotos[0].datos.reject(new Error("Imagen ilegible")));
    await p.waitForFunction(() => document.getElementById("lectorEstado").textContent.includes("abrir"));
    await recursosLibres(p);
    await foto(p, 1);
    await resolver(p, 1, "otro tipo de código");
    await p.waitForSelector("#lectorFicha");
    assert.match(await p.textContent("#lectorFichaTitulo"), /No es una entrada/);
    await recursosLibres(p);
    limpio(p);
  });

  for (const momento of ["antes de preparar", "al marcar", "al deshacer", "cambiar de sección"]) {
    prueba("la comprobación de puerta se limita a la paella abierta: " + momento, async e => {
      const { p, d } = await abrir(e, "");
      await p.evaluate(async preparar => {
        clearTimeout(relojLector);
        await lector.turno;
        if (preparar) await enTurnoLector(lector, () => prepararUnaVez(lector));
      }, momento !== "antes de preparar");
      const marcar = () => p.locator("#lectorLista .cobro").first().click();
      if (momento === "al deshacer") {
        await marcar();
        await p.locator(".aviso-accion:has-text('Deshacer')").waitFor();
        await p.evaluate(async () => { await lector.turno; });
      }
      const escrituras = () => d.google.registro.filter(r => r.metodo === "POST" && r.url.includes("spreadsheets/"));
      const antes = escrituras().length;
      await p.evaluate(() => {
        window.anterior = lector;
        const original = window.fetch;
        window.fetch = async (...args) => {
          const respuesta = await original(...args);
          if (String(args[0]).includes("values:batchGet")) {
            window.fetch = original;
            await new Promise(resolve => { window.seguirEntrada = resolve; });
          }
          return respuesta;
        };
      });
      if (momento === "al deshacer") await p.click(".aviso-accion:has-text('Deshacer')");
      else await marcar();
      await p.waitForFunction(() => !!window.seguirEntrada);
      if (momento === "cambiar de sección") await irA(p, "groups");
      else {
        await p.evaluate(() => returnToDrive());
        await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
        await irA(p, "door");
        await p.waitForSelector("#lectorLista li");
      }
      await p.evaluate(async () => {
        window.seguirEntrada();
        await window.anterior.turno;
      });
      const nuevas = escrituras().slice(antes);
      if (momento === "cambiar de sección") assert.equal(nuevas.filter(r => r.url.includes(":append")).length, 1);
      else {
        assert.equal(nuevas.length, 0);
        assert.equal(await p.isVisible("#lectorFicha"), false);
        assert.equal(await p.isVisible("#avisos .aviso-accion"), false);
      }
      limpio(p);
    });
  }
};
