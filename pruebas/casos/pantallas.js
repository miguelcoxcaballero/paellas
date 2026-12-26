"use strict";
/* Cada pantalla entera a la vista: barra inferior, botón flotante, última fila y diálogos. */
const assert = require("assert");
const { crearDelegacion } = require("../apoyo/datos");
const { desbordes, pausa } = require("../apoyo/navegador");
const { abrirGrupos, abrirFicha, limpio, hasta } = require("../apoyo/pasos");

// Los recorridos largos se hacen por orden. El ejecutor ya reparte casos en paralelo.
const PANTALLAS = ["", "ver=entradas", "ver=puerta", "ver=ajustes", "ver=diseno", "ver=historial", "ver=tabla", "ver=archivos"];
const abrirEn = async (e, d, ver, opciones) => {
  const p = await e.persona(d.google, "ana", Object.assign({ hash: "#paella=" + d.primavera.id + (ver ? "&" + ver : ""), sinEsperar: true }, opciones));
  await p.waitForSelector("#editorView:not(.hidden)");
  await p.waitForFunction(() => state.spreadsheetId && currentSheetGroupsModel());
  return p;
};
/** Los botones de la barra que se ven, se tocan y no quedan tapados. */
const barra = (p) => p.evaluate(() => {
  const nav = document.querySelector(".barra-abajo"), r = nav.getBoundingClientRect(), alto = window.visualViewport.height;
  const botones = Array.from(nav.querySelectorAll("button")).filter((b) => b.checkVisibility()).map((b) => {
    const c = b.getBoundingClientRect(), encima = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2);
    return { texto: b.textContent.trim(), dentro: c.left >= -0.5 && c.right <= innerWidth + 0.5 && c.top >= 0 && c.bottom <= alto + 0.5, alto: c.height, tocable: b.contains(encima), cabe: b.scrollWidth <= b.clientWidth + 1 };
  });
  return { dentro: r.left >= 0 && r.right <= innerWidth && Math.abs(r.bottom - alto) < 1.5, botones };
});

/** Textos y botones con poco contraste sobre el color que tienen detrás. */
const flojos = (p) => p.evaluate(() => {
  const rgba = (c) => { const n = c.match(/[\d.]+/g).map(Number); return n.length < 4 ? [...n, 1] : n; };
  const luz = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const fondo = (n) => {
    const capas = [];
    for (; n; n = n.parentElement) { const e = getComputedStyle(n); if (e.backgroundImage !== "none") return null; const c = rgba(e.backgroundColor); if (c[3]) capas.push(c); if (c[3] === 1) break; }
    return capas.reverse().reduce((abajo, c) => abajo.map((x, i) => x + (c[i] - x) * c[3]), [255, 255, 255]);
  };
  const malos = new Set();
  document.querySelectorAll("button, a, h1, h2, h3, p, span, strong, label, output, dd, dt").forEach((n) => {
    const texto = Array.from(n.childNodes).filter((x) => x.nodeType === 3).map((x) => x.data.trim()).join("");
    if (!texto || !n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || n.closest(":disabled, .sr-only, .ticket-preview")) return;
    const c = n.getBoundingClientRect(), f = fondo(n), e = getComputedStyle(n);
    if (!f || c.width < 2 || c.bottom < 0 || c.top > innerHeight) return;
    const l = rgba(e.color), color = f.map((x, i) => x + (l[i] - x) * l[3]), a = luz(color), b = luz(f);
    const razon = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), grande = parseFloat(e.fontSize) >= 24 || (parseFloat(e.fontSize) >= 18.6 && Number(e.fontWeight) >= 700);
    if (razon < (grande ? 3 : 4.5)) malos.add(texto.slice(0, 40) + " " + razon.toFixed(1));
  });
  return [...malos];
});

