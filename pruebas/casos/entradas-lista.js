"use strict";
// Muchas inscripciones, pero una sola lectura de cada grupo por actualización de la lista.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, grupos = 6) {
  const d = crearDelegacion({ grupos, latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.waitForSelector("#entradasLista .fila-persona");
  await p.evaluate(() => stopCollabPolling());
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  const reflejar = () => p.evaluate(rows => {
    adoptSheetRows(state.currentSheetTitle, rows);
    rebuildCurrentSheetGroupsModel();
    pintarEntradas();
  }, filas);
  const lista = p.locator("#entradasLista .fila-persona");
  return { p, lista, filas, reflejar };
}

module.exports = prueba => {
  prueba("el resumen y la búsqueda usan la misma lectura de cada grupo", async e => {
    const { p } = await preparar(e, 120);
    const veces = await p.evaluate(() => {
      const leer = buildTicketPeopleFromGroup, aprobados = gruposConEntradas().length;
      let lecturas = 0;
      try {
        buildTicketPeopleFromGroup = function (...args) { lecturas++; return leer(...args); };
        const recuentos = ["", "grupo", "nunca coincide"].map(q => {
          lecturas = 0;
          document.getElementById("entradasBuscar").value = q;
          pintarEntradas();
          return lecturas;
        });
        return { recuentos, aprobados };
      } finally { buildTicketPeopleFromGroup = leer; }
    });
    assert.ok(veces.aprobados > 60);
    assert.deepEqual(veces.recuentos, Array(3).fill(veces.aprobados));
    limpio(p);
  });

  prueba("una lectura idéntica no reescribe botones ni mueve el foco", async e => {
    const { p, lista } = await preparar(e);
    const resultado = await lista.nth(1).evaluate(li => {
      const boton = li.querySelector(".fila-mas");
      boton.focus();
      const mirar = new MutationObserver(() => {});
      mirar.observe(li.closest("section"), { subtree: true, childList: true, attributes: true, characterData: true });
      pintarEntradas();
      const cambios = mirar.takeRecords().length;
      mirar.disconnect();
      return { cambios, foco: document.activeElement === boton };
    });
    assert.deepEqual(resultado, { cambios: 0, foco: true });
    limpio(p);
  });

  prueba("corregir el último correo recupera la lista y mantiene la búsqueda", async e => {
    const { p, lista, filas, reflejar } = await preparar(e);
    const quien = await lista.nth(1).evaluate(li => li.persona);
    const columna = campo => filas[0].indexOf("Asistente " + quien.number + " - " + campo);
    const fila = filas[quien.sheetRow];
    fila[columna("nombre completo")] = "Inscripción de prueba";
    fila[columna("email UPV")] = "";
    await reflejar();
    await p.click("#entradasFiltroCorreo");
    await p.fill("#entradasBuscar", "prueba inscripcion");
    assert.equal(await lista.count(), 1);
    assert.ok(await lista.first().evaluate(li => li.classList.contains("sin-correo")));
    fila[columna("email UPV")] = quien.email;
    await reflejar();
    assert.equal(await p.inputValue("#entradasBuscar"), "prueba inscripcion");
    assert.ok(await p.isHidden("#entradasFiltroCorreo"));
    assert.equal(await p.getAttribute("#entradasFiltroCorreo", "aria-pressed"), "false");
    assert.equal(await lista.count(), 1);
    assert.equal(await lista.first().locator(".persona-detalle").textContent(), quien.email);
    assert.match(await lista.first().locator(".fila-mas").getAttribute("aria-label"), /Inscripción de prueba/);
    await p.fill("#entradasBuscar", "");
    assert.equal(await lista.count(), 23);
    limpio(p);
  });

  prueba("una dirección incorrecta no ofrece un envío imposible y conserva la descarga", async e => {
    const { p, lista, filas, reflejar } = await preparar(e);
    const fila = lista.nth(1);
    const quien = await fila.evaluate(li => li.persona);
    const columna = filas[0].indexOf("Asistente " + quien.number + " - email UPV");
    assert.ok(columna > 0);
    filas[quien.sheetRow][columna] = "sin dominio";
    await reflejar();
    assert.ok(await fila.evaluate(li => li.classList.contains("sin-correo")));
    await fila.locator(".fila-mas").click();
    const menu = p.locator('[role="menu"]:visible');
    assert.equal(await menu.getByText("Descargar en PDF").count(), 1);
    assert.equal(await menu.getByText(/Enviar/i).count(), 0);
    await p.keyboard.press("Escape");
    filas[quien.sheetRow][columna] = quien.email;
    await reflejar();
    await fila.locator(".fila-mas").click();
    assert.equal(await menu.getByText(/Enviar/i).count(), 1);
    limpio(p);
  });

  prueba("Enviar solo se habilita si hay algún correo válido en ese grupo o en la lista", async e => {
    const { p, filas, reflejar } = await preparar(e);
    const primera = await p.locator("#entradasLista .fila-persona").nth(1).evaluate(li => li.persona);
    const columna = filas[0].indexOf("Asistente " + primera.number + " - email UPV");
    const todas = p.locator("#entradasEnviarBtn"), grupos = p.locator("#entradasLista header button");
    const columnas = filas[0].flatMap((t, i) => /email UPV$/.test(t) ? [i] : []);
    assert.ok(columnas.length > 1 && columna > 0);
    for (const fila of filas.slice(1)) for (const col of columnas) if (fila[col]) fila[col] = "";
    await reflejar();
    assert.ok(await todas.isDisabled());
    assert.ok(await p.isEnabled("#entradasPdfBtn"));
    assert.ok(await grupos.count() >= 2);
    assert.equal(await grupos.evaluateAll(botones => botones.filter(b => !b.disabled).length), 0);
    filas[primera.sheetRow][columna] = primera.email;
    await reflejar();
    assert.ok(await todas.isEnabled());
    assert.equal(await grupos.evaluateAll(botones => botones.filter(b => !b.disabled).length), 1);
    await grupos.first().click();
    await p.waitForSelector("#envioModal.visible");
    assert.equal(await p.locator("#envioLista input:checked").count(), 1);
    assert.ok(await p.isEnabled("#envioConfirmarBtn"));
    await p.keyboard.press("Escape");
    limpio(p);
  });

  prueba("una fila visualmente idéntica conserva el nuevo documento al cambiar el orden de la hoja", async e => {
    const { p, lista, filas, reflejar } = await preparar(e);
    const quien = await lista.nth(1).evaluate(li => li.persona);
    const dni = filas[0].indexOf("Asistente " + quien.number + " - DNI");
    assert.ok(dni > 0);
    filas[quien.sheetRow][dni] = "00000000T";
    [filas[1], filas[2]] = [filas[2], filas[1]];
    await reflejar();
    await p.fill("#entradasBuscar", "00000000t");
    assert.equal(await lista.count(), 1);
    const revisada = await lista.first().evaluate(li => li.persona);
    assert.equal(revisada.name, quien.name);
    assert.equal(revisada.dni, "00000000T");
    assert.notEqual(revisada.sheetRow, quien.sheetRow);
    limpio(p);
  });

  prueba("el menú solo se cierra si se corrige la entrada que estaba abierta", async e => {
    const { p, lista, filas } = await preparar(e);
    const fila = lista.nth(1), opciones = fila.locator(".fila-mas");
    const quien = await fila.evaluate(li => li.persona);
    const otra = await lista.nth(2).evaluate(li => li.persona);
    const columna = persona => filas[0].indexOf("Asistente " + persona.number + " - email UPV");
    assert.ok(columna(quien) > 0 && columna(otra) > 0);
    const menu = p.locator('[role="menu"]:visible');
    await opciones.click();
    assert.equal(await menu.getByText(/Enviar/i).count(), 1);
    filas[otra.sheetRow][columna(otra)] = "otra@example.com";
    await p.evaluate(() => sincronizarHoja());
    assert.equal(await lista.nth(2).locator(".persona-detalle").textContent(), "otra@example.com");
    assert.equal(await menu.count(), 1);
    filas[quien.sheetRow][columna(quien)] = "corregido@example.com";
    await p.evaluate(() => sincronizarHoja());
    assert.equal(await fila.locator(".persona-detalle").textContent(), "corregido@example.com");
    assert.equal(await menu.count(), 0);
    assert.equal(await opciones.getAttribute("aria-expanded"), "false");
    assert.ok(await opciones.evaluate(b => b === document.activeElement));
    await opciones.click();
    await menu.getByText(/Enviar/i).click();
    await p.waitForSelector("#envioModal.visible");
    assert.equal(await p.locator("#envioLista li .persona-detalle").innerText(), "corregido@example.com");
    await p.keyboard.press("Escape");
    limpio(p);
  });

  prueba("al dejar de coincidir la fila no queda un menú de la persona anterior", async e => {
    const { p, lista, filas } = await preparar(e);
    const quien = await lista.nth(1).evaluate(li => li.persona);
    await p.fill("#entradasBuscar", quien.dni);
    assert.equal(await lista.count(), 1);
    await lista.first().locator(".fila-mas").click();
    const menu = p.locator('[role="menu"]:visible');
    assert.equal(await menu.count(), 1);
    filas.splice(quien.sheetRow, 1);
    await p.evaluate(() => sincronizarHoja());
    assert.equal(await lista.count(), 0);
    assert.equal(await menu.count(), 0);
    assert.equal(await p.inputValue("#entradasBuscar"), quien.dni);
    assert.ok(await p.evaluate(() => document.getElementById("sheetEntriesView").contains(document.activeElement)));
    limpio(p);
  });

  prueba("si se retira el último grupo, se cierran sus opciones y el foco sigue en Entradas", async e => {
    const { p, lista, filas } = await preparar(e);
    await lista.nth(1).locator(".fila-mas").click();
    const menu = p.locator('[role="menu"]:visible');
    assert.equal(await menu.count(), 1);
    filas.splice(1);
    await p.evaluate(() => sincronizarHoja());
    assert.equal(await lista.count(), 0);
    assert.equal(await menu.count(), 0);
    assert.ok(await p.evaluate(() => document.getElementById("sheetEntriesView").contains(document.activeElement)));
    limpio(p);
  });

  for (const [motivo, selector, destino] of [
    ["el grupo pierde el correo", "#entradasLista header button", "entradasFiltroFalta"],
    ["nadie tiene correo", "#entradasEnviarBtn", "entradasFiltroFalta"],
    ["ya no hay grupos admitidos", "#entradasEnviarBtn", "entradasVacia"]
  ]) prueba("el foco vuelve a la lista tras cerrar el envío si " + motivo, async e => {
    const { p, filas } = await preparar(e);
    const boton = p.locator(selector).first();
    await boton.focus();
    await p.keyboard.press("Enter");
    await p.waitForSelector("#envioModal.visible");
    await p.waitForFunction(() => document.activeElement?.id === "envioTitulo");
    const columnas = filas[0].flatMap((t, i) => /email UPV$/.test(t) ? [i] : []);
    const pago = filas[0].indexOf("Pago - estado");
    assert.ok(columnas.length && pago > 0);
    const grupo = await p.locator("#envioLista li").first().evaluate(li => li.persona.sheetRow);
    for (const fila of filas.slice(1)) {
      if (destino === "entradasVacia") fila[pago] = "Petición de grupo";
      else if (selector === "#entradasEnviarBtn" || fila === filas[grupo]) {
        for (const col of columnas) if (fila[col]) fila[col] = "";
      }
    }
    await p.evaluate(() => sincronizarHoja());
    assert.ok(await boton.isDisabled());
    await p.keyboard.press("Escape");
    await p.waitForSelector("#envioModal.visible", { state: "hidden" });
    assert.ok(await p.isVisible("#" + destino));
    assert.equal(await p.evaluate(() => document.activeElement.id), destino);
    limpio(p);
  });

  prueba("el dominio de una dirección larga se lee entero y se copia sin espacios", async e => {
    const { p, lista, filas, reflejar } = await preparar(e);
    const correo = ["equipo.actividades", "estudiantes.example"].join("@");
    const columna = filas[0].indexOf("Responsable - email UPV");
    assert.ok(columna > 0);
    filas[1][columna] = correo;
    await reflejar();
    await p.setViewportSize({ width: 320, height: 568 });
    await p.evaluate(() => document.fonts.ready);
    const comprobar = async detalle => {
      const datos = await detalle.evaluate(el => {
        const rango = document.createRange();
        rango.selectNodeContents(el);
        const texto = rango.toString();
        const final = el.lastChild;
        rango.setStart(final, final.textContent.indexOf("@"));
        return { texto, visible: el.innerText, dominio: rango.toString(),
          lineas: [...rango.getClientRects()].filter(r => r.width > 0).length,
          cabe: el.scrollWidth <= el.clientWidth + 1 };
      });
      assert.deepEqual(datos, { texto: correo, visible: correo, dominio: "@estudiantes.example", lineas: 1, cabe: true });
    };
    await comprobar(lista.first().locator(".persona-detalle"));
    await p.click("#entradasEnviarBtn");
    await p.waitForSelector("#envioModal.visible");
    await comprobar(p.locator("#envioLista li .persona-detalle").first());
    await p.keyboard.press("Escape");
    filas[1][columna] = "";
    await reflejar();
    assert.equal(await lista.first().locator(".persona-detalle").innerText(), "Sin correo");
    limpio(p);
  });
};
