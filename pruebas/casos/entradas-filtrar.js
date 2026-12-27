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
};
