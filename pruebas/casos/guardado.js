"use strict";
const assert = require("assert");
const { crearDelegacion } = require("../apoyo/datos");
const { pausa, hasta } = require("../apoyo/navegador");
const { abrirGrupos, editar, abrirFicha, campo, poner, abrirPersona, grupo, guardado, limpio } = require("../apoyo/pasos");
const LUCIA = "Lucía Ferrer Mas", MARCOS = "Marcos Ibáñez Sala", PAULA = "Paula Navarro Gisbert", ALEX = "Álex Romero Díaz";

async function dos(e, opciones) {
  const d = crearDelegacion(opciones);
  const [ana, bea] = await Promise.all([e.persona(d.google, "ana"), e.persona(d.google, "bea")]);
  await Promise.all([abrirGrupos(ana, d), abrirGrupos(bea, d)]);
  await editar(ana);
  await editar(bea);
  return { d, ana, bea };
}

module.exports = (prueba) => {
  prueba("un cambio se ve al momento, llega a la hoja y a la otra persona en menos de 6 s", async (e) => {
    const { d, ana, bea } = await dos(e);
    await abrirFicha(ana, PAULA);
    await poner(ana, "pago.amount", "50");
    await ana.waitForSelector(".grupo-fila:has-text('" + PAULA + "'):has-text('50 €')", { timeout: 400 });
    await guardado(ana);
    assert.strictEqual(grupo(d, PAULA)["Pago - importe"], "50");
    await bea.waitForSelector(".grupo-fila:has-text('" + PAULA + "'):has-text('50 €')", { timeout: 6000 });
    limpio(ana, bea);
  });

  prueba("dos personas cambian datos distintos del mismo grupo y se conservan los dos", async (e) => {
    const { d, ana, bea } = await dos(e);
    await Promise.all([abrirFicha(ana, PAULA), abrirFicha(bea, PAULA)]);
    await Promise.all([poner(ana, "pago.amount", "44"), poner(bea, "pago.payer", "Dario Llopis")]);
    await Promise.all([guardado(ana), guardado(bea)]);
    const g = grupo(d, PAULA);
    assert.strictEqual(g["Pago - importe"], "44");
    assert.strictEqual(g["Pago - quien paga"], "Dario Llopis");
    limpio(ana, bea);
  });

  prueba("lo que llega de fuera no pisa lo que se está escribiendo", async (e) => {
    const { d, ana, bea } = await dos(e);
    await abrirFicha(ana, PAULA);
    await ana.click(campo("pago.payer"));
    await ana.keyboard.type("Noa Cas");
    await abrirFicha(bea, PAULA);
    await poner(bea, "pago.amount", "39");
    await guardado(bea);
    await ana.waitForSelector(".grupo-fila:has-text('" + PAULA + "'):has-text('39 €')", { timeout: 7000 });
    assert.strictEqual(await ana.inputValue(campo("pago.payer")), "Noa Cas");
    assert.strictEqual(await ana.evaluate(() => document.activeElement.closest("[data-campo]") === document.activeElement || !!document.activeElement.dataset.campo), true);
    await ana.keyboard.type("tells");
    await ana.keyboard.press("Tab");
    await guardado(ana);
    assert.strictEqual(grupo(d, PAULA)["Pago - quien paga"], "Noa Castells");
    assert.strictEqual(grupo(d, PAULA)["Pago - importe"], "39");
    limpio(ana, bea);
  });

  prueba("si alguien borra o inserta filas a la vez, el cambio cae en su grupo", async (e) => {
    const d = crearDelegacion();
    const ana = await e.persona(d.google, "ana");
    await abrirGrupos(ana, d);
    await editar(ana);
    await abrirFicha(ana, ALEX);
    // Entre la última lectura y el guardado la hoja se mueve una fila hacia arriba y dos hacia abajo.
    const filas = d.google.filas(d.hoja.id, d.PESTANA);
    filas.splice(1, 1);
    d.google.tocar(d.hoja.id);
    await poner(ana, "pago.amount", "70");
    await guardado(ana);
    assert.strictEqual(grupo(d, ALEX)["Pago - importe"], "70");
    assert.strictEqual(grupo(d, PAULA)["Pago - importe"], "48");
    filas.splice(1, 0, [], []);
    d.google.tocar(d.hoja.id);
    await poner(ana, "pago.payer", "Mario Ortiz");
    await guardado(ana);
    assert.strictEqual(grupo(d, ALEX)["Pago - quien paga"], "Mario Ortiz");
    assert.strictEqual(filas.filter((f) => f.includes("Mario Ortiz")).length, 1);
    limpio(ana);
  });

  prueba("un corte de red no pierde el cambio y se guarda solo al volver", async (e) => {
    const d = crearDelegacion();
    const ana = await e.persona(d.google, "ana");
    await abrirGrupos(ana, d);
    await editar(ana);
    await abrirFicha(ana, PAULA);
    d.google.fallar({ si: /v4\/spreadsheets/, cortar: true });
    await poner(ana, "pago.amount", "41");
    await ana.waitForSelector("text=/se guardarán solos/", { timeout: 15000 });
    assert.strictEqual(await ana.inputValue(campo("pago.amount")), "41");
    d.google.sinFallos();
    await ana.evaluate(() => window.dispatchEvent(new Event("online")));
    await hasta(() => grupo(d, PAULA)["Pago - importe"] === "41", "el importe se guarda al volver la red", 9000);
    await guardado(ana);
    await ana.waitForFunction(() => !/se guardarán solos/.test(document.body.innerText));
  });

  prueba("si Google rechaza el cambio, se deshace y se dice", async (e) => {
    const d = crearDelegacion();
    const ana = await e.persona(d.google, "ana");
    await abrirGrupos(ana, d);
    await editar(ana);
    await abrirFicha(ana, PAULA);
    d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", estado: 403, veces: 1, mensaje: "The caller does not have permission" });
    await poner(ana, "pago.amount", "41");
    await ana.waitForSelector("text=/No se ha podido guardar/");
    await ana.waitForFunction((s) => document.querySelector(s).value === "48", campo("pago.amount"));
    assert.strictEqual(grupo(d, PAULA)["Pago - importe"], "48");
  });

  prueba("escribir sin parar no pierde letras ni repite guardados a medias", async (e) => {
    const d = crearDelegacion({ latencia: 120 });
    const ana = await e.persona(d.google, "ana");
    await abrirGrupos(ana, d);
    await editar(ana);
    await abrirFicha(ana, LUCIA);
    await abrirPersona(ana, "Hugo Soler Pina");
    const n = campo("persona.02.name");
    const destino = (await ana.$(n)) ? n : "#grupoPanel [data-persona] input >> nth=0";
    await ana.click(destino);
    await ana.keyboard.press("Control+A");
    await ana.keyboard.type("Hugo Soler de la Fuente Peris", { delay: 45 });
    await ana.keyboard.press("Tab");
    await guardado(ana);
    assert.strictEqual(grupo(d, LUCIA)["Asistente 02 - nombre completo"], "Hugo Soler de la Fuente Peris");
    limpio(ana);
  });

  prueba("no pasa de 60 lecturas por minuto ni lee con la pestaña oculta", async (e) => {
    const d = crearDelegacion();
    const ana = await e.persona(d.google, "ana");
    await abrirGrupos(ana, d);
    await pausa(10000);
    const leidas = () => d.google.peticiones(/v4\/spreadsheets/, "GET").length;
    const lecturas = leidas();
    assert.ok(lecturas > 2 && lecturas <= 8, lecturas + " lecturas al abrir y en 10 s");
    await ana.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await pausa(600);
    const antes = leidas();
    await pausa(6000);
    assert.strictEqual(leidas(), antes, "ha leído estando oculta");
    d.google.filas(d.hoja.id, d.PESTANA)[3][1] = "Paula Navarro Cambiada";
    d.google.tocar(d.hoja.id);
    await ana.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
    await ana.waitForSelector(".grupo-fila:has-text('Paula Navarro Cambiada')", { timeout: 2500 });
    limpio(ana);
  });

  prueba("con 429, 500, respuestas rotas y lentas sigue y se recupera sin errores", async (e) => {
    const d = crearDelegacion();
    const ana = await e.persona(d.google, "ana");
    await abrirGrupos(ana, d);
    await editar(ana);
    for (const fallo of [{ estado: 429 }, { estado: 500 }, { estado: 503 }, { cuerpo: "<html>nada" }, { espera: 1500 }]) {
      d.google.fallar(Object.assign({ si: /v4\/spreadsheets|drive\/v3\/files\//, veces: 2 }, fallo));
      const importe = String(30 + Math.floor(Math.random() * 60));
      if (!(await ana.evaluate(() => document.body.classList.contains("group-panel-open")))) await abrirFicha(ana, PAULA);
      await poner(ana, "pago.amount", importe);
      await hasta(() => grupo(d, PAULA)["Pago - importe"] === importe, "se guarda tras " + JSON.stringify(fallo), 14000);
      d.google.sinFallos();
      await guardado(ana);
    }
    limpio(ana);
  });

  prueba("una respuesta nueva del formulario aparece sola", async (e) => {
    const d = crearDelegacion();
    const ana = await e.persona(d.google, "ana");
    await abrirGrupos(ana, d);
    d.google.responderFormulario(d.form.id, { "Responsable - nombre completo": "Vega Ripoll Sanz", "Responsable - email UPV": "vega.ripoll@example.com", "Responsable - DNI": "10009999X", "Asistente 02 - nombre completo": "Tomás Haro Vila" });
    await ana.waitForSelector(".grupo-fila:has-text('Vega Ripoll Sanz')", { timeout: 6000 });
    limpio(ana);
  });

  prueba("quien solo puede mirar no ve controles para editar ni escribe nada", async (e) => {
    const d = crearDelegacion();
    const carles = await e.persona(d.google, "carles");
    await abrirGrupos(carles, d);
    assert.strictEqual(await carles.isVisible("#modeToggleBtn"), false);
    assert.strictEqual(await carles.isVisible("#gruposNuevoBtn"), false);
    await abrirFicha(carles, PAULA);
    assert.strictEqual(await carles.locator("#grupoPanel input:visible, #grupoPanel select:visible").count(), 0);
    await pausa(1500);
    assert.deepStrictEqual(d.google.peticiones(/v4\/spreadsheets/, "POST").filter((x) => x.usuario === "carles"), []);
    limpio(carles);
  });
};
