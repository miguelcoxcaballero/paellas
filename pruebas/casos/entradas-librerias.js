"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, hasta, limpio } = require("../apoyo/pasos");

async function preparar(e, correo) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  if (correo) {
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista li input").first().check();
  }
  const intentar = async () => {
    await p.click(correo ? "#envioConfirmarBtn" : "#entradasPdfBtn");
    await p.waitForFunction(enviar => enviar ? envio && !envio.enviando :
      !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), correo, { timeout: 24000 });
  };
  const recibidos = [];
  p.on("download", a => recibidos.push(a.suggestedFilename()));
  const desde = d.google.registro.length;
  const intacto = () => {
    assert.ok(!d.google.registro.slice(desde).some(r => r.metodo !== "GET"), "Se han escrito códigos o estados sin poder dibujar el PDF");
    assert.equal(recibidos.length + d.google.avisos.length, 0);
    assert.ok(![...d.google.archivos.values()].some(f => f.mimeType === "application/pdf"));
  };
  const reintentar = async () => {
    if (correo) await intentar();
    else await Promise.all([p.waitForEvent("download", { timeout: 24000 }), intentar()]);
    assert.equal(d.google.avisos.length, Number(correo));
    assert.equal(recibidos.length, Number(!correo));
    limpio(p);
  };
  return { p, d, intentar, intacto, reintentar };
}

module.exports = prueba => {
  prueba("el PDF espera el título cambiado mientras se carga el generador por primera vez", async e => {
    const { p, d } = await preparar(e, false);
    let liberar, guardar, escribiendo = false;
    const espera = new Promise(fin => { liberar = fin; });
    const permiso = new Promise(fin => { guardar = fin; });
    const ruta = "**/lib/jspdf.umd.min.js";
    await p.route(ruta, async route => { await espera; await route.fallback(); });
    await p.evaluate(() => {
      const revisa = esperarEdicionDeEntrada, imprime = dibujarEntradas;
      esperarEdicionDeEntrada = () => {
        if (window.jspdf && hasPendingTicketDesign()) window.esperandoTitulo = true;
        return revisa();
      };
      dibujarEntradas = (gente, d) => { window.impreso = d.eventName; return imprime(gente, d); };
    });
    try {
      await Promise.all([p.waitForRequest(ruta), p.click("#entradasPdfBtn")]);
      await p.click("#entradasDisenoBtn");
      await p.waitForSelector("#entriesDesignEventName");
      d.google.fallar({ si: /uploadType=multipart/, metodo: "POST", veces: 1,
        antes: () => { escribiendo = true; return permiso; } });
      await p.fill("#entriesDesignEventName", "Fiesta de primavera");
      await hasta(() => escribiendo, "guardando el título nuevo");
      liberar();
      await p.waitForFunction(() => window.esperandoTitulo);
      assert.equal(await p.evaluate(() => window.impreso), undefined);
      const pdf = p.waitForEvent("download", { timeout: 24000 });
      guardar();
      await pdf;
      assert.equal(await p.evaluate(() => window.impreso), "Fiesta de primavera");
      limpio(p);
    } finally { liberar(); guardar(); }
  });

  prueba("si falla un guardado durante la primera carga del generador no se emite el diseño anterior", async e => {
    const { p, d, reintentar } = await preparar(e, false);
    let liberar;
    const espera = new Promise(fin => { liberar = fin; });
    const ruta = "**/lib/jspdf.umd.min.js";
    await p.route(ruta, async route => { await espera; await route.fallback(); });
    const descargas = [];
    p.on("download", a => descargas.push(a.suggestedFilename()));
    try {
      await Promise.all([p.waitForRequest(ruta), p.click("#entradasPdfBtn")]);
      await p.click("#entradasDisenoBtn");
      await p.waitForSelector("#entriesDesignEventName");
      d.google.fallar({ si: /upload/, estado: 403, veces: 1 });
      await p.fill("#entriesDesignEventName", "Fiesta de primavera");
      await p.waitForSelector("#entriesDesignRetryBtn:visible");
      const antes = d.google.registro.length;
      liberar();
      await p.waitForFunction(() => !document.querySelector("#entradasPdfBtn").classList.contains("esperando"));
      assert.ok(!d.google.registro.slice(antes).some(r => r.metodo !== "GET"), "No cambiar estados con un diseño pendiente");
      assert.equal(descargas.length, 0);
      assert.match(await p.innerText("#avisos"), /guarda el diseño/i);
      await p.click("#entriesDesignRetryBtn");
      await p.waitForFunction(() => !hasPendingTicketDesign());
      await irA(p, "entries");
      await reintentar();
    } finally { liberar(); }
  });

  for (const correo of [false, true]) {
    for (const archivo of ["qrcode.js", "jspdf.umd.min.js"]) {
      prueba((correo ? "enviar" : "descargar") + " no emite entradas si no carga " + archivo, async e => {
        const { p, intentar, intacto, reintentar } = await preparar(e, correo);
        const ruta = "**/lib/" + archivo;
        let peticiones = 0;
        await p.route(ruta, route => {
          peticiones++;
          return route.fulfill({ contentType: "application/javascript", body: "/* incompleto */" });
        });
        await intentar();
        assert.equal(peticiones, 1);
        intacto();
        assert.match(await p.innerText(correo ? "#envioEstado" : "#avisos"), /no se ha podido cargar/i);
        await p.unroute(ruta);
        await reintentar();
      });
    }
  }
};
