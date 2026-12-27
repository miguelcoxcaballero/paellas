"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio, hasta } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasDisenoBtn");
  await p.waitForSelector("#entriesDesignPreview svg");
  await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
  await p.evaluate(() => {
    window.imagenes = [];
    window.impresiones = [];
    window.descargas = [];
    const reducir = resizeLogoImage, imprimir = sampleTicket, lote = dibujarEntradas;
    resizeLogoImage = async (...args) => {
      const paso = Promise.withResolvers();
      imagenes.push(paso);
      await paso.promise;
      return reducir(...args);
    };
    sampleTicket = (d, vista) => {
      if (!vista) impresiones.push(d);
      return imprimir(d, vista);
    };
    dibujarEntradas = (gente, d) => { impresiones.push(d); return lote(gente, d); };
    downloadBlob = (pdf, nombre) => { descargas.push({ nombre, bytes: pdf.size }); };
  });
  const elegir = async (slot, n, color) => {
    const datos = await p.evaluate(color => {
      const l = document.createElement("canvas"), c = l.getContext("2d");
      c.fillStyle = color;
      c.fillRect(0, 0, l.width, l.height);
      return l.toDataURL().split(",")[1];
    }, color);
    await p.setInputFiles("#entriesLogoInput" + slot, { name: "logo.png", mimeType: "image/png", buffer: Buffer.from(datos, "base64") });
    await p.waitForFunction(i => imagenes.length > i, n);
  };
  const soltar = i => p.evaluate(i => imagenes[i].resolve(), i);
  const impreso = async () => {
    await p.waitForFunction(() => descargas.length === 1, null, { timeout: 16000 });
    return p.evaluate(() => ({ ...descargas[0], ...impresiones[0] }));
  };
  return { p, d, elegir, soltar, impreso };
}

