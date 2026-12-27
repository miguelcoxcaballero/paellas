"use strict";
// Dos ventanas sin almacenamiento compartido, cada una con su cuenta y la misma paella.
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e) {
  const d = crearDelegacion({ latencia: 4 });
  const carpeta = d.google.crearArchivo("ana", { name: "Archivos Entradas", parents: [d.primavera.id], mimeType: "application/vnd.google-apps.folder" });
  const archivos = () => [...d.google.archivos.values()].filter(f => f.name === "ticket-design.json");
  const abrir = async (usuario, ancho) => {
    const p = await e.persona(d.google, usuario, { ancho, alto: 820 });
    await abrirGrupos(p, d);
    await irA(p, "entries");
    await p.click("#entradasDisenoBtn");
    await p.waitForFunction(() => !document.querySelector("#entriesDesignSaveStatus").textContent.startsWith("Abriendo"));
    return p;
  };
  const [a, b] = await Promise.all([abrir("ana", 390), abrir("bea", 1280)]);
  const activar = async (p, campo, valor) => {
    await p.fill("#entriesDesign" + campo, valor);
    await p.waitForFunction(() => !state.ticketDesignSession.guardado, null, { timeout: 20000 });
    return p.textContent("#entriesDesignSaveStatus");
  };
  return { d, carpeta, archivos, a, b, activar };
}

async function crearALaVez(t, despues) {
  // Las dos cuentas ven la carpeta vacía antes de subir nada. Drive crea los dos archivos
  // antes de confirmar ninguna de las dos operaciones.
  let abrir, acabar, solicitudes = 0, respuestas = 0;
  const inicio = new Promise(ok => { abrir = ok; });
  const fin = new Promise(ok => { acabar = ok; });
  const limite = setTimeout(() => { abrir(); acabar(); }, 12000);
  try {
    t.d.google.fallar({ si: /uploadType=multipart/, metodo: "POST", veces: 2,
      antes: async () => {
        if (++solicitudes === 2) abrir();
        await inicio;
      },
      despues: async () => {
        if (++respuestas === 2) {
          if (despues) despues(t.archivos()[1]);
          acabar();
        }
        await fin;
      }
    });
    const estados = await Promise.all([t.activar(t.a, "EventName", "La comida"), t.activar(t.b, "Subtitle", "Junto al lago")]);
    assert.equal(solicitudes, 2);
    assert.equal(respuestas, 2);
    assert.equal(t.d.google.peticiones(/files/, "DELETE").length, 0);
    limpio(t.a, t.b);
    return estados;
  } finally { clearTimeout(limite); }
}

