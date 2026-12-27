"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

// Dos filas con el mismo código tras copiar y pegar en la hoja. Los ejemplos son del simulador.
async function preparar(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  const gente = await p.evaluate(async () => {
    const ids = currentSheetGroupsModel().groups.filter(g => canEmitTicketsForPaymentStatus(g.payment.status)).map(g => g.id);
    return emitirEntradas(ids, () => true);
  });
  const [a, b] = gente, otra = gente.find(x => x.groupId !== a.groupId);
  const fila = persona => d.google.filas(d.hoja.id, d.PESTANA)[persona.sheetRow];
  assert.ok(a && b && otra && a.code && b.code && a.code !== b.code);
  assert.equal(fila(b)[b.codeCol], b.code);
  const repetir = (activo = true) => { fila(b)[b.codeCol] = activo ? " " + a.code.toLowerCase() + " " : b.code; d.google.tocar(d.hoja.id); };
  const registro = () => (d.google.pestana(d.hoja.id, "Registro de entradas") || { filas: [] }).filas.slice(1);
  const abrirPuerta = async () => {
    await irA(p, "door");
    await p.waitForSelector("#lectorLista .fila-persona");
  };
  const leer = () => p.evaluate(codigo => alLeerQr(codigo), a.code);
  const comprobar = async () => {
    assert.match(await p.textContent("#lectorFichaTitulo"), /repetido/i);
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.equal(await p.isVisible("#lectorAnularBtn"), false);
    assert.equal(registro().length, 0);
    assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
    assert.notEqual(fila(b)[b.statusCol], "HA ENTRADO");
    limpio(p);
  };
  return { d, p, a, b, otra, repetir, abrirPuerta, leer, comprobar, registro };
}

