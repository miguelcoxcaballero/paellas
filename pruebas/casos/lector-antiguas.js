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
  await p.evaluate(async () => { await lector.turno; });
  assert.ok(cambio);
  const ahora = await p.evaluate(() => lector.gente);
  return { p, d, impresas, ahora, a, b };
}

module.exports = prueba => {
  for (const motivo of ["sin edición", "solo con peticiones"]) prueba("encender la cámara " + motivo + " no da por guardados los QR antiguos", async e => {
    const d = crearDelegacion();
    // Una apertura anterior pudo crear solo el registro, sin llegar a preparar los códigos.
    const registro = d.google.nuevaPestana("Registro de entradas", [require("../../paellas-nucleo").CABECERA_REGISTRO]);
    d.google.hojas.get(d.hoja.id).pestanas.push(registro);
    const permiso = d.primavera.permisosPropios.find(x => x.email === d.google.usuarios.get("bea").emailAddress);
    const filas = d.google.filas(d.hoja.id, d.PESTANA);
    const pago = filas[0].indexOf("Pago - estado");
    const pagos = filas.map(fila => fila[pago]);
    if (motivo === "sin edición") permiso.role = "reader";
    else for (const fila of filas.slice(1)) fila[pago] = "Petición de grupo";
    const p = await e.persona(d.google, "bea", { guion, ancho: 390, alto: 844 });
    await abrirGrupos(p, d);
    await irA(p, "door");
    await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
    assert.equal(await p.evaluate(() => lector.canEdit), motivo !== "sin edición");
    await p.click("#lectorCamaraBtn");
    await p.evaluate(async () => { await lector.turno; });
    assert.equal(await p.evaluate(() => lector.model.conCodigos), false);
    assert.equal(registro.filas.length, 1);
    permiso.role = "writer";
    filas.forEach((fila, i) => { fila[pago] = pagos[i]; });
    d.google.tocar(d.hoja.id);
    const entrada = await p.evaluate(async () => {
      lector.fichaLeida = 0;
      lector.leido -= 5000;
      await refrescarLector();
      return lector.gente.find(q => q.role === "responsable" && canEmitTicketsForPaymentStatus(q.pago.status));
    });
    assert.ok(entrada.code && !entrada.guardado);
    await p.evaluate(c => alLeerQr(c), entrada.code);
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => !lector.ocupado && !lector.porEscribir.size, null, { timeout: 5000 });
    assert.equal(registro.filas.length, 2);
    assert.equal(registro.filas[1][0], entrada.code);
    assert.equal(await p.evaluate(() => lector.gente.filter(q => q.guardado).length), 23);
    // Al volver a abrir la lista en otro orden, el acceso sigue siendo de la misma persona.
    await p.click("#lectorSeguirBtn");
    await irA(p, "groups");
    const a = entrada.sheetRow;
    const b = filas.findIndex((f, i) => i && i !== a && f[pago] !== "Petición de grupo");
    [filas[a], filas[b]] = [filas[b], filas[a]];
    d.google.tocar(d.hoja.id);
    await irA(p, "door");
    await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
    const actual = await p.evaluate(c => lector.gente.find(q => q.code === c), entrada.code);
    assert.equal(actual.dni, entrada.dni);
    assert.equal(actual.sheetRow, b);
    assert.ok(actual.dentro);
    limpio(p);
  });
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
