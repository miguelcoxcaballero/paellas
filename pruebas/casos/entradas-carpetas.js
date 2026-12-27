"use strict";
// Cambios de ubicación en Drive mientras dos personas preparan el mismo evento.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, n = 1, conDiseno = false) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  if (conDiseno) {
    await p.click("#entradasDisenoBtn");
    await p.fill("#entriesDesignEventName", "Primavera");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    await irA(p, "groups");
    await irA(p, "entries");
  }
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const casillas = p.locator("#envioLista li input");
  for (let i = 0; i < n; i++) await casillas.nth(i).check();
  const enviar = async () => {
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 25000 });
    return p.textContent("#envioEstado");
  };
  const archivos = () => [...d.google.archivos.values()];
  const pdfs = () => archivos().filter(f => f.mimeType === "application/pdf");
  const carpeta = () => archivos().find(f => f.name === "Archivos Entradas");
  const cambiar = cual => {
    const f = cual === "hoja" ? d.hoja : carpeta();
    assert.ok(f);
    if (cual === "nombre") f.name = "Archivo anterior";
    else if (cual === "papelera") f.trashed = true;
    else f.parents = [d.bienvenida.id];
    d.google.tocar(f.id);
  };
  const alDibujar = async (cual, numero = 1) => {
    await p.exposeFunction("moverEnDrive", i => { if (i === numero) cambiar(cual); });
    await p.evaluate(() => {
      let i = 0;
      const dibujar = dibujarEntradas;
      dibujarEntradas = async (...args) => {
        const pdf = await dibujar(...args);
        await moverEnDrive(++i);
        return pdf;
      };
    });
  };
  return { p, d, casillas, enviar, cambiar, alDibujar, carpeta, pdfs };
}

