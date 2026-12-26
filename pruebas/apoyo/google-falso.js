"use strict";
/* Google en memoria: Drive, Sheets, Forms, Apps Script e identidad, lo justo para que
   paellas.net funcione entero sin red. Una misma instancia puede atender a varias
   páginas a la vez, así se prueban las ediciones simultáneas. */

const CARPETA = "application/vnd.google-apps.folder";
const HOJA = "application/vnd.google-apps.spreadsheet";
const FORMULARIO = "application/vnd.google-apps.form";

const CABECERAS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "cache-control": "no-store"
};

class ErrorGoogle extends Error {
  constructor(codigo, mensaje, estado) {
    super(mensaje);
    this.codigo = codigo;
    this.estado = estado || "";
  }
}

function columnaANumero(letras) {
  let n = 0;
  for (const c of letras.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}
function numeroAColumna(indice) {
  let n = indice + 1, letras = "";
  while (n > 0) { letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras; n = Math.floor((n - 1) / 26); }
  return letras;
}

/* Lo que Sheets guarda al escribir con USER_ENTERED: interpreta números, fórmulas y
   apóstrofos, que es justo donde se estropean teléfonos y códigos. */
function interpretarComoUsuario(valor) {
  const texto = valor === null || valor === undefined ? "" : String(valor);
  if (typeof valor === "boolean") return valor ? "TRUE" : "FALSE";
  if (texto.startsWith("'")) return texto.slice(1);
  if (/^=/.test(texto)) return "#NAME?";
  if (/^\+[\w(]/.test(texto) && !/^\+\d+$/.test(texto)) return "#ERROR!";
  if (/^[+-]?\d+$/.test(texto)) return String(Number(texto));
  if (/^[+-]?\d*[.,]\d+$/.test(texto)) return String(Number(texto.replace(",", "."))).replace(".", ",");
  if (/^\d+E\d+$/i.test(texto)) return Number(texto).toExponential(2).toUpperCase().replace(".", ",");
  return texto;
}

/* Analizador del lenguaje q= de Drive (solo los operadores que usa la app). */
function compilarConsulta(q) {
  const piezas = [];
  const re = /\s*(?:'((?:\\.|[^'\\])*)'|(!=|>=|<=|[=(){}<>])|([\w.]+))/gy;
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < q.length && (m = re.exec(q))) {
    if (m[1] !== undefined) piezas.push({ t: "texto", v: m[1].replace(/\\(.)/g, "$1") });
    else piezas.push({ t: "signo", v: m[2] || m[3] });
  }
  let i = 0;
  const mira = (v) => piezas[i] && piezas[i].t === "signo" && piezas[i].v.toLowerCase() === v;
  const come = (v) => { if (!mira(v)) throw new ErrorGoogle(400, "Invalid Value (q): " + q); i++; };
  function o() { let a = y(); while (mira("or")) { i++; const b = y(), c = a; a = (f) => c(f) || b(f); } return a; }
  function y() { let a = uno(); while (mira("and")) { i++; const b = uno(), c = a; a = (f) => c(f) && b(f); } return a; }
  function valor() { const p = piezas[i++]; if (!p) throw new ErrorGoogle(400, "Invalid Value"); return p.t === "texto" ? p.v : p.v === "true" ? true : p.v === "false" ? false : p.v; }
  function uno() {
    if (mira("not")) { i++; const a = uno(); return (f) => !a(f); }
    if (mira("(")) { i++; const a = o(); come(")"); return a; }
    const p = piezas[i++];
    if (!p) throw new ErrorGoogle(400, "Invalid Value (q)");
    if (p.t === "texto") { come("in"); const campo = valor(); return (f, u) => campo === "parents" ? f.padresPara(p.v) : f.permisos.some((x) => x.email === p.v); }
    const campo = p.v;
    if (campo === "appProperties") {
      come("has"); come("{"); come("key"); come("="); const k = valor(); come("and"); come("value"); come("="); const v = valor(); come("}");
      return (f) => (f.appProperties || {})[k] === v;
    }
    const op = String(piezas[i++].v).toLowerCase();
    const v = valor();
    const saca = (f) => campo === "sharedWithMe" ? f.compartidoConmigo : f[campo];
    if (op === "=") return (f) => saca(f) === v;
    if (op === "!=") return (f) => saca(f) !== v;
    if (op === "contains") return (f) => String(saca(f) || "").toLowerCase().includes(String(v).toLowerCase());
    throw new ErrorGoogle(400, "Operador no admitido por el Google falso: " + op);
  }
  const arbol = o();
  if (i !== piezas.length) throw new ErrorGoogle(400, "Invalid Value (q): " + q);
  return arbol;
}

class GoogleFalso {
  constructor(opciones = {}) {
    this.usuarios = new Map();
    this.fichas = new Map();
    this.archivos = new Map();
    this.hojas = new Map();
    this.formularios = new Map();
    this.fallos = [];
    this.registro = [];
    this.desconocidas = [];
    this.avisos = []; // correos que mandaría Drive al compartir
    this.latencia = opciones.latencia === undefined ? 25 : opciones.latencia;
    this.cuotaLecturas = opciones.cuotaLecturas || 0; // 0 = sin límite
    this.caducidad = opciones.caducidad || 3600;
    this.contador = 0;
  }

