"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const CAMARA = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function abrir(e, nativo = false) {
  const d = crearDelegacion();
  const guion = CAMARA + (nativo ? `
    window.lecturas = [];
    window.BarcodeDetector = class {
      static async getSupportedFormats() { return ["qr_code"]; }
      async detect() { return lecturas.map(rawValue => ({ rawValue })); }
    };` : "\nwindow.BarcodeDetector = undefined;");
  const p = await e.persona(d.google, "ana", { ancho: 390, guion });
  await abrirGrupos(p, d);
  await irA(p, "door");
  const filas = p.locator("#lectorLista .fila-persona");
  await filas.first().waitFor();
  const [a, b] = await filas.evaluateAll(ff => ff.slice(0, 2).map(f => f.persona));
  assert.ok(a.code && b.code && a.code !== b.code);
  const comprobar = async () => {
    await p.waitForSelector("#lectorFicha:not(.hidden)", { timeout: 5000 });
    assert.match(await p.textContent("#lectorFichaTitulo"), /Varios códigos/);
    assert.equal(await p.textContent("#lectorFichaDatos"), "");
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.equal(await p.isVisible("#lectorAnularBtn"), false);
    assert.equal(d.google.pestana(d.hoja.id, "Registro de entradas")?.filas.slice(1).length || 0, 0);
    await p.click("#lectorSeguirBtn");
  };
  return { p, a, b, comprobar };
}

// Códigos generados por la propia aplicación. No se usa la cámara del equipo.
async function foto(p, codigos) {
  const datos = await p.evaluate(async codigos => {
    await loadTicketLibraries();
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 400;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    for (const [i, codigo] of codigos.entries()) {
      const img = new Image();
      img.src = createQrDataUrl(codigo);
      await img.decode();
      g.drawImage(img, 24 + i * 425, 24 + i * 35, 332 - i * 90, 332 - i * 90);
    }
    return c.toDataURL();
  }, codigos);
  await p.setInputFiles("#lectorFoto", { name: "entradas.png", mimeType: "image/png", buffer: Buffer.from(datos.split(",")[1], "base64") });
}

module.exports = prueba => {
  prueba("una lectura con dos entradas no elige a la primera persona al pulsar Intro", async e => {
    const { p, a, b, comprobar } = await abrir(e);
    const buscar = p.locator("#lectorBuscar");
    await buscar.fill(a.code + " " + b.code.toLowerCase());
    await buscar.press("Enter");
    await comprobar();
    await buscar.fill(a.code);
    await buscar.press("Enter");
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    limpio(p);
  });

  prueba("la cámara avisa de dos QR distintos y sigue disponible para uno solo", async e => {
    const { p, a, b, comprobar } = await abrir(e, true);
    await p.evaluate(par => { window.lecturas = par; }, [a.code, b.code]);
    await p.click("#lectorCamaraBtn");
    await comprobar();
    await p.evaluate(c => { window.lecturas = [c, c.toLowerCase()]; }, b.code);
    await p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), b.name);
    await p.click("#lectorSeguirBtn");
    await p.click("#lectorCamaraBtn");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    limpio(p);
  });

  prueba("la cámara local separa dos entradas alineadas y espera si solo entiende una parte", async e => {
    const { p, a, b, comprobar } = await abrir(e);
    await p.evaluate(async codigos => {
      await loadTicketLibraries();
      await loadLocalLibrary("jsQR.js", "jsQR");
      const c = document.createElement("canvas");
      c.width = c.height = 300;
      const g = c.getContext("2d");
      g.fillStyle = "white";
      g.fillRect(0, 0, c.width, c.height);
      for (const [i, codigo] of codigos.entries()) {
        const img = new Image();
        img.src = createQrDataUrl(codigo);
        await img.decode();
        g.drawImage(img, 6 + 166 * i, 86, 122, 122);
      }
      await camaraFalsa.ensenar(c.toDataURL());
      // El conjunto no se entiende y, al principio, uno de los QR tampoco.
      const leer = window.jsQR;
      const control = window.pruebaPar = { cuadros: 0, parcial: 0, completo: false };
      window.jsQR = (pixeles, ancho, alto) => {
        if (ancho === 640 && alto === 480) {
          control.cuadros++;
          return null;
        }
        const qr = leer(pixeles, ancho, alto);
        if (!control.completo && qr?.data === codigos[1]) return null;
        if (qr?.data === codigos[0]) control.parcial ||= control.cuadros;
        return qr;
      };
    }, [a.code, b.code]);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => pruebaPar.parcial && pruebaPar.cuadros > pruebaPar.parcial, null, { timeout: 5000 });
    assert.ok(await p.evaluate(() => pruebaPar.parcial > 1));
    assert.equal(await p.isVisible("#lectorFicha"), false);
    await p.evaluate(() => { pruebaPar.completo = true; });
    await comprobar();
    await p.click("#lectorCamaraBtn");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    limpio(p);
  });

  prueba("el lector local distingue dos QR en una foto sin dar por buena la primera entrada", async e => {
    const { p, a, b, comprobar } = await abrir(e);
    await foto(p, [a.code, b.code]);
    await comprobar();
    await foto(p, [a.code]);
    await p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    limpio(p);
  });

  prueba("un QR de un cartel junto a la entrada no impide leerla", async e => {
    const cartel = "https://example.com/cartel";
    // En esta foto jsQR encuentra antes el cartel y tiene que seguir buscando.
    const sin = await abrir(e);
    await foto(sin.p, [sin.a.code, cartel]);
    await sin.p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await sin.p.textContent("#lectorFichaDatos strong"), sin.a.name);
    limpio(sin.p);
    const { p, a } = await abrir(e, true);
    await p.evaluate(par => { window.lecturas = par; }, [cartel, a.code]);
    await p.click("#lectorCamaraBtn");
    await p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    limpio(p);
  });
};
