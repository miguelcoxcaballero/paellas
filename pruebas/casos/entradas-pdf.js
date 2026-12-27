"use strict";
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { inflateSync } = require("node:zlib");
const { crearDelegacion } = require("../apoyo/datos");
const { abrirGrupos, irA, limpio } = require("../apoyo/pasos");

// Con PAELLAS_PROBAR_IMPRESION=1, Poppler pinta cada página completa a ancho de móvil.
// Las imágenes se pasan en memoria al mismo lector de fotos que utiliza la puerta.
async function comprobarImpresion(p, pdf, codigos) {
  for (const [i, codigo] of codigos.entries()) {
    const png = execFileSync("pdftoppm", [
      "-f", String(i + 1), "-singlefile", "-scale-to-x", "320", "-scale-to-y", "-1", "-png", "-"
    ], { input: pdf, stdio: "pipe" });
    const leido = await p.evaluate(async imagen => {
      const foto = new Image();
      foto.src = "data:image/png;base64," + imagen;
      await foto.decode();
      const leer = await detectorQr();
      return leer(foto, foto.naturalWidth, foto.naturalHeight);
    }, png.toString("base64"));
    assert.equal(leido, codigo, "El QR de la página " + (i + 1) + " no corresponde a su entrada");
  }
}

module.exports = prueba => {
  prueba("las 23 entradas se imprimen con los QR vectoriales y sin un PNG por página", async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { ancho: 375 });
    await abrirGrupos(p, d);
    await irA(p, "entries");
    const resultado = await p.evaluate(async () => {
      const grupos = currentSheetGroupsModel().groups.filter(g => canEmitTicketsForPaymentStatus(g.payment.status));
      const personas = await emitirEntradas(grupos.map(g => g.id));
      const diseno = await disenoParaEntradas();
      const pdf = await dibujarEntradas(personas, diseno);
      const individual = await dibujarEntradas(personas.slice(0, 1), diseno);
      const lector = new FileReader();
      const url = await new Promise((ok, fallo) => {
        lector.onload = () => ok(lector.result);
        lector.onerror = fallo;
        lector.readAsDataURL(pdf);
      });
      return { codigos: personas.map(p => p.code), datos: url.split(",")[1], individual: individual.size };
    });
    assert.equal(new Set(resultado.codigos).size, 23);
    assert.ok(resultado.individual < 64 * 1024, "Una entrada sin logos ocupa " + resultado.individual + " bytes");
    const pdf = Buffer.from(resultado.datos, "base64");
    assert.ok(pdf.length < 96 * 1024, "La descarga completa ocupa " + pdf.length + " bytes");
    const texto = pdf.toString("latin1");
    assert.equal((texto.match(/\/Type \/Page\b/g) || []).length, 23);
    assert.doesNotMatch(texto, /\/Subtype \/Image\b/);
    const flujos = [...texto.matchAll(/\bstream\n([\s\S]*?)\nendstream/g)];
    assert.equal(flujos.length, 23);
    for (const [, datos] of flujos) {
      const tinta = inflateSync(Buffer.from(datos, "latin1")).toString("latin1");
      assert.ok((tinta.match(/ re\n/g) || []).length > 50, "Faltan los trazos del código");
    }
    if (process.env.PAELLAS_PROBAR_IMPRESION === "1") {
      await comprobarImpresion(p, pdf, resultado.codigos);
    }
    limpio(p);
  });

  prueba("el PDF conserva los acentos combinados y los alfabetos que faltan en Helvetica", async e => {
    const d = crearDelegacion(), p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    await irA(p, "entries");
    const nombres = ["Comissio\u0301", "Łódź", "Știință", "Δοκιμή", "Проєкт", "制造与设计组", "Đội", "文字排版設計與資訊科技代表部學生團隊"];
    const { datos, codigos, etiquetas, cruces } = await p.evaluate(async textos => {
      await loadTicketLibraries();
      const lista = textos.map((name, i) => ({ name, groupTitle: "Grupo de prueba", code: "PAE-PRUEBA0" + i, role: "asistente", number: "03" }));
      const opciones = { eventName: "Jornada técnica" };
      const pdf = await drawTicketPages(lista, opciones);
      const etiquetas = [], cruces = [];
      for (const persona of lista) {
        const svg = await drawTicketPages([persona], { ...opciones, preview: true });
        document.body.append(svg);
        const qr = svg.querySelector("image").getBBox();
        for (const texto of svg.querySelectorAll("text")) {
          const caja = texto.getBBox();
          if (caja.y < qr.y + qr.height && caja.y + caja.height > qr.y && caja.x + caja.width > qr.x) cruces.push(texto.textContent);
        }
        etiquetas.push(svg.textContent);
        svg.remove();
      }
      const lector = new FileReader();
      const datos = await new Promise((ok, fallo) => {
        lector.onload = () => ok(lector.result.split(",")[1]);
        lector.onerror = fallo;
        lector.readAsDataURL(pdf);
      });
      return { codigos: lista.map(x => x.code), datos, etiquetas, cruces };
    }, nombres);
    const pdf = Buffer.from(datos, "base64");
    assert.deepEqual(cruces, [], "El texto invade el QR de la vista previa");
    for (const [i, nombre] of nombres.entries()) assert.ok(etiquetas[i].includes(nombre.normalize("NFC")));
    // Cada línea especial conserva su texto también en visores que solo leen ToUnicode.
    const bloques = Array.from(pdf.toString("latin1").matchAll(/\bstream\n([\s\S]*?)\nendstream/g), m =>
      inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"));
    const etiquetasPdf = bloques.filter(s => s.includes("beginbfchar")).map(s =>
      Array.from(s.matchAll(/^<[0-9a-f]{2}> <([0-9a-f]+)>$/gmi), m => Buffer.from(m[1], "hex").swap16().toString("utf16le")).join(""));
    assert.equal(etiquetasPdf.join(""), nombres.slice(1).join(""));
    if (process.env.PAELLAS_PROBAR_IMPRESION === "1") {
      const fuentes = execFileSync("pdffonts", ["-"], { input: pdf }).toString();
      assert.equal(fuentes.match(/^Courier\s+.*\byes\s+\d+\s+0\s*$/gm)?.length, etiquetasPdf.length);
      const paginas = execFileSync("pdftotext", ["-enc", "UTF-8", "-", "-"], { input: pdf }).toString().split("\f");
      for (const [i, nombre] of nombres.entries()) assert.ok(paginas[i].replace(/\s/g, "").includes(nombre.normalize("NFC")), paginas[i]);
      await comprobarImpresion(p, pdf, codigos);
    }
    limpio(p);
  });

  prueba("salir durante un lote interrumpe el dibujo antes de imprimir las siguientes entradas", async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { ancho: 390 });
    await abrirGrupos(p, d);
    await irA(p, "entries");
    const resultado = await p.evaluate(async () => {
      await loadTicketLibraries();
      const lista = Array.from({ length: 60 }, (_, i) => ({ code: "PAE-TURNO" + i, role: "asistente" }));
      const qr = window.qrcode, ahora = performance.now.bind(performance);
      let dibujadas = 0, alPulsar = 0, regreso, cancelada = false;
      // Simular el coste de cada página sin depender de la velocidad de la máquina.
      performance.now = () => ahora() + dibujadas * 20;
      window.qrcode = (...args) => {
        if (++dibujadas === 1) setTimeout(() => {
          alPulsar = dibujadas;
          regreso = returnToDrive("paellas");
        }, 0);
        return qr(...args);
      };
      try { await dibujarEntradas(lista, {}); }
      catch (error) { if (!error.otraHoja) throw error; cancelada = true; }
      finally { window.qrcode = qr; delete performance.now; }
      return { alPulsar, dibujadas, cancelada, regreso: await regreso };
    });
    assert.equal(resultado.alPulsar, 1);
    assert.equal(resultado.dibujadas, 1);
    assert.ok(resultado.regreso && resultado.cancelada);
    limpio(p);
  });

  prueba("el título, los tres logos y los datos largos respetan el QR y el pie de página", async e => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { ancho: 390 });
    await abrirGrupos(p, d);
    await irA(p, "entries");
    const paginas = await p.evaluate(async () => {
      await loadTicketLibraries();
      const base = { name: "Prueba", groupTitle: "Grupo de prueba", code: "PAE-PRUEBA01",
        role: "asistente", number: "03", email: "ejemplo@example.com", phone: "000000000", dni: "00000000A" };
      const anchos = ["TAV".repeat(5), "Œ".repeat(9), "YA".repeat(6) + " Łódź"];
      const personas = [base, ...anchos.map(name => ({ ...base, name })), ...[60, 80, 65, 110].map((n, i) => ({
        ...base, name: i === 2 ? "W".repeat(n) : "Nombre con apellidos ".repeat(6).slice(0, n),
        groupTitle: "Nombre de grupo ".repeat(6).slice(0, [48, 65, 50, 90][i]),
        email: "m".repeat([55, 49, 64, 50][i]) + "@entradas.example.com",
        info: "Accede por la puerta principal con la entrada y el DNI. ".repeat(7).slice(0, [80, 135, 150, 340][i])
      }))];
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 80;
      const logos = Array(3).fill(canvas.toDataURL());
      const eventName = "Paellas de Ingeniería Aeroespacial y Diseño Industrial 2027";
      const modelos = [
        { eventName, subtitle: "Delegación de Estudiantes del Campus de Vera, Valencia", logos },
        { eventName: "E".repeat(60), subtitle: "X".repeat(60), logos, footerText: "W".repeat(80) },
        { eventName: "M".repeat(60), subtitle: "W".repeat(60), logos, footerText: "M".repeat(80) },
        { eventName }, { eventName: "Festa de la primavera", logos }
      ];
      // Medidas en milímetros de las operaciones reales de jsPDF, antes de comprimir.
      const original = window.jspdf.jsPDF, medidas = [];
      window.jspdf.jsPDF = function (...args) {
        const doc = new original(...args);
        const hoja = () => medidas[medidas.length - 1];
        for (const metodo of ["rect", "text", "addImage", "line"]) {
          const imprimir = doc[metodo].bind(doc);
          doc[metodo] = (...a) => {
            if (metodo === "rect" && a[4] === "F") {
              if (a[2] === a[3]) hoja().cajas.push({ x: a[0], y: a[1], w: a[2], h: a[3] });
              else medidas.push({ cabecera: a[3], cajas: [] });
            }
            if (metodo === "line") hoja().pie = a[1];
            if (metodo === "addImage") hoja().cajas.push({ x: a[2], y: a[3], w: a[4], h: a[5] });
            if (metodo === "text") {
              const [texto, x, base, opciones] = a;
              const alto = doc.getFontSize() * 25.4 / 72;
              const lineas = opciones?.maxWidth ? doc.splitTextToSize(texto, opciones.maxWidth) : [].concat(texto);
              // Al imprimir se avanza letra a letra. La ligadura Œ ocupa un cuadratín.
              const medidas = { doKerning: false, widths: { ...doc.getFont().metadata.Unicode.widths, 338: 100 } };
              lineas.forEach((s, i) => hoja().cajas.push({ x, y: base + alto * (i * 1.15 - .75),
                w: doc.getStringUnitWidth(s, medidas) * alto, h: alto * .9, s, color: doc.getTextColor() }));
            }
            return imprimir(...a);
          };
        }
        return doc;
      };
      try {
        for (const modelo of modelos) await dibujarEntradas(personas, modelo);
        return medidas;
      } finally { window.jspdf.jsPDF = original; }
    });
    assert.equal(paginas.length, 40);
    for (const [i, pagina] of paginas.entries()) {
      const { cabecera, pie, cajas } = pagina;
      assert.equal(cajas.filter(c => !c.s && c.w >= 32).length, 1);
      for (const [j, a] of cajas.entries()) {
        assert.ok(a.x + a.w <= 98 && a.y >= 0 && a.y + a.h <= 146, "Márgenes, entrada " + i);
        if (a.color === "#ffffff") assert.ok(a.y + a.h <= cabecera, "Cabecera, entrada " + i);
        assert.ok(a.y >= pie || a.y + a.h <= pie, "Pie, entrada " + i);
        for (const b of cajas.slice(j + 1)) {
          const ancho = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const alto = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          assert.ok(ancho <= .1 || alto <= .1, "Solapamiento en la entrada " + i);
        }
      }
    }
    limpio(p);
  });
};
