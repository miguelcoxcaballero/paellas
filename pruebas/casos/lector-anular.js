"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const registro = "Registro de entradas";

async function abrir(e, d, usuario = "ana") {
  const p = await e.persona(d.google, usuario, { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  await p.evaluate(() => enTurnoLector(lector, async () => { await prepararUnaVez(lector); pintarLector(); }));
  return p;
}

async function estable(p) {
  await p.waitForFunction(() => lector && !lector.ocupado && !lector.marcando.size);
  await p.evaluate(async () => { await lector.turno; });
}

async function entrar(e, estado = "Enviada") {
  const d = crearDelegacion();
  const p = await abrir(e, d);
  const a = await p.evaluate(() => lector.gente[0]);
  const fila = d.google.filas(d.hoja.id, d.PESTANA)[a.sheetRow];
  assert.ok(a.statusCol >= 0 && a.code);
  fila[a.statusCol] = estado;
  d.google.tocar(d.hoja.id);
  await p.locator("#lectorLista .cobro").first().click();
  await p.locator(".aviso-accion:has-text('Deshacer')").waitFor();
  await estable(p);
  assert.equal(fila[a.statusCol], "HA ENTRADO");
  return { p, d, a, fila, log: d.google.filas(d.hoja.id, registro) };
}

async function anular(p, a) {
  await p.evaluate(codigo => alLeerQr(codigo), a.clave);
  await p.click("#lectorAnularBtn");
  await p.click("#lectorConfirmarBtn");
  await estable(p);
}

module.exports = prueba => {
  for (const original of ["Enviada", "Emitida"]) {
    prueba("Deshacer recupera la entrada " + original.toLowerCase() + " sin alterar el correo pendiente", async e => {
      const { p, d, a, fila, log } = await entrar(e, original);
      await p.click(".aviso-accion:has-text('Deshacer')");
      await p.waitForFunction(() => !lector.gente[0].dentro && !lector.porEscribir.size);
      await estable(p);
      assert.equal(log.length, 3);
      assert.equal(fila[a.statusCol], original);
      assert.ok(!fila[a.scannedAtCol]);
      const otro = await e.persona(d.google, "bea", { ancho: 1280 });
      await abrirGrupos(otro, d);
      await irA(otro, "entries");
      await otro.click("#entradasEnviarBtn");
      const opcion = otro.locator("#envioLista li").filter({ hasText: a.name });
      assert.equal(await opcion.locator("input").isChecked(), original === "Emitida");
      assert.equal(await opcion.locator(".envio-estado").textContent(), original === "Enviada" ? "Enviada" : "");
      limpio(p, otro);
    });
  }

  prueba("una puerta distinta también recupera Enviada al anular después de un corte", async e => {
    const { p, d, a, fila, log } = await entrar(e);
    const otra = await abrir(e, d, "bea");
    d.google.fallar({ si: /Registro de entradas.*append/, metodo: "POST", veces: 1, cortar: true, trasGuardar: true });
    await anular(otra, a);
    assert.equal(await otra.textContent("#lectorFichaTitulo"), "Anulada");
    assert.equal(fila[a.statusCol], "Enviada");
    assert.equal(log.length, 3);
    limpio(p, otra);
  });

  prueba("una anulación que llega tarde nunca borra la reentrada aceptada por otra puerta", async e => {
    const { p, d, a, fila, log } = await entrar(e);
    d.google.fallar({ si: /Registro de entradas.*append/, metodo: "POST", veces: 1, antes: () => {
      // La otra puerta termina ambas acciones justo entre la última lectura y la escritura.
      log.push([a.clave, "11:30", a.name, "Otra puerta", "Anulada", "segunda"]);
      log.push([a.clave, "11:31", a.name, "Otra puerta", "Entra", "tercera"]);
      d.google.tocar(d.hoja.id);
    } });
    await anular(p, a);
    assert.equal(log.length, 5);
    assert.equal(await p.textContent("#lectorFichaTitulo"), "No se ha anulado");
    assert.equal(fila[a.statusCol], "HA ENTRADO");
    assert.equal(await p.evaluate(() => lector.gente[0].marca), "tercera");
    assert.equal(await p.locator("#lectorLista .persona-estado").first().textContent(), "11:31");
    const otra = await abrir(e, d, "bea");
    assert.equal(await otra.evaluate(() => lector.gente[0].marca), "tercera");
    limpio(p, otra);
  });

  prueba("una anulación antigua sigue siendo válida y una repetida no invalida el acceso siguiente", async () => {
    const n = require("../../paellas-nucleo");
    const codigo = "PAE-PRUEBA";
    const entrada = (marca, evento = n.ENTRA) => [codigo, "10:00", "", "", evento, marca];
    const filas = [entrada("primera"), entrada("anterior", n.ANULADA)];
    assert.equal(n.entradaVigente(filas, codigo), null);
    const marca = n.marcaRegistro(n.ENTRA, { enviada: true });
    const anular = entrada(n.marcaRegistro(n.ANULADA, { marca }), n.ANULADA);
    filas.push(entrada(marca), entrada("otra puerta"), anular);
    assert.deepEqual(n.leerRegistro(filas, codigo), { vigente: null, enviada: true });
    filas.push(entrada("nueva"), anular);
    assert.equal(n.entradaVigente(filas, codigo).marca, "nueva");
    assert.equal(n.leerRegistro(filas, codigo).enviada, false);
  });
};
