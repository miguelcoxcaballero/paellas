"use strict";
// Un segundo editor cambia el archivo de Drive entre la preparación y el reenvío.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, tipo) {
  const d = crearDelegacion({ latencia: 5 });
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 844 });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasEnviarBtn");
  await p.click("#envioTodas");
  const fila = p.locator("#envioLista li").first();
  const enviar = async () => {
    await fila.locator("input").check();
    await p.click("#envioConfirmarBtn");
    await p.waitForFunction(() => envio && !envio.enviando, null, { timeout: 20000 });
    return p.textContent("#envioEstado");
  };
  assert.match(await enviar(), /1 entrada enviada/);
  const pdf = d.google.archivos.get(d.google.avisos[0].id);
  const email = d.google.avisos[0].para;
  const inicio = d.google.registro.length;
  const vista = d.google.vista.bind(d.google);
  d.google.vista = (archivo, cuenta) => {
    const meta = vista(archivo, cuenta);
    if (archivo === pdf) {
      if (tipo === "personal") meta.permissions = d.google.permisosDe(pdf).map(p => ({ id: p.id, role: p.role, emailAddress: p.email }));
      if (tipo === "compartida") meta.driveId = "simulada";
    }
    return meta;
  };
  const bloqueado = async () => {
    assert.equal(await fila.locator("input").isChecked(), false);
    assert.equal(await fila.locator("input").isDisabled(), true);
    assert.equal(await p.isDisabled("#envioConfirmarBtn"), true);
    assert.match(await fila.locator(".envio-estado").textContent(), /PDF en Drive/);
    await p.click("#envioTodas");
    assert.equal(await fila.locator("input").isChecked(), false);
    limpio(p);
  };
  const cambios = () => d.google.registro.slice(inicio).filter(r => r.url.includes("/files/" + pdf.id) && r.metodo !== "GET");
  const alDibujar = async fn => {
    await p.exposeFunction("otraEdicion", fn);
    await p.evaluate(() => {
      const dibujar = dibujarEntradas;
      dibujarEntradas = async (...args) => {
        const blob = await dibujar(...args);
        await window.otraEdicion();
        return blob;
      };
    });
  };
  return { p, d, pdf, email, cambios, enviar, alDibujar, bloqueado, inicio };
}
const sustituir = t => { t.pdf.contenido = Buffer.from("Otro documento"); t.d.google.tocar(t.pdf.id); };
const mover = t => { t.pdf.parents = [t.d.hoja.parents[0]]; };
const compartir = t => t.pdf.permisosPropios.push({ id: "otro", role: "reader", type: "user", email: "segunda@example.com" });
const alterar = [
  ["se sustituye", sustituir],
  ["se saca de la carpeta de entradas", mover],
  ["se comparte con otra cuenta", compartir],
  ["pasa de lectura a edición", t => { t.pdf.permisosPropios.find(p => p.email === t.email).role = "writer"; }],
  ["deja de corresponder al código", t => { delete t.pdf.appProperties.paellasEntrada; }]
];

