"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, hasta, limpio } = require("../apoyo/pasos");

async function abrir(e, usuario = "ana", ancho = 390) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, usuario, { ancho });
  await abrirGrupos(p, d);
  await irA(p, "entries");
  await p.click("#entradasDisenoBtn");
  await p.waitForSelector("#entriesDesignPreview");
  return { p, d };
}
function archivo(d) {
  const f = [...d.google.archivos.values()].find(f => /json/.test(f.mimeType) && !f.trashed);
  return f && JSON.parse(String(f.contenido));
}
async function logo(p, color) {
  const datos = await p.evaluate(color => {
    const lienzo = document.createElement("canvas");
    lienzo.width = 800;
    lienzo.height = 200;
    const c = lienzo.getContext("2d");
    c.fillStyle = color;
    c.fillRect(0, 0, 800, 200);
    return lienzo.toDataURL().split(",")[1];
  }, color);
  return { name: "logo.png", mimeType: "image/png", buffer: Buffer.from(datos, "base64") };
}

module.exports = prueba => {
  for (const compatibilidad of [false, true]) {
    prueba("un lote reutiliza cada logo sin intercambiar sus huecos" + (compatibilidad ? " sin fromBase64" : ""), async e => {
      const { p } = await abrir(e);
      const r = await p.evaluate(async compatibilidad => {
        await loadTicketLibraries();
        const c = document.createElement("canvas");
        c.width = 120;
        c.height = 70;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "green";
        ctx.fillRect(0, 0, c.width, c.height);
        const png = c.toDataURL();
        ctx.fillStyle = "red";
        ctx.fillRect(0, 0, c.width, c.height);
        const jpg = c.toDataURL("image/jpeg");
        const personas = Array.from({ length: 10 }, (_, i) => ({ code: "PAE-PRUEBA" + i }));
        const original = window.jspdf.jsPDF, nativo = Uint8Array.fromBase64;
        const datos = new Set(), llamadas = [];
        if (compatibilidad) Uint8Array.fromBase64 = undefined;
        window.jspdf.jsPDF = function (...args) {
          const doc = new original(...args), poner = doc.addImage.bind(doc);
          doc.addImage = (...a) => {
            datos.add(a[0]);
            llamadas.push([a[1], a[6]]);
            return poner(...a);
          };
          return doc;
        };
        try {
          await dibujarEntradas(personas, { logos: [png, jpg, png] });
          return { imagenes: [...datos].map(bytes => bytes instanceof Uint8Array ? bytes[0] : null), llamadas };
        } finally {
          window.jspdf.jsPDF = original;
          if (compatibilidad) Uint8Array.fromBase64 = nativo;
        }
      }, compatibilidad);
      assert.deepEqual(r.imagenes, [137, 255]);
      assert.equal(r.llamadas.length, 30);
      assert.equal(new Set(r.llamadas.map(a => a[1])).size, 2);
      for (const [i, llamada] of r.llamadas.entries()) {
        assert.deepEqual(llamada, r.llamadas[i % 3 === 1 ? 1 : 0]);
        assert.equal(llamada[0], i % 3 === 1 ? "JPEG" : "PNG");
      }
      limpio(p);
    });
  }

  prueba("los tres logotipos se pueden elegir, ver y quitar desde el diseñador de Entradas", async e => {
    const { p, d } = await abrir(e);
    for (const i of [0, 1, 2]) {
      const imagen = await logo(p, ["red", "green", "blue"][i]);
      const [selector] = await Promise.all([
        p.waitForEvent("filechooser", { timeout: 6000 }),
        p.click("#entriesLogoDrop" + i)
      ]);
      await selector.setFiles(imagen);
      await p.waitForSelector("#entriesLogoClear" + i + ":visible", { timeout: 6000 });
      await hasta(() => archivo(d)?.logos[i], "imagen en Drive");
      assert.match(await p.locator("#entriesLogoDrop" + i).evaluate(n => n.style.backgroundImage), /data:image\/png/);
    }
    const antes = archivo(d).logos;
    assert.equal(new Set(antes).size, 3);
    await irA(p, "groups");
    await irA(p, "entries");
    await p.click("#entradasDisenoBtn");
    await p.click("#entriesLogoClear1");
    await hasta(() => archivo(d).logos[1] === "", "cambia solo el logo central");
    assert.deepEqual(archivo(d).logos, [antes[0], "", antes[2]]);
    await p.waitForFunction(() => document.querySelectorAll("#entriesDesignPreview image").length === 3);
    assert.ok(await p.isVisible("#entriesLogoDrop1 .ic"));
    limpio(p);
  });

  prueba("Entrada de prueba descarga una sola página sin emitir invitaciones ni tocar la hoja", async e => {
    const { p, d } = await abrir(e, "ana", 1200);
    const antes = JSON.stringify(d.google.filas(d.hoja.id, d.PESTANA));
    const [descarga] = await Promise.all([
      p.waitForEvent("download", { timeout: 8000 }),
      p.click("#entriesDesignTestBtn")
    ]);
    assert.equal(descarga.suggestedFilename(), "entrada-prueba.pdf");
    const pdf = fs.readFileSync(await descarga.path()).toString("latin1");
    assert.equal((pdf.match(/\/Type \/Page\b/g) || []).length, 1);
    assert.equal(JSON.stringify(d.google.filas(d.hoja.id, d.PESTANA)), antes);
    assert.equal(d.google.avisos.length, 0);
    assert.equal(archivo(d), undefined);
    limpio(p);
  });

  prueba("una cuenta lectora puede revisar y probar el diseño pero no editarlo", async e => {
    const { p, d } = await abrir(e, "carles");
    assert.equal(await p.evaluate(() => state.canEdit), false);
    assert.equal(await p.locator("#disenoView input:enabled, #disenoView .diseno-logo button:enabled:visible, #entriesDesignResetBtn:enabled:visible").count(), 0);
    assert.ok(await p.isEnabled("#entriesDesignTestBtn"));
    assert.equal(archivo(d), undefined);
    limpio(p);
  });

  prueba("una imagen que termina tarde no cambia el diseño de la siguiente paella", async e => {
    const { p, d } = await abrir(e);
    await p.evaluate(() => {
      window.lenta = Promise.withResolvers();
      resizeLogoImage = () => { lenta.iniciada = true; return lenta.promise; };
    });
    await p.setInputFiles("#entriesLogoInput0", await logo(p, "blue"));
    await p.waitForFunction(() => lenta.iniciada, null, { timeout: 2000 });
    await p.evaluate(() => returnToDrive());
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.bienvenida.name + "')");
    await p.waitForFunction(() => /bienvenida/.test(state.spreadsheetTitle) && currentSheetGroupsModel());
    await irA(p, "entries");
    await p.click("#entradasDisenoBtn");
    const actual = await p.evaluate(async () => {
      lenta.resolve("data:image/png;base64,AA==");
      await lenta.promise;
      return currentTicketDesign().logos;
    });
    assert.deepEqual(actual, ["", "", ""]);
    assert.equal(archivo(d), undefined);
    limpio(p);
  });

  prueba("la muestra con tres logos respeta las mismas líneas e imágenes que la descarga de prueba", async e => {
    const { p } = await abrir(e, "ana", 320);
    const titulo = "Paellas de Ingeniería Aeroespacial y Diseño Industrial 2027";
    const subtitulo = "Fiesta de primavera de la Delegación de Estudiantes";
    for (const i of [0, 1, 2]) {
      await p.setInputFiles("#entriesLogoInput" + i, await logo(p, "blue"));
      await p.waitForSelector("#entriesLogoClear" + i + ":visible");
    }
    await p.fill("#entriesDesignEventName", titulo);
    await p.fill("#entriesDesignSubtitle", subtitulo);
    await p.waitForFunction(s => !hasPendingTicketDesign() &&
      document.querySelector("#entriesDesignPreview svg")?.getAttribute("aria-label")?.includes(s), subtitulo);
    const datos = await p.evaluate(async () => {
      const pdf = { imagenes: [], lineas: [] };
      const original = window.jspdf.jsPDF;
      window.jspdf.jsPDF = function (...args) {
        const doc = new original(...args);
        const txt = doc.text.bind(doc), img = doc.addImage.bind(doc);
        doc.text = (texto, x, y, opciones) => {
          [].concat(texto).forEach((t, i) => pdf.lineas.push([t, x, y + i * doc.getFontSize() * 25.4 / 72 * 1.15]));
          return txt(texto, x, y, opciones);
        };
        doc.addImage = (...a) => { pdf.imagenes.push(a.slice(2, 6)); return img(...a); };
        const rect = doc.rect.bind(doc);
        doc.rect = (...a) => {
          if (a[2] === a[3] && a[4] === "F") pdf.imagenes.push(a.slice(0, 4));
          return rect(...a);
        };
        return doc;
      };
      try { await sampleTicket(currentTicketDesign(), false); }
      finally { window.jspdf.jsPDF = original; }
      const muestra = document.querySelector("#entriesDesignPreview svg");
      const atributos = (n, nombres) => nombres.map(k => Number(n.getAttribute(k)));
      const imagenes = [...muestra.querySelectorAll("image")].map(n => atributos(n, ["x", "y", "width", "height"]));
      const lineas = [...muestra.querySelectorAll("text")].map(n => [n.textContent, ...atributos(n, ["x", "y"])]);
      const redondear = obj => JSON.parse(JSON.stringify(obj, (_, v) => typeof v === "number" ? +v.toFixed(5) : v));
      return { pdf: redondear(pdf), vista: redondear({ imagenes, lineas }), ancho: document.documentElement.scrollWidth };
    });
    assert.equal(datos.vista.imagenes.length, 4);
    assert.ok(datos.vista.lineas.length > 10);
    assert.deepEqual(datos.vista, datos.pdf);
    assert.equal(datos.ancho, 320);
    for (const [width, height] of [[320, 568], [360, 740], [390, 844], [568, 320], [701, 960], [1280, 800], [1920, 1080], [2560, 1440], [3840, 2160]]) {
      await p.setViewportSize({ width, height });
      const muestras = await p.locator(".diseno-color input, .logo-hueco").evaluateAll(controles =>
        controles.map(c => Math.round(c.getBoundingClientRect().top)));
      assert.equal(muestras.length, 5);
      assert.equal(new Set(muestras).size, 1, "Los dos colores y los tres logos van en una sola fila a " + width + " px");
      const fuera = await p.locator("#disenoView button:visible, #disenoView input[type=color]").evaluateAll(controles =>
        controles.filter(c => {
          const r = c.getBoundingClientRect();
          return r.width < 44 || r.height < 44 || r.x < 0 || r.right > innerWidth + 1;
        }).map(c => c.id));
      assert.deepEqual(fuera, [], "Controles a " + width + " px");
    }
    limpio(p);
  });

  prueba("restablecer mientras carga un logo cancela la edición pendiente", async e => {
    const { p, d } = await abrir(e);
    await p.evaluate(() => {
      window.lenta = Promise.withResolvers();
      resizeLogoImage = () => { lenta.iniciada = true; return lenta.promise; };
    });
    await p.setInputFiles("#entriesLogoInput1", await logo(p, "green"));
    await p.waitForFunction(() => lenta.iniciada);
    await p.click("#entriesDesignResetBtn");
    await p.evaluate(async () => { lenta.resolve("data:image/png;base64,AA=="); await lenta.promise; });
    await p.waitForFunction(() => !hasPendingTicketDesign());
    assert.deepEqual(archivo(d).logos, ["", "", ""]);
    limpio(p);
  });

  prueba("añadir y quitar un logo conserva los otros que han cambiado desde otro dispositivo", async e => {
    const { p, d } = await abrir(e);
    const q = await e.persona(d.google, "bea", { ancho: 1200 });
    await abrirGrupos(q, d);
    await irA(q, "entries");
    await q.click("#entradasDisenoBtn");
    await q.waitForSelector("#entriesDesignPreview svg");
    const agregar = async (pagina, i, color) => {
      await pagina.setInputFiles("#entriesLogoInput" + i, await logo(pagina, color));
      await pagina.waitForSelector("#entriesLogoClear" + i + ":visible");
      await pagina.waitForFunction(() => !hasPendingTicketDesign());
      return archivo(d).logos[i];
    };
    const primero = await agregar(p, 0, "red");
    const segundo = await agregar(q, 1, "green");
    assert.deepEqual(archivo(d).logos, [primero, segundo, ""]);
    await p.click("#entriesLogoClear0");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    assert.deepEqual(archivo(d).logos, ["", segundo, ""]);
    assert.ok(await p.isVisible("#entriesLogoClear1"));
    limpio(p, q);
  });

  prueba("elegir un logo mientras se lee el diseño compartido mantiene los dos anteriores", async e => {
    const { p, d } = await abrir(e);
    for (const i of [1, 2]) {
      await p.setInputFiles("#entriesLogoInput" + i, await logo(p, i === 1 ? "green" : "red"));
      await p.waitForSelector("#entriesLogoClear" + i + ":visible");
      await p.waitForFunction(() => !hasPendingTicketDesign());
    }
    const antes = archivo(d).logos;
    const q = await e.persona(d.google, "bea");
    await abrirGrupos(q, d);
    await irA(q, "entries");
    d.google.fallar({ si: /alt=media/, espera: 1500, veces: 1 });
    await q.click("#entradasDisenoBtn");
    await q.setInputFiles("#entriesLogoInput0", await logo(q, "blue"));
    await q.waitForSelector("#entriesLogoClear0:visible");
    await q.waitForFunction(() => !hasPendingTicketDesign());
    assert.ok(archivo(d).logos[0]);
    assert.deepEqual(archivo(d).logos.slice(1), antes.slice(1));
    limpio(p, q);
  });

  prueba("al salir del diseño se retiran los textos y logos de la paella sin tocar Drive", async e => {
    const { p, d } = await abrir(e);
    const titulo = "Comida de la escuela";
    await p.fill("#entriesDesignEventName", titulo);
    await p.fill("#entriesDesignSubtitle", "Turno de tarde");
    await p.fill("#entriesDesignFooterText", "Fila verde");
    await p.setInputFiles("#entriesLogoInput1", await logo(p, "red"));
    await hasta(() => archivo(d)?.logos[1], "guardar logo");
    await p.waitForFunction(() => !hasPendingTicketDesign());
    const antes = archivo(d);
    const cargado = () => p.waitForFunction(titulo =>
      document.querySelector("#entriesDesignEventName").value === titulo &&
      document.querySelector("#entriesLogoDrop1").style.backgroundImage &&
      document.querySelector("#entriesDesignPreview svg")?.getAttribute("aria-label")?.includes(titulo), titulo);
    const retirado = async () => {
      for (const campo of ["EventName", "Subtitle", "FooterText"]) {
        assert.doesNotMatch(await p.inputValue("#entriesDesign" + campo), /Comida de la escuela|Turno de tarde|Fila verde/);
      }
      assert.equal(await p.locator("#entriesDesignPreview svg, .diseno-logo .con-logo").count(), 0);
      assert.equal(await p.locator("#entriesLogoDrop1").evaluate(n => n.style.backgroundImage), "");
      assert.equal(await p.textContent("#entriesDesignSaveStatus"), "");
      assert.deepEqual(archivo(d), antes);
    };
    await cargado();
    await irA(p, "groups");
    await p.evaluate(() => returnToDrive());
    await retirado();
    await abrirGrupos(p, d);
    await irA(p, "entries");
    await p.click("#entradasDisenoBtn");
    await cargado();
    await p.evaluate(() => resetSession());
    await retirado();
    limpio(p);
  });
};