  // ── Datos ──
  id(prefijo) { this.contador += 1; return (prefijo + "_falso_" + String(this.contador).padStart(6, "0") + "_xxxxxxxxxxxx").slice(0, 33); }
  ahora() { this.reloj = Math.max(Date.now(), (this.reloj || 0) + 1); return new Date(this.reloj).toISOString(); }
  crearUsuario(clave, nombre, email) {
    const u = { clave, displayName: nombre, emailAddress: email, raiz: this.id("raiz") };
    this.usuarios.set(clave, u);
    return u;
  }
  fichaPara(clave) {
    const ficha = "ficha-" + clave + "-" + (++this.contador);
    this.fichas.set(ficha, { usuario: this.usuarios.get(clave), caduca: Date.now() + this.caducidad * 1000 });
    return ficha;
  }
  revocarFichas() { this.fichas.clear(); }
  crearArchivo(clave, datos) {
    const u = this.usuarios.get(clave);
    const f = Object.assign({ id: this.id("doc"), name: "Sin título", mimeType: "application/octet-stream", trashed: false, appProperties: {}, contenido: "" }, datos);
    f.parents = datos.parents && datos.parents.length ? datos.parents.map((p) => p === "root" ? u.raiz : p) : [u.raiz];
    f.propietario = u;
    f.version = 1;
    f.modifiedTime = f.modifiedTime || this.ahora();
    f.createdTime = f.createdTime || f.modifiedTime;
    f.permisosPropios = datos.permisosPropios || [{ id: "p-" + u.clave, email: u.emailAddress, role: "owner", displayName: u.displayName }];
    this.archivos.set(f.id, f);
    if (f.mimeType === HOJA && !this.hojas.has(f.id)) {
      this.hojas.set(f.id, { pestanas: [this.nuevaPestana("Hoja 1")] });
    }
    return f;
  }
  nuevaPestana(titulo, filas, props) {
    return {
      sheetId: ++this.contador * 7,
      title: titulo,
      rowCount: (props && props.rowCount) || 1000,
      columnCount: (props && props.columnCount) || 26,
      filas: (filas || []).map((f) => f.map((v) => v === null || v === undefined ? "" : String(v)))
    };
  }
  crearHoja(clave, nombre, padre, pestanas, extra) {
    const f = this.crearArchivo(clave, Object.assign({ name: nombre, mimeType: HOJA, parents: padre ? [padre] : [] }, extra || {}));
    this.hojas.set(f.id, {
      pestanas: Object.entries(pestanas).map(([titulo, filas]) => this.nuevaPestana(titulo, filas, { columnCount: Math.max(26, ...filas.map((x) => x.length)) }))
    });
    return f;
  }
  compartir(archivoId, clave, rol) {
    const u = this.usuarios.get(clave);
    this.archivos.get(archivoId).permisosPropios.push({ id: "p-" + clave + "-" + (++this.contador), email: u.emailAddress, role: rol, displayName: u.displayName });
  }
  pestana(id, titulo) {
    const h = this.hojas.get(id);
    if (!h) throw new ErrorGoogle(404, "Requested entity was not found.", "NOT_FOUND");
    return titulo === undefined ? h.pestanas[0] : h.pestanas.find((p) => p.title === titulo);
  }
  filas(id, titulo) { return this.pestana(id, titulo).filas; }
  tocar(archivoId) {
    const f = this.archivos.get(archivoId);
    if (f) { f.modifiedTime = this.ahora(); f.version += 1; }
  }
  /** Una fila tal y como la ve el usuario: { cabecera: valor }. */
  comoObjeto(id, titulo, fila) {
    const filas = this.filas(id, titulo);
    const o = {};
    filas[0].forEach((c, i) => { o[c] = (filas[fila] || [])[i] || ""; });
    return o;
  }

  // ── Permisos ──
  permisosDe(f) {
    const vistos = new Map();
    const pesos = { reader: 1, commenter: 1, writer: 2, owner: 3 };
    let actual = f, saltos = 0;
    while (actual && saltos++ < 20) {
      for (const p of actual.permisosPropios) {
        const antes = vistos.get(p.email);
        if (!antes || pesos[p.role] > pesos[antes.role]) vistos.set(p.email, p);
      }
      actual = this.archivos.get(actual.parents[0]);
    }
    return Array.from(vistos.values());
  }
  rolDe(f, u) { const p = this.permisosDe(f).find((x) => x.email === u.emailAddress); return p ? p.role : ""; }
  exigir(id, u, escribir) {
    const f = this.archivos.get(id);
    const rol = f && this.rolDe(f, u);
    if (!rol) throw new ErrorGoogle(404, "File not found: " + id + ".", "NOT_FOUND");
    if (escribir && rol !== "owner" && rol !== "writer") throw new ErrorGoogle(403, "The caller does not have permission", "PERMISSION_DENIED");
    return f;
  }
  vista(f, u) {
    const rol = this.rolDe(f, u);
    const editable = rol === "owner" || rol === "writer";
    const persona = (x) => ({ displayName: x.displayName, emailAddress: x.emailAddress, me: x === u });
    return {
      id: f.id, name: f.name, mimeType: f.mimeType, trashed: f.trashed, parents: f.parents.slice(), appProperties: Object.assign({}, f.appProperties),
      modifiedTime: f.modifiedTime, createdTime: f.createdTime, headRevisionId: "rev-" + f.version, version: String(f.version),
      shared: this.permisosDe(f).length > 1, ownedByMe: f.propietario === u, owners: [persona(f.propietario)],
      folderColorRgb: f.folderColorRgb,
      capabilities: { canEdit: editable, canTrash: rol === "owner", canShare: editable, canRename: editable, canMoveItemWithinDrive: editable, canAddChildren: editable, canDelete: rol === "owner", canUntrash: rol === "owner" }
    };
  }

  // ── Fallos provocados ──
  /** fallar({ si: /values/, metodo: "POST", estado: 503, veces: 2 }) · también espera (ms), cortar o cuerpo. */
  fallar(regla) { const r = Object.assign({ veces: Infinity }, regla); this.fallos.push(r); return () => { this.fallos = this.fallos.filter((x) => x !== r); }; }
  sinFallos() { this.fallos = []; }
  peticiones(patron, metodo) { return this.registro.filter((r) => (!patron || patron.test(r.url)) && (!metodo || r.metodo === metodo)); }

