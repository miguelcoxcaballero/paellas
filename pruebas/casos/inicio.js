"use strict";
const assert = require("assert");
const { crearDelegacion } = require("../apoyo/datos");
const { limpio } = require("../apoyo/pasos");

module.exports = (prueba) => {
  prueba("arranca con lo que dejaron guardado versiones anteriores, aunque esté roto", async (e) => {
    const d = crearDelegacion();
    const restos = [
      { view: "editor", activeDocumentType: "spreadsheet", spreadsheetId: d.hoja.id, spreadsheetViewMode: "table", folderStack: [{ id: "root", name: "Mi unidad" }], activePaellaStack: [{ id: d.primavera.id, name: "x" }], activeDireccionStack: [], updatedAt: 1 },
      { ruta: "paella=" + d.primavera.id, updatedAt: 1 }, { ruta: 7 }, null, "texto"
    ];
    await Promise.all(restos.map(async (resto, i) => {
      const guion = "try { if (!localStorage.getItem('__restos')) { localStorage.setItem('__restos', '1'); localStorage.setItem('paellas-ui-session-v1', " + JSON.stringify(JSON.stringify(Object.assign({}, resto, resto && resto.updatedAt ? { updatedAt: Date.now() } : {}))) + "); localStorage.setItem('paellas-home-tab', 'direccion'); localStorage.setItem('paellas-inicio-v1', " + JSON.stringify(["{", "[]", "null", '{"hojas":{},"de":{},"paellas":[{}]}', '{"hojas":1}'][i]) + "); } } catch (_) {}";
      const p = await e.persona(d.google, "ana", { guion, sinEsperar: true });
      await p.waitForSelector("#paellasGrid .fila-abrir:has-text('" + d.primavera.name + "'):visible, .grupo-fila:visible");
      limpio(p);
    }));
  });
};
