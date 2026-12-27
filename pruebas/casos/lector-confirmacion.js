"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function puerta(e, cuenta = "ana") {
  const d = crearDelegacion();
  const p = await e.persona(d.google, cuenta, { ancho: 390, alto: 844 });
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
    if (campo === "dni") fila(a)[cab.indexOf("Responsable - DNI")] = "DOCUMENTO-DE-PRUEBA";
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

  // La persona puede cambiar entre el envío del movimiento y la lectura del recibo.
  for (const [campo, esperado] of [
    ["repetido", "Código repetido"], ["retirado", "Ya no está en la lista"],
    ["persona", "Puede entrar"], ["dni", "Puede entrar"], ["pago", "No ha pagado"]
  ]) prueba("el recibo obliga a revisar un cambio posterior al envío: " + campo, async e => {
    const { p, a, fila, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ despues: () => cambiar(campo) });
    await pulsar();
    assert.equal(await titulo(), esperado);
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
    assert.ok(registro()[1][5].endsWith(" anula " + registro()[0][5]));
    assert.equal(registro()[1][2], a.name);
    assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
    assert.ok(!fila(a)[a.scannedAtCol]);
    if (campo === "persona") assert.equal(await p.textContent("#lectorFichaDatos strong"), "Otra persona");
    if (campo === "pago") {
      // Si se vuelve a confirmar después de ver el aviso, el acceso sí es válido.
      await pulsar();
      assert.equal(await titulo(), "Dentro");
      assert.equal(registro().length, 3);
      assert.equal(fila(a)[a.statusCol], "HA ENTRADO");
    }
    limpio(p);
  });

  prueba("el recibo admite un cambio de orden y marca la fila correcta", async e => {
    const { a, p, celdas, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ despues: () => cambiar("orden") });
    await pulsar();
    assert.equal(await titulo(), "Dentro");
    assert.equal(registro().length, 1);
    const marcadas = celdas().filter(f => f[a.statusCol] === "HA ENTRADO");
    assert.equal(marcadas.length, 1);
    assert.equal(marcadas[0][a.codeCol], a.code);
    limpio(p);
  });

  prueba("el recibo no anula un segundo acceso que la otra puerta confirmó entretanto", async e => {
    const { a, d, p, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ despues: () => {
      cambiar("pago");
      corte({ antes: () => {
        const log = d.google.filas(d.hoja.id, "Registro de entradas");
        log.push([a.code, "12:04", a.name, "Otra puerta", "Anulada", "segunda anula " + registro()[0][5]]);
        log.push([a.code, "12:05", a.name, "Otra puerta", "Entra", "siguiente"]);
        d.google.tocar(d.hoja.id);
      } });
    } });
    await pulsar();
    assert.equal(await titulo(), "Ya ha entrado");
    assert.equal(await p.evaluate(c => buscarEnLector(lector, c)?.marca, a.code), "siguiente");
    assert.equal(registro().length, 4);
    assert.ok(registro()[3][5].endsWith(" anula " + registro()[0][5]));
    limpio(p);
  });

  for (const cerrar of [false, true]) prueba("el recibo recuperado tras un corte no da acceso a un nuevo titular" + (cerrar ? " al cerrar la ficha" : ""), async e => {
    const { p, a, d, fila, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ despues: () => {
      cambiar("persona");
      d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, cuerpo: { valueRanges: [] } });
    } });
    await pulsar();
    assert.equal(await titulo(), "Sin confirmar");
    assert.equal(registro().length, 1);
    if (cerrar) {
      await pulsar("Seguir");
      await p.evaluate(async () => { lector.leido -= 5000; await refrescarLector(); });
    } else {
      await pulsar("Confirmar");
      assert.equal(await titulo(), "Puede entrar");
      assert.equal(await p.textContent("#lectorFichaDatos strong"), "Otra persona");
    }
    assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
    assert.equal(await p.evaluate(c => buscarEnLector(lector, c).dentro, a.code), false);
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
    limpio(p);
  });

  prueba("el recibo del acceso rápido también comprueba el pago, incluso si se corta la respuesta", async e => {
    const { p, a, fila, registro, cambiar, corte, titulo } = await puerta(e);
    corte({ despues: () => {
      cambiar("pago");
      corte({ cortar: true, trasGuardar: true });
    } });
    await p.locator("#lectorLista .fila-persona .cobro").first().click();
    await p.waitForFunction(() => lector && !lector.ocupado && !lector.marcando.size);
    await p.evaluate(async () => { await lector.turno; });
    assert.equal(await titulo(), "No ha pagado");
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
    assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
    assert.equal(await p.locator("#lectorLista .es-hecho").count(), 0);
    limpio(p);
  });

  prueba("el recibo no cambia la fila ni duplica la corrección al perder su confirmación", async e => {
    const { p, a, d, fila, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ despues: () => {
      cambiar("persona");
      corte({ despues: () => {
        d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, cuerpo: { valueRanges: [] } });
      } });
    } });
    await pulsar();
    assert.equal(await titulo(), "Sin confirmar");
    assert.equal(registro().length, 2);
    const estado = fila(a)[a.statusCol];
    const antes = d.google.registro.length;
    await pulsar("Confirmar");
    assert.equal(await titulo(), "Puede entrar");
    assert.equal(registro().length, 2);
    assert.equal(fila(a)[a.statusCol], estado);
    assert.ok(!d.google.registro.slice(antes).some(r => r.metodo === "POST"));
    limpio(p);
  });

  prueba("el recibo deja intacta la entrada válida de la otra puerta cuando gana su turno", async e => {
    const { p, a, d, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e);
    await ficha();
    corte({ antes: () => {
      cambiar("pago");
      d.google.filas(d.hoja.id, "Registro de entradas").push([a.code, "12:04", a.name, "Otra puerta", "Entra", "anterior"]);
      d.google.tocar(d.hoja.id);
    } });
    await pulsar();
    assert.equal(await titulo(), "Ya ha entrado");
    assert.equal(await p.evaluate(c => buscarEnLector(lector, c)?.marca, a.code), "anterior");
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Entra"]);
    limpio(p);
  });

  for (const cambio of ["la misma persona", "otra persona", "otro orden", "otra puerta"])
    prueba("el recibo que llega en modo lectura se comprueba al recuperar edición con " + cambio, async e => {
      const { p, d, a, fila, celdas, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e, "bea");
      const permiso = d.primavera.permisosPropios.find(i => i.email === d.google.usuarios.get("bea").emailAddress);
      const actualizar = () => p.evaluate(async () => {
        lector.fichaLeida = 0;
        lector.leido -= 16000;
        await refrescarLector();
        clearTimeout(relojLector);
      });
      const escritos = () => d.google.registro.filter(r => r.metodo === "POST" && r.url.includes("spreadsheets/")).length;
      await ficha();
      corte({ despues: () => {
        d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, cuerpo: { valueRanges: [] } });
      } });
      await pulsar();
      assert.equal(await titulo(), "Sin confirmar");
      await pulsar("Seguir");
      assert.equal(registro().length, 1);
      const antes = escritos();
      permiso.role = "reader";
      await actualizar();
      assert.equal(await p.evaluate(() => lector.canEdit), false);
      if (cambio === "otra persona") cambiar("persona");
      if (cambio === "otro orden") cambiar("orden");
      if (cambio === "otra puerta") {
        d.google.filas(d.hoja.id, "Registro de entradas").push([a.clave, "11:00", "", "", "Anulada", "segunda anula " + registro()[0][5]]);
        d.google.tocar(d.hoja.id);
      }
      await actualizar();
      assert.equal(escritos(), antes, "en lectura no se modifica la hoja");
      permiso.role = "writer";
      await actualizar();
      assert.equal(await p.evaluate(() => lector.canEdit), true);
      const actual = celdas().find(f => f[a.codeCol] === a.code);
      if (cambio === "otra persona" || cambio === "otra puerta") {
        assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
        assert.notEqual(actual[a.statusCol], "HA ENTRADO");
      } else {
        assert.deepEqual(registro().map(f => f[4]), ["Entra"]);
        assert.equal(actual[a.statusCol], "HA ENTRADO");
        assert.equal(actual[a.scannedAtCol], registro()[0][1]);
        if (cambio === "otro orden") assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
      }
      const despues = escritos();
      await actualizar();
      assert.equal(escritos(), despues);
      limpio(p);
    });

  prueba("el recibo que llega en modo lectura tras cambiar el titular se corrige al recuperar edición", async e => {
    const { p, d, a, fila, registro, cambiar, corte, ficha, pulsar, titulo } = await puerta(e, "bea");
    const permiso = d.primavera.permisosPropios.find(i => i.email === d.google.usuarios.get("bea").emailAddress);
    await ficha();
    // Se recibe la marca, pero la lectura que la confirma ya viene sin edición.
    await p.evaluate(() => {
      const pedir = window.fetch;
      window.fetch = async (...args) => {
        const respuesta = await pedir(...args);
        if (String(args[0]).includes(":append")) {
          window.fetch = pedir;
          lector.fichaLeida = 0;
        }
        return respuesta;
      };
    });
    corte({ despues: () => { cambiar("persona"); permiso.role = "reader"; } });
    await pulsar();
    assert.equal(await titulo(), "Sin confirmar");
    assert.equal(await p.evaluate(() => lector.canEdit), false);
    assert.deepEqual(registro().map(f => f[4]), ["Entra"]);
    await pulsar("Seguir");
    permiso.role = "writer";
    await p.evaluate(async () => {
      lector.fichaLeida = 0;
      lector.leido -= 16000;
      await refrescarLector();
    });
    assert.equal(await p.evaluate(() => lector.canEdit), true);
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
    assert.ok(registro()[1][5].endsWith(" anula " + registro()[0][5]));
    assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
    assert.equal(await p.evaluate(c => buscarEnLector(lector, c).dentro, a.code), false);
    limpio(p);
  });
};
