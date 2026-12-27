"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const { crearDelegacion } = require("../apoyo/datos");
const { pausa, hasta } = require("../apoyo/navegador");
const { abrirGrupos, irA, grupo, limpio } = require("../apoyo/pasos");
const CAMARA = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");
const REGISTRO = "Registro de entradas";
const LUCIA = "Lucía Ferrer Mas", HUGO = "Hugo Soler Pina";

const vivas = (p) => p.evaluate(() => camaraFalsa.vivas());
const titulo = (p) => p.textContent("#lectorFichaTitulo");
const ficha = (p, texto) => p.waitForFunction((t) => !document.querySelector("#lectorFicha").classList.contains("hidden") && document.querySelector("#lectorFichaTitulo").textContent.startsWith(t), texto, { timeout: 12000 });
const lista = (p) => p.waitForSelector("#lectorLista li");
async function abrir(e, d, quien = "ana", opciones = {}) {
  const p = await e.persona(d.google, quien, Object.assign({ guion: CAMARA }, opciones));
  await abrirGrupos(p, d);
  return p;
}
/** Puerta, con la cámara en marcha. */
async function lector(p) {
  await irA(p, "door");
  await lista(p);
  await p.click("#lectorCamaraBtn");
}
const salir = (p) => irA(p, "groups");
const elegir = async (p, nombre) => { await p.fill("#lectorBuscar", nombre); await p.click("#lectorLista li:has-text('" + nombre + "')"); };
const accesos = (d) => (d.google.pestana(d.hoja.id, REGISTRO) || { filas: [] }).filas.slice(1);
/** Emite las entradas de Lucía y devuelve { nombre: { codigo, qr } } tal y como salen en el PDF. */
async function emitir(p) {
  return p.evaluate(async (lucia) => {
    const group = currentSheetGroupsModel().groups.find((g) => g.title === lucia);
    const gente = await emitirEntradas([group.id], () => true);
    await loadLocalLibrary("jspdf.umd.min.js", "jspdf").catch(() => {});
    const salida = {}, qrs = [];
    // La cámara recibe los propios trazos del PDF, incluido su margen blanco.
    const base = window.jspdf.jsPDF;
    window.jspdf.jsPDF = function (...args) {
      const doc = new base(...args), rect = doc.rect.bind(doc), fill = doc.fill.bind(doc);
      let ctx;
      doc.rect = (x, y, w, h, estilo) => {
        if (w === h && estilo === "F") {
          const foto = document.createElement("canvas");
          foto.width = foto.height = 464;
          ctx = foto.getContext("2d");
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, foto.width, foto.height);
          ctx.fillStyle = "black";
          ctx.scale(foto.width / w, foto.height / h);
          ctx.translate(-x, -y);
        } else if (ctx && estilo === null) ctx.rect(x, y, w, h);
        return rect(x, y, w, h, estilo);
      };
      doc.fill = () => {
        if (ctx) { ctx.fill(); qrs.push(ctx.canvas.toDataURL()); ctx = null; }
        return fill();
      };
      return doc;
    };
    try { await dibujarEntradas(gente, await disenoParaEntradas()); }
    finally { window.jspdf.jsPDF = base; }
    gente.forEach((g, i) => { salida[g.name] = { codigo: g.code, qr: qrs[i] }; });
    return salida;
  }, LUCIA);
}

