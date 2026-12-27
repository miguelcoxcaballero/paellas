"use strict";
// Dos cuentas usan por turno el mismo dispositivo y tienen acceso a la misma hoja.
// Se traspasan únicamente los datos de diseño que dejó la aplicación.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function disenar(p, d) {
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasDisenoBtn");
  await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
}

async function primero(e, borrador) {
  const d = crearDelegacion({ latencia: 4 });
  const a = await e.persona(d.google, "ana", { ancho: 390 });
  await disenar(a, d);
  if (borrador) d.google.fallar({ si: /upload/, estado: 403, veces: 1 });
  await a.fill("#entriesDesignEventName", "Comida de la escuela");
  if (borrador) await a.waitForSelector("#entriesDesignRetryBtn:visible");
  else await a.waitForFunction(() => !hasPendingTicketDesign());
  const datos = await a.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("paellas_ticket_design_"))
    .map(name => ({ name, value: localStorage.getItem(name) })));
  const siguiente = (usuario = "bea") => e.persona(d.google, usuario, { contexto: {
    storageState: { cookies: [], origins: [{ origin: new URL(a.url()).origin, localStorage: datos }] }
  } });
  return { a, d, siguiente };
}

function archivoLegible(d, permiso) {
  d.google.fallar({ si: /q=.*ticket-design\.json/, veces: 1, despues: (_, respuesta) => {
    respuesta.files[0].capabilities = { canDownload: permiso };
  } });
}

