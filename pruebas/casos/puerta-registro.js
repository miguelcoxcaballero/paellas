"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const { CABECERA_REGISTRO } = require("../../paellas-nucleo");
const titulo = "Registro de entradas";

async function abrir(e, situacion = "") {
  const d = crearDelegacion({ latencia: 4 });
  const hoja = d.google.hojas.get(d.hoja.id);
  const nueva = nombre => d.google.nuevaPestana(nombre, [CABECERA_REGISTRO]);
  const registro = nueva(situacion === "espacios" ? "Registro  de entradas" : titulo);
  registro.sheetId = 0;
  if (situacion === "sin cabecera") registro.filas = [];
  if (situacion === "otro contenido") registro.filas = [["Código", "Fecha", "Importe"]];
  if (situacion === "nombre perdido" || situacion === "reemplazo") registro.filas.push(["PAE-12345", "10:00", "", "", "Entra", "primera"]);
  if (situacion === "nombre perdido") registro.title = "Accesos";
  if (situacion === "ambiguo") registro.title = "Registro  de entradas";
  const parecida = nueva("Registro de  entradas");
  if (situacion === "otra parecida" || situacion === "ambiguo") hoja.pestanas.push(parecida);
  hoja.pestanas.push(registro);
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  const desde = d.google.registro.length;
  await irA(p, "door");
  await p.waitForFunction(() => lector && !lector.refrescando && (lector.leido || lector.fallos));
  await p.evaluate(() => clearTimeout(relojLector));
  const refrescar = () => p.evaluate(async () => {
    if (lector.leido) lector.leido -= 5000;
    await refrescarLector();
    clearTimeout(relojLector);
  });
  const escrituras = () => d.google.registro.slice(desde).filter(r => r.metodo !== "GET" && r.url.startsWith("/v4/spreadsheets/"));
  return { p, hoja, registro, parecida, nueva, refrescar, escrituras };
}

module.exports = prueba => {
  for (const cual of ["otra parecida", "espacios", "cambio de nombre"]) {
    prueba("Puerta lee la misma pestaña donde anota el acceso con " + cual, async e => {
      const { p, registro, parecida, refrescar } = await abrir(e, cual);
      if (cual === "cambio de nombre") {
        registro.title = "Registro de Entradas";
        await refrescar();
        assert.equal(await p.evaluate(() => lector.fallos), 0);
      }
      const qr = await p.evaluate(() => lector.gente[0].code);
      await p.evaluate(c => alLeerQr(c), qr);
      await p.click("#lectorConfirmarBtn");
      await p.waitForFunction(() => !lector.ocupado && !lector.porEscribir.size);
      assert.equal(registro.filas.length, 2);
      assert.equal(registro.filas[1][0], qr);
      assert.equal(parecida.filas.length, 1);
      assert.equal(await p.textContent("#lectorFichaTitulo"), "Dentro");
      await p.click("#lectorSeguirBtn");
      await p.evaluate(c => alLeerQr(c), qr);
      assert.equal(await p.textContent("#lectorFichaTitulo"), "Ya ha entrado");
      limpio(p);
    });
  }

  for (const tipo of ["retirada", "sustituida", "sin cabecera", "otro contenido", "nombre perdido", "ambiguo", "reemplazo"]) {
    prueba("una pestaña de registro dudosa detiene la lectura hasta corregirla en Sheets: " + tipo, async e => {
      const { p, hoja, registro, nueva, refrescar, escrituras } = await abrir(e, tipo);
      if (["retirada", "sustituida", "reemplazo"].includes(tipo)) {
        assert.ok(await p.locator("#lectorLista li").count());
        hoja.pestanas.splice(hoja.pestanas.indexOf(registro), 1);
        if (tipo === "sustituida") {
          hoja.pestanas.push(nueva(titulo));
          await p.evaluate(() => { lector.fichaLeida = 0; });
        } else if (tipo === "reemplazo") {
          const otra = nueva(titulo);
          otra.filas.push(["PAE-98765", "10:01", "", "", "Entra", "segunda"]);
          hoja.pestanas.push(otra);
        }
        await refrescar();
      }
      assert.equal(await p.locator("#lectorLista li").count(), 0);
      assert.match(await p.textContent("#lectorEstado"), /Registro de entradas/);
      assert.equal(escrituras().length, 0, "ninguna escritura en la hoja dudosa");
      hoja.pestanas = hoja.pestanas.filter(s => s !== registro && s.title !== titulo);
      registro.title = titulo;
      registro.filas = [CABECERA_REGISTRO.slice()];
      hoja.pestanas.push(registro);
      await refrescar();
      assert.ok(await p.locator("#lectorLista li").count());
      assert.equal(escrituras().length, 0);
      limpio(p);
    });
  }
};
