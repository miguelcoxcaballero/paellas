"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const camara = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

module.exports = prueba => {
  for (const etapa of ["formatos", "vídeo", "foto"]) {
    prueba("el lector local toma el relevo si el navegador no responde al consultar " + etapa, async e => {
      const d = crearDelegacion();
      const guion = camara + `
        window.intentos = 0;
        const esperar = () => new Promise(fin => { intentos++; window.continuar = fin; });
        window.BarcodeDetector = class {
          static async getSupportedFormats() { return ${JSON.stringify(etapa)} === "formatos" ? esperar() : ["qr_code"]; }
          detect() { return esperar(); }
        };`;
      const p = await e.persona(d.google, "ana", { ancho: 390, guion });
      await abrirGrupos(p, d);
      await irA(p, "door");
      const filas = p.locator("#lectorLista .fila-persona");
      await filas.first().waitFor();
      const [a, b] = await filas.evaluateAll(ff => ff.slice(0, 2).map(f => f.persona));
      assert.ok(a.code && b.code && a.code !== b.code);
      const foto = etapa === "foto";
      const imagen = await p.evaluate(async codigo => {
        await loadTicketLibraries();
        return createQrDataUrl(codigo);
      }, b.code);
      if (foto) {
        await p.setInputFiles("#lectorFoto", {
          name: "entrada.png", mimeType: "image/png", buffer: Buffer.from(imagen.split(",")[1], "base64")
        });
      } else {
        await p.evaluate(url => camaraFalsa.ensenar(url), imagen);
        await p.tap("#lectorCamaraBtn");
      }
      await p.waitForFunction(() => intentos > 0);
      await p.waitForSelector("#lectorFicha:not(.hidden) strong", { timeout: 9000 });
      assert.equal(await p.textContent("#lectorFichaDatos strong"), b.name);
      assert.equal(await p.evaluate(() => intentos), 1);
      await p.evaluate(() => camaraFalsa.ensenar(""));
      await p.click("#lectorSeguirBtn");
      // Una respuesta tardía no puede abrir una ficha diferente ni apuntar una entrada.
      await p.evaluate(respuesta => continuar(respuesta), etapa === "formatos" ? ["qr_code"] : [{ rawValue: a.code }]);
      assert.equal(await p.isVisible("#lectorFicha"), false);
      assert.doesNotMatch(await p.textContent("#lectorEstado"), /Leyendo/);
      assert.equal(d.google.pestana(d.hoja.id, "Registro de entradas")?.filas.length > 1, false);
      await irA(p, "groups");
      assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
      limpio(p);
    });
  }
};
