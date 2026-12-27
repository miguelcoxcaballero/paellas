"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const guion = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");

async function abrir(e, ancho = 390) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho, guion });
  await abrirGrupos(p, d);
  await irA(p, "door");
  await p.waitForSelector("#lectorLista li");
  await p.click("#lectorCamaraBtn");
  await p.waitForSelector("#lectorCamara.encendida");
  await p.evaluate(() => document.fonts.ready);
  return p;
}

async function cabe(p, selector) {
  const r = await p.locator(selector).first().boundingBox();
  const { width, height } = p.viewportSize();
  assert.ok(r && r.x >= -1 && r.y >= -1 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1,
    selector + " fuera de " + width + "×" + height + ": " + JSON.stringify(r));
}

async function tamano(p, width, height) {
  await p.setViewportSize({ width, height });
  await p.waitForFunction(h => innerHeight === h, height);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
}

module.exports = prueba => {
  prueba("girar el móvil permite leer el código y buscar sin desplazar los controles", async e => {
    const p = await abrir(e);
    for (const [w, h] of [[320,568], [520,320], [568,320], [640,360], [740,360], [844,390], [390,844]]) {
      await tamano(p, w, h);
      for (const sel of ["#lectorCamaraBtn", "#lectorBuscar", "#lectorLista button"]) await cabe(p, sel);
      const camara = await p.locator("#lectorCamara").boundingBox();
      assert.ok(Math.min(camara.width, camara.height) >= 160);
      assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 1);
    }
    limpio(p);
  });

  prueba("con el teclado abierto queda a la vista el primer resultado y se puede tocar", async e => {
    const p = await abrir(e);
    const buscar = p.locator("#lectorBuscar");
    await buscar.tap();
    await tamano(p, 390, 396);
    const nombre = await p.locator("#lectorLista .persona-nombre").first().innerText();
    await buscar.fill(nombre);
    await cabe(p, "#lectorBuscar");
    await cabe(p, "#lectorLista button");
    await p.locator("#lectorLista button").first().tap();
    await p.waitForSelector("#lectorFicha");
    await cabe(p, "#lectorSeguirBtn");
    assert.ok((await p.textContent("#lectorFichaDatos")).includes(nombre));
    limpio(p);
  });

  for (const activa of [true, false]) {
    prueba("el teclado superpuesto deja buscar y elegir a la persona con la cámara " + (activa ? "activa" : "apagada"), async e => {
      const p = await abrir(e);
      if (!activa) await p.tap("#lectorCamaraBtn");
      const campo = p.locator("#lectorBuscar"), fila = p.locator("#lectorLista .persona-fila").first();
      const nombre = await fila.locator(".persona-nombre").innerText();
      // Aquí solo cambia la parte visible de la página, como al escribir en el móvil.
      for (const [w, h, alto] of [[320,568,280], [390,844,396], [568,320,196], [844,390,232], [1024,768,400]]) {
        await tamano(p, w, h);
        await campo.focus();
        await p.evaluate(altura => {
          Object.defineProperty(visualViewport, "height", { get: () => altura, configurable: true });
          visualViewport.dispatchEvent(new Event("resize"));
        }, alto);
        await p.waitForFunction(() => document.documentElement.classList.contains("keyboard-open"));
        await campo.fill(nombre);
        for (const control of [campo, fila, p.locator("#lectorLista .cobro").first(), ...(activa ? [p.locator("#lectorCamaraBtn")] : [])]) {
          const sitio = await control.evaluate(el => {
            const r = el.getBoundingClientRect();
            const centro = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return { alto: r.height, abajo: r.bottom, libre: el.contains(centro) && r.top >= 0 };
          });
          assert.ok(sitio.libre && sitio.alto >= 44 && sitio.abajo <= alto + 1, w + "×" + alto + " " + control + " " + JSON.stringify(sitio));
        }
        assert.equal(await p.evaluate(() => camaraFalsa.vivas()), Number(activa));
        await fila.tap();
        await p.waitForSelector("#lectorFicha");
        assert.ok((await p.textContent("#lectorFichaDatos")).includes(nombre));
        await p.evaluate(() => {
          delete visualViewport.height;
          visualViewport.dispatchEvent(new Event("resize"));
        });
        await p.waitForFunction(() => !document.documentElement.classList.contains("keyboard-open"));
        await p.keyboard.press("Escape");
        await p.waitForSelector("#lectorFicha", { state: "hidden" });
        await campo.fill("");
        await campo.blur();
      }
      limpio(p);
    });
  }

  for (const activa of [true, false]) {
    prueba("el recuento de Puerta cabe en el anillo con la cámara " + (activa ? "activa" : "apagada"), async e => {
      const p = await abrir(e);
      if (!activa) await p.tap("#lectorCamaraBtn");
      const vistas = [[320,568], [500,320], [568,320], [390,844], [844,390], [1920,1080], [2560,1440], [3840,2160]];
      if (activa) vistas.push([320,568,280], [844,390,232]);
      for (const [w, h, alto] of vistas) {
        await tamano(p, w, h);
        if (alto) {
          await p.evaluate(v => {
            Object.defineProperty(visualViewport, "height", { get: () => v, configurable: true });
            visualViewport.dispatchEvent(new Event("resize"));
          }, alto);
          await p.waitForFunction(() => document.documentElement.classList.contains("keyboard-open"));
        }
        const medidas = await p.evaluate(() => {
          const caja = document.getElementById("lectorCuenta"), campo = document.getElementById("lectorBuscar");
          const original = lector.gente, persona = original.find(g => canEmitTicketsForPaymentStatus(g.pago.status));
          try {
            // Solo cambia el recuento. La búsqueda evita dibujar miles de filas repetidas.
            campo.value = "sin resultados";
            return [[2700, 2700], [123, 456], [0, 100], [99, 99]].map(([dentro, total]) => {
              lector.gente = Array.from({ length: total }, (_, i) => ({ ...persona, dentro: i < dentro }));
              pintarLector();
              const anillo = caja.querySelector("svg").getBoundingClientRect(), texto = caja.querySelector("p");
              const rango = document.createRange();
              rango.selectNodeContents(texto);
              const r = rango.getBoundingClientRect(), boton = document.getElementById("lectorCamaraBtn").getBoundingClientRect();
              const x = (anillo.left + anillo.right) / 2, y = (anillo.top + anillo.bottom) / 2;
              const extremo = Math.hypot(Math.max(x - r.left, r.right - x), Math.max(y - r.top, r.bottom - y));
              const radio = Math.min(anillo.width, anillo.height) * (54 - 4.5) / 120;
              return { dentro, total, cabe: r.width > 0 && extremo <= radio + 1,
                libre: anillo.right <= boton.left || anillo.bottom <= boton.top,
                visible: texto.textContent, anuncio: caja.querySelector("[aria-live]").textContent };
            });
          } finally {
            lector.gente = original;
            campo.value = "";
            pintarLector();
          }
        });
        for (const m of medidas) {
          assert.ok(m.cabe && m.libre, w + "×" + h + " " + JSON.stringify(m));
          assert.equal(m.visible, m.dentro + (m.total < 100 ? "/" : " de ") + m.total);
          assert.equal(m.anuncio, "Han entrado " + m.dentro + " de " + m.total);
        }
      }
      limpio(p);
    });
  }

  prueba("el buscador y la primera fila quedan sobre la navegación al parar la cámara", async e => {
    const p = await abrir(e);
    const buscar = p.locator("#lectorBuscar"), iniciar = p.locator("#lectorCamaraBtn");
    const foto = p.locator(".puerta .barra label"), persona = p.locator("#lectorLista .persona-fila").first();
    for (const [w, h] of [[320,568], [390,396], [420,320], [500,320], [568,320], [640,360], [761,400], [844,390]]) {
      await tamano(p, w, h);
      const antes = await buscar.boundingBox();
      for (const encendida of [true, false]) {
        const zona = await p.locator("#puertaView").boundingBox();
        const menu = await p.locator(".barra-abajo").boundingBox();
        const limite = Math.min(zona.y + zona.height, menu?.y ?? h);
        const sitio = await buscar.boundingBox();
        assert.ok(Math.abs((await foto.boundingBox()).y - sitio.y) < 2, "Foto ocupa una fila en " + w);
        if (w >= 420) assert.deepEqual(sitio, antes, "Buscar se desplaza al parar en " + w);
        for (const control of [buscar, foto, iniciar, persona, p.locator("#lectorLista .cobro").first()]) {
          const r = await control.boundingBox();
          assert.ok(r.y >= zona.y - 1 && r.y + r.height <= limite + 1 && r.height >= 44,
            control + " tapado en " + w + "×" + h + " con cámara " + encendida);
        }
        await iniciar.tap();
        await p.waitForSelector("#lectorCamara.encendida", { state: encendida ? "hidden" : "visible" });
      }
    }
    await persona.tap();
    await p.waitForSelector("#lectorFicha");
    assert.ok((await p.textContent("#lectorFichaDatos")).includes(await persona.locator(".persona-nombre").innerText()));
    limpio(p);
  });

  prueba("apagar la cámara deja sitio para la lista y encenderla recupera la vista", async e => {
    const p = await abrir(e);
    await p.tap("#lectorCamaraBtn");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 0);
    assert.equal(await p.isVisible("#lectorCamara"), false);
    await cabe(p, "#lectorLista li:nth-child(3) button");
    await tamano(p, 320, 568);
    await p.tap("#lectorCamaraBtn");
    await p.waitForSelector("#lectorCamara.encendida");
    assert.equal(await p.evaluate(() => camaraFalsa.vivas()), 1);
    await cabe(p, "#lectorBuscar");
    limpio(p);
  });

  prueba("Escape cierra el resultado y devuelve el foco a la persona", async e => {
    const p = await abrir(e, 1280);
    const fila = p.locator("#lectorLista button").first();
    await fila.focus();
    await p.keyboard.press("Enter");
    await p.waitForSelector("#lectorFicha");
    assert.equal(await p.evaluate(() => document.activeElement.id), "lectorConfirmarBtn");
    await p.keyboard.press("Escape");
    assert.ok(await fila.evaluate(f => document.activeElement === f));
    limpio(p);
  });
};
