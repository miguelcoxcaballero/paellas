"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function puerta(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForSelector("#lectorLista .fila-persona");
  const [a, b] = await p.evaluate(async () => {
    clearTimeout(relojLector);
    await enTurnoLector(lector, () => prepararUnaVez(lector));
    return lector.gente.slice(0, 2);
  });
  assert.ok(a.code && b.code && a.code !== b.code);
  const celdas = () => d.google.filas(d.hoja.id, d.PESTANA);
  const fila = persona => celdas()[persona.sheetRow];
  const registro = () => d.google.filas(d.hoja.id, "Registro de entradas").slice(1);
  assert.equal(fila(a)[a.codeCol], a.code);
  const cambiar = campo => {
    const cab = celdas()[0];
    if (campo === "repetido") fila(b)[b.codeCol] = a.code;
    if (campo === "retirado") fila(a)[a.codeCol] = "";
    if (campo === "persona") fila(a)[cab.indexOf("Responsable - nombre completo")] = "Otra persona";
    if (campo === "pago") fila(a)[cab.indexOf("Pago - estado")] = "Pendiente de pago";
    if (campo === "orden") {
      const filas = celdas();
      [filas[1], filas[2]] = [filas[2], filas[1]];
    }
    d.google.tocar(d.hoja.id);
  };
  const corte = regla => d.google.fallar({ si: /Registro de entradas.*append/, metodo: "POST", veces: 1, ...regla });
  const peticiones = () => d.google.registro.filter(r => r.metodo === "POST" && /Registro de entradas.*append/.test(r.url));
  const ficha = () => p.evaluate(c => alLeerQr(c), a.code);
  const pulsar = async (id = "Confirmar") => {
    await p.click("#lector" + id + "Btn");
    await p.waitForFunction(() => lector && !lector.ocupado);
    await p.evaluate(async () => { await lector.turno; });
  };
  const titulo = () => p.textContent("#lectorFichaTitulo");
  return { p, d, a, b, fila, celdas, registro, cambiar, corte, peticiones, ficha, pulsar, titulo };
}

module.exports = prueba => {
  for (const [campo, esperado] of [
    ["repetido", "Código repetido"], ["retirado", "Ya no está en la lista"],
    ["persona", "Puede entrar"], ["pago", "No ha pagado"]
  ]) prueba("no se repite una entrada sin revisar el cambio en la hoja tras un corte: " + campo, async e => {
    const { p, a, fila, registro, cambiar, corte, peticiones, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    assert.equal(await titulo(), "Puede entrar");
    corte({ estado: 503, antes: () => cambiar(campo) });
    await pulsar();
    assert.equal(peticiones().length, 1);
    assert.equal(registro().length, 0);
    assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
    assert.equal(await titulo(), esperado);
    if (campo === "persona") assert.equal(await p.textContent("#lectorFichaDatos strong"), "Otra persona");
    limpio(p);
  });

  prueba("si la hoja solo se ordenó se reintenta en la fila nueva y se anota una sola vez", async e => {
    const { p, a, celdas, registro, cambiar, corte, peticiones, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ estado: 503, antes: () => cambiar("orden") });
    await pulsar();
    assert.equal(peticiones().length, 2);
    assert.equal(registro().length, 1);
    assert.equal(await titulo(), "Dentro");
    const marcadas = celdas().filter(f => f[a.statusCol] === "HA ENTRADO");
    assert.equal(marcadas.length, 1);
    assert.equal(marcadas[0][a.codeCol], a.code);
    limpio(p);
  });

  prueba("no se vuelve a escribir una entrada si la otra puerta ya la ha confirmado", async e => {
    const { p, d, a, registro, corte, peticiones, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ estado: 503, antes: () => {
      d.google.filas(d.hoja.id, "Registro de entradas").push([a.code, "12:10", a.name, "Otra puerta", "Entra", "otro-puesto"]);
      d.google.tocar(d.hoja.id);
    } });
    await pulsar();
    assert.equal(peticiones().length, 1);
    assert.equal(registro().length, 1);
    assert.equal(await titulo(), "Ya ha entrado");
    limpio(p);
  });

  for (const corteAlAnular of [false, true]) prueba("al anular se comprueba que el código sigue asignado a la misma persona" + (corteAlAnular ? " tras un corte" : ""), async e => {
    const { p, registro, cambiar, corte, peticiones, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    await pulsar();
    await pulsar("Seguir");
    await ficha();
    await pulsar("Anular");
    assert.equal(await titulo(), "¿Anular esta entrada?");
    if (corteAlAnular) corte({ estado: 503, antes: () => cambiar("persona") });
    else cambiar("persona");
    await pulsar();
    assert.equal(peticiones().length, corteAlAnular ? 2 : 1);
    assert.equal(registro().length, 1);
    assert.equal(await titulo(), "No se ha anulado");
    limpio(p);
  });
};
