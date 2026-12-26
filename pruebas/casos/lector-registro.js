"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function puerta(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  const lista = await p.evaluate(() => enTurnoLector(lector, async () => {
    await prepararUnaVez(lector);
    return lector.gente.map(({ clave, sheetRow, statusCol }) => ({ clave, sheetRow, statusCol }));
  }));
  return { p, d, lista, registro: d.google.filas(d.hoja.id, "Registro de entradas") };
}

module.exports = prueba => {
  prueba("una lectura de Puerta no recorre el registro completo por cada persona", async e => {
    const { p, d, lista, registro } = await puerta(e);
    lista.forEach(({ clave }, i) => registro.push([clave, "10:00", "", "", "Entra", "m" + i]));
    d.google.tocar(d.hoja.id);
    // Contar filas procesadas en lugar de medir segundos en un dispositivo concreto.
    const revisadas = await p.evaluate(() => enTurnoLector(lector, async () => {
      const N = PaellasNucleo, original = N.leerRegistro;
      let filas = 0;
      N.leerRegistro = (movimientos, codigo) => {
        filas += movimientos.length;
        return original(movimientos, codigo);
      };
      try {
        await leerLector(lector);
        pintarLector();
        return filas;
      } finally { N.leerRegistro = original; }
    }));
    assert.equal(await p.locator("#lectorLista .es-hecho.cobro").count(), lista.length);
    assert.ok(revisadas >= lista.length && revisadas <= registro.length, "Se han revisado " + revisadas + " filas para " + lista.length + " accesos");
    limpio(p);
  });

  prueba("las anulaciones, reentradas y marcas manuales se respetan al releer la hoja", async e => {
    const { p, d, lista, registro } = await puerta(e);
    const [a, b, c, f] = lista;
    const poner = (persona, estado, marca) => registro.push([" " + persona.clave.toLowerCase() + " ", "10:00", "", "", estado, marca]);
    const marcas = async () => {
      d.google.tocar(d.hoja.id);
      return p.evaluate(() => enTurnoLector(lector, async () => {
        await leerLector(lector);
        return lector.gente.slice(0, 4).map(q => q.dentro && (q.marca || "manual"));
      }));
    };
    for (const q of [a, c, f]) {
      assert.ok(q.statusCol >= 0);
      d.google.filas(d.hoja.id, d.PESTANA)[q.sheetRow][q.statusCol] = "HA ENTRADO";
    }
    poner(a, "Entra", "uno");
    poner(b, "Entra", "dos");
    poner(b, "Entra", "simultanea");
    poner(a, "Anulada", "tres");
    poner(f, "Anulada", "cuatro");
    registro.push([], ["", "", "", "", "Entra"]);
    assert.deepEqual(await marcas(), [false, "dos", "manual", false]);
    poner(b, "Anulada", "cinco");
    poner(a, "Entra", "seis");
    assert.deepEqual(await marcas(), ["seis", false, "manual", false]);
    limpio(p);
  });
};
