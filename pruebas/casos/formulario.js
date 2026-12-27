"use strict";
/* El editor del formulario de inscripción. */
const assert = require("assert");
const { crearDelegacion } = require("../apoyo/datos");
const { pausa } = require("../apoyo/navegador");
const { guardado, aviso, limpio, hasta } = require("../apoyo/pasos");

async function editor(e, d, quien = "ana", opciones) {
  const p = await e.persona(d.google, quien, Object.assign({ hash: "#paella=" + d.primavera.id, sinEsperar: true }, opciones));
  await p.waitForSelector(".grupo-fila");
  await p.evaluate((id) => { openForm({ id, name: "Inscripción primavera" }); }, d.form.id);
  await p.waitForSelector("#formQuestionsList .pregunta");
  return p;
}
const form = (d) => d.google.formularios.get(d.form.id);
const titulos = (d) => form(d).items.map((i) => i.title);
const pregunta = (texto) => "#formQuestionsList .pregunta:not(.es-seccion):has(.pregunta-nombre:text-is('" + texto + "'))";
const abrir = (p, texto) => p.click(pregunta(texto) + " > .pregunta-fila");

module.exports = (prueba) => {
  prueba("cambiar una pregunta solo cambia esa, y se sigue escribiendo mientras se guarda", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d);
    const antes = JSON.parse(JSON.stringify(form(d).items));
    await abrir(p, "Responsable - DNI");
    const campo = p.locator(".pregunta.esta-abierta:not(.es-seccion) .pregunta-titulo");
    await campo.fill("DNI o NIE");
    d.google.latencia = 400;
    await p.waitForFunction(() => state.saveInFlight);
    await campo.press("End");
    await campo.pressSequentially(" del responsable", { delay: 60 });
    d.google.latencia = 25;
    await guardado(p);
    assert.strictEqual(await campo.inputValue(), "DNI o NIE del responsable");
    assert.ok(await campo.evaluate((n) => n === document.activeElement), "se ha perdido el sitio donde se escribía");
    const ahora = form(d).items;
    assert.strictEqual(ahora[3].title, "DNI o NIE del responsable");
    assert.strictEqual(ahora[3].questionItem.question.questionId, antes[3].questionItem.question.questionId);
    assert.deepStrictEqual(ahora.filter((_, i) => i !== 3), antes.filter((_, i) => i !== 3));
    limpio(p);
  });

  prueba("dos personas a la vez: no se pierde nada ni se repite ninguna pregunta", async (e) => {
    const d = crearDelegacion();
    const ana = await editor(e, d);
    const bea = await editor(e, d, "bea");
    const cuantas = form(d).items.length;
    await ana.click("#formAddQuestionBtn");
    await bea.click("#formAddQuestionBtn");
    await Promise.all([
      ana.locator(".esta-abierta:not(.es-seccion) .pregunta-titulo").fill("¿Alergias?"),
      bea.locator(".esta-abierta:not(.es-seccion) .pregunta-titulo").fill("¿Traéis mesa?")
    ]);
    await Promise.all([guardado(ana), guardado(bea)]);
    await hasta(() => titulos(d).includes("¿Alergias?") && titulos(d).includes("¿Traéis mesa?"));
    await pausa(1500);
    assert.strictEqual(form(d).items.length, cuantas + 2);
    await ana.waitForFunction(() => state.formItems.some((i) => i.title === "¿Traéis mesa?"), null, { timeout: 12000 });
    assert.strictEqual(form(d).items.length, cuantas + 2);
    limpio(ana, bea);
  });

  prueba("si se corta la red al guardar, la pregunta nueva no sale dos veces", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d);
    const cuantas = form(d).items.length;
    d.google.fallar({ si: /forms.*:batchUpdate/, metodo: "POST", cortar: true, trasGuardar: true, veces: 1 });
    await p.click("#formAddQuestionBtn");
    await p.locator(".esta-abierta:not(.es-seccion) .pregunta-titulo").fill("¿Alergias?");
    await p.waitForFunction(() => !hasPendingChanges() && !state.saveInFlight && state.formItems.every((i) => i.itemId), null, { timeout: 20000 });
    assert.strictEqual(titulos(d).filter((t) => t === "¿Alergias?").length, 1);
    assert.strictEqual(form(d).items.length, cuantas + 1);
  });

  prueba("más o menos personas por grupo no toca las demás preguntas", async (e) => {
    const d = crearDelegacion();
    const f = form(d);
    f.items.push(d.google.itemDe({ titulo: "¿Alergias?" }));
    const ids = new Map(f.items.map((i) => [i.title, i.itemId]));
    const p = await editor(e, d);
    const numero = p.locator("#formPersonasNumero");
    assert.strictEqual(await numero.textContent(), "8");
    await p.click("#formMasBtn");
    await p.click("#formMasBtn");
    await guardado(p);
    assert.strictEqual(await numero.textContent(), "10");
    let t = titulos(d);
    assert.strictEqual(t[t.indexOf("Asistente 08 - email UPV") + 1], "Asistente 09 - nombre completo");
    assert.ok(t.includes("Integrantes (9)") && t.includes("Asistente 10 - email UPV"));
    assert.strictEqual(t[t.length - 1], "¿Alergias?");
    f.items.forEach((i) => { if (ids.has(i.title)) assert.strictEqual(i.itemId, ids.get(i.title), i.title); });
    for (let i = 0; i < 3; i += 1) await p.click("#formMenosBtn");
    await guardado(p);
    t = titulos(d);
    assert.ok(!t.includes("Asistente 08 - DNI") && t.includes("Asistente 07 - DNI") && t.includes("¿Alergias?"));
    await p.click(".aviso button:has-text('Deshacer')");
    await p.waitForFunction(() => document.querySelector("#formPersonasNumero").textContent === "8");
    await guardado(p);
    assert.strictEqual(titulos(d).filter((x) => x === "Asistente 08 - DNI").length, 1);
    limpio(p);
  });

  prueba("tipos, opciones, obligatoria y eliminar", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d);
    await p.click("#formAddQuestionBtn");
    const dentro = p.locator(".pregunta.esta-abierta:not(.es-seccion)");
    await dentro.locator(".pregunta-titulo").fill("¿Qué traéis?");
    await dentro.locator("[data-tipo='checkbox']").click();
    const opciones = dentro.locator(".pregunta-opciones input");
    await opciones.nth(0).fill("Mesa");
    await opciones.nth(1).fill("Sillas");
    await opciones.nth(1).press("Enter");
    await p.keyboard.type("Leña");
    await dentro.locator("[data-hacer='obligatoria']").click();
    await guardado(p);
    const q = () => (form(d).items.find((i) => i.title === "¿Qué traéis?") || { questionItem: { question: {} } }).questionItem.question;
    assert.deepStrictEqual(q().choiceQuestion, { type: "CHECKBOX", options: [{ value: "Mesa" }, { value: "Sillas" }, { value: "Leña" }] });
    assert.strictEqual(q().required, true);
    await dentro.locator("[data-hacer='quitar']").nth(1).click();
    await guardado(p);
    assert.deepStrictEqual(q().choiceQuestion.options.map((o) => o.value), ["Mesa", "Leña"]);
    await dentro.locator("[data-hacer='eliminar']").click();
    await p.click("#formularioConfirmarBtn");
    await guardado(p);
    assert.ok(!titulos(d).includes("¿Qué traéis?"));
    limpio(p);
  });

  prueba("lo que esta web no sabe editar (fechas, desplegables, imágenes) se queda como está", async (e) => {
    const d = crearDelegacion();
    const f = form(d);
    const fecha = { itemId: "raro-1", title: "Fecha", questionItem: { question: { questionId: "q-raro-1", required: false, dateQuestion: { includeYear: true } } } };
    const imagen = { itemId: "raro-2", title: "Cartel", imageItem: { image: { altText: "cartel" } } };
    const lista = { itemId: "raro-3", title: "Turno", questionItem: { question: { questionId: "q-raro-3", required: false, choiceQuestion: { type: "DROP_DOWN", shuffle: true, options: [{ value: "Mañana" }, { value: "Tarde" }] } } } };
    f.items.unshift(imagen, fecha, lista);
    const p = await editor(e, d);
    await abrir(p, "Responsable - DNI");
    await p.locator(".esta-abierta:not(.es-seccion) .pregunta-titulo").fill("DNI o NIE");
    await guardado(p);
    await abrir(p, "Turno");
    await p.locator(".esta-abierta:not(.es-seccion) .pregunta-opciones input").nth(1).fill("Noche");
    await guardado(p);
    assert.deepStrictEqual(f.items.slice(0, 2).map((i) => [i.title, Object.keys(i).sort()]), [["Cartel", ["imageItem", "itemId", "title"]], ["Fecha", ["itemId", "questionItem", "title"]]]);
    assert.ok(f.items[1].questionItem.question.dateQuestion);
    assert.strictEqual(titulos(d)[6], "DNI o NIE");
    assert.deepStrictEqual(f.items[2].questionItem.question.choiceQuestion, { type: "DROP_DOWN", shuffle: true, options: [{ value: "Mañana" }, { value: "Noche" }] });
    limpio(p);
  });

  prueba("cambiar el nombre lo cambia en Drive y en lo que lee la gente", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d);
    await p.fill("#formTituloInput", "Paella de primavera: apúntate");
    await guardado(p);
    assert.strictEqual(form(d).info.title, "Paella de primavera: apúntate");
    assert.strictEqual(d.google.archivos.get(d.form.id).name, "Paella de primavera: apúntate");
    limpio(p);
  });

  prueba("respuestas con nombre, y separar y volver a unir la hoja", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d, "ana", { ancho: 390, alto: 800 });
    d.google.responderFormulario(d.form.id, { "Responsable - nombre completo": "vega ripoll sanz", "Asistente 02 - nombre completo": "Ona Prat Gil" }, "vega@example.com");
    await p.click(".barra-abajo [data-nav='form-responses']");
    const fila = p.locator("#formRespuestas .respuesta");
    await fila.first().waitFor({ timeout: 15000 });
    assert.match(await fila.first().locator("summary").textContent(), /Vega Ripoll Sanz/);
    await fila.first().locator("summary").click();
    assert.ok(await fila.first().locator("dd:has-text('Ona Prat Gil')").isVisible());
    await p.click(".barra-abajo [data-nav='form-settings']");
    await p.waitForSelector(".barra-abajo [data-nav='form-settings'][aria-current]");
    await p.click("#formPanelSettings [data-hacer='separar']");
    await p.click("#formularioConfirmarBtn");
    await p.waitForSelector("text=Sin hoja");
    assert.ok(!form(d).linkedSheetId);
    await p.click("#formPanelSettings [data-hacer='crear']");
    await p.dblclick("#formularioConfirmarBtn");
    await aviso(p, "/Las respuestas llegarán a/");
    assert.ok(form(d).linkedSheetId);
    assert.strictEqual([...d.google.archivos.values()].filter((a) => a.name === "Inscripción primavera (Respuestas)" && a.id !== d.hoja.id).length, 1);
    limpio(p);
  });

  prueba("quien solo puede mirar no ve nada que no pueda usar", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d, "carles");
    assert.strictEqual(await p.locator("#formAddQuestionBtn:visible, #formAddSectionBtn:visible, #formPersonas:visible, .pregunta-editor:visible").count(), 0);
    assert.ok(await p.isDisabled("#formTituloInput"));
    limpio(p);
  });

  const permiso = (d, valor) => {
    d.primavera.permisosPropios.find((i) => i.email === d.google.usuarios.get("bea").emailAddress).role = valor ? "writer" : "reader";
  };

  prueba("al perder la edición con la inscripción abierta se cierra, y al volver se guarda el borrador", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d, "bea");
    await abrir(p, "Responsable - DNI");
    assert.ok(await p.isEnabled("#formTituloInput"));
    permiso(d, false);
    await aviso(p, "Ahora solo puedes ver este formulario.");
    assert.ok(await p.isDisabled("#formTituloInput"));
    assert.strictEqual(await p.locator(".pregunta-editor:visible, #formAddQuestionBtn:visible").count(), 0);
    permiso(d, true);
    await aviso(p, "Ya puedes editar este formulario.");
    assert.ok(await p.isEnabled("#formTituloInput"));
    limpio(p);
  });

  prueba("si el permiso cambia justo antes de guardar no se escribe nada y el cambio no se pierde", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d, "bea");
    const antes = JSON.stringify(form(d)), nombre = d.google.archivos.get(d.form.id).name;
    await p.evaluate(() => stopCollabPolling());
    permiso(d, false);
    const escrituras = d.google.registro.length;
    await p.fill("#formTituloInput", "Inscripción de abril");
    await aviso(p, "Tus últimos cambios no se han guardado.");
    assert.strictEqual(JSON.stringify(form(d)), antes);
    assert.strictEqual(d.google.archivos.get(d.form.id).name, nombre);
    assert.ok(!d.google.registro.slice(escrituras).some((r) => /PATCH|POST|PUT/.test(r.metodo || r.method) && r.url.includes(d.form.id)));
    permiso(d, true);
    await p.evaluate(() => startCollabPolling());
    await hasta(() => d.google.archivos.get(d.form.id).name === "Inscripción de abril", "guardar al recuperar la edición", 20000);
    await guardado(p);
    limpio(p);
  });

  prueba("la respuesta atrasada de una inscripción no se pinta sobre otra", async (e) => {
    const d = crearDelegacion();
    const p = await editor(e, d);
    const otra = await p.evaluate(async (id) => {
      // La misma página pide una inscripción, y antes de que llegue ya se ha abierto otra.
      const leer = fetchFormDocumentMeta;
      let soltar;
      fetchFormDocumentMeta = async function (cual) {
        const meta = JSON.parse(JSON.stringify(await leer(id)));
        if (cual === "lenta") { await new Promise((ok) => { soltar = ok; }); return meta; }
        meta.form.items = meta.form.items.slice(0, 1);
        meta.file.name = "La segunda";
        meta.file.capabilities.canEdit = false;
        return meta;
      };
      const primera = openForm({ id: "lenta", name: "Lenta" });
      while (!soltar) await new Promise((ok) => setTimeout(ok, 20));
      await openForm({ id: "segunda", name: "La segunda" });
      stopCollabPolling();
      soltar();
      await primera;
      await new Promise((ok) => setTimeout(ok, 200));
      fetchFormDocumentMeta = leer;
      return { id: state.formId, preguntas: state.formItems.length, edita: state.canEdit };
    }, d.form.id);
    assert.deepStrictEqual(otra, { id: "segunda", preguntas: 1, edita: false });
    limpio(p);
  });
};
