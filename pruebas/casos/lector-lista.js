"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ grupos: 12, latencia: 4 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  await p.evaluate(() => clearTimeout(relojLector));
  return p;
}

module.exports = prueba => {
  for (const edita of [true, false]) prueba("al actualizar Puerta sin cambios se conserva el foco y no se reescriben los controles " +
    (edita ? "en edición" : "en lectura"), async e => {
    const p = await preparar(e);
    const r = await p.evaluate(edita => {
      const lista = lec("Lista");
      lector.canEdit = edita;
      pintarLector();
      const fila = lista.querySelector(".fila-persona");
      const boton = fila.firstElementChild;
      boton.focus();
      const mirar = new MutationObserver(() => {});
      mirar.observe(lista, { subtree: true, childList: true, attributes: true, characterData: true });
      // Una nueva lectura trae objetos nuevos, aunque la persona no haya cambiado.
      lector.gente = lector.gente.map(x => ({ ...x, pago: { ...x.pago }, phone: "00999111" }));
      pintarLector();
      const cambios = mirar.takeRecords().length;
      mirar.disconnect();
      return { cambios, foco: document.activeElement === boton, datos: fila.persona === lector.gente[0], desactivado: fila.lastElementChild.disabled };
    }, edita);
    assert.deepEqual(r, { cambios: 0, foco: true, datos: true, desactivado: !edita });
    await p.fill("#lectorBuscar", "00999111");
    assert.ok(await p.locator("#lectorLista .fila-persona").count());
    limpio(p);
  });

  prueba("marcar la entrada de una persona solo modifica los controles de su fila", async e => {
    const p = await preparar(e);
    const r = await p.evaluate(() => {
      const lista = lec("Lista"), fila = lista.querySelector(".fila-persona"), boton = fila.lastElementChild;
      const mirar = new MutationObserver(() => {});
      mirar.observe(lista, { subtree: true, childList: true, attributes: true, characterData: true });
      lector.marcando.add(fila.persona.clave);
      pintarLector();
      const ocupado = boton.matches('.en-marcha[aria-disabled="true"]');
      lector.marcando.delete(fila.persona.clave);
      pintarLector();
      const otras = mirar.takeRecords().filter(r => !fila.contains(r.target)).length;
      mirar.disconnect();
      return { ocupado, otras, libre: !boton.matches(".en-marcha, [aria-disabled]") };
    });
    assert.deepEqual(r, { ocupado: true, otras: 0, libre: true });
    limpio(p);
  });

  prueba("Puerta refleja pago, hora, documento, duplicado y permiso aunque se conserve el nombre", async e => {
    const p = await preparar(e);
    const r = await p.evaluate(() => {
      const fila = lec("Lista").querySelector(".fila-persona"), boton = fila.lastElementChild;
      const pago = fila.persona.pago;
      pago.status = GROUP_PAYMENT_STATUS_PARTIAL;
      pago.amount = "17";
      pintarLector();
      const deuda = boton.classList.contains("es-parcial") && fila.closest("section").querySelector("header .datos").textContent.includes("17");
      pago.status = GROUP_PAYMENT_STATUS_PAID;
      fila.persona.dni = "00000000T";
      fila.persona.repetido = true;
      pintarLector();
      const duplicada = boton.matches(".es-repetido:not(.es-parcial)") && boton.title === "Código repetido";
      const dni = fila.querySelector(".persona-detalle").textContent;
      Object.assign(fila.persona, { repetido: false, dentro: true, hora: "13:45" });
      pintarLector();
      const dentro = boton.matches(".es-hecho:not(.es-repetido)") && boton.title === "Ha entrado";
      const hora = fila.querySelector(".persona-estado").textContent;
      Object.assign(fila.persona, { dentro: false, hora: "" });
      lector.canEdit = false;
      pintarLector();
      const bloqueado = boton.disabled && !boton.classList.contains("es-hecho") && boton.title === "Sin entrar";
      lector.canEdit = true;
      pintarLector();
      return { deuda, duplicada, dni, dentro, hora, bloqueado, acceso: !boton.disabled && boton.title === "Dejar entrar" };
    });
    assert.deepEqual(r, { deuda: true, duplicada: true, dni: "00000000T", dentro: true, hora: "13:45", bloqueado: true, acceso: true });
    limpio(p);
  });
};
