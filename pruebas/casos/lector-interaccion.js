"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 1280, alto: 820 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  await p.evaluate(() => enTurnoLector(lector, async () => { await prepararUnaVez(lector); pintarLector(); }));
  const filas = p.locator("#lectorLista .fila-persona");
  const [a, b] = await filas.evaluateAll(ff => ff.slice(0, 2).map(f => f.persona));
  const registro = () => d.google.filas(d.hoja.id, "Registro de entradas").slice(1);
  const estable = async () => {
    await p.waitForFunction(() => lector && !lector.ocupado && !lector.marcando.size);
    await p.evaluate(async () => { await lector.turno; });
  };
  return { d, p, filas, a, b, registro, estable };
}

module.exports = prueba => {
  for (const selector of [".cobro", ".persona-fila"]) prueba("una lectura de teclado desde " + selector + " busca el código en vez de pulsar la fila", async e => {
    const { p, a, b, filas, registro, estable } = await preparar(e);
    await p.fill("#lectorBuscar", a.dni);
    await filas.first().locator(selector).focus();
    await p.keyboard.type(b.clave);
    await p.keyboard.press("Enter");
    await estable();
    assert.equal(registro().length, 0);
    assert.equal(await p.isVisible("#lectorFicha"), true);
    assert.equal(await p.textContent("#lectorFichaDatos strong"), b.name);
    assert.equal(await p.inputValue("#lectorBuscar"), "");
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => document.activeElement.id), "lectorBuscar");
    limpio(p);
  });

  for (const repetir of [false, true]) prueba("dos lecturas de teclado no dan paso " + (repetir ? "con la misma entrada" : "a la persona anterior"), async e => {
    const { p, a, b, registro, estable } = await preparar(e);
    await p.focus("#lectorBuscar");
    await p.keyboard.type(a.clave);
    await p.keyboard.press("Enter");
    await p.waitForSelector("#lectorConfirmarBtn:enabled");
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    // El lector USB escribe el código y pulsa Intro, incluso si ya hay una ficha.
    await p.keyboard.type(repetir ? a.clave : b.clave);
    await p.keyboard.press("Enter");
    await estable();
    assert.equal(registro().length, 0);
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    assert.equal(await p.textContent("#lectorFichaTitulo"), "Puede entrar");
    await p.keyboard.press("Tab");
    assert.equal(await p.evaluate(() => document.activeElement.id), "lectorConfirmarBtn");
    await p.keyboard.press("Enter");
    await estable();
    assert.equal(registro().length, 1);
    limpio(p);
  });

  prueba("una lectura de teclado tampoco confirma una anulación pendiente", async e => {
    const { p, a, b, filas, registro, estable } = await preparar(e);
    await filas.first().locator(".cobro").click();
    await estable();
    await p.evaluate(codigo => alLeerQr(codigo), a.clave);
    await p.click("#lectorAnularBtn");
    await p.focus("#lectorConfirmarBtn");
    assert.equal(await p.textContent("#lectorConfirmarBtn"), "Anular");
    await p.keyboard.type(b.clave);
    await p.keyboard.press("Enter");
    await estable();
    assert.equal(registro().length, 1);
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    await p.keyboard.press("Shift+Tab");
    assert.equal(await p.evaluate(() => document.activeElement.id), "lectorSeguirBtn");
    await p.keyboard.press("Escape");
    assert.ok(await p.isHidden("#lectorFicha"));
    limpio(p);
  });

  for (const desde of ["buscar", "lista", "código"]) prueba("mantener pulsado Intro al abrir desde " + desde + " no da acceso", async e => {
    const { p, filas, a, registro, estable } = await preparar(e);
    if (desde === "lista") await filas.first().locator(".persona-fila").focus();
    else await p.fill("#lectorBuscar", desde === "código" ? a.clave : a.dni);
    await p.keyboard.down("Enter");
    await p.waitForSelector("#lectorConfirmarBtn:enabled");
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    await p.keyboard.down("Enter");
    await p.keyboard.up("Enter");
    await estable();
    assert.equal(registro().length, 0);
    assert.equal(await p.textContent("#lectorFichaTitulo"), "Puede entrar");
    await p.focus("#lectorConfirmarBtn");
    await p.keyboard.press("Enter");
    await estable();
    assert.equal(registro().length, 1);
    limpio(p);
  });

  for (const entrada of ["ratón", "barra espaciadora"]) prueba("si el pago cambia mientras se pulsa con " + entrada + " hace falta confirmar los datos nuevos", async e => {
    const { d, p, filas, a, registro, estable } = await preparar(e);
    await filas.first().locator(".persona-fila").click();
    const boton = p.locator("#lectorConfirmarBtn");
    assert.equal(await p.textContent("#lectorFichaTitulo"), "Puede entrar");
    if (entrada === "ratón") {
      const r = await boton.boundingBox();
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await p.mouse.down();
    } else {
      await boton.focus();
      await p.keyboard.down("Space");
    }
    const tabla = d.google.filas(d.hoja.id, d.PESTANA);
    tabla[a.sheetRow][tabla[0].indexOf("Pago - estado")] = "Pendiente de pago";
    d.google.tocar(d.hoja.id);
    await p.evaluate(async () => { lector.leido = 0; await refrescarLector(); });
    assert.equal(await p.textContent("#lectorFichaTitulo"), "No ha pagado");
    if (entrada === "ratón") await p.mouse.up();
    else await p.keyboard.up("Space");
    await estable();
    assert.equal(registro().length, 0);
    await boton.click();
    await estable();
    assert.equal(registro().length, 1);
    limpio(p);
  });

  for (const otra of [true, false]) prueba("una entrada ya registrada en otra puerta " + (otra ? "no sustituye la ficha que se está leyendo" : "avisa si no hay otra ficha abierta"), async e => {
    const { d, p, filas, a, b, registro, estable } = await preparar(e);
    await p.evaluate(() => {
      const espera = new Promise(ok => { window.seguirRegistro = ok; });
      enTurnoLector(lector, () => espera);
    });
    await filas.first().locator(".cobro").click();
    if (otra) await filas.nth(1).locator(".persona-fila").click();
    d.google.filas(d.hoja.id, "Registro de entradas").push([a.clave, "10:00", a.name, "Otra puerta", "Entra", "otro-puesto"]);
    d.google.tocar(d.hoja.id);
    await p.evaluate(() => window.seguirRegistro());
    await estable();
    assert.equal(registro().length, 1);
    assert.equal(await p.textContent("#lectorFichaDatos strong"), otra ? b.name : a.name);
    assert.equal(await p.textContent("#lectorFichaTitulo"), otra ? "Puede entrar" : "Ya ha entrado");
    assert.equal(await p.isVisible("#lectorAnularBtn"), !otra);
    if (otra) {
      await p.click("#lectorConfirmarBtn");
      await estable();
      assert.equal(registro().length, 2);
      assert.equal(registro()[1][0], b.clave);
    }
    limpio(p);
  });
};
