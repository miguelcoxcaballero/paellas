"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const CAMARA = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function abrir(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "bea", { ancho: 390, alto: 844, guion: CAMARA });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  const fila = p.locator("#lectorLista .fila-persona").first();
  const primerQR = await fila.evaluate(li => li.persona.clave);
  const permiso = d.primavera.permisosPropios.find(x => x.email === d.google.usuarios.get("bea").emailAddress);
  const cambiar = rol => { permiso.role = rol; d.google.tocar(d.hoja.id); };
  const releer = () => p.evaluate(async () => {
    lector.fichaLeida = 0;
    lector.leido -= 5000;
    await refrescarLector();
  });
  const ficha = () => p.evaluate(codigo => alLeerQr(codigo), primerQR);
  const registros = () => (d.google.pestana(d.hoja.id, "Registro de entradas") || { filas: [] }).filas.slice(1);
  return { d, p, fila, cambiar, releer, ficha, registros };
}

module.exports = prueba => {
  prueba("una ficha ya abierta actualiza los botones al cambiar de editor a lector y al revés", async e => {
    const { p, cambiar, ficha, releer, registros } = await abrir(e);
    await ficha();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    cambiar("reader");
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.match(await p.textContent("#lectorFichaDetalle"), /solo puede consultar/);
    cambiar("writer");
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), true);
    assert.doesNotMatch(await p.textContent("#lectorFichaDetalle"), /solo puede consultar/);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("quien pierde la edición mientras decide si anular ya no puede confirmar la anulación", async e => {
    const { p, cambiar, fila, releer, registros } = await abrir(e);
    await fila.locator(".cobro").click();
    await p.waitForSelector("#avisos button:has-text('Deshacer')");
    await fila.locator(".persona-fila").click();
    await p.click("#lectorAnularBtn");
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    cambiar("reader");
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.equal(await p.isVisible("#lectorAnularBtn"), false);
    assert.match(await p.textContent("#lectorFichaTitulo"), /Ya ha entrado/);
    assert.equal(registros().length, 1);
    limpio(p);
  });

  prueba("si Drive retira la edición justo antes de confirmar se actualiza sin pedir otro intento", async e => {
    const { p, cambiar, ficha, registros } = await abrir(e);
    await ficha();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    cambiar("reader");
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => lector && !lector.ocupado);
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.match(await p.textContent("#lectorFichaDetalle"), /solo puede consultar/);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("si desaparece una entrada, la ficha abierta no ofrece dar paso", async e => {
    const { p, d, fila, releer, registros } = await abrir(e);
    await p.evaluate(() => enTurnoLector(lector, async () => { await prepararUnaVez(lector); pintarLector(); }));
    const actual = await fila.evaluate(li => li.persona);
    assert.ok(actual.code && actual.codeCol >= 0);
    await fila.locator(".persona-fila").click();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    d.google.filas(d.hoja.id, d.PESTANA)[actual.sheetRow][actual.codeCol] = "";
    d.google.tocar(d.hoja.id);
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.match(await p.textContent("#lectorFichaTitulo"), /Ya no está en la lista/);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("si se pierde la lectura, se apagan cámara y ficha y se retira la lista", async e => {
    const { d, p, fila, releer, registros } = await abrir(e);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    await p.evaluate(async () => { await lector.turno; });
    await fila.locator(".persona-fila").click();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    d.primavera.permisosPropios = d.primavera.permisosPropios.filter(x => x.email !== d.google.usuarios.get("bea").emailAddress);
    await releer();
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    assert.equal(await p.isVisible("#lectorFicha"), false);
    assert.equal(await p.locator("#lectorLista li").count(), 0);
    assert.equal(await p.textContent("#lectorFichaDatos"), "");
    assert.equal(registros().length, 0);
    limpio(p);
  });

  for (const [estado, texto] of [[503, "Interrupción"], [403, "User rate limit exceeded"]]) prueba("una interrupción o cuota temporal conserva ficha y lista (" + estado + ")", async e => {
    const { d, p, releer, ficha, registros } = await abrir(e);
    await ficha();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    d.google.fallar({ si: /values:batchGet/, metodo: "GET", estado, cuerpo: { error: { message: texto } }, veces: 1 });
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), true);
    assert.ok(await p.locator("#lectorLista li").count() > 0);
    assert.equal(registros().length, 0);
    limpio(p);
  });
};