module.exports = (prueba) => {
  prueba("lee el QR de una entrada de verdad, deja entrar una vez y avisa la segunda", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    const entradas = await emitir(p);
    assert.match(entradas[HUGO].codigo, /^PAE-[A-Z0-9]{6,10}$/);
    await lector(p);
    await lista(p);
    await p.evaluate((qr) => camaraFalsa.ensenar(qr), entradas[HUGO].qr);
    await ficha(p, "Puede entrar");
    assert.match(await p.textContent("#lectorFichaDatos"), /Hugo Soler Pina/);
    await p.click("#lectorConfirmarBtn");
    await ficha(p, "Dentro");
    await hasta(() => grupo(d, LUCIA)["Asistente 02 - entrada estado"] === "HA ENTRADO", "el estado llega a la hoja");
    assert.strictEqual(accesos(d).length, 1);
    await p.evaluate(() => camaraFalsa.ensenar(""));
    await p.waitForFunction(() => document.querySelector("#lectorFicha").classList.contains("hidden"));
    await pausa(1800);
    await p.evaluate((qr) => camaraFalsa.ensenar(qr), entradas[HUGO].qr);
    await ficha(p, "Ya ha entrado");
    assert.strictEqual(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.strictEqual(accesos(d).length, 1);
    limpio(p);
  });

  prueba("dos lectores a la vez con la misma entrada: solo uno la deja pasar (12 veces)", async (e) => {
    const d = crearDelegacion({ latencia: () => 10 + Math.random() * 180 });
    const [a, b] = await Promise.all([abrir(e, d, "ana"), abrir(e, d, "bea")]);
    await Promise.all([lector(a), lector(b)]);
    await Promise.all([lista(a), lista(b)]);
    const nombres = [LUCIA, HUGO, "Nerea Vidal Roca", "Izan Molina Rey", "Carla Prats Gil", "Marcos Ibáñez Sala", "Julia Cano Vera", "Adrián Pons León", "Sara Bosch Lara", "Leo Marín Cruz", "Emma Rius Tena", "Joel Mora Blasco"];
    for (const nombre of nombres) {
      await Promise.all([a, b].map((p) => elegir(p, nombre)));
      await Promise.all([a, b].map((p) => p.click("#lectorConfirmarBtn")));
      await Promise.all([a, b].map((p) => p.waitForFunction(() => /^(Dentro|Ya ha entrado)$/.test(document.querySelector("#lectorFichaTitulo").textContent))));
      const t = [await titulo(a), await titulo(b)].sort();
      assert.deepStrictEqual(t, ["Dentro", "Ya ha entrado"], nombre + ": " + t);
      await Promise.all([a, b].map((p) => p.click("#lectorSeguirBtn").catch(() => {})));
      await Promise.all([a, b].map((p) => p.waitForFunction(() => document.querySelector("#lectorFicha").classList.contains("hidden"))));
    }
    await a.waitForFunction(() => /Han entrado 12 de/.test(document.querySelector("#lectorCuenta").textContent), null, { timeout: 9000 });
    limpio(a, b);
  });

  prueba("si la respuesta de Google se pierde, no apunta dos veces a la misma persona", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    await lector(p);
    await lista(p);
    await elegir(p, HUGO);
    d.google.fallar({ si: /Registro de entradas.*append/, veces: 1, cortar: true, trasGuardar: true });
    await p.click("#lectorConfirmarBtn");
    await ficha(p, "Dentro");
    assert.strictEqual(accesos(d).length, 1);
    limpio(p);
  });

  prueba("sin red no da por buena ninguna entrada y luego se puede comprobar", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    await lector(p);
    await lista(p);
    await elegir(p, HUGO);
    d.google.fallar({ si: /v4\/spreadsheets/, cortar: true });
    await p.click("#lectorConfirmarBtn");
    await ficha(p, "Sin confirmar");
    assert.strictEqual(accesos(d).length, 0);
    d.google.sinFallos();
    await p.click("#lectorConfirmarBtn");
    await ficha(p, "Puede entrar");
    await p.click("#lectorConfirmarBtn");
    await ficha(p, "Dentro");
    assert.strictEqual(accesos(d).length, 1);
  });

  prueba("un código desconocido, uno que no es de Paellas y uno anulado", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    const entradas = await emitir(p);
    await lector(p);
    await lista(p);
    const leer = async (texto) => { await p.evaluate((t) => alLeerQr(t), texto); };
    await leer("PAE-ZZZZZZZZZZ");
    await ficha(p, "No está en la lista");
    await p.click("#lectorSeguirBtn");
    await leer("https://example.com/otra-cosa");
    await ficha(p, "No es una entrada");
    await p.click("#lectorSeguirBtn");
    await leer(entradas[HUGO].codigo);
    await ficha(p, "Puede entrar");
    await p.click("#lectorConfirmarBtn");
    await ficha(p, "Dentro");
    await p.click("#lectorSeguirBtn");
    await leer(entradas[HUGO].codigo);
    await ficha(p, "Ya ha entrado");
    await p.click("#lectorAnularBtn");
    await ficha(p, "¿Anular");
    await p.click("#lectorConfirmarBtn");
    await ficha(p, "Acceso anulado");
    await p.click("#lectorSeguirBtn");
    await leer(entradas[HUGO].codigo);
    await ficha(p, "Puede entrar");
    assert.deepStrictEqual(accesos(d).map((f) => f[4]), ["Entra", "Anulada"]);
    limpio(p);
  });

  prueba("avisa si el grupo no ha pagado", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    await lector(p);
    await lista(p);
    await elegir(p, "Paula Navarro Gisbert");
    await ficha(p, "No ha pagado");
    assert.match(await p.textContent("#lectorFichaDetalle"), /^48\s€ en total/);
    limpio(p);
  });

  prueba("desde la lista: marca varias entradas seguidas, enseña la hora y se puede deshacer", async (e) => {
    const d = crearDelegacion({ latencia: 150 });
    const p = await abrir(e, d);
    await irA(p, "door");
    await lista(p);
    const boton = (nombre) => p.locator("#lectorLista li:has-text('" + nombre + "') .cobro");
    await boton(LUCIA).click();
    await boton(HUGO).click();
    await boton(HUGO).click({ force: true }).catch(() => {});
    await p.waitForFunction(() => document.querySelectorAll("#lectorLista .es-hecho").length === 2);
    assert.deepStrictEqual(accesos(d).map((f) => [f[2], f[4]]), [[LUCIA, "Entra"], [HUGO, "Entra"]]);
    assert.match(await p.textContent("#lectorLista li:has-text('" + HUGO + "') .persona-estado"), /^\d{1,2}:\d{2}$/);
    assert.match(await p.textContent("#lectorCuenta"), /Han entrado 2 de 23/);
    await p.click(".aviso-accion:has-text('Deshacer')");
    await p.waitForFunction(() => document.querySelectorAll("#lectorLista .es-hecho").length === 1);
    await hasta(() => grupo(d, LUCIA)["Asistente 02 - entrada estado"] === "Emitida" || !grupo(d, LUCIA)["Asistente 02 - entrada estado"], "la hoja vuelve atrás: " + grupo(d, LUCIA)["Asistente 02 - entrada estado"]);
    await boton(LUCIA).click();
    await ficha(p, "Ya ha entrado");
    await p.click("#lectorSeguirBtn");
    await boton("Paula Navarro Gisbert").click();
    await ficha(p, "No ha pagado");
    assert.strictEqual(accesos(d).length, 3);
    limpio(p);
  });

  prueba("desde la lista: si Google no contesta, no da la entrada por buena y se puede comprobar", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    await irA(p, "door");
    await lista(p);
    d.google.fallar({ si: /v4\/spreadsheets/, cortar: true });
    await p.locator("#lectorLista li:has-text('" + HUGO + "') .cobro").click();
    await p.waitForSelector("text=/No se sabe si la entrada/");
    assert.strictEqual(await p.locator("#lectorLista .es-hecho").count(), 0);
    d.google.sinFallos();
    await p.click(".aviso-accion:has-text('Comprobar')");
    await ficha(p, "Puede entrar");
    assert.strictEqual(accesos(d).length, 0);
  });

  // ── La cámara nunca se queda encendida y una lectura tardía no marca nada ──
  const conPermiso = async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    await p.evaluate(() => { camaraFalsa.automatica = false; });
    await lector(p);
    await p.waitForFunction(() => camaraFalsa.pendientes.length === 1);
    return { d, p };
  };
  const apagada = async (p) => { await pausa(250); assert.strictEqual(await vivas(p), 0, "la cámara sigue encendida"); assert.strictEqual(await p.evaluate(() => document.querySelector("#lectorVideo").srcObject), null); };

  prueba("cámara: cierre normal, página oculta y vuelta", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d);
    await lector(p);
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await apagada(p);
    await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    await salir(p);
    await apagada(p);
    limpio(p);
  });
  prueba("cámara: cerrar mientras se pide permiso", async (e) => {
    const { p } = await conPermiso(e);
    await salir(p);
    await p.evaluate(() => camaraFalsa.pendientes[0].permitir());
    await apagada(p);
    limpio(p);
  });
  prueba("cámara: cerrar mientras arranca el vídeo", async (e) => {
    const { p } = await conPermiso(e);
    await p.evaluate(() => { const v = document.querySelector("#lectorVideo"); v.play = () => new Promise((ok) => { window.arrancar = ok; }); camaraFalsa.pendientes[0].permitir(); });
    await p.waitForFunction(() => !!window.arrancar);
    await salir(p);
    await p.evaluate(() => window.arrancar());
    await apagada(p);
    limpio(p);
  });
  prueba("cámara: el permiso de antes llega cuando ya se ha reabierto", async (e) => {
    const { p } = await conPermiso(e);
    await salir(p);
    await lector(p);
    await p.waitForFunction(() => camaraFalsa.pendientes.length === 2);
    await p.evaluate(() => camaraFalsa.pendientes[1].permitir());
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    await p.evaluate(() => camaraFalsa.pendientes[0].permitir());
    await pausa(250);
    assert.strictEqual(await vivas(p), 1);
    assert.strictEqual(await p.evaluate(() => document.querySelector("#lectorVideo").srcObject.getTracks()[0] === camaraFalsa.pistas[0]), true);
    await salir(p);
    await apagada(p);
    limpio(p);
  });
  prueba("cámara: la negativa de antes no apaga la que está en marcha, y la de ahora se explica", async (e) => {
    const { p } = await conPermiso(e);
    await salir(p);
    await lector(p);
    await p.waitForFunction(() => camaraFalsa.pendientes.length === 2);
    await p.evaluate(() => { camaraFalsa.pendientes[1].permitir(); camaraFalsa.pendientes[0].denegar(); });
    // La pista puede estar abierta antes de que el navegador presente el primer fotograma.
    await p.waitForFunction(() => {
      const video = document.querySelector("#lectorVideo");
      return video.readyState >= 2 && !video.paused && !document.querySelector("#lectorCamaraTexto").textContent;
    });
    assert.strictEqual(await vivas(p), 1);
    assert.strictEqual(await p.textContent("#lectorCamaraTexto"), "");
    await p.click("#lectorCamaraBtn");
    await apagada(p);
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.pendientes.length === 3);
    await p.evaluate(() => camaraFalsa.pendientes[2].denegar());
    await p.waitForSelector("text=/No hay permiso para usar la cámara/");
    await apagada(p);
  });
  prueba("cámara: una lectura que acaba después de salir o de cambiar de paella no marca nada", async (e) => {
    const d = crearDelegacion();
    const p = await abrir(e, d, "ana", { guion: CAMARA + ";window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(['qr_code']); } detect() { camaraFalsa.lecturas++; return new Promise((ok) => { camaraFalsa.soltar = (t) => ok([{ rawValue: t }]); }); } };" });
    const entradas = await emitir(p);
    await lector(p);
    await lista(p);
    await p.waitForFunction(() => camaraFalsa.lecturas === 1);
    await p.evaluate(() => { window.tarde = camaraFalsa.soltar; });
    await salir(p);
    await p.evaluate((c) => window.tarde(c), entradas[HUGO].codigo);
    await apagada(p);
    assert.strictEqual(await p.isVisible("#lectorFicha"), false);
    await lector(p);
    await lista(p);
    await p.waitForFunction(() => camaraFalsa.lecturas === 2);
    await p.evaluate(() => { window.tarde = camaraFalsa.soltar; });
    await p.evaluate(() => returnToDrive());
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
    await irA(p, "door");
    await lista(p);
    await p.evaluate((c) => window.tarde(c), entradas[HUGO].codigo);
    await pausa(300);
    assert.strictEqual(await p.isVisible("#lectorFicha"), false);
    assert.strictEqual(accesos(d).length, 0);
    await apagada(p);
  });
  prueba("cámara: cambiar de paella con el permiso pendiente no la deja abierta", async (e) => {
    const { d, p } = await conPermiso(e);
    await p.evaluate(() => returnToDrive());
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
    await irA(p, "door");
    await p.evaluate(() => camaraFalsa.pendientes.forEach((x) => x.permitir()));
    await apagada(p);
    assert.strictEqual(await p.textContent("#lectorCamaraBtn"), "Escanear");
  });
};
