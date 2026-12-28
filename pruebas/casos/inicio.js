"use strict";
const assert = require("assert");
const { crearDelegacion } = require("../apoyo/datos");
const { limpio, abrirGrupos, hasta, aviso } = require("../apoyo/pasos");
const { pausa } = require("../apoyo/navegador");

const fila = (p, nombre) => p.locator("#paellasGrid .fila", { hasText: nombre });
const opcion = async (p, nombre, texto) => {
  await fila(p, nombre).locator(".fila-mas").click();
  await p.click(".item-action-menu button:has-text('" + texto + "')");
};
const verTexto = (p, nombre, regla) => p.waitForFunction(([n, r]) => {
  const f = Array.from(document.querySelectorAll("#paellasGrid .fila")).find((x) => x.textContent.includes(n));
  return f && new RegExp(r).test(f.textContent.replace(/\s+/g, " "));
}, [nombre, regla.source]);

module.exports = (prueba) => {
  prueba("cuenta quién ha pagado de verdad, lo recuerda y se entera de los cambios", async (e) => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana");
    await verTexto(p, "primavera", /13\/23/);
    await verTexto(p, "bienvenida", /13\/13/);
    const cab = d.google.filas(d.hoja.id, d.PESTANA)[0], n = d.google.filas(d.hoja.id, d.PESTANA).findIndex((f) => f[1] === "Paula Navarro Gisbert");
    d.google.filas(d.hoja.id, d.PESTANA)[n][cab.indexOf("Pago - estado")] = "Pagado";
    d.google.archivos.get(d.hoja.id).modifiedTime = new Date(Date.now() + 60000).toISOString();
    await p.evaluate(() => document.getElementById("profileRefreshBtn").click());
    await verTexto(p, "primavera", /17\/23/);
    // Al volver sin red, lo último que se vio sigue ahí.
    d.google.fallar({ si: /drive|sheets/, cortar: true });
    await p.reload();
    await verTexto(p, "primavera", /17\/23/);
    d.google.sinFallos();
    limpio(p);
  });
  prueba("si falla la lista se dice y no se vacía; al reintentar vuelve", async (e) => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana");
    d.google.fallar({ si: /drive\/v3\/files/, estado: 500 });
    await p.evaluate(() => document.getElementById("profileRefreshBtn").click());
    await p.waitForSelector(".aviso[data-tono='error'], .aviso.es-error, #avisos :text('No se')", { timeout: 15000 });
    assert.strictEqual(await p.locator("#paellasGrid .fila-abrir").count(), 3);
    d.google.sinFallos();
    await p.locator("#avisos button:has-text('Reintentar')").first().click();
    await verTexto(p, "primavera", /13\/23/);
    limpio(p);
  });
  prueba("con 40 paellas salen todas y no se pasa de las lecturas permitidas", async (e) => {
    const d = crearDelegacion();
    d.google.porPagina = 15;
    for (let i = 0; i < 37; i++) {
      const c = d.google.crearArchivo("ana", { name: "Paella antigua " + i, mimeType: "application/vnd.google-apps.folder", parents: [d.raiz.id], appProperties: { paellasType: "paella" }, modifiedTime: "2025-01-01T10:00:00.000Z" });
      d.google.crearHoja("ana", "Respuestas " + i, c.id, { "Respuestas de formulario 1": d.google.filas(d.hojaCerrada.id, d.PESTANA).map((f) => f.slice()) });
    }
    const p = await e.persona(d.google, "ana");
    await p.waitForFunction(() => document.querySelectorAll("#paellasGrid .fila-abrir").length === 40);
    await pausa(2500);
    const lecturas = d.google.peticiones(/sheets\.googleapis\.com/).length;
    assert.ok(lecturas <= 32, lecturas + " lecturas");
    limpio(p);
  });
  prueba("crear una paella: un nombre, quién la organiza y una sola carpeta aunque se pulse dos veces", async (e) => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana");
    const hechas = () => [...d.google.archivos.values()].filter((f) => f.name === "Paella de otoño");
    await p.click("#createPaellaBtn");
    await p.keyboard.type("Paella de otoño");
    await p.keyboard.press("Tab");
    await p.keyboard.type("bea@example.com, mal");
    await p.keyboard.press("Enter");
    await aviso(p, "«mal» no parece un correo.");
    assert.strictEqual(hechas().length, 0);
    await p.fill("#formularioCampos label:nth-child(2) input", "bea@example.com, bea@example.com ana@example.com");
    d.google.fallar({ si: /drive\/v3\/files\?/, metodo: "POST", trasGuardar: true, cortar: true, veces: 1 });
    await p.dblclick("#formularioConfirmarBtn").catch(() => {});
    await p.waitForSelector("#paellaHueco:not(.hidden) :text('inscripción')");
    assert.strictEqual(hechas().length, 1);
    assert.deepStrictEqual(hechas()[0].permisosPropios.map((x) => x.email + " " + x.role), ["ana@example.com owner", "bea@example.com writer"]);
    limpio(p);
  });
  prueba("cambiar el nombre y enviar a la papelera se ven al momento, se deshacen y vuelven atrás si fallan", async (e) => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana");
    await opcion(p, "fin de curso", "Cambiar el nombre");
    await p.keyboard.type("Paella de junio");
    await p.keyboard.press("Enter");
    await fila(p, "Paella de junio").waitFor();
    await hasta(() => d.google.archivos.get(d.vacia.id).name === "Paella de junio", "nombre en Drive");
    await opcion(p, "Paella de junio", "Enviar a la papelera");
    await p.click("#formularioConfirmarBtn");
    await fila(p, "Paella de junio").waitFor({ state: "detached" });
    await hasta(() => d.google.archivos.get(d.vacia.id).trashed, "en la papelera");
    await p.click("#avisos button:has-text('Deshacer')");
    await fila(p, "Paella de junio").waitFor();
    assert.ok(!d.google.archivos.get(d.vacia.id).trashed);
    d.google.fallar({ metodo: "PATCH", si: /drive\/v3\/files/, estado: 403 });
    await opcion(p, "Paella de junio", "Enviar a la papelera");
    await p.click("#formularioConfirmarBtn");
    await p.waitForFunction(() => /No se ha podido|permiso/.test(document.body.innerText));
    await p.keyboard.press("Escape");
    await fila(p, "Paella de junio").waitFor();
    d.google.sinFallos();
    limpio(p);
  });
  prueba("la papelera enseña lo borrado y lo recupera", async (e) => {
    const d = crearDelegacion();
    d.google.archivos.get(d.vacia.id).trashed = true;
    const p = await e.persona(d.google, "ana", { ancho: 390 });
    await p.click("#masBtn");
    await p.click(".item-action-menu button:has-text('Papelera')");
    await p.click("#driveTrashList button:has-text('Recuperar')");
    await hasta(() => !d.google.archivos.get(d.vacia.id).trashed, "recuperada en Drive");
    await p.goBack();
    await fila(p, "fin de curso").waitFor();
    limpio(p);
  });
  prueba("compartir: invita, cambia y quita el acceso; si falla se dice", async (e) => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana");
    const papel = (correo) => (d.google.archivos.get(d.primavera.id).permisosPropios.find((x) => x.email === correo) || {}).role;
    await opcion(p, "primavera", "Compartir");
    await p.waitForSelector("#sharePeopleList .acceso:has-text('Carles')");
    await p.fill("#shareEmailInput", "dani@example.com");
    d.google.fallar({ si: /permissions/, metodo: "POST", estado: 403, veces: 1 });
    await p.click("#shareConfirmBtn");
    await p.waitForFunction(() => document.getElementById("shareStatus").textContent.length > 10);
    assert.strictEqual(papel("dani@example.com"), undefined);
    assert.strictEqual(await p.inputValue("#shareEmailInput"), "dani@example.com");
    await p.click("#shareConfirmBtn");
    await p.waitForSelector("#sharePeopleList .acceso:has-text('Dani')");
    assert.strictEqual(papel("dani@example.com"), "writer");
    await p.selectOption("#sharePeopleList .acceso:has-text('Dani') select", "reader");
    await hasta(() => papel("dani@example.com") === "reader", "pasa a lector");
    await p.selectOption("#sharePeopleList .acceso:has-text('Dani') select", "");
    await hasta(() => !papel("dani@example.com"), "sin acceso");
    limpio(p);
  });
  prueba("el enlace a una paella sobrevive a la entrada y avisa a quien no tiene acceso", async (e) => {
    const d = crearDelegacion();
    const bea = await e.persona(d.google, "bea", { recordar: false, hash: "#paella=" + d.primavera.id });
    await bea.waitForSelector("#loginBtn:visible");
    await bea.click("#loginBtn");
    await bea.waitForSelector(".grupo-fila");
    const dani = await e.persona(d.google, "dani", { hash: "#paella=" + d.primavera.id, sinEsperar: true });
    await dani.waitForFunction(() => /no se puede abrir con dani@example.com/.test(document.body.innerText));
    limpio(bea, dani);
  });
  prueba("cada sección se queda al recargar y Atrás vuelve por donde se vino", async (e) => {
    const d = crearDelegacion();
    await Promise.all([["entradas", "entries"], ["puerta", "door"], ["ajustes", "settings"], ["historial", "history"], ["tabla", "table"], ["archivos", "files"], ["diseno", "design"]].map(async ([ver, vista]) => {
      const p = await e.persona(d.google, "ana", { hash: "#paella=" + d.primavera.id + "&ver=" + ver, sinEsperar: true });
      const ahi = () => p.waitForFunction((v) => state.spreadsheetViewMode === v && hojaLeida(), vista);
      await ahi(); await p.reload(); await ahi();
      assert.match(p.url(), new RegExp("ver=" + ver));
      limpio(p);
    }));
    const p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    await p.click("#viewTabs [data-view='settings']");
    await p.waitForURL(/ver=ajustes/);
    await p.click(".ajuste:has-text('Historial')");
    await p.waitForURL(/ver=historial/);
    await pausa(100);
    await p.goBack();
    await p.waitForFunction(() => state.spreadsheetViewMode === "settings");
    for (let i = 0; i < 4 && await p.locator("#paellasGrid").isHidden(); i++) { await p.goBack(); await pausa(300); }
    await p.waitForSelector("#paellasGrid .fila-abrir:visible");
    limpio(p);
  });
  prueba("arranca con lo que dejaron guardado versiones anteriores, aunque esté roto", async (e) => {
    const d = crearDelegacion();
    const restos = [
      { view: "editor", activeDocumentType: "spreadsheet", spreadsheetId: d.hoja.id, spreadsheetViewMode: "table", folderStack: [{ id: "root", name: "Mi unidad" }], activePaellaStack: [{ id: d.primavera.id, name: "x" }], activeDireccionStack: [], updatedAt: 1 },
      { ruta: "paella=" + d.primavera.id, updatedAt: 1 }, { ruta: 7 }, null, "texto"
    ];
    await Promise.all(restos.map(async (resto, i) => {
      const guion = "try { if (!localStorage.getItem('__restos')) { localStorage.setItem('__restos', '1'); localStorage.setItem('paellas-ui-session-v1', " + JSON.stringify(JSON.stringify(Object.assign({}, resto, resto && resto.updatedAt ? { updatedAt: Date.now() } : {}))) + "); localStorage.setItem('paellas-home-tab', 'direccion'); localStorage.setItem('paellas-inicio-v1', " + JSON.stringify(["{", "[]", "null", '{"hojas":{},"de":{},"paellas":[{}]}', '{"hojas":1}'][i]) + "); } } catch (_) {}";
      const p = await e.persona(d.google, "ana", { guion, sinEsperar: true });
      await p.waitForSelector("#paellasGrid .fila-abrir:has-text('" + d.primavera.name + "'):visible, .grupo-fila:visible");
      limpio(p);
    }));
  });

  // El control tiene que ocupar de verdad toda la fila: fuera de su caja, algunos navegadores pierden el toque.
  prueba("se abre pulsando en cualquier punto de la fila y los tres puntos van aparte", async (e) => {
    const d = crearDelegacion();
    for (const medidas of [{}, { ancho: 390, alto: 844, movil: true }]) {
      const p = await e.persona(d.google, "ana", medidas);
      await verTexto(p, "primavera", /13\/23/);
      assert.equal(await fila(p, "primavera").evaluate(r => { const b = r.getBoundingClientRect(); let fuera = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 9; j++) { const x = b.x + 2 + (b.width - 4) * i / 11, y = b.y + 2 + (b.height - 4) * j / 8, c = document.elementFromPoint(x, y)?.closest("button,a"), o = c && r.contains(c) && c.getBoundingClientRect(); if (!o || x < o.x || x > o.right || y < o.y || y > o.bottom) fuera++; } return fuera; }), 0);
      await fila(p, "primavera").locator(".fila-mas").click();
      await p.waitForSelector(".item-action-menu");
      limpio(p);
    }
  });

  prueba("con las flechas se ve qué opción del menú está activa, y con el ratón no aparece el contorno", async (e) => {
    const p = await e.persona(crearDelegacion().google, "ana");
    await verTexto(p, "primavera", /13\/23/);
    const mas = fila(p, "primavera").locator(".fila-mas");
    const marcadas = () => p.locator(".item-action-menu button").evaluateAll((bs) => bs.map((b) => { const c = getComputedStyle(b); return c.outlineStyle !== "none" && parseFloat(c.outlineWidth) >= 1; }));
    await mas.click();
    await p.waitForSelector(".item-action-menu");
    assert.ok(!(await marcadas()).includes(true));
    await mas.click();
    await p.waitForSelector(".item-action-menu", { state: "detached" });
    await mas.focus();
    await p.keyboard.press("Enter");
    await p.waitForSelector(".item-action-menu");
    for (const activa of [0, 1]) {
      assert.deepStrictEqual((await marcadas()).map((m, i) => m && i).filter((i) => i !== false), [activa]);
      await p.keyboard.press("ArrowDown");
    }
    limpio(p);
  });
};
