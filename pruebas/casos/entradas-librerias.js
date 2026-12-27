"use strict";
const fs = require("node:fs");
const path = require("node:path");
const camara = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");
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

// El primer recurso queda a medias incluso mientras se reintenta la misma operación.
async function atascar(p, fichero, probar) {
  let continuar;
  const pausa = new Promise(fin => { continuar = fin; });
  let intentos = 0;
  const ruta = "**/lib/" + fichero + "*";
  await p.clock.install();
  await p.route(ruta, async route => {
    if (++intentos > 1) return route.fallback();
    await pausa;
    await route.fulfill({ contentType: "application/javascript", body: "/* llegó tarde */" }).catch(() => {});
  });
  const peticion = p.waitForRequest(ruta);
  try {
    await probar(async () => {
      await peticion;
      await p.clock.fastForward(20000);
    });
    assert.equal(intentos, 2);
  } finally { continuar(); }
}

module.exports = prueba => {
  for (const correo of [false, true]) {
    prueba("si no llega el generador se puede volver a " + (correo ? "enviar" : "descargar") + " sin emitir antes de tiempo", async e => {
      const { p, intacto, reintentar } = await preparar(e, correo);
      await atascar(p, correo ? "qrcode.js" : "jspdf.umd.min.js", async avanzar => {
        await p.click(correo ? "#envioConfirmarBtn" : "#entradasPdfBtn");
        await avanzar();
        await p.waitForFunction(enviar => enviar ? envio && !envio.enviando :
          !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), correo);
        assert.match(await p.innerText(correo ? "#envioEstado" : "#avisos"), /revisa la conexión/i);
        intacto();
        await reintentar();
      });
    });
  }

  prueba("si el código del lector no termina de llegar, se apaga la cámara y se puede reintentar", async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { guion: camara + "\nwindow.BarcodeDetector = undefined;" });
    await abrirGrupos(p, d);
    await irA(p, "door");
    await p.waitForSelector("#lectorLista .fila-persona");
    const nombre = await p.evaluate(async () => {
      await loadTicketLibraries();
      const persona = document.querySelector("#lectorLista .fila-persona").persona;
      await camaraFalsa.ensenar(createQrDataUrl(persona.code));
      return persona.name;
    });
    await atascar(p, "jsQR.js", async avanzar => {
      await p.click("#lectorCamaraBtn");
      await avanzar();
      await p.waitForFunction(() => !camaraFalsa.vivas() && document.getElementById("lectorCamaraTexto").textContent);
      assert.equal(await p.isVisible("#lectorFicha"), false);
      await p.click("#lectorCamaraBtn");
      await p.waitForSelector("#lectorFicha:not(.hidden) strong");
      assert.equal(await p.textContent("#lectorFichaDatos strong"), nombre);
      await p.click("#lectorSeguirBtn");
      await irA(p, "groups");
      assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
      limpio(p);
    });
  });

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
