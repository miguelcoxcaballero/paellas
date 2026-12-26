"use strict";
const assert = require("assert");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, aviso, limpio } = require("../apoyo/pasos");

async function ajustes(e, d, quien = "ana") {
  const p = await e.persona(d.google, quien);
  await abrirGrupos(p, d);
  await irA(p, "settings");
  return p;
}
const enlaceQr = (p) => p.waitForFunction(() => { const q = document.querySelector(".inscripcion-qr"); return q && q.querySelector("svg:not(.ic)") && q.dataset.enlace; }).then((r) => r.jsonValue());

module.exports = (prueba) => {
  prueba("el código de la inscripción lleva al formulario y se lee de verdad", async (e) => {
    const d = crearDelegacion();
    const p = await ajustes(e, d);
    const enlace = await enlaceQr(p);
    assert.match(enlace, /^https:\/\/docs\.google\.com\/forms\//);
    const leido = await p.evaluate(async () => {
      await loadLocalLibrary("jsQR.js", "jsQR");
      const svg = document.querySelector(".inscripcion-qr svg:not(.ic)").cloneNode(true);
      svg.setAttribute("width", 400); svg.setAttribute("height", 400); svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = "data:image/svg+xml;utf8," + encodeURIComponent(svg.outerHTML); });
      const c = document.createElement("canvas"); c.width = c.height = 480;
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 480, 480); x.drawImage(img, 40, 40, 400, 400);
      return jsQR(x.getImageData(0, 0, 480, 480).data, 480, 480).data;
    });
    assert.strictEqual(leido, enlace);
    limpio(p);
  });

  prueba("una inscripción cerrada no enseña un código que no sirve, y se abre al copiar el enlace", async (e) => {
    const d = crearDelegacion();
    d.google.formularios.get(d.form.id).publishSettings.publishState = { isPublished: false, isAcceptingResponses: false };
    const p = await ajustes(e, d);
    await p.waitForSelector("text=/Cerrada/");
    assert.strictEqual(await p.locator(".inscripcion-qr svg:not(.ic)").count(), 0);
    await p.click("[data-hacer='copiar']");
    await enlaceQr(p);
    limpio(p);
  });

  prueba("cada ajuste enseña su valor: precio, nombre y quién tiene acceso", async (e) => {
    const d = crearDelegacion();
    const p = await ajustes(e, d);
    const valor = (titulo) => p.locator(".ajuste:has-text('" + titulo + "') .ajuste-valor");
    await p.waitForFunction(() => document.querySelectorAll(".ajuste-valor .avatar").length === 3);
    assert.match(await valor("Precio por persona").textContent(), /^12\s€$/);
    assert.strictEqual(await valor("Nombre").textContent(), d.primavera.name);
    limpio(p);
  });
};