module.exports = prueba => {
  prueba("dos primeros guardados a la vez dejan un solo diseño con los cambios de las dos cuentas", async e => {
    const t = await preparar(e);
    const estados = await crearALaVez(t);
    const vigentes = t.archivos().filter(f => !f.trashed);
    assert.equal(vigentes.length, 1);
    const json = JSON.parse(String(vigentes[0].contenido));
    assert.equal(json.eventName, "La comida");
    assert.equal(json.subtitle, "Junto al lago");
    assert.deepEqual(estados, ["Guardado en Drive", "Guardado en Drive"]);
    assert.equal(t.archivos()[0].trashed, false);
    assert.equal(t.archivos()[1].trashed, true);
    assert.equal(t.d.google.avisos.length, 0);
  });

  for (const cambio of ["contenido", "ubicación", "permisos"]) {
    prueba("se conserva el segundo diseño si alguien lo modifica durante la subida (" + cambio + ")", async e => {
      const t = await preparar(e);
      let contenido;
      const estados = await crearALaVez(t, f => {
        if (cambio === "contenido") {
          f.contenido = JSON.stringify({ eventName: "Revisado desde Drive" });
          t.d.google.tocar(f.id);
        }
        if (cambio === "ubicación") f.parents = [t.d.bienvenida.id];
        if (cambio === "permisos") f.permisosPropios.push({ id: "invitado", email: "invitado", role: "reader" });
        contenido = f.contenido;
      });
      assert.equal(t.archivos().length, 2);
      assert.ok(t.archivos().every(f => !f.trashed));
      assert.equal(t.archivos()[1].contenido, contenido);
      assert.equal(estados.filter(estado => /Sin guardar en Drive/.test(estado)).length, 1);
    });
  }

  prueba("si había dos diseños antes de editar, se conservan ambos y el borrador se puede reintentar", async e => {
    const t = await preparar(e);
    const copias = ["Primero", "Segundo"].map(eventName => t.d.google.crearArchivo("ana", {
      name: "ticket-design.json", mimeType: "application/json", parents: [t.carpeta.id], contenido: JSON.stringify({ eventName })
    }));
    const estado = await t.activar(t.a, "Subtitle", "Junto al lago");
    assert.match(estado, /varios diseños/);
    assert.ok(copias.every(f => !f.trashed && f.version === 1));
    copias[0].parents = [t.d.bienvenida.id];
    await t.a.click("#entriesDesignRetryBtn");
    await t.a.waitForFunction(() => !hasPendingTicketDesign());
    const canon = JSON.parse(copias[1].contenido);
    assert.equal(canon.eventName, "Segundo");
    assert.equal(canon.subtitle, "Junto al lago");
    assert.equal(copias[0].version, 1);
    limpio(t.a, t.b);
  });

  prueba("Drive puede tardar en listar el primer archivo sin que se vuelva a subir", async e => {
    const t = await preparar(e);
    let esperado = false;
    t.d.google.fallar({ si: /q=.*ticket-design/, despues: (_, datos) => {
      if (!esperado && datos.files.length) { esperado = true; datos.files = []; }
    } });
    assert.equal(await t.activar(t.b, "Subtitle", "Junto al lago"), "Guardado en Drive");
    assert.ok(esperado);
    assert.equal(t.archivos().length, 1);
    assert.equal(JSON.parse(t.archivos()[0].contenido).subtitle, "Junto al lago");
    limpio(t.a, t.b);
  });

  prueba("si desaparece el primer archivo, no se retira la única copia que sigue en su sitio", async e => {
    const t = await preparar(e);
    await crearALaVez(t, () => {
      // El otro archivo se mueve cuando Drive ya ha respondido a las dos creaciones.
      t.d.google.fallar({ si: /permissions/, metodo: "GET", veces: 1, antes: () => {
        t.archivos()[0].parents = [t.d.bienvenida.id];
      } });
    });
    assert.equal(t.archivos()[0].parents[0], t.d.bienvenida.id);
    assert.ok(t.archivos().every(f => !f.trashed && f.version === 1));
    assert.equal(t.archivos()[1].parents[0], t.carpeta.id);
  });

  for (const [campo, valor] of [["Subtitle", "Al aire libre"], ["EventName", "La tarde"]]) {
    prueba("aparece un diseño al guardar por primera vez " + (campo === "Subtitle" ? "el subtítulo" : "el título"), async e => {
      const t = await preparar(e);
      let escritor;
      t.d.google.fallar({ si: /q=.*ticket-design/, usuario: "ana", veces: 1, despues: async () => {
        escritor = await t.activar(t.b, "EventName", "Primavera");
      } });
      const estado = await t.activar(t.a, campo, valor);
      assert.equal(escritor, "Guardado en Drive");
      assert.equal(t.archivos().length, 1);
      const guardado = JSON.parse(t.archivos()[0].contenido);
      assert.equal(guardado.eventName, "Primavera");
      if (campo === "Subtitle") {
        assert.equal(estado, "Guardado en Drive");
        assert.equal(guardado.subtitle, valor);
        assert.equal(await t.a.inputValue("#entriesDesignEventName"), guardado.eventName);
      } else {
        assert.match(estado, /Sin guardar en Drive/);
        assert.equal(await t.a.inputValue("#entriesDesignEventName"), valor);
        assert.ok(await t.a.isVisible("#entriesDesignRetryBtn"));
      }
      limpio(t.a, t.b);
    });
  }

  for (const mismo of [false, true]) {
    prueba("dos personas cargan el primer logo " + (mismo ? "en el mismo hueco" : "en huecos distintos"), async e => {
      const t = await preparar(e);
      const cargar = async (p, indice, color) => {
        const base64 = await p.evaluate(color => {
          const lienzo = document.createElement("canvas");
          const ctx = lienzo.getContext("2d");
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, lienzo.width, lienzo.height);
          return lienzo.toDataURL().split(",")[1];
        }, color);
        await p.setInputFiles("#entriesLogoInput" + indice, {
          name: "logo.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64")
        });
        await p.waitForFunction(() => !state.ticketDesignSession.guardado && !state.ticketDesignSession.lecturasLogo.some(Boolean));
      };
      t.d.google.fallar({ si: /q=.*ticket-design/, usuario: "ana", veces: 1, despues: async () => {
        await cargar(t.b, mismo ? 0 : 1, "red");
      } });
      await cargar(t.a, 0, "blue");
      assert.equal(t.archivos().length, 1);
      const logos = JSON.parse(t.archivos()[0].contenido).logos;
      assert.match(logos[0], /^data:image/);
      if (mismo) {
        assert.equal(t.archivos()[0].version, 1);
        assert.ok(await t.a.isVisible("#entriesDesignRetryBtn"));
      } else {
        assert.match(logos[1], /^data:image/);
        assert.notEqual(logos[0], logos[1]);
        assert.equal(await t.a.textContent("#entriesDesignSaveStatus"), "Guardado en Drive");
      }
      limpio(t.a, t.b);
    });
  }
};
