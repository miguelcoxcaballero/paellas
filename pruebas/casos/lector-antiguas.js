"use strict";
// Al abrir la cámara se fijan en la hoja los QR que antes dependían del orden.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const guion = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function preparar(e, modo) {
  const d = crearDelegacion({ latencia: 4 });
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  const nombre = filas[0].indexOf("Responsable - nombre completo");
  const pago = filas[0].indexOf("Pago - estado");
  const [a, b] = filas.map((fila, i) => i && fila[pago] !== "Petición de grupo" ? i : 0).filter(Boolean);
  if (modo === "mismo nombre") filas[b][nombre] = filas[a][nombre];
  const p = await e.persona(d.google, "ana", { guion, ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForSelector("#lectorLista li");
  const impresas = await p.evaluate(() => lector.gente.filter(q => canEmitTicketsForPaymentStatus(q.pago.status)));
  assert.equal(impresas.length, 23);
  let cambio = false;
  d.google.fallar({ si: /:batchUpdate/, metodo: "POST", despues: peticion => {
    if (cambio || !peticion.cuerpo.includes("entrada codigo")) return;
    if (modo === "relevo") {
      filas[a][filas[0].indexOf("Responsable - DNI")] = "OTRO-IDENTIFICADOR";
      filas[a][filas[0].indexOf("Responsable - email UPV")] = "nuevo@example.com";
    } else if (modo === "petición") filas[a][pago] = "Petición de grupo";
    else [filas[a], filas[b]] = [filas[b], filas[a]];
    d.google.tocar(d.hoja.id);
    cambio = true;
  } });
  await p.click("#lectorCamaraBtn");
  await p.waitForFunction(() => lector.preparado, null, { timeout: 15000 });
  assert.ok(cambio);
  const ahora = await p.evaluate(() => lector.gente);
  return { p, d, impresas, ahora, a, b };
}

module.exports = prueba => {
  for (const modo of ["distinto nombre", "mismo nombre"]) prueba("ordenar grupos de " + modo + " al encender la cámara conserva cada QR", async e => {
    const { p, impresas, ahora, a, b } = await preparar(e, modo);
    for (const q of impresas) {
      const actual = ahora.find(c => c.code === q.code);
      assert.ok(actual, "la entrada impresa sigue en la hoja");
      assert.equal(actual.dni, q.dni);
      assert.equal(actual.email, q.email);
      assert.equal(actual.guardado, true);
      assert.equal(actual.sheetRow, q.sheetRow === a ? b : q.sheetRow === b ? a : q.sheetRow);
    }
    const ver = impresas.find(q => q.sheetRow === a && q.role === "responsable");
    await p.evaluate(c => alLeerQr(c), ver.code);
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    assert.equal(await p.evaluate(() => lector.persona.dni), ver.dni);
    limpio(p);
  });

  for (const modo of ["relevo", "petición"]) prueba("no asignar el QR anterior al perder la plaza por " + modo, async e => {
    const { p, impresas, ahora, a } = await preparar(e, modo);
    const ver = impresas.find(q => q.sheetRow === a && q.role === "responsable");
    assert.ok(!ahora.some(q => q.code === ver.code));
    await p.evaluate(c => alLeerQr(c), ver.code);
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.equal(ahora.filter(q => q.sheetRow !== a && q.guardado).length, impresas.filter(q => q.sheetRow !== a).length);
    limpio(p);
  });
};
