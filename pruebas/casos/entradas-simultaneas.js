"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, grupo, guardado, limpio } = require("../apoyo/pasos");

async function preparar(e, d, quien) {
  const p = await e.persona(d.google, quien, { ancho: 390 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const fila = p.locator("#envioLista li").first();
  const casilla = fila.locator("input");
  await casilla.check();
  const info = await fila.evaluate(f => f.persona);
  const enviar = async () => {
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 20000 });
    await guardado(p);
    return p.textContent("#envioEstado");
  };
  return { p, fila, info, casilla, enviar };
}
const situacion = "Responsable - entrada estado";
function cambiar(d, info, campo, valor) {
  const filas = d.google.filas(d.hoja.id, d.PESTANA);
  const col = filas[0].indexOf(campo);
  assert.ok(col >= 0);
  filas[info.sheetRow][col] = valor;
  d.google.tocar(d.hoja.id);
}
const pdfs = d => [...d.google.archivos.values()].filter(f => f.mimeType === "application/pdf" && !f.trashed);

module.exports = prueba => {
  prueba("una lista abierta en otro dispositivo no reenvía por accidente una entrada ya enviada", async e => {
    const d = crearDelegacion();
    const [a, b] = await Promise.all(["ana", "bea"].map(quien => preparar(e, d, quien)));
    assert.match(await a.enviar(), /1 entrada enviada/);
    assert.equal(grupo(d, a.info.name)[situacion], "Enviada");
    const version = pdfs(d)[0].version;
    const estado = await b.enviar();
    assert.equal(d.google.avisos.length, 1);
    assert.equal(pdfs(d)[0].version, version);
    assert.match(estado, /ya/i);
    assert.equal(await b.casilla.isChecked(), false);
    await b.casilla.check();
    assert.match(await b.enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 2);
    assert.equal(pdfs(d).length, 1);
    limpio(a.p, b.p);
  });

  prueba("si ya ha entrado al confirmar, no se envía la entrada que estaba marcada", async e => {
    const d = crearDelegacion();
    const { p, casilla, fila, info, enviar } = await preparar(e, d, "ana");
    await p.evaluate(({ groupId, key }) => emitirEntradas([groupId], x => x.key === key), info);
    cambiar(d, info, situacion, "HA ENTRADO");
    await enviar();
    assert.equal(d.google.avisos.length, 0);
    assert.equal(pdfs(d).length, 0);
    assert.equal(await casilla.isChecked(), false);
    assert.match(await fila.locator(".envio-estado").textContent(), /ha entrado/i);
    assert.equal(grupo(d, info.name)[situacion], "HA ENTRADO");
    limpio(p);
  });

  prueba("un acceso registrado mientras Google comparte el PDF no vuelve a Enviada", async e => {
    const d = crearDelegacion();
    const { p, info, enviar } = await preparar(e, d, "ana");
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => cambiar(d, info, situacion, "HA ENTRADO") });
    assert.match(await enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "HA ENTRADO");
    limpio(p);
  });

  for (const [estado, caso] of [
    [429, "entrada registrada"], [429, "cambio de fila"], [429, "otro titular"],
    [401, "entrada registrada"], [401, "cambio de fila"], [401, "código retirado"],
    [429, "código repetido"], [429, "todos los códigos retirados"], [429, "dos esperas"], [429, "misma fila"]
  ]) prueba("reintento de anotación tras " + estado + " con " + caso, async e => {
    const d = crearDelegacion();
    const { p, info, enviar } = await preparar(e, d, "ana");
    const veces = caso === "dos esperas" ? 2 : 1;
    const revisar = ["otro titular", "código retirado", "código repetido", "todos los códigos retirados"].includes(caso);
    let rechazo = 0, otra, filaAjena;
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => {
      d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces, estado, antes: () => {
        rechazo++;
        const filas = d.google.filas(d.hoja.id, d.PESTANA);
        const i = info.sheetRow;
        if (caso === "entrada registrada") cambiar(d, info, situacion, "HA ENTRADO");
        if (caso === "cambio de fila") {
          const j = i === 1 ? 2 : 1;
          otra = [...filas[j]];
          filaAjena = i;
          [filas[i], filas[j]] = [filas[j], filas[i]];
          d.google.tocar(d.hoja.id);
        }
        if (caso === "otro titular") cambiar(d, info, "Responsable - email UPV", "suplente@example.test");
        const codigo = "Responsable - entrada codigo";
        if (caso === "código retirado") cambiar(d, info, codigo, "");
        if (caso === "código repetido") {
          const j = i === 1 ? 2 : 1;
          cambiar(d, { sheetRow: j }, codigo, filas[i][filas[0].indexOf(codigo)]);
          otra = [...filas[j]];
          filaAjena = j;
        }
        if (caso === "todos los códigos retirados") {
          filas[0].forEach((nombre, col) => {
            if (nombre.endsWith("entrada codigo")) for (const f of filas.slice(1)) f[col] = "";
          });
          d.google.tocar(d.hoja.id);
        }
      } });
    } });
    const resumen = await enviar();
    assert.equal(rechazo, veces);
    assert.equal(d.google.avisos.length, 1);
    assert.match(resumen, /1 entrada enviada/);
    if (otra) assert.deepEqual(d.google.filas(d.hoja.id, d.PESTANA)[filaAjena], otra);
    if (revisar) assert.match(resumen, /hoja/);
    else assert.doesNotMatch(resumen, /no se pudo confirmar/i);
    const esperado = revisar ? "Emitida" : "Enviada";
    assert.equal(grupo(d, info.name)[situacion], caso === "entrada registrada" ? "HA ENTRADO" : esperado);
    limpio(p);
  });
  prueba("una respuesta perdida al anotar se comprueba sin volver a compartir el archivo", async e => {
    const d = crearDelegacion();
    const { p, info, enviar } = await preparar(e, d, "ana");
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => {
      d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", veces: 1, cortar: true, trasGuardar: true });
    } });
    assert.match(await enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "Enviada");
    assert.equal(d.google.registro.filter(x => x.estado === -1).length, 1);
    limpio(p);
  });

  prueba("si no se puede anotar, se distingue el correo enviado de la anotación pendiente", async e => {
    const d = crearDelegacion();
    const { p, info, casilla, enviar } = await preparar(e, d, "ana");
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => {
      d.google.fallar({ si: /values:batchUpdate/, metodo: "POST", estado: 403 });
    } });
    const estado = await enviar();
    assert.match(estado, /1 entrada enviada/);
    assert.match(estado, /hoja/);
    assert.equal(await casilla.isChecked(), false);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "Emitida");
    limpio(p);
  });

  prueba("un cambio de correo después de marcar detiene el envío a esa persona", async e => {
    const d = crearDelegacion();
    const { p, info, fila, enviar } = await preparar(e, d, "ana");
    cambiar(d, info, "Responsable - email UPV", "otra." + info.email);
    const inicio = d.google.registro.length;
    await enviar();
    assert.ok(!d.google.registro.slice(inicio).some(r => r.metodo !== "GET"), "La dirección había cambiado antes de emitir");
    assert.equal(d.google.avisos.length, 0);
    assert.equal(pdfs(d).length, 0);
    assert.match(await fila.locator(".envio-estado").textContent(), /cambiado/i);
    limpio(p);
  });

  prueba("una persona sustituida antes de emitir no recibe ni la marca de su fila, el resto de la tanda sí", async e => {
    const d = crearDelegacion();
    const { p, info, fila, enviar } = await preparar(e, d, "ana");
    const otra = p.locator("#envioLista li").nth(1);
    await otra.locator("input").check();
    const siguiente = await otra.evaluate(f => f.persona);
    const anterior = grupo(d, info.name)[situacion];
    cambiar(d, info, "Responsable - email UPV", "otra." + info.email);
    await enviar();
    assert.deepEqual(d.google.avisos.map(a => a.para), [siguiente.email]);
    assert.match(await fila.locator(".envio-estado").textContent(), /cambiado/i);
    assert.equal(grupo(d, info.name)[situacion] || "", anterior || "");
    assert.equal(pdfs(d).length, 1);
    limpio(p);
  });

  prueba("parar durante el primer correo conserva su estado sin mandar los siguientes", async e => {
    const d = crearDelegacion();
    const { p, info, enviar } = await preparar(e, d, "ana");
    await p.locator("#envioLista input").nth(1).check();
    let soltar, avisar;
    const alEnviar = new Promise(ok => { avisar = ok; });
    const espera = new Promise(ok => { soltar = ok; });
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, antes: () => { avisar(); return espera; } });
    const resultado = enviar();
    await alEnviar;
    try { await p.click("#envioCancelBtn"); } finally { soltar(); }
    assert.match(await resultado, /1 queda por enviar/i);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(grupo(d, info.name)[situacion], "Enviada");
    assert.equal(await p.locator("#envioLista input:checked").count(), 1);
    limpio(p);
  });

  prueba("una tanda grande anota los correos por lotes y respeta los cambios de fila", async e => {
    const d = crearDelegacion({ latencia: 5, cuotaLecturas: 60 });
    const { p, enviar } = await preparar(e, d, "ana");
    const marcadas = p.locator("#envioLista input");
    for (let i = 1; i < 10; i++) await marcadas.nth(i).check();
    const pedidos = await p.locator("#envioLista li:has(input:checked)").evaluateAll(filas => filas.map(f => f.persona.email));
    let desde;
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: () => {
      desde = d.google.registro.length;
      const filas = d.google.filas(d.hoja.id, d.PESTANA);
      [filas[1], filas[2]] = [filas[2], filas[1]];
      d.google.tocar(d.hoja.id);
    } });
    assert.match(await enviar(), /10 entradas enviadas/);
    const escrituras = d.google.registro.slice(desde).filter(r => /values:batchUpdate/.test(r.url));
    assert.ok(escrituras.length > 0 && escrituras.length < 10);
    assert.deepEqual(d.google.avisos.map(a => a.para).sort(), pedidos.sort());
    const filas = d.google.filas(d.hoja.id, d.PESTANA);
    const anotadas = [];
    for (const fila of filas.slice(1)) {
      filas[0].forEach((cabecera, i) => {
        if (cabecera.endsWith(" - entrada estado") && fila[i] === "Enviada") {
          anotadas.push(fila[filas[0].indexOf(cabecera.replace("entrada estado", "email UPV"))]);
        }
      });
    }
    assert.deepEqual(anotadas.sort(), pedidos);
    limpio(p);
  });

  prueba("si dos envíos consultan a la vez un código nuevo se comparte un solo PDF", async e => {
    const d = crearDelegacion();
    const [a, b] = await Promise.all(["ana", "bea"].map(quien => preparar(e, d, quien)));
    await a.p.evaluate(({ groupId, key }) => emitirEntradas([groupId], x => x.key === key), a.info);
    const nombre = await a.p.evaluate(() => ENTRADAS_FOLDER_NAME);
    d.google.crearArchivo("ana", { name: nombre, mimeType: "application/vnd.google-apps.folder", parents: [d.primavera.id] });
    let liberar, consultas = 0;
    const espera = new Promise(ok => { liberar = ok; });
    const limite = setTimeout(liberar, 12000);
    try {
      d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 2, despues: async () => {
        if (++consultas === 2) liberar();
        await espera;
      } });
      await Promise.all([a.enviar(), b.enviar()]);
    } finally { clearTimeout(limite); }
    assert.equal(consultas, 2);
    assert.equal(d.google.avisos.length, 1);
    assert.equal(pdfs(d).length, 1);
    assert.equal(grupo(d, a.info.name)[situacion], "Enviada");
    limpio(a.p, b.p);
  });

  prueba("si Drive ya ha avisado y la hoja sigue pendiente, otro envío solo actualiza la hoja", async e => {
    const d = crearDelegacion();
    const [a, b] = await Promise.all(["ana", "bea"].map(quien => preparar(e, d, quien)));
    let otro, version;
    d.google.fallar({ si: /permissions/, metodo: "POST", veces: 1, despues: async () => {
      version = pdfs(d)[0].version;
      otro = await b.enviar();
    } });
    assert.match(await a.enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 1);
    assert.match(otro, /ya/i);
    assert.equal(pdfs(d)[0].version, version);
    assert.equal(d.google.peticiones(/permissions/, "DELETE").length, 0);
    assert.equal(grupo(d, a.info.name)[situacion], "Enviada");
    limpio(a.p, b.p);
  });

  prueba("una búsqueda incompleta tras crear el PDF no invita ni borra y se puede reintentar", async e => {
    const d = crearDelegacion();
    const { p, enviar, casilla } = await preparar(e, d, "ana");
    d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 1, despues: () => {
      d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 1, cuerpo: { files: [], incompleteSearch: true } });
    } });
    assert.match(await enviar(), /no ha salido|sin confirmar/i);
    assert.equal(d.google.avisos.length, 0);
    assert.equal(await casilla.isChecked(), true);
    assert.equal(pdfs(d).length, 1);
    const id = pdfs(d)[0].id;
    assert.match(await enviar(), /1 entrada enviada/);
    assert.equal(d.google.avisos.length, 1);
    assert.deepEqual(pdfs(d).map(x => x.id), [id]);
    limpio(p);
  });

  for (const [estado, cambio] of [
    [429, "se modifica el PDF"], [401, "se añade un lector"], [429, "queda un solo PDF"],
    [401, "se pulsa Parar"], [401, "se renombra sin cambiar de revisión"], [429, "no cambia nada"]
  ]) prueba("al reintentar la retirada de un duplicado tras " + estado + " se comprueba si " + cambio, async e => {
    const d = crearDelegacion(), { p, enviar } = await preparar(e, d, "ana");
    let nuevo, anterior, rechazos = 0;
    // Dos dispositivos han creado una copia. El nuestro ha llegado el segundo.
    d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 1, despues() {
      d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 1, antes() {
        nuevo = pdfs(d)[0];
        anterior = d.google.crearArchivo("bea", { name: nuevo.name, mimeType: nuevo.mimeType, parents: nuevo.parents,
          appProperties: nuevo.appProperties, createdTime: "2020-01-01T10:00:00.000Z" });
        d.google.fallar({ si: new RegExp("/files/" + nuevo.id + "[?]"), metodo: "PATCH", veces: 1, estado, async antes() {
          rechazos++;
          if (cambio === "se modifica el PDF") d.google.tocar(nuevo.id);
          if (cambio === "se renombra sin cambiar de revisión") nuevo.name = "Copia revisada.pdf";
          if (cambio === "se añade un lector") nuevo.permisosPropios.push({ id: "otro", role: "reader", type: "user", email: "otro@example.test" });
          if (cambio === "queda un solo PDF") anterior.trashed = true;
          if (cambio === "se pulsa Parar") await p.click("#envioCancelBtn");
        } });
      } });
    } });
    await enviar();
    assert.equal(rechazos, 1);
    assert.equal(d.google.avisos.length, 0);
    const retiradas = d.google.registro.filter(r => r.metodo === "PATCH" && r.url.includes("/files/" + nuevo.id + "?"));
    assert.equal(retiradas.length, cambio === "no cambia nada" ? 2 : 1);
    assert.equal(!!nuevo.trashed, cambio === "no cambia nada");
    assert.equal(!!anterior.trashed, cambio === "queda un solo PDF");
    assert.ok(!d.google.registro.some(r => r.metodo === "DELETE"));
    limpio(p);
  });
  for (const momento of ["al listar", "al consultar los permisos", "con un lector añadido"]) {
    prueba("se conserva la copia nueva si cambia " + momento, async e => {
      const d = crearDelegacion();
      const { p, enviar, casilla } = await preparar(e, d, "ana");
      d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 1, despues: () => {
        d.google.fallar({ si: /paellasEntrada/, metodo: "GET", veces: 1, antes: () => {
          const nuevo = pdfs(d)[0];
          d.google.crearArchivo("bea", { name: nuevo.name, mimeType: nuevo.mimeType, parents: nuevo.parents,
            appProperties: nuevo.appProperties, createdTime: "2020-01-01T10:00:00.000Z" });
          const editar = () => { nuevo.name = "Copia modificada"; d.google.tocar(nuevo.id); };
          if (momento === "al listar") editar();
          if (momento === "al consultar los permisos") {
            d.google.fallar({ si: new RegExp(nuevo.id + "/permissions"), metodo: "GET", veces: 1, despues: editar });
          }
          if (momento === "con un lector añadido") {
            nuevo.permisosPropios.push({ id: "otro", role: "reader", type: "user", email: "otro@example.com" });
          }
        } });
      } });
      assert.match(await enviar(), /no ha salido|sin confirmar/i);
      assert.equal(d.google.avisos.length, 0);
      assert.equal(pdfs(d).length, 2);
      if (momento === "con un lector añadido") assert.ok(pdfs(d)[0].permisosPropios.some(permiso => permiso.id === "otro"));
      else assert.equal(pdfs(d)[0].name, "Copia modificada");
      assert.equal(await casilla.isChecked(), true);
      limpio(p);
    });
  }
};
