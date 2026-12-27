/* Reglas de la hoja y de las entradas, sin pantalla ni red. Las usa index.html y las
   comprueba pruebas/casos/nucleo.js directamente con Node. */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.PaellasNucleo = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const texto = function (valor) { return valor === null || valor === undefined ? "" : String(valor); };

  /* ── Seguir a cada fila cuando otra persona inserta, borra u ordena ──
     Google Sheets solo entiende posiciones. Para no escribir en el grupo equivocado se
     compara la fila que conocíamos con las que hay ahora, mirando solo datos que en la
     hoja antigua eran únicos en su columna (nombres, DNI, correos, fechas…). */
  function rasgosDistintivos(filas) {
    const veces = [];
    filas.forEach(function (fila) {
      (fila || []).forEach(function (valor, col) {
        const t = texto(valor).trim();
        if (t.length < 4) return;
        if (!veces[col]) veces[col] = new Map();
        veces[col].set(t, (veces[col].get(t) || 0) + 1);
      });
    });
    return filas.map(function (fila) {
      const rasgos = [];
      (fila || []).forEach(function (valor, col) {
        const t = texto(valor).trim();
        if (t.length >= 4 && veces[col].get(t) === 1) rasgos.push([col, t]);
      });
      return rasgos;
    });
  }
  function filasIguales(a, b) {
    const largo = Math.max((a || []).length, (b || []).length);
    for (let i = 0; i < largo; i += 1) if (texto(a && a[i]) !== texto(b && b[i])) return false;
    return true;
  }
  /** Lo mismo con las columnas, por su cabecera: { col antigua: col nueva o -1 }. */
  function seguirColumnas(antes, ahora) {
    antes = (antes || []).map(function (v) { return texto(v).trim(); });
    ahora = (ahora || []).map(function (v) { return texto(v).trim(); });
    return antes.map(function (cab, col) {
      if (cab === (ahora[col] || "")) return col;
      if (!cab) return ahora[col] ? -1 : col;
      const sitio = ahora.indexOf(cab);
      if (sitio !== -1) return ahora.lastIndexOf(cab) === sitio ? sitio : -1;
      // La cabecera se ha reescrito en su sitio: sigue siendo la misma columna.
      return antes.indexOf(ahora[col]) === -1 && antes.length === ahora.length ? col : -1;
    });
  }
  /** Para cada fila antigua, su posición en las nuevas o -1 si ya no está. */
  function seguirFilas(antes, ahora) {
    antes = antes || [];
    ahora = ahora || [];
    const destino = new Array(antes.length).fill(-1);
    const ocupadas = new Set();
    const pendientes = [];
    antes.forEach(function (fila, i) {
      if (i < ahora.length && filasIguales(fila, ahora[i])) { destino[i] = i; ocupadas.add(i); }
      else pendientes.push(i);
    });
    if (!pendientes.length) return destino;
    const rasgos = rasgosDistintivos(antes);
    const candidatas = [];
    pendientes.forEach(function (i) {
      const propios = rasgos[i];
      if (!propios.length) return;
      ahora.forEach(function (fila, j) {
        if (ocupadas.has(j)) return;
        let comunes = 0;
        propios.forEach(function (r) { if (texto(fila && fila[r[0]]).trim() === r[1]) comunes += 1; });
        if (comunes) candidatas.push({ i: i, j: j, parecido: comunes / propios.length, comunes: comunes });
      });
    });
    candidatas.sort(function (a, b) {
      return b.parecido - a.parecido || b.comunes - a.comunes || Math.abs(a.i - a.j) - Math.abs(b.i - b.j);
    });
    candidatas.forEach(function (c) {
      if (destino[c.i] !== -1 || ocupadas.has(c.j) || (c.parecido < 0.3 && c.comunes < 2)) return;
      destino[c.i] = c.j;
      ocupadas.add(c.j);
    });
    // Filas sin nada que las distinga (vacías o de otra clase de hoja): se quedan en su
    // sitio si la hoja no ha cambiado de tamaño y nadie más ocupa ese lugar.
    pendientes.forEach(function (i) {
      if (destino[i] !== -1 || rasgos[i].length) return;
      if (antes.length === ahora.length && !ocupadas.has(i)) { destino[i] = i; ocupadas.add(i); }
      else if (i >= ahora.length && !(antes[i] || []).some(function (v) { return texto(v).trim(); })) destino[i] = i;
    });
    // Con pocos datos (un grupo que solo tiene nombre) basta con que hayan cambiado una o dos celdas.
    if (antes.length === ahora.length) {
      pendientes.forEach(function (i) {
        if (destino[i] !== -1 || ocupadas.has(i)) return;
        const largo = Math.max((antes[i] || []).length, (ahora[i] || []).length);
        let distintas = 0;
        for (let col = 0; col < largo; col += 1) if (texto((antes[i] || [])[col]) !== texto((ahora[i] || [])[col])) distintas += 1;
        if (distintas <= 2) { destino[i] = i; ocupadas.add(i); }
      });
    }
    return destino;
  }

  /* ── Escribir sin que Sheets "interprete" ──
     Con USER_ENTERED, 0612… pierde el cero y +34… o =… se vuelven fórmulas. Un
     apóstrofo delante guarda el texto tal cual y no se ve en la celda. */
  function comoTexto(valor) {
    const t = texto(valor);
    if (!t) return "";
    return /^[\s=+\-'@.,\d]/.test(t) || /^(true|false|verdadero|falso)$/i.test(t) || /\d[/:-]\d/.test(t) ? "'" + t : t;
  }
  function comoImporte(valor) {
    const limpio = texto(valor).replace(/[\s€]/g, "");
    if (!limpio) return "";
    let n = limpio;
    if (n.indexOf(",") !== -1) n = n.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(n)) n = n.replace(/\./g, "");
    return /^-?\d*\.?\d+$/.test(n) ? Number(n) : comoTexto(valor);
  }

  /* ── Códigos de entrada ── */
  const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin I, O, 0 ni 1
  function codigoNuevo(ocupados) {
    const usados = ocupados || new Set();
    for (;;) {
      const azar = new Uint8Array(10);
      globalThis.crypto.getRandomValues(azar);
      const codigo = "PAE-" + Array.from(azar, function (b) { return LETRAS[b % 32]; }).join("");
      if (!usados.has(codigo)) return codigo;
    }
  }
  function limpiarCodigo(valor) { return texto(valor).trim().toUpperCase(); }

  /* ── Registro de entradas ──
     Cada acceso se añade como una fila nueva. Google pone las filas añadidas una detrás
     de otra, así que la primera de un código es la que vale aunque dos móviles escaneen
     a la vez. «Anulada» deja entrar otra vez con ese código. */
  const CABECERA_REGISTRO = ["Código", "Hora", "Persona", "Validada por", "Qué", "Marca"];
  const ENTRA = "Entra";
  const ANULADA = "Anulada";
  // Otro acceso con la misma entrada, dado a sabiendas en la puerta. Queda apuntado sin
  // tocar el primero, que sigue siendo el que cuenta (y el único que leen otras versiones).
  const OTRA_VEZ = "Entra otra vez";
  const ENVIADA = "Enviada ";
  const ANULA_A = " anula ";
  const REPITE = " repite ";
  // Sin añadir columnas, tanto una anulación como un nuevo paso apuntan al
  // acceso exacto que se revisó en la puerta.
  function marcaRegistro(que, persona) {
    const id = codigoNuevo().slice(4);
    if (que === ANULADA) return id + ANULA_A + (persona.marca || "manual");
    if (que === OTRA_VEZ) return id + REPITE + (persona.marca || "manual");
    return persona.enviada ? ENVIADA + id : id;
  }
  function leerRegistro(filas, codigo) {
    const buscado = limpiarCodigo(codigo);
    let vigente = null, enviada = false, otra = "";
    if (!buscado) return { vigente, enviada, otra };
    (filas || []).forEach(function (fila) {
      if (limpiarCodigo(fila && fila[0]) !== buscado) return;
      const que = texto(fila[4]).trim();
      const marca = texto(fila[5]);
      if (que === ANULADA || que === OTRA_VEZ) {
        const nexo = que === ANULADA ? ANULA_A : REPITE;
        const separador = marca.indexOf(nexo);
        // Los registros anteriores no contienen una referencia.
        if (separador >= 0 && marca.slice(separador + nexo.length) !== (vigente?.marca || "manual")) return;
        if (que === OTRA_VEZ) { otra = texto(fila[1]); return; }
        vigente = null;
        otra = "";
      } else if (que === ENTRA && !vigente) {
        enviada = marca.startsWith(ENVIADA);
        vigente = { codigo: buscado, hora: texto(fila[1]), persona: texto(fila[2]), por: texto(fila[3]), marca };
        otra = "";
      }
    });
    return { vigente, enviada, otra };
  }
  function entradaVigente(filas, codigo) {
    return leerRegistro(filas, codigo).vigente;
  }

  /* Google limita las lecturas por persona y minuto: si algo falla se espera cada vez más. */
  function esperaTrasFallo(seguidos, base, tope) {
    return Math.min(tope, base * Math.pow(2, Math.max(0, seguidos - 1)));
  }

  return {
    seguirFilas: seguirFilas,
    seguirColumnas: seguirColumnas,
    comoTexto: comoTexto,
    comoImporte: comoImporte,
    codigoNuevo: codigoNuevo,
    limpiarCodigo: limpiarCodigo,
    entradaVigente: entradaVigente,
    marcaRegistro: marcaRegistro,
    leerRegistro: leerRegistro,
    CABECERA_REGISTRO: CABECERA_REGISTRO,
    ENTRA: ENTRA,
    ANULADA: ANULADA,
    OTRA_VEZ: OTRA_VEZ,
    esperaTrasFallo: esperaTrasFallo
  };
});
