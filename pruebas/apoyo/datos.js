"use strict";
/* Delegación inventada: todas las personas son ficticias y los correos son @example.com. */
const { GoogleFalso, CARPETA } = require("./google-falso");

const FUEGO = { paella: "🥘 Sí, para paella", torra: "🔥 Sí, para torrá", comparto: "🤝 Comparto punto de fuego con otro grupo", no: "❌ No" };
const MAX = 8;
const num = (n) => String(n).padStart(2, "0");

function cabecera(conGestion) {
  const c = ["Marca temporal", "Responsable - nombre completo", "Responsable - email UPV", "Responsable - DNI", "Responsable - telefono",
    "Paella - punto de fuego", "Paella - responsable del otro grupo", "Paella - participa en concurso"];
  for (let n = 2; n <= MAX; n++) c.push(`Asistente ${num(n)} - nombre completo`, `Asistente ${num(n)} - DNI`, `Asistente ${num(n)} - email UPV`);
  c.push("Grupo - declaracion de grupo completo", "Normativa - aceptacion de convivencia");
  if (conGestion) c.push("Pago - estado", "Pago - quien paga", "Pago - importe", "Paella - punto de fuego concedido");
  return c;
}

let serie = 0;
function persona(nombre) {
  serie += 1;
  const dni = String(10000000 + serie * 137);
  return { nombre, dni: dni + "TRWAGMYFPDXBNJZSQVHLCKE"[Number(dni) % 23], email: nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, ".") + "@example.com" };
}
function fila(cab, g) {
  const [resp, ...resto] = g.personas.map(persona);
  const v = {
    "Marca temporal": g.fecha, "Responsable - nombre completo": resp.nombre, "Responsable - email UPV": resp.email, "Responsable - DNI": resp.dni,
    "Responsable - telefono": "6000000" + num(serie % 90 + 10), "Paella - punto de fuego": g.fuego, "Paella - responsable del otro grupo": g.otro || "NO",
    "Paella - participa en concurso": g.concurso ? "Si" : "No", "Grupo - declaracion de grupo completo": "Acepta", "Normativa - aceptacion de convivencia": "Acepto",
    "Pago - estado": g.pago || "", "Pago - quien paga": g.pago === "Pagado" ? resp.nombre : "", "Pago - importe": g.importe === undefined ? "" : String(g.importe),
    "Paella - punto de fuego concedido": g.concedido || ""
  };
  resto.forEach((p, i) => { const n = num(i + 2); v[`Asistente ${n} - nombre completo`] = p.nombre; v[`Asistente ${n} - DNI`] = p.dni; v[`Asistente ${n} - email UPV`] = p.email; });
  return cab.map((c) => v[c] || "");
}

const GRUPOS = [
  { fecha: "02/03/2027 10:12:31", personas: ["Lucía Ferrer Mas", "Hugo Soler Pina", "Nerea Vidal Roca", "Izan Molina Rey", "Carla Prats Gil"], fuego: FUEGO.paella, concurso: true, pago: "Pagado", importe: 60, concedido: "Sí" },
  { fecha: "02/03/2027 11:40:05", personas: ["Marcos Ibáñez Sala", "Julia Cano Vera", "Adrián Pons León", "Sara Bosch Lara", "Leo Marín Cruz", "Emma Rius Tena", "Joel Mora Blasco", "Irene Sanz Oller"], fuego: FUEGO.torra, pago: "Pagado", importe: 96, concedido: "Sí" },
  { fecha: "03/03/2027 09:02:44", personas: ["Paula Navarro Gisbert", "Dario Llopis Mira", "Noa Castells Ruiz", "Pau Alemany Font"], fuego: FUEGO.comparto, otro: "Lucía Ferrer Mas", pago: "Pendiente de pago", importe: 48 },
  { fecha: "03/03/2027 16:21:10", personas: ["Álex Romero Díaz", "Claudia Beltrán Seguí", "Mario Ortiz Peña", "Vera Campos Lillo", "Bruno Gallego Sáez", "Ona Miralles Puig"], fuego: FUEGO.no, concurso: true, pago: "Pendiente de pago", importe: 72 },
  { fecha: "04/03/2027 12:55:00", personas: ["Teresa Blanco Ureña", "Óscar Nadal Vives", "Lía Pastor Ferri"], fuego: FUEGO.paella, concurso: true },
  { fecha: "05/03/2027 18:30:27", personas: ["Rubén Esteve Calvo", "Marta Quiles Bernal", "Iker Sempere Olmos", "Gala Torres Amat", "Nil Giner Baeza", "Aina Lluch Morant", "Saúl Peris Donat"], fuego: FUEGO.torra }
];

