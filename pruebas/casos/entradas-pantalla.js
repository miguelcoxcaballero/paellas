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

  const mirar = p => p.evaluate(() => {
    const boton = document.getElementById("entradasEnviarBtn"), r = boton.getBoundingClientRect();
    const lista = document.getElementById("entradasLista"), barra = document.querySelector(".barra-abajo").getBoundingClientRect();
    const centro = nodo => {
      const b = nodo.getBoundingClientRect();
      return nodo.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    };
    const visibles = [...lista.querySelectorAll("header button, .fila-mas")].filter(n => n.getBoundingClientRect().bottom <= barra.top && n.getBoundingClientRect().top >= 60);
    return { enviar: centro(boton), alcance: barra.top - r.bottom, encima: r.bottom <= lista.getBoundingClientRect().top, tapados: visibles.filter(n => !centro(n)).length };
  });

  prueba("Enviar todas queda junto al pulgar, se aparta al bajar y no tapa el final de la lista", async e => {
    const p = await preparar(e);
    const lista = p.locator("#sheetEntriesView");
    for (const [w, h] of [[320, 568], [375, 667], [390, 844]]) {
      await cambiar(p, w, h);
      await lista.evaluate(zona => { zona.scrollTop = 0; });
      await p.waitForFunction(() => getComputedStyle(document.getElementById("entradasEnviarBtn")).opacity === "1");
      const inicio = await mirar(p);
      assert.ok(inicio.enviar && inicio.alcance >= 0 && inicio.alcance < 40, w + " " + JSON.stringify(inicio));
      await p.mouse.move(w / 2, h / 2);
      // Playwright no ofrece rueda de ratón en WebKit móvil.
      if (p.context().browser().browserType().name() === "webkit") await lista.evaluate(zona => zona.scrollBy(0, 300));
      else await p.mouse.wheel(0, 300);
      await p.waitForFunction(() => getComputedStyle(document.getElementById("entradasEnviarBtn")).opacity === "0");
      // Una rueda grande se limita a una pantalla en algunos navegadores.
      await lista.evaluate(zona => { zona.scrollTop = zona.scrollHeight; });
      await p.waitForFunction(() => getComputedStyle(document.getElementById("entradasEnviarBtn")).opacity === "1");
      const final = await mirar(p);
      assert.ok(final.enviar, String(w));
      assert.equal(final.tapados, 0, String(w));
      const [ultima, boton] = await p.evaluate(() => [[...document.querySelectorAll("#entradasLista .fila-persona")].pop(), document.getElementById("entradasEnviarBtn")].map(n => { const r = n.getBoundingClientRect(); return [r.top, r.bottom]; }));
      assert.ok(ultima[0] >= 0 && ultima[1] <= boton[0] + 1, w + ": " + ultima + " / " + boton);
    }
    limpio(p);
  });

  prueba("con el móvil girado Enviar todas no oculta ninguna opción", async e => {
    const p = await preparar(e);
    await cambiar(p, 568, 320);
    const { enviar, encima, tapados } = await mirar(p);
    assert.deepEqual({ enviar, encima, tapados }, { enviar: true, encima: true, tapados: 0 });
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

  prueba("las flechas señalan Enviar o Descargar en PDF incluso en alto contraste", async e => {
    const p = await preparar(e);
    const boton = p.locator("#entradasLista .fila-mas").first();
    const menu = p.locator(".item-action-menu");
    const contorno = elemento => elemento.evaluate(b => {
      const css = getComputedStyle(b);
      return css.outlineStyle !== "none" && parseFloat(css.outlineWidth) >= 1;
    });
    for (const forcedColors of ["none", "active"]) {
      await p.emulateMedia({ forcedColors, colorScheme: "dark" });
      await boton.focus();
      await p.keyboard.press("Enter");
      await menu.waitFor();
      const altoContraste = await p.evaluate(() => matchMedia("(forced-colors: active)").matches);
      if (altoContraste) {
        assert.ok(await contorno(menu));
        assert.ok(await contorno(p.locator("#entradasEnviarBtn")));
      }
      for (const texto of ["Enviar", "Descargar en PDF"]) {
        const opcion = menu.locator("button:focus-visible");
        assert.equal(await opcion.textContent(), texto);
        assert.ok(await contorno(opcion), texto);
        await p.keyboard.press("ArrowDown");
      }
      await p.keyboard.press("Escape");
      assert.ok(await boton.evaluate(b => b === document.activeElement));
    }
    limpio(p);
  });
  prueba("al tabular se ven Enviar todas y las opciones de cada fila", async e => {
    const p = await preparar(e);
    const enviar = p.locator("#entradasEnviarBtn");
    await enviar.focus();
    await p.keyboard.press("Shift+Tab");
    await p.locator("#sheetEntriesView").evaluate(zona => { zona.scrollTop = 220; });
    await p.waitForFunction(() => getComputedStyle(document.getElementById("entradasEnviarBtn")).opacity === "0");
    await p.keyboard.press("Tab");
    assert.ok(await enviar.evaluate(b => b === document.activeElement && b.matches(":focus-visible")));
    assert.ok((await mirar(p)).enviar, "el foco quedó en el botón de envío oculto");
    await p.locator("#sheetEntriesView").evaluate(zona => { zona.scrollTop = 0; });
    await p.locator("#entradasBuscar").focus();
    await p.waitForFunction(() => getComputedStyle(document.getElementById("entradasEnviarBtn")).opacity === "1");
    let opciones = 0;
    for (let paso = 0; paso < 22; paso++) {
      await p.keyboard.press("Tab");
      const fila = await p.evaluate(() => {
        const b = document.activeElement;
        if (!b.matches("#entradasLista .fila-mas")) return null;
        const r = b.getBoundingClientRect();
        const e = document.getElementById("entradasEnviarBtn"), c = e.getBoundingClientRect();
        const seTocan = c.left < r.right && r.left < c.right && c.top < r.bottom && r.top < c.bottom;
        return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) &&
          (!seTocan || getComputedStyle(e).opacity === "0");
      });
      if (fila === null) continue;
      assert.ok(fila, "opciones ocultas en el paso " + paso);
      opciones++;
    }
    assert.ok(opciones >= 5);
    limpio(p);
  });

  // Cada lista guarda su sitio: el botón de la que se abre no puede heredar la lectura de la anterior.
  prueba("el botón principal se ve al cambiar de pestaña, al volver atrás y al salir a Inicio", async e => {
    const p = await preparar(e);
    await cambiar(p, 375, 667);
    const bajar = async () => {
      const zona = p.locator("#sheetEntriesView");
      // Dos movimientos en el mismo fotograma cuentan como uno.
      await zona.evaluate(n => { n.scrollTop = 0; return new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))); });
      await zona.evaluate(n => { n.scrollTop = 220; });
      await p.waitForFunction(() => getComputedStyle(document.getElementById("entradasEnviarBtn")).opacity === "0");
    };
    const seVe = async id => {
      // El tiempo de sobra deja llegar el último evento de desplazamiento de la lista que se oculta.
      await p.waitForTimeout(400);
      assert.ok(await p.evaluate(i => {
        const b = document.getElementById(i), r = b.getBoundingClientRect();
        return getComputedStyle(b).opacity === "1" && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }, id), id);
    };
    await bajar();
    await irA(p, "groups");
    await seVe("gruposNuevoBtn");
    await irA(p, "entries");
    await seVe("entradasEnviarBtn");
    await bajar();
    await p.goBack();
    await p.waitForFunction(() => state.spreadsheetViewMode === "groups");
    await seVe("gruposNuevoBtn");
    await irA(p, "entries");
    await bajar();
    await p.evaluate(() => returnToDrive("paellas"));
    await p.waitForSelector("#createPaellaBtn");
    await seVe("createPaellaBtn");
    limpio(p);
  });

  prueba("en lectura se puede probar la entrada sin buscar el botón tras girar el móvil", async e => {
    const d = crearDelegacion({ latencia: 4 });
    const carpeta = d.google.crearArchivo("ana", { name: "Archivos Entradas", parents: [d.primavera.id], mimeType: "application/vnd.google-apps.folder" });
    d.google.crearArchivo("ana", { name: "ticket-design.json", parents: [carpeta.id], mimeType: "application/json",
      contenido: JSON.stringify({ eventName: "Tarde" }) });
    const p = await e.persona(d.google, "carles", { ancho: 375, alto: 667 });
    await abrirGrupos(p, d);
    await irA(p, "entries");
    d.google.fallar({ si: /alt=media/, estado: 403, veces: 1 });
    await p.click("#entradasDisenoBtn");
    await p.waitForSelector("#disenoView.solo-lectura #entriesDesignRetryBtn:visible");
    await p.evaluate(() => document.fonts.ready);
    for (const [w, h] of [[375, 667], [568, 320]]) {
      await cambiar(p, w, h);
      assert.ok(await p.locator("#entriesDesignRetryBtn").evaluate(b => {
        const r = b.getBoundingClientRect();
        return [r.top + 2, r.bottom - 2].every(y => b.contains(document.elementFromPoint(r.x + r.width / 2, y)));
      }), "Reintentar a " + w);
    }
    await p.click("#entriesDesignRetryBtn");
    await p.waitForFunction(() => !document.getElementById("entriesDesignSaveStatus").textContent);
    assert.ok(await p.isHidden("#entriesDesignRetryBtn"));
    for (const [w, h] of [[320, 568], [568, 320], [375, 667], [844, 390], [390, 844], [1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]]) {
      await cambiar(p, w, h);
      const vista = await p.evaluate(() => {
        const panel = document.getElementById("disenoView");
        const boton = document.getElementById("entriesDesignTestBtn"), r = boton.getBoundingClientRect();
        const centro = r.x + r.width / 2;
        return { visible: [r.top + 2, r.bottom - 2].every(y => boton.contains(document.elementFromPoint(centro, y))),
          tactil: r.height >= 43.99 && r.width >= 43.99, cabe: panel.scrollWidth <= panel.clientWidth + 1,
          entera: panel.scrollHeight <= panel.clientHeight + 1 };
      });
      assert.ok(vista.visible && vista.tactil && vista.cabe, [w, h, JSON.stringify(vista)].join(" "));
      if (h >= 568) assert.ok(vista.entera, String(w));
    }
    limpio(p);
  });

  prueba("Enviar todas se aparta sin animación al pedir menos movimiento", async e => {
    const p = await preparar(e);
    await p.emulateMedia({ reducedMotion: "reduce" });
    const lista = p.locator("#sheetEntriesView");
    const boton = p.locator("#entradasEnviarBtn");
    for (const [desplazamiento, visible] of [[220, false], [0, true]]) {
      await lista.evaluate((zona, y) => { zona.scrollTop = y; }, desplazamiento);
      await p.waitForFunction(ver => document.body.classList.contains("bajando") !== ver, visible);
      const estado = await boton.evaluate(b => {
        const estilo = getComputedStyle(b);
        return { visible: estilo.opacity === "1", movimiento: estilo.transitionDuration.split(",").some(v => parseFloat(v) > 0) };
      });
      assert.deepEqual(estado, { visible, movimiento: false });
    }
    await boton.click();
    await p.waitForSelector("#envioModal.visible");
    limpio(p);
  });
};
