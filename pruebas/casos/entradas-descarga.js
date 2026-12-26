"use strict";
// Cambios mientras se dibuja un PDF. Se detiene la entrega, no los datos de Google.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio, hasta } = require("../apoyo/pasos");

async function preparar(e, usuario = "ana") {
  const d = crearDelegacion({ latencia: 4, cuotaLecturas: 60 });
  const p = await e.persona(d.google, usuario, { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.evaluate(() => {
    const dibujar = dibujarEntradas, descargar = descargarEntradas, entregar = downloadBlob;
    window.pdfs = [];
    dibujarEntradas = async function (gente, ...args) {
      const pdf = await dibujar(gente, ...args);
      window.impresos = gente;
      await new Promise(ok => { window.continuarImpresion = ok; });
      return pdf;
    };
    downloadBlob = (pdf, nombre) => { window.pdfs.push(nombre); entregar(pdf, nombre); };
    descargarEntradas = async function (...args) {
      try { await descargar(...args); } finally { window.terminada = true; }
    };
  });
  await p.click("#entradasPdfBtn");
  await p.waitForFunction(() => window.continuarImpresion, null, { timeout: 25000 });
  const gente = await p.evaluate(() => window.impresos);
  assert.equal(gente.length, 23);
  const a = gente[0], b = gente.find(f => f.sheetRow !== a.sheetRow);
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  const cambiar = (titulo, valor, fila = a.sheetRow) => {
    const col = filas[0].indexOf(titulo);
    assert.ok(col >= 0, titulo);
    filas[fila][col] = valor;
    d.google.tocar(d.hoja.id);
  };
  const terminar = async () => {
    await p.evaluate(() => window.continuarImpresion());
    await p.waitForFunction(() => window.terminada);
    limpio(p);
    return p.evaluate(() => window.pdfs);
  };
  return { p, d, filas, cambiar, a, b, terminar };
}

module.exports = prueba => {
  for (const [motivo, editar] of [
    ["se retira el código", t => t.cambiar("Responsable - entrada codigo", "")],
    ["se copia el código en otra fila", t => t.cambiar("Responsable - entrada codigo", t.a.code, t.b.sheetRow)],
    ["cambia el teléfono", t => t.cambiar("Responsable - telefono", "600000001")],
    ["cambia una nota impresa", t => {
      const hoja = t.d.google.pestana(t.d.hoja.id, t.d.PESTANA);
      hoja.columnCount = Math.max(hoja.columnCount, t.filas[0].push("Responsable - entrada info"));
      t.cambiar("Responsable - entrada info", "Nueva nota para la puerta");
    }],
    ["el grupo vuelve a ser una petición", t => t.cambiar("Pago - estado", "Petición de grupo")]
  ]) prueba("si " + motivo + " antes de la descarga, el PDF anterior no se entrega", async e => {
    const t = await preparar(e);
    editar(t);
    assert.deepEqual(await t.terminar(), []);
    assert.match(await t.p.textContent("#avisos"), /cambiado/i);
    assert.equal(await t.p.isDisabled("#entradasPdfBtn"), false);
  });

  for (const cambia of [true, false]) prueba("al descargar una sola entrada se comprueba " +
    (cambia ? "que no han sustituido a esa persona" : "solo a la persona elegida"), async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    await irA(p, "entries");
    const fila = p.locator("#entradasLista .fila-persona").nth(1);
    const quien = await fila.evaluate(li => li.persona);
    assert.equal(quien.role, "asistente");
    await fila.locator(".fila-mas").click();
    const filas = d.google.filas(d.hoja.id, d.PESTANA);
    const titulo = "Asistente " + (cambia ? quien.number : "03") + " - nombre completo";
    const col = filas[0].indexOf(titulo);
    assert.ok(col > 0);
    filas[quien.sheetRow][col] = "Sustitución de prueba";
    d.google.tocar(d.hoja.id);
    const pdfs = [];
    p.on("download", a => pdfs.push(a.suggestedFilename()));
    await p.getByRole("menuitem", { name: "Descargar en PDF" }).click();
    await p.waitForFunction(() => /descargada|cambiado/i.test(document.getElementById("avisos").textContent), null, { timeout: 20000 });
    if (cambia) {
      assert.match(await p.textContent("#avisos"), /cambiado/i);
      assert.deepEqual(pdfs, []);
    } else {
      assert.ok((await p.textContent("#avisos")).includes(quien.name));
      await hasta(() => pdfs.length === 1, "se descarga el PDF individual");
    }
    limpio(p);
  });

  prueba("perder la lectura de la hoja antes de la descarga impide guardar el PDF", async e => {
    const t = await preparar(e, "bea");
    const email = t.d.google.usuarios.get("bea").emailAddress;
    t.d.primavera.permisosPropios = t.d.primavera.permisosPropios.filter(x => x.email !== email);
    t.d.google.tocar(t.d.hoja.id);
    assert.deepEqual(await t.terminar(), []);
    assert.match(await t.p.textContent("#avisos"), /no se ha creado/i);
  });

  prueba("al cambiar de paella no se descarga el PDF de la anterior con otro nombre", async e => {
    const { p, d, terminar } = await preparar(e);
    await p.evaluate(() => returnToDrive());
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
    await p.waitForSelector(".grupo-fila");
    const antes = await p.evaluate(() => state.sheetBase[state.currentSheetTitle]);
    assert.deepEqual(await terminar(), []);
    assert.deepEqual(await p.evaluate(() => state.sheetBase[state.currentSheetTitle]), antes);
    assert.doesNotMatch(await p.textContent("#avisos"), /PDF/i);
  });

  prueba("reordenar las filas no invalida las entradas y la comprobación hace una sola lectura por PDF", async e => {
    const { p, d, a, b, filas, terminar } = await preparar(e);
    // Se mide solo la consulta del PDF, sin contar la sincronización periódica.
    await p.evaluate(() => { stopCollabPolling(); return enTurno(() => {}); });
    [filas[a.sheetRow], filas[b.sheetRow]] = [filas[b.sheetRow], filas[a.sheetRow]];
    d.google.tocar(d.hoja.id);
    const lecturas = () => d.google.peticiones(/values:batchGet/).length;
    const antes = lecturas();
    const [archivo, pdfs] = await Promise.all([p.waitForEvent("download"), terminar()]);
    assert.equal(pdfs.length, 1);
    assert.equal(archivo.suggestedFilename(), pdfs[0]);
    assert.equal(lecturas() - antes, 1);
  });

  prueba("un lector todavía puede imprimir códigos antiguos sin escribir en la hoja", async e => {
    const { d, p, terminar } = await preparar(e, "carles");
    const [archivo, pdfs] = await Promise.all([p.waitForEvent("download"), terminar()]);
    assert.equal(archivo.suggestedFilename(), pdfs[0]);
    assert.equal(d.google.registro.some(r => r.metodo !== "GET" && r.url.includes("sheets.googleapis.com")), false);
  });

  prueba("filtrar mientras se dibuja no vuelve a habilitar el mismo botón de descarga", async e => {
    const { p, terminar } = await preparar(e);
    await p.fill("#entradasBuscar", "z");
    assert.equal(await p.isDisabled("#entradasPdfBtn"), true);
    assert.equal((await terminar()).length, 1);
    assert.equal(await p.isDisabled("#entradasPdfBtn"), false);
  });
};
