"use strict";
/* Lo que la web le dice a la app de Android (android/README.md). */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");
const CAMARA = fs.readFileSync(path.join(__dirname, "../apoyo/camara.js"), "utf8");
// La app abre Google fuera de la web y devuelve el resultado por paellasAuth.
const PUENTE = `window.__dicho = []; window.PaellasApp = { postMessage: async (t) => {
  const m = JSON.parse(t);
  window.__dicho.push(m);
  if (m.type !== "signIn") return;
  const f = await window.__pedirFicha(), q = new URL(m.url).searchParams;
  window.paellasAuth(new URLSearchParams({ state: q.get("state"), access_token: f.ficha, expires_in: f.caduca, scope: q.get("scope") }).toString());
} };`;
const agente = (version, extras) => "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 PaellasApp/" + version + " " + extras;
const NUEVA = agente("1.0.3", "PaellasNav/1 PaellasShare/1"), ANTIGUA = agente("1.0.2", "PaellasNav/1");

async function abrir(e, userAgent) {
  const d = crearDelegacion();
  const p = await e.persona(d.google, "ana", { ancho: 390, alto: 780, guion: PUENTE + CAMARA, contexto: { userAgent }, recordar: false });
  await p.click("#loginBtn");
  await p.waitForSelector("#paellasGrid .fila:not(.es-hueco)");
  await abrirGrupos(p, d);
  return { d, p, dicho: (tipo) => p.evaluate((t) => window.__dicho.filter((m) => m.type === t), tipo) };
}

module.exports = (prueba) => {
  prueba("cada sección lleva a la app su nombre y sus dos iconos, y la web no pinta su barra", async (e) => {
    const { p, dicho } = await abrir(e, NUEVA);
    await irAqui(p, "door");
    const ultimo = (await dicho("nav")).pop();
    assert.equal(ultimo.visible, true);
    assert.equal(ultimo.active, "door");
    assert.deepEqual(ultimo.items.map((i) => i.id), ["groups", "entries", "door", "settings"]);
    for (const item of ultimo.items) {
      assert.ok(item.label);
      const caja = await p.evaluate((i) => [i.trazo, i.relleno].map((d) => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), forma = document.createElementNS(svg.namespaceURI, "path");
        forma.setAttribute("d", d); svg.appendChild(forma); document.body.appendChild(svg);
        const b = forma.getBBox(); svg.remove();
        return b.width > 300 && b.x >= 0 && b.x + b.width <= 960 && b.y >= -960 && b.y + b.height <= 0;
      }), item);
      assert.deepEqual(caja, [true, true], item.id);
    }
    assert.equal(await p.locator(".barra-abajo:visible").count(), 0);
    limpio(p);
  });

  prueba("compartir la inscripción abre el menú de Android en la app nueva y no aparece en la antigua", async (e) => {
    const { p, dicho } = await abrir(e, NUEVA);
    await p.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
    await irAqui(p, "settings");
    await p.click("[data-hacer='compartir']:visible");
    await p.waitForFunction(() => window.__dicho.some((m) => m.type === "share"));
    const [mensaje] = await dicho("share");
    assert.match(mensaje.url, /^https:\/\//);
    assert.ok(mensaje.title);
    limpio(p);
    const otra = await abrir(e, ANTIGUA);
    await otra.p.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
    await irAqui(otra.p, "settings");
    await otra.p.waitForSelector("[data-hacer='copiar']:visible");
    assert.equal(await otra.p.locator("[data-hacer='compartir']:visible").count(), 0);
    limpio(otra.p);
  });

  prueba("la pantalla sigue encendida solo mientras se escanea, en la app y en el navegador", async (e) => {
    const { p, dicho } = await abrir(e, NUEVA);
    await irAqui(p, "door");
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => window.__dicho.some((m) => m.type === "awake" && m.on));
    await p.click("#lectorCamaraBtn");
    await p.waitForFunction(() => window.__dicho.some((m) => m.type === "awake" && !m.on));
    assert.deepEqual((await dicho("awake")).map((m) => m.on), [true, false]);
    limpio(p);

    const d = crearDelegacion();
    const GUARDIA = "window.__vivas = 0; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__vivas++; return { released: false, release: async function () { if (!this.released) { this.released = true; window.__vivas--; } } }; } } });";
    const web = await e.persona(d.google, "ana", { ancho: 390, alto: 780, guion: GUARDIA + CAMARA });
    await abrirGrupos(web, d);
    await irA(web, "door");
    await web.click("#lectorCamaraBtn");
    await web.waitForFunction(() => window.__vivas === 1 && camara && camara.stream);
    await web.click("#lectorCamaraBtn");
    await web.waitForFunction(() => window.__vivas === 0);
    limpio(web);
  });

  // La app dibuja la barra: tocarla llama a paellasNav, como hace NativeNav.
  async function irAqui(p, id) {
    await p.evaluate((i) => window.paellasNav(i), id);
    await p.waitForFunction((i) => state.spreadsheetViewMode === i, id);
    await p.waitForFunction((i) => (window.__dicho.filter((m) => m.type === "nav").pop() || {}).active === i, id);
  }
};
