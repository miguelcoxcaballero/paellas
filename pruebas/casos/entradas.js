"use strict";
const assert = require("assert"), fs = require("fs");
const { crearDelegacion } = require("../apoyo/datos");
const { pausa, hasta } = require("../apoyo/navegador");
const { abrirGrupos, irA, grupo, limpio } = require("../apoyo/pasos");
const LUCIA = "Lucía Ferrer Mas", HUGO = "Hugo Soler Pina";
const codigos = (d) => d.google.filas(d.hoja.id, d.PESTANA).slice(1).flatMap((f) => f.filter((v) => /^PAE-/.test(v)));

async function entradas(e, quien, opciones, datos) {
  const d = crearDelegacion(datos);
  const p = await e.persona(d.google, quien || "ana", opciones);
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.waitForSelector("#entradasEnviarBtn");
  return { d, p };
}
const abrirDiseno = async (p) => { await irA(p, "entries"); await p.click("#entradasDisenoBtn"); };
const diseno = (d) => [...d.google.archivos.values()].filter((f) => /json/.test(f.mimeType) && !f.trashed);
/** Deja un diseño compartido en Drive como el que guarda la aplicación. */
async function conDiseno(e, nombre) {
  const { d, p } = await entradas(e);
  await abrirDiseno(p);
  await p.fill("#entriesDesignEventName", nombre);
  await p.press("#entriesDesignEventName", "Tab");
  await hasta(() => diseno(d).some((f) => String(f.contenido).includes(nombre)), "se guarda el diseño");
  await e.cerrarContextos();
  return d;
}

