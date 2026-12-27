"use strict";
// Dos cuentas con la misma hoja abierta. Se observa el diseño que recibe el generador real del PDF.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio, hasta } = require("../apoyo/pasos");

async function disenar(p, titulo) {
  await irA(p, "entries");
  await p.click("#entradasDisenoBtn");
  await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
  if (titulo) {
    await p.fill("#entriesDesignEventName", titulo);
    await p.waitForFunction(() => !hasPendingTicketDesign());
    assert.match(await p.textContent("#entriesDesignSaveStatus"), /Guardado en Drive/);
  }
  await irA(p, "groups");
  await irA(p, "entries");
}
async function preparar(e, titulo) {
  const d = crearDelegacion({ latencia: 4 });
  const a = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  const b = await e.persona(d.google, "bea", { ancho: 1280, alto: 800 });
  await abrirGrupos(a, d);
  await abrirGrupos(b, d);
  await disenar(a, titulo);
  await a.evaluate(() => {
    window.impresiones = [];
    const dibujar = dibujarEntradas;
    dibujarEntradas = (gente, d) => {
      window.impresiones.push({ titulo: d.eventName, pie: d.footerText, cantidad: gente.length });
      return dibujar(gente, d);
    };
  });
  const descargar = async () => {
    const [archivo] = await Promise.all([a.waitForEvent("download"), a.click("#entradasPdfBtn")]);
    assert.match(archivo.suggestedFilename(), /\.pdf$/);
    return a.evaluate(() => window.impresiones.at(-1));
  };
  return { a, b, d, descargar };
}

module.exports = prueba => {
  for (const inicial of ["Primavera", ""]) {
    prueba("el PDF incluye el título que otra cuenta " + (inicial ? "acaba de editar" : "guarda por primera vez"), async e => {
      const { a, b, d, descargar } = await preparar(e, inicial);
      await disenar(b, "Fin de curso");
      const inicio = d.google.registro.length;
      const impresion = await descargar();
      assert.equal(impresion.titulo, "Fin de curso");
      assert.equal(impresion.cantidad, 23);
      assert.equal(d.google.registro.slice(inicio).filter(r => /alt=media/.test(r.url)).length, 1);
      assert.equal(d.google.avisos.length, 0);
      limpio(a, b);
    });
  }
  for (const propio of ["", "Trae tu vaso para la comida."]) {
    prueba("el envío toma el último diseño y " + (propio ? "conserva el mensaje escrito" : "actualiza el mensaje sugerido"), async e => {
      const { a, b, d } = await preparar(e, "Primavera");
      await a.click("#entradasEnviarBtn");
      await a.click("#envioTodas");
      for (const i of [0, 1]) await a.locator("#envioLista li input").nth(i).check();
      if (propio) await a.fill("#envioMensaje", propio);
      await disenar(b, "Fin de curso");
      const inicio = d.google.registro.length;
      await a.click("#envioConfirmarBtn");
      await a.waitForFunction(() => envio && !envio.enviando, null, { timeout: 20000 });
      assert.match(await a.textContent("#envioEstado"), /2 entradas enviadas/);
      assert.equal(d.google.avisos.length, 2);
      for (const aviso of d.google.avisos) {
        assert.match(aviso.archivo, /Fin de curso\.pdf$/);
        if (propio) assert.equal(aviso.mensaje, propio);
        else assert.match(aviso.mensaje, /Fin de curso/);
        assert.equal(aviso.mensaje, await a.inputValue("#envioMensaje"));
      }
      assert.deepEqual(await a.evaluate(() => window.impresiones.map(i => i.titulo)), ["Fin de curso", "Fin de curso"]);
      assert.equal(d.google.registro.slice(inicio).filter(r => /alt=media/.test(r.url)).length, 1);
      limpio(a, b);
    });
  }
  prueba("un permiso denegado después de otra edición no imprime el diseño anterior y permite reintentar", async e => {
    const { a, b, d, descargar } = await preparar(e, "Primavera");
    await disenar(b, "Fin de curso");
    d.google.fallar({ si: /alt=media/, estado: 403, veces: 1 });
    const inicio = d.google.registro.length;
    await a.click("#entradasPdfBtn");
    await a.waitForFunction(() => !document.querySelector("#entradasPdfBtn").classList.contains("esperando"));
    assert.deepEqual(await a.evaluate(() => window.impresiones), []);
    assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo !== "GET"));
    assert.match(await a.innerText("#avisos"), /diseño/i);
    assert.equal((await descargar()).titulo, "Fin de curso");
    limpio(a, b);
  });
  prueba("una descarga durante el guardado respeta el pie editado y el título de la otra cuenta", async e => {
    const { a, b, d, descargar } = await preparar(e, "Primavera");
    await a.click("#entradasDisenoBtn");
    await a.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
    await disenar(b, "Fin de curso");
    let esperando = false, soltar;
    const espera = new Promise(ok => { soltar = ok; });
    d.google.fallar({ si: /upload/, metodo: "PATCH", veces: 1, despues: () => { esperando = true; return espera; } });
    await a.fill("#entriesDesignFooterText", "Trae tu vaso");
    await hasta(() => esperando, "guardado en curso");
    await irA(a, "groups");
    await irA(a, "entries");
    const inicio = d.google.registro.length;
    const pdf = descargar();
    try {
      // La emisión espera a saber si el guardado requiere elegir una versión.
      await a.waitForSelector("#entradasPdfBtn.esperando");
      assert.equal(await a.evaluate(() => window.impresiones.length), 0);
      assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo === "POST" && r.url.includes("batchUpdate")));
    } finally { soltar(); }
    assert.deepEqual(await pdf, { titulo: "Fin de curso", pie: "Trae tu vaso", cantidad: 23 });
    limpio(a, b);
  });
};
