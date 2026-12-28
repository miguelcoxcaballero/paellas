"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function puerta(e, quien, d, guion) {
  const p = await e.persona(d.google, quien, { ancho: 390, alto: 844, guion });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForFunction(() => lector && lector.leido && !lector.refrescando);
  await p.evaluate(() => enTurnoLector(lector, async () => { await prepararUnaVez(lector); pintarLector(); }));
  return p;
}
const quieta = p => p.waitForFunction(() => lector && !lector.ocupado);
const titulo = p => p.textContent("#lectorFichaTitulo");
const botones = p => p.evaluate(() => Array.from(document.querySelectorAll(".lector-ficha-botones .btn")).filter(b => b.offsetParent).map(b => b.textContent.trim()));

async function dentro(e) {
  const d = crearDelegacion();
  const p = await puerta(e, "ana", d);
  const a = await p.evaluate(() => lector.gente[0]);
  const escanear = (q = p) => q.evaluate(c => alLeerQr(c), a.clave);
  const registro = () => d.google.filas(d.hoja.id, "Registro de entradas").slice(1);
  await escanear();
  await p.click("#lectorConfirmarBtn");
  await quieta(p);
  await p.click("#lectorSeguirBtn");
  await escanear();
  assert.equal(await titulo(p), "Ya ha entrado");
  return { d, p, a, escanear, registro };
}

