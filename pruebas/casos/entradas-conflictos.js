"use strict";
// La segunda pantalla sigue abierta cuando otra cuenta guarda un cambio en el mismo sitio.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ latencia: 4 });
  const carpeta = d.google.crearArchivo("ana", { name: "Archivos Entradas", parents: [d.primavera.id], mimeType: "application/vnd.google-apps.folder" });
  const archivo = d.google.crearArchivo("ana", { name: "ticket-design.json", parents: [carpeta.id], mimeType: "application/json",
    contenido: JSON.stringify({ eventName: "Primavera", subtitle: "Junto al lago" }) });
  async function abrir(usuario, ancho) {
    const p = await e.persona(d.google, usuario, { ancho, alto: 820 });
    await abrirGrupos(p, d);
    await irA(p, "entries");
    await p.click("#entradasDisenoBtn");
    await p.waitForFunction(() => document.querySelector("#entriesDesignEventName").value === "Primavera");
    return p;
  }
  const [a, b] = await Promise.all([abrir("ana", 390), abrir("bea", 1280)]);
  const guardar = async (p, valor, campo = "EventName") => {
    await p.fill("#entriesDesign" + campo, valor);
    await terminar(p);
  };
  return { a, b, d, archivo, guardar, leido: () => JSON.parse(String(archivo.contenido)) };
}

async function terminar(p) {
  await p.waitForFunction(() => {
    const s = state.ticketDesignSession;
    return s && !s.guardado && !s.lecturasLogo.some(Boolean);
  });
}

async function revisar(p) {
  const boton = p.locator("#entriesDesignRetryBtn");
  assert.ok(await boton.isVisible(), "debe conservar la edición y ofrecer revisarla");
  await boton.click();
  await p.waitForSelector("#appDialogModal.visible");
  await p.locator("#appDialogCard").evaluate(el => Promise.allSettled(el.getAnimations().map(animacion => animacion.finished)));
}

