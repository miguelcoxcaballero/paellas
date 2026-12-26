"use strict";
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, limpio } = require("../apoyo/pasos");

// Con PAELLAS_PROBAR_IMPRESION=1, Poppler pinta cada página completa a ancho de móvil.
// Las imágenes se pasan en memoria al mismo lector de fotos que utiliza la puerta.
async function comprobarImpresion(p, pdf, codigos) {
  for (const [i, codigo] of codigos.entries()) {
    const png = execFileSync("pdftoppm", [
      "-f", String(i + 1), "-singlefile", "-scale-to-x", "320", "-scale-to-y", "-1", "-png", "-"
    ], { input: pdf, stdio: "pipe" });
    const leido = await p.evaluate(async imagen => {
      const foto = new Image();
      foto.src = "data:image/png;base64," + imagen;
      await foto.decode();
      const leer = await detectorQr();
      return leer(foto, foto.naturalWidth, foto.naturalHeight);
    }, png.toString("base64"));
    assert.equal(leido, codigo, "El QR de la página " + (i + 1) + " no corresponde a su entrada");
  }
}

module.exports = prueba => {
  prueba("las 23 entradas caben en un PDF ligero sin reducir la resolución de los QR", async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { ancho: 375 });
    await abrirGrupos(p, d);
    await p.evaluate(() => window.paellasNav("entries"));
    const resultado = await p.evaluate(async () => {
      const grupos = currentSheetGroupsModel().groups.filter(g => canEmitTicketsForPaymentStatus(g.payment.status));
      const personas = await emitirEntradas(grupos.map(g => g.id));
      const diseno = await disenoParaEntradas();
      const pdf = await dibujarEntradas(personas, diseno);
      const individual = await dibujarEntradas(personas.slice(0, 1), diseno);
      const lector = new FileReader();
      const url = await new Promise((ok, fallo) => {
        lector.onload = () => ok(lector.result);
        lector.onerror = fallo;
        lector.readAsDataURL(pdf);
      });
      return { codigos: personas.map(p => p.code), datos: url.split(",")[1], individual: individual.size };
    });
    assert.equal(new Set(resultado.codigos).size, 23);
    assert.ok(resultado.individual < 64 * 1024, "Una entrada sin logos ocupa " + resultado.individual + " bytes");
    const pdf = Buffer.from(resultado.datos, "base64");
    assert.ok(pdf.length < 1024 * 1024, "La descarga completa ocupa " + pdf.length + " bytes");
    const texto = pdf.toString("latin1");
    assert.equal((texto.match(/\/Type \/Page\b/g) || []).length, 23);
    assert.ok((texto.match(/\/Width 4\d\d\b/g) || []).length >= 23);
    if (process.env.PAELLAS_PROBAR_IMPRESION === "1") {
      await comprobarImpresion(p, pdf, resultado.codigos);
    }
    limpio(p);
  });
};
