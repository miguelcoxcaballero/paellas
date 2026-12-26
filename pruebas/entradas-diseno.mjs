// Revisión de persistencia. Ejecutar con node --test pruebas/entradas-diseno.mjs
// Sobre una copia local de la aplicación. Nunca abre Drive ni requiere una cuenta.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as drain } from 'node:timers/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('const TICKET_DESIGN_STORAGE_PREFIX');
const end = html.indexOf('function renderTicketPdfBlob(', start);
assert.ok(start >= 0 && end > start, 'Actualiza los límites del diseñador si cambió el módulo');
const designer = html.slice(start, end);

function setup({ download = async () => '{"eventName":"Remoto"}', upload } = {}) {
  const writes = [];
  const values = new Map();
  const status = { classList: { toggle() {}, remove() {} } };
  const state = { spreadsheetId: 'hoja-A', entradasParentFolderId: 'carpeta-A' };
  const context = {
    state, window: {}, els: { entriesDesignSaveStatus: status, entriesDesignEventName: {} },
    localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) },
    setTimeout: (fn, delay) => setTimeout(fn, delay).unref(), clearTimeout,
    fetchJson: async url => {
      const query = new URL(url).searchParams.get('q');
      assert.ok(query, 'Se esperaba un listado');
      return { files: [{ id: query.includes('mimeType') ? 'entradas' : 'config' }] };
    },
    authFetch: async (url, options = {}) => {
      if (!options.method || options.method === 'GET') return { text: download };
      const data = JSON.parse(options.body);
      writes.push(data.eventName);
      if (upload) await upload(data);
      return { json: async () => ({ id: 'config' }) };
    }
  };
  runInNewContext(designer, context);
  context.saveTicketDesignToStorage({ eventName: 'Local' });
  return { app: context, status, writes };
}

test('Un diseño compartido válido sustituye la vista local sin escribir', async () => {
  const { app, writes } = setup();
  app.renderEntriesDesignerView();
  await drain();
  assert.equal(app.els.entriesDesignEventName.value, 'Remoto');
  assert.deepEqual(writes, []);
});

for (const [label, download] of [
  ['descarga fallida', async () => { throw Error('Sin conexión'); }],
  ['JSON incompleto', async () => '{']
]) {
  test('PA-01. Abrir el diseñador con ' + label + ' no sobrescribe Drive', async () => {
    const { app, writes } = setup({ download });
    app.renderEntriesDesignerView();
    await drain();
    assert.deepEqual(writes, [], 'Se intentó guardar el borrador local al abrir la vista');
  });
}

test('PA-02. El mensaje de guardado espera a que Drive confirme', async () => {
  const pending = Promise.withResolvers();
  const { app, writes, status } = setup({ upload: () => pending.promise });
  app.commitTicketDesignField({ eventName: 'Cambio' });
  await drain();
  const during = status.textContent;
  pending.resolve();
  await drain();
  assert.deepEqual(writes, ['Cambio']);
  assert.doesNotMatch(during || '', /guardado en Drive/i);
  assert.match(status.textContent, /guardado en Drive/i);
});

test('PA-03. Una descarga tardía conserva el cambio que se acaba de escribir', async () => {
  const pending = Promise.withResolvers();
  const { app } = setup({ download: () => pending.promise });
  app.renderEntriesDesignerView();
  await drain();
  app.commitTicketDesignField({ eventName: 'Último cambio' });
  pending.resolve('{"eventName":"Anterior"}');
  await drain();
  assert.equal(app.currentTicketDesign().eventName, 'Último cambio');
  assert.equal(app.loadTicketDesignFromStorage().eventName, 'Último cambio');
});

test('PA-04. Una lectura de A que termina en B mantiene aislados ambos diseños', async () => {
  const pending = Promise.withResolvers();
  const { app, writes } = setup({ download: () => pending.promise });
  app.renderEntriesDesignerView();
  await drain();
  Object.assign(app.state, {
    spreadsheetId: 'hoja-B', ticketDesign: null, entradasParentFolderId: null,
    entradasFolderId: null, entradasConfigFileId: null
  });
  app.saveTicketDesignToStorage({ eventName: 'Diseño B' });
  pending.resolve('{"eventName":"Diseño A"}');
  await drain();
  assert.equal(app.loadTicketDesignFromStorage().eventName, 'Diseño B');
  assert.equal(app.currentTicketDesign().eventName, 'Diseño B');
  assert.deepEqual(writes, []);
});
