"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function puerta(e, quien, d) {
  const p = await e.persona(d.google, quien, { ancho: 390, alto: 844 });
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

  prueba("suena un pitido agudo si vale y dos graves si hay un problema", async e => {
    const d = crearDelegacion();
    const p = await puerta(e, "ana", d);
    const notas = await p.evaluate(async () => {
      const crear = AudioContext.prototype.createOscillator, oidas = [];
      AudioContext.prototype.createOscillator = function () {
        const o = crear.call(this), empezar = o.start;
        o.start = t => { oidas.push({ hz: o.frequency.value, t: Math.round(t * 1000) }); return empezar.call(o, t); };
        return o;
      };
      const tocar = async tipo => { oidas.length = 0; playScanBeep(tipo); await new Promise(r => setTimeout(r, 400)); return oidas.slice(); };
      try { return { bien: await tocar("valid"), mal: await tocar("error") }; }
      finally { AudioContext.prototype.createOscillator = crear; }
    });
    assert.equal(new Set(notas.bien.map(n => n.t)).size, 1);
    assert.ok(notas.bien.every(n => n.hz > 2000));
    assert.equal(new Set(notas.mal.map(n => n.t)).size, 2);
    assert.ok(notas.mal.every(n => n.hz < 500));
    limpio(p);
  });
};
