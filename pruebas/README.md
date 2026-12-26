# Pruebas de Paellas

```
node pruebas/ejecutar.js            # todas, cuatro a la vez (algo más de un minuto)
node pruebas/ejecutar.js lector     # solo las que contengan «lector»
node pruebas/ejecutar.js --serie    # de una en una
```

Hace falta Node y Playwright con Chromium (instalado aquí o de forma global). No se conecta a Google ni a ningún otro sitio: `apoyo/google-falso.js` responde a Sheets, Drive, Forms y al acceso desde la memoria, con permisos, cuotas y correos simulados. Todas las personas son inventadas y sus correos son `@example.com`.

- `casos/*.js`: una lista de pruebas cada uno. `module.exports = (prueba) => { prueba("nombre", async (e) => { … }) }`.
- `apoyo/datos.js`: `crearDelegacion({ grupos: 60 })` (el número es opcional y rellena la primera con más grupos) devuelve tres paellas (una a medias, una cerrada y una vacía) y cuatro cuentas: `ana` propietaria, `bea` editora, `carles` solo lectura y `dani` sin acceso.
- `apoyo/navegador.js`: `e.persona(google, "ana", { ancho, recordar, hash, guion })` abre la aplicación con esa cuenta. Varias personas comparten el mismo Google falso.
- `apoyo/pasos.js`: abrir los grupos, editar, abrir una ficha…
- `apoyo/camara.js`: cámara simulada (permiso, negativa, imagen que enseña).

`google.fallar({ si: /append/, metodo: "POST", estado: 503, veces: 1 })` provoca fallos; también admite `espera`, `cortar`, `trasGuardar` (Google guarda, pero la respuesta se pierde) y `cuerpo`.

Con `PAELLAS_PROBAR_IMPRESION=1` y Poppler (`pdftoppm`) instalado, `entradas-pdf` pinta además las 23 páginas y lee cada QR.

Lo que no se puede comprobar aquí: las cuentas y cuotas reales de Google, una cámara de verdad y la aplicación de Android.
