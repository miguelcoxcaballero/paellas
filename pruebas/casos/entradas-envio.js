"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, ancho = 390, alto = 844, sinCorreo = 0) {
  const d = crearDelegacion();
  if (sinCorreo) {
    const filas = d.google.filas(d.hoja.id, d.PESTANA);
    for (const numero of ["03", "02"].slice(0, sinCorreo)) filas[1][filas[0].indexOf("Asistente " + numero + " - email UPV")] = "";
  }
  const p = await e.persona(d.google, "ana", { ancho, alto });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  return { p, d };
}

async function abrir(p) {
  await p.click("#entradasEnviarBtn");
  await p.waitForSelector("#envioModal.visible");
  await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
}

async function cabe(p, estado) {
  // La página aplica las medidas del teclado en el siguiente fotograma de visualViewport.
  await p.waitForFunction(() => parseFloat(document.documentElement.style.getPropertyValue("--app-height")) === Math.round(visualViewport.height));
  const problemas = await p.evaluate(() => {
    const fallos = [];
    const panel = document.querySelector("#envioCard"), lista = document.querySelector("#envioLista");
    const l = lista.getBoundingClientRect();
    for (const n of panel.querySelectorAll("h2, textarea, button, #envioLista, #envioEstado:not(:empty)")) {
      const r = n.getBoundingClientRect();
      if (!r.width) continue;
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > visualViewport.height + visualViewport.offsetTop + 1) fallos.push(n.id);
    }
    if (l.height < 56) fallos.push("lista de " + l.height + " px");
    if (panel.scrollWidth > panel.clientWidth + 1 || lista.scrollWidth > lista.clientWidth + 1) fallos.push("desbordamiento horizontal");
    if (panel.scrollHeight > panel.clientHeight + 1) fallos.push("segundo desplazamiento vertical");
    return fallos;
  });
  assert.deepEqual(problemas, [], estado + " a " + JSON.stringify(p.viewportSize()));
}

