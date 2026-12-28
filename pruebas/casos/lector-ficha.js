"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function abrir(e, nota = "") {
  const d = crearDelegacion();
  const hoja = d.google.filas(d.hoja.id, d.PESTANA);
  const col = hoja[0].push("Asistente 02 - entrada info") - 1;
  d.google.pestana(d.hoja.id, d.PESTANA).columnCount = hoja[0].length;
  hoja[1][col] = nota.trim();
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  const [a, b] = await p.evaluate(() => enTurnoLector(lector, async () => {
    await prepararUnaVez(lector);
    pintarLector();
    return lector.gente.slice(0, 2);
  }));
  assert.equal(b.info, nota.trim());
  const escanear = persona => p.evaluate(c => alLeerQr(c), persona.clave);
  const registro = () => d.google.filas(d.hoja.id, "Registro de entradas").slice(1);
  const cambio = (c, texto) => { hoja[b.sheetRow][c] = texto; d.google.tocar(d.hoja.id); };
  return { d, p, a, b, escanear, registro, col, hoja, cambio };
}

async function visible(p, width, height, conBotones) {
  await p.setViewportSize({ width, height });
  const fuera = await p.evaluate(async botones => {
    await document.fonts.ready;
    const caja = document.querySelector(".lector-ficha-dentro");
    await Promise.all(caja.getAnimations().map(anim => anim.finished.catch(() => {})));
    const todos = botones ? "h2, strong, button, .ic, .lector-ficha-datos > span, #lectorFichaDetalle" : "h2";
    return Array.from(caja.querySelectorAll(todos)).filter(el => {
      if (!el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      return r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1;
    }).map(el => el.id || el.tagName);
  }, conBotones);
  assert.deepEqual(fuera, [], width + "×" + height + ": " + fuera.join(", "));
}

module.exports = prueba => {
  for (const larga of [false, true]) prueba("al consultar la lista Mayús y Tab se quedan en la ficha " + (larga ? "larga" : "breve"), async e => {
    const { p, b, registro } = await abrir(e, larga ? "Revisar el justificante. ".repeat(100) : "");
    await p.evaluate(codigo => {
      enTurnoLector(lector, () => new Promise(resolve => { window.seguirLista = resolve; }));
      lector.leido -= 16000;
      window.lecturaDePrueba = alLeerQr(codigo);
    }, b.clave);
    await p.waitForFunction(() => window.seguirLista && document.activeElement.closest("#lectorFicha"));
    const dentro = () => p.evaluate(() => !!document.activeElement.closest("#lectorFicha"));
    await p.keyboard.press("Shift+Tab");
    assert.ok(await dentro(), "el foco ha saltado fuera de la ficha mientras se comprueba la lista");
    assert.equal(await p.evaluate(() => document.activeElement.id), "lectorSeguirBtn");
    await p.keyboard.press("Tab");
    assert.ok(await dentro());
    await p.evaluate(() => { seguirLista(); return lecturaDePrueba; });
    assert.ok(await dentro(), "el foco tiene que seguir dentro al llegar la respuesta");
    await p.keyboard.press("Escape");
    assert.equal(registro().length, 0);
    limpio(p);
  });

  for (const momento of ["abrir", "girar", "ampliar el texto", "recibir una corrección"]) {
    prueba("el foco deja leer la nota antes de dar acceso al " + momento, async e => {
      const texto = "Revisar el justificante en la mesa de organización. ".repeat(momento === "girar" ? 5 : momento === "ampliar el texto" ? 2 : 45);
      const { p, b, escanear, registro, col, cambio } = await abrir(e, momento === "recibir una corrección" ? "" : texto);
      const panel = p.locator(".lector-ficha-dentro");
      if (momento === "girar") {
        await p.setViewportSize({ width: 1280, height: 900 });
      }
      if (momento === "ampliar el texto") await p.setViewportSize({ width: 375, height: 812 });
      await escanear(b);
      if (momento === "ampliar el texto") {
        assert.equal(await p.evaluate(() => document.activeElement.id), "lectorConfirmarBtn");
        await p.addStyleTag({ content: "#lectorFicha :is(button, .lector-ficha-datos) { font-size: 33px } #lectorFicha h2 { font-size: 68px }" });
      }
      if (momento === "girar") {
        assert.equal(await p.evaluate(() => document.activeElement.id), "lectorConfirmarBtn");
        await p.setViewportSize({ width: 460, height: 290 });
      }
      if (momento === "recibir una corrección") {
        cambio(col, texto);
        await p.click("#lectorConfirmarBtn");
        await p.waitForFunction(() => !lector.ocupado);
      }
      await panel.evaluate(async el => {
        await document.fonts.ready;
        await Promise.all(el.getAnimations().map(anim => anim.finished.catch(() => {})));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      assert.match(await p.textContent("#lectorFichaDatos"), /Revisar el justificante/);
      assert.ok(await panel.evaluate(el => el.scrollTop === 0 && el.scrollHeight > el.clientHeight));
      assert.ok(await p.locator("#lectorConfirmarBtn").evaluate(el => el.getBoundingClientRect().bottom > innerHeight + 1));
      await p.waitForFunction(() => document.activeElement.matches(".lector-ficha-dentro"), null, { timeout: 1500 });
      await p.keyboard.press("Enter");
      await p.waitForFunction(() => !lector.ocupado);
      assert.ok(await panel.evaluate(el => el === document.activeElement), "el botón queda fuera de pantalla");
      assert.equal(registro().length, 0);
      assert.ok(await p.evaluate(() => !lector.ocupado));
      await p.keyboard.press("Tab");
      const boton = p.locator("#lectorConfirmarBtn");
      assert.ok(await boton.evaluate(async el => {
        // El foco debe seguir en el botón después de que se compruebe su visibilidad.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const r = el.getBoundingClientRect();
        return document.activeElement === el && r.top >= -1 && r.bottom <= innerHeight + 1;
      }));
      if (momento === "ampliar el texto") {
        assert.ok(await panel.evaluate(el => {
          const btn = el.querySelector("#lectorSeguirBtn");
          const texto = document.createRange();
          texto.selectNodeContents(btn);
          return texto.getClientRects().length === 1;
        }), "Cancelar cabe en una línea");
        await panel.evaluate(el => { el.scrollTop = 0; });
        await p.waitForFunction(() => document.activeElement.matches(".lector-ficha-dentro"), null, { timeout: 1500 });
        await p.keyboard.press("Enter");
      } else {
        await p.keyboard.press("Shift+Tab");
        assert.ok(await panel.evaluate(el => el === document.activeElement));
      }
      await p.keyboard.press("Escape");
      await p.waitForSelector("#lectorFicha", { state: "hidden" });
      assert.equal(registro().length, 0);
      limpio(p);
    });
  }
  prueba("una nota modificada mientras se comprueba la entrada requiere leerla antes de confirmar", async e => {
    const { p, b, escanear, registro, col, cambio } = await abrir(e);
    await escanear(b);
    cambio(col, "Preguntar en la mesa de acceso");
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => !lector.ocupado);
    assert.equal(registro().length, 0);
    assert.match(await p.textContent("#lectorFichaDatos"), /Preguntar en la mesa/);
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => !lector.ocupado);
    assert.equal(registro().length, 1);
    limpio(p);
  });

  prueba("se distingue quién es responsable y se actualiza el grupo de quien le acompaña", async e => {
    const { p, a, b, escanear, registro, hoja, cambio } = await abrir(e);
    await escanear(a);
    const datos = p.locator("#lectorFichaDatos");
    assert.equal((await datos.textContent()).split(a.name).length - 1, 1);
    await p.click("#lectorSeguirBtn");
    await escanear(b);
    assert.ok((await datos.textContent()).includes(a.name));
    cambio(hoja[0].indexOf("Responsable - nombre completo"), "Equipo nuevo");
    await p.evaluate(async () => { lector.leido -= 5000; await refrescarLector(); });
    assert.match(await datos.textContent(), /Equipo nuevo/);
    assert.ok(!(await datos.textContent()).includes(a.name));
    assert.equal(registro().length, 0);
    limpio(p);
  });

  prueba("al girar el móvil se leen tanto el aviso de acceso previo como los botones", async e => {
    const { p, b, escanear } = await abrir(e);
    await escanear(b);
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => !lector.ocupado);
    await p.click("#lectorSeguirBtn");
    await escanear(b);
    assert.equal(await p.textContent("#lectorFichaTitulo"), "Ya ha entrado");
    for (const [w, h] of [[320, 320], [390, 396], [460, 290], [460, 521], [480, 272], [568, 320], [600, 525], [667, 375],
      [844, 390], [320, 568], [1024, 522], [1280, 800]]) await visible(p, w, h, true);
    await p.setViewportSize({ width: 460, height: 290 });
    const lineas = await p.locator("#lectorSeguirBtn").evaluate(b => {
      const texto = document.createRange();
      texto.selectNodeContents(b);
      return new Set([...texto.getClientRects()].filter(r => r.width).map(r => Math.round(r.top))).size;
    });
    assert.equal(lineas, 1, "Cancelar debe leerse sin partir la palabra");
    limpio(p);
  });

  prueba("si no se puede comprobar el QR, en 320 px se puede reintentar sin desplazar la ficha", async e => {
    const { d, p, b, escanear, registro } = await abrir(e);
    await p.setViewportSize({ width: 320, height: 568 });
    await p.evaluate(() => { clearTimeout(relojLector); lector.leido -= 10000; });
    d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, estado: 400, cuerpo: { error: { message: "No disponible" } } });
    await escanear(b);
    assert.equal(await p.textContent("#lectorFichaTitulo"), "No se ha podido comprobar");
    await visible(p, 320, 568, true);
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => document.getElementById("lectorFichaTitulo").textContent === "Puede entrar");
    assert.equal(registro().length, 0);
    limpio(p);
  });

  prueba("la nota de una entrada deja espacio para la decisión en horizontal", async e => {
    const { p, b, escanear } = await abrir(e, "Consultar primero con la organización en la puerta principal. Comprobar la documentación de todo el grupo.");
    await escanear(b);
    for (const [w, h] of [[568, 320], [667, 375], [844, 390], [390, 844]]) await visible(p, w, h, true);
    limpio(p);
  });

  prueba("incluso con notas de varias pantallas se puede leer desde el principio y llegar a los botones", async e => {
    const { p, b, escanear, registro } = await abrir(e, "Aviso de organización. ".repeat(120));
    await escanear(b);
    const caja = p.locator(".lector-ficha-dentro");
    for (const [w, h] of [[390, 844], [568, 320], [320, 256]]) {
      await p.setViewportSize({ width: w, height: h });
      await caja.evaluate(el => { el.scrollTop = 0; });
      await visible(p, w, h, false);
      await caja.evaluate(el => { el.scrollTop = el.scrollHeight; });
      const r = await p.locator("#lectorSeguirBtn").boundingBox();
      assert.ok(r.y >= 0 && r.y + r.height <= h + 1);
    }
    await p.click("#lectorSeguirBtn");
    await escanear(b);
    await visible(p, 320, 256, false);
    assert.equal(registro().length, 0);
    limpio(p);
  });
};
