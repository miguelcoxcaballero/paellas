"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const { desbordes } = require("../apoyo/navegador");

async function preparar(e, correo = true, usuario = "ana") {
  const d = crearDelegacion({ latencia: 4 });
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  if (!correo) filas[1][filas[0].indexOf("Asistente 03 - email UPV")] = "";
  const p = await e.persona(d.google, usuario, { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.waitForSelector("#entradasLista .fila-persona");
  return p;
}

async function cambiar(p, width, height) {
  await p.setViewportSize({ width, height });
  await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
}

module.exports = prueba => {
  for (const correo of [true, false]) prueba("los controles de Entradas comparten una fila " +
      (correo ? "con todos los correos" : "también si faltan correos"), async e => {
    const p = await preparar(e, correo);
    for (const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 844], [568, 320], [760, 960], [761, 960], [1920, 1080], [2560, 1440], [3840, 2160]]) {
      await cambiar(p, w, h);
      const controles = await p.evaluate(() => {
        const barra = document.getElementById("entradasBarra");
        const cajas = Array.from(barra.children, n => n.getBoundingClientRect()).filter(r => r.width);
        return cajas.map(r => [Math.round(r.top + r.height / 2), r.width, r.height]);
      });
      assert.equal(controles.length, correo ? 4 : 5);
      assert.ok(controles[0][1] >= 100, "ancho de búsqueda a " + w);
      for (const [centro, ancho, alto] of controles) {
        assert.ok(Math.abs(centro - controles[0][0]) <= 1, "otra fila a " + w);
        assert.ok(ancho >= 44 && alto >= 44, "área táctil a " + w);
      }
      assert.deepEqual(await desbordes(p), [], String(w));
    }
    limpio(p);
  });

  prueba("Enviar todas no oculta ninguna opción de persona ni de grupo", async e => {
    const p = await preparar(e);
    for (const [w, h] of [[320, 568], [375, 667], [390, 844], [568, 320]]) {
      await cambiar(p, w, h);
      const problemas = await p.evaluate(() => {
        const boton = document.getElementById("entradasEnviarBtn"), r = boton.getBoundingClientRect();
        const lista = document.getElementById("entradasLista");
        const centro = nodo => {
          const b = nodo.getBoundingClientRect();
          return nodo.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
        };
        const visibles = [...lista.querySelectorAll("header button, .fila-mas")].filter(n => n.getBoundingClientRect().bottom <= document.querySelector(".barra-abajo").getBoundingClientRect().top);
        return { separado: r.bottom <= lista.getBoundingClientRect().top, enviar: centro(boton), tapados: visibles.filter(n => !centro(n)).length };
      });
      assert.deepEqual(problemas, { separado: true, enviar: true, tapados: 0 }, String(w));
    }
    limpio(p);
  });

  prueba("al escribir se ve la primera coincidencia completa con el teclado encima", async e => {
    const p = await preparar(e, false);
    const nombre = await p.locator("#entradasLista .persona-nombre").nth(1).textContent();
    await p.fill("#entradasBuscar", nombre);
    for (const [w, alto] of [[320, 268], [390, 350], [568, 260], [680, 240], [844, 328]]) {
      await cambiar(p, w, alto + 300);
      await p.evaluate(h => {
        Object.defineProperty(visualViewport, "height", { get: () => h, configurable: true });
        visualViewport.dispatchEvent(new Event("resize"));
      }, alto);
      await p.waitForFunction(h => parseFloat(document.documentElement.style.getPropertyValue("--app-height")) === h, alto);
      const vista = await p.evaluate(() => {
        const buscar = document.getElementById("entradasBuscar"), primera = document.querySelector("#entradasLista .fila-persona");
        const r = primera.getBoundingClientRect(), campo = buscar.getBoundingClientRect();
        return { foco: document.activeElement === buscar, arriba: campo.top >= 0 && campo.bottom <= r.top, visible: r.bottom <= visualViewport.height + 1 };
      });
      assert.deepEqual(vista, { foco: true, arriba: true, visible: true }, String(w));
    }
    limpio(p);
  });

  prueba("en horizontal la búsqueda deja a la vista tanto el resultado como el envío de todas", async e => {
    const p = await preparar(e, false);
    await cambiar(p, 568, 320);
    const nombre = await p.locator("#entradasLista .persona-nombre").nth(1).textContent();
    await p.fill("#entradasBuscar", nombre);
    await p.press("#entradasBuscar", "Tab");
    const posiciones = await p.evaluate(() => {
      const caja = s => document.querySelector(s).getBoundingClientRect();
      const fila = caja("#entradasLista .fila-persona"), enviar = caja("#entradasEnviarBtn");
      const diseno = caja("#entradasDisenoBtn");
      return { resultado: fila.bottom <= caja(".barra-abajo").top + 1,
        acciones: diseno.right <= enviar.left && enviar.bottom <= fila.top };
    });
    assert.deepEqual(posiciones, { resultado: true, acciones: true });
    await p.fill("#entradasBuscar", "");
    assert.ok(await p.isVisible("#entradasResumen .cobro-barra"));
    limpio(p);
  });

  prueba("quien solo lee puede buscar y descargar sin que aparezca Enviar todas", async e => {
    const p = await preparar(e, false, "carles");
    for (const [w, h] of [[320, 568], [568, 320], [1280, 800]]) {
      await cambiar(p, w, h);
      assert.ok(await p.isHidden("#entradasEnviarBtn"));
      assert.ok(await p.isVisible("#entradasBuscar"));
      assert.ok(await p.isVisible("#entradasPdfBtn"));
      assert.deepEqual(await desbordes(p), []);
    }
    limpio(p);
  });

  for (const usuario of ["ana", "carles"]) prueba("al girar el móvil se ve la primera persona sin perder los totales " +
    (usuario === "ana" ? "en edición" : "en lectura"), async e => {
    const p = await preparar(e, false, usuario);
    await p.evaluate(() => document.fonts.ready);
    for (const [w, h] of [[568, 320], [640, 360], [667, 375], [740, 412], [760, 360]]) {
      await cambiar(p, w, h);
      const estado = await p.evaluate(() => {
        const caja = s => document.querySelector(s).getBoundingClientRect();
        const fila = caja("#entradasLista .fila-persona"), nota = caja("#entradasNota"), barra = caja("#entradasResumen .cobro-barra");
        const opciones = [".fila-persona .persona-fila", "#entradasEnviarBtn", "#entradasDisenoBtn", "#entradasPdfBtn"];
        const activas = opciones.filter(s => caja(s).width > 0).every(s => {
          const r = caja(s);
          return document.querySelector(s).contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
        return { visible: fila.bottom <= caja(".barra-abajo").top + 1, activas,
          totales: nota.height > 0 && barra.width > 0 && barra.bottom <= caja("#entradasBuscar").top };
      });
      assert.deepEqual(estado, { visible: true, activas: true, totales: true }, String(w));
      assert.deepEqual(await desbordes(p), [], String(w));
    }
    await cambiar(p, 568, 320);
    await p.focus("#entradasBuscar");
    await p.evaluate(() => {
      Object.defineProperty(visualViewport, "height", { get: () => 230, configurable: true });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await p.waitForFunction(() => document.documentElement.classList.contains("keyboard-open"));
    assert.ok(await p.isHidden("#entradasResumen .cobro-barra"));
    assert.ok(await p.isHidden("#entradasEnviarBtn"));
    assert.ok(await p.isVisible("#entradasBuscar"));
    limpio(p);
  });
};
