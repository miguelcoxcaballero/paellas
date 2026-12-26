"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, grupo, hasta, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  const fila = p.locator("#lectorLista .fila-persona").first();
  await fila.waitFor();
  const persona = await fila.evaluate(li => li.persona);
  const celda = (campo, valor) => {
    const filas = d.google.filas(d.hoja.id, d.PESTANA);
    const col = filas[0].indexOf(campo);
    assert.ok(col >= 0);
    filas[persona.sheetRow][col] = valor;
    d.google.tocar(d.hoja.id);
  };
  const registro = () => (d.google.pestana(d.hoja.id, "Registro de entradas") || { filas: [] }).filas.slice(1);
  const marcar = () => fila.locator(".cobro").click();
  const ficha = () => fila.locator(".persona-fila").click();
  const confirmar = () => p.click("#lectorConfirmarBtn");
  const titulo = () => p.textContent("#lectorFichaTitulo");
  const estable = async () => {
    await p.waitForFunction(() => lector && !lector.ocupado && !lector.marcando.size);
    await p.evaluate(async () => { await lector.turno; });
  };
  return { d, p, persona, celda, marcar, ficha, confirmar, titulo, estable, registro };
}

module.exports = prueba => {
  prueba("si el pago cambia mientras la lista está abierta, se vuelve a preguntar antes de dar acceso", async e => {
    const { p, persona, celda, marcar, confirmar, titulo, estable, registro } = await preparar(e);
    assert.equal(persona.pago.status, "Pagado");
    celda("Pago - estado", "Pendiente de pago");
    await marcar();
    await estable();
    assert.equal(registro().length, 0);
    assert.equal(await titulo(), "No ha pagado");
    await confirmar();
    await estable();
    assert.equal(registro().length, 1);
    assert.equal(await titulo(), "Dentro");
    limpio(p);
  });

  prueba("un pago cambiado tras abrir una ficha también requiere una confirmación actualizada", async e => {
    const { p, celda, ficha, confirmar, titulo, estable, registro } = await preparar(e);
    await ficha();
    assert.equal(await titulo(), "Puede entrar");
    celda("Pago - estado", "Pendiente de pago");
    await confirmar();
    await estable();
    assert.equal(registro().length, 0);
    assert.equal(await titulo(), "No ha pagado");
    await confirmar();
    await estable();
    assert.equal(registro().length, 1);
    limpio(p);
  });

  prueba("Deshacer nunca anula una entrada posterior de otra puerta", async e => {
    const { d, p, persona, marcar, estable, registro } = await preparar(e);
    await marcar();
    const accion = p.locator(".aviso-accion:has-text('Deshacer')");
    await accion.waitFor();
    await estable();
    assert.equal(registro().length, 1);
    const filas = d.google.filas(d.hoja.id, "Registro de entradas");
    const otra = (estado, marca) => filas.push([registro()[0][0], "12:45", persona.name, "Otra puerta", estado, marca]);
    otra("Anulada", "anulacion-2");
    otra("Entra", "entrada-3");
    d.google.tocar(d.hoja.id);
    await accion.click();
    await estable();
    assert.equal(registro().length, 3);
    assert.equal(grupo(d, persona.name)["Responsable - entrada estado"], "HA ENTRADO");
    limpio(p);
  });

  prueba("al reintentar un estado pendiente manda el último registro de la puerta", async e => {
    const { d, p, persona, marcar, estable, registro } = await preparar(e);
    d.google.fallar({ si: /Registro de entradas.*append/, metodo: "POST", veces: 1, despues: () => {
      d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces: 1, estado: 503 });
    } });
    await marcar();
    await p.waitForSelector(".aviso-accion:has-text('Deshacer')");
    await estable();
    assert.equal(registro().length, 1);
    assert.equal(await p.evaluate(() => lector.porEscribir.size), 1);
    const filas = d.google.filas(d.hoja.id, "Registro de entradas");
    filas.push([registro()[0][0], "12:45", persona.name, "Otra puerta", "Anulada", "anulacion-2"]);
    d.google.tocar(d.hoja.id);
    await p.evaluate(async () => { lector.leido = 0; await refrescarLector(); });
    await estable();
    await hasta(() => d.google.registro.some(r => r.estado === 503), "hubo un fallo temporal");
    assert.equal(await p.evaluate(() => lector.porEscribir.size), 0);
    assert.notEqual(grupo(d, persona.name)["Responsable - entrada estado"], "HA ENTRADO");
    assert.equal(await p.locator("#lectorLista .es-hecho").count(), 0);
    limpio(p);
  });
};
