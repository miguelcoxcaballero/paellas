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

  for (const caso of ["sin edición", "corte", "se vuelve a cortar", "acceso posterior", "corregida en otra puerta"]) {
    prueba("si falla la rectificación del acceso se comprueba la marca original: " + caso, async e => {
      const { p, d, a, fila, cambiar, corte, ficha, pulsar, registro, titulo, peticiones } = await puerta(e, "bea");
      const permiso = d.primavera.permisosPropios.find(i => i.email === d.google.usuarios.get("bea").emailAddress);
      const lectorDentro = () => p.evaluate(c => buscarEnLector(lector, c).dentro, a.code);
      const refrescar = () => p.evaluate(async () => {
        lector.fichaLeida = 0;
        lector.leido -= 16000;
        await refrescarLector();
        clearTimeout(relojLector);
      });
      await ficha();
      corte({ despues: () => {
        cambiar("persona");
        if (caso === "sin edición") permiso.role = "reader";
        else corte({ veces: caso === "se vuelve a cortar" ? 4 : 2, estado: 503 });
      } });
      await pulsar();
      assert.deepEqual(registro().map(f => f[4]), ["Entra"]);
      const original = registro()[0][5];
      const intentos = peticiones().length;
      if (caso === "sin edición") {
        assert.equal(await p.evaluate(() => lector.canEdit), false);
        await refrescar();
        assert.equal(peticiones().length, intentos);
        permiso.role = "writer";
      } else {
        assert.equal(await titulo(), "Sin confirmar");
        await pulsar("Seguir");
      }
      if (caso === "acceso posterior" || caso === "corregida en otra puerta") {
        const filas = d.google.filas(d.hoja.id, "Registro de entradas");
        filas.push([a.clave, "11:00", "", "", "Anulada", "segunda anula " + original]);
        if (caso === "acceso posterior") filas.push([a.clave, "11:05", "", "", "Entra", "otro ingreso"]);
        d.google.tocar(d.hoja.id);
      }
      if (caso === "se vuelve a cortar") {
        await refrescar();
        assert.equal(registro().length, 1);
      }
      await refrescar();
      assert.equal(await p.evaluate(() => lector.canEdit), true);
      if (caso === "acceso posterior" || caso === "corregida en otra puerta") {
        assert.equal(peticiones().length, intentos);
        assert.equal(await lectorDentro(), caso === "acceso posterior");
      } else {
        assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
        assert.ok(registro()[1][5].endsWith(" anula " + original));
        assert.equal(await lectorDentro(), false);
      }
      assert.equal(await p.evaluate(() => lector.porConfirmar.size), 0);
      assert.notEqual(fila(a)[a.statusCol], "HA ENTRADO");
      const total = peticiones().length;
      await refrescar();
      assert.equal(peticiones().length, total);
      limpio(p);
    });
  }

  for (const acceso of ["consulta", "corte en la corrección", "sin edición al corregir"]) {
    prueba("la ficha y la lista no anuncian un acceso sin confirmar: " + acceso, async e => {
      const { p, d, a, cambiar, corte, ficha, pulsar, registro, titulo } = await puerta(e, "bea");
      const permiso = d.primavera.permisosPropios.find(i => i.email === d.google.usuarios.get("bea").emailAddress);
      const actualizar = () => p.evaluate(async () => {
        lector.fichaLeida = 0;
        lector.leido -= 16000;
        await refrescarLector();
        clearTimeout(relojLector);
      });
      const cuenta = () => p.locator("#lectorCuenta").textContent();
      const leidos = await cuenta();
      await ficha();
      corte({ despues: () => {
        cambiar("persona");
        if (acceso === "consulta") {
          d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, cuerpo: { valueRanges: [] } });
          permiso.role = "reader";
        } else if (acceso === "sin edición al corregir") permiso.role = "reader";
        else corte({ veces: 4, estado: 503 });
      } });
      await pulsar();
      if (acceso !== "sin edición al corregir") await pulsar("Seguir");
      await actualizar();
      assert.equal(registro().length, 1);
      const fila = p.locator("#lectorLista .fila-persona").filter({ hasText: "Otra persona" });
      assert.equal(await fila.locator(".es-hecho").count(), 0);
      assert.equal(await cuenta(), leidos);
      assert.match(await fila.locator(".cobro").getAttribute("aria-label"), /Sin confirmar/);
      if (acceso !== "sin edición al corregir") await fila.locator(".persona-fila").click();
      assert.equal(await titulo(), "Sin confirmar");
      assert.ok(!await p.isVisible("#lectorAnularBtn"));
      assert.ok(!await p.isVisible("#lectorConfirmarBtn"));
      assert.equal(await p.textContent("#lectorFichaDatos strong"), "Otra persona");
      permiso.role = "writer";
      await actualizar();
      assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
      assert.equal(await titulo(), "Puede entrar");
      assert.equal(await p.evaluate(c => buscarEnLector(lector, c).dentro, a.code), false);
      assert.match(await fila.locator(".cobro").getAttribute("aria-label"), /Dejar entrar/);
      limpio(p);
    });
  }

  for (const caso of ["anulación", "persona", "retirado", "repetido", "pago", "orden"]) {
    prueba("el nuevo acceso comprueba el recibo de la puerta tras cambiar la hoja: " + caso, async e => {
      const t = await puerta(e);
      await t.ficha();
      await t.pulsar();
      await t.pulsar("Seguir");
      await t.ficha();
      assert.equal(await t.titulo(), "Ya ha entrado");
      const primero = t.registro()[0].slice();
      t.corte({ despues: () => {
        if (caso === "anulación") {
          t.d.google.filas(t.d.hoja.id, "Registro de entradas").push(
            [primero[0], primero[1], primero[2], "Otra puerta", "Anulada", "segunda anula " + primero[5]]);
          t.d.google.tocar(t.d.hoja.id);
        } else t.cambiar(caso);
      } });
      await t.pulsar("OtraVez");
      assert.deepEqual(t.registro()[0], primero);
      assert.equal(t.registro().filter(f => f[4] === "Entra otra vez").length, 1);
      assert.equal(t.peticiones().length, 2);
      assert.equal(await t.titulo() === "Dentro", caso === "orden");
      assert.equal(await t.p.getAttribute("#lectorFicha", "data-tono") === "hecho", caso === "orden");
      limpio(t.p);
    });
  }

  for (const fallo of [false, true]) {
    for (const cambio of ["otra puerta", "mismo segundo", "pago"]) {
      prueba("no se repite el paso sin revisar el cambio: " + cambio + (fallo ? " tras un corte" : ""), async e => {
        const t = await puerta(e);
        const otroPase = marca => {
          t.d.google.filas(t.d.hoja.id, "Registro de entradas").push(
            [t.a.code, "12:02:13", t.a.name, "Otra puerta", "Entra otra vez", marca]);
          t.d.google.tocar(t.d.hoja.id);
        };
        await t.ficha();
        await t.pulsar();
        await t.pulsar("Seguir");
        if (cambio === "mismo segundo") {
          otroPase("anterior");
          await t.p.evaluate(() => enTurnoLector(lector, () => leerLector(lector)));
        }
        await t.ficha();
        if (cambio === "mismo segundo") assert.equal(await t.p.evaluate(() => lector.persona.otra), "12:02:13");
        assert.equal(await t.titulo(), "Ya ha entrado");
        const cambiar = () => cambio === "pago" ? t.cambiar("pago") : otroPase("nuevo");
        if (fallo) t.corte({ antes: cambiar, estado: 503 });
        else cambiar();
        await t.pulsar("OtraVez");
        assert.notEqual(await t.titulo(), "Dentro");
        assert.equal(t.peticiones().length, fallo ? 2 : 1);
        assert.equal(t.registro().filter(f => f[4] === "Entra otra vez").length,
          cambio === "pago" ? 0 : cambio === "mismo segundo" ? 2 : 1);
        limpio(t.p);
      });
    }
  }

  prueba("una segunda pasada que llega tarde no cambia la ficha de otra puerta", async e => {
    const t = await puerta(e);
    await t.ficha();
    await t.pulsar();
    await t.pulsar("Seguir");
    await t.ficha();
    const primera = t.registro()[0];
    t.corte({ despues: () => {
      // La otra puerta anula el primer acceso y vuelve a admitir a la persona
      // antes de que llegue a la hoja la repetición enviada desde esta puerta.
      const filas = t.d.google.filas(t.d.hoja.id, "Registro de entradas");
      const tardia = filas.pop();
      filas.push(
        [primera[0], "12:04", primera[2], "Otra puerta", "Anulada", "segunda anula " + primera[5]],
        [primera[0], "12:06", primera[2], "Otra puerta", "Entra", "tercera"],
        tardia
      );
      t.d.google.tocar(t.d.hoja.id);
    } });
    await t.pulsar("OtraVez");
    assert.notEqual(await t.titulo(), "Dentro");
    assert.equal(t.peticiones().length, 2);
    assert.deepEqual(t.registro().map(f => f[4]), ["Entra", "Anulada", "Entra", "Entra otra vez"]);
    const actual = await t.p.evaluate(c => buscarEnLector(lector, c), t.a.code);
    assert.equal(actual.marca, "tercera");
    assert.equal(actual.hora, "12:06");
    assert.equal(actual.otra, "");
    limpio(t.p);
  });

  for (const accion of ["Anular", "Deshacer", "Reintentar"]) {
    prueba("no se anula un acceso si hay un paso posterior sin revisar: " + accion, async e => {
      const t = await puerta(e);
      const otra = () => {
        t.d.google.filas(t.d.hoja.id, "Registro de entradas").push(
          [t.a.code, "12:02:13", t.a.name, "Otra puerta", "Entra otra vez", "otra"]);
        t.d.google.tocar(t.d.hoja.id);
      };
      if (accion === "Deshacer") {
        await t.p.locator("#lectorLista .cobro").first().click();
        const deshacer = t.p.locator(".aviso-accion:has-text('Deshacer')");
        await deshacer.waitFor();
        otra();
        await deshacer.click();
        await t.p.evaluate(async () => { await lector.turno; });
      } else {
        await t.ficha();
        await t.pulsar();
        await t.pulsar("Seguir");
        await t.ficha();
        await t.pulsar("Anular");
        if (accion === "Reintentar") t.corte({ antes: otra, estado: 503 });
        else otra();
        await t.pulsar();
        assert.equal(await t.titulo(), "No se ha anulado");
        await t.pulsar("Seguir");
      }
      assert.equal(t.peticiones().length, accion === "Reintentar" ? 2 : 1);
      assert.deepEqual(t.registro().map(f => f[4]), ["Entra", "Entra otra vez"]);
      // Se puede anular después de ver el último paso.
      await t.ficha();
      assert.equal(await t.titulo(), "Ya ha entrado");
      assert.match(await t.p.textContent("#lectorFichaDetalle"), /otra vez a las/);
      await t.pulsar("Anular");
      await t.pulsar();
      assert.equal(await t.titulo(), "Acceso anulado");
      assert.deepEqual(t.registro().map(f => f[4]), ["Entra", "Entra otra vez", "Anulada"]);
      limpio(t.p);
    });
  }

  for (const [cambio, esperado] of [
    ["persona", "El acceso ha cambiado"], ["dni", "El acceso ha cambiado"],
    ["retirado", "Ya no está en la lista"], ["repetido", "Código repetido"],
    ["orden", "Acceso anulado"]
  ]) for (const corte of [false, true]) {
    prueba("el recibo de anulación permite volver a entrar solo al mismo titular: " + cambio + (corte ? " tras un corte" : ""), async e => {
      const t = await puerta(e);
      await t.ficha();
      await t.pulsar();
      await t.pulsar("Seguir");
      await t.ficha();
      await t.pulsar("Anular");
      t.corte({ despues: () => {
        t.cambiar(cambio);
        if (corte) t.d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, cuerpo: { valueRanges: [] } });
      } });
      await t.pulsar();
      if (corte) {
        assert.equal(await t.titulo(), "Sin confirmar");
        await t.pulsar();
      }
      assert.equal(await t.titulo(), esperado);
      assert.equal(await t.p.isVisible("#lectorConfirmarBtn"), cambio === "orden");
      assert.deepEqual(t.registro().map(f => f[4]), ["Entra", "Anulada"]);
      assert.equal(t.peticiones().length, 2);
      if (cambio === "orden") {
        assert.equal(await t.p.textContent("#lectorFichaDatos strong"), t.a.name);
        await t.pulsar();
        assert.equal(await t.titulo(), "Dentro");
        assert.deepEqual(t.registro().map(f => f[4]), ["Entra", "Anulada", "Entra"]);
      } else {
        assert.equal(await t.p.locator("#lectorFichaDatos strong").count(), 0);
      }
      limpio(t.p);
    });
  }

  for (const cambio of ["persona", "dni"]) for (const momento of ["anulación", "recibo", "reintento"]) {
    prueba("un estado de Puerta no se escribe en la fila de otro titular: " + cambio + " durante " + momento, async e => {
      const t = await puerta(e);
      const escrituras = () => t.d.google.registro.filter(r => r.metodo === "POST" && /values:batchUpdate/.test(r.url)).length;
      const reemplazar = () => {
        t.cambiar(cambio);
        t.fila(t.a)[t.a.statusCol] = "Emitida";
        t.fila(t.a)[t.a.scannedAtCol] = "";
      };
      await t.ficha();
      if (momento === "reintento") t.corte({ despues: () => {
        t.d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces: 1, estado: 503 });
      } });
      await t.pulsar();
      assert.equal(await t.titulo(), "Dentro");
      await t.pulsar("Seguir");
      const antes = escrituras();
      if (momento === "reintento") {
        assert.equal(await t.p.evaluate(() => lector.porEscribir.size), 1);
        reemplazar();
        await t.p.evaluate(async () => { lector.leido = 0; await refrescarLector(); clearTimeout(relojLector); });
      } else {
        await t.ficha();
        await t.pulsar("Anular");
        t.corte({ despues: () => {
          reemplazar();
          if (momento === "recibo") t.d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, cuerpo: { valueRanges: [] } });
        } });
        await t.pulsar();
        if (momento === "recibo") {
          assert.equal(await t.titulo(), "Sin confirmar");
          await t.pulsar();
        }
      }
      assert.equal(await t.p.evaluate(() => lector.porEscribir.size), 0);
      assert.equal(escrituras(), antes);
      assert.equal(t.fila(t.a)[t.a.statusCol], "Emitida");
      assert.ok(!t.fila(t.a)[t.a.scannedAtCol]);
      limpio(t.p);
    });
  }

  for (const [cambio, esperado, puede] of [
    ["persona", "El acceso ha cambiado", false], ["dni", "El acceso ha cambiado", false],
    ["retirado", "Ya no está en la lista", false], ["repetido", "Código repetido", false],
    ["otra puerta", "Ya ha entrado", false], ["lectura", "Acceso anulado", false],
    ["pago", "Acceso anulado", true], ["orden", "Acceso anulado", true]
  ]) prueba("al terminar de anular, el recibo abierto se actualiza al cambiar " + cambio, async e => {
    const t = await puerta(e, "bea");
    const refrescar = () => t.p.evaluate(async () => {
      lector.fichaLeida = 0;
      lector.leido -= 16000;
      await refrescarLector();
      clearTimeout(relojLector);
    });
    await t.ficha();
    await t.pulsar();
    await t.pulsar("Seguir");
    await t.ficha();
    await t.pulsar("Anular");
    await t.pulsar();
    assert.equal(await t.titulo(), "Acceso anulado");
    assert.equal(await t.p.isVisible("#lectorConfirmarBtn"), true);
    const permiso = t.d.primavera.permisosPropios.find(i => i.email === t.d.google.usuarios.get("bea").emailAddress);
    if (cambio === "lectura") permiso.role = "reader";
    else if (cambio === "otra puerta") {
      t.d.google.filas(t.d.hoja.id, "Registro de entradas").push(
        [t.a.code, "12:02:13", t.a.name, "Otra puerta", "Entra", "otro-paso"]);
      t.d.google.tocar(t.d.hoja.id);
    } else t.cambiar(cambio);
    await refrescar();
    assert.equal(await t.titulo(), esperado);
    assert.equal(await t.p.isVisible("#lectorConfirmarBtn"), puede);
    assert.equal(t.peticiones().length, 2);
    if (cambio === "pago") assert.match(await t.p.textContent("#lectorFichaDetalle"), /No ha pagado/);
    if (cambio === "lectura") {
      permiso.role = "writer";
      await refrescar();
      assert.equal(await t.titulo(), "Acceso anulado");
      assert.equal(await t.p.isVisible("#lectorConfirmarBtn"), true);
    }
    if (cambio === "orden" || cambio === "lectura") {
      await t.pulsar();
      assert.equal(await t.titulo(), "Dentro");
      assert.deepEqual(t.registro().map(f => f[4]), ["Entra", "Anulada", "Entra"]);
    }
    limpio(t.p);
  });

  for (const cambio of ["persona", "dni", "repetido", "retirado", "pago", "orden"]) {
    prueba("al terminar de anular, Deshacer comprueba el acceso tras cambiar " + cambio, async e => {
      const t = await puerta(e);
      await t.p.locator("#lectorLista .cobro").first().click();
      const deshacer = t.p.locator(".aviso-accion:has-text('Deshacer')");
      await deshacer.waitFor();
      t.corte({ despues: () => t.cambiar(cambio) });
      await deshacer.click();
      await t.p.waitForFunction(() => document.querySelector("#avisos .aviso p") && !document.querySelector("#avisos .aviso-accion"));
      await t.p.evaluate(async () => { await lector.turno; });
      const texto = await t.p.textContent("#avisos .aviso p");
      if (cambio === "orden") assert.equal(texto, t.a.name + " puede volver a entrar.");
      else assert.equal(texto, "Acceso anulado.");
      assert.deepEqual(t.registro().map(f => f[4]), ["Entra", "Anulada"]);
      assert.equal(t.peticiones().length, 2);
      limpio(t.p);
    });
  }

  for (const [cambio, aviso] of [["repetido", "Código repetido"], ["retirado", "Ya no está en la lista"]]) {
    for (const repetir of [false, true]) prueba("Comprobar explica qué pasó con el código " + cambio + (repetir ? " al repetir" : " al entrar"), async e => {
      const t = await puerta(e);
      await t.ficha();
      if (repetir) {
        await t.pulsar();
        await t.pulsar("Seguir");
        await t.ficha();
      }
      t.corte({ despues: () => {
        t.cambiar(cambio);
        t.d.google.fallar({ si: /values:batchGet/, metodo: "GET", veces: 1, cuerpo: { valueRanges: [] } });
      } });
      await t.pulsar(repetir ? "OtraVez" : "Confirmar");
      assert.equal(await t.titulo(), "Sin confirmar");
      await t.pulsar();
      assert.equal(await t.p.isVisible("#lectorFicha"), true);
      assert.equal(await t.titulo(), aviso);
      assert.equal(await t.p.locator("#lectorFichaDatos strong").count(), 0);
      assert.equal(await t.p.isVisible("#lectorConfirmarBtn"), false);
      assert.equal(await t.p.isVisible("#lectorOtraVezBtn"), false);
      assert.equal(await t.p.isVisible("#lectorAnularBtn"), false);
      assert.equal(await t.p.textContent("#lectorSeguirBtn"), "Cerrar");
      assert.deepEqual(t.registro().map(f => f[4]), repetir ? ["Entra", "Entra otra vez"] : ["Entra", "Anulada"]);
      await t.pulsar("Seguir");
      assert.equal(await t.p.isVisible("#lectorFicha"), false);
      limpio(t.p);
    });
  }
};
