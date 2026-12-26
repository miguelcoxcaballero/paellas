"use strict";
/* Servidor estático + Chromium + páginas ya conectadas al Google falso. */
const http = require("http"), fs = require("fs"), path = require("path");
const RAIZ = path.resolve(__dirname, "..", "..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".png": "image/png" };

function playwright() {
  try { return require("playwright"); } catch (_) { /* instalado de forma global */ }
  const global = require("child_process").execSync("npm root -g").toString().trim();
  return require(path.join(global, "playwright"));
}
function servir() {
  const servidor = http.createServer((pet, res) => {
    const camino = decodeURIComponent(new URL(pet.url, "http://x").pathname);
    const archivo = path.join(RAIZ, camino === "/" ? "index.html" : camino);
    if (!archivo.startsWith(RAIZ) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TIPOS[path.extname(archivo)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(archivo).pipe(res);
  });
  return new Promise((ok) => servidor.listen(0, "127.0.0.1", () => ok(servidor)));
}

class Entorno {
  async abrir() {
    this.servidor = await servir();
    this.url = "http://127.0.0.1:" + this.servidor.address().port + "/";
    this.navegador = await playwright().chromium.launch({
      // Sin un idioma UTF-8, Chromium pierde las tildes del nombre de las descargas.
      env: Object.assign({}, process.env, { LC_ALL: "C.UTF-8" }),
      // Nada sale de este ordenador: ni siquiera la conexión que Chromium adelanta al pulsar un enlace.
      args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]
    });
    this.contextos = [];
    return this;
  }
  /** Mismo servidor y navegador, con sus propios contextos: uno por prueba. */
  derivar() { const e = Object.create(this); e.contextos = []; return e; }
  async cerrarContextos() { await Promise.all(this.contextos.splice(0).map((c) => c.close().catch(() => {}))); }
  async cerrar() { await this.cerrarContextos(); await this.navegador.close(); this.servidor.close(); }

  /** Una persona con su propio navegador. opciones: ancho, alto, recordar (sesión guardada), hash, contexto. */
  async persona(google, usuario, opciones = {}) {
    const ancho = opciones.ancho || 1280;
    const contexto = await this.navegador.newContext(Object.assign({
      viewport: { width: ancho, height: opciones.alto || (ancho < 600 ? 844 : ancho < 1000 ? 1100 : 860) },
      hasTouch: ancho < 1000, isMobile: ancho < 600, locale: "es-ES", timezoneId: "Europe/Madrid",
      deviceScaleFactor: opciones.escala || 1, acceptDownloads: true, reducedMotion: opciones.conMovimiento ? "no-preference" : "reduce"
    }, opciones.contexto || {}));
    this.contextos.push(contexto);
    await google.conectar(contexto);
    await contexto.exposeFunction("__pedirFicha", () => ({ ficha: google.fichaPara(usuario), caduca: google.caducidad }));
    if (opciones.recordar !== false) await contexto.addInitScript(() => { try { if (!localStorage.getItem("__visto")) { localStorage.setItem("__visto", "1"); localStorage.setItem("paellas-auth-remember-v1", "1"); } } catch (_) { /* sin almacenamiento */ } });
    if (opciones.guion) await contexto.addInitScript(opciones.guion);
    const pagina = await contexto.newPage();
    pagina.errores = [];
    pagina.on("pageerror", (e) => pagina.errores.push("Excepción: " + e.message + "\n" + (e.stack || "").split("\n").slice(1, 4).join("\n")));
    pagina.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) pagina.errores.push("Consola: " + m.text()); });
    pagina.setDefaultTimeout(8000);
    await pagina.goto(this.url + (opciones.hash || ""));
    if (opciones.recordar !== false && !opciones.sinEsperar) await pagina.waitForSelector("#paellasGrid .fila:not(.es-hueco), #paellasEmpty:not(.hidden) .vacio-texto, #editorView:not(.hidden)", { timeout: 10000 });
    return pagina;
  }
}

/** Espera a que una condición de Node sea cierta (para mirar el Google falso). */
async function hasta(fn, mensaje, limite = 6000) {
  const fin = Date.now() + limite;
  let ultimo;
  while (Date.now() < fin) {
    try { ultimo = await fn(); if (ultimo) return ultimo; } catch (e) { ultimo = e; }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error("No ocurrió a tiempo: " + mensaje + (ultimo instanceof Error ? " (" + ultimo.message + ")" : ""));
}
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** Nada se sale por los lados de la pantalla. */
async function desbordes(pagina) {
  return pagina.evaluate(() => {
    const ancho = document.documentElement.clientWidth, malos = [];
    if (document.documentElement.scrollWidth > ancho + 1) malos.push("La página mide " + document.documentElement.scrollWidth + " de " + ancho);
    const recorta = (n) => { for (let p = n.parentElement; p && p !== document.documentElement; p = p.parentElement) { const e = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(e.overflowX)) { const r = p.getBoundingClientRect(); if (r.right <= ancho + 1 && r.left >= -1) return true; } } return false; };
    document.querySelectorAll("button, input, select, textarea, h1, h2, h3, .modal-card, .title").forEach((n) => {
      const r = n.getBoundingClientRect(), e = getComputedStyle(n);
      if (!r.width || !r.height || e.visibility === "hidden" || Number(e.opacity) === 0 || !n.checkVisibility()) return;
      if ((r.right > ancho + 1 || r.left < -1) && !recorta(n)) malos.push((n.id ? "#" + n.id : n.className) + " " + Math.round(r.left) + "–" + Math.round(r.right));
    });
    return malos.slice(0, 8);
  });
}

module.exports = { Entorno, hasta, pausa, desbordes, RAIZ };
