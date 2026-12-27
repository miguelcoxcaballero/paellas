"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio, hasta } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ latencia: 4 });
  const carpeta = d.google.crearArchivo("ana", { name: "Archivos Entradas", parents: [d.primavera.id], mimeType: "application/vnd.google-apps.folder" });
  const archivo = d.google.crearArchivo("ana", { name: "ticket-design.json", parents: [carpeta.id], mimeType: "application/json",
    contenido: JSON.stringify({ eventName: "Turno de tarde", subtitle: "Puerta norte" }) });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.evaluate(() => {
    const dibujar = dibujarEntradas;
    window.titulos = [];
    dibujarEntradas = (gente, design) => {
      titulos.push(design.eventName);
      return dibujar(gente, design);
    };
  });
  const descargados = [];
  p.on("download", a => descargados.push(a.suggestedFilename()));
  const abrir = async () => {
    await p.click("#entradasDisenoBtn");
    await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
  };
  return { d, p, carpeta, archivo, descargados, abrir };
}

module.exports = prueba => {
  for (const enviar of [false, true]) {
    for (const causa of ["sin permiso", "dañado"]) {
      prueba((enviar ? "un envío" : "la impresión") + " espera a poder leer el primer diseño (" + causa + ")", async e => {
        const { p, d, archivo, descargados } = await preparar(e);
        const guardado = archivo.contenido;
        if (causa === "sin permiso") d.google.fallar({ si: /alt=media/, estado: 403, veces: 1 });
        else archivo.contenido = "{";
        if (enviar) {
          await p.click("#entradasEnviarBtn");
          await p.click("#envioTodas");
          await p.locator("#envioLista li input").first().check();
        }
        const intentar = async () => {
          await p.click(enviar ? "#envioConfirmarBtn" : "#entradasPdfBtn");
          await p.waitForFunction(env => env ? envio && !envio.enviando :
            !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), enviar, { timeout: 24000 });
        };
        const inicio = d.google.registro.length;
        await intentar();
        assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo !== "GET"), "Se ha emitido sin poder leer el diseño");
        assert.deepEqual(await p.evaluate(() => titulos), []);
        assert.equal(descargados.length + d.google.avisos.length, 0);
        assert.ok(![...d.google.archivos.values()].some(f => f.mimeType === "application/pdf"));
        assert.match(await p.innerText(enviar ? "#envioEstado" : "#avisos"), /diseño/i);
        archivo.contenido = guardado;
        if (enviar) {
          await intentar();
          assert.equal(d.google.avisos.length, 1);
        } else await Promise.all([p.waitForEvent("download"), intentar()]);
        assert.deepEqual(await p.evaluate(() => titulos), ["Turno de tarde"]);
        limpio(p);
      });
    }
  }

  for (const enviar of [false, true]) {
    for (const cambio of ["mover la hoja", "mover la carpeta", "retirar el diseño", "actualizar el diseño", "duplicar el diseño"]) {
      prueba((enviar ? "enviar" : "imprimir") + " se detiene al " + cambio + " durante la descarga", async e => {
        const { p, d, carpeta, archivo, descargados } = await preparar(e);
        if (enviar) {
          await p.click("#entradasEnviarBtn");
          await p.click("#envioTodas");
          await p.locator("#envioLista li input").first().check();
        }
        let ocurrido = false;
        d.google.fallar({ si: /alt=media/, veces: 1, despues: () => {
          ocurrido = true;
          if (cambio === "mover la hoja") d.hoja.parents = [d.bienvenida.id];
          if (cambio === "mover la carpeta") carpeta.parents = [d.bienvenida.id];
          if (cambio === "retirar el diseño") archivo.trashed = true;
          if (cambio === "actualizar el diseño") {
            archivo.contenido = JSON.stringify({ eventName: "Turno de mañana" });
            d.google.tocar(archivo.id);
          }
          if (cambio === "duplicar el diseño") d.google.crearArchivo("ana", {
            name: archivo.name, mimeType: archivo.mimeType, parents: [carpeta.id], contenido: archivo.contenido
          });
        } });
        const comienzo = d.google.registro.length;
        await p.click(enviar ? "#envioConfirmarBtn" : "#entradasPdfBtn");
        await p.waitForFunction(env => env ? envio && !envio.enviando :
          !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), enviar, { timeout: 24000 });
        assert.ok(ocurrido);
        assert.equal(descargados.length + d.google.avisos.length, 0);
        assert.deepEqual(await p.evaluate(() => titulos), []);
        assert.ok(!d.google.registro.slice(comienzo).some(r => r.metodo !== "GET"));
        assert.match(await p.innerText(enviar ? "#envioEstado" : "#avisos"), /carpeta|diseño/i);
        if (enviar) assert.ok(await p.locator("#envioLista li input").first().isChecked());
        limpio(p);
      });
    }
  }

  for (const enviar of [false, true]) {
    for (const caso of ["sin acceso", "otra revisión", "permiso retirado", "archivo movido", "copia vigente"]) {
      prueba((enviar ? "enviar" : "imprimir") + " tras ver el diseño en esta pestaña con un fallo de lectura y " + caso, async e => {
        const { p, d, carpeta, archivo, abrir, descargados } = await preparar(e);
        await abrir();
        assert.equal(await p.inputValue("#entriesDesignEventName"), "Turno de tarde");
        await irA(p, "groups");
        await irA(p, "entries");
        if (enviar) {
          await p.click("#entradasEnviarBtn");
          await p.click("#envioTodas");
          await p.locator("#envioLista li input").first().check();
        }
        let consultas = 0, cortes = 0;
        const recuperar = d.google.fallar({ si: /q=.*ticket-design\.json/, despues: (_, respuesta) => {
          consultas++;
          if (respuesta.files[0]) respuesta.files[0].capabilities = { canDownload: caso !== "permiso retirado" || consultas === 1 };
        } });
        if (caso === "otra revisión") {
          archivo.contenido = JSON.stringify({ eventName: "Turno nuevo" });
          d.google.tocar(archivo.id);
        }
        const restaurar = d.google.fallar({ si: /alt=media/, estado: caso === "sin acceso" ? 403 : 503, antes: () => {
          if (++cortes === 1 && caso === "archivo movido") archivo.parents = [d.bienvenida.id];
        } });
        const inicio = d.google.registro.length;
        const intentar = async () => {
          await p.click(enviar ? "#envioConfirmarBtn" : "#entradasPdfBtn");
          await p.waitForFunction(env => env ? envio && !envio.enviando :
            !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), enviar, { timeout: 24000 });
        };
        if (caso === "copia vigente") {
          if (enviar) await intentar();
          else await Promise.all([p.waitForEvent("download"), intentar()]);
          assert.ok(consultas >= 2, "verificar el diseño después del corte");
        } else {
          await intentar();
          assert.deepEqual(await p.evaluate(() => titulos), []);
          assert.equal(descargados.length + d.google.avisos.length, 0);
          assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo !== "GET"));
          assert.match(await p.innerText(enviar ? "#envioEstado" : "#avisos"), /diseño/i);
          restaurar();
          archivo.parents = [carpeta.id];
          recuperar();
          if (enviar) await intentar();
          else await Promise.all([p.waitForEvent("download"), intentar()]);
        }
        assert.ok(cortes > 0);
        assert.equal(d.google.avisos.length, enviar ? 1 : 0);
        assert.deepEqual(await p.evaluate(() => titulos), [caso === "otra revisión" ? "Turno nuevo" : "Turno de tarde"]);
        limpio(p);
      });
    }
  }

  prueba("Parar durante la lectura del diseño no genera códigos ni marca las entradas como emitidas", async e => {
    const { p, d } = await preparar(e);
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    const primera = p.locator("#envioLista li input").first();
    await primera.check();
    let leyendo = false, soltar;
    const espera = new Promise(ok => { soltar = ok; });
    d.google.fallar({ si: /alt=media/, veces: 1, despues: () => { leyendo = true; return espera; } });
    const inicio = d.google.registro.length;
    try {
      await p.click("#envioConfirmarBtn");
      await hasta(() => leyendo, "lectura antes de enviar");
      await p.click("#envioCancelBtn");
    } finally { soltar(); }
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
    assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo !== "GET"));
    assert.ok(await primera.isChecked());
    assert.equal(d.google.avisos.length, 0);
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
    assert.equal(d.google.avisos.length, 1);
    limpio(p);
  });

  for (const quitar of ["archivo", "carpeta"]) {
    prueba("el título retirado de Drive no reaparece en el editor ni al imprimir (" + quitar + ")", async e => {
      const { p, d, archivo, carpeta, abrir } = await preparar(e);
      await abrir();
      assert.equal(await p.inputValue("#entriesDesignEventName"), "Turno de tarde");
      await irA(p, "groups");
      await irA(p, "entries");
      (quitar === "archivo" ? archivo : carpeta).trashed = true;
      await Promise.all([p.waitForEvent("download"), p.click("#entradasPdfBtn")]);
      assert.deepEqual(await p.evaluate(() => titulos), [""]);
      await abrir();
      assert.equal(await p.inputValue("#entriesDesignEventName"), "");
      assert.equal(await p.inputValue("#entriesDesignSubtitle"), "");
      assert.equal(d.google.avisos.length, 0);
      limpio(p);
    });
  }

  prueba("dos impresiones en curso reciben el diseño compartido desde la primera lectura", async e => {
    const { p, d } = await preparar(e);
    let tomada = false, soltar;
    const espera = new Promise(ok => { soltar = ok; });
    d.google.fallar({ si: /alt=media/, veces: 1, despues: () => { tomada = true; return espera; } });
    try {
      await p.evaluate(() => { window.uno = disenoParaEntradas(); });
      await hasta(() => tomada, "primer diseño en lectura");
      await p.evaluate(() => { window.dos = disenoParaEntradas(); });
    } finally { soltar(); }
    const titulos = await p.evaluate(async () => (await Promise.all([uno, dos])).map(d => d.eventName));
    assert.deepEqual(titulos, ["Turno de tarde", "Turno de tarde"]);
    assert.equal(d.google.registro.filter(r => /alt=media/.test(r.url)).length, 1);
    limpio(p);
  });
};
