"use strict";
const assert = require("node:assert/strict");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

async function preparar(e, nativo = false) {
  const d = crearDelegacion();
  const guion = nativo ? `
    window.sugerencias = [];
    window.detecciones = 0;
    window.BarcodeDetector = class {
      static async getSupportedFormats() { return ["qr_code"]; }
      async detect() { detecciones++; return sugerencias.map(rawValue => ({ rawValue })); }
    };` : "window.BarcodeDetector = undefined;";
  const p = await e.persona(d.google, "ana", { ancho: 390, guion });
  await abrirGrupos(p, d);
  await irA(p, "door");
  const filas = p.locator("#lectorLista .fila-persona");
  await filas.first().waitFor();
  const [a, b] = await filas.evaluateAll(ff => ff.slice(0, 2).map(f => f.persona));
  assert.ok(a.code && b.code && a.code !== b.code);
  const comprobar = async () => {
    await p.waitForSelector("#lectorFicha:not(.hidden)", { timeout: 5000 });
    assert.match(await p.textContent("#lectorFichaTitulo"), /Varios códigos/);
    assert.equal(await p.textContent("#lectorFichaDatos"), "");
    assert.equal(await p.isVisible("#lectorConfirmarBtn"), false);
    assert.equal(d.google.pestana(d.hoja.id, "Registro de entradas")?.filas.length > 1, false);
    await p.click("#lectorSeguirBtn");
  };
  const sugerir = codigos => p.evaluate(c => { window.sugerencias = c; }, codigos);
  const esperar = async persona => {
    await p.waitForSelector("#lectorFicha:not(.hidden) strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), persona.name);
    await p.click("#lectorSeguirBtn");
  };
  return { p, a, b, comprobar, sugerir, esperar };
}

// Códigos generados por la aplicación y leídos desde una foto real del lienzo, sin cámara.
async function foto(p, codigos, vertical = false, giro = 0) {
  const imagen = await p.evaluate(async ({ codigos, vertical, giro }) => {
    await loadTicketLibraries();
    const c = document.createElement("canvas");
    c.width = vertical ? 460 : 900;
    c.height = vertical ? 900 : 460;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    if (vertical) { g.translate(460, 0); g.rotate(Math.PI / 2); }
    const lugares = codigos.length === 2 ? [[220, 232, 328], [657, 212, 85]]
      : [[160, 225, 210], [458, 180, 190], [735, 265, 182]];
    for (const [i, codigo] of codigos.entries()) {
      const img = new Image();
      img.src = createQrDataUrl(codigo);
      await img.decode();
      const [x, y, lado] = lugares[i];
      g.save();
      g.translate(x, y);
      g.rotate((i % 2 ? -1 : 1) * giro * Math.PI / 180);
      g.drawImage(img, -lado / 2, -lado / 2, lado, lado);
      g.restore();
    }
    return c.toDataURL();
  }, { codigos, vertical, giro });
  await p.setInputFiles("#lectorFoto", { name: "foto.png", mimeType: "image/png", buffer: Buffer.from(imagen.split(",")[1], "base64") });
}

module.exports = prueba => {
  prueba("una foto de entradas alineadas no confunde la franja del título con un solo código", async e => {
    const { p, a, b, comprobar, esperar } = await preparar(e);
    const pliego = async (codigos, alejar = false) => {
      const datos = await p.evaluate(async ({ codigos, alejar }) => {
        await loadTicketLibraries();
        const c = document.createElement("canvas");
        c.width = 624;
        c.height = codigos.length === 4 ? 870 : 435;
        const g = c.getContext("2d");
        g.fillStyle = "#333";
        g.fillRect(0, 0, c.width, c.height);
        for (const [i, codigo] of codigos.entries()) {
          const x = 6 + (i % 2) * 312, y = 6 + Math.floor(i / 2) * 435;
          g.save();
          if (alejar && i === 1) {
            g.translate(x + 150, y + 211);
            g.rotate(Math.PI / 30);
            g.scale(.62, .62);
            g.translate(-x - 150, -y - 211);
          }
          g.fillStyle = "white";
          g.fillRect(x, y, 300, 423);
          g.fillStyle = "#b45309";
          g.fillRect(x, y, 300, 75);
          const img = new Image();
          img.src = createQrDataUrl(codigo);
          await img.decode();
          g.drawImage(img, x + 163, y + 90, 112, 112);
          g.restore();
        }
        return c.toDataURL("image/jpeg", .84);
      }, { codigos, alejar });
      await p.setInputFiles("#lectorFoto", { name: "entradas.jpg", mimeType: "image/jpeg", buffer: Buffer.from(datos.split(",")[1], "base64") });
    };
    await pliego([a.code, b.code]);
    await comprobar();
    await pliego([a.code, a.code, a.code, b.code]);
    await comprobar();
    await pliego([b.code, a.code], true);
    await comprobar();
    await pliego([a.code, a.code]);
    await esperar(a);
    limpio(p);
  });

  prueba("una impresión pequeña que pierde definición al ampliarla se comprueba a tamaño original", async e => {
    const { p, a, b, comprobar } = await preparar(e);
    await p.evaluate(async buscado => {
      await loadLocalLibrary("jsQR.js", "jsQR");
      const leer = window.jsQR;
      window.jsQR = (pixeles, ancho, alto) => {
        const qr = leer(pixeles, ancho, alto);
        // Solo la segunda entrada pierde nitidez al ampliar el recorte de 85 píxeles.
        return qr?.data === buscado && Math.max(ancho, alto) > 240 ? null : qr;
      };
    }, b.code);
    await foto(p, [a.code, b.code]);
    await comprobar();
    limpio(p);
  });
  prueba("una entrada repetida en la foto no oculta el código de otra persona", async e => {
    const { p, a, b, comprobar } = await preparar(e);
    await foto(p, [a.code, a.code, b.code]);
    await comprobar();
    await foto(p, [a.code, a.code, a.code], true);
    await p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), a.name);
    limpio(p);
  });

  prueba("dos entradas y un cartel girados se distinguen de una entrada con dos carteles", async e => {
    const { p, a, b, comprobar } = await preparar(e);
    const cartel = "https://example.com/";
    await foto(p, [a.code, cartel, b.code], true, -17);
    await comprobar();
    await foto(p, [cartel, b.code, "https://example.com/horarios"], false, 11);
    await p.waitForSelector("#lectorFichaDatos strong", { timeout: 5000 });
    assert.equal(await p.textContent("#lectorFichaDatos strong"), b.name);
    limpio(p);
  });

  prueba("un segundo código pequeño cuenta aunque esté en el otro extremo de la foto", async e => {
    const { p, a, b, comprobar } = await preparar(e);
    await foto(p, [a.code, b.code]);
    await comprobar();
    await foto(p, [b.code, a.code], true, 11);
    await comprobar();
    limpio(p);
  });

  prueba("una foto que el navegador no reconoce se intenta leer localmente y la siguiente conserva ambos lectores", async e => {
    const { p, a, b, sugerir, esperar } = await preparar(e, true);
    await foto(p, [a.code]);
    await esperar(a);
    await sugerir([b.code]);
    await foto(p, []);
    await esperar(b);
    assert.equal(await p.evaluate(() => detecciones), 2);
    limpio(p);
  });

  prueba("si el navegador solo detecta el cartel, la entrada también se busca en la foto", async e => {
    const { p, a, sugerir, esperar } = await preparar(e, true);
    const cartel = "https://example.com/cartel";
    await sugerir([cartel]);
    await foto(p, [cartel, a.code, cartel]);
    await esperar(a);
    limpio(p);
  });

  prueba("si cada lector encuentra una entrada diferente se pide una sola", async e => {
    const { p, a, b, sugerir, comprobar } = await preparar(e, true);
    await sugerir([a.code]);
    await foto(p, [b.code]);
    await comprobar();
    await foto(p, [a.code, b.code]);
    await comprobar();
    limpio(p);
  });

  prueba("el mismo código en un enlace y por separado corresponde a una única persona", async e => {
    const { p, b, sugerir, esperar } = await preparar(e, true);
    const enlace = "https://example.com/?entrada=" + b.code.toLowerCase();
    await sugerir([enlace, b.code]);
    await foto(p, [b.code]);
    await esperar(b);
    await p.fill("#lectorBuscar", enlace + " " + b.code);
    await p.press("#lectorBuscar", "Enter");
    await esperar(b);
    limpio(p);
  });

  prueba("dos resultados nativos distintos bastan para rechazar una foto sin cargar otro lector", async e => {
    const { p, a, b, sugerir, comprobar } = await preparar(e, true);
    await sugerir([a.code, b.code]);
    await foto(p, [a.code]);
    await comprobar();
    assert.equal(await p.evaluate(() => typeof window.jsQR), "undefined");
    limpio(p);
  });

  prueba("sin conexión para cargar el segundo lector se conserva la lectura del navegador", async e => {
    const { p, a, sugerir, esperar } = await preparar(e, true);
    await p.route("**/lib/jsQR.js", r => r.abort());
    await sugerir([a.code]);
    await foto(p, [a.code]);
    await esperar(a);
    limpio(p);
  });
};
