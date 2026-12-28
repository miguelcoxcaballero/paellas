"use strict";
const assert = require("assert"), fs = require("fs");
const { crearDelegacion } = require("../apoyo/datos");
const { pausa, hasta, desbordes } = require("../apoyo/navegador");
const { abrirGrupos, irA, abrirFicha, campo, poner, abrirPersona, grupo, guardado, limpio, deslizar } = require("../apoyo/pasos");
const LUCIA = "Lucía Ferrer Mas", PAULA = "Paula Navarro Gisbert", TERESA = "Teresa Blanco Ureña";
const formulario = "#formularioModal.visible";
const c = (clave) => formulario + " [name='" + clave + "'], " + formulario + " [data-clave='" + clave + "']";

async function listo(e, quien, opciones, datos) {
  const d = crearDelegacion(datos);
  const p = await e.persona(d.google, quien || "ana", opciones);
  await abrirGrupos(p, d);
  return { d, p };
}
const escribir = (p, etiqueta, valor) => p.locator(formulario).getByLabel(etiqueta, { exact: false }).first().fill(valor);
const cerrado = (p) => p.waitForFunction(() => !document.querySelector("#formularioModal.visible"));

module.exports = (prueba) => {
  prueba("añadir un grupo con doble clic lo crea una sola vez", async (e) => {
    const { d, p } = await listo(e, "ana", {}, { latencia: 120 });
    await p.click("#gruposNuevoBtn");
    await escribir(p, "Responsable", "Olga Nieto Ferrando");
    await escribir(p, "Correo", "olga.nieto@example.com");
    await escribir(p, "Teléfono", "612345678");
    await p.dblclick("#formularioConfirmarBtn");
    await cerrado(p);
    await p.waitForSelector(".grupo-fila:has-text('Olga Nieto Ferrando')");
    await pausa(1500);
    const filas = d.google.filas(d.hoja.id, d.PESTANA).filter((f) => f[1] === "Olga Nieto Ferrando");
    assert.strictEqual(filas.length, 1);
    assert.strictEqual(filas[0][4], "612345678");
    limpio(p);
  });

  prueba("dos personas añaden grupos a la vez y quedan los dos", async (e) => {
    const { d, p: ana } = await listo(e);
    const bea = await e.persona(d.google, "bea");
    await abrirGrupos(bea, d);
    for (const [p, n] of [[ana, "Olga Nieto Ferrando"], [bea, "Quim Serra Lloret"]]) { await p.click("#gruposNuevoBtn"); await escribir(p, "Responsable", n); }
    await Promise.all([ana, bea].map((p) => p.click("#formularioConfirmarBtn")));
    await Promise.all([ana, bea].map((p) => p.waitForSelector(".grupo-fila:has-text('Olga Nieto Ferrando')", { timeout: 9000 })));
    await Promise.all([ana, bea].map((p) => p.waitForSelector(".grupo-fila:has-text('Quim Serra Lloret')", { timeout: 9000 })));
    assert.strictEqual(d.google.filas(d.hoja.id, d.PESTANA).filter((f) => /Olga|Quim/.test(f[1])).length, 2);
    limpio(ana, bea);
  });

  prueba("si falla al crear el grupo, el formulario sigue abierto con lo escrito", async (e) => {
    const { d, p } = await listo(e);
    await p.click("#gruposNuevoBtn");
    await escribir(p, "Responsable", "Olga Nieto Ferrando");
    d.google.fallar({ si: /v4\/spreadsheets/, metodo: "POST", estado: 403 });
    await p.click("#formularioConfirmarBtn");
    await p.waitForFunction(() => document.querySelector("#formularioEstado").textContent.trim().length > 5);
    assert.strictEqual(await p.locator(formulario).getByLabel("Responsable").first().inputValue(), "Olga Nieto Ferrando");
    d.google.sinFallos();
    await p.click("#formularioConfirmarBtn");
    await cerrado(p);
    await p.waitForSelector(".grupo-fila:has-text('Olga Nieto Ferrando')");
    assert.strictEqual(d.google.filas(d.hoja.id, d.PESTANA).filter((f) => f[1] === "Olga Nieto Ferrando").length, 1);
  });

  prueba("eliminar un grupo borra el suyo aunque la hoja se haya movido, y los demás lo ven", async (e) => {
    const { d, p } = await listo(e);
    const bea = await e.persona(d.google, "bea");
    await abrirGrupos(bea, d);
    await abrirFicha(p, PAULA);
    d.google.filas(d.hoja.id, d.PESTANA).splice(1, 0, ["", "Grupo Recién Llegado"]);
    d.google.tocar(d.hoja.id);
    await p.click("[data-panel='eliminar']");
    await p.waitForSelector(formulario);
    await p.click("#formularioConfirmarBtn");
    await p.waitForFunction((n) => ![...document.querySelectorAll(".grupo-fila")].some((f) => f.textContent.includes(n)), PAULA);
    await hasta(() => !grupo(d, PAULA), "la fila se borra");
    assert.ok(grupo(d, LUCIA) && grupo(d, TERESA) && grupo(d, "Grupo Recién Llegado"));
    await bea.waitForFunction((n) => ![...document.querySelectorAll(".grupo-fila")].some((f) => f.textContent.includes(n)), PAULA, { timeout: 7000 });
    limpio(p, bea);
  });

  prueba("añadir una persona, quitar otra y cambiar de responsable", async (e) => {
    const { d, p } = await listo(e);
    await abrirFicha(p, TERESA);
    await p.click("[data-panel='anadir']");
    await escribir(p, "Nombre", "Gema Roldán Pla");
    await p.dblclick("#formularioConfirmarBtn");
    await cerrado(p);
    await hasta(() => grupo(d, TERESA)["Asistente 04 - nombre completo"] === "Gema Roldán Pla", "se apunta en el primer hueco");
    assert.strictEqual(Object.values(grupo(d, TERESA)).filter((v) => v === "Gema Roldán Pla").length, 1);
    await abrirPersona(p, "Óscar Nadal Vives");
    await p.click("#grupoPanel .persona-abierta [data-panel='quitar'], #grupoPanel [data-panel='quitar']:visible");
    await p.waitForSelector(formulario);
    await p.click("#formularioConfirmarBtn");
    await cerrado(p);
    await hasta(() => !Object.values(grupo(d, TERESA)).includes("Óscar Nadal Vives"), "se quita");
    await abrirPersona(p, "Lía Pastor Ferri");
    await p.click("#grupoPanel [data-panel='responsable']:visible");
    await p.waitForSelector(formulario);
    await p.click("#formularioConfirmarBtn");
    await cerrado(p);
    await hasta(() => grupo(d, "Lía Pastor Ferri"), "pasa a responsable");
    const valores = Object.values(grupo(d, "Lía Pastor Ferri"));
    assert.ok(valores.includes(TERESA) && valores.includes("Gema Roldán Pla"));
    limpio(p);
  });

  prueba("el precio por persona no toca a los grupos que ya han pagado", async (e) => {
    const { d, p } = await listo(e);
    await irA(p, "settings");
    await p.click(".ajuste:has-text('Precio por persona')");
    await p.waitForSelector(formulario);
    await p.locator(formulario + " input").first().fill("9,50");
    await p.click("#formularioConfirmarBtn");
    await cerrado(p);
    await hasta(() => /^38/.test(grupo(d, PAULA)["Pago - importe"]), "4 personas a 9,50 €");
    assert.strictEqual(grupo(d, LUCIA)["Pago - importe"], "60");
    await guardado(p);
    limpio(p);
  });

  prueba("teléfonos con cero, importes con coma y nombres raros llegan intactos", async (e) => {
    const { d, p } = await listo(e);
    await abrirFicha(p, PAULA);
    await poner(p, "pago.amount", "48,5");
    await poner(p, "pago.payer", "=D'Angelo & <b>Cía</b>");
    await guardado(p);
    assert.strictEqual(grupo(d, PAULA)["Pago - quien paga"], "=D'Angelo & <b>Cía</b>");
    assert.match(grupo(d, PAULA)["Pago - importe"], /^48[.,]5$/);
    assert.strictEqual(await p.locator("b:text-is('Cía')").count(), 0);
    limpio(p);
  });

  prueba("un toque suelto no da por pagado a un grupo: hay que deslizar hasta el final", async (e) => {
    const { d, p } = await listo(e);
    const estado = () => grupo(d, PAULA)["Pago - estado"];
    const abierto = () => p.evaluate(() => !!document.querySelector("#formularioModal.visible #formularioDeslizar:not(.hidden)"));
    const boton = p.locator(".grupo:has-text('" + PAULA + "') [data-hacer='cobrar']");
    await boton.click();
    assert.ok(await abierto());
    assert.strictEqual(await p.textContent("#formularioTitulo"), PAULA);
    // Ni tocar el final de la barra, ni Intro, ni soltar a medias.
    const caja = await p.locator("#formularioDeslizar").boundingBox();
    await p.mouse.click(caja.x + caja.width - 20, caja.y + caja.height / 2);
    await p.keyboard.press("Enter");
    await deslizar(p, 0.7);
    assert.ok(await abierto());
    assert.strictEqual(await p.evaluate(() => document.getElementById("formularioDeslizar").style.getPropertyValue("--v")), "0");
    await p.click("#formularioCancelBtn");
    assert.strictEqual(await abierto(), false);
    // En la ficha, «Pagado» no se queda elegido hasta confirmarlo.
    await abrirFicha(p, PAULA);
    const elegido = () => p.evaluate(() => [...document.getElementsByName("grupoPago")].find((r) => r.checked).value);
    const antes = await elegido();
    await p.locator(".es-pago label:has-text('Pagado')").click();
    assert.ok(await abierto());
    assert.strictEqual(await elegido(), antes);
    await p.keyboard.press("Escape");
    assert.strictEqual(await elegido(), antes);
    await guardado(p);
    assert.strictEqual(estado(), "Pendiente de pago");
    // Con el teclado también se puede.
    await p.locator(".es-pago label:has-text('Pagado')").click();
    await p.locator("#formularioDeslizar input").press("End");
    await hasta(() => estado() === "Pagado", "el cobro llega a la hoja");
    // Al cobrar otro a continuación, el aviso del anterior no tapa el mando.
    await p.evaluate(() => { cambiarPago(state.grupoAbierto, GROUP_PAYMENT_STATUS_PENDING); });
    await p.waitForSelector(".aviso-accion:has-text('Deshacer')");
    await p.locator(".es-pago label:has-text('Pagado')").click();
    await p.waitForFunction(() => !document.querySelector(".aviso-accion"));
    await deslizar(p);
    assert.strictEqual(await elegido(), "Pagado");
    assert.strictEqual(await abierto(), false);
    // Otro diálogo sigue teniendo su botón de siempre.
    await p.click("[data-panel='eliminar']");
    assert.ok(await p.isVisible("#formularioConfirmarBtn"));
    assert.strictEqual(await abierto(), false);
    limpio(p);
  });

  prueba("cobrar y aceptar desde la fila, y deshacerlo", async (e) => {
    const { d, p } = await listo(e);
    const fila = (n) => p.locator(".grupo:has-text('" + n + "')");
    await fila(PAULA).locator("[data-hacer='cobrar']").click();
    await deslizar(p);
    await hasta(() => grupo(d, PAULA)["Pago - estado"] === "Pagado", "el cobro llega a la hoja");
    assert.strictEqual(await p.evaluate(() => document.body.classList.contains("group-panel-open")), false);
    await p.click(".aviso-accion:has-text('Deshacer')");
    await hasta(() => grupo(d, PAULA)["Pago - estado"] === "Pendiente de pago", "y se deshace");
    await fila(TERESA).getByRole("button", { name: "Aceptar" }).click();
    await hasta(() => grupo(d, TERESA)["Pago - estado"] === "Pendiente de pago", "la petición se acepta");
    await guardado(p);
    limpio(p);
  });

  prueba("las columnas del plano de una hoja antigua ni se enseñan ni se tocan", async (e) => {
    const d = crearDelegacion();
    d.google.filas(d.hoja.id, d.PESTANA).forEach((f, i) => f.push(...(i ? ["M-0" + i, "F-0" + i] : ["Plano - mesa", "Plano - fuego"])));
    const p = await e.persona(d.google, "ana");
    await abrirGrupos(p, d);
    const antes = { mesa: grupo(d, LUCIA)["Plano - mesa"], fuego: grupo(d, LUCIA)["Plano - fuego"] };
    assert.match(antes.mesa + antes.fuego, /M-0\dF-0\d/);
    await abrirFicha(p, LUCIA);
    assert.strictEqual(await p.locator("#grupoPanel [data-campo^='plano']").count(), 0);
    await poner(p, "pago.payer", "Lucía Ferrer");
    await guardado(p);
    assert.deepStrictEqual({ mesa: grupo(d, LUCIA)["Plano - mesa"], fuego: grupo(d, LUCIA)["Plano - fuego"] }, antes);
    limpio(p);
  });

  prueba("el historial cuenta quién cambió qué", async (e) => {
    const { d, p } = await listo(e);
    await abrirFicha(p, PAULA);
    await poner(p, "pago.amount", "51");
    await guardado(p);
    await p.keyboard.press("Escape");
    await p.evaluate(() => window.paellasNav("history"));
    const h = p.locator("#sheetChangeHistoryList");
    await h.getByText("51", { exact: true }).waitFor();
    const texto = await h.innerText();
    assert.match(texto, /Paula Navarro Gisbert/);
    assert.match(texto, /Importe/);
    assert.match(texto, /48/);
    assert.match(texto, /Ana Prueba/);
    await p.fill("#historialBuscar", "zzz");
    await p.getByText("Nada coincide con la búsqueda").waitFor();
    limpio(p);
  });

  prueba("volver a abrir la web enseña la lista, y si se estaba en una paella, la paella", async (e) => {
    const d = crearDelegacion(), p = await e.persona(d.google, "ana", {});
    const base = p.url().split("#")[0];
    await pausa(600);
    await p.goto("about:blank"); await p.goto(base);
    await p.waitForSelector("#paellasGrid .fila-abrir");
    await abrirGrupos(p, d);
    await pausa(600);
    await p.goto("about:blank"); await p.goto(base);
    await p.waitForSelector(".grupo-fila");
    limpio(p);
  });
  prueba("tocar una paella antes de que acabe el arranque no devuelve al inicio", async (e) => {
    const d = crearDelegacion({ latencia: () => 10 + Math.random() * 180 });
    const p = await e.persona(d.google, "ana", {});
    // El perfil llega tarde, cuando ya se ha entrado en la paella.
    let soltar;
    const espera = new Promise((ok) => { soltar = ok; });
    await p.route(/\/about\?/, async (ruta) => { await espera; await ruta.fallback(); });
    await p.reload();
    await abrirGrupos(p, d);
    await pausa(300);
    soltar();
    await pausa(1200);
    assert.ok(await p.isVisible(".grupo-fila"), "sigue dentro de la paella");
    limpio(p);
  });
  for (const ancho of [1920, 2560, 3840]) {
    prueba("en una pantalla de " + ancho + " px el contenido va centrado y con su ancho", async (e) => {
      const { p } = await listo(e, "ana", { ancho });
      const caja = await p.evaluate(() => {
        const r = document.querySelector(".grupo-fila").parentElement.getBoundingClientRect();
        return { izq: r.left, der: document.documentElement.clientWidth - r.right, ancho: r.width, cabecera: document.querySelector("header, .topbar").getBoundingClientRect().width };
      });
      assert.ok(caja.ancho > 850, JSON.stringify(caja));
      assert.ok(Math.abs(caja.izq - caja.der) < 20, JSON.stringify(caja));
      assert.ok(caja.cabecera > ancho - 20, JSON.stringify(caja));
    });
  }
  for (const ancho of [1280, 820, 390]) {
    prueba("nada se sale de la pantalla y se maneja con el teclado a " + ancho + " px", async (e) => {
      const { p } = await listo(e, "ana", { ancho });
      const mirar = async (donde) => assert.deepStrictEqual(await desbordes(p), [], donde);
      await mirar("lista");
      await p.focus(".grupo-fila >> nth=1");
      await p.keyboard.press("Enter");
      await p.waitForFunction(() => document.body.classList.contains("group-panel-open"));
      await mirar("ficha");
      await p.keyboard.press("Escape");
      await p.waitForFunction(() => !document.body.classList.contains("group-panel-open"));
      assert.ok(await p.evaluate(() => document.activeElement.closest(".grupo-fila")), "el foco vuelve a la fila");
      await p.click("#gruposNuevoBtn");
      await mirar("grupo nuevo");
      for (let i = 0; i < 14; i += 1) { await p.keyboard.press("Tab"); assert.ok(await p.evaluate(() => !!document.activeElement.closest("#formularioModal")), "el foco sale del diálogo"); }
      await p.keyboard.press("Escape");
      await cerrado(p);
      for (const vista of ["entries", "design", "door", "settings", "history", "table", "files"]) { await p.evaluate((v) => window.paellasNav(v), vista); await pausa(500); await mirar(vista); }
      if (ancho < 600) {
        const chicos = await p.evaluate(() => { window.paellasNav("groups"); return new Promise((ok) => setTimeout(() => ok([...document.querySelectorAll("#sheetGroupsView button, #sheetGroupsView select, .barra-abajo button")].filter((n) => n.checkVisibility() && n.getBoundingClientRect().height && n.getBoundingClientRect().height < 40).map((n) => n.textContent.trim().slice(0, 30) + " " + Math.round(n.getBoundingClientRect().height))), 300)); });
        assert.deepStrictEqual(chicos, []);
      }
      limpio(p);
    });
  }

  prueba("con la ficha abierta, el aviso de Deshacer no tapa Eliminar", async (e) => {
    for (const [ancho, alto] of [[390, 844], [768, 1024], [844, 390], [1280, 860], [1920, 1080]]) {
      const { p } = await listo(e, "ana", { ancho, alto });
      await abrirFicha(p, PAULA);
      await p.evaluate(() => { cambiarPago(state.grupoAbierto, GROUP_PAYMENT_STATUS_PAID); });
      await p.waitForSelector(".aviso-accion:has-text('Deshacer')");
      const eliminar = p.locator("[data-panel='eliminar']");
      await eliminar.evaluate((b) => b.scrollIntoView({ block: "end" }));
      await pausa(300);
      const tapados = await eliminar.evaluate((b) => {
        const r = b.getBoundingClientRect(), puntos = [0.1, 0.5, 0.9];
        return puntos.flatMap((x) => puntos.map((y) => document.elementFromPoint(r.x + r.width * x, r.y + r.height * y))).filter((n) => !b.contains(n)).length;
      });
      assert.strictEqual(tapados, 0, ancho + " × " + alto);
      const aviso = await p.locator(".aviso").boundingBox();
      assert.ok(aviso.x >= 0 && aviso.x + aviso.width <= ancho, ancho + " × " + alto);
      limpio(p);
    }
  });
};
