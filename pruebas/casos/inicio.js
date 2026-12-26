"use strict";
const assert = require("assert");
const { crearDelegacion } = require("../apoyo/datos");
const { pausa } = require("../apoyo/navegador");
const { limpio } = require("../apoyo/pasos");

module.exports = (prueba) => {
  prueba("abrir una paella mientras la página termina de arrancar no devuelve al inicio", async (e) => {
    const d = crearDelegacion();
    // El perfil llega tarde: las paellas ya se ven y se pueden tocar.
    d.google.fallar({ si: /about\?|userinfo/, espera: 1500 });
    const p = await e.persona(d.google, "ana", { sinEsperar: true });
    await p.click("#paellasGrid .fila-abrir:has-text('" + d.primavera.name + "')");
    await p.waitForSelector(".grupo-fila");
    await pausa(2200);
    assert.ok(await p.isVisible(".grupo-fila"));
    assert.match(p.url(), /#paella=/);
    limpio(p);
  });
};
