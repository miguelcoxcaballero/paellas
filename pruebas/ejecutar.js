#!/usr/bin/env node
"use strict";
/* node pruebas/ejecutar.js [filtro] [--serie] · ver pruebas/README.md */
const fs = require("fs"), path = require("path");
const { Entorno } = require("./apoyo/navegador");

const args = process.argv.slice(2);
const filtro = args.filter((a) => !a.startsWith("--")).join(" ").toLowerCase();
const aLaVez = args.includes("--serie") ? 1 : 4;
const LIMITE = 90000;

(async () => {
  const casos = [];
  const carpeta = path.join(__dirname, "casos");
  fs.readdirSync(carpeta).filter((f) => f.endsWith(".js")).sort().forEach((archivo) => {
    require(path.join(carpeta, archivo))((nombre, fn) => casos.push({ archivo: archivo.replace(".js", ""), nombre, fn }));
  });
  const elegidos = casos.filter((c) => (c.archivo + " " + c.nombre).toLowerCase().includes(filtro));
  const entorno = await new Entorno().abrir();
  const fallos = [], inicio = Date.now();
  let siguiente = 0;
  async function obrero() {
    while (siguiente < elegidos.length) {
      const caso = elegidos[siguiente++], propio = entorno.derivar(), t = Date.now();
      let reloj;
      try {
        await Promise.race([caso.fn(propio), new Promise((_, no) => { reloj = setTimeout(() => no(new Error("Más de " + LIMITE / 1000 + " s")), LIMITE); })]);
        console.log("  bien   " + caso.archivo + " · " + caso.nombre + " (" + ((Date.now() - t) / 1000).toFixed(1) + " s)");
      } catch (e) {
        fallos.push(caso);
        console.log("  FALLA  " + caso.archivo + " · " + caso.nombre + "\n" + String(e && e.stack || e).split("\n").slice(0, 9).map((l) => "         " + l).join("\n"));
      } finally { clearTimeout(reloj); await propio.cerrarContextos(); }
    }
  }
  await Promise.all(Array.from({ length: aLaVez }, obrero));
  await entorno.cerrar();
  console.log("\n" + (elegidos.length - fallos.length) + " de " + elegidos.length + " pruebas bien en " + Math.round((Date.now() - inicio) / 1000) + " s");
  process.exit(fallos.length || !elegidos.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