module.exports = prueba => {
  prueba("un borrador fallido no se incorpora al diseño de otra cuenta", async e => {
    const { a, d, siguiente } = await primero(e, true);
    const b = await siguiente();
    await disenar(b, d);
    assert.equal(await b.inputValue("#entriesDesignEventName"), "");
    await b.fill("#entriesDesignSubtitle", "A partir de las dos");
    await b.waitForFunction(() => !hasPendingTicketDesign());
    const archivo = [...d.google.archivos.values()].find(f => f.name === "ticket-design.json");
    const final = JSON.parse(String(archivo.contenido));
    assert.equal(final.subtitle, "A partir de las dos");
    assert.equal(final.eventName, "");
    limpio(a, b);
  });

  prueba("una cuenta sin permiso para leer el diseño no ve la copia del usuario anterior", async e => {
    const { a, d, siguiente } = await primero(e, false);
    const b = await siguiente();
    d.google.fallar({ si: /alt=media/, estado: 403, veces: 1 });
    await disenar(b, d);
    assert.match(await b.innerText("#entriesDesignSaveStatus"), /no se ha podido leer/i);
    assert.equal(await b.inputValue("#entriesDesignEventName"), "");
    await irA(b, "groups");
    await irA(b, "entries");
    await b.click("#entradasDisenoBtn");
    await b.waitForFunction(() => document.querySelector("#entriesDesignEventName").value === "Comida de la escuela");
    limpio(a, b);
  });

  prueba("una descarga en otra cuenta no imprime el borrador anterior", async e => {
    const { a, d, siguiente } = await primero(e, true);
    const b = await siguiente();
    await abrirGrupos(b, d);
    await irA(b, "entries");
    await b.evaluate(() => {
      const pdf = dibujarEntradas;
      dibujarEntradas = (gente, diseno) => {
        window.tituloImpreso = diseno.eventName;
        return pdf(gente, diseno);
      };
    });
    const [archivo] = await Promise.all([b.waitForEvent("download", { timeout: 20000 }), b.click("#entradasPdfBtn")]);
    assert.match(archivo.suggestedFilename(), /\.pdf$/);
    assert.equal(await b.evaluate(() => window.tituloImpreso), "");
    limpio(a, b);
  });

  prueba("un fallo de red mantiene la copia ya vista por la misma cuenta", async e => {
    const { a, d, siguiente } = await primero(e, false);
    const otraPestana = await siguiente("ana");
    archivoLegible(d, true);
    d.google.fallar({ si: /alt=media/, estado: 503, veces: 8 });
    await disenar(otraPestana, d);
    assert.match(await otraPestana.innerText("#entriesDesignSaveStatus"), /no se ha podido leer/i);
    assert.equal(await otraPestana.inputValue("#entriesDesignEventName"), "Comida de la escuela");
    limpio(a, otraPestana);
  });

  prueba("la copia antigua sin cuenta nunca se atribuye al siguiente usuario", async e => {
    const d = crearDelegacion({ latencia: 4 });
    const p = await e.persona(d.google, "bea");
    await p.evaluate(id => localStorage.setItem("paellas_ticket_design_v2_" + id,
      JSON.stringify({ eventName: "Borrador sin identificar" })), d.hoja.id);
    await disenar(p, d);
    assert.equal(await p.inputValue("#entriesDesignEventName"), "");
    limpio(p);
  });

  prueba("una revisión posterior invalida la copia aunque el archivo tenga el mismo nombre", async e => {
    const { a, d, siguiente } = await primero(e, false);
    const otraPestana = await siguiente("ana");
    const archivo = [...d.google.archivos.values()].find(f => f.name === "ticket-design.json");
    archivo.version++;
    archivo.contenido = JSON.stringify({ eventName: "Turno de tarde" });
    archivoLegible(d, true);
    d.google.fallar({ si: /alt=media/, estado: 503, veces: 8 });
    await disenar(otraPestana, d);
    assert.equal(await otraPestana.inputValue("#entriesDesignEventName"), "");
    limpio(a, otraPestana);
  });

  for (const permiso of ["denegado", "desconocido", "retirado"]) {
    prueba("la cuenta anterior no recupera una copia al volver si el permiso está " + permiso, async e => {
      const { a, d, siguiente } = await primero(e, false);
      const otraPestana = await siguiente("ana");
      archivoLegible(d, permiso === "retirado" ? true : permiso === "denegado" ? false : undefined);
      d.google.fallar({ si: /alt=media/, estado: permiso === "retirado" ? 403 : 503, veces: 8 });
      await disenar(otraPestana, d);
      assert.equal(await otraPestana.inputValue("#entriesDesignEventName"), "");
      limpio(a, otraPestana);
    });
  }

  prueba("la copia se actualiza al confirmar una edición y nunca contiene cambios sin aceptar", async e => {
    const { a, d } = await primero(e, false);
    await a.fill("#entriesDesignEventName", "Comida de primavera");
    await a.waitForFunction(() => !hasPendingTicketDesign());
    d.google.fallar({ si: /upload/, estado: 403, veces: 1 });
    await a.fill("#entriesDesignEventName", "Borrador por confirmar");
    await a.waitForSelector("#entriesDesignRetryBtn:visible");
    const copias = await a.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("paellas_ticket_design_"))
      .map(k => localStorage.getItem(k)).join(""));
    assert.match(copias, /Comida de primavera/);
    assert.doesNotMatch(copias, /Borrador por confirmar/);
    assert.equal(await a.inputValue("#entriesDesignEventName"), "Borrador por confirmar");
    limpio(a);
  });

  prueba("sin almacenamiento local sigue funcionando la edición de Drive", async e => {
    const d = crearDelegacion({ latencia: 4 });
    const p = await e.persona(d.google, "ana");
    await p.evaluate(() => {
      for (const nombre of ["getItem", "setItem"]) {
        const original = Storage.prototype[nombre];
        Storage.prototype[nombre] = function (clave, ...args) {
          if (clave.startsWith("paellas_ticket_design_")) throw new Error("Almacenamiento desactivado");
          return original.call(this, clave, ...args);
        };
      }
    });
    await disenar(p, d);
    await p.fill("#entriesDesignEventName", "Comida de primavera");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    const archivo = [...d.google.archivos.values()].find(f => f.name === "ticket-design.json");
    assert.equal(JSON.parse(String(archivo.contenido)).eventName, "Comida de primavera");
    limpio(p);
  });

  for (const envio of [false, true]) {
    prueba("un borrador rechazado no se " + (envio ? "envía por correo" : "imprime en entradas reales") + " hasta guardar", async e => {
      const { a, d } = await primero(e, true);
      // El PDF de prueba sí se puede mirar, sin reservar códigos ni enviar nada.
      const [muestra] = await Promise.all([a.waitForEvent("download"), a.click("#entriesDesignTestBtn")]);
      assert.equal(muestra.suggestedFilename(), "entrada-prueba.pdf");
      await irA(a, "groups");
      await irA(a, "entries");
      const descargas = [];
      a.on("download", descarga => descargas.push(descarga.suggestedFilename()));
      const inicio = d.google.registro.length;
      const emitir = async () => {
        if (envio) {
          await a.click("#entradasEnviarBtn");
          await a.click("#envioTodas");
          await a.locator("#envioLista li input").first().check();
          await a.click("#envioConfirmarBtn");
          await a.waitForFunction(() => envio && !envio.enviando, null, { timeout: 20000 });
          return a.innerText("#envioEstado");
        }
        await a.click("#entradasPdfBtn");
        await a.waitForFunction(() => !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), null, { timeout: 20000 });
        return a.innerText("#avisos");
      };
      const aviso = await emitir();
      assert.equal(d.google.avisos.length + descargas.length, 0);
      assert.match(aviso, /diseño/i);
      assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo !== "GET"));
      if (envio) await a.click("#envioCancelBtn");
      await a.click("#entradasDisenoBtn");
      assert.equal(await a.inputValue("#entriesDesignEventName"), "Comida de la escuela");
      await a.click("#entriesDesignRetryBtn");
      await a.waitForFunction(() => !hasPendingTicketDesign());
      await irA(a, "groups");
      await irA(a, "entries");
      if (envio) {
        await emitir();
        assert.equal(d.google.avisos.length, 1);
      } else {
        const [real] = await Promise.all([a.waitForEvent("download", { timeout: 20000 }), emitir()]);
        assert.match(real.suggestedFilename(), /^Entradas.*\.pdf$/);
      }
      limpio(a);
    });
  }
};
