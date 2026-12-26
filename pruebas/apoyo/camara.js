/* Se ejecuta en la página antes que la app: cámara simulada que obedece a la prueba.
   window.camaraFalsa = { pistas, permitir, denegar, enseñar(dataURL), ... } */
(() => {
  const c = window.camaraFalsa = { pistas: [], pendientes: [], automatica: true, leido: "", lecturas: 0 };
  const lienzo = document.createElement("canvas");
  lienzo.width = 640; lienzo.height = 480;
  const pincel = lienzo.getContext("2d");
  const fondo = () => { pincel.fillStyle = "#ddd"; pincel.fillRect(0, 0, 640, 480); };
  fondo();
  c.vivas = () => c.pistas.filter((p) => p.readyState === "live").length;
  c.ensenar = (url) => new Promise((ok) => {
    fondo();
    if (!url) return ok();
    const i = new Image();
    i.onload = () => { fondo(); pincel.drawImage(i, 170, 90, 300, 300); ok(); };
    i.src = url;
  });
  const flujo = () => { const s = lienzo.captureStream(10); s.getTracks().forEach((t) => c.pistas.push(t)); setInterval(() => { pincel.fillStyle = "#ddd"; pincel.fillRect(0, 0, 1, 1); }, 90); return s; };
  const pedir = () => new Promise((si, no) => {
    if (c.automatica) return si(flujo());
    c.pendientes.push({ permitir: () => si(flujo()), denegar: () => no(new DOMException("No", "NotAllowedError")) });
  });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: pedir } });
})();
