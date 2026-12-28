"use strict";
// Cambios en la hoja una vez emitido el código, antes de invitar al destinatario.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, guardado, limpio } = require("../apoyo/pasos");

async function preparar(e, cantidad = 1, usuario = "ana") {
  const d = crearDelegacion({ latencia: 5, cuotaLecturas: 60 });
  const p = await e.persona(d.google, usuario, { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const filas = p.locator("#envioLista li");
  const casilla = i => filas.nth(i).locator("input");
  for (let i = 0; i < cantidad; i++) await casilla(i).check();
  const lista = await filas.evaluateAll(fs => fs.filter(f => f.querySelector("input").checked).map(f => f.persona));
  assert.equal(lista.length, cantidad);
  const celdas = () => d.google.filas(d.hoja.id, d.PESTANA);
  const col = nombre => { const i = celdas()[0].indexOf(nombre); assert.ok(i >= 0, nombre); return i; };
  const cambiar = (nombre, valor, fila = lista[0].sheetRow) => {
    celdas()[fila][col(nombre)] = valor;
    d.google.tocar(d.hoja.id);
  };
  const subir = (despues, metodo = "POST") => d.google.fallar({ si: /upload\/drive\/v3\/files/, metodo, veces: 1, despues });
  const enviar = async () => {
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 30000 });
    await guardado(p);
    return p.textContent("#envioEstado");
  };
  const pdfs = () => [...d.google.archivos.values()].filter(f => f.mimeType === "application/pdf" && !f.trashed);
  return { d, p, filas, lista, casilla, celdas, col, cambiar, subir, enviar, pdfs };
}