module.exports = prueba => {
  prueba("el lector no elige a la primera persona de un QR repetido", async e => {
    const { p, repetir, abrirPuerta, leer, comprobar, b } = await preparar(e);
    repetir();
    await abrirPuerta();
    await leer();
    await comprobar();
    await p.click("#lectorSeguirBtn");
    await p.locator("#lectorLista .persona-fila").filter({ hasText: b.name }).first().click();
    await comprobar();
  });

  prueba("una copia entre leer y confirmar no deja pasar a dos personas con el mismo QR", async e => {
    const { p, repetir, abrirPuerta, leer, comprobar } = await preparar(e);
    await abrirPuerta();
    await leer();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    repetir();
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => lector && !lector.ocupado);
    await comprobar();
  });

  prueba("la lista también bloquea el acceso repetido y se recupera al corregir la hoja", async e => {
    const { p, a, repetir, abrirPuerta, comprobar, leer, registro } = await preparar(e);
    repetir();
    await abrirPuerta();
    const fila = p.locator("#lectorLista .fila-persona").filter({ hasText: a.name }).first();
    assert.match(await fila.locator(".cobro").getAttribute("aria-label"), /repetido/i);
    assert.equal(await p.locator("#lectorLista .cobro.es-repetido").count(), 2);
    assert.equal(await p.locator("#lectorLista .cobro.es-repetido.es-hecho").count(), 0);
    await fila.locator(".cobro").click();
    await comprobar();
    repetir(false);
    await p.click("#lectorSeguirBtn");
    await leer();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    assert.equal(await p.locator("#lectorLista .cobro.es-repetido").count(), 0);
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => lector && !lector.ocupado);
    assert.equal(registro().length, 1);
    assert.equal(registro()[0][0], a.code);
    limpio(p);
  });

  prueba("la actualización de Puerta retira la confirmación si se repite el código de la ficha abierta", async e => {
    const { p, repetir, abrirPuerta, comprobar, leer } = await preparar(e);
    await abrirPuerta();
    await leer();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    repetir();
    await p.evaluate(() => refrescarLector());
    await p.waitForFunction(() => /repetido/i.test(document.querySelector("#lectorFichaTitulo").textContent), null, { timeout: 8500 });
    await comprobar();
  });

  prueba("la emisión comprueba la hoja entera aunque solo se elija una entrada", async e => {
    const { p, a, otra, repetir } = await preparar(e);
    repetir();
    const emitir = persona => p.evaluate(async ({ key, groupId }) => {
      try { return (await emitirEntradas([groupId], x => x.key === key))[0].code; }
      catch (err) { return err.message; }
    }, persona);
    assert.match(await emitir(a), /repetido/i);
    assert.equal(await emitir(otra), otra.code);
    limpio(p);
  });

  prueba("nunca se comparte el PDF de dos destinatarios que tienen el mismo código", async e => {
    const { d, p, a, b, repetir } = await preparar(e);
    repetir();
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    for (const persona of [a, b]) await p.locator("#envioLista li").filter({ hasText: persona.name }).first().locator("input").check();
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando);
    assert.equal(d.google.avisos.length, 0);
    assert.equal([...d.google.archivos.values()].filter(f => f.mimeType === "application/pdf").length, 0);
    assert.match(await p.textContent("#envioEstado"), /repetido/i);
    limpio(p);
  });

  prueba("una clave incompleta en la hoja no se imprime ni se marca como emitida", async e => {
    const { d, p, a, otra } = await preparar(e);
    const fila = d.google.filas(d.hoja.id, d.PESTANA)[a.sheetRow];
    const emitir = q => p.evaluate(async ({ key, groupId }) => {
      try { return (await emitirEntradas([groupId], x => x.key === key))[0].code; }
      catch (err) { return err.message; }
    }, q);
    const inicio = d.google.registro.length;
    fila[a.statusCol] = "Pendiente";
    for (const valor of ["Prueba", a.code + "-copia", a.code + "/" + otra.code]) {
      fila[a.codeCol] = valor;
      d.google.tocar(d.hoja.id);
      assert.match(await emitir(a), /código.*hoja/i);
      assert.equal(fila[a.statusCol], "Pendiente");
      assert.equal(await emitir(otra), otra.code);
    }
    assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo === "POST" && r.url.includes("spreadsheets/")));
    fila[a.codeCol] = "  " + a.code.toLowerCase() + "  ";
    d.google.tocar(d.hoja.id);
    assert.equal(await emitir(a), a.code);
    assert.equal(fila[a.statusCol], "Emitida");
    limpio(p);
  });

  prueba("un código con sufijo no se envía como si fuera el de otra persona", async e => {
    const { d, p, a, b } = await preparar(e);
    d.google.filas(d.hoja.id, d.PESTANA)[b.sheetRow][b.codeCol] = a.code + "-copia";
    d.google.tocar(d.hoja.id);
    // La persona que envía las entradas ya abre el listado con la hoja corregida a mano.
    await p.evaluate(() => returnToDrive());
    await abrirGrupos(p, d);
    await irA(p, "entries");
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista li").filter({ hasText: b.name }).first().locator("input").check();
    assert.equal(await p.locator("#envioLista input:checked").count(), 1);
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando);
    assert.equal(d.google.avisos.length, 0);
    assert.equal([...d.google.archivos.values()].filter(f => f.mimeType === "application/pdf").length, 0);
    assert.match(await p.textContent("#envioEstado"), /código.*hoja/i);
    limpio(p);
  });

  prueba("Puerta distingue una clave completa de un fragmento en otro código", async e => {
    const { p, a, b, abrirPuerta, registro } = await preparar(e);
    await abrirPuerta();
    for (const valor of [a.code + "-COPIA", a.code + "_2", "OTRO-" + a.code, a.code + "Ñ"]) {
      await p.evaluate(c => alLeerQr(c), valor);
      assert.equal(await p.textContent("#lectorFichaTitulo"), "No es una entrada");
      assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
      assert.equal(await p.locator("#lectorFichaDatos strong").count(), 0);
      await p.click("#lectorSeguirBtn");
    }
    // El mismo QR, su enlace y dos entradas distintas se siguen distinguiendo.
    const enlace = "https://example.com/?entrada=" + a.code.toLowerCase() + "&tipo=grupo";
    await p.evaluate(c => alLeerQr(c), enlace);
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    await p.click("#lectorSeguirBtn");
    await p.evaluate(c => alLeerQr(c), enlace + "&otra=" + b.code);
    assert.equal(await p.textContent("#lectorFichaTitulo"), "Varios códigos");
    assert.equal(registro().length, 0);
    limpio(p);
  });

  prueba("una clave corta de las primeras entradas se puede volver a imprimir y leer entera", async e => {
    const { d, p, a, abrirPuerta, registro } = await preparar(e);
    const clave = "PAE-X3";
    d.google.filas(d.hoja.id, d.PESTANA)[a.sheetRow][a.codeCol] = clave;
    d.google.tocar(d.hoja.id);
    assert.equal(await p.evaluate(async ({ key, groupId }) =>
      (await emitirEntradas([groupId], x => x.key === key))[0].code, a), clave);
    await abrirPuerta();
    await p.evaluate(c => alLeerQr(c), clave);
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), true);
    assert.equal(registro().length, 0);
    limpio(p);
  });
};