module.exports = prueba => {

  prueba("el foco de la confirmación no sale a la lista que hay detrás al retroceder", async e => {
    const { p, d } = await preparar(e, 1280, 800);
    await abrir(p);
    for (const destino of ["envioConfirmarBtn", "envioCancelBtn"]) {
      await p.focus("#envioTitulo");
      await p.keyboard.press("Shift+Tab");
      assert.equal(await p.evaluate(() => document.activeElement.id), destino);
      await p.keyboard.press("Tab");
      assert.equal(await p.evaluate(() => document.activeElement.id), "envioTodas");
      await p.keyboard.press("Space");
    }
    await p.keyboard.press("Escape");
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  for (const faltan of [0, 1, 2]) {
    prueba("la confirmación describe la selección y solo avisa de correos que faltan (" + faltan + ")", async e => {
      const { p } = await preparar(e, 568, 320, faltan);
      await abrir(p);
      const aviso = faltan === 0 ? "" : faltan === 1 ?
        "1 persona sin correo válido. Descarga su entrada." : "2 personas sin correo válido. Descarga sus entradas.";
      const descripcion = id => p.locator("#" + id).evaluate(n => {
        const detalle = document.getElementById(n.getAttribute("aria-describedby"));
        return detalle ? (detalle.querySelector(".sr-only") || detalle).textContent.trim() : "";
      });
      assert.equal(await descripcion("envioModal"), aviso);
      assert.equal(await p.isVisible("#envioTexto"), !!faltan);
      const todas = p.getByRole("checkbox", { name: "Seleccionar todas las entradas disponibles", exact: true });
      assert.equal(await todas.count(), 1);
      const total = await p.locator("#envioLista input").count();
      assert.equal(await descripcion("envioTodas"), (total - faltan) + " de " + total + " personas");
      await todas.click();
      assert.equal(await descripcion("envioTodas"), "0 de " + total + " personas");
      await p.locator("#envioLista input:enabled").first().check();
      assert.equal(await descripcion("envioTodas"), "1 de " + total + " personas");
      assert.ok(await todas.evaluate(n => n.indeterminate));
      await cabe(p, "selección parcial");
      limpio(p);
    });
  }

  prueba("con más de mil entradas el total cabe en el botón y la selección se mantiene separada", async e => {
    const d = crearDelegacion({ grupos: 350, latencia: 4 });
    const p = await e.persona(d.google, "ana", { ancho: 510, alto: 280 });
    await abrirGrupos(p, d);
    await irA(p, "entries");
    await p.waitForSelector("#entradasLista .fila-persona");
    await abrir(p);
    await p.evaluate(() => document.fonts.ready);
    assert.ok(await p.locator("#envioLista input:checked").count() > 1000);
    for (const [width, height] of [[510,280], [520,320], [568,320], [640,360]]) {
      await p.setViewportSize({ width, height });
      await cabe(p, "envío numeroso");
      const margenes = await p.evaluate(() => {
        const espacio = id => {
          const btn = document.getElementById(id), caja = btn.getBoundingClientRect();
          const rango = document.createRange();
          rango.selectNodeContents(btn);
          const texto = rango.getBoundingClientRect();
          return Math.min(texto.left - caja.left, caja.right - texto.right);
        };
        return [espacio("envioCancelBtn"), espacio("envioConfirmarBtn"),
          document.getElementById("envioMensaje").getBoundingClientRect().left -
          document.getElementById("envioTodasFila").getBoundingClientRect().right];
      });
      assert.ok(margenes.every(m => m >= 4), "Márgenes a " + width + " px: " + margenes);
    }
    await p.click("#envioCancelBtn");
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  prueba("cambiar la selección respeta los correos no disponibles sin buscar otra vez todas las casillas", async e => {
    const { p } = await preparar(e, 568, 320, 2);
    await abrir(p);
    const resultado = await p.evaluate(() => {
      const lista = document.getElementById("envioLista"), todas = document.getElementById("envioTodas");
      const botones = [...lista.querySelectorAll("input")];
      const marcada = botones.find(c => c.checked);
      const buscar = Element.prototype.querySelector;
      let consultas = 0;
      const posiciones = [];
      try {
        Element.prototype.querySelector = function (selector) {
          if (this.parentElement === lista && selector === "input") consultas++;
          return buscar.call(this, selector);
        };
        for (const casilla of [marcada, todas, todas, marcada]) {
          casilla.click();
          posiciones.push([todas.checked, todas.indeterminate, botones.filter(c => c.checked).length]);
        }
      } finally { Element.prototype.querySelector = buscar; }
      return { consultas, posiciones, total: botones.length, bloqueadas: botones.filter(c => c.disabled && !c.checked).length };
    });
    const habilitadas = resultado.total - 2;
    assert.equal(resultado.bloqueadas, 2);
    assert.deepEqual(resultado.posiciones, [
      [false, true, habilitadas - 1], [true, false, habilitadas], [false, false, 0], [false, true, 1]
    ]);
    assert.ok(resultado.consultas < resultado.total, "Consultas de casillas al cambiar la selección: " + resultado.consultas);
    limpio(p);
  });

  prueba("al elegir destinatarios cambian el contador, su lectura y el botón sin reconstruirlos", async e => {
    const { p, d } = await preparar(e);
    await abrir(p);
    const resultado = await p.evaluate(() => {
      const todas = document.getElementById("envioTodas");
      const primera = document.querySelector("#envioLista input:checked");
      const total = document.getElementById("envioLista").childElementCount;
      const boton = document.getElementById("envioConfirmarBtn");
      const contador = document.getElementById(todas.getAttribute("aria-describedby"));
      const cambios = new MutationObserver(() => {});
      for (const nodo of [contador, boton]) cambios.observe(nodo, { childList: true, subtree: true });
      const estados = [todas, primera, todas].map(casilla => {
        casilla.click();
        return [contador.querySelector("span[aria-hidden=true]").textContent, contador.querySelector(".sr-only").textContent,
          contador.querySelector(".dato").title, boton.textContent, boton.disabled];
      });
      const sustituciones = cambios.takeRecords().length;
      cambios.disconnect();
      return { total, estados, sustituciones };
    });
    const { total, estados, sustituciones } = resultado;
    for (const [i, n] of [0, 1, total].entries()) {
      const lectura = n + " de " + total + " personas";
      assert.deepEqual(estados[i], [n + "/" + total, lectura, lectura,
        !n ? "Enviar" : n === 1 ? "Enviar 1 entrada" : "Enviar " + n + " entradas", !n]);
    }
    assert.equal(sustituciones, 0);
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  for (const modo of ["normal", "reducido"]) {
    prueba("cerrar libera los destinatarios y el mensaje sin tocar otro envío (" + modo + ")", async e => {
      const { p, d } = await preparar(e);
      await p.emulateMedia({ reducedMotion: modo === "normal" ? "no-preference" : "reduce" });
      await abrir(p);
      const total = await p.locator("#envioLista li").count();
      assert.ok(total > 2);
      await p.fill("#envioMensaje", "Primer borrador");
      // Cerrar y volver a abrir incluso antes de que termine el fundido.
      await p.evaluate(() => {
        document.getElementById("envioCancelBtn").click();
        document.getElementById("entradasEnviarBtn").click();
        document.getElementById("envioMensaje").value = "Segundo borrador";
      });
      const estable = () => p.locator("#envioModal").evaluate(async modal => {
        await Promise.allSettled(modal.getAnimations().map(animacion => animacion.finished));
        await new Promise(ok => requestAnimationFrame(ok));
      });
      await estable();
      assert.equal(await p.locator("#envioLista li").count(), total);
      assert.equal(await p.inputValue("#envioMensaje"), "Segundo borrador");
      if (modo === "normal") await p.keyboard.press("Escape");
      else assert.equal(await p.evaluate(() => window.paellasBack()), true);
      await estable();
      assert.equal(await p.isVisible("#envioModal"), false);
      assert.equal(await p.locator("#envioLista li").count(), 0);
      assert.equal(await p.inputValue("#envioMensaje"), "");
      await abrir(p);
      assert.equal(await p.locator("#envioLista li").count(), total);
      assert.ok((await p.textContent("#envioCuantas")).includes(total + "/" + total));
      assert.ok(!(await p.inputValue("#envioMensaje")).includes("borrador"));
      assert.equal(d.google.avisos.length, 0);
      limpio(p);
    });
  }

  for (const faltan of [0, 2]) prueba("al reducir la pantalla tras un envío parcial quedan visibles el resumen y las dos acciones (sin correo: " + faltan + ")", async e => {
    const { p, d } = await preparar(e, 390, 844, faltan);
    await abrir(p);
    await p.evaluate(() => {
      const texto = "1 entrada enviada. 1 ya tenía entrada. 2 no han salido. 1 por revisar. 1 sin intentar. Reabre la lista. Comprueba el estado en la hoja.";
      setStatusOnElement(document.getElementById("envioEstado"), texto, "error");
    });
    const visibles = async () => {
      await p.waitForFunction(() => parseFloat(document.documentElement.style.getPropertyValue("--app-height")) === Math.round(visualViewport.height));
      const fuera = await p.evaluate(() => {
        const panel = document.getElementById("envioCard");
        const fallos = [];
        for (const id of ["envioEstado", "envioCancelBtn", "envioConfirmarBtn"]) {
          const n = document.getElementById(id);
          const r = n.getBoundingClientRect();
          if (r.top < 0 || r.left < 0 || r.bottom > visualViewport.height + 1 || r.right > innerWidth + 1 ||
              !n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) fallos.push(id);
        }
        if (panel.scrollWidth > panel.clientWidth + 1 || panel.scrollHeight > panel.clientHeight + 1) fallos.push(panel.id);
        return fallos;
      });
      assert.deepEqual(fuera, [], JSON.stringify(p.viewportSize()));
    };
    for (const [width, height] of [[320,288], [360,280], [390,344], [460,290], [480,272], [520,280], [568,320], [844,390]]) {
      await p.setViewportSize({ width, height });
      await visibles();
    }
    await p.setViewportSize({ width: 360, height: 640 });
    await p.tap("#envioMensaje");
    await p.evaluate(() => {
      Object.defineProperty(visualViewport, "height", { get: () => 280, configurable: true });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await visibles();
    await p.waitForFunction(() => {
      const campo = document.getElementById("envioMensaje"), r = campo.getBoundingClientRect();
      return campo === document.activeElement && [r.top + 6, r.bottom - 6].every(y => document.elementFromPoint(r.x + 16, y) === campo);
    }, null, { timeout: 2000 });
    const lineas = await p.locator("#envioMensaje").evaluate(campo => {
      const css = getComputedStyle(campo);
      return (campo.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)) / parseFloat(css.lineHeight);
    });
    assert.ok(Math.abs(lineas - 2) < .1, "Líneas visibles al editar: " + lineas);
    await p.locator("#envioLista label").last().tap();
    await visibles();
    await p.tap("#envioCancelBtn");
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });
  prueba("el envío permite revisar la selección, el mensaje y las acciones en horizontal", async e => {
    const { p, d } = await preparar(e, 568, 320);
    await abrir(p);
    for (const [width, height] of [[568,320], [640,360], [844,390], [820,960], [1280,720]]) {
      await p.setViewportSize({ width, height });
      await cabe(p, "selección");
    }
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  prueba("el teclado no oculta la lista ni impide elegir una sola persona", async e => {
    const { p, d } = await preparar(e);
    await abrir(p);
    await p.tap("#envioTodas");
    await p.tap("#envioMensaje");
    for (const [width, height] of [[390,396], [360,342], [320,320], [320,568]]) {
      await p.setViewportSize({ width, height });
      await cabe(p, "edición");
    }
    await p.locator("#envioLista label").last().tap();
    assert.equal(await p.locator("#envioLista input:checked").count(), 1);
    await p.tap("#envioCancelBtn");
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  prueba("el envío aprovecha el espacio visible cuando solo cambia el teclado del navegador", async e => {
    const { p, d } = await preparar(e);
    await abrir(p);
    await p.tap("#envioMensaje");
    await p.evaluate(() => {
      Object.defineProperty(visualViewport, "height", { get: () => 344, configurable: true });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await cabe(p, "teclado sobre la página");
    assert.equal(await p.evaluate(() => document.activeElement.id), "envioMensaje");
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  prueba("pulsar Intro dos veces al abrir no envía todos los correos y Escape devuelve el foco", async e => {
    const { p, d } = await preparar(e, 1280, 800);
    await p.focus("#entradasEnviarBtn");
    await p.keyboard.press("Enter");
    await p.waitForSelector("#envioModal.visible");
    await p.waitForFunction(() => document.querySelector("#envioModal").contains(document.activeElement));
    await p.keyboard.press("Enter");
    assert.equal(await p.evaluate(() => !!envio?.enviando), false);
    await p.keyboard.press("Escape");
    assert.equal(await p.isVisible("#envioModal"), false);
    assert.equal(await p.evaluate(() => document.activeElement.id), "entradasEnviarBtn");
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  prueba("reabrir la confirmación empieza por la primera persona y muestra también el resultado", async e => {
    const { p, d } = await preparar(e, 568, 320);
    await abrir(p);
    await p.locator("#envioLista label").last().scrollIntoViewIfNeeded();
    await p.click("#envioCancelBtn");
    await abrir(p);
    assert.equal(await p.locator("#envioLista").evaluate(l => l.scrollTop), 0);
    await p.click("#envioTodas");
    await p.locator("#envioLista input").first().check();
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => /1 entrada enviada/.test(document.querySelector("#envioEstado").textContent));
    for (const [width, height] of [[568,320], [320,320], [360,342], [390,396]]) {
      await p.setViewportSize({ width, height });
      await cabe(p, "resultado");
    }
    assert.equal(d.google.avisos.length, 1);
    limpio(p);
  });
};
