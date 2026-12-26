# Librerías propias

Copias sin modificar de los paquetes de npm, servidas desde el propio dominio para que las entradas y el lector funcionen aunque falle una CDN.

| Archivo | Paquete | Licencia | Uso |
|---|---|---|---|
| `jspdf.umd.min.js` | jspdf 2.5.1 | MIT | PDF de las entradas |
| `qrcode.js` | qrcode-generator 1.4.4 | MIT | Dibujar el QR de cada entrada |
| `jsQR.js` | jsqr 1.4.0 | Apache-2.0 | Leer el QR donde el navegador no trae `BarcodeDetector` |
| `fuentes/` | @fontsource-variable/newsreader y public-sans 6.0.0 | OFL-1.1 | Tipografías |

`jspdf`, `qrcode` y `jsQR` se cargan solo cuando hacen falta (`loadLocalLibrary` en `index.html`).