  async conectar(contexto) {
    await contexto.route(/^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|google\.com|googleusercontent\.com|gstatic\.com|cloudflare\.com|jsdelivr\.net)\//, (ruta) => this.atender(ruta).catch((e) => {
      if (!/closed|disposed|already handled/i.test(String(e && e.message))) this.desconocidas.push("Fallo interno: " + (e && e.stack));
    }));
  }

  async atender(ruta) {
    const pet = ruta.request();
    const url = new URL(pet.url());
    const metodo = pet.method();
    if (metodo === "OPTIONS") return ruta.fulfill({ status: 204, headers: CABECERAS });
    if (url.hostname === "accounts.google.com") {
      return ruta.fulfill({ status: 200, contentType: "text/javascript", headers: CABECERAS, body: GUION_IDENTIDAD });
    }
    if (!/googleapis\.com$/.test(url.hostname) || url.hostname.startsWith("fonts.")) return ruta.abort();
    const entrada = { t: Date.now(), metodo, url: decodeURIComponent(url.pathname + url.search), estado: 0, cuerpo: pet.postData() || "" };
    const ficha = String(pet.headers().authorization || "").replace(/^Bearer /, "");
    const sesion = this.fichas.get(ficha);
    entrada.usuario = sesion ? sesion.usuario.clave : "";
    this.registro.push(entrada);
    let espera = typeof this.latencia === "function" ? this.latencia(entrada) : this.latencia;
    const fallo = this.fallos.find((r) => r.veces > 0 && (!r.si || r.si.test(entrada.url)) && (!r.metodo || r.metodo === metodo) && (!r.usuario || r.usuario === entrada.usuario));
    if (fallo) {
      fallo.veces -= 1;
      if (fallo.espera) espera += fallo.espera;
      if (fallo.antes) await fallo.antes(entrada);
    }
    if (espera) await new Promise((r) => setTimeout(r, espera));
    if (fallo && fallo.cortar && !fallo.trasGuardar) { entrada.estado = -1; return ruta.abort("internetdisconnected"); }
    if (fallo && fallo.estado) { entrada.estado = fallo.estado; return this.responder(ruta, fallo.estado, fallo.cuerpo !== undefined ? fallo.cuerpo : errorComoGoogle(fallo.estado, fallo.mensaje)); }
    if (fallo && fallo.cuerpo !== undefined) { entrada.estado = 200; return this.responder(ruta, 200, fallo.cuerpo); }
    let estado = 200, cuerpo;
    try {
      if (!sesion || sesion.caduca < Date.now()) throw new ErrorGoogle(401, "Request had invalid authentication credentials.", "UNAUTHENTICATED");
      this.contarCuota(entrada, sesion.usuario);
      cuerpo = this.resolver(url, metodo, pet, sesion.usuario);
    } catch (e) {
      if (!(e instanceof ErrorGoogle)) { this.desconocidas.push(metodo + " " + entrada.url + " → " + e.stack); }
      estado = e.codigo || 500;
      cuerpo = errorComoGoogle(estado, e.message, e.estado);
    }
    entrada.estado = estado;
    // El corte tras guardar imita una respuesta perdida: Google ya aplicó el cambio.
    if (fallo && fallo.cortar && fallo.trasGuardar) { entrada.estado = -1; return ruta.abort("internetdisconnected"); }
    if (fallo && fallo.despues) await fallo.despues(entrada, cuerpo);
    return this.responder(ruta, estado, cuerpo);
  }
  responder(ruta, estado, cuerpo) {
    const texto = typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo === undefined ? {} : cuerpo);
    return ruta.fulfill({ status: estado, contentType: "application/json; charset=utf-8", headers: CABECERAS, body: estado === 204 ? "" : texto });
  }
  contarCuota(entrada, u) {
    if (!/^\/v4\/spreadsheets/.test(entrada.url)) return;
    entrada.lecturaHojas = entrada.metodo === "GET";
    if (!this.cuotaLecturas || !entrada.lecturaHojas) return;
    const hace = Date.now() - 60000;
    const n = this.registro.filter((r) => r.lecturaHojas && r.usuario === u.clave && r.t > hace).length;
    if (n > this.cuotaLecturas) throw new ErrorGoogle(429, "Quota exceeded for quota metric 'Read requests' and limit 'Read requests per minute per user'", "RESOURCE_EXHAUSTED");
  }
  lecturasPorMinuto(clave) {
    const l = this.registro.filter((r) => r.lecturaHojas && r.usuario === clave).map((r) => r.t);
    if (l.length < 2) return l.length;
    const minutos = Math.max((l[l.length - 1] - l[0]) / 60000, 1 / 60);
    return l.length / minutos;
  }

  resolver(url, metodo, pet, u) {
    const json = () => { const t = pet.postData(); return t ? JSON.parse(t) : {}; };
    const ruta = decodeURIComponent(url.pathname);
    if (url.hostname === "www.googleapis.com") {
      if (ruta === "/drive/v3/about") return { user: { displayName: u.displayName, emailAddress: u.emailAddress } };
      if (ruta.startsWith("/upload/drive/v3/files")) return this.subir(url, ruta, metodo, pet, u);
      if (ruta.startsWith("/drive/v3/files")) return this.drive(url, ruta.slice("/drive/v3/files".length), metodo, json, u);
    }
    if (url.hostname === "sheets.googleapis.com") return this.sheets(url, url.pathname, metodo, json, u);
    if (url.hostname === "forms.googleapis.com") return this.forms(url, ruta, metodo, json, u);
    if (url.hostname === "script.googleapis.com") return this.guion(json(), u);
    this.desconocidas.push(metodo + " " + url.href);
    throw new ErrorGoogle(501, "El Google falso no conoce " + url.pathname);
  }

  drive(url, resto, metodo, json, u) {
    if (resto === "" && metodo === "GET") {
      const filtro = compilarConsulta(url.searchParams.get("q") || "trashed=false");
      const lista = [];
      for (const f of this.archivos.values()) {
        if (!this.rolDe(f, u)) continue;
        const proxy = Object.assign({}, f, {
          padresPara: (p) => f.parents.includes(p === "root" ? u.raiz : p),
          compartidoConmigo: f.propietario !== u && f.permisosPropios.some((x) => x.email === u.emailAddress),
          permisos: f.permisosPropios
        });
        if (filtro(proxy)) lista.push(this.vista(f, u));
      }
      const orden = url.searchParams.get("orderBy") || "";
      lista.sort((a, b) => {
        if (/^folder/.test(orden) && (a.mimeType === CARPETA) !== (b.mimeType === CARPETA)) return a.mimeType === CARPETA ? -1 : 1;
        if (/modifiedTime desc/.test(orden)) return b.modifiedTime.localeCompare(a.modifiedTime);
        return a.name.localeCompare(b.name, "es", { numeric: true });
      });
      const desde = Number(url.searchParams.get("pageToken") || 0), hasta = desde + Math.min(this.porPagina || 1000, Number(url.searchParams.get("pageSize")) || 100);
      return Object.assign({ files: lista.slice(desde, hasta) }, hasta < lista.length ? { nextPageToken: String(hasta) } : {});
    }
    if (resto === "" && metodo === "POST") {
      const d = json();
      (d.parents || []).forEach((p) => { if (p !== "root") this.exigir(p, u, true); });
      return this.vista(this.crearArchivo(u.clave, { name: d.name, mimeType: d.mimeType, parents: d.parents, appProperties: d.appProperties || {} }), u);
    }
    const partes = resto.split("/").filter(Boolean);
    const id = partes[0] === "root" ? u.raiz : partes[0];
    if (partes[1] === "permissions") return this.permisos(id, partes[2], metodo, json, u, url);
    if (partes[1] === "copy" && metodo === "POST") {
      const f = this.exigir(id, u), d = json();
      const n = this.crearArchivo(u.clave, { name: d.name || "Copia de " + f.name, mimeType: f.mimeType, parents: d.parents || f.parents });
      if (this.hojas.has(f.id)) this.hojas.set(n.id, JSON.parse(JSON.stringify(this.hojas.get(f.id))));
      return this.vista(n, u);
    }
    if (metodo === "GET") {
      if (id === u.raiz) return { id: u.raiz, name: "Mi unidad", mimeType: CARPETA, capabilities: { canEdit: true } };
      const f = this.exigir(id, u);
      if (url.searchParams.get("alt") === "media") return f.contenido;
      return this.vista(f, u);
    }
    if (metodo === "PATCH") {
      const f = this.exigir(id, u, true), d = json();
      if (d.name !== undefined) f.name = d.name;
      if (d.trashed !== undefined) {
        if (this.rolDe(f, u) !== "owner") throw new ErrorGoogle(403, "The user does not have sufficient permissions for this file.", "PERMISSION_DENIED");
        f.trashed = d.trashed;
      }
      if (d.appProperties) for (const [k, v] of Object.entries(d.appProperties)) { if (v === null) delete f.appProperties[k]; else f.appProperties[k] = String(v); if (v !== null && Buffer.byteLength(k + v) > 124) throw new ErrorGoogle(400, "The key and value of a custom property exceed 124 bytes.", "INVALID_ARGUMENT"); }
      if (Object.keys(f.appProperties).length > 30) throw new ErrorGoogle(403, "The file has too many custom properties.", "PERMISSION_DENIED");
      const quita = (url.searchParams.get("removeParents") || "").split(",").filter(Boolean);
      const pone = (url.searchParams.get("addParents") || "").split(",").filter(Boolean).map((p) => p === "root" ? u.raiz : p);
      if (quita.length || pone.length) f.parents = f.parents.filter((p) => !quita.includes(p) && !(quita.includes("root") && p === u.raiz)).concat(pone);
      if (d.name !== undefined || pone.length) this.tocar(id);
      return this.vista(f, u);
    }
    if (metodo === "DELETE") { this.exigir(id, u, true); this.archivos.delete(id); return {}; }
    throw new ErrorGoogle(501, "Drive falso: " + metodo + " " + resto);
  }
  permisos(id, permisoId, metodo, json, u, url) {
    const f = this.exigir(id, u, metodo !== "GET");
    const vista = (p) => ({ id: p.id, emailAddress: p.email, role: p.role, displayName: p.displayName });
    if (metodo === "GET") return { permissions: this.permisosDe(f).map(vista) };
    if (metodo === "POST") {
      const d = json();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.emailAddress || "")) throw new ErrorGoogle(400, "The specified emailAddress is invalid or not applicable for the given permission type.", "INVALID_ARGUMENT");
      let p = f.permisosPropios.find((x) => x.email === d.emailAddress);
      if (!p) { p = { id: "p-" + (++this.contador), email: d.emailAddress, displayName: d.emailAddress.split("@")[0] }; f.permisosPropios.push(p); }
      p.role = d.role;
      if (url.searchParams.get("sendNotificationEmail") !== "false") this.avisos.push({ para: d.emailAddress, archivo: f.name, id: f.id, mensaje: url.searchParams.get("emailMessage") || "" });
      return vista(p);
    }
    const p = f.permisosPropios.find((x) => x.id === permisoId);
    if (!p) throw new ErrorGoogle(404, "Permission not found: " + permisoId + ".", "NOT_FOUND");
    if (metodo === "PATCH") { p.role = json().role; return vista(p); }
    f.permisosPropios = f.permisosPropios.filter((x) => x !== p);
    return "";
  }
  subir(url, ruta, metodo, pet, u) {
    const cuerpo = pet.postDataBuffer() || Buffer.alloc(0);
    if (metodo === "PATCH") {
      const f = this.exigir(ruta.split("/").pop(), u, true);
      f.contenido = /json/.test(pet.headers()["content-type"] || "") ? cuerpo.toString("utf8") : cuerpo; this.tocar(f.id);
      return this.vista(f, u);
    }
    const linde = Buffer.from("\r\n--" + /boundary=([^;]+)/.exec(pet.headers()["content-type"])[1]), hueco = Buffer.from("\r\n\r\n");
    const entero = Buffer.concat([Buffer.from("\r\n"), cuerpo]), partes = [];
    for (let a = entero.indexOf(linde); a >= 0;) {
      const b = entero.indexOf(linde, a + linde.length);
      if (b < 0) break;
      partes.push(entero.subarray(entero.indexOf(hueco, a) + 4, b));
      a = b;
    }
    const meta = JSON.parse(partes[0].toString("utf8"));
    (meta.parents || []).forEach((p) => { if (p !== "root") this.exigir(p, u, true); });
    const tipo = meta.mimeType || "application/json";
    const f = this.crearArchivo(u.clave, { name: meta.name, mimeType: tipo, parents: meta.parents, appProperties: meta.appProperties || {}, contenido: /json/.test(tipo) ? partes[1].toString("utf8") : partes[1] });
    return this.vista(f, u);
  }

  // ── Sheets ──
  rango(id, a1) {
    const m = /^(?:(?:'((?:[^']|'')*)'|([^!]+))!)?([A-Za-z]{1,3}\d*|\d+)?(?::([A-Za-z]{1,3}\d*|\d+))?$/.exec(a1);
    let titulo, desde, hasta;
    const hoja = this.hojas.get(id);
    if (!hoja) throw new ErrorGoogle(404, "Requested entity was not found.", "NOT_FOUND");
    const entero = a1.replace(/^'|'$/g, "").replace(/''/g, "'");
    if (hoja.pestanas.some((p) => p.title === entero)) titulo = entero;
    else if (m) { titulo = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2]; desde = m[3]; hasta = m[4]; }
    const p = titulo === undefined ? hoja.pestanas[0] : hoja.pestanas.find((x) => x.title === titulo);
    if (!p || (!m && !titulo)) throw new ErrorGoogle(400, "Unable to parse range: " + a1, "INVALID_ARGUMENT");
    const parte = (t) => { const x = /^([A-Za-z]*)(\d*)$/.exec(t || ""); return { c: x[1] ? columnaANumero(x[1]) : null, f: x[2] ? Number(x[2]) - 1 : null }; };
    const a = parte(desde), b = hasta ? parte(hasta) : (desde ? parte(desde) : parte(""));
    const r = { p, f0: a.f === null ? 0 : a.f, c0: a.c === null ? 0 : a.c, f1: b.f === null ? p.rowCount - 1 : b.f, c1: b.c === null ? p.columnCount - 1 : b.c, abierto: !hasta };
    if (r.f0 >= p.rowCount || r.c0 >= p.columnCount) throw new ErrorGoogle(400, "Range (" + a1 + ") exceeds grid limits. Max rows: " + p.rowCount + ", max columns: " + p.columnCount, "INVALID_ARGUMENT");
    return r;
  }
  leer(id, a1) {
    const r = this.rango(id, a1);
    const filas = [];
    for (let f = r.f0; f <= Math.min(r.f1, r.p.filas.length - 1); f++) {
      const fila = (r.p.filas[f] || []).slice(r.c0, r.c1 + 1);
      while (fila.length && !fila[fila.length - 1]) fila.pop();
      filas.push(fila.map((v) => v || ""));
    }
    while (filas.length && !filas[filas.length - 1].length) filas.pop();
    const s = { range: "'" + r.p.title + "'!" + numeroAColumna(r.c0) + (r.f0 + 1) + ":" + numeroAColumna(r.c1) + (r.f1 + 1), majorDimension: "ROWS" };
    if (filas.length) s.values = filas;
    return s;
  }
  escribir(id, a1, valores, modo, conValores) {
    const r = this.rango(id, a1);
    let celdas = 0;
    (valores || []).forEach((fila, i) => (fila || []).forEach((v, j) => {
      const f = r.f0 + i, c = r.c0 + j;
      if (f >= r.p.rowCount || c >= r.p.columnCount) throw new ErrorGoogle(400, "Range (" + a1 + ") exceeds grid limits.", "INVALID_ARGUMENT");
      if (v === null || v === undefined) return;
      while (r.p.filas.length <= f) r.p.filas.push([]);
      const destino = r.p.filas[f];
      while (destino.length <= c) destino.push("");
      destino[c] = modo === "RAW" ? String(v) : interpretarComoUsuario(v);
      celdas += 1;
    }));
    if (conValores) return { updatedRange: a1, updatedCells: celdas, updatedData: this.leer(id, a1) };
    return { updatedRange: "'" + r.p.title + "'!" + numeroAColumna(r.c0) + (r.f0 + 1) + ":" + numeroAColumna(r.c0 + Math.max(0, ((valores || [[]])[0] || []).length - 1)) + (r.f0 + Math.max(1, (valores || []).length)), updatedCells: celdas };
  }
  sheets(url, camino, metodo, json, u) {
    const m = /^\/v4\/spreadsheets(?:\/([^/:]+))?(.*)$/.exec(camino);
    const id = m[1], resto = decodeURIComponent(m[2]);
    if (!id && metodo === "POST") {
      const f = this.crearArchivo(u.clave, { name: (json().properties || {}).title || "Hoja", mimeType: HOJA });
      return { spreadsheetId: f.id };
    }
    const f = this.exigir(id, u, metodo !== "GET" && !/:(batchGetByDataFilter)$/.test(resto));
    const hoja = this.hojas.get(id);
    const props = (p, i) => ({ properties: { sheetId: p.sheetId, title: p.title, index: i, gridProperties: { rowCount: p.rowCount, columnCount: p.columnCount } } });
    if (resto === "" && metodo === "GET") return { spreadsheetId: id, properties: { title: f.name }, sheets: hoja.pestanas.map(props) };
    if (resto === "/values:batchGet") return { spreadsheetId: id, valueRanges: url.searchParams.getAll("ranges").map((r) => this.leer(id, r)) };
    if (resto === "/values:batchUpdate") {
      const d = json();
      const antes = JSON.stringify(hoja.pestanas);
      try {
        const r = d.data.map((x) => this.escribir(id, x.range, x.values, d.valueInputOption, d.includeValuesInResponse));
        this.tocar(id);
        return { spreadsheetId: id, totalUpdatedCells: r.reduce((a, x) => a + x.updatedCells, 0), responses: r };
      } catch (e) { hoja.pestanas = JSON.parse(antes); throw e; }
    }
    if (resto === ":batchUpdate") {
      const antes = JSON.stringify(hoja.pestanas);
      try {
        const replies = json().requests.map((r) => this.operar(hoja, r));
        this.tocar(id);
        return { spreadsheetId: id, replies };
      } catch (e) { hoja.pestanas = JSON.parse(antes); throw e; }
    }
    if (resto.startsWith("/values/")) {
      let a1 = resto.slice(8);
      if (a1.endsWith(":append")) {
        a1 = a1.slice(0, -7);
        const r = this.rango(id, a1), valores = json().values;
        let ultima = r.p.filas.length;
        while (ultima > 0 && !(r.p.filas[ultima - 1] || []).some(Boolean)) ultima--;
        while (r.p.rowCount < ultima + valores.length) r.p.rowCount += valores.length;
        const s = this.escribir(id, "'" + r.p.title.replace(/'/g, "''") + "'!A" + (ultima + 1), valores, url.searchParams.get("valueInputOption"));
        this.tocar(id);
        return { spreadsheetId: id, updates: s };
      }
      if (a1.endsWith(":clear")) {
        const r = this.rango(id, a1.slice(0, -6));
        r.p.filas.forEach((fila, i) => { if (i >= r.f0 && i <= r.f1) fila.forEach((_, j) => { if (j >= r.c0 && j <= r.c1) fila[j] = ""; }); });
        this.tocar(id);
        return {};
      }
      if (metodo === "GET") return this.leer(id, a1);
      if (metodo === "PUT") { const s = this.escribir(id, a1, json().values, url.searchParams.get("valueInputOption")); this.tocar(id); return s; }
    }
    this.desconocidas.push(metodo + " " + url.href);
    throw new ErrorGoogle(501, "Sheets falso: " + metodo + " " + resto);
  }
  operar(hoja, r) {
    const tipo = Object.keys(r)[0], d = r[tipo];
    const busca = (sid) => { const p = hoja.pestanas.find((x) => x.sheetId === sid); if (!p) throw new ErrorGoogle(400, "Invalid requests[0]." + tipo + ": No grid with id: " + sid, "INVALID_ARGUMENT"); return p; };
    if (tipo === "addSheet") {
      const pr = d.properties || {};
      if (hoja.pestanas.some((p) => p.title.toLowerCase() === String(pr.title).toLowerCase())) throw new ErrorGoogle(400, "Invalid requests[0].addSheet: A sheet with the name \"" + pr.title + "\" already exists. Please enter another name.", "INVALID_ARGUMENT");
      if (pr.sheetId && hoja.pestanas.some((p) => p.sheetId === pr.sheetId)) throw new ErrorGoogle(400, "Invalid requests[0].addSheet: Sheet ID already exists.", "INVALID_ARGUMENT");
      const p = this.nuevaPestana(pr.title || "Hoja " + (hoja.pestanas.length + 1), [], pr.gridProperties);
      if (pr.sheetId) p.sheetId = pr.sheetId;
      hoja.pestanas.splice(pr.index === undefined ? hoja.pestanas.length : pr.index, 0, p);
      return { addSheet: { properties: { sheetId: p.sheetId, title: p.title, gridProperties: { rowCount: p.rowCount, columnCount: p.columnCount } } } };
    }
    if (tipo === "deleteSheet") { const p = busca(d.sheetId); hoja.pestanas = hoja.pestanas.filter((x) => x !== p); return {}; }
    if (tipo === "duplicateSheet") {
      const p = busca(d.sourceSheetId), n = JSON.parse(JSON.stringify(p));
      n.sheetId = ++this.contador * 7; n.title = d.newSheetName || "Copia de " + p.title;
      hoja.pestanas.splice(d.insertSheetIndex === undefined ? hoja.pestanas.length : d.insertSheetIndex, 0, n);
      return { duplicateSheet: { properties: { sheetId: n.sheetId, title: n.title } } };
    }
    if (tipo === "updateSheetProperties") {
      const p = busca(d.properties.sheetId), g = d.properties.gridProperties || {};
      if (/title/.test(d.fields)) p.title = d.properties.title;
      if (g.rowCount) p.rowCount = g.rowCount;
      if (g.columnCount) p.columnCount = g.columnCount;
      if (/index/.test(d.fields)) { hoja.pestanas = hoja.pestanas.filter((x) => x !== p); hoja.pestanas.splice(d.properties.index, 0, p); }
      return {};
    }
    if (tipo === "appendDimension") { const p = busca(d.sheetId); if (d.dimension === "COLUMNS") p.columnCount += d.length; else p.rowCount += d.length; return {}; }
    if (tipo === "insertDimension" || tipo === "deleteDimension") {
      const g = d.range, p = busca(g.sheetId), n = g.endIndex - g.startIndex, mete = tipo === "insertDimension";
      if (g.dimension === "ROWS") {
        if (!mete && g.startIndex >= p.rowCount) throw new ErrorGoogle(400, "Invalid requests[0].deleteDimension: Cannot delete a row that doesn't exist.", "INVALID_ARGUMENT");
        if (mete) { while (p.filas.length < g.startIndex) p.filas.push([]); p.filas.splice(g.startIndex, 0, ...Array.from({ length: n }, () => [])); }
        else p.filas.splice(g.startIndex, n);
        p.rowCount += mete ? n : -n;
      } else {
        p.filas.forEach((f) => { if (mete) f.splice(g.startIndex, 0, ...new Array(n).fill("")); else f.splice(g.startIndex, n); });
        p.columnCount += mete ? n : -n;
      }
      return {};
    }
    if (tipo === "appendCells") {
      const p = busca(d.sheetId);
      let ultima = p.filas.length;
      while (ultima > 0 && !(p.filas[ultima - 1] || []).some(Boolean)) ultima--;
      p.filas.length = ultima;
      d.rows.forEach((f) => p.filas.push(f.values.map((c) => { const v = c.userEnteredValue || {}; return String(v.stringValue !== undefined ? v.stringValue : v.numberValue !== undefined ? v.numberValue : ""); })));
      p.rowCount = Math.max(p.rowCount, p.filas.length);
      return {};
    }
    if (tipo === "updateCells") {
      const s = d.start || { sheetId: d.range.sheetId, rowIndex: d.range.startRowIndex, columnIndex: d.range.startColumnIndex }, p = busca(s.sheetId);
      (d.rows || []).forEach((f, i) => (f.values || []).forEach((c, j) => {
        const v = c.userEnteredValue || {}, t = v.stringValue !== undefined ? v.stringValue : v.numberValue !== undefined ? v.numberValue : v.boolValue !== undefined ? v.boolValue : "";
        this.escribir([...this.hojas].find(([, h]) => h === hoja)[0], "'" + p.title.replace(/'/g, "''") + "'!" + numeroAColumna((s.columnIndex || 0) + j) + ((s.rowIndex || 0) + i + 1), [[t]], "RAW");
      }));
      return {};
    }
    if (["repeatCell", "updateDimensionProperties", "autoResizeDimensions", "addProtectedRange", "updateBorders", "setDataValidation"].includes(tipo)) return {};
    this.desconocidas.push("batchUpdate " + tipo);
    throw new ErrorGoogle(400, "Operación no admitida por el Google falso: " + tipo);
  }

  // ── Forms ──
  crearFormulario(clave, titulo, padre, preguntas, extra) {
    const f = this.crearArchivo(clave, Object.assign({ name: titulo, mimeType: FORMULARIO, parents: padre ? [padre] : [] }, extra || {}));
    const form = { formId: f.id, info: { title: titulo, documentTitle: titulo, description: "" }, items: [], revisionId: "1", respuestas: [], publishSettings: { publishState: { isPublished: true, isAcceptingResponses: true } } };
    (preguntas || []).forEach((p) => form.items.push(this.itemDe(p)));
    this.formularios.set(f.id, form);
    return f;
  }
  itemDe(p) {
    const it = { itemId: this.id("it"), title: p.titulo, description: p.descripcion || "" };
    if (p.seccion) it.pageBreakItem = {};
    else {
      const q = { questionId: this.id("q"), required: !!p.obligatoria };
      if (p.opciones) q.choiceQuestion = { type: p.varias ? "CHECKBOX" : "RADIO", options: p.opciones.map((o) => ({ value: o })) };
      else q.textQuestion = { paragraph: !!p.parrafo };
      it.questionItem = { question: q };
    }
    return it;
  }
  /** Alguien rellena el formulario: guarda la respuesta y la añade a la hoja vinculada. */
  responderFormulario(formId, valores, email) {
    const form = this.formularios.get(formId), ahora = this.ahora(), answers = {};
    form.items.forEach((it) => {
      const q = it.questionItem && it.questionItem.question;
      if (q && valores[it.title] !== undefined) answers[q.questionId] = { questionId: q.questionId, textAnswers: { answers: [].concat(valores[it.title]).map((v) => ({ value: String(v) })) } };
    });
    form.respuestas.push({ responseId: this.id("resp"), createTime: ahora, lastSubmittedTime: ahora, respondentEmail: email || "", answers });
    if (form.linkedSheetId) {
      const p = this.hojas.get(form.linkedSheetId).pestanas.find((x) => x.sheetId === form.pestanaRespuestas);
      const fecha = new Date(ahora).toLocaleString("es-ES");
      p.filas.push(p.filas[0].map((c) => c === "Marca temporal" ? fecha : valores[c] === undefined ? "" : [].concat(valores[c]).join(", ")));
      this.tocar(form.linkedSheetId);
    }
    this.tocar(formId);
  }
  vincular(formId, hojaId) {
    const form = this.formularios.get(formId), hoja = this.hojas.get(hojaId);
    const titulos = form.items.filter((i) => i.questionItem).map((i) => i.title);
    const p = this.nuevaPestana("Respuestas de formulario 1", [["Marca temporal"].concat(titulos)], { columnCount: Math.max(26, titulos.length + 1), rowCount: 100 });
    hoja.pestanas.unshift(p);
    form.linkedSheetId = hojaId; form.pestanaRespuestas = p.sheetId;
  }
  forms(url, camino, metodo, json, u) {
    const m = /^\/v1\/forms(?:\/([^/:]+))?(.*)$/.exec(camino);
    if (!m[1]) { const d = json(); const f = this.crearFormulario(u.clave, d.info.title, null, []); return this.vistaForm(f.id); }
    this.exigir(m[1], u, metodo !== "GET");
    const form = this.formularios.get(m[1]);
    if (!form) throw new ErrorGoogle(404, "Requested entity was not found.", "NOT_FOUND");
    if (m[2] === "" && metodo === "GET") return this.vistaForm(m[1]);
    if (m[2] === "/responses") {
      const n = Math.min(5000, Number(url.searchParams.get("pageSize")) || 5000), desde = Number(url.searchParams.get("pageToken") || 0);
      const s = { responses: form.respuestas.slice(desde, desde + n) };
      if (form.respuestas.length > desde + n) s.nextPageToken = String(desde + n);
      return s;
    }
    if (m[2] === ":setPublishSettings") { form.publishSettings = json().publishSettings; return {}; }
    if (m[2] === ":batchUpdate") {
      const d = json();
      if (d.writeControl && d.writeControl.requiredRevisionId && d.writeControl.requiredRevisionId !== form.revisionId) throw new ErrorGoogle(400, "The required revision ID does not match the latest revision.", "FAILED_PRECONDITION");
      const replies = d.requests.map((r) => {
        if (r.updateFormInfo) { Object.assign(form.info, r.updateFormInfo.info); return {}; }
        if (r.createItem) {
          const it = JSON.parse(JSON.stringify(r.createItem.item));
          it.itemId = it.itemId || this.id("it");
          if (it.questionItem) it.questionItem.question.questionId = it.questionItem.question.questionId || this.id("q");
          form.items.splice(r.createItem.location.index, 0, it);
          return { createItem: { itemId: it.itemId, questionId: it.questionItem ? [it.questionItem.question.questionId] : [] } };
        }
        if (r.deleteItem) { if (!form.items[r.deleteItem.location.index]) throw new ErrorGoogle(400, "Invalid index", "INVALID_ARGUMENT"); form.items.splice(r.deleteItem.location.index, 1); return {}; }
        if (r.updateItem) {
          const viejo = form.items[r.updateItem.location.index], n = r.updateItem.item;
          if (!viejo) throw new ErrorGoogle(400, "Invalid index", "INVALID_ARGUMENT");
          const q = viejo.questionItem && viejo.questionItem.question.questionId;
          form.items[r.updateItem.location.index] = Object.assign(JSON.parse(JSON.stringify(n)), { itemId: viejo.itemId });
          if (q && form.items[r.updateItem.location.index].questionItem) form.items[r.updateItem.location.index].questionItem.question.questionId = q;
          return {};
        }
        if (r.moveItem) { const [it] = form.items.splice(r.moveItem.originalLocation.index, 1); form.items.splice(r.moveItem.newLocation.index, 0, it); return {}; }
        this.desconocidas.push("forms.batchUpdate " + Object.keys(r)[0]);
        throw new ErrorGoogle(400, "No admitido");
      });
      form.revisionId = String(Number(form.revisionId) + 1);
      this.tocar(m[1]);
      return { replies, writeControl: { requiredRevisionId: form.revisionId } };
    }
    throw new ErrorGoogle(501, "Forms falso: " + metodo + " " + camino);
  }
  vistaForm(id) {
    const f = this.formularios.get(id);
    const s = { formId: id, info: f.info, items: f.items, revisionId: f.revisionId, publishSettings: f.publishSettings, responderUri: "https://docs.google.com/forms/d/e/" + id + "/viewform" };
    if (f.linkedSheetId) s.linkedSheetId = f.linkedSheetId;
    return JSON.parse(JSON.stringify(s));
  }
  guion(d, u) {
    const [formId, hojaId] = d.parameters || [];
    this.exigir(formId, u, true);
    if (d.function === "linkFormToSpreadsheet") { this.exigir(hojaId, u, true); this.vincular(formId, hojaId); }
    else if (d.function === "unlinkFormFromSpreadsheet") { delete this.formularios.get(formId).linkedSheetId; }
    else throw new ErrorGoogle(404, "Script function not found: " + d.function);
    return { done: true, response: { result: { ok: true } } };
  }
}

function errorComoGoogle(codigo, mensaje, estado) {
  const textos = { 401: "Request had invalid authentication credentials.", 403: "The caller does not have permission", 404: "Requested entity was not found.", 429: "Quota exceeded for quota metric 'Read requests'", 500: "Internal error encountered.", 503: "The service is currently unavailable." };
  return { error: { code: codigo, message: mensaje || textos[codigo] || "Error", status: estado || "" } };
}

/* Sustituye a https://accounts.google.com/gsi/client. window.__ficha la pone navegador.js. */
const GUION_IDENTIDAD = `window.google = window.google || {}; google.accounts = { oauth2: { initTokenClient: function (c) {
  return { requestAccessToken: function (o) {
    if (window.__accesoGoogle === "cerrado") { setTimeout(function () { c.error_callback({ type: "popup_closed" }); }, 20); return; }
    if (window.__accesoGoogle === "denegado") { setTimeout(function () { c.callback({ error: "access_denied" }); }, 20); return; }
    Promise.resolve(window.__pedirFicha()).then(function (f) {
      c.callback({ access_token: f.ficha, expires_in: f.caduca, scope: c.scope, token_type: "Bearer" });
    });
  } };
} } };`;

module.exports = { GoogleFalso, ErrorGoogle, CARPETA, HOJA, FORMULARIO, numeroAColumna, columnaANumero, interpretarComoUsuario };
