"use strict";
// La hoja se vuelve a leer sin cerrar la pantalla que estaba abierta.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, abrirFicha, aviso, irA, hasta, limpio } = require("../apoyo/pasos");

async function preparar(e, ancho = 390) {
  const d = crearDelegacion({ latencia: 4 });
  const p = await e.persona(d.google, "bea", { ancho, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.waitForSelector("#entradasLista .fila-persona");
  const permiso = d.primavera.permisosPropios.find(i => i.email === d.google.usuarios.get("bea").emailAddress);
  const editar = async (valor, actualizar = true) => {
    permiso.role = valor ? "writer" : "reader";
    d.google.tocar(d.hoja.id);
    if (!actualizar) return;
    await p.evaluate(() => reloadSpreadsheetTabs());
    assert.equal(await p.evaluate(() => state.canEdit), valor);
  };
  return { p, d, editar };
}

module.exports = prueba => {
  prueba("las opciones abiertas de una entrada siguen los permisos de la hoja", async e => {
    const { p, d, editar } = await preparar(e);
    const mas = p.locator("#entradasLista .fila-mas").nth(1);
    const enviar = p.locator('[role="menu"]:visible').getByText(/Enviar/i);
    await mas.click();
    assert.ok(await enviar.isVisible());
    await editar(false);
    assert.ok(await enviar.isHidden());
    assert.ok(await mas.evaluate(b => b === document.activeElement));
    await mas.click();
    assert.ok(await enviar.isHidden());
    assert.ok(await p.getByText("Descargar en PDF", { exact: true }).isVisible());
    await editar(true);
    await mas.click();
    assert.ok(await enviar.isVisible());
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  prueba("al perder edición se conserva el mensaje y la selección sin poder enviar", async e => {
    const { p, d, editar } = await preparar(e, 1280);
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista input").first().check();
    await p.fill("#envioMensaje", "Mensaje preparado");
    const confirmar = p.locator("#envioConfirmarBtn");
    await confirmar.focus();
    await editar(false);
    assert.ok(await confirmar.isDisabled());
    assert.ok(await p.evaluate(() => document.activeElement.id === "envioCancelBtn"));
    assert.match(await p.textContent("#envioEstado"), /permiso de edición/);
    await p.locator("#envioLista input").nth(1).check();
    assert.ok(await confirmar.isDisabled());
    await editar(true);
    assert.equal(await p.inputValue("#envioMensaje"), "Mensaje preparado");
    assert.equal(await p.locator("#envioLista input:checked").count(), 2);
    assert.ok(await confirmar.isEnabled());
    assert.equal(await p.textContent("#envioEstado"), "");
    await editar(false);
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => document.activeElement.id), "entradasFiltroFalta");
    assert.equal(d.google.avisos.length, 0);
    limpio(p);
  });

  prueba("si Drive avisa antes que la hoja se puede reintentar al recuperar edición", async e => {
    const { p, d, editar } = await preparar(e);
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista input").first().check();
    await p.fill("#envioMensaje", "Mensaje preparado");
    await editar(false, false);
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio?.sinEdicion && !envio.enviando);
    assert.ok(await p.isDisabled("#envioConfirmarBtn"));
    await editar(false);
    await editar(true);
    assert.ok(await p.isEnabled("#envioConfirmarBtn"));
    assert.doesNotMatch(await p.textContent("#envioEstado"), /acceso|permiso/);
    assert.equal(await p.inputValue("#envioMensaje"), "Mensaje preparado");
    assert.equal(await p.locator("#envioLista input:checked").count(), 1);
    assert.equal(d.google.avisos.length, 0);
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
    assert.equal(d.google.avisos.length, 1);
    limpio(p);
  });

  prueba("una tanda detenida al perder edición no se reanuda sola si vuelve el permiso", async e => {
    const { p, d, editar } = await preparar(e);
    await p.click("#entradasEnviarBtn");
    await p.click("#envioTodas");
    await p.locator("#envioLista input").first().check();
    let soltar;
    d.google.fallar({ si: /upload\/drive\/v3\/files/, metodo: "POST", veces: 1,
      despues: () => new Promise(ok => { soltar = ok; }) });
    try {
      await p.click("#envioConfirmarBtn");
      await hasta(() => soltar, "subiendo el primer PDF");
      await editar(false);
      await editar(true);
    } finally { soltar?.(); }
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
    assert.equal(d.google.avisos.length, 0);
    assert.ok(await p.locator("#envioLista input").first().isChecked());
    assert.ok(await p.isEnabled("#envioConfirmarBtn"));
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 24000 });
    assert.equal(d.google.avisos.length, 1);
    limpio(p);
  });

  prueba("el botón para reintentar un cambio en el diseño vuelve solo al recuperar edición", async e => {
    const { p, d, editar } = await preparar(e);
    await p.click("#entradasDisenoBtn");
    await p.waitForFunction(() => !document.getElementById("entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
    d.google.fallar({ si: /upload\/drive\/v3\/files/, metodo: "POST", estado: 403, veces: 1 });
    await p.fill("#entriesDesignSubtitle", "Borrador");
    const reintentar = p.locator("#entriesDesignRetryBtn");
    await reintentar.waitFor();
    assert.equal(await reintentar.textContent(), "Reintentar");
    await editar(false);
    assert.ok(await reintentar.isHidden());
    await editar(true);
    assert.ok(await reintentar.isVisible());
    assert.equal(await p.inputValue("#entriesDesignSubtitle"), "Borrador");
    await reintentar.click();
    await p.waitForFunction(() => !hasPendingTicketDesign());
    const archivo = [...d.google.archivos.values()].find(f => /json/.test(f.mimeType) && !f.trashed);
    assert.equal(JSON.parse(String(archivo.contenido)).subtitle, "Borrador");
    limpio(p);
  });

  prueba("el diseño pasa a lectura sin descargarlo otra vez al cambiar los permisos", async e => {
    const { p, d, editar } = await preparar(e);
    await p.click("#entradasDisenoBtn");
    await p.waitForFunction(() => !document.getElementById("entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
    const inicio = d.google.registro.length;
    const campos = p.locator("#disenoView input, #disenoView .diseno-logo button, #entriesDesignResetBtn");
    await p.focus("#entriesDesignSubtitle");
    await editar(false);
    assert.ok(await campos.evaluateAll(lista => lista.length > 4 && lista.every(b => b.disabled)));
    assert.ok(await p.isHidden("#entriesDesignResetBtn"));
    assert.ok(await p.evaluate(() => document.activeElement.id === "entriesDesignTestBtn"));
    await editar(true);
    assert.ok(await campos.evaluateAll(lista => lista.every(b => !b.disabled)));
    assert.ok(await p.isVisible("#entriesDesignResetBtn"));
    const otras = d.google.registro.slice(inicio).filter(r => /ticket-design|Archivos Entradas|upload\/drive/.test(decodeURIComponent(r.url)));
    assert.equal(otras.length, 0);
    limpio(p);
  });

  // Sin pedir la hoja entera: lo descubre la comprobación periódica del archivo.
  prueba("la sincronización aplica el permiso nuevo en Entradas y en Grupos", async e => {
    const { p, editar } = await preparar(e);
    const cambiar = async valor => {
      await editar(valor, false);
      await p.evaluate(() => { ultimaFicha = 0; });
      await p.waitForFunction(v => state.canEdit === v, valor, { timeout: 12000 });
    };
    const mas = p.locator("#entradasLista .fila-mas").nth(1);
    await mas.click();
    await cambiar(false);
    await aviso(p, "Ahora solo puedes ver esta hoja.");
    assert.equal(await p.locator('[role="menu"]:visible').count(), 0);
    assert.ok(await p.isHidden("#entradasEnviarBtn"));
    // Desde una entrada se abre un grupo al que sí se le puede enviar.
    await p.locator("#entradasLista .persona-fila").nth(1).click();
    await p.waitForSelector("#grupoPanel [data-panel='enviar']");
    assert.ok(await p.locator("#gruposNuevoBtn").evaluate(n => n.classList.contains("hidden")));
    assert.ok(await p.locator("#grupoPanel [data-panel='enviar']").isDisabled());
    await cambiar(true);
    await aviso(p, "Ya puedes editar esta hoja.");
    assert.ok(await p.locator("#grupoPanel [data-panel='enviar']").isEnabled());
    assert.ok(await p.locator("#grupoPanel").evaluate(n => n.classList.contains("editando")));
    limpio(p);
  });

  prueba("si se pierde la edición con algo sin guardar se dice qué no se ha guardado", async e => {
    const { p, d, editar } = await preparar(e);
    await irA(p, "groups");
    await abrirFicha(p, "Lucía");
    const antes = JSON.stringify(d.google.filas(d.hoja.id, d.PESTANA));
    d.google.fallar({ si: /values/, metodo: "POST", estado: 503, veces: 50 });
    d.google.fallar({ si: /values/, metodo: "PUT", estado: 503, veces: 50 });
    const campoTexto = p.locator("#grupoPanel [data-campo]:is(input, textarea):visible").first();
    await campoTexto.fill("Otro valor");
    await campoTexto.press("Tab");
    await p.waitForFunction(() => hasPendingChanges() && !guardadoEnCurso);
    await editar(false, false);
    await p.evaluate(() => { ultimaFicha = 0; });
    await p.waitForFunction(() => !state.canEdit && !hasPendingChanges(), null, { timeout: 30000 });
    await aviso(p, "No se ha guardado: «");
    assert.equal(JSON.stringify(d.google.filas(d.hoja.id, d.PESTANA)), antes);
    limpio(p);
  });
};