const correo = "Responsable - email UPV", codigo = "Responsable - entrada codigo", estado = "Responsable - entrada estado";
module.exports = prueba => {
  for (const [motivo, cambio] of [
    ["el correo", t => t.cambiar(correo, "correccion@example.com")],
    ["el teléfono que figura en el PDF", t => t.cambiar("Responsable - telefono", "600000001")],
    ["el documento", t => t.cambiar("Responsable - DNI", "OTRO-IDENTIFICADOR")],
    ["la persona", t => t.cambiar("Responsable - nombre completo", "Otra persona")],
    ["la admisión del grupo", t => t.cambiar("Pago - estado", "Petición de grupo")],
    ["el código", t => t.cambiar(codigo, "")],
    ["la unicidad del código", t => t.cambiar(codigo, t.celdas()[t.lista[0].sheetRow][t.col(codigo)], 2)]
  ]) prueba("si cambia " + motivo + " mientras se sube el PDF, no se invita al destinatario anterior", async e => {
    const t = await preparar(e);
    let modificado = false;
    t.subir(() => { cambio(t); modificado = true; });
    await t.enviar();
    assert.ok(modificado);
    assert.equal(t.d.google.avisos.length, 0);
    assert.ok(!t.d.google.registro.some(r => r.metodo === "POST" && /\/permissions/.test(r.url)));
    assert.equal(t.celdas()[t.lista[0].sheetRow][t.col(estado)], "Emitida");
    assert.equal(await t.casilla(0).isChecked(), false);
    assert.equal(await t.casilla(0).isDisabled(), true);
    assert.equal(await t.p.isDisabled("#envioConfirmarBtn"), true);
    assert.match(await t.filas.first().locator(".envio-estado").textContent(), /cambiado/i);
    limpio(t.p);
  });

  prueba("al volver a abrir la lista se puede revisar el correo y enviar sin recargar la web", async e => {
    const t = await preparar(e);
    t.subir(() => t.cambiar(correo, "correccion@example.com"));
    assert.match(await t.enviar(), /reabre la lista/i);
    await t.p.click("#envioTodas");
    assert.equal(await t.casilla(0).isChecked(), false);
    await t.p.click("#envioCancelBtn");
    await t.p.click("#entradasEnviarBtn");
    assert.equal(await t.filas.first().locator(".persona-detalle").textContent(), "correccion@example.com");
    await t.p.click("#envioTodas");
    await t.casilla(0).check();
    assert.match(await t.enviar(), /1 entrada enviada/);
    assert.deepEqual(t.d.google.avisos.map(v => v.para), ["correccion@example.com"]);
    assert.equal(t.pdfs().length, 1);
    limpio(t.p);
  });

  prueba("si cambia el correo del segundo al invitar al primero se detiene solo esa entrada", async e => {
    const t = await preparar(e, 3);
    const segundo = t.lista[1];
    const progreso = [];
    t.d.google.fallar({ si: /\/permissions/, metodo: "POST", veces: 2, despues: async () => {
      progreso.push(await t.p.textContent("#envioEstado"));
      if (progreso.length === 1) t.cambiar("Asistente " + segundo.number + " - email UPV", "nueva@example.com", segundo.sheetRow);
    } });
    const resumen = await t.enviar();
    assert.deepEqual(progreso, ["Enviando 1 de 3…", "Enviando 3 de 3…"]);
    assert.deepEqual(t.d.google.avisos.map(a => a.para), [t.lista[0].email, t.lista[2].email]);
    assert.match(resumen, /2 entradas enviadas/);
    assert.equal(await t.casilla(1).isDisabled(), true);
    assert.equal(await t.casilla(1).isChecked(), false);
    assert.equal(await t.casilla(2).isChecked(), false);
    limpio(t.p);
  });

  prueba("Parar durante la subida de un PDF conserva la selección sin enviar avisos", async e => {
    const t = await preparar(e, 2);
    t.subir(() => t.p.click("#envioCancelBtn"));
    assert.match(await t.enviar(), /2 quedan por enviar/);
    assert.equal(t.d.google.avisos.length, 0);
    assert.equal(await t.p.locator("#envioLista input:checked").count(), 2);
    assert.equal(await t.p.locator("#envioLista .envio-estado:has-text('Enviando')").count(), 0);
    assert.match(await t.enviar(), /2 entradas enviadas/);
    assert.equal(t.d.google.avisos.length, 2);
    assert.equal(t.pdfs().length, 2);
    limpio(t.p);
  });

  prueba("un reenvío en curso no renueva el permiso para un correo que acaba de cambiar", async e => {
    const t = await preparar(e);
    await t.enviar();
    const anterior = t.d.google.registro.length;
    await t.casilla(0).check();
    t.subir(() => t.cambiar(correo, "otra@example.com"), "PATCH");
    await t.enviar();
    assert.equal(t.d.google.avisos.length, 1);
    assert.ok(!t.d.google.registro.slice(anterior).some(r => r.metodo === "DELETE"));
    assert.match(await t.filas.first().locator(".envio-estado").textContent(), /cambiado/i);
    limpio(t.p);
  });

  prueba("si no cambia el archivo cada entrada evita una lectura completa de Sheets", async e => {
    const t = await preparar(e, 8);
    let desde;
    t.subir(() => { desde = t.d.google.registro.length; });
    assert.match(await t.enviar(), /8 entradas enviadas/);
    assert.ok(desde > 0);
    const lecturas = t.d.google.registro.slice(desde).filter(r => r.lecturaHojas);
    assert.ok(lecturas.length < 8, "Se han hecho " + lecturas.length + " lecturas de Sheets después del primer PDF");
    assert.deepEqual(t.d.google.avisos.map(a => a.para), t.lista.map(f => f.email));
    limpio(t.p);
  });

  prueba("al perder edición durante la subida se detiene el lote sin invitar a nadie", async e => {
    const t = await preparar(e, 3, "bea");
    const usuario = t.d.google.usuarios.get("bea");
    const permiso = t.d.primavera.permisosPropios.find(p => p.email === usuario.emailAddress);
    t.subir(() => { permiso.role = "reader"; t.d.google.tocar(t.d.hoja.id); });
    assert.match(await t.enviar(), /permiso de edición/);
    assert.equal(t.d.google.avisos.length, 0);
    assert.equal(t.pdfs().length, 1);
    assert.equal(await t.p.isDisabled("#envioConfirmarBtn"), true);
    assert.equal(await t.filas.locator("input:checked").count(), 3);
    limpio(t.p);
  });

  prueba("al retirar el permiso de un reenvío también se comprueba la última dirección", async e => {
    const t = await preparar(e);
    await t.enviar();
    await t.casilla(0).check();
    let retirado = false;
    t.d.google.fallar({ si: /permissions\//, metodo: "DELETE", veces: 1, despues() {
      t.cambiar(correo, "corregido@example.com");
      retirado = true;
    } });
    await t.enviar();
    assert.ok(retirado);
    assert.equal(t.d.google.avisos.length, 1);
    assert.ok(!t.pdfs()[0].permisosPropios.some(v => v.email === t.lista[0].email));
    assert.match(await t.filas.first().locator(".envio-estado").textContent(), /cambiado/i);
    limpio(t.p);
  });

  prueba("al parar después de retirar el permiso se recupera el enlace sin avisar otra vez", async e => {
    const t = await preparar(e);
    await t.enviar();
    await t.casilla(0).check();
    t.d.google.fallar({ si: /permissions\//, metodo: "DELETE", veces: 1, despues: () => t.p.click("#envioCancelBtn") });
    await t.enviar();
    assert.equal(t.d.google.avisos.length, 1);
    assert.ok(t.pdfs()[0].permisosPropios.some(v => v.email === t.lista[0].email && v.role === "reader"));
    assert.equal(await t.casilla(0).isChecked(), true);
    limpio(t.p);
  });

  prueba("al fallar la comprobación no se envía y se reutiliza el PDF al reintentar", async e => {
    const t = await preparar(e);
    t.subir(() => t.d.google.fallar({ si: /fields=id,version,trashed,capabilities/, metodo: "GET", estado: 403, veces: 1 }));
    await t.enviar();
    assert.equal(t.d.google.avisos.length, 0);
    assert.equal(t.pdfs().length, 1);
    assert.equal(await t.casilla(0).isChecked(), true);
    assert.match(await t.enviar(), /1 entrada enviada/);
    assert.equal(t.d.google.avisos.length, 1);
    assert.equal(t.pdfs().length, 1);
    limpio(t.p);
  });

  for (const [operacion, respuesta, cambio] of [
    ["subir", 429, "correo"], ["actualizar", 429, "PDF"], ["retirar", 429, "acceso"],
    ["invitar", 401, "correo"], ["invitar", 401, "PDF"], ["reinvitar", 401, "correo"],
    ["invitar", 401, "ninguno"], ["reinvitar", 401, "ninguno"], ["subir", 429, "ninguno"]
  ]) prueba("comprobar de nuevo al " + operacion + " tras " + respuesta + ", cambio: " + cambio, async e => {
    const t = await preparar(e);
    const repetir = ["actualizar", "retirar", "reinvitar"].includes(operacion);
    if (repetir) {
      assert.match(await t.enviar(), /1 entrada enviada/);
      await t.casilla(0).check();
    }
    const { google } = t.d;
    const previos = google.avisos.length;
    const subida = operacion === "subir" || operacion === "actualizar";
    const metodo = operacion === "actualizar" ? "PATCH" : operacion === "retirar" ? "DELETE" : "POST";
    const si = subida ? /upload\/drive\/v3\/files/ : /\/permissions/;
    let peticion;
    google.fallar({ si, metodo, veces: 1, estado: respuesta, antes: entrada => {
      peticion = entrada;
      if (cambio === "correo") t.cambiar(correo, "correccion@example.test");
      if (cambio === "PDF") {
        const pdf = t.pdfs()[0];
        pdf.contenido = Buffer.from("Nueva revisión");
        google.tocar(pdf.id);
      }
      if (cambio === "acceso") {
        const pdf = t.pdfs()[0];
        pdf.permisosPropios.find(permiso => permiso.email === t.lista[0].email).role = "writer";
      }
    } });
    const resumen = await t.enviar();
    assert.equal(peticion?.estado, respuesta);
    const estable = cambio === "ninguno";
    assert.equal(google.avisos.length, previos + Number(estable));
    const posteriores = google.registro.slice(google.registro.indexOf(peticion) + 1);
    if (estable) {
      assert.match(resumen, /1 entrada enviada/);
      assert.equal(t.pdfs().length, 1);
    } else {
      assert.deepEqual(posteriores.filter(r => si.test(r.url) && r.metodo === metodo).map(r => r.estado), []);
      if (cambio === "PDF") assert.equal(t.pdfs()[0].contenido.toString(), "Nueva revisión");
      if (cambio === "acceso") assert.ok(t.pdfs()[0].permisosPropios.some(permiso => permiso.role === "writer"));
      if (operacion === "subir") assert.equal(t.pdfs().length, 0);
    }
    limpio(t.p);
  });
  // Simular el instante en que la sesión se renueva justo antes de mandar una escritura.
  const pasos = {
    columnas: "preparar columnas", codigos: "guardar los códigos", carpeta: "crear la carpeta",
    subir: "subir el PDF", invitar: "compartir", retirar: "retirar el permiso", reinvitar: "reenviar", anotar: "anotar el envío"
  };
  for (const [momento, accion] of [
    ["columnas", "parar"], ["codigos", "parar"], ["carpeta", "parar"],
    ["subir", "parar"], ["invitar", "parar"], ["retirar", "parar"], ["reinvitar", "parar"],
    ["invitar", "salir"], ["anotar", "salir"], ["anotar", "parar"], ["invitar", "seguir"]
  ]) prueba("renovación en el envío al " + pasos[momento] + ": " + accion, async e => {
    const t = await preparar(e);
    const { p, d } = t;
    const segundo = momento === "retirar" || momento === "reinvitar";
    if (segundo) { await t.enviar(); await t.casilla(0).check(); }
    const antes = d.google.avisos.length;
    await p.evaluate(fase => {
      const pedir = pedirUnaVez;
      let invitada = false;
      pedirUnaVez = async function (url, opciones, limite) {
        const metodo = opciones.method;
        const columnas = metodo === "POST" && url.includes("spreadsheets/") && url.includes(":batchUpdate") && !url.includes("values:batchUpdate");
        const codigos = metodo === "POST" && !invitada && url.includes("values:batchUpdate");
        const carpeta = metodo === "POST" && url.includes("/drive/v3/files?") && !url.includes("/upload/");
        const subir = metodo === "POST" && url.includes("upload/drive/v3/files");
        const invitar = metodo === "POST" && url.includes("sendNotificationEmail=true");
        const retirar = metodo === "DELETE" && url.includes("/permissions/");
        const anotar = invitada && metodo === "POST" && url.includes("values:batchUpdate");
        if (invitar) invitada = true;
        if ({ columnas, codigos, carpeta, subir, invitar, retirar, reinvitar: invitar, anotar }[fase]) {
          pedirUnaVez = pedir;
          const original = ensureAccessToken;
          window.loteAnterior = envio;
          ensureAccessToken = async (...args) => {
            ensureAccessToken = original;
            await new Promise(resolve => { window.seguirEnvio = resolve; });
            return original(...args);
          };
        }
        return pedir(url, opciones, limite);
      };
    }, momento);
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => !!window.seguirEnvio);
    const inicio = d.google.registro.length;
    if (accion === "parar") await p.click("#envioCancelBtn");
    if (accion === "salir") await p.evaluate(() => returnToDrive());
    await p.evaluate(() => window.seguirEnvio());
    await p.waitForFunction(() => !window.loteAnterior.enviando, null, { timeout: 20000 });
    const posteriores = d.google.registro.slice(inicio);
    const enviado = momento === "anotar" || accion === "seguir";
    assert.equal(d.google.avisos.length, antes + Number(enviado));
    if (["columnas", "codigos", "carpeta", "subir"].includes(momento)) {
      assert.deepEqual(posteriores.filter(r => r.metodo !== "GET").map(r => r.metodo), []);
      assert.equal(t.pdfs().length, 0);
    }
    if (momento === "retirar") assert.equal(posteriores.filter(r => r.metodo === "DELETE").length, 0);
    if (segundo) assert.ok(t.pdfs()[0].permisosPropios.some(v => v.email === t.lista[0].email && v.role === "reader"));
    if (momento === "anotar") {
      const cambios = posteriores.filter(r => r.metodo === "POST" && r.url.includes("values:batchUpdate"));
      assert.equal(cambios.length, accion === "salir" ? 0 : 1);
    }
    if (accion === "parar" && !enviado) {
      assert.equal(await t.casilla(0).isChecked(), true);
      await t.enviar();
      assert.equal(d.google.avisos.length, antes + 1);
    }
    limpio(p);
  });

  prueba("una cuota durante la subida no reanuda el envío detenido", async e => {
    const t = await preparar(e);
    t.d.google.fallar({ si: /upload\/drive\/v3\/files/, metodo: "POST", estado: 429, veces: 1 });
    await t.p.evaluate(() => {
      const original = esperar;
      esperar = ms => ms < 1000 ? original(ms) : new Promise(resolve => {
        window.seguirEnvio = () => { esperar = original; resolve(); };
      });
    });
    await t.p.click("#envioConfirmarBtn");
    await t.p.waitForFunction(() => !!window.seguirEnvio);
    await t.p.click("#envioCancelBtn");
    await t.p.evaluate(() => window.seguirEnvio());
    await t.p.waitForFunction(() => !envio.enviando);
    assert.equal(t.pdfs().length, 0);
    assert.equal(t.d.google.avisos.length, 0);
    assert.equal(await t.casilla(0).isChecked(), true);
    await t.enviar();
    assert.equal(t.d.google.avisos.length, 1);
    limpio(t.p);
  });
};
