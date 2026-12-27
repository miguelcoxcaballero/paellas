"use strict";
// Al salir de una hoja no debe quedar en la página nadie de sus listas, tampoco oculto.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, abrirFicha, limpio, deslizar } = require("../apoyo/pasos");
const LUCIA = "Lucía Ferrer Mas";

const quedan = p => p.evaluate(() => {
  const persona = /@example\.com|\b1000\d{4}[A-Z]|Ferrer|Soler Pina/;
  return [...document.querySelectorAll("body *")].filter(n =>
    !n.closest("#profileMenu, .profile-menu, script, style") &&
    persona.test([n.value, n.getAttribute("aria-label"), n.title, ...[...n.childNodes].filter(c => c.nodeType === 3).map(c => c.data)].join(" "))
  ).map(n => (n.closest("[id]") || n).id);
});

module.exports = prueba => {
  for (const ancho of [390, 1280]) {
    prueba("al volver a Inicio no queda ninguna persona de la hoja en la página (" + ancho + " px)", async e => {
      const d = crearDelegacion();
      const p = await e.persona(d.google, "ana", { ancho, alto: 844 });
      await abrirGrupos(p, d);
      await abrirFicha(p, LUCIA);
      assert.ok((await quedan(p)).length, "la comprobación ve a las personas");
      await p.evaluate(() => cerrarGrupo());
      for (const vista of ["entries", "door", "groups"]) await irA(p, vista);
      await p.evaluate(() => returnToDrive());
      await p.waitForFunction(() => !state.spreadsheetId);
      assert.deepEqual(await quedan(p), []);
      await abrirGrupos(p, d);
      await abrirFicha(p, LUCIA);
      assert.equal(await p.textContent("#grupoPanelTitulo"), LUCIA);
      await p.evaluate(() => cerrarGrupo());
      await irA(p, "entries");
      await p.waitForSelector("#entradasLista .fila-persona");
      limpio(p);
    });
  }

  prueba("el estado del pago se señala al abrir el grupo y nada más tocarlo", async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
    await abrirGrupos(p, d);
    await abrirFicha(p, LUCIA);
    const visto = () => p.evaluate(() => [...document.querySelectorAll(".es-pago label")].filter(l => getComputedStyle(l).fontWeight === "700" && getComputedStyle(l).display !== "none").map(l => l.querySelector("input").value));
    const elegido = () => p.evaluate(() => [...document.querySelectorAll("[name=grupoPago]")].filter(r => r.checked).map(r => r.value));
    assert.deepEqual(await visto(), await elegido());
    for (const estado of await p.evaluate(() => [GROUP_PAYMENT_STATUS_PARTIAL, GROUP_PAYMENT_STATUS_PENDING, GROUP_PAYMENT_STATUS_PAID])) {
      await p.evaluate(v => { [...document.getElementsByName("grupoPago")].find(r => r.value === v).click(); }, estado);
      if (estado === "Pagado") await deslizar(p);
      assert.deepEqual(await visto(), [estado]);
    }
    await p.waitForFunction(() => !hasPendingChanges());
    assert.deepEqual(await visto(), await elegido());
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector(".es-pago .elegida .ic")).color), "rgb(46, 154, 76)");
    limpio(p);
  });

  prueba("al cerrar Compartir vuelve el foco y no quedan correos ni nombres en la página", async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
    await abrirGrupos(p, d);
    await p.evaluate(() => location.hash = location.hash.replace(/ver=\w+/, "ver=ajustes"));
    const boton = p.locator(".ajuste:has-text('Compartir')");
    if (!await boton.isVisible()) await irA(p, "settings");
    await boton.click();
    await p.waitForSelector("#sharePeopleList .acceso");
    await p.fill("#shareEmailInput", "alguien@example.org");
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => !document.getElementById("sharePeopleList").childElementCount);
    assert.deepEqual(await p.evaluate(() => [document.getElementById("shareEmailInput").value, document.getElementById("shareModalTitle").textContent]), ["", "Compartir"]);
    assert.ok(await boton.evaluate(b => b === document.activeElement || b.contains(document.activeElement)));
    // Abrirlo de nuevo enseguida no se queda en blanco.
    await boton.click();
    await p.waitForSelector("#sharePeopleList .acceso");
    await p.evaluate(() => { closeShareModal(); openShareModal(); });
    await p.waitForSelector("#sharePeopleList .acceso");
    await p.waitForTimeout(400);
    assert.ok(await p.locator("#sharePeopleList .acceso").count() > 1);
    assert.match(await p.textContent("#shareModalTitle"), /«/);
    limpio(p);
  });
};
