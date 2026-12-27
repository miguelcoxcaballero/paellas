"use strict";
// Parar la preparación es inmediato. De una escritura ya iniciada hace falta conocer el resultado.
const assert = require("node:assert/strict");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, hasta, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.evaluate(() => stopCollabPolling());
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const casillas = p.locator("#envioLista li input");
  await casillas.nth(0).check();
  await casillas.nth(1).check();
  await p.fill("#envioMensaje", "Mensaje revisado");
  const enviar = () => p.click("#envioConfirmarBtn");
  const terminar = () => p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
  const reanudar = async () => {
    assert.equal(await p.inputValue("#envioMensaje"), "Mensaje revisado");
    assert.ok(await p.isEnabled("#envioConfirmarBtn"));
    assert.notEqual(await p.getAttribute("#envioCancelBtn", "aria-disabled"), "true");
    await enviar();
    await terminar();
    assert.equal(d.google.avisos.length, 2);
    assert.equal(new Set(d.google.avisos.map(a => a.para)).size, 2);
    limpio(p);
  };
  return { p, d, casillas, enviar, terminar, reanudar };
}

module.exports = prueba => {
  prueba("una segunda pulsación donde estaba Parar no coincide con Enviar", async e => {
    const { p, d, enviar } = await preparar(e);
    const medidas = [[320,568],[390,844],[520,280],[568,320],[844,390],[768,1024],[1366,768],[1920,1080],[2560,1440],[3840,2160]];
    const calcular = async () => {
      const datos = [];
      // Al soltar un botón, el efecto de presión vuelve a su tamaño normal.
      await p.locator("#envioCard .formulario-acciones button").evaluateAll(botones =>
        Promise.all(botones.flatMap(b => b.getAnimations()).map(a => a.finished.catch(() => {}))));
      for (const [width, height] of medidas) {
        await p.setViewportSize({ width, height });
        datos.push(await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => {
          const caja = id => {
            const b = document.getElementById(id), r = b.getBoundingClientRect();
            return { x: r.left, derecha: r.right, altura: r.height, cabe: b.scrollWidth <= b.clientWidth + 1 };
          };
          ok([caja("envioCancelBtn"), caja("envioConfirmarBtn")]);
        })))));
      }
      return datos;
    };
    let soltar, enviando, parando;
    d.google.fallar({ si: /upload\/drive\/v3\/files/, metodo: "POST", veces: 1,
      despues: () => new Promise(ok => { soltar = ok; })
    });
    try {
      await enviar();
      await hasta(() => soltar, "subiendo el PDF");
      enviando = await calcular();
      await p.click("#envioCancelBtn");
      parando = await calcular();
    } finally { soltar?.(); }
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
    const final = await calcular();
    for (const [i, pantalla] of medidas.entries()) {
      const casos = [enviando[i], parando[i], final[i]];
      assert.ok(Math.max(...casos.map(([btn]) => btn.derecha)) < Math.min(...casos.map(([, btn]) => btn.x)),
        "Parar y Enviar se pisan en " + pantalla);
      // A 2560 px WebKit puede medir 43.99994 px en un botón de 44 px.
      assert.ok(casos.flat().every(btn => btn.cabe && btn.altura >= 44 - 1 / 1024), "texto o tamaño en " + pantalla + ": " + JSON.stringify(casos));
    }
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  for (const momento of ["Drive", "el generador del QR"]) {
    prueba("se puede parar sin esperar a que responda " + momento, async e => {
      const { p, d, enviar, reanudar } = await preparar(e);
      let soltar;
      const espera = () => new Promise(ok => { soltar = ok; });
      if (momento === "Drive") {
        d.google.fallar({ si: new RegExp("/files/" + d.hoja.id), metodo: "GET", veces: 1, despues: espera });
      } else {
        await p.route("**/lib/qrcode.js", async r => {
          await espera();
          await r.fulfill({ path: path.join(__dirname, "../../lib/qrcode.js"), contentType: "application/javascript" });
        }, { times: 1 });
      }
      const desde = d.google.registro.length;
      try {
        await enviar();
        await hasta(() => soltar, "pendiente de " + momento);
        if (momento === "Drive") await p.click("#envioCancelBtn");
        else await p.keyboard.press("Escape");
        // La respuesta sigue retenida, incluso si se tarda en pintar el resultado.
        await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 3000 });
        assert.match(await p.innerText("#envioEstado"), /detenido/i);
        assert.equal(await p.locator("#envioLista input:checked").count(), 2);
        assert.ok(!d.google.registro.slice(desde).some(r => r.metodo !== "GET"));
      } finally { soltar?.(); }
      await reanudar();
    });
  }

  for (const aviso of [false, true]) {
    prueba("parar durante " + (aviso ? "el primer aviso" : "la subida") + " espera la confirmación sin perder el foco", async e => {
      const { p, d, casillas, enviar, terminar, reanudar } = await preparar(e);
      let soltar;
      d.google.fallar({
        si: aviso ? /permissions/ : /upload\/drive\/v3\/files/, metodo: "POST", veces: 1,
        despues: () => new Promise(fin => { soltar = fin; })
      });
      try {
        await enviar();
        await hasta(() => soltar, "escritura en curso");
        if (aviso) await p.keyboard.press("Escape");
        else await p.click("#envioCancelBtn");
        const boton = p.locator("#envioCancelBtn");
        assert.match(await boton.innerText(), /parando/i);
        assert.equal(await boton.getAttribute("aria-disabled"), "true");
        assert.ok(!await p.isEnabled("#envioConfirmarBtn"));
        await p.keyboard.press("Tab");
        assert.equal(await p.evaluate(() => document.activeElement.id), "envioCancelBtn");
        await p.keyboard.press("Enter");
        assert.ok(await p.isVisible("#envioModal"));
      } finally { soltar?.(); }
      await terminar();
      assert.equal(d.google.avisos.length, Number(aviso));
      assert.equal(await casillas.first().isChecked(), !aviso);
      assert.ok(await casillas.nth(1).isChecked());
      await reanudar();
    });
  }

  for (const momento of ["el borrador", "la lectura", "la subida"]) {
    prueba("al desaparecer la paella se retira la lista durante " + momento, async e => {
      const d = crearDelegacion({ latencia: 4 });
      const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
      await abrirGrupos(p, d);
      await irA(p, "settings");
      await p.waitForSelector("#ajustesFilas button");
      await p.evaluate(async () => {
        if (refrescandoInicio) await refrescandoInicio;
        clearTimeout(relojInicio);
      });
      // La consulta de Ajustes puede devolver un 404 después de abrir Entradas.
      let retirar, soltar;
      d.google.fallar({ si: new RegExp("q=.*" + d.primavera.id + ".*in parents"), metodo: "GET",
        veces: 1, estado: 404, antes: () => new Promise(ok => { retirar = ok; }) });
      const lectura = p.evaluate(() => refrescarInicio({ callada: true }));
      try {
        await hasta(() => retirar, "comprobar la carpeta de la paella");
        await irA(p, "entries");
        await p.click("#entradasEnviarBtn");
        await p.fill("#envioMensaje", "Mensaje del primer turno");
        assert.ok(await p.locator("#envioLista li").count());
        if (momento !== "el borrador") {
          const regla = momento === "la lectura" ?
            { si: new RegExp("/files/" + d.hoja.id), metodo: "GET" } : { si: /upload\/drive\/v3\/files/, metodo: "POST" };
          d.google.fallar({ ...regla, veces: 1, despues: () => new Promise(ok => { soltar = ok; }) });
          await p.click("#envioConfirmarBtn");
          await hasta(() => soltar, "esperar durante " + momento);
        }
        const anterior = await p.evaluateHandle(() => envio);
        retirar();
        await lectura;
        assert.ok(await p.isHidden("#editorView"));
        assert.ok(await p.evaluate(() => !envio));
        assert.equal(await p.locator("#envioLista li").count(), 0);
        assert.equal(await p.inputValue("#envioMensaje"), "");
        assert.equal(await p.textContent("#envioEstado"), "");
        await p.waitForSelector("#envioModal", { state: "hidden" });
        await p.click("#avisos .aviso-cerrar");
        // Una respuesta de la primera sesión no debe alcanzar un segundo envío de la misma hoja.
        await abrirGrupos(p, d);
        await irA(p, "entries");
        await p.click("#entradasEnviarBtn");
        await p.fill("#envioMensaje", "Segundo turno");
        const marcadas = p.locator("#envioLista input:checked");
        const antes = await marcadas.count();
        soltar?.();
        await p.waitForFunction(lote => !lote.enviando, anterior);
        await anterior.dispose();
        assert.equal(d.google.avisos.length, 0);
        assert.equal(await p.inputValue("#envioMensaje"), "Segundo turno");
        assert.equal(await p.textContent("#envioEstado"), "");
        assert.equal(await marcadas.count(), antes);
        assert.ok(await p.isEnabled("#envioConfirmarBtn"));
        limpio(p);
      } finally {
        retirar?.();
        soltar?.();
      }
    });
  }
};
