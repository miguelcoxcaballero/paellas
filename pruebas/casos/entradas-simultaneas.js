"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, grupo, guardado, limpio } = require("../apoyo/pasos");

async function preparar(e, d, quien) {
  const p = await e.persona(d.google, quien, { ancho: 390 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const fila = p.locator("#envioLista li").first();
  const casilla = fila.locator("input");
  await casilla.check();
  const info = await fila.evaluate(f => f.persona);
  const enviar = async () => {
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 20000 });
    await guardado(p);
    return p.textContent("#envioEstado");
  };
  return { p, fila, info, casilla, enviar };
}
const situacion = "Responsable - entrada estado";
function cambiar(d, info, campo, valor) {
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  const col = filas[0].indexOf(campo);
  assert.ok(col >= 0);
  filas[info.sheetRow][col] = valor;
  d.google.tocar(d.hoja.id);
}
const pdfs = d => [...d.google.archivos.values()].filter(f => f.mimeType === "application/pdf" && !f.trashed);

module.exports = prueba => {
  prueba("una lista abierta en otro dispositivo no reenvía por accidente una entrada ya enviada", async e => {
    const d = crearDelegacion();
    const [a, b] = await Promise.all(["ana", "bea"].map(quien => preparar(e, d, quien)));
    assert.match(await a.enviar(), /1 entrada enviada/);
    assert.equal(grupo(d, a.info.name)[situacion], "Enviada");
    const version = pdfs(d)[0].version;
    const estado = await b.enviar();
    assert.equal(d.google.avisos.length, 1);
    assert.equal(pdfs(d)[0].version, version);
    assert.match(estado, /ya/i);
    assert.equal(await b.casilla.isChecked(), false);
    await b.casilla.check();
    assert.match(await b.enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 2);
    assert.equal(pdfs(d).length, 1);
    limpio(a.p, b.p);
  });

  prueba("si ya ha entrado al confirmar, no se envía la entrada que estaba marcada", async e => {
    const d = crearDelegacion();
    const { p, casilla, fila, info, enviar } = await preparar(e, d, "ana");
    await p.evaluate(({ groupId, key }) => emitirEntradas([groupId], x => x.key === key), info);
    cambiar(d, info, situacion, "HA ENTRADO");
    await enviar();
    assert.equal(d.google.avisos.length, 0);
    assert.equal(pdfs(d).length, 0);
    assert.equal(await casilla.isChecked(), false);
    assert.match(await fila.locator(".envio-estado").textContent(), /ha entrado/i);
    assert.equal(grupo(d, info.name)[situacion], "HA ENTRADO");
    limpio(p);
  });

  prueba("un acceso registrado mientras Google comparte el PDF no vuelve a Enviada", async e => {
    const d = crearDelegacion();
    const { p, info, enviar } = await preparar(e, d, "ana");
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => cambiar(d, info, situacion, "HA ENTRADO") });
    assert.match(await enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "HA ENTRADO");
    limpio(p);
  });

  prueba("una respuesta perdida al anotar se comprueba sin volver a compartir el archivo", async e => {
    const d = crearDelegacion();
    const { p, info, enviar } = await preparar(e, d, "ana");
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => {
      d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces: 1, cortar: true, trasGuardar: true });
    } });
    assert.match(await enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "Enviada");
    assert.equal(d.google.registro.filter(x => x.estado === -1).length, 1);
    limpio(p);
  });

  prueba("si no se puede anotar, se distingue el correo enviado de la anotación pendiente", async e => {
    const d = crearDelegacion();
    const { p, info, casilla, enviar } = await preparar(e, d, "ana");
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => {
      d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", estado: 403 });
    } });
    const estado = await enviar();
    assert.match(estado, /1 entrada enviada/);
    assert.match(estado, /hoja/);
    assert.equal(await casilla.isChecked(), false);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "Emitida");
    limpio(p);
  });

  prueba("un cambio de correo después de marcar detiene el envío a esa persona", async e => {
    const d = crearDelegacion();
    const { p, info, fila, enviar } = await preparar(e, d, "ana");
    cambiar(d, info, "Responsable - email UPV", "otra." + info.email);
    await enviar();
    assert.equal(d.google.avisos.length, 0);
    assert.equal(pdfs(d).length, 0);
    assert.match(await fila.locator(".envio-estado").textContent(), /cambiado/i);
    limpio(p);
  });

  prueba("parar durante el primer correo conserva su estado sin mandar los siguientes", async e => {
    const d = crearDelegacion();
    const { p, info, enviar } = await preparar(e, d, "ana");
    await p.locator("#envioLista input").nth(1).check();
    let soltar, avisar;
    const alEnviar = new Promise(ok => { avisar = ok; });
    const espera = new Promise(ok => { soltar = ok; });
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, antes: () => { avisar(); return espera; } });
    const resultado = enviar();
    await alEnviar;
    try { await p.click("#envioCancelBtn"); } finally { soltar(); }
    assert.match(await resultado, /1 queda por enviar/i);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "Enviada");
    assert.equal(await p.locator("#envioLista input:checked").count(), 1);
    limpio(p);
  });

  prueba("una tanda grande anota los correos por lotes y respeta los cambios de fila", async e => {
    const d = crearDelegacion({ latencia: 5, cuotaLecturas: 60 });
    const { p, enviar } = await preparar(e, d, "ana");
    const marcadas = p.locator("#envioLista input");
    for (let i = 1; i < 10; i++) await marcadas.nth(i).check();
    const pedidos = await p.locator("#envioLista li:has(input:checked)").evaluateAll(filas => filas.map(f => f.persona.email));
    let desde;
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => {
      desde = d.google.registro.length;
      const filas = d.google.filas(d.hoja.id, d.PESTANA);
      [filas[1], filas[2]] = [filas[2], filas[1]];
      d.google.tocar(d.hoja.id);
    } });
    assert.match(await enviar(), /10 entradas enviadas/);
    const escrituras = d.google.registro.slice(desde).filter(r => /values:batchUpdate/.test(r.url));
    assert.ok(escrituras.length > 0 && escrituras.length < 10);
    assert.deepEqual(d.google.avisos.map(a => a.para).sort(), pedidos.sort());
    const filas = d.google.filas(d.hoja.id, d.PESTANA);
    const anotadas = [];
    for (const fila of filas.slice(1)) {
      filas[0].forEach((cabecera, i) => {
        if (cabecera.endsWith(" - entrada estado") && fila[i] === "Enviada") {
          anotadas.push(fila[filas[0].indexOf(cabecera.replace("entrada estado", "email UPV"))]);
        }
      });
    }
    assert.deepEqual(anotadas.sort(), pedidos);
    limpio(p);
  });
};
