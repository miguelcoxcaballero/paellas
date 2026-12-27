"use strict";
// Drive permite varias carpetas con el mismo nombre dentro de la misma paella.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ latencia: 4 });
  const carpeta = () => d.google.crearArchivo("ana", { name: "Archivos Entradas", parents: [d.primavera.id],
    mimeType: "application/vnd.google-apps.folder" });
  const diseno = (padre, eventName) => d.google.crearArchivo("ana", { name: "ticket-design.json", parents: [padre.id],
    mimeType: "application/json", contenido: JSON.stringify({ eventName }) });
  const archivos = () => [...d.google.archivos.values()].filter(f => !f.trashed);
  const disenos = () => archivos().filter(f => f.name === "ticket-design.json");
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  const abrir = async () => {
    await p.click("#entradasDisenoBtn");
    await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
  };
  return { d, p, carpeta, diseno, archivos, disenos, abrir };
}

module.exports = prueba => {
  for (const enviar of [false, true]) {
    for (const causa of ["trasladar la hoja", "mandarla a la papelera", "guardar el primer diseño"]) {
      prueba((enviar ? "enviar" : "imprimir") + " sin carpeta inicial se detiene al " + causa + " durante la consulta", async e => {
        const { p, d, carpeta, diseno, archivos } = await preparar(e);
        const descargas = [];
        p.on("download", a => descargas.push(a.suggestedFilename()));
        if (enviar) {
          await p.click("#entradasEnviarBtn");
          await p.click("#envioTodas");
          await p.locator("#envioLista li input").first().check();
        }
        let ocurrido = false;
        d.google.fallar({ si: /q=.*Archivos Entradas/, veces: 1, despues: (_, respuesta) => {
          assert.deepEqual(respuesta.files, []);
          ocurrido = true;
          if (causa === "guardar el primer diseño") diseno(carpeta(), "Segundo turno");
          else {
            if (causa === "trasladar la hoja") d.hoja.parents = [d.bienvenida.id];
            else d.hoja.trashed = true;
            d.google.tocar(d.hoja.id);
          }
        } });
        const inicio = d.google.registro.length;
        await p.click(enviar ? "#envioConfirmarBtn" : "#entradasPdfBtn");
        await p.waitForFunction(env => env ? envio && !envio.enviando :
          !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), enviar, { timeout: 24000 });
        assert.ok(ocurrido);
        assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo !== "GET"), "No emitir códigos con la ubicación anterior");
        assert.equal(descargas.length + d.google.avisos.length, 0);
        assert.ok(!archivos().some(f => f.mimeType === "application/pdf"));
        assert.match(await p.innerText(enviar ? "#envioEstado" : "#avisos"), /vuelve a abrir la paella/i);
        limpio(p);
      });
    }
  }

  prueba("una carpeta vacía anterior no oculta ni duplica el único diseño", async e => {
    const { p, carpeta, diseno, disenos, abrir } = await preparar(e);
    const vacia = carpeta(), buena = carpeta();
    const original = diseno(buena, "Sobremesa");
    await abrir();
    assert.equal(await p.inputValue("#entriesDesignEventName"), "Sobremesa");
    await p.fill("#entriesDesignSubtitle", "Al lado de la fuente");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    assert.equal(disenos().length, 1);
    assert.equal(disenos()[0].id, original.id);
    assert.equal(JSON.parse(original.contenido).subtitle, "Al lado de la fuente");
    assert.ok(!vacia.trashed && !buena.trashed);
    limpio(p);
  });

  prueba("el envío encuentra el diseño y guarda el PDF en la misma carpeta aunque no sea la primera", async e => {
    const { d, p, carpeta, diseno, archivos } = await preparar(e);
    carpeta();
    const destino = carpeta();
    diseno(destino, "Sobremesa");
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista li input").first().check();
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
    assert.equal(d.google.avisos.length, 1);
    const documentos = archivos().filter(f => f.mimeType === "application/pdf");
    assert.equal(documentos.length, 1);
    assert.deepEqual(documentos[0].parents, [destino.id]);
    assert.match(d.google.avisos[0].mensaje, /Sobremesa/);
    limpio(p);
  });

  for (const enviar of [false, true]) {
    prueba((enviar ? "el envío" : "la impresión") + " se detiene si aparecen dos carpetas con diseños", async e => {
      const { d, p, carpeta, diseno, archivos, abrir } = await preparar(e);
      diseno(carpeta(), "Mañana");
      await abrir();
      await irA(p, "groups");
      await irA(p, "entries");
      diseno(carpeta(), "Tarde");
      const descargas = [];
      p.on("download", a => descargas.push(a.suggestedFilename()));
      if (enviar) {
        await p.click("#entradasEnviarBtn");
        await p.click("#envioTodas");
        await p.locator("#envioLista li input").first().check();
      }
      await p.click(enviar ? "#envioConfirmarBtn" : "#entradasPdfBtn");
      await p.waitForFunction(env => env ? envio && !envio.enviando :
        !document.querySelector("#entradasPdfBtn").classList.contains("esperando"), enviar, { timeout: 24000 });
      assert.match(await p.innerText(enviar ? "#envioEstado" : "#avisos"), /carpetas/i);
      assert.equal(descargas.length + d.google.avisos.length, 0);
      assert.ok(!archivos().some(f => f.mimeType === "application/pdf"));
      limpio(p);
    });
  }

  prueba("una página incompleta de carpetas duplicadas no dirige los cambios al diseño incorrecto", async e => {
    const { d, p, carpeta, diseno, disenos, abrir } = await preparar(e);
    const primera = carpeta(), original = diseno(primera, "Mañana");
    await abrir();
    const version = original.version;
    const otra = carpeta();
    diseno(otra, "Tarde");
    d.google.fallar({ si: /q=.*Archivos Entradas/, cuerpo: {
      nextPageToken: "otra", files: [{ id: primera.id, name: primera.name, createdTime: primera.createdTime }]
    } });
    await p.fill("#entriesDesignSubtitle", "Puerta norte");
    await p.waitForFunction(() => !state.ticketDesignSession.guardado);
    assert.equal(original.version, version);
    assert.equal(disenos().length, 2);
    assert.ok(await p.isVisible("#entriesDesignRetryBtn"));
    d.google.sinFallos();
    otra.name = "Archivo del curso anterior";
    await p.click("#entriesDesignRetryBtn");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    assert.equal(JSON.parse(original.contenido).subtitle, "Puerta norte");
    limpio(p);
  });

  prueba("con dos carpetas vacías y la misma fecha, los dos órdenes dan el mismo destino", async e => {
    const { d, p, carpeta } = await preparar(e);
    const primera = carpeta(), segunda = carpeta();
    segunda.createdTime = primera.createdTime;
    const elegir = () => p.evaluate(async padre =>
      (await findDriveSubfolder(padre, ENTRADAS_FOLDER_NAME)).id, d.primavera.id);
    const id = await elegir();
    d.google.fallar({ si: /q=.*Archivos Entradas/, despues: (_, datos) => datos.files.reverse() });
    assert.equal(await elegir(), id);
    assert.ok(!primera.trashed && !segunda.trashed);
    limpio(p);
  });

  prueba("una consulta interrumpida entre dos carpetas no permite imprimir la copia anterior", async e => {
    const { d, p, carpeta, diseno, abrir } = await preparar(e);
    diseno(carpeta(), "Mañana");
    await abrir();
    const segunda = carpeta();
    diseno(segunda, "Tarde");
    d.google.fallar({ si: new RegExp("q='" + segunda.id + "' in parents"), estado: 403 });
    assert.equal(await p.evaluate(() => disenoParaEntradas().then(() => true, () => false)), false);
    limpio(p);
  });

  prueba("dos cuentas estrenan la paella a la vez y Drive ordena las nuevas carpetas al revés", async e => {
    const { d, p, disenos, abrir } = await preparar(e);
    await abrir();
    const otro = await e.persona(d.google, "bea", { ancho: 1280, alto: 820 });
    await abrirGrupos(otro, d);
    await irA(otro, "entries");
    await otro.click("#entradasDisenoBtn");
    await otro.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
    let darPaso, contestar, peticiones = 0, guardadas = 0;
    const inicio = new Promise(ok => { darPaso = ok; }), fin = new Promise(ok => { contestar = ok; });
    const limite = setTimeout(() => { darPaso(); contestar(); }, 12000);
    try {
      d.google.fallar({ si: /^\/drive\/v3\/files\?/, metodo: "POST", veces: 2,
        antes: async () => { if (++peticiones === 2) darPaso(); await inicio; },
        despues: async () => { if (++guardadas === 2) contestar(); await fin; }
      });
      d.google.fallar({ si: /q=.*Archivos Entradas/, usuario: "bea", despues: (_, datos) => datos.files.reverse() });
      await Promise.all([p.fill("#entriesDesignEventName", "Comida"), otro.fill("#entriesDesignSubtitle", "Junto al lago")]);
      await Promise.all([p, otro].map(pagina => pagina.waitForFunction(() => !state.ticketDesignSession.guardado, null, { timeout: 24000 })));
      assert.equal(guardadas, 2);
      assert.equal(disenos().length, 1);
      const contenido = JSON.parse(disenos()[0].contenido);
      assert.equal(contenido.eventName, "Comida");
      assert.equal(contenido.subtitle, "Junto al lago");
      assert.deepEqual([await p.innerText("#entriesDesignSaveStatus"), await otro.innerText("#entriesDesignSaveStatus")],
        ["Guardado en Drive", "Guardado en Drive"]);
      assert.equal(d.google.avisos.length, 0);
      limpio(p, otro);
    } finally { clearTimeout(limite); }
  });
};
