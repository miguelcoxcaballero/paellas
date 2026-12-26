"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390 });
  await abrirGrupos(p, d);
  await p.evaluate(() => window.paellasNav("entries"));
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const fila = p.locator("#envioLista li").first();
  await fila.locator("input").check();
  const email = await fila.evaluate(f => f.persona.email);
  const enviar = async () => {
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 20000 });
    return p.textContent("#envioEstado");
  };
  return { p, d, fila, email, enviar };
}
const pdfs = d => [...d.google.archivos.values()].filter(f => f.mimeType === "application/pdf" && !f.trashed);
const destinatarios = f => f.permisosPropios.filter(x => x.role === "reader").map(x => x.email);
const envio = { si: /permissions/, metodo: "POST", veces: 1 };

module.exports = prueba => {
  prueba("si Drive comparte y se corta la respuesta, se verifica el permiso sin repetir el aviso", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    d.google.fallar({ ...envio, cortar: true, trasGuardar: true });
    assert.match(await enviar(), /1 entrada enviada/);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email]);
    assert.deepEqual(destinatarios(pdfs(d)[0]), [email]);
    assert.equal(await fila.locator("input").isChecked(), false);
    limpio(p);
  });

  prueba("un corte antes de compartir no cuenta como envío y el reintento reutiliza el PDF", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    d.google.fallar({ ...envio, cortar: true });
    assert.match(await enviar(), /no ha salido|sin confirmar/i);
    assert.equal(d.google.avisos.length, 0);
    assert.equal(await fila.locator("input").isChecked(), true);
    assert.match(await enviar(), /1 entrada enviada/);
    assert.equal(pdfs(d).length, 1);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email]);
    limpio(p);
  });

  prueba("un reenvío fallido no deja sin acceso a la persona que ya tenía el PDF", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    assert.match(await enviar(), /1 entrada enviada/);
    const [primero] = pdfs(d);
    await fila.locator("input").check();
    d.google.fallar({ ...envio, estado: 500 });
    assert.match(await enviar(), /no ha salido|sin confirmar/i);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email]);
    assert.deepEqual(destinatarios(primero), [email]);
    await enviar();
    assert.deepEqual(d.google.avisos.map(a => a.para), [email, email]);
    assert.deepEqual(destinatarios(primero), [email]);
    assert.equal(pdfs(d).length, 1);
    limpio(p);
  });

  prueba("si se corta el reenvío justo al renovar el permiso, el enlace no queda roto", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    assert.match(await enviar(), /1 entrada enviada/);
    const [primero] = pdfs(d);
    await fila.locator("input").check();
    d.google.fallar({ si: /permissions\//, metodo: "DELETE", cortar: true, trasGuardar: true, veces: 1 });
    assert.match(await enviar(), /1 entrada enviada/);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email, email]);
    assert.deepEqual(destinatarios(primero), [email]);
    assert.equal(pdfs(d).length, 1);
    limpio(p);
  });

  prueba("un error al consultar permisos detiene el reenvío antes de actualizar el PDF", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    assert.match(await enviar(), /1 entrada enviada/);
    const [primero] = pdfs(d);
    const original = primero.contenido;
    await fila.locator("input").check();
    d.google.fallar({ si: new RegExp("/files/" + primero.id + "/permissions"), metodo: "GET", estado: 403, veces: 1 });
    assert.match(await enviar(), /no ha salido|sin confirmar/i);
    assert.equal(primero.contenido === original, true);
    assert.deepEqual(destinatarios(primero), [email]);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email]);
    limpio(p);
  });

  prueba("si Drive no llegó a retirar el permiso, el reenvío se detiene sin nuevo aviso", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    assert.match(await enviar(), /1 entrada enviada/);
    const [primero] = pdfs(d);
    await fila.locator("input").check();
    d.google.fallar({ si: /permissions\//, metodo: "DELETE", cortar: true, veces: 1 });
    assert.match(await enviar(), /no ha salido|sin confirmar/i);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email]);
    assert.deepEqual(destinatarios(primero), [email]);
    assert.equal(await fila.locator("input").isChecked(), true);
    assert.match(await enviar(), /1 entrada enviada/);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email, email]);
    assert.equal(pdfs(d).length, 1);
    limpio(p);
  });

  prueba("no se sobrescribe una entrada compartida con otra cuenta, aunque conserve el mismo código", async e => {
    const { p, d, email, enviar } = await preparar(e);
    assert.match(await enviar(), /1 entrada enviada/);
    const [previa] = pdfs(d);
    const version = previa.version, original = previa.contenido;
    const resultado = await p.evaluate(async ({ codigo, carpeta, correo }) => {
      const [muestra] = buildTicketPeopleFromGroup(currentSheetGroupsModel().groups[0]);
      const persona = { ...muestra, email: correo, code: codigo };
      const design = await disenoParaEntradas();
      try {
        await enviarEntrada(persona, design, carpeta, effectiveTicketEventName(design), "");
        return "";
      } catch (error) { return error.message; }
    }, { codigo: previa.appProperties.paellasEntrada, carpeta: previa.parents[0], correo: "otra-cuenta@example.com" });
    assert.match(resultado, /compartid|acceso|destinatario/i);
    assert.equal(previa.version, version);
    assert.equal(previa.contenido === original, true);
    assert.deepEqual(destinatarios(previa), [email]);
    assert.deepEqual(d.google.avisos.map(a => a.para), [email]);
    limpio(p);
  });

  prueba("una cuenta distinta en la segunda página de permisos también protege el PDF", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    assert.match(await enviar(), /1 entrada enviada/);
    const [primero] = pdfs(d);
    const original = primero.contenido;
    await fila.locator("input").check();
    const si = new RegExp("/files/" + primero.id + "/permissions");
    d.google.fallar({ si, metodo: "GET", veces: 1, cuerpo: {
      permissions: [{ id: "primera", role: "reader", type: "user", emailAddress: email }],
      nextPageToken: "pagina+2"
    } });
    d.google.fallar({ si, metodo: "GET", veces: 1, cuerpo: {
      permissions: [{ id: "segunda", role: "reader", type: "user", emailAddress: "otra-cuenta@example.com" }]
    } });
    assert.match(await enviar(), /no ha salido|sin confirmar/i);
    assert.ok(d.google.registro.some(r => si.test(r.url) && r.url.includes("pageToken=pagina+2")));
    assert.equal(primero.contenido === original, true);
    assert.deepEqual(destinatarios(primero), [email]);
    assert.equal(d.google.avisos.length, 1);
    limpio(p);
  });

  prueba("si hay dos PDF del mismo código se conservan ambos sin compartir ni reemplazar ninguno", async e => {
    const { p, d, email, fila, enviar } = await preparar(e);
    assert.match(await enviar(), /1 entrada enviada/);
    const [primero] = pdfs(d);
    const original = primero.contenido;
    await fila.locator("input").check();
    d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 1, cuerpo: {
      files: [{ id: primero.id }, { id: "otra-copia" }]
    } });
    assert.match(await enviar(), /no ha salido|sin confirmar/i);
    assert.equal(primero.contenido === original, true);
    assert.deepEqual(destinatarios(primero), [email]);
    assert.equal(d.google.avisos.length, 1);
    limpio(p);
  });
};
