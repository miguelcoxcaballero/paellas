"use strict";
// El resumen, las filas y la siguiente pulsación en Enviar tienen que coincidir.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, n = 1) {
  const d = crearDelegacion({ latencia: 4, cuotaLecturas: 60 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.evaluate(() => {
    stopCollabPolling();
    return emitirEntradas(gruposConEntradas().map(g => g.id));
  });
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const filas = p.locator("#envioLista li");
  const casilla = i => filas.nth(i).locator("input");
  for (let i = 0; i < n; i++) await casilla(i).check();
  const personas = await filas.evaluateAll(fs => fs.filter(f => f.querySelector("input").checked).map(f => f.persona));
  assert.equal(personas.length, n);
  const enviar = async () => {
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 30000 });
    return p.textContent("#envioEstado");
  };
  return { d, p, filas, personas, casilla, enviar };
}

const compartir = { si: /permissions/, metodo: "POST", veces: 1 };

module.exports = prueba => {
  for (const anterior of [false, true]) for (const trasGuardar of [false, true]) {
    const momento = trasGuardar ? "después" : "antes";
    prueba((anterior ? "reenvío" : "primer envío") + " sin confirmación " + momento + " de compartir no se repite al enviar el resto", async e => {
      const { d, p, filas, personas, casilla, enviar } = await preparar(e);
      if (anterior) {
        assert.match(await enviar(), /1 entrada enviada/);
        await casilla(0).check();
      }
      // La app no sabe si se compartió el PDF. Se perdió también la consulta de permisos.
      d.google.fallar({ ...compartir, cortar: true, trasGuardar, antes() {
        d.google.fallar({ si: /\/permissions\?/, metodo: "GET", veces: 2, estado: 403 });
      } });
      const resumen = await enviar();
      const avisos = () => d.google.avisos.filter(a => a.para === personas[0].email).length;
      assert.equal(avisos(), Number(anterior) + Number(trasGuardar));
      assert.doesNotMatch(resumen, /no ha salido|volver a intentarlo/i);
      const aviso = await filas.nth(0).locator(".envio-estado").innerText();
      if (anterior && trasGuardar) {
        // En la recuperación del enlace, el permiso nuevo se detecta como un cambio de acceso.
        assert.match(resumen, /reabre la lista/i);
        assert.match(aviso, /revisa el PDF en Drive/i);
        assert.equal(await casilla(0).isDisabled(), true);
      } else {
        assert.match(resumen, /1 sin confirmar/i);
        assert.match(resumen, /Drive/);
        assert.match(aviso, /sin confirmar/i);
      }
      assert.equal(await casilla(0).isChecked(), false);
      assert.equal(await p.isDisabled("#envioConfirmarBtn"), true);
      await casilla(1).check();
      assert.match(await enviar(), /1 entrada enviada/);
      assert.equal(avisos(), Number(anterior) + Number(trasGuardar));
      limpio(p);
    });
  }

  prueba("al verificar un aviso sin respuesta se bloquea el PDF con un acceso nuevo", async e => {
    const { d, p, filas, casilla, enviar } = await preparar(e);
    d.google.fallar({ ...compartir, cortar: true, trasGuardar: true, antes() {
      d.google.fallar({ si: /\/permissions\?/, metodo: "GET", veces: 1, antes() {
        const pdf = [...d.google.archivos.values()].find(f => f.mimeType === "application/pdf");
        pdf.permisosPropios.push({ id: "otro", type: "user", role: "reader", email: "otro@example.test" });
      } });
    } });
    const resumen = await enviar();
    assert.equal(d.google.avisos.length, 1);
    assert.match(resumen, /reabre la lista/i);
    assert.match(await filas.nth(0).locator(".envio-estado").innerText(), /revisa el PDF en Drive/i);
    assert.equal(await casilla(0).isDisabled(), true);
    assert.equal(await casilla(0).isChecked(), false);
    assert.equal(d.google.peticiones(/permissions/, "DELETE").length, 0);
    limpio(p);
  });

  prueba("una invitación rechazada sí queda seleccionada para repetir", async e => {
    const { d, p, casilla, enviar } = await preparar(e);
    d.google.fallar({ ...compartir, estado: 403 });
    assert.match(await enviar(), /1 no ha salido/);
    assert.equal(await casilla(0).isChecked(), true);
    assert.equal(d.google.avisos.length, 0);
    assert.match(await enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 1);
    limpio(p);
  });

  prueba("el resumen distingue los errores de las entradas que ni se han intentado", async e => {
    const { d, p, personas, casilla, enviar } = await preparar(e, 6);
    const hoja = d.google.filas(d.hoja.id, d.PESTANA);
    hoja[personas[1].sheetRow][personas[1].statusCol] = "Enviada";
    const fila = hoja[personas[2].sheetRow];
    const correo = fila.indexOf(personas[2].email);
    assert.ok(correo >= 0);
    fila[correo] = "cambio@example.test";
    d.google.tocar(d.hoja.id);
    d.google.fallar({ ...compartir, despues() {
      d.google.fallar({ ...compartir, estado: 403 });
      d.google.fallar({ ...compartir, estado: 429 });
      d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces: 1, estado: 403 });
    } });
    const resumen = await enviar();
    assert.deepEqual(d.google.avisos.map(a => a.para), [personas[0].email]);
    assert.match(resumen, /1 entrada enviada/);
    assert.match(resumen, /1 ya tenía entrada/);
    assert.match(resumen, /2 no han salido/);
    assert.match(resumen, /1 sin intentar/);
    assert.match(resumen, /1 por revisar/);
    assert.match(resumen, /reabre la lista/i);
    assert.match(resumen, /hoja/);
    for (let i = 0; i < 6; i++) assert.equal(await casilla(i).isChecked(), i > 2);
    assert.equal(await p.innerText("#envioConfirmarBtn"), "Enviar 3 entradas");
    limpio(p);
  });
};