module.exports = (prueba) => {
  prueba("el PDF de todas lleva un código distinto por persona, guardado en la hoja y siempre el mismo", async (e) => {
    const { d, p } = await entradas(e);
    const bajar = async () => {
      const [descarga] = await Promise.all([p.waitForEvent("download"), p.click("#entradasPdfBtn")]);
      const datos = fs.readFileSync(await descarga.path());
      assert.strictEqual(datos.subarray(0, 5).toString(), "%PDF-");
      return datos;
    };
    const pdf = await bajar();
    const antes = codigos(d);
    // Solo quien ya no es una petición: 5 + 8 + 4 + 6 personas.
    assert.strictEqual(antes.length, 23);
    assert.strictEqual(new Set(antes).size, 23);
    assert.strictEqual((pdf.toString("latin1").match(/\/Type \/Page\b/g) || []).length, 23);
    await p.waitForFunction(() => !document.querySelector("#entradasPdfBtn").disabled);
    await bajar();
    assert.deepStrictEqual(codigos(d), antes);
    limpio(p);
  });

  prueba("enviar manda un correo a cada persona una sola vez, aunque se pulse dos", async (e) => {
    const { d, p } = await entradas(e);
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    for (const n of [LUCIA, HUGO]) await p.check("#envioLista li:has-text('" + n + "') input");
    await p.dblclick("#envioConfirmarBtn");
    await p.waitForFunction(() => /2 entradas enviadas/.test(document.querySelector("#envioEstado").textContent), null, { timeout: 20000 });
    assert.deepStrictEqual(d.google.avisos.map((a) => a.para || a.email).sort(), ["hugo.soler.pina@example.com", "lucia.ferrer.mas@example.com"]);
    await hasta(() => grupo(d, LUCIA)["Responsable - entrada estado"] === "Enviada", "queda apuntada en la hoja");
    limpio(p);
  });

  prueba("si un envío falla se dice cuál y se puede repetir solo ese", async (e) => {
    const { d, p } = await entradas(e);
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    for (const n of [LUCIA, HUGO]) await p.check("#envioLista li:has-text('" + n + "') input");
    d.google.fallar({ si: /permissions/, metodo: "POST", estado: 500, veces: 1 });
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => /no ha salido/.test(document.querySelector("#envioEstado").textContent), null, { timeout: 20000 });
    assert.strictEqual(d.google.avisos.length, 1);
    assert.strictEqual(await p.locator("#envioLista input:checked").count(), 1);
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => /1 entrada enviada/.test(document.querySelector("#envioEstado").textContent) && !/no ha/.test(document.querySelector("#envioEstado").textContent), null, { timeout: 20000 });
    assert.strictEqual(new Set(d.google.avisos.map((a) => a.para || a.email)).size, 2);
    assert.strictEqual([...d.google.archivos.values()].filter((f) => f.appProperties.paellasEntrada).length, 2);
    limpio(p);
  });

  prueba("dos personas emiten a la vez y cada entrada queda con un solo código", async (e) => {
    const { d, p: ana } = await entradas(e);
    const bea = await e.persona(d.google, "bea");
    await abrirGrupos(bea, d);
    await irA(bea, "entries");
    await Promise.all([ana, bea].map((p) => Promise.all([p.waitForEvent("download"), p.click("#entradasPdfBtn")])));
    const c = codigos(d);
    assert.strictEqual(new Set(c).size, c.length);
    assert.strictEqual(c.length, 23);
    limpio(ana, bea);
  });

  // Los casos PA-01 a PA-04 que encontró el otro asistente, sobre la aplicación entera.
  prueba("PA-01: abrir el diseño con la descarga fallida o rota no sobrescribe el de Drive", async (e) => {
    for (const fallo of [{ estado: 500 }, { cuerpo: "{" }]) {
      const d = await conDiseno(e, "Paellas de prueba");
      const p = await e.persona(d.google, "ana");
      await abrirGrupos(p, d);
      d.google.fallar(Object.assign({ si: /alt=media/ }, fallo));
      const antes = d.google.peticiones(/upload/).length;
      await abrirDiseno(p);
      await pausa(2500);
      assert.strictEqual(d.google.peticiones(/upload/).length, antes);
      assert.match(String(diseno(d)[0].contenido), /Paellas de prueba/);
      await e.cerrarContextos();
    }
  });
  prueba("el diseño guardado por otra persona sustituye la copia de este dispositivo sin volver a escribirlo", async (e) => {
    const { d, p } = await entradas(e);
    await abrirDiseno(p);
    await p.fill("#entriesDesignEventName", "Copia antigua");
    await hasta(() => /Copia antigua/.test(String((diseno(d)[0] || {}).contenido)), "diseño en Drive");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    await irA(p, "groups");
    const archivo = diseno(d)[0];
    archivo.contenido = JSON.stringify(Object.assign(JSON.parse(String(archivo.contenido)), { eventName: "De otra persona" }));
    const antes = archivo.contenido;
    await abrirDiseno(p);
    await p.waitForFunction(() => document.querySelector("#entriesDesignEventName").value === "De otra persona");
    await p.waitForTimeout(1200);
    assert.strictEqual(diseno(d)[0].contenido, antes);
    limpio(p);
  });
  prueba("PA-02: «guardado» solo sale cuando Drive lo confirma, y si falla se puede reintentar", async (e) => {
    const { d, p } = await entradas(e);
    await abrirDiseno(p);
    const estado = () => p.textContent("#entriesDesignSaveStatus");
    d.google.fallar({ si: /upload/, espera: 1500, veces: 1 });
    await p.fill("#entriesDesignEventName", "Fiesta lenta");
    await p.press("#entriesDesignEventName", "Tab");
    await pausa(1300);
    assert.doesNotMatch(await estado(), /guardado en Drive/i);
    await p.waitForFunction(() => /guardado/i.test(document.querySelector("#entriesDesignSaveStatus").textContent));
    d.google.fallar({ si: /upload/, estado: 403 });
    await p.fill("#entriesDesignEventName", "Fiesta rechazada");
    await p.press("#entriesDesignEventName", "Tab");
    await p.waitForSelector("#entriesDesignRetryBtn:not(.hidden)");
    d.google.sinFallos();
    await p.click("#entriesDesignRetryBtn");
    await hasta(() => diseno(d).some((f) => String(f.contenido).includes("Fiesta rechazada")), "se guarda al reintentar");
  });
  prueba("el diseño guarda los colores, y Restablecer se puede deshacer", async (e) => {
    const { d, p } = await entradas(e);
    await abrirDiseno(p);
    const guardado = () => JSON.parse(String((diseno(d)[0] || {}).contenido || "{}"));
    await p.fill("#entriesDesignEventName", "Fiesta verde");
    await p.fill("#entriesDesignHeaderColor", "#2a6f4e");
    await hasta(() => guardado().headerColor === "#2a6f4e" && guardado().eventName === "Fiesta verde", "diseño guardado en Drive");
    // jsPDF guarda los colores con dos decimales; la muestra enseña ese mismo tono.
    await p.waitForFunction(() => {
      const color = (document.querySelector("#entriesDesignPreview rect")?.getAttribute("fill") || "").match(/[0-9a-f]{2}/g);
      return color && [0x2a, 0x6f, 0x4e].every((c, i) => Math.abs(parseInt(color[i], 16) - c) <= 3);
    });
    await p.click("#entriesDesignResetBtn");
    await hasta(() => !guardado().eventName, "diseño original en Drive");
    await p.click("#avisos button:has-text('Deshacer')");
    await hasta(() => guardado().headerColor === "#2a6f4e" && guardado().eventName === "Fiesta verde", "diseño recuperado");
    assert.strictEqual(await p.inputValue("#entriesDesignEventName"), "Fiesta verde");
    limpio(p);
  });
  prueba("PA-03: una descarga tardía no pisa lo que se acaba de escribir", async (e) => {
    const d = await conDiseno(e, "Nombre anterior");
    const p = await e.persona(d.google, "bea");
    await abrirGrupos(p, d);
    d.google.fallar({ si: /alt=media/, espera: 1800, veces: 1 });
    await abrirDiseno(p);
    await p.fill("#entriesDesignEventName", "Nombre nuevo");
    await p.press("#entriesDesignEventName", "Tab");
    await pausa(2600);
    assert.strictEqual(await p.inputValue("#entriesDesignEventName"), "Nombre nuevo");
    await hasta(() => String(diseno(d)[0].contenido).includes("Nombre nuevo"), "gana lo último");
    assert.strictEqual(diseno(d).length, 1);
    limpio(p);
  });
  prueba("PA-04: el diseño de una paella que llega tarde no aparece en otra", async (e) => {
    const d = await conDiseno(e, "Solo primavera");
    const p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    d.google.fallar({ si: /alt=media/, espera: 1500, veces: 1 });
    await abrirDiseno(p);
    await pausa(200);
    await p.evaluate(() => returnToDrive());
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
    await p.waitForFunction(() => /bienvenida/.test(state.spreadsheetTitle) && currentSheetGroupsModel());
    await abrirDiseno(p);
    await pausa(2300);
    assert.notStrictEqual(await p.inputValue("#entriesDesignEventName"), "Solo primavera");
    assert.strictEqual(diseno(d).length, 1);
    limpio(p);
  });
};
