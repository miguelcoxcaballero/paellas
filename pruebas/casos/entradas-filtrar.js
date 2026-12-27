"use strict";
// Borrar una búsqueda vuelve a mostrar cientos de filas. La estructura es común,
// los datos y las acciones tienen que pertenecer a la persona de cada fila.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

module.exports = prueba => {
  for (const puerta of [false, true]) prueba((puerta ? "Puerta" : "Entradas") +
    " recupera la lista y sus acciones sin interpretar HTML por cada fila", async e => {
    const d = crearDelegacion({ grupos: 18, latencia: 4 });
    const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
    await abrirGrupos(p, d);
    await irA(p, puerta ? "door" : "entries");
    const id = puerta ? "lector" : "entradas";
    const lista = p.locator("#" + id + "Lista"), filas = lista.locator(".fila-persona");
    await filas.first().waitFor();
    if (puerta) await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
    await p.evaluate(() => { stopCollabPolling(); clearTimeout(relojLector); return document.fonts.ready; });
    const buscador = p.locator("#" + id + "Buscar");
    const datos = () => filas.evaluateAll(items => items.map(li => [
      li.persona.name, li.persona.dni, li.textContent, li.lastElementChild.getAttribute("aria-label"),
      li.lastElementChild.disabled, li.getBoundingClientRect().height
    ]));
    const antes = await datos();
    assert.ok(antes.length > 30);
    await buscador.fill("nadie coincide en esta búsqueda");
    assert.equal(await filas.count(), 0);
    const lecturas = await buscador.evaluate(campo => {
      const proto = Element.prototype, html = Object.getOwnPropertyDescriptor(proto, "innerHTML");
      let veces = 0, eventos = 0;
      const agregar = EventTarget.prototype.addEventListener;
      try {
        Object.defineProperty(proto, "innerHTML", { ...html, set(valor) {
          if (this.matches("li.fila-persona,section.es-grupo")) veces++;
          html.set.call(this, valor);
        } });
        EventTarget.prototype.addEventListener = function (...args) {
          if (args[0] === "click" && this instanceof HTMLButtonElement) eventos++;
          return agregar.apply(this, args);
        };
        campo.value = "";
        campo.dispatchEvent(new Event("input", { bubbles: true }));
      } finally {
        EventTarget.prototype.addEventListener = agregar;
        Object.defineProperty(proto, "innerHTML", html);
      }
      return { veces, eventos };
    });
    assert.deepEqual(lecturas, { veces: 0, eventos: 0 });
    assert.deepEqual(await datos(), antes);
    assert.ok(await buscador.evaluate(el => document.activeElement === el));
    const segunda = filas.nth(1);
    if (puerta) {
      await segunda.locator(".persona-fila").click();
      await p.waitForSelector("#lectorFichaDatos strong");
      assert.equal(await p.textContent("#lectorFichaDatos strong"), antes[1][0]);
    } else {
      await segunda.locator(".fila-mas").click();
      const menu = p.locator('[role="menu"]:visible');
      assert.equal(await menu.getAttribute("aria-label"), "Entrada de " + antes[1][0]);
      assert.equal(await menu.getByText("Descargar en PDF").count(), 1);
      await p.keyboard.press("Escape");
      const enviar = lista.locator("header button:enabled").first();
      const personas = await enviar.evaluate(el => el.closest("section").querySelectorAll(".fila-persona").length);
      await enviar.click();
      await p.waitForSelector("#envioModal.visible");
      assert.equal(await p.locator("#envioLista li").count(), personas);
      await p.keyboard.press("Escape");
    }
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  for (const puerta of [false, true]) prueba((puerta ? "Puerta" : "Entradas") +
    " reconoce DNI y NIE con separadores, sin elegir entre documentos repetidos", async e => {
    const d = crearDelegacion({ latencia: 4 });
    const filas = d.google.filas(d.hoja.id, d.PESTANA), fila = filas[1];
    const personas = ["02", "03", "04", "05"].map((n, i) => {
      const col = campo => filas[0].indexOf("Asistente " + n + " - " + campo);
      assert.ok(col("DNI") > 0 && col("nombre completo") > 0);
      fila[col("DNI")] = ["12345678Z", "X-1234567-L", "00123456S", "00.123.456-S"][i];
      return { nombre: fila[col("nombre completo")], dni: fila[col("DNI")] };
    });
    const p = await e.persona(d.google, "ana", { ancho: puerta ? 390 : 1280, alto: 820 });
    await abrirGrupos(p, d);
    await irA(p, puerta ? "door" : "entries");
    const id = puerta ? "lector" : "entradas";
    const lista = p.locator("#" + id + "Lista .fila-persona");
    await lista.first().waitFor();
    const buscar = p.locator("#" + id + "Buscar"), ficha = p.locator("#lectorFicha");
    const resultados = async (texto, esperados) => {
      await buscar.fill(texto);
      assert.deepEqual(await lista.evaluateAll(rr => rr.map(r => ({ nombre: r.persona.name, dni: r.persona.dni }))), esperados);
    };
    await resultados("12.345.678-z", [personas[0]]);
    await resultados("12 345 678 Z", [personas[0]]);
    await resultados("x1234567l", [personas[1]]);
    if (puerta) {
      await buscar.press("Enter");
      assert.equal(await ficha.locator("strong").textContent(), personas[1].nombre);
      await p.keyboard.press("Escape");
    }
    await resultados("00.123.456-S", personas.slice(2));
    if (puerta) {
      await buscar.press("Enter");
      assert.ok(await ficha.isHidden());
    }
    await resultados("12.345.678-A", []);
    await resultados(personas[0].nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), [personas[0]]);
    assert.equal(d.google.avisos.length, 0);
    assert.ok(!d.google.pestana(d.hoja.id, "Registro de entradas")?.filas.slice(1).length);
    limpio(p);
  });
};
