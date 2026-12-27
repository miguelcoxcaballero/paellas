"use strict";
// Las cuentas organizadoras pueden tener permiso en más de una paella.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasDisenoBtn");
  await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
  await p.fill("#entriesDesignEventName", "La comida");
  await p.waitForFunction(() => !hasPendingTicketDesign());
  const archivos = () => [...d.google.archivos.values()];
  const json = archivos().find(f => f.name === "ticket-design.json");
  const carpeta = d.google.archivos.get(json.parents[0]);
  const mover = f => { f.parents = [d.bienvenida.id]; d.google.tocar(f.id); };
  const sustituir = () => {
    mover(json);
    return d.google.crearArchivo("ana", { name: json.name, mimeType: json.mimeType, parents: [carpeta.id],
      contenido: JSON.stringify({ eventName: "Nueva edición", headerColor: "#234567" }) });
  };
  const actual = () => archivos().filter(f => f.name === json.name && !f.trashed).filter(f => {
    const padre = d.google.archivos.get(f.parents[0]);
    return padre.name === carpeta.name && !padre.trashed && padre.parents[0] === d.primavera.id;
  });
  const editar = async () => {
    await p.fill("#entriesDesignSubtitle", "Junto al lago");
    await p.waitForFunction(() => !hasPendingTicketDesign() || !document.querySelector("#entriesDesignRetryBtn").classList.contains("hidden"));
  };
  return { p, d, json, carpeta, mover, sustituir, actual, editar };
}

module.exports = prueba => {
  for (const destino of ["archivo", "carpeta", "papelera"]) {
    prueba("editar no modifica el diseño que se ha apartado del evento (" + destino + ")", async e => {
      const t = await preparar(e);
      if (destino === "papelera") t.json.trashed = true;
      else t.mover(destino === "carpeta" ? t.carpeta : t.json);
      const antes = t.json.version;
      await t.editar();
      assert.equal(t.json.version, antes);
      assert.equal(t.actual().length, 1);
      const dato = JSON.parse(String(t.actual()[0].contenido));
      assert.equal(dato.subtitle, "Junto al lago");
      assert.equal(dato.eventName, "La comida");
      assert.match(await t.p.textContent("#entriesDesignSaveStatus"), /Guardado en Drive/);
      limpio(t.p);
    });
  }

  prueba("al sustituir el diseño en Drive conserva los demás campos de la nueva versión", async e => {
    const t = await preparar(e);
    const nuevo = t.sustituir(), antes = t.json.version;
    await t.editar();
    assert.equal(t.json.version, antes);
    const guardado = JSON.parse(String(nuevo.contenido));
    assert.equal(guardado.eventName, "Nueva edición");
    assert.equal(guardado.headerColor, "#234567");
    assert.equal(guardado.subtitle, "Junto al lago");
    assert.equal(await t.p.inputValue("#entriesDesignEventName"), guardado.eventName);
    limpio(t.p);
  });

  prueba("al volver al diseño tras sustituir el archivo no se descarga la copia de otra carpeta", async e => {
    const t = await preparar(e);
    await irA(t.p, "groups");
    t.sustituir();
    const inicio = t.d.google.registro.length;
    await irA(t.p, "entries");
    await t.p.click("#entradasDisenoBtn");
    await t.p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
    const lecturas = t.d.google.registro.slice(inicio).filter(r => r.url.includes("alt=media"));
    assert.equal(lecturas.length, 1);
    assert.ok(!lecturas[0].url.includes("/files/" + t.json.id + "?"));
    assert.equal(await t.p.inputValue("#entriesDesignEventName"), "Nueva edición");
    limpio(t.p);
  });

  for (const cambio of ["archivo", "carpeta", "hoja"]) {
    prueba("si se mueve la ubicación durante la lectura, el borrador se puede reintentar (" + cambio + ")", async e => {
      const t = await preparar(e);
      const archivo = cambio === "archivo" ? t.json : cambio === "carpeta" ? t.carpeta : t.d.hoja;
      const donde = [...archivo.parents], antes = String(t.json.contenido);
      t.d.google.fallar({ si: /alt=media/, veces: 1, despues: () => t.mover(archivo) });
      await t.editar();
      assert.equal(String(t.json.contenido), antes);
      assert.ok(await t.p.isVisible("#entriesDesignRetryBtn"));
      assert.equal(await t.p.inputValue("#entriesDesignSubtitle"), "Junto al lago");
      archivo.parents = donde;
      t.d.google.tocar(archivo.id);
      await t.p.click("#entriesDesignRetryBtn");
      await t.p.waitForFunction(() => !hasPendingTicketDesign());
      assert.equal(JSON.parse(String(t.json.contenido)).subtitle, "Junto al lago");
      assert.equal(t.actual().length, 1);
      limpio(t.p);
    });
  }

  prueba("una revisión nueva entre leer y guardar no se pisa al reintentar", async e => {
    const t = await preparar(e);
    t.d.google.fallar({ si: /alt=media/, veces: 1, despues: () => {
      t.json.contenido = JSON.stringify({ eventName: "Actualizado en otro móvil" });
      t.d.google.tocar(t.json.id);
    } });
    await t.editar();
    if (await t.p.isVisible("#entriesDesignRetryBtn")) await t.p.click("#entriesDesignRetryBtn");
    await t.p.waitForFunction(() => !hasPendingTicketDesign());
    const guardado = JSON.parse(String(t.json.contenido));
    assert.equal(guardado.eventName, "Actualizado en otro móvil");
    assert.equal(guardado.subtitle, "Junto al lago");
    assert.equal(t.actual().length, 1);
    limpio(t.p);
  });

  prueba("sustituir un diseño dañado solo vale para la versión que se ha revisado", async e => {
    const t = await preparar(e);
    t.json.contenido = "{";
    t.d.google.tocar(t.json.id);
    await t.editar();
    const boton = t.p.locator("#entriesDesignRetryBtn");
    assert.match(await boton.textContent(), /Sustituirlo/);
    const nuevo = t.sustituir();
    nuevo.contenido = "[";
    await boton.click();
    await t.p.waitForFunction(() => !state.ticketDesignSession.guardado);
    assert.equal(nuevo.contenido, "[");
    assert.equal(t.json.contenido, "{");
    assert.match(await boton.textContent(), /Sustituirlo/);
    await boton.click();
    await t.p.waitForFunction(() => !hasPendingTicketDesign());
    assert.equal(t.json.contenido, "{");
    assert.equal(JSON.parse(nuevo.contenido).subtitle, "Junto al lago");
    limpio(t.p);
  });

  for (const [tipo, listado] of [["carpeta", /q=.*Archivos Entradas/], ["archivo", /q=.*ticket-design\.json/]]) {
    prueba("una búsqueda incompleta en Drive no crea otra copia del diseño (" + tipo + ")", async e => {
      const t = await preparar(e);
      const antes = t.json.version;
      t.d.google.fallar({ si: listado, cuerpo: { incompleteSearch: true, files: [] } });
      await t.editar();
      assert.equal(t.json.version, antes);
      assert.equal(t.actual().length, 1);
      assert.ok(await t.p.isVisible("#entriesDesignRetryBtn"));
      t.d.google.sinFallos();
      await t.p.click("#entriesDesignRetryBtn");
      await t.p.waitForFunction(() => !hasPendingTicketDesign());
      assert.equal(t.actual().length, 1);
      assert.equal(JSON.parse(t.json.contenido).subtitle, "Junto al lago");
      limpio(t.p);
    });
  }
};
