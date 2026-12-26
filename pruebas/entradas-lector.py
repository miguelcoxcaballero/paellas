"""Pruebas del lector real con pistas de un lienzo, sin cámara, Google ni conexión externa.

Ejecutar con Python 3, Playwright y Chromium: python -B pruebas/entradas-lector.py
"""
from pathlib import Path
import shutil
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
STATIC = {'index.html', 'theme-mercado.css', 'paellas-map.js', 'paella.svg',
          'vendor/inhouse-services-updater/auth/google-oauth.js'}


def local(route):
    url = urlsplit(route.request.url)
    name = url.path.lstrip('/') or 'index.html'
    if url.hostname == 'prueba.invalid' and name in STATIC:
        return route.fulfill(path=ROOT / name)
    return route.abort()


CAMERA = """{
    window.cameras = [];
    Object.defineProperty(navigator, 'mediaDevices', {value: {
        getUserMedia() {
            const pending = Promise.withResolvers();
            const canvas = document.createElement('canvas');
            const stream = canvas.captureStream();
            const track = stream.getVideoTracks()[0];
            cameras.push({canvas, stream, track, grant:()=>pending.resolve(stream),
                deny(){track.stop(); pending.reject(new Error('Denegado'))}});
            return pending.promise;
        }
    }});
    window.BarcodeDetector = class { async detect(){ return []; } };
}"""
SHEETS = """() => {
    getTicketReaderSheetCandidates = () => [{id:'a',name:'Hoja A'},{id:'b',name:'Hoja B'}];
    fetchSpreadsheetDocumentMeta = async id => ({sheet:{sheets:[{properties:{title:id}}]}});
    fetchSpreadsheetRowsByTitle = async () => [];
    els.ticketReaderVideo.play = () => Promise.resolve();
}"""


class Lector(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        p = self.page = self.browser.new_page(viewport=dict(width=390, height=844),
                                               has_touch=True, is_mobile=True, service_workers='block')
        self.addCleanup(p.close)
        self.errors = []
        p.on('pageerror', lambda error: self.errors.append(error))
        p.set_default_timeout(4000)
        p.route('**/*', local)
        p.add_init_script(CAMERA)
        p.goto('https://prueba.invalid/')
        p.evaluate(SHEETS)

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def open(self, sheet='a'):
        self.page.evaluate('id => openTicketReaderModal(id)', sheet)
        expect(self.page.locator('#ticketReaderModal')).to_be_visible()
        self.page.wait_for_function('id => state.ticketReader.sheetTitle === id', arg=sheet)

    def close(self):
        self.page.locator('#ticketReaderCloseBtn').tap()
        expect(self.page.locator('#ticketReaderModal')).to_be_hidden()

    def settle(self, action):
        self.page.evaluate(action)
        self.page.evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')

    def stopped(self):
        self.assertTrue(self.page.evaluate('cameras.every(c => c.track.readyState === "ended")'),
                        'Ha quedado una pista activa')
        self.assertFalse(self.page.evaluate('!!els.ticketReaderVideo.srcObject'))
        self.assertFalse(self.page.evaluate('!!state.ticketReader.scanTimer'), 'El escáner sigue activo')

    def test_cierre_normal(self):
        self.open()
        self.settle('cameras[0].grant()')
        self.assertTrue(self.page.evaluate('els.ticketReaderVideo.srcObject === cameras[0].stream'))
        self.close()
        self.stopped()

    def test_cierre_durante_permiso(self):
        self.open()
        self.close()
        self.settle('cameras[0].grant()')
        self.stopped()

    def test_cierre_durante_reproduccion(self):
        self.page.evaluate('''() => {
            window.playback = Promise.withResolvers();
            els.ticketReaderVideo.play = () => playback.promise;
        }''')
        self.open()
        self.settle('cameras[0].grant()')
        self.close()
        self.settle('playback.resolve()')
        self.stopped()

    def test_permiso_anterior_tras_reabrir(self):
        self.open()
        self.close()
        self.open('b')
        self.settle('cameras[1].grant()')
        self.settle('cameras[0].grant()')
        self.assertTrue(self.page.evaluate('els.ticketReaderVideo.srcObject === cameras[1].stream'))
        self.close()
        self.stopped()

    def test_denegacion_anterior_tras_reabrir(self):
        self.open()
        self.close()
        self.open('b')
        self.settle('cameras[1].grant()')
        self.settle('cameras[0].deny()')
        self.assertTrue(self.page.evaluate('els.ticketReaderVideo.srcObject === cameras[1].stream'))
        self.assertEqual(self.page.evaluate('cameras[1].track.readyState'), 'live')
        self.close()
        self.stopped()

    def test_denegacion_actual(self):
        self.open()
        self.settle('cameras[0].deny()')
        self.stopped()
        expect(self.page.locator('#ticketReaderSearchInput')).to_be_editable()

    def test_cierre_durante_deteccion(self):
        self.page.evaluate('''() => {
            window.detected = Promise.withResolvers();
            window.readings = [];
            window.BarcodeDetector = class {
                detect(){window.started = true; return detected.promise}
            };
            Object.defineProperty(els.ticketReaderVideo,'readyState',{get:()=>3});
            handleDetectedTicketValue = async value => readings.push(value);
        }''')
        self.open()
        self.settle('cameras[0].grant()')
        self.page.wait_for_function('() => !!window.started')
        self.close()
        self.settle("detected.resolve([{rawValue:'lectura pendiente'}])")
        self.stopped()
        self.assertEqual(self.page.evaluate('readings'), [])

    def test_permiso_pendiente_al_abrir_selector(self):
        self.open()
        self.page.locator('#ticketReaderSheetBadge').tap()
        expect(self.page.locator('#ticketReaderPickerModal')).to_be_visible()
        self.settle('cameras[0].grant()')
        self.stopped()


if __name__ == '__main__':
    unittest.main(verbosity=2)
