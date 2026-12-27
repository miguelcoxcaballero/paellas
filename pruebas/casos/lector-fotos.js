"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390, guion: "window.BarcodeDetector = undefined;" });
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
    assert.equal(d.google.pestana(d.hoja.id, "Registro de entradas")?.filas.length > 1, false);
    await p.click("#lectorSeguirBtn");
  };
  return { p, a, b, comprobar };
}

// Códigos generados por la aplicación y leídos desde una foto real del lienzo, sin cámara.
async function foto(p, codigos, vertical = false, giro = 0) {
  const imagen = await p.evaluate(async ({ codigos, vertical, giro }) => {
    await loadTicketLibraries();
    const c = document.createElement("canvas");
    c.width = vertical ? 460 : 900;
    c.height = vertical ? 900 : 460;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    if (vertical) { g.translate(460, 0); g.rotate(Math.PI / 2); }
    const lugares = codigos.length === 2 ? [[220, 232, 328], [657, 212, 85]]
      : [[160, 225, 210], [458, 180, 190], [735, 265, 182]];
    for (const [i, codigo] of codigos.entries()) {
      const img = new Image();
      img.src = createQrDataUrl(codigo);
      await img.decode();
      const [x, y, lado] = lugares[i];
      g.save();
      g.translate(x, y);
      g.rotate((i % 2 ? -1 : 1) * giro * Math.PI / 180);
      g.drawImage(img, -lado / 2, -lado / 2, lado, lado);
      g.restore();
    }
    return c.toDataURL();
  }, { codigos, vertical, giro });
  await p.setInputFiles("#lectorFoto", { name: "foto.png", mimeType: "image/png", buffer: Buffer.from(imagen.split(",")[1], "base64") });
}

module.exports = prueba => {
  prueba("una entrada repetida en la foto no oculta el código de otra persona", async e => {
    const { p, a, b, comprobar } = await preparar(e);
    await foto(p, [a.code, a.code, b.code]);
    await comprobar();
    await foto(p, [a.code, a.code, a.code], true);
    await p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    limpio(p);
  });

  prueba("dos entradas y un cartel girados se distinguen de una entrada con dos carteles", async e => {
    const { p, a, b, comprobar } = await preparar(e);
    const cartel = "https://example.com/";
    await foto(p, [a.code, cartel, b.code], true, -17);
    await comprobar();
    await foto(p, [cartel, b.code, "https://example.com/horarios"], false, 11);
    await p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), b.name);
    limpio(p);
  });

  prueba("un segundo código pequeño cuenta aunque esté en el otro extremo de la foto", async e => {
    const { p, a, b, comprobar } = await preparar(e);
    await foto(p, [a.code, b.code]);
    await comprobar();
    await foto(p, [b.code, a.code], true, 11);
    await comprobar();
    limpio(p);
  });
};