module.exports = (prueba) => {
  prueba("todo se lee: contraste suficiente en cada pantalla y en el resultado del lector", async (e) => {
    const d = crearDelegacion(), malos = {};
    for (const ver of PANTALLAS.concat("inicio", "entrar")) {
      const p = ver === "entrar" ? await e.persona(d.google, "ana", { recordar: false, ancho: 390 }) : (ver === "inicio" ? await e.persona(d.google, "ana", { ancho: 390 }) : await abrirEn(e, d, ver, { ancho: 390 }));
      await pausa(500);
      const f = await flojos(p);
      if (f.length) malos[ver || "grupos"] = f;
      if (ver === "ver=puerta") {
        await p.locator("#lectorLista li button").nth(1).click();
        await p.waitForSelector("#avisos button:has-text('Deshacer')");
        await p.locator("#lectorLista .persona-fila").nth(2).click();
        await p.waitForSelector("#lectorConfirmarBtn:visible");
        await pausa(300);
        const g = await flojos(p);
        if (g.length) malos.resultado = g;
        const tapado = await p.evaluate(() => { const c = document.getElementById("lectorConfirmarBtn").getBoundingClientRect(); return document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2).id; });
        assert.strictEqual(tapado, "lectorConfirmarBtn", "un aviso tapa el botón de dejar entrar");
      }
      limpio(p);
      await p.close();
    }
    assert.deepStrictEqual(malos, {});
  });
  for (const ancho of [360, 390]) prueba("la barra de abajo cabe entera en todas las pantallas a " + ancho + " px", async (e) => {
    const d = crearDelegacion();
    for (const ver of PANTALLAS) {
      const p = await abrirEn(e, d, ver, { ancho, alto: 640 });
      await pausa(300);
      const b = await barra(p), donde = ver || "grupos";
      assert.ok(b.dentro, donde + ": la barra no llega de lado a lado y hasta abajo");
      assert.strictEqual(b.botones.length, 4, donde);
      b.botones.forEach((x) => assert.ok(x.dentro && x.tocable && x.cabe && x.alto >= 44, donde + ": " + JSON.stringify(x)));
      assert.deepStrictEqual(await desbordes(p), [], donde);
      limpio(p);
      await p.close();
    }
  });
  prueba("la última fila se puede tocar aunque haya botón flotante", async (e) => {
    const d = crearDelegacion({ grupos: 30 });
    await Promise.all(["", "ver=entradas", "ver=archivos"].map(async (ver) => {
      const p = await abrirEn(e, d, ver, { ancho: 390, alto: 640 });
      if (ver === "ver=archivos") for (let i = 0; i < 14; i++) d.google.crearHoja("ana", "Cuentas " + i, d.primavera.id, { Hoja: [["x"]] });
      const fila = { "": ".grupo-fila", "ver=entradas": "#sheetEntriesView .persona-fila", "ver=archivos": "#archivosLista .fila-mas" }[ver];
      if (ver === "ver=archivos") { await p.evaluate(() => document.getElementById("profileRefreshBtn").click()); await p.waitForFunction(() => document.querySelectorAll("#archivosLista .fila-mas").length > 10); }
      await p.waitForSelector(fila);
      const tapada = await p.evaluate(async (sel) => {
        const ultima = Array.from(document.querySelectorAll(sel)).filter((n) => n.checkVisibility()).pop();
        let zona = ultima.parentElement;
        while (zona && !(zona.scrollHeight > zona.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(zona).overflowY))) zona = zona.parentElement;
        zona.scrollTop = zona.scrollHeight;
        await new Promise((r) => setTimeout(r, 500));
        const c = ultima.getBoundingClientRect();
        return [0.15, 0.5, 0.9].map((x) => document.elementFromPoint(c.x + c.width * x, c.y + c.height / 2)).filter((n) => !ultima.contains(n) && !n.contains(ultima)).map((n) => n.id || n.className);
      }, fila);
      assert.deepStrictEqual(tapada, [], ver || "grupos");
      limpio(p);
    }));
  });
  prueba("nada tapa el menú de la cuenta ni los menús de las filas en el móvil", async (e) => {
    const d = crearDelegacion();
    const p = await e.persona(d.google, "ana", { ancho: 360, alto: 640 });
    const tapados = (sel) => p.evaluate((s) => Array.from(document.querySelectorAll(s)).filter((b) => { const c = b.getBoundingClientRect(); return !b.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2)); }).map((b) => b.textContent.trim()), sel);
    await p.click("#profileBtn");
    await pausa(300);
    assert.deepStrictEqual(await tapados("#profileMenu button:not(.hidden)"), []);
    await p.keyboard.press("Escape");
    await p.locator("#paellasGrid .fila-mas").last().click();
    await p.waitForSelector(".item-action-menu");
    assert.deepStrictEqual(await tapados(".item-action-menu button"), []);
    limpio(p);
  });
  prueba("con 60 grupos y nombres larguísimos no se sale nada, de 360 a 3840 px", async (e) => {
    const d = crearDelegacion({ grupos: 60 });
    for (const ancho of [360, 820, 1280, 1920, 2560, 3840]) {
      const p = await e.persona(d.google, "ana", { ancho, alto: ancho > 1300 ? 1080 : undefined });
      await abrirGrupos(p, d);
      assert.strictEqual(await p.locator(".grupo-fila").count(), 60);
      assert.deepStrictEqual(await desbordes(p), [], ancho + " grupos");
      await abrirFicha(p, "María del Consuelo Inmaculada");
      assert.deepStrictEqual(await desbordes(p), [], ancho + " ficha");
      limpio(p);
      await p.close();
    }
  });
  prueba("los diálogos caben, enfocan el primer campo, se cierran con Escape y devuelven el foco", async (e) => {
    const d = crearDelegacion();
    const casos = [
      ["", "#gruposNuevoBtn", "#formularioCard"], ["ver=entradas", "#entradasEnviarBtn", "#envioCard"],
      ["ver=ajustes", ".ajuste:has-text('Precio')", "#formularioCard"], ["ver=ajustes", ".ajuste:has-text('Compartir')", "#shareModalCard"]
    ];
    await Promise.all([360, 1280].map(async (ancho) => {
      for (const [ver, boton, tarjeta] of casos) {
        const p = await abrirEn(e, d, ver, { ancho, alto: 640, conMovimiento: true });
        await p.click(boton);
        await p.waitForSelector(".visible " + tarjeta);
        await pausa(500);
        const r = await p.evaluate((t) => { const c = document.querySelector(t), b = c.getBoundingClientRect(); return { dentro: b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth + 1, foco: c.contains(document.activeElement) }; }, tarjeta);
        assert.deepStrictEqual(r, { dentro: true, foco: true }, ancho + " " + boton);
        assert.deepStrictEqual(await desbordes(p), [], ancho + " " + boton);
        await p.keyboard.press("Escape");
        await p.waitForSelector(".visible " + tarjeta, { state: "hidden" });
        await hasta(() => p.evaluate((b) => document.querySelector(b.replace(/:has-text.*/, "")) !== null && document.activeElement !== document.body, boton), "el foco vuelve tras cerrar " + boton);
        limpio(p);
      }
    }));
  });
};