module.exports = prueba => {
  for (const [motivo, cambio] of alterar) {
    prueba("si el PDF " + motivo + " mientras se dibuja la entrada, no se sobrescribe", async e => {
      const t = await preparar(e, "personal");
      let hecho = false;
      await t.alDibujar(() => { cambio(t); hecho = true; });
      const estado = await t.enviar();
      assert.ok(hecho);
      assert.deepEqual(t.cambios().map(r => r.metodo), []);
      assert.match(estado, /no ha salido|revisa/i);
      assert.equal(t.d.google.avisos.length, 1);
      assert.ok(t.pdf.permisosPropios.some(x => x.email === t.email));
      await t.bloqueado();
    });

    prueba("si el PDF " + motivo + " al terminar la subida, no se retira ni se renueva el permiso", async e => {
      const t = await preparar(e, "compartida");
      let hecho = false;
      t.d.google.fallar({ si: /upload\/drive\/v3\/files/, metodo: "PATCH", veces: 1, despues: () => { cambio(t); hecho = true; } });
      const estado = await t.enviar();
      assert.ok(hecho);
      assert.deepEqual(t.cambios().map(r => r.metodo), ["PATCH"]);
      assert.match(estado, /no ha salido|revisa/i);
      assert.equal(t.d.google.avisos.length, 1);
      assert.ok(t.pdf.permisosPropios.some(x => x.email === t.email));
      await t.bloqueado();
    });
  }

  prueba("si se sustituye el PDF tras retirar el permiso no se da acceso al documento nuevo", async e => {
    const t = await preparar(e);
    t.d.google.fallar({ si: /permissions\//, metodo: "DELETE", veces: 1, despues: () => sustituir(t) });
    const estado = await t.enviar();
    assert.deepEqual(t.cambios().map(r => r.metodo), ["PATCH", "DELETE"]);
    assert.match(estado, /no ha salido|revisa/i);
    assert.equal(t.d.google.avisos.length, 1);
    assert.ok(!t.pdf.permisosPropios.some(x => x.email === t.email));
    await t.bloqueado();
  });

  prueba("Parar durante la comprobación de permisos deja intacta la entrada anterior", async e => {
    const t = await preparar(e, "personal");
    t.d.google.fallar({ si: new RegExp("/files/" + t.pdf.id + "[?]"), metodo: "GET", veces: 1, despues: () => t.p.click("#envioCancelBtn") });
    assert.match(await t.enviar(), /queda por enviar/);
    assert.equal(t.cambios().length, 0);
    assert.equal(t.d.google.avisos.length, 1);
    limpio(t.p);
  });

  for (const tipo of ["personal", "compartida", "sin lista"]) prueba("si Drive cambia la versión y conserva el contenido se puede reenviar en una unidad " + tipo, async e => {
    const t = await preparar(e, tipo);
    const vista = t.d.google.vista.bind(t.d.google);
    let version = 5;
    t.d.google.vista = (archivo, cuenta) => {
      const meta = vista(archivo, cuenta);
      if (archivo === t.pdf) meta.version = String(++version);
      return meta;
    };
    assert.match(await t.enviar(), /1 entrada enviada/);
    assert.deepEqual(t.cambios().map(r => r.metodo), ["PATCH", "DELETE", "POST"]);
    assert.deepEqual(t.d.google.avisos.map(a => a.para), [t.email, t.email]);
    const consultas = t.d.google.registro.slice(t.inicio).filter(r => r.metodo === "GET" && r.url.includes("/permissions?"));
    assert.equal(consultas.length, tipo === "personal" ? 2 : 5);
    limpio(t.p);
  });

  // Drive puede tardar un instante en dejar de listar el permiso que se acaba de retirar.
  const conRetraso = (t, ms) => {
    const deAntes = t.pdf.permisosPropios.find(x => x.email === t.email), permisosDe = t.d.google.permisosDe.bind(t.d.google);
    const visto = { veces: 0 };
    t.d.google.permisosDe = f => {
      const lista = permisosDe(f);
      if (f !== t.pdf || lista.some(x => x.id === deAntes.id)) return lista;
      visto.desde ??= Date.now();
      if (Date.now() - visto.desde > ms) return lista;
      visto.veces++;
      return lista.concat(deAntes);
    };
    return visto;
  };
  for (const tipo of ["personal", "compartida"]) {
    for (const cambio of ["correo", "carpeta", "código"]) {
      prueba("no se avisa si cambia el destino durante la espera de Drive (" + cambio + ", unidad " + tipo + ")", async e => {
        const t = await preparar(e, tipo);
        const visto = conRetraso(t, 600);
        let lecturas = 0, modificado = false;
        t.d.google.fallar({ si: /permissions\//, metodo: "DELETE", veces: 1, despues: () => {
          const destino = [t.pdf.id, t.pdf.parents[0], t.d.hoja.id].join("|");
          t.d.google.fallar({ si: new RegExp("/files/(" + destino + ")[?]"), metodo: "GET", antes: () => {
            if (++lecturas !== 4) return; // Al empezar la segunda comprobación, después de la espera.
            modificado = true;
            if (cambio === "carpeta") {
              const f = t.d.google.archivos.get(t.pdf.parents[0]);
              f.parents = [t.d.bienvenida.id];
              t.d.google.tocar(f.id);
            } else {
              const filas = t.d.google.filas(t.d.hoja.id, t.d.PESTANA);
              const columna = filas[0].indexOf(cambio === "correo" ? "Responsable - email UPV" : "Responsable - entrada codigo");
              assert.ok(columna >= 0);
              filas[1][columna] = cambio === "correo" ? "otra@example.com" : "";
              t.d.google.tocar(t.d.hoja.id);
            }
          } });
        } });
        const estado = await t.enviar();
        assert.ok(modificado && visto.veces > 0);
        assert.equal(t.d.google.avisos.length, 1);
        assert.deepEqual(t.cambios().map(r => r.metodo), ["PATCH", "DELETE"]);
        assert.match(estado, cambio === "carpeta" ? /vuelve a abrir la paella/i : /reabre la lista/i);
        assert.equal(await t.p.isDisabled("#envioConfirmarBtn"), true);
        limpio(t.p);
      });
    }

    for (const cambio of ["el nivel de acceso", "la dirección"]) {
      prueba("no se restaura un lector si cambia " + cambio + " aunque Drive mantenga el id (unidad " + tipo + ")", async e => {
        const t = await preparar(e, tipo);
        const anterior = t.pdf.permisosPropios.find(p => p.email === t.email);
        const actual = { ...anterior };
        if (cambio === "el nivel de acceso") actual.role = "writer";
        else actual.email = "otra-" + anterior.email;
        t.d.google.fallar({ si: /permissions\//, metodo: "DELETE", veces: 1, despues: () => {
          t.pdf.permisosPropios.push({ ...actual });
        } });
        const estado = await t.enviar();
        assert.match(estado, /no ha salido|revisa/i);
        assert.deepEqual(t.cambios().map(r => r.metodo), ["PATCH", "DELETE"]);
        assert.deepEqual(t.pdf.permisosPropios.filter(x => x.id === actual.id), [actual]);
        assert.equal(t.d.google.avisos.length, 1);
        await t.bloqueado();
      });
    }

    prueba("si Drive tarda en reflejar el permiso retirado, el reenvío espera y continúa (unidad " + tipo + ")", async e => {
      const t = await preparar(e, tipo), visto = conRetraso(t, 800);
      assert.match(await t.enviar(), /1 entrada enviada/);
      assert.ok(visto.veces > 0);
      assert.equal(t.d.google.avisos.length, 2);
      assert.equal(t.pdf.permisosPropios.filter(x => x.email === t.email).length, 1);
      limpio(t.p);
    });

    prueba("si Drive no confirma la retirada del permiso, la persona recupera su acceso y se puede reintentar (unidad " + tipo + ")", async e => {
      const t = await preparar(e, tipo);
      conRetraso(t, 1e6);
      assert.match(await t.enviar(), /no ha salido/);
      assert.equal(t.d.google.avisos.length, 1);
      assert.equal(t.pdf.permisosPropios.filter(x => x.email === t.email).length, 1, "Se ha quedado sin acceso");
      assert.equal(await t.p.locator("#envioLista li input").first().isDisabled(), false);
    });
  }
};
