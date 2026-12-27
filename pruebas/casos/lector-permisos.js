"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const CAMARA = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function abrir(e) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "bea", { ancho: 390, alto: 844, guion: CAMARA });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  const fila = p.locator("#lectorLista .fila-persona").first();
  const primerQR = await fila.evaluate(li => li.persona.clave);
  const permiso = d.primavera.permisosPropios.find(x => x.email === d.google.usuarios.get("bea").emailAddress);
  const cambiar = rol => { permiso.role = rol; d.google.tocar(d.hoja.id); };
  const releer = () => p.evaluate(async () => {
    lector.fichaLeida = 0;
    lector.leido -= 5000;
    await refrescarLector();
  });
  const ficha = () => p.evaluate(codigo => alLeerQr(codigo), primerQR);
  const registros = () => (d.google.pestana(d.hoja.id, "Registro de entradas") || { filas: [] }).filas.slice(1);
  return { d, p, fila, cambiar, releer, ficha, registros };
}

module.exports = prueba => {
  prueba("la ficha detecta el cambio de permiso en dos refrescos sin recargar las pestañas de Sheets", async e => {
    const { d, p, cambiar, ficha, registros } = await abrir(e);
    await ficha();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    const inicio = await p.evaluate(() => { clearTimeout(relojLector); return Date.now(); });
    const desde = d.google.registro.length;
    for (const [i, rol] of ["reader", "writer"].entries()) {
      cambiar(rol);
      for (let n = 1; n <= 2; n++) {
        await p.clock.setFixedTime(inicio + (2 * i + n) * 5100);
        await p.evaluate(async () => { await refrescarLector(); clearTimeout(relojLector); });
      }
      assert.equal(await p.isVisible("#lectorConfirmarBtn"), rol === "writer");
    }
    const llamadas = d.google.registro.slice(desde);
    assert.equal(llamadas.filter(x => x.lecturaHojas).length, 4);
    assert.equal(llamadas.filter(x => x.url.includes("/drive/v3/files/" + d.hoja.id)).length, 2);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("si Drive está saturado se sigue leyendo el registro y se revisa el permiso en el siguiente turno", async e => {
    const { d, p, cambiar, ficha, registros } = await abrir(e);
    await ficha();
    const inicio = await p.evaluate(() => { clearTimeout(relojLector); return Date.now(); });
    cambiar("reader");
    const consulta = /fields=capabilities\(canEdit\)$/;
    d.google.fallar({ si: consulta, metodo: "GET", estado: 429, veces: 1 });
    const avanzar = async seg => {
      await p.clock.setFixedTime(inicio + seg * 1000);
      await p.evaluate(async () => { await refrescarLector(); clearTimeout(relojLector); });
    };
    await avanzar(11);
    assert.ok(await p.evaluate(t => lector.leido > t && !lector.fallos, inicio));
    await avanzar(16);
    await avanzar(22);
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.equal(d.google.registro.filter(x => consulta.test(x.url)).length, 2);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("una ficha ya abierta actualiza los botones al cambiar de editor a lector y al revés", async e => {
    const { p, cambiar, ficha, releer, registros } = await abrir(e);
    await ficha();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    cambiar("reader");
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.match(await p.textContent("#lectorFichaDetalle"), /solo puede consultar/);
    cambiar("writer");
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), true);
    assert.doesNotMatch(await p.textContent("#lectorFichaDetalle"), /solo puede consultar/);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("quien pierde la edición mientras decide si anular ya no puede confirmar la anulación", async e => {
    const { p, cambiar, fila, releer, registros } = await abrir(e);
    await fila.locator(".cobro").click();
    await p.waitForSelector("#avisos button:has-text('Deshacer')");
    await fila.locator(".persona-fila").click();
    await p.click("#lectorAnularBtn");
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    cambiar("reader");
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.equal(await p.isVisible("#lectorAnularBtn"), false);
    assert.match(await p.textContent("#lectorFichaTitulo"), /Ya ha entrado/);
    assert.equal(registros().length, 1);
    limpio(p);
  });

  prueba("si Drive retira la edición justo antes de confirmar se actualiza sin pedir otro intento", async e => {
    const { p, cambiar, ficha, registros } = await abrir(e);
    await ficha();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    cambiar("reader");
    await p.click("#lectorConfirmarBtn");
    await p.waitForFunction(() => lector && !lector.ocupado);
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.match(await p.textContent("#lectorFichaDetalle"), /solo puede consultar/);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("si desaparece una entrada, la ficha abierta no ofrece dar paso", async e => {
    const { p, d, fila, releer, registros } = await abrir(e);
    await p.evaluate(() => enTurnoLector(lector, async () => { await prepararUnaVez(lector); pintarLector(); }));
    const actual = await fila.evaluate(li => li.persona);
    assert.ok(actual.code && actual.codeCol >= 0);
    await fila.locator(".persona-fila").click();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    d.google.filas(d.hoja.id, d.PESTANA)[actual.sheetRow][actual.codeCol] = "";
    d.google.tocar(d.hoja.id);
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.match(await p.textContent("#lectorFichaTitulo"), /Ya no está en la lista/);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("si se pierde la lectura, se apagan cámara y ficha y se retira la lista", async e => {
    const { d, p, fila, releer, registros } = await abrir(e);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    await p.evaluate(async () => { await lector.turno; });
    await fila.locator(".persona-fila").click();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    d.primavera.permisosPropios = d.primavera.permisosPropios.filter(x => x.email !== d.google.usuarios.get("bea").emailAddress);
    await releer();
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    assert.equal(await p.isVisible("#lectorFicha"), false);
    assert.equal(await p.locator("#lectorLista li").count(), 0);
    assert.equal(await p.textContent("#lectorFichaDatos"), "");
    assert.equal(registros().length, 0);
    limpio(p);
  });

  for (const [estado, texto] of [[503, "Interrupción"], [403, "User rate limit exceeded"]]) prueba("una interrupción o cuota temporal conserva ficha y lista (" + estado + ")", async e => {
    const { d, p, releer, ficha, registros } = await abrir(e);
    await ficha();
    await p.waitForSelector("#lectorConfirmarBtn:visible");
    d.google.fallar({ si: /values:batchGet/, metodo: "GET", estado, cuerpo: { error: { message: texto } }, veces: 1 });
    await releer();
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), true);
    assert.ok(await p.locator("#lectorLista li").count() > 0);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  async function ocultar(p) {
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
  }
  async function salirConCamara(p) {
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1 && !lector.refrescando);
    await p.evaluate(async () => { await lector.turno; clearTimeout(relojLector); });
    await ocultar(p);
  }
  async function volver(p) {
    await p.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  async function retener(p) {
    await p.evaluate(() => {
      const original = window.fetch;
      window.fetch = async (...args) => {
        const respuesta = await original(...args);
        if (String(args[0]).includes("values:batchGet")) {
          window.fetch = original;
          await new Promise(resolve => { window.seguirLista = resolve; });
        }
        return respuesta;
      };
      lector.leido -= 16000;
    });
  }

  prueba("si se pierde el acceso en segundo plano, no se vuelve a pedir la cámara", async e => {
    const { d, p, registros } = await abrir(e);
    await salirConCamara(p);
    d.primavera.permisosPropios = d.primavera.permisosPropios.filter(x => x.email !== d.google.usuarios.get("bea").emailAddress);
    await p.evaluate(() => { lector.leido -= 16000; });
    await volver(p);
    await p.waitForFunction(() => !lector || !lector.leido);
    assert.deepEqual(await p.evaluate(() => [camaraFalsa.pistas.length, camaraFalsa.vivas()]), [1, 0]);
    assert.equal(await p.locator("#lectorLista li").count(), 0);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("la cámara se reanuda una vez, cuando vuelve la lista de Puerta", async e => {
    const { p, registros } = await abrir(e);
    await salirConCamara(p);
    await retener(p);
    await volver(p);
    await p.waitForFunction(() => window.seguirLista);
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    await p.evaluate(() => window.seguirLista());
    await p.waitForFunction(() => camaraFalsa.vivas() === 1 && !lector.refrescando);
    assert.equal(await p.evaluate(() => camaraFalsa.pistas.length), 2);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("si se oculta otra vez mientras se relee la lista, la cámara sigue apagada", async e => {
    const { p } = await abrir(e);
    await salirConCamara(p);
    await retener(p);
    await volver(p);
    await p.waitForFunction(() => window.seguirLista);
    await ocultar(p);
    await p.evaluate(() => window.seguirLista());
    await p.waitForFunction(() => !lector.refrescando);
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    await volver(p);
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    assert.equal(await p.evaluate(() => camaraFalsa.pistas.length), 2);
    limpio(p);
  });

  prueba("una consulta anterior a la pausa no reactiva la cámara al perder la lista", async e => {
    const { p, d, registros } = await abrir(e);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1 && !lector.refrescando);
    await p.evaluate(async () => { await lector.turno; clearTimeout(relojLector); });
    await retener(p);
    await p.evaluate(() => { refrescarLector(); });
    await p.waitForFunction(() => window.seguirLista);
    await ocultar(p);
    d.primavera.permisosPropios = d.primavera.permisosPropios.filter(x => x.email !== d.google.usuarios.get("bea").emailAddress);
    await volver(p);
    await p.evaluate(() => window.seguirLista());
    await p.waitForFunction(() => !lector || !lector.leido);
    assert.deepEqual(await p.evaluate(() => [camaraFalsa.pistas.length, camaraFalsa.vivas()]), [1, 0]);
    assert.equal(registros().length, 0);
    limpio(p);
  });

  prueba("un fallo de red al volver deja Escanear a mano sin encender la cámara más tarde", async e => {
    const { p, d, releer } = await abrir(e);
    await salirConCamara(p);
    d.google.fallar({ si: /values:batchGet/, metodo: "GET", estado: 503, veces: 1 });
    await volver(p);
    await p.waitForSelector("#lectorCamaraTexto:visible");
    assert.match(await p.textContent("#lectorCamaraTexto"), /lista/);
    await releer();
    assert.equal(await p.evaluate(() => camaraFalsa.pistas.length), 1);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    assert.doesNotMatch(await p.textContent("#lectorCamaraTexto"), /lista/);
    limpio(p);
  });

  prueba("salir de Puerta durante la consulta cancela la vuelta de la cámara", async e => {
    const { p } = await abrir(e);
    await salirConCamara(p);
    await retener(p);
    await volver(p);
    await p.waitForFunction(() => window.seguirLista);
    await irA(p, "groups");
    await p.evaluate(() => window.seguirLista());
    await irA(p, "door");
    await p.waitForSelector("#lectorLista .fila-persona");
    assert.deepEqual(await p.evaluate(() => [camaraFalsa.pistas.length, camaraFalsa.vivas()]), [1, 0]);
    limpio(p);
  });

  prueba("Parar durante la vuelta cancela el escaneo aunque la lista llegue después", async e => {
    const { p } = await abrir(e);
    await salirConCamara(p);
    await retener(p);
    await volver(p);
    await p.waitForFunction(() => window.seguirLista);
    assert.match(await p.textContent("#lectorCamaraBtn"), /Parar/);
    await p.click("#lectorCamaraBtn");
    await p.evaluate(() => window.seguirLista());
    await p.waitForFunction(() => !lector.refrescando);
    assert.match(await p.textContent("#lectorCamaraBtn"), /Escanear/);
    assert.deepEqual(await p.evaluate(() => [camaraFalsa.pistas.length, camaraFalsa.vivas()]), [1, 0]);
    limpio(p);
  });

  prueba("al volver, el aviso de Puerta deja visibles el recuento y Parar con el teclado", async e => {
    const { p } = await abrir(e);
    await salirConCamara(p);
    await retener(p);
    await volver(p);
    await p.waitForFunction(() => window.seguirLista);
    await p.evaluate(() => document.fonts.ready);
    for (const [width, height, alto] of [[568,320], [320,320], [320,568,280], [420,320,194], [568,320,196]]) {
      await p.setViewportSize({ width, height });
      if (alto) {
        await p.locator("#lectorBuscar").focus();
        await p.evaluate(h => {
          Object.defineProperty(visualViewport, "height", { get: () => h, configurable: true });
          visualViewport.dispatchEvent(new Event("resize"));
        }, alto);
        await p.waitForFunction(() => document.documentElement.classList.contains("keyboard-open") &&
          parseFloat(document.documentElement.style.getPropertyValue("--app-height")) === visualViewport.height);
      }
      const visible = await p.evaluate(() => {
        const caja = id => document.getElementById(id).getBoundingClientRect();
        const camara = caja("lectorCamara"), boton = caja("lectorCamaraBtn"), anillo = caja("lectorCuenta");
        const texto = document.createRange();
        texto.selectNodeContents(document.getElementById("lectorCamaraTexto"));
        const lineas = Array.from(texto.getClientRects());
        return boton.bottom <= visualViewport.height && lineas.length > 0 && lineas.every(r =>
          r.top >= camara.top && r.bottom <= camara.bottom && r.left >= camara.left && r.right <= camara.right &&
          (r.bottom <= anillo.top || r.left >= anillo.right) && (r.bottom <= boton.top || r.right <= boton.left));
      });
      assert.ok(visible, width + "×" + (alto || height));
    }
    await p.tap("#lectorCamaraBtn");
    await p.evaluate(() => window.seguirLista());
    await p.waitForFunction(() => !lector.refrescando);
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    limpio(p);
  });
};