module.exports = prueba => {
  for (const conDiseno of [false, true]) {
    prueba("mover la hoja a otra paella antes de enviar no emite ni comparte " + (conDiseno ? "con diseño guardado" : "en el primer envío"), async e => {
      const t = await preparar(e, 1, conDiseno);
      t.cambiar("hoja");
      const inicio = t.d.google.registro.length;
      const estado = await t.enviar();
      assert.equal(t.d.google.registro.slice(inicio).filter(r => r.metodo !== "GET").length, 0);
      assert.equal(t.d.google.avisos.length, 0);
      assert.equal(t.pdfs().length, 0);
      assert.match(estado, /vuelve a abrir la paella/i);
      limpio(t.p);
    });
  }

  for (const cual of ["carpeta", "hoja", "papelera", "nombre"]) {
    prueba("no se sube el PDF si cambia el destino mientras se dibuja (" + cual + ")", async e => {
      const t = await preparar(e);
      await t.alDibujar(cual);
      const estado = await t.enviar();
      assert.equal(t.pdfs().length, 0);
      assert.equal(t.d.google.avisos.length, 0);
      assert.match(estado, /vuelve a abrir la paella/i);
      assert.ok(await t.casillas.first().isChecked());
      limpio(t.p);
    });
  }

  for (const cual of ["carpeta", "hoja", "nombre"]) {
    const cambio = cual === "nombre" ? "se renombra la carpeta" : "se mueve la " + cual;
    prueba("no se comparte un PDF recién subido si " + cambio + " antes de conceder el permiso", async e => {
      const t = await preparar(e, 2);
      t.d.google.fallar({ si: /upload\/drive\/v3\/files/, metodo: "POST", veces: 1, despues: () => t.cambiar(cual) });
      const estado = await t.enviar();
      assert.equal(t.d.google.avisos.length, 0);
      assert.equal(t.pdfs().length, 1);
      assert.equal(t.d.google.peticiones(/permissions/, "POST").length, 0);
      assert.match(estado, /vuelve a abrir la paella/i);
      limpio(t.p);
    });
  }

  for (const lenta of [false, true]) prueba("si se mueve la carpeta durante el reenvío, el PDF y el permiso quedan intactos" + (lenta ? " con respuesta tardía" : ""), async e => {
    const t = await preparar(e);
    assert.match(await t.enviar(), /1 entrada enviada/);
    const antes = t.pdfs()[0].version;
    await t.casillas.first().check();
    await t.alDibujar("carpeta");
    // Los permisos heredados del PDF también pueden cambiar al mover su carpeta.
    if (lenta) t.d.google.fallar({ si: new RegExp("/files/" + t.carpeta().id + "[?]"), metodo: "GET", espera: 300 });
    const inicio = t.d.google.registro.length;
    const estado = await t.enviar();
    assert.equal(t.pdfs()[0].version, antes);
    assert.equal(t.d.google.avisos.length, 1);
    assert.equal(t.d.google.registro.slice(inicio).filter(r => r.metodo === "DELETE").length, 0);
    assert.match(estado, /vuelve a abrir la paella/i);
    limpio(t.p);
  });

  prueba("si Drive deja de mostrar la carpeta, termina la tanda sin subir los siguientes PDF", async e => {
    const t = await preparar(e, 3);
    await t.p.exposeFunction("ocultarCarpeta", () => {
      t.d.google.fallar({ si: new RegExp("/files/" + t.carpeta().id + "[?]"), metodo: "GET", estado: 404 });
    });
    await t.p.evaluate(() => {
      const dibujar = dibujarEntradas;
      window.dibujados = 0;
      dibujarEntradas = async (...args) => {
        window.dibujados++;
        const pdf = await dibujar(...args);
        await ocultarCarpeta();
        return pdf;
      };
    });
    const estado = await t.enviar();
    assert.equal(t.pdfs().length, 0);
    assert.equal(t.d.google.avisos.length, 0);
    assert.equal(await t.p.evaluate(() => window.dibujados), 1);
    assert.match(estado, /vuelve a abrir la paella/i);
    limpio(t.p);
  });

  prueba("al mover la carpeta en mitad de la tanda se respeta el primer envío y se paran los demás", async e => {
    const t = await preparar(e, 3);
    await t.alDibujar("carpeta", 2);
    const estado = await t.enviar();
    assert.equal(t.pdfs().length, 1);
    assert.equal(t.d.google.avisos.length, 1);
    assert.match(estado, /1 entrada enviada/);
    assert.match(estado, /vuelve a abrir la paella/i);
    assert.deepEqual(await t.casillas.evaluateAll(lista => lista.slice(0, 3).map(c => c.checked)), [false, true, true]);
    limpio(t.p);
  });

  prueba("cambiar el nombre de la paella sin mover nada mantiene el destino", async e => {
    const t = await preparar(e, 2);
    t.d.primavera.name = "Nueva fecha";
    t.d.google.tocar(t.d.primavera.id);
    assert.match(await t.enviar(), /2 entradas enviadas/);
    assert.equal(t.d.google.avisos.length, 2);
    assert.equal(t.carpeta().parents[0], t.d.primavera.id);
    assert.ok(t.pdfs().every(f => f.parents.includes(t.carpeta().id)));
    limpio(t.p);
  });

  prueba("una hoja de grupos guardada en una subcarpeta envía sus entradas y las deja junto a ella", async e => {
    const d = crearDelegacion({ latencia: 4 });
    const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
    const sub = d.google.crearArchivo("ana", { name: "Segundo turno", mimeType: "application/vnd.google-apps.folder", parents: [d.primavera.id] });
    const copia = d.google.crearHoja("ana", "Turno de tarde", sub.id, { [d.PESTANA]: d.google.filas(d.hoja.id, d.PESTANA).map(f => f.slice()) });
    await abrirGrupos(p, d);
    await p.evaluate(h => openSpreadsheet({ id: h.id, name: h.name }), { id: copia.id, name: copia.name });
    await p.waitForFunction(id => state.spreadsheetId === id && !state.hojaSuelta && document.querySelector(".grupo-fila"), copia.id);
    await irA(p, "entries");
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista li input").first().check();
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 25000 });
    assert.match(await p.textContent("#envioEstado"), /1 entrada enviada/);
    const destino = [...d.google.archivos.values()].filter(f => f.name === "Archivos Entradas");
    assert.deepEqual(destino.map(f => f.parents[0]), [sub.id]);
    limpio(p);
  });
};