/** Grupos de relleno, con algún nombre larguísimo, para ver la aplicación llena. */
function muchosGrupos(cuantos) {
  const NOMBRES = ["Aitana", "Bernat", "Candela", "Dídac", "Elvira", "Ferran", "María del Consuelo Inmaculada", "Gonzalo"];
  const APELLIDOS = ["Arnau", "Benlloch", "Cebrián", "Doménech", "Escrivà de Romaní y Fernández de Córdoba", "Fuster", "Garrigues"];
  const nombre = (n) => NOMBRES[n % 8] + " " + APELLIDOS[n % 7] + " " + APELLIDOS[(n * 3 + 1) % 7];
  return Array.from({ length: cuantos }, (_, i) => ({
    fecha: "06/03/2027 10:" + num(i % 60) + ":00", personas: Array.from({ length: 1 + i % MAX }, (__, k) => nombre(i * 5 + k * 11)),
    fuego: Object.values(FUEGO)[i % 4], concurso: i % 3 === 0, pago: ["Pagado", "Pendiente de pago", "Parcial", ""][i % 4], importe: i % 4 === 3 ? undefined : (1 + i % MAX) * 12
  }));
}

function preguntas() {
  const p = [{ seccion: true, titulo: "Responsable" }];
  const abierta = (titulo) => p.push({ titulo, obligatoria: true });
  ["Responsable - nombre completo", "Responsable - email UPV", "Responsable - DNI", "Responsable - telefono"].forEach(abierta);
  p.push({ seccion: true, titulo: "Grupo y paella" });
  p.push({ titulo: "Paella - punto de fuego", obligatoria: true, opciones: Object.values(FUEGO) });
  abierta("Paella - responsable del otro grupo");
  p.push({ titulo: "Paella - participa en concurso", obligatoria: true, opciones: ["Si", "No"] });
  p.push({ seccion: true, titulo: "Integrantes (7)" });
  for (let n = 2; n <= MAX; n++) ["nombre completo", "DNI", "email UPV"].forEach((x) => p.push({ titulo: `Asistente ${num(n)} - ${x}` }));
  p.push({ seccion: true, titulo: "Confirmacion final" });
  p.push({ titulo: "Grupo - declaracion de grupo completo", obligatoria: true, opciones: ["Acepta"], varias: true });
  p.push({ titulo: "Normativa - aceptacion de convivencia", obligatoria: true, opciones: ["Acepto"], varias: true });
  return p;
}

/** Tres paellas de una delegación: una a medias, una cerrada y una vacía. Con { grupos: 60 }, la primera llega a 60 grupos. */
function crearDelegacion(opciones = {}) {
  serie = 0;
  const g = new GoogleFalso(opciones);
  g.crearUsuario("ana", "Ana Prueba", "ana@example.com");
  g.crearUsuario("bea", "Beatriz Ejemplo", "bea@example.com");
  g.crearUsuario("carles", "Carles Lectura", "carles@example.com");
  g.crearUsuario("dani", "Dani Ajeno", "dani@example.com");
  const raiz = g.crearArchivo("ana", { name: "Paellas.net", mimeType: CARPETA });
  const paella = (nombre, fecha) => g.crearArchivo("ana", { name: nombre, mimeType: CARPETA, parents: [raiz.id], appProperties: { paellasType: "paella" }, modifiedTime: fecha });
  const primavera = paella("Paella de primavera", "2027-03-05T18:31:00.000Z");
  const bienvenida = paella("Paella de bienvenida", "2026-10-04T18:00:00.000Z");
  const vacia = paella("Paella de fin de curso", "2027-02-01T10:00:00.000Z");
  [primavera, bienvenida].forEach((p) => { g.compartir(p.id, "bea", "writer"); g.compartir(p.id, "carles", "reader"); });

  const cab = cabecera(true);
  const hoja = g.crearHoja("ana", "Inscripción primavera (Respuestas)", primavera.id, {
    "Respuestas de formulario 1": [cab].concat(GRUPOS.concat(muchosGrupos(Math.max(0, (opciones.grupos || 0) - GRUPOS.length))).map((x) => fila(cab, x)))
  }, { modifiedTime: "2027-03-05T18:31:00.000Z" });
  const form = g.crearFormulario("ana", "Inscripción primavera", primavera.id, preguntas(), { appProperties: { paellasLinkedSheetId: hoja.id } });
  const f = g.formularios.get(form.id);
  f.linkedSheetId = hoja.id;
  f.pestanaRespuestas = g.pestana(hoja.id).sheetId;
  const presupuesto = g.crearHoja("ana", "Presupuesto", primavera.id, { "Hoja 1": [["Concepto", "Euros"], ["Leña", "120"], ["Arroz", "85"]] });

  const cab2 = cabecera(true);
  const hojaCerrada = g.crearHoja("ana", "Inscripción bienvenida (Respuestas)", bienvenida.id, {
    "Respuestas de formulario 1": [cab2].concat(GRUPOS.slice(0, 2).map((x) => fila(cab2, Object.assign({}, x, { pago: "Pagado", importe: 50 }))))
  }, { modifiedTime: "2026-10-04T18:00:00.000Z" });
  return { google: g, raiz, primavera, bienvenida, vacia, hoja, form, presupuesto, hojaCerrada, PESTANA: "Respuestas de formulario 1" };
}

module.exports = { crearDelegacion, cabecera, fila, GRUPOS, FUEGO };
