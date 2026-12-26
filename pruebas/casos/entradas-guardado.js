"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, hasta, limpio } = require("../apoyo/pasos");

async function abrir(p) {
  await irA(p, "entries");
  await p.click("#entradasDisenoBtn");
  await p.waitForSelector("#entriesDesignEventName");
}
function guardado(d) {
  const f = [...d.google.archivos.values()].find(f => /json/.test(f.mimeType) && !f.trashed);
  return f && JSON.parse(String(f.contenido));
}
async function preparar(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390 });
  await abrirGrupos(p, d);
  await abrir(p);
  await p.fill("#entriesDesignEventName", "Primavera");
  await hasta(() => guardado(d)?.eventName === "Primavera", "diseño inicial");
  await p.waitForFunction(() => !hasPendingTicketDesign());
  await irA(p, "groups");
  return { p, d };
}

// Drive responde con la versión que se leyó al abrir, después de que termine el guardado.
async function detenerLectura(p, d) {
  let soltar, esperando = false;
  const turno = new Promise(ok => { soltar = ok; });
  d.google.fallar({ si: /alt=media/, veces: 1, despues: () => { esperando = true; return turno; } });
  await abrir(p);
  await hasta(() => esperando, "lectura retrasada");
  return async () => {
    const respuesta = p.waitForResponse(r => r.url().includes("alt=media"));
    soltar();
    await (await respuesta).finished();
    await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  };
}

module.exports = prueba => {
  prueba("una lectura retrasada no reemplaza el título que Drive ya ha confirmado", async e => {
    const { p, d } = await preparar(e);
    const terminar = await detenerLectura(p, d);
    await p.fill("#entriesDesignEventName", "Diseño nuevo");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    await terminar();
    assert.equal(guardado(d).eventName, "Diseño nuevo");
    assert.equal(await p.inputValue("#entriesDesignEventName"), "Diseño nuevo");
    assert.match(await p.textContent("#entriesDesignSaveStatus"), /Guardado/);
    limpio(p);
  });
  for (const volver of [false, true]) {
    prueba("se puede reintentar un guardado fallido " + (volver ? "al volver al diseño" : "aunque llegue después la lectura de apertura"), async e => {
      const { p, d } = await preparar(e);
      const terminar = await detenerLectura(p, d);
      d.google.fallar({ si: /upload/, estado: 403, veces: 1 });
      await p.fill("#entriesDesignEventName", "Título sin guardar");
      await p.waitForSelector("#entriesDesignRetryBtn:visible");
      await terminar();
      if (volver) {
        await irA(p, "groups");
        await abrir(p);
        await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
      }
      assert.equal(guardado(d).eventName, "Primavera");
      assert.equal(await p.inputValue("#entriesDesignEventName"), "Título sin guardar");
      assert.equal(await p.isVisible("#entriesDesignRetryBtn"), true);
      await p.click("#entriesDesignRetryBtn");
      await hasta(() => guardado(d).eventName === "Título sin guardar", "guardado al reintentar");
      limpio(p);
    });
  }
};
