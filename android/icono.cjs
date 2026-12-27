// Dibuja el icono de la app a partir del logo de la web (paella.svg). Ejecutar si el logo cambia:
//   node android/icono.cjs   (necesita Playwright)
// El plato ocupa la zona segura del icono adaptable: 66 de sus 108 dp, asas incluidas.
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const res = path.join(__dirname, "app/src/main/res");
const logo = "data:image/svg+xml;base64," + fs.readFileSync(path.join(__dirname, "../paella.svg")).toString("base64");
const ANCHO = 526, CENTRO = [280, 260], CAJA = [560, 520]; // medidas del plato dentro de paella.svg
// La pantalla de inicio muestra el mismo dibujo a 288 dp; el resto, a 108 dp.
const salidas = [["drawable-xhdpi/ic_launcher_foreground.webp", 216], ["drawable-xxhdpi/ic_launcher_foreground.webp", 324],
  ["drawable-xxxhdpi/ic_launcher_foreground.webp", 432], ["drawable-xxhdpi/splash_paella.webp", 864]];
(async () => {
  const navegador = await chromium.launch(), p = await navegador.newPage();
  for (const [archivo, lado] of salidas) {
    const datos = await p.evaluate(async ({ logo, lado, ANCHO, CENTRO, CAJA }) => {
      const img = new Image(); img.src = logo; await img.decode();
      const c = document.createElement("canvas"); c.width = c.height = lado;
      const e = lado * 66 / 108 / ANCHO, x = c.getContext("2d");
      x.imageSmoothingQuality = "high";
      x.drawImage(img, lado / 2 - CENTRO[0] * e, lado / 2 - CENTRO[1] * e, CAJA[0] * e, CAJA[1] * e);
      return c.toDataURL("image/webp", 0.86).split(",")[1];
    }, { logo, lado, ANCHO, CENTRO, CAJA });
    const destino = path.join(res, archivo);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, Buffer.from(datos, "base64"));
    console.log(archivo, fs.statSync(destino).size);
  }
  await navegador.close();
})();