module.exports = prueba => {
  prueba("una entrada ya usada ofrece tres salidas claras y ninguna parece la de aceptar", async e => {
    const { p, registro } = await dentro(e);
    assert.deepEqual(await botones(p), ["Marcar nuevo acceso", "Anular acceso anterior", "Cancelar"]);
    assert.equal(await p.locator(".lector-ficha-botones .btn.primary:visible").count(), 0);
    await p.click("#lectorSeguirBtn");
    assert.equal(await p.isVisible("#lectorFicha"), false);
    assert.equal(registro().length, 1);
    limpio(p);
  });

  prueba("marcar un nuevo acceso lo apunta aparte y conserva el primero", async e => {
    const { d, p, a, escanear, registro } = await dentro(e);
    const primero = registro()[0].slice();
    await p.click("#lectorOtraVezBtn");
    await quieta(p);
    assert.equal(await titulo(p), "Dentro");
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Entra otra vez"]);
    assert.deepEqual(registro()[0], primero);
    assert.equal(registro()[1][2], a.name);
    // En otro móvil sigue contando como una persona y se ven los dos accesos.
    const q = await puerta(e, "bea", d);
    assert.equal(await q.evaluate(() => lector.gente.filter(x => x.dentro).length), 1);
    await escanear(q);
    assert.equal(await titulo(q), "Ya ha entrado");
    assert.match(await q.textContent("#lectorFichaDetalle"), /otra vez a las/);
    // Anular sigue dejando la entrada lista para usarse de nuevo.
    await q.click("#lectorAnularBtn");
    await q.click("#lectorConfirmarBtn");
    await quieta(q);
    await q.click("#lectorSeguirBtn");
    await escanear(q);
    assert.equal(await titulo(q), "Puede entrar");
    limpio(p, q);
  });

  prueba("si otra puerta anula el acceso antes, el nuevo no se apunta encima", async e => {
    const { d, p, a, registro } = await dentro(e);
    const q = await puerta(e, "bea", d);
    await q.evaluate(c => alLeerQr(c), a.clave);
    await q.click("#lectorAnularBtn");
    await q.click("#lectorConfirmarBtn");
    await quieta(q);
    await p.evaluate(() => { const b = document.getElementById("lectorOtraVezBtn"); if (b.onclick) b.click(); });
    await quieta(p);
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
    assert.notEqual(await titulo(p), "Dentro");
    limpio(p, q);
  });

  prueba("si se corta al apuntar el nuevo acceso, no se duplica", async e => {
    const { d, p, registro } = await dentro(e);
    d.google.fallar({ si: /Registro.*:append/, metodo: "POST", veces: 1, estado: 503, cuerpo: { error: { message: "corte" } } });
    await p.click("#lectorOtraVezBtn");
    await quieta(p);
    assert.equal(registro().filter(f => f[4] === "Entra otra vez").length, 1);
    limpio(p);
  });

  prueba("«Puede entrar» y «Dentro» no se confunden: otro fondo, otro icono y otro tamaño", async e => {
    const d = crearDelegacion();
    const p = await puerta(e, "ana", d);
    const ver = () => p.evaluate(async () => {
      const f = document.getElementById("lectorFicha");
      await Promise.all(f.getAnimations().map(x => x.finished.catch(() => {})));
      return { fondo: getComputedStyle(f).backgroundColor, icono: document.getElementById("lectorFichaIcono").innerHTML, letra: parseFloat(getComputedStyle(f.querySelector("h2")).fontSize) };
    });
    await p.evaluate(() => alLeerQr(lector.gente[0].clave));
    const antes = await ver();
    await p.click("#lectorConfirmarBtn");
    await quieta(p);
    const despues = await ver();
    assert.equal(despues.fondo, "rgb(28, 122, 62)");
    assert.notEqual(antes.fondo, despues.fondo);
    assert.notEqual(antes.icono, despues.icono);
    assert.ok(despues.letra > antes.letra * 1.3);
    limpio(p);
  });

  prueba("tras anular se le puede dejar entrar en el momento, o volver sin apuntar nada", async e => {
    const { p, a, escanear, registro } = await dentro(e);
    await p.click("#lectorAnularBtn");
    await p.click("#lectorConfirmarBtn");
    await quieta(p);
    assert.equal(await titulo(p), "Acceso anulado");
    assert.ok((await p.textContent("#lectorFichaDatos")).includes(a.name));
    assert.deepEqual(await botones(p), ["Dejar entrar", "Volver a la lista"]);
    await p.click("#lectorSeguirBtn");
    assert.equal(await p.isVisible("#lectorFicha"), false);
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada"]);
    await escanear();
    await p.click("#lectorConfirmarBtn");
    await quieta(p);
    await p.click("#lectorSeguirBtn");
    await escanear();
    await p.click("#lectorAnularBtn");
    await p.click("#lectorConfirmarBtn");
    await quieta(p);
    await p.click("#lectorConfirmarBtn");
    await quieta(p);
    assert.equal(await titulo(p), "Dentro");
    assert.deepEqual(registro().map(f => f[4]), ["Entra", "Anulada", "Entra", "Anulada", "Entra"]);
    limpio(p);
  });

  prueba("Escanear despierta el sonido durante el toque sin retrasar la cámara", async e => {
    const guion = require("node:fs").readFileSync(require("node:path").join(__dirname, "../apoyo/camara.js"), "utf8");
    const p = await puerta(e, "ana", crearDelegacion(), guion);
    await p.evaluate(() => {
      // Dejar pendiente el arranque del altavoz, como en la primera lectura del día.
      window.inicios = 0;
      const audio = new OfflineAudioContext(1, 44100, 44100);
      audio.resume = () => {
        if (++window.inicios === 2) throw new DOMException("Sin audio", "InvalidStateError");
        return new Promise(() => {});
      };
      audio.createOscillator = () => { throw new Error("No debe sonar nada al abrir la cámara"); };
      sharedScanAudioCtx = audio;
    });
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    assert.equal(await p.evaluate(() => window.inicios), 1);
    await p.click("#lectorCamaraBtn");
    assert.equal(await p.evaluate(() => window.inicios), 1);
    // Otra lectura sigue pudiendo usar la cámara aunque el móvil rechace el audio.
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => camaraFalsa.vivas() === 1);
    assert.equal(await p.evaluate(() => window.inicios), 2);
    await p.click("#lectorCamaraBtn");
    limpio(p);
  });
  prueba("suenan cosas distintas al leer la entrada, al dejar entrar y si hay un problema", async e => {
    const d = crearDelegacion();
    const p = await puerta(e, "ana", d);
    // El sistema puede tardar más de un segundo en abrir el dispositivo de audio.
    // Tocar Foto sin abrir el selector real. Medir las señales cuando ya esté disponible.
    await p.locator("#lectorFoto").evaluate(f => f.addEventListener("click", ev => ev.preventDefault(), { once: true }));
    await p.locator("label:has(#lectorFoto)").click();
    await p.waitForFunction(() => sharedScanAudioCtx?.state === "running", null, { timeout: 6000 });
    const notas = await p.evaluate(async () => {
      const crear = AudioContext.prototype.createOscillator, oidas = [];
      AudioContext.prototype.createOscillator = function () {
        const o = crear.call(this), empezar = o.start;
        o.start = t => { oidas.push({ hz: o.frequency.value, t: Math.round(t * 1000) }); return empezar.call(o, t); };
        return o;
      };
      const tocar = async tipo => {
        oidas.length = 0;
        playScanBeep(tipo);
        // El navegador puede tardar en arrancar el audio. Las notas se programan juntas.
        const fin = performance.now() + 1200;
        while (!oidas.length && performance.now() < fin) await new Promise(r => setTimeout(r, 20));
        return oidas.slice();
      };
      try { return { bien: await tocar("valid"), mal: await tocar("error"), pasa: await tocar("pasa") }; }
      finally { AudioContext.prototype.createOscillator = crear; }
    });
    assert.equal(new Set(notas.bien.map(n => n.t)).size, 1);
    assert.ok(notas.bien.every(n => n.hz > 2000));
    assert.equal(new Set(notas.mal.map(n => n.t)).size, 2);
    assert.ok(notas.mal.every(n => n.hz < 1200));
    const suben = notas.pasa.slice().sort((x, y) => x.t - y.t);
    assert.equal(new Set(suben.map(n => n.t)).size, 2);
    assert.ok(suben[suben.length - 3].hz > suben[0].hz);
    // Leer una entrada y pulsar «Dejar entrar» no suenan igual.
    const usados = await p.evaluate(async () => {
      const antes = playScanBeep, tipos = [];
      window.playScanBeep = playScanBeep = t => tipos.push(t);
      try {
        alLeerQr(lector.gente[0].clave);
        document.getElementById("lectorConfirmarBtn").click();
        while (lector.ocupado) await new Promise(r => setTimeout(r, 20));
      } finally { playScanBeep = antes; }
      return tipos;
    });
    assert.deepEqual(usados, ["valid", "pasa"]);
    limpio(p);
  });

  prueba("el pitido pendiente al despertar el móvil corresponde a la ficha visible", async e => {
    const p = await puerta(e, "ana", crearDelegacion());
    const notas = await p.evaluate(async () => {
      // Retener la reanudación del audio, como cuando el móvil está bloqueado.
      const audio = new OfflineAudioContext(1, 44100, 44100);
      const anterior = sharedScanAudioCtx, crear = audio.createOscillator.bind(audio);
      const esperas = [], oidas = [];
      audio.resume = () => new Promise(ok => esperas.push(ok));
      audio.createOscillator = () => {
        const o = crear(), empezar = o.start.bind(o);
        o.start = t => { oidas.push(o.frequency.value); empezar(t); };
        return o;
      };
      sharedScanAudioCtx = audio;
      try {
        const persona = lector.gente[0];
        const probar = async accion => {
          abrirFichaLector(persona);
          accion();
          esperas.splice(0).forEach(ok => ok());
          await Promise.resolve();
          cerrarFichaLector();
          return oidas.splice(0);
        };
        return {
          actual: await probar(() => {}),
          cerrada: await probar(cerrarFichaLector),
          oculta: await probar(() => {
            Object.defineProperty(document, "hidden", { configurable: true, value: true });
            document.dispatchEvent(new Event("visibilitychange"));
            delete document.hidden;
          }),
          otra: await probar(() => abrirFichaLector({ ...persona, pago: { status: "Pendiente de pago" } })),
          espera: await probar(() => fichaLector("Comprobando…", "", "", persona, { espera: true })),
          salida: await probar(cerrarLector)
        };
      } finally { sharedScanAudioCtx = anterior; }
    });
    assert.ok(notas.actual.length && notas.actual.every(hz => hz > 2000));
    assert.deepEqual(notas.cerrada, []);
    assert.deepEqual(notas.oculta, []);
    assert.ok(notas.otra.length && notas.otra.every(hz => hz < 1200));
    assert.deepEqual(notas.espera, []);
    assert.deepEqual(notas.salida, []);
    limpio(p);
  });
};