module.exports = prueba => {
  prueba("una imagen en preparación avisa antes de salir hasta que se guarda", async e => {
    const { p, elegir, soltar } = await preparar(e);
    const permiteSalir = () => p.evaluate(() => dispatchEvent(new Event("beforeunload", { cancelable: true })));
    assert.equal(await permiteSalir(), true);
    await elegir(0, 0, "red");
    assert.equal(await permiteSalir(), false);
    await soltar(0);
    await p.waitForSelector("#entriesLogoClear0:visible");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    assert.equal(await permiteSalir(), true);
    limpio(p);
  });

  prueba("Probar incluye los dos logos aunque el segundo se prepare antes", async e => {
    const { p, elegir, soltar, impreso } = await preparar(e);
    await elegir(0, 0, "blue");
    await elegir(2, 1, "red");
    await p.click("#entriesDesignTestBtn");
    await soltar(1);
    await p.waitForSelector("#entriesLogoClear2:visible");
    assert.equal(await p.evaluate(() => impresiones.length), 0);
    await soltar(0);
    const pdf = await impreso();
    assert.deepEqual(pdf.logos.map(Boolean), [true, false, true]);
    assert.ok(pdf.bytes > 1000);
    assert.equal(pdf.nombre, "entrada-prueba.pdf");
    limpio(p);
  });

  prueba("al sustituir una foto pendiente, Probar no se queda esperando la primera", async e => {
    const { p, elegir, soltar, impreso } = await preparar(e);
    await elegir(1, 0, "blue");
    await p.click("#entriesDesignTestBtn");
    await elegir(1, 1, "red");
    await soltar(1);
    const pdf = await impreso();
    assert.deepEqual(pdf.logos.map(Boolean), [false, true, false]);
    await soltar(0);
    await p.waitForFunction(() => !hasPendingTicketDesign());
    assert.deepEqual(pdf.logos, await p.evaluate(() => currentTicketDesign().logos));
    assert.equal(await p.evaluate(() => descargas.length), 1);
    limpio(p);
  });

  prueba("si falla una imagen durante Probar no se entrega el PDF con el logo anterior", async e => {
    const { p, elegir } = await preparar(e);
    await elegir(0, 0, "green");
    await p.click("#entriesDesignTestBtn");
    await p.evaluate(() => imagenes[0].reject(new Error("Imagen inválida")));
    await p.waitForFunction(() => !hasPendingTicketDesign() && !document.querySelector("#entriesDesignTestBtn").disabled);
    assert.equal(await p.evaluate(() => impresiones.length), 0);
    assert.match(await p.textContent("#entriesDesignSaveStatus"), /imagen|logo/i);
    await p.click("#entriesDesignTestBtn");
    await p.waitForFunction(() => descargas.length === 1);
    limpio(p);
  });

  prueba("al perder la edición mientras se prepara el logo se cancela la prueba sin escribir en Drive", async e => {
    const { p, d, elegir, soltar } = await preparar(e);
    await elegir(1, 0, "blue");
    await p.click("#entriesDesignTestBtn");
    await p.evaluate(() => { state.canEdit = false; });
    await soltar(0);
    await p.waitForFunction(() => !hasPendingTicketDesign() && !document.querySelector("#entriesDesignTestBtn").disabled);
    assert.equal(await p.evaluate(() => impresiones.length), 0);
    assert.equal(d.google.peticiones(/upload/).length, 0);
    assert.match(await p.textContent("#entriesDesignSaveStatus"), /imagen|logo/i);
    limpio(p);
  });

  prueba("el PDF de los grupos espera la imagen que se estaba preparando al salir del diseño", async e => {
    const { p, d, elegir, soltar, impreso } = await preparar(e);
    await elegir(2, 0, "green");
    await irA(p, "groups");
    await irA(p, "entries");
    await p.evaluate(() => {
      // La espera se hace antes de emitir los códigos.
      const preparar = esperarEdicionDeEntrada;
      esperarEdicionDeEntrada = async () => { window.preparandoLote = true; return preparar(); };
    });
    const inicio = d.google.registro.length;
    await p.click("#entradasPdfBtn");
    await p.waitForFunction(() => window.preparandoLote, null, { timeout: 18000 });
    assert.equal(await p.evaluate(() => impresiones.length), 0);
    assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo === "POST" && r.url.includes("batchUpdate")));
    await soltar(0);
    const pdf = await impreso();
    assert.deepEqual(pdf.logos.map(Boolean), [false, false, true]);
    assert.match(pdf.nombre, /^Entradas/);
    limpio(p);
  });

  prueba("al cambiar de paella se descarta una prueba que estaba generando el PDF", async e => {
    const { p, d, impreso } = await preparar(e);
    await p.evaluate(() => {
      const crear = sampleTicket;
      window.freno = Promise.withResolvers();
      sampleTicket = async (d, vista) => {
        const pdf = await crear(d, vista);
        if (!vista && !freno.dentro) { freno.dentro = true; await freno.promise; }
        return pdf;
      };
    });
    await p.click("#entriesDesignTestBtn");
    await p.waitForFunction(() => freno.dentro);
    await p.evaluate(() => returnToDrive());
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
    await p.waitForFunction(() => /bienvenida/.test(state.spreadsheetTitle) && currentSheetGroupsModel());
    await irA(p, "entries");
    await p.click("#entradasDisenoBtn");
    await p.waitForSelector("#entriesDesignPreview svg");
    assert.ok(await p.isEnabled("#entriesDesignTestBtn"));
    await p.evaluate(() => freno.resolve());
    assert.equal(await p.evaluate(() => descargas.length), 0);
    await p.click("#entriesDesignTestBtn");
    assert.ok((await impreso()).bytes > 1000);
    limpio(p);
  });

  prueba("Probar espera el diseño compartido al volver a abrir el editor", async e => {
    const { p, d, impreso } = await preparar(e);
    await p.fill("#entriesDesignEventName", "Original");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    await irA(p, "groups");
    const archivo = [...d.google.archivos.values()].find(f => /json/.test(f.mimeType));
    archivo.contenido = JSON.stringify({ eventName: "Actualizado" });
    let listo = false, soltar;
    const espera = new Promise(ok => { soltar = ok; });
    d.google.fallar({ si: /alt=media/, veces: 1, despues: () => { listo = true; return espera; } });
    await irA(p, "entries");
    await p.click("#entradasDisenoBtn");
    await hasta(() => listo, "lectura en curso");
    try { await p.click("#entriesDesignTestBtn"); } finally { soltar(); }
    assert.equal((await impreso()).eventName, "Actualizado");
    limpio(p);
  });
};