module.exports = prueba => {
  for (const propio of [true, false]) {
    prueba("ante dos títulos se puede escoger " + (propio ? "el propio" : "el de Drive") + " sin perder el nuevo pie", async e => {
      const t = await preparar(e);
      await t.guardar(t.b, "En los jardines");
      const antes = t.archivo.version;
      await t.guardar(t.a, "La comida");
      assert.equal(t.leido().eventName, "En los jardines");
      assert.equal(t.archivo.version, antes);
      await t.guardar(t.a, "La comida del curso");
      await t.guardar(t.a, "Trae tu vaso", "FooterText");
      assert.equal(t.archivo.version, antes);
      await revisar(t.a);
      const dialogo = await t.a.innerText("#appDialogModal");
      assert.match(dialogo, /En los jardines/);
      assert.match(dialogo, /La comida del curso/);
      await t.a.click(propio ? "#appDialogConfirmBtn" : "#appDialogSecondaryBtn");
      await terminar(t.a);
      const ganador = propio ? "La comida del curso" : "En los jardines";
      assert.equal(t.leido().eventName, ganador);
      assert.equal(t.leido().footerText, "Trae tu vaso");
      assert.equal(t.leido().subtitle, "Junto al lago");
      assert.equal(await t.a.inputValue("#entriesDesignEventName"), ganador);
      assert.equal(await t.a.evaluate(() => document.activeElement.id), "entriesDesignEventName");
      assert.equal(await t.a.evaluate(() => hasPendingTicketDesign()), false);
      limpio(t.a, t.b);
    });
  }

  prueba("cerrar la revisión no escribe nada y la decisión solo vale para la versión revisada", async e => {
    const t = await preparar(e);
    await t.guardar(t.b, "Concierto");
    await t.guardar(t.a, "La comida");
    assert.equal(t.leido().eventName, "Concierto");
    await revisar(t.a);
    await t.a.click("#appDialogCloseBtn");
    assert.equal(t.leido().eventName, "Concierto");
    assert.equal(await t.a.inputValue("#entriesDesignEventName"), "La comida");
    await revisar(t.a);
    await t.guardar(t.b, "Comida de la escuela");
    const antes = t.archivo.version;
    await t.a.click("#appDialogConfirmBtn");
    await terminar(t.a);
    assert.equal(t.archivo.version, antes);
    assert.equal(await t.a.inputValue("#entriesDesignEventName"), "La comida");
    await revisar(t.a);
    assert.match(await t.a.innerText("#appDialogModal"), /Comida de la escuela/);
    await t.a.click("#appDialogSecondaryBtn");
    await terminar(t.a);
    assert.equal(t.archivo.version, antes, "escoger el de Drive no necesita volver a escribir el archivo");
    assert.equal(await t.a.inputValue("#entriesDesignEventName"), "Comida de la escuela");
    assert.equal(await t.a.evaluate(() => hasPendingTicketDesign()), false);
    limpio(t.a, t.b);
  });

  prueba("la elección de un logo no afecta a los demás huecos", async e => {
    const t = await preparar(e);
    const cargar = async (p, i, color) => {
      const base64 = await p.evaluate(color => {
        const c = document.createElement("canvas"), ctx = c.getContext("2d");
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, c.width, c.height);
        return c.toDataURL().split(",")[1];
      }, color);
      await p.setInputFiles("#entriesLogoInput" + i, { name: "logo.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") });
      await terminar(p);
    };
    await cargar(t.b, 0, "red");
    const primero = t.leido().logos[0];
    await cargar(t.a, 0, "blue");
    assert.equal(t.leido().logos[0], primero);
    await cargar(t.a, 1, "green");
    await revisar(t.a);
    assert.equal(await t.a.locator("#appDialogModal img").count(), 2);
    await t.a.click("#appDialogSecondaryBtn");
    await terminar(t.a);
    assert.equal(t.leido().logos[0], primero);
    assert.match(t.leido().logos[1], /^data:image/);
    assert.notEqual(t.leido().logos[1], primero);
    assert.equal(t.leido().logos[2], "");
    limpio(t.a, t.b);
  });

  prueba("Enter permite comparar sin aceptar y Escape vuelve a Revisar con el borrador intacto", async e => {
    const t = await preparar(e);
    await t.guardar(t.b, "En los jardines");
    await t.guardar(t.a, "Merienda");
    const antes = t.archivo.version;
    await t.a.focus("#entriesDesignRetryBtn");
    await t.a.keyboard.down("Enter");
    await t.a.waitForSelector("#appDialogModal .ediciones-entrada:focus");
    await t.a.keyboard.down("Enter");
    await t.a.keyboard.up("Enter");
    assert.ok(await t.a.isVisible("#appDialogModal.visible"));
    await t.a.keyboard.press("Escape");
    await t.a.waitForSelector("#entriesDesignRetryBtn:focus");
    assert.equal(t.archivo.version, antes);
    assert.equal(await t.a.inputValue("#entriesDesignEventName"), "Merienda");
    await irA(t.a, "groups");
    assert.ok(!await t.a.isVisible("#entriesDesignRetryBtn"));
    await irA(t.a, "entries");
    await t.a.click("#entradasDisenoBtn");
    await revisar(t.a);
    await t.a.click("#appDialogConfirmBtn");
    await terminar(t.a);
    assert.equal(t.leido().eventName, "Merienda");
    limpio(t.a, t.b);
  });

  prueba("se puede escoger sin tapar controles al girar y con varios campos largos", async e => {
    const t = await preparar(e);
    await t.guardar(t.b, "Primavera".repeat(6));
    await t.guardar(t.b, "Jardines".repeat(7), "Subtitle");
    await t.guardar(t.b, "Inscripción".repeat(7), "FooterText");
    await t.guardar(t.b, "#234567", "HeaderColor");
    await t.guardar(t.a, "Fin de curso");
    await t.guardar(t.a, "Zona verde", "Subtitle");
    await t.guardar(t.a, "Trae tu vaso", "FooterText");
    await t.guardar(t.a, "#336699", "HeaderColor");
    await revisar(t.a);
    for (const [width, height] of [[320, 568], [568, 320], [390, 844], [1920, 1080], [2560, 1440], [3840, 2160]]) {
      await t.a.setViewportSize({ width, height });
      await t.a.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
      const estado = await t.a.locator("#appDialogCard").evaluate(c => {
        const panel = c.querySelector(".modal-form");
        panel.scrollTop = panel.scrollHeight;
        const ver = ["#appDialogSecondaryBtn", "#appDialogConfirmBtn"].every(s => {
          const b = c.querySelector(s), r = b.getBoundingClientRect();
          return r.height >= 44 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
        return [ver, c.scrollWidth <= c.clientWidth, panel.querySelector(".ediciones-entrada").getBoundingClientRect().bottom <= panel.getBoundingClientRect().bottom + 1];
      });
      assert.deepEqual(estado, [true, true, true], width + " × " + height);
    }
    await t.a.click("#appDialogSecondaryBtn");
    await terminar(t.a);
    assert.equal(t.leido().headerColor, "#234567");
    assert.equal(await t.a.inputValue("#entriesDesignHeaderColor"), "#234567");
    limpio(t.a, t.b);
  });

  prueba("si se retira el archivo durante la revisión, elegir Drive no crea un diseño con el borrador", async e => {
    const t = await preparar(e);
    await t.guardar(t.b, "En los jardines");
    await t.guardar(t.a, "Merienda");
    await revisar(t.a);
    t.archivo.trashed = true;
    const inicio = t.d.google.registro.length;
    await t.a.click("#appDialogSecondaryBtn");
    await terminar(t.a);
    assert.ok(!t.d.google.registro.slice(inicio).some(r => /upload/.test(r.url)));
    assert.ok(t.archivo.trashed);
    assert.ok(await t.a.isVisible("#entriesDesignRetryBtn"));
    assert.equal(await t.a.inputValue("#entriesDesignEventName"), "Merienda");
    limpio(t.a, t.b);
  });

  prueba("una decisión pendiente no envía una entrada con el título sin resolver", async e => {
    const t = await preparar(e);
    await t.guardar(t.b, "En los jardines");
    await t.guardar(t.a, "Merienda");
    await irA(t.a, "groups");
    await irA(t.a, "entries");
    await t.a.click("#entradasEnviarBtn");
    await t.a.click("#envioTodas");
    await t.a.locator("#envioLista li input").first().check();
    const inicio = t.d.google.registro.length;
    await t.a.click("#envioConfirmarBtn");
    await t.a.waitForFunction(() => envio && !envio.enviando, null, { timeout: 20000 });
    assert.equal(t.d.google.avisos.length, 0);
    assert.match(await t.a.innerText("#envioEstado"), /elige la versión/i);
    assert.equal(t.d.google.registro.slice(inicio).filter(r => r.metodo !== "GET").length, 0);
    assert.equal(t.leido().eventName, "En los jardines");
    assert.ok(await t.a.evaluate(() => hasPendingTicketDesign()));
    limpio(t.a, t.b);
  });

  prueba("una decisión pendiente no genera códigos para un PDF que no se va a descargar", async e => {
    const t = await preparar(e);
    await t.guardar(t.b, "En los jardines");
    await t.guardar(t.a, "Merienda");
    await irA(t.a, "groups");
    await irA(t.a, "entries");
    const inicio = t.d.google.registro.length;
    await t.a.click("#entradasPdfBtn");
    await t.a.getByText(/elige la versión/i).first().waitFor({ timeout: 5000 });
    assert.equal(t.d.google.registro.slice(inicio).filter(r => r.metodo !== "GET").length, 0);
    assert.ok(await t.a.evaluate(() => hasPendingTicketDesign()));
    limpio(t.a, t.b);
  });

  prueba("un mismo título o cambios en campos distintos no piden decidir", async e => {
    const t = await preparar(e);
    await t.guardar(t.a, "Taller");
    await t.guardar(t.b, "Taller");
    await t.guardar(t.b, "En la escuela", "Subtitle");
    await t.guardar(t.a, "Entrada personal", "FooterText");
    assert.equal(t.leido().subtitle, "En la escuela");
    assert.equal(t.leido().footerText, "Entrada personal");
    for (const p of [t.a, t.b]) assert.equal(await p.evaluate(() => hasPendingTicketDesign()), false);
    limpio(t.a, t.b);
  });
};
