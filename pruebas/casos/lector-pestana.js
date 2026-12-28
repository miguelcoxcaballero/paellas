"use strict";
// El título de una pestaña se puede cambiar desde Sheets con Puerta abierta.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function abrir(e, cero = false) {
  const d = crearDelegacion({ latencia: 4 });
  const hoja = d.google.hojas.get(d.hoja.id);
  const origen = d.google.pestana(d.hoja.id, d.PESTANA);
  if (cero) origen.sheetId = 0;
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForSelector("#lectorLista li");
  const impresas = await p.evaluate(async () => {
    clearTimeout(relojLector);
    await lector.turno;
    return lector.gente.filter(q => canEmitTicketsForPaymentStatus(q.pago.status)).map(q => q.code);
  });
  assert.equal(impresas.length, 23);
  const copia = () => {
    const otra = d.google.nuevaPestana(d.PESTANA, origen.filas);
    hoja.pestanas.unshift(otra);
    return otra;
  };
  const actualizar = caducada => p.evaluate(async renovar => {
    if (renovar) lector.fichaLeida = Date.now() - 61000;
    let fallo = "";
    try {
      await enTurnoLector(lector, () => leerLector(lector, { reintentos: 0 }));
      pintarLector();
    } catch (e) { fallo = e.message; }
    return { fallo, id: lector.pestana.sheetId, titulo: lector.title, filas: document.querySelectorAll("#lectorLista li").length,
      codigos: lector.gente.filter(q => canEmitTicketsForPaymentStatus(q.pago.status)).map(q => q.code) };
  }, caducada);
  return { d, p, hoja, origen, impresas, copia, actualizar };
}

module.exports = prueba => {
  for (const momento of ["antes del refresco", "al actualizar las pestañas", "al ocupar el nombre anterior"]) {
    prueba("Puerta sigue la misma pestaña " + momento, async e => {
      const t = await abrir(e, momento === "al ocupar el nombre anterior");
      t.origen.title = "Inscripciones d'enguany";
      const otra = momento === "al ocupar el nombre anterior" ? t.copia() : null;
      const intacta = otra && JSON.stringify(otra.filas);
      const estado = await t.actualizar(momento !== "antes del refresco");
      assert.equal(estado.fallo, "");
      assert.equal(estado.id, t.origen.sheetId);
      assert.equal(estado.titulo, t.origen.title);
      assert.deepEqual(estado.codigos, t.impresas);
      const fijados = await t.p.evaluate(async () => {
        await enTurnoLector(lector, () => prepararUnaVez(lector));
        return lector.gente.filter(q => q.guardado).map(q => q.code);
      });
      assert.deepEqual(fijados, t.impresas);
      if (otra) assert.equal(JSON.stringify(otra.filas), intacta);
      limpio(t.p);
    });
  }

  for (const cambio of ["orden", "orden y título", "sustitución", "sustitución y orden"]) {
    prueba("Puerta mantiene los QR anteriores entre lecturas tras un cambio de " + cambio, async e => {
      const t = await abrir(e);
      const antes = await t.p.evaluate(() => lector.gente.filter(q => canEmitTicketsForPaymentStatus(q.pago.status)));
      const a = antes[0].sheetRow;
      const b = antes.find(q => q.sheetRow !== a).sheetRow;
      const lista = t.origen.filas;
      if (cambio.includes("sustitución")) {
        lista[a][lista[0].indexOf("Responsable - DNI")] = "OTRO-IDENTIFICADOR";
      }
      if (cambio.includes("orden")) [lista[a], lista[b]] = [lista[b], lista[a]];
      if (cambio.includes("título")) t.origen.title = "Inscripciones";
      const cambiado = await t.actualizar(false);
      assert.equal(cambiado.fallo, "");
      const fijadas = await t.p.evaluate(async () => {
        await enTurnoLector(lector, () => prepararUnaVez(lector));
        return lector.gente.filter(q => q.guardado);
      });
      assert.equal(fijadas.length, antes.length);
      for (const persona of antes) {
        const ver = fijadas.find(q => q.code === persona.code);
        if (cambio.includes("sustitución") && persona.sheetRow === a && persona.role === "responsable") {
          assert.equal(ver, undefined);
          assert.ok(!cambiado.codigos.includes(persona.code));
        } else {
          assert.ok(ver);
          assert.equal(ver.dni, persona.dni);
          assert.equal(ver.email, persona.email);
          assert.ok(cambiado.codigos.includes(persona.code));
        }
      }
      limpio(t.p);
    });
  }

  prueba("Puerta no vuelve a pedir todas las pestañas al apuntar el paso de otra persona", async e => {
    const t = await abrir(e);
    const persona = await t.p.evaluate(async () => {
      await enTurnoLector(lector, () => prepararUnaVez(lector));
      return lector.gente[0];
    });
    const filas = t.origen.filas;
    filas[persona.sheetRow][persona.statusCol] = "HA ENTRADO";
    filas[persona.sheetRow][persona.scannedAtCol] = "11:30";
    const desde = t.d.google.registro.length;
    const estado = await t.actualizar(false);
    assert.equal(estado.fallo, "");
    const lecturas = t.d.google.registro.slice(desde).filter(r => r.metodo === "GET" && r.url.includes("/spreadsheets/"));
    assert.equal(lecturas.length, 1);
    assert.ok(lecturas[0].url.includes("values:batchGet"));
    const visto = await t.p.evaluate(() => lector.gente[0].status);
    assert.equal(visto, "HA ENTRADO");
    limpio(t.p);
  });

  for (const cambio of ["antes del refresco", "al renovar los nombres", "con otros pagos", "con la lista en blanco"]) {
    prueba("Puerta no toma otra lista que sustituye a la pestaña retirada " + cambio, async e => {
      const t = await abrir(e);
      t.hoja.pestanas.splice(t.hoja.pestanas.indexOf(t.origen), 1);
      const otra = t.copia();
      if (cambio === "antes del refresco") otra.filas.splice(1, 1);
      if (cambio === "con otros pagos") otra.filas[1][otra.filas[0].indexOf("Pago - estado")] = "Pendiente de pago";
      if (cambio === "con la lista en blanco") otra.filas.splice(0);
      const estado = await t.actualizar(cambio === "al renovar los nombres");
      assert.match(estado.fallo, /ya no está/);
      assert.equal(estado.filas, 0);
      assert.equal(estado.codigos.length, 0);
      assert.equal(t.d.google.registro.filter(r => r.metodo === "POST" && r.url.includes(":append")).length, 0);
      t.hoja.pestanas.splice(t.hoja.pestanas.indexOf(otra), 1, t.origen);
      const devuelta = await t.actualizar(false);
      assert.equal(devuelta.fallo, "");
      assert.deepEqual(devuelta.codigos, t.impresas);
      assert.ok(devuelta.filas > 0);
      limpio(t.p);
    });
  }
};
