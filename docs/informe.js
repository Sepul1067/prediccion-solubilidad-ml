/* ===========================================================================
   informe.js — Informe de preformulación en PDF de la molécula en pantalla
   ---------------------------------------------------------------------------
   Añadido a petición del tutor del TFG: «También puede estar bien que te
   permita descargar en PDF la información en un informe. (Incluir en el propio
   informe de forma breve cómo se ha calculado cada dato puede estar bien
   también)».

   ···························································································
   1. POR QUÉ jsPDF Y NO html2pdf NI LA VENTANA DE IMPRESIÓN
   ···························································································
   Se probaron las tres vías antes de escribir esto:

   · Ventana de impresión (window.print() con una hoja @media print). Es la más
     barata, pero en el móvil —que es donde se va a usar— no produce un archivo:
     abre el diálogo del sistema y deja al usuario elegir «Guardar como PDF»,
     con el encabezado y el pie del navegador metidos en la página. Además
     imprimiría la interfaz (controles, deslizador de pH, botones), no un
     informe. Descartada.

   · html2pdf / html2canvas. Rasteriza el DOM: el resultado es una IMAGEN de la
     página dentro de un PDF. El texto deja de ser seleccionable y de poder
     buscarse, los PDF pesan megas y a 390 px de ancho sale un informe con la
     maquetación del móvil. Descartada por lo mismo que pedía el encargo:
     texto seleccionable y archivo ligero.

   · jsPDF dibujando el informe a mano (esto). El texto se escribe como texto
     real en el PDF: se selecciona, se busca y se copia; el archivo ronda los
     40-60 kB (lo único rasterizado es el dibujo 2D de la molécula, que ya nace
     como SVG sin texto que seleccionar); y la maquetación es A4 de verdad,
     independiente del ancho de la pantalla. Cuesta más código, pero es la
     única de las tres que cumple las tres condiciones.

   La biblioteca va AUTOALOJADA en docs/jspdf.umd.min.js (jsPDF 2.5.2, MIT, ver
   jspdf-LICENSE.txt), igual que RDKit, OpenChemLib y las tipografías: la página
   no le pide nada a ningún CDN y sigue funcionando sin conexión. Se carga
   PEREZOSAMENTE, la primera vez que se pulsa el botón, para no añadir 357 kB a
   la carga inicial en el móvil.

   ···························································································
   2. TILDES Y SÍMBOLOS
   ···························································································
   Con las tipografías estándar del PDF (Helvetica) jsPDF codifica en
   WinAnsi/cp1252. Ahí están todas las tildes, la ñ, «», ±, ·, °, µ, Å y ².
   NO están los subíndices y superíndices Unicode (₀, ⁻⁴), ni ≤, ≥ o −
   (menos tipográfico): saldrían como símbolos sueltos. Por eso todo lo que se
   escribe en el PDF pasa por limpia(), que los convierte a su equivalente
   plano (S₀ → S0, D₀ → D0, ≤ → <=, 10⁻⁴ → 10^-4). Se prefirió esto a empotrar
   una tipografía completa, que añadiría cientos de kB al repositorio y al
   propio PDF para ganar cuatro glifos.

   ···························································································
   3. DE DÓNDE SALE CADA DATO DEL INFORME
   ···························································································
   Nada se vuelve a calcular aquí: el informe refleja exactamente lo que hay en
   pantalla, y las fórmulas siguen viviendo donde ya estaban.
     · identificación, descriptores y predicción → INFORME.registra(), que
       index.html llama al final de calcular() con los números ya calculados;
     · fórmula molecular → capa de fórmula del InChI que genera RDKit;
     · estructura 2D → el mismo SVG de RDKit que se ve en la tarjeta;
     · S0, carácter ácido-base, pKa, pH y la curva → el estado que el usuario ha
       introducido en el apartado «Solubilidad intrínseca y pH» (ionizacion.js) y
       su propia función Ionizacion.logSpH, que es la que pinta la curva en
       pantalla;
     · BCS → BCS._est, BCS._evaluaSolubilidad y BCS._clase (bcs.js), con sus
       constantes y sus fuentes, para que el PDF no pueda decir algo distinto
       de la pantalla.
   Si falta la dosis o el pKa, el apartado correspondiente SE IMPRIME IGUAL,
   diciendo que no se ha calculado y qué falta. No se omite en silencio.
   =========================================================================== */

(function () {
  "use strict";

  var APP = "https://sepul1067.github.io/prediccion-solubilidad-ml/";
  var JSPDF_SRC = "jspdf.umd.min.js";

  /* Última molécula calculada, tal y como la registra index.html. */
  var ficha = null;
  var cargandoJsPDF = null;

  /* ====================== Saneado de texto para WinAnsi ==================== */
  var MAPA = {
    "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5",
    "⁰": "0", "¹": "1", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6",
    "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-",
    "≤": "<=", "≥": ">=", "≈": "~", "−": "-", "–": "-",
    "⇌": "<->", "→": "->", "←": "<-", "…": "...",
    "\u2009": " ", "\u00a0": " ", "\u202f": " "
  };
  function limpia(s) {
    s = (s === null || s === undefined) ? "" : String(s);
    return s.replace(/[₀-₅⁰¹³-⁹⁻≤≥≈−–⇌→←…\u2009\u00a0\u202f]/g, function (c) {
      return MAPA[c] !== undefined ? MAPA[c] : c;
    });
  }

  /* ============================== Formato ================================= */
  function num(v, d) {
    if (!isFinite(v)) return "—";
    return v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  // 1,23 · 10^-4 (sin superíndices: ver el apartado 2 de la cabecera)
  function cientifica(v) {
    if (!isFinite(v) || v <= 0) return "0";
    var e = Math.floor(Math.log10(v));
    var m = v / Math.pow(10, e);
    if (m >= 9.995) { m /= 10; e += 1; }
    if (e === 0) return num(m, 2);
    return num(m, 2) + " · 10^" + e;
  }
  function mgmlTxt(v) {
    if (!isFinite(v)) return "—";
    if (v >= 1) return num(v, 1);
    if (v >= 0.1) return num(v, 2);
    if (v >= 0.001) return num(v, 3);
    return cientifica(v);
  }
  function volTxt(ml) {
    if (!isFinite(ml)) return "—";
    if (ml >= 1e6) return cientifica(ml / 1000) + " L";
    if (ml >= 10000) return num(ml / 1000, 0) + " L";
    if (ml >= 1000) return num(ml / 1000, 1) + " L";
    if (ml >= 10) return num(ml, 0) + " mL";
    return num(ml, 1) + " mL";
  }
  function d0Txt(d0) {
    if (!isFinite(d0)) return "—";
    if (d0 >= 10000) return cientifica(d0);
    if (d0 >= 100) return num(d0, 0);
    if (d0 >= 10) return num(d0, 1);
    if (d0 >= 0.01) return num(d0, 2);
    if (d0 > 0) return "< 0,01";
    return num(0, 2);
  }
  function dd(n) { return (n < 10 ? "0" : "") + n; }
  function fechaTexto(d) {
    return dd(d.getDate()) + "/" + dd(d.getMonth() + 1) + "/" + d.getFullYear() +
           " a las " + dd(d.getHours()) + ":" + dd(d.getMinutes());
  }
  function fechaArchivo(d) {
    return d.getFullYear() + "-" + dd(d.getMonth() + 1) + "-" + dd(d.getDate());
  }
  function sinAcentos(s) {
    return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function nombreArchivo(d) {
    var n = sinAcentos(ficha && ficha.nombre ? ficha.nombre : "molecula")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
    return "informe-" + (n || "molecula") + "-" + fechaArchivo(d) + ".pdf";
  }

  /* ========================= Maquetación del PDF ==========================
     Un informe A4 dibujado a mano. Todo en milímetros. El cursor vertical es
     D.y; cada bloque pide sitio con hueco(alto) y, si no cabe, salta de
     página. Los pies se escriben al final, cuando ya se sabe el total.      */

  var ANCHO = 210, ALTO = 297;
  var MI = 18, MD = 18;                      // márgenes izquierdo y derecho
  var ANC = ANCHO - MI - MD;                 // 174 mm de caja de texto
  var ARRIBA = 17, ABAJO = 24;               // el pie vive en los últimos 24 mm
  var LIMITE = ALTO - ABAJO;

  var TINTA = [20, 24, 26];
  var TINTA2 = [95, 99, 95];
  var TINTA3 = [139, 143, 137];
  var LINEA = [205, 200, 188];
  var AC = [12, 106, 86];
  var AVI = [138, 85, 0];
  var AVI_SUP = [249, 243, 230];
  var SUP2 = [246, 244, 238];

  var D = { doc: null, y: 0 };

  function texto(s, x, y, op) { D.doc.text(limpia(s), x, y, op); }
  function fuente(estilo, tam, color) {
    D.doc.setFont("helvetica", estilo);
    D.doc.setFontSize(tam);
    D.doc.setTextColor(color[0], color[1], color[2]);
  }
  function linea(x1, y1, x2, y2, color, grosor) {
    D.doc.setDrawColor(color[0], color[1], color[2]);
    D.doc.setLineWidth(grosor || 0.2);
    D.doc.line(x1, y1, x2, y2);
  }
  function caja(x, y, w, h, relleno, borde, radio) {
    if (relleno) D.doc.setFillColor(relleno[0], relleno[1], relleno[2]);
    if (borde) D.doc.setDrawColor(borde[0], borde[1], borde[2]);
    D.doc.setLineWidth(0.2);
    var modo = relleno && borde ? "FD" : relleno ? "F" : "S";
    if (radio) D.doc.roundedRect(x, y, w, h, radio, radio, modo);
    else D.doc.rect(x, y, w, h, modo);
  }

  function nuevaPagina() {
    D.doc.addPage();
    D.y = ARRIBA;
  }
  function hueco(h) {
    if (D.y + h > LIMITE) nuevaPagina();
  }

  /* Parte un texto en líneas y lo escribe. Devuelve el alto consumido. */
  function parrafo(s, op) {
    op = op || {};
    var tam = op.tam || 9,
        estilo = op.estilo || "normal",
        color = op.color || TINTA2,
        x = op.x === undefined ? MI : op.x,
        anc = op.anc || (ANC - (x - MI)),
        salto = op.salto || tam * 0.44;
    fuente(estilo, tam, color);
    var lineas = D.doc.splitTextToSize(limpia(s), anc);
    for (var i = 0; i < lineas.length; i++) {
      hueco(salto + 1);
      D.doc.text(lineas[i], x, D.y + tam * 0.33);
      D.y += salto;
    }
    return D.y;
  }

  /* Titular de apartado: filete, número y rótulo en versalitas. */
  function apartado(n, titulo) {
    hueco(20);
    D.y += 5;
    linea(MI, D.y, MI + ANC, D.y, LINEA, 0.4);
    D.y += 5.2;
    fuente("bold", 7.6, AC);
    texto(n, MI, D.y);
    fuente("bold", 10, TINTA);
    texto(titulo.toUpperCase(), MI + 7, D.y, { charSpace: 0.28 });
    D.y += 5.5;
  }

  /* Bloque «cómo se ha calculado»: filete vertical de acento + texto menudo.
     Se maqueta línea a línea en vez de con parrafo() porque el filete tiene que
     cortarse y volver a empezar si el bloque cambia de página. */
  function como(s) {
    var tam = 7.6, salto = 3.3, x = MI + 3.4;
    var barra = function (a, b) {
      if (b - a > 0.5) linea(MI + 0.9, a - 1.4, MI + 0.9, b - 1.1, AC, 0.6);
    };
    hueco(9);
    fuente("normal", tam, TINTA2);
    var lineas = D.doc.splitTextToSize(limpia(s), ANC - 3.4);
    var ini = D.y;
    for (var i = 0; i < lineas.length; i++) {
      if (D.y + salto + 1 > LIMITE) {       // el bloque sigue en la página siguiente
        barra(ini, D.y);
        nuevaPagina();
        ini = D.y;
      }
      fuente("normal", tam, TINTA2);
      D.doc.text(lineas[i], x, D.y + tam * 0.33);
      D.y += salto;
    }
    barra(ini, D.y);
    D.y += 2.2;
  }

  /* Fila etiqueta / valor con filete inferior, como las tablas de la página. */
  function fila(etiqueta, valor, op) {
    op = op || {};
    var x = op.x === undefined ? MI : op.x;
    var anc = op.anc || ANC;
    var colorV = op.colorV || TINTA;
    hueco(7);
    fuente("normal", 8.6, TINTA2);
    var etq = D.doc.splitTextToSize(limpia(etiqueta), anc * 0.58);
    fuente("bold", 8.6, colorV);
    var anchoV = D.doc.getTextWidth(limpia(valor));
    for (var i = 0; i < etq.length; i++) {
      fuente("normal", 8.6, TINTA2);
      D.doc.text(etq[i], x, D.y + 2.9 + i * 3.6);
    }
    fuente("bold", 8.6, colorV);
    D.doc.text(limpia(valor), x + anc - Math.min(anchoV, anc * 0.42), D.y + 2.9);
    D.y += 2.9 + (etq.length - 1) * 3.6 + 2.1;
    linea(x, D.y, x + anc, D.y, LINEA, 0.15);
    D.y += 1.6;
  }

  /* Píldora de veredicto (verde o ámbar). */
  function pildora(s, x, y, alarma) {
    fuente("bold", 7.8, alarma ? AVI : AC);
    var w = D.doc.getTextWidth(limpia(s)) + 5;
    caja(x, y, w, 5.4, alarma ? AVI_SUP : [224, 237, 232], null, 2.7);
    fuente("bold", 7.8, alarma ? AVI : AC);
    texto(s, x + 2.5, y + 3.6);
    return w;
  }

  /* Recuadro de aviso en ámbar. El rótulo va en negrita en su propia línea y
     el cuerpo debajo: nada se superpone aunque el rótulo sea largo. */
  function aviso(s, negrita) {
    var tam = 8, salto = 3.5, anc = ANC - 7;
    var lin = [];
    if (negrita) {
      fuente("bold", tam, AVI);
      D.doc.splitTextToSize(limpia(negrita), anc).forEach(function (t) {
        lin.push(["bold", t]);
      });
    }
    fuente("normal", tam, AVI);
    D.doc.splitTextToSize(limpia(s), anc).forEach(function (t) { lin.push(["normal", t]); });

    var alto = lin.length * salto + 5;
    // Un aviso no se parte entre dos páginas si cabe entero en una.
    if (D.y + alto > LIMITE && alto < LIMITE - ARRIBA) nuevaPagina();
    caja(MI, D.y, ANC, alto, AVI_SUP, [227, 207, 164], 2);
    for (var i = 0; i < lin.length; i++) {
      fuente(lin[i][0], tam, AVI);
      D.doc.text(lin[i][1], MI + 3.5, D.y + 4.6 + i * salto);
    }
    D.y += alto + 3;
  }

  /* Dato grande: cifra destacada con su rótulo encima. */
  function cifra(rotulo, valor, unidad, x, anc) {
    fuente("normal", 7, TINTA3);
    texto(rotulo.toUpperCase(), x, D.y, { charSpace: 0.22 });
    fuente("bold", 16, TINTA);
    texto(valor, x, D.y + 7);
    if (unidad) {
      var w = D.doc.getTextWidth(limpia(valor));
      fuente("normal", 7.6, TINTA3);
      texto(unidad, x + w + 1.8, D.y + 7);
    }
    return anc;
  }

  /* ============================== Cabecera ================================ */
  function cabecera() {
    D.y = ARRIBA;
    fuente("bold", 7.2, AC);
    texto("INFORME DE PREFORMULACIÓN · ESTIMACIÓN IN SILICO", MI, D.y, { charSpace: 0.5 });
    D.y += 8.5;
    fuente("bold", 19, TINTA);
    var t = D.doc.splitTextToSize(limpia(ficha.nombre || "Molécula a medida"), ANC);
    for (var i = 0; i < t.length && i < 2; i++) {
      D.doc.text(t[i], MI, D.y);
      D.y += 8;
    }
    D.y += 0.5;
    fuente("normal", 9, TINTA2);
    texto("Predictor de solubilidad acuosa · estimación de log S con Random Forest sobre " +
          "descriptores moleculares calculados con RDKit", MI, D.y);
    D.y += 4.5;
    linea(MI, D.y, MI + ANC, D.y, TINTA, 0.5);
    D.y += 2;
  }

  /* ========================= 1. Identificación ============================
     El dibujo 2D es el ÚNICO elemento rasterizado del informe: se toma el SVG
     que RDKit ya ha pintado en la tarjeta, se dibuja en un lienzo a 4x y se
     mete como PNG. Un dibujo de líneas comprime muy bien, así que cuesta unos
     pocos kB. Si el navegador no sabe convertirlo, el informe sale igual, con
     el hueco explicado.                                                     */
  function pngDelSVG(svg, ancho, alto) {
    return new Promise(function (res) {
      try {
        if (!svg) return res(null);
        var limpio = svg.replace(/<\?xml[^>]*\?>/i, "");
        var url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(limpio);
        var img = new Image();
        var listo = false;
        var acaba = function (v) { if (!listo) { listo = true; res(v); } };
        img.onload = function () {
          try {
            var cv = document.createElement("canvas");
            cv.width = ancho; cv.height = alto;
            var ctx = cv.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, ancho, alto);
            ctx.drawImage(img, 0, 0, ancho, alto);
            acaba(cv.toDataURL("image/png"));
          } catch (e) { console.error(e); acaba(null); }
        };
        img.onerror = function () { acaba(null); };
        setTimeout(function () { acaba(null); }, 4000);
        img.src = url;
      } catch (e) { console.error(e); res(null); }
    });
  }

  function identificacion(png) {
    apartado("1", "Identificación de la molécula");

    var anchoDib = 46;
    var xDib = MI + ANC - anchoDib;
    var yDib = D.y;
    var ancTabla = ANC - anchoDib - 8;

    fila("Nombre", ficha.nombre || "Molécula a medida", { anc: ancTabla });
    fila("Fórmula molecular", ficha.formula || "no disponible", { anc: ancTabla });
    fila("Peso molecular", num(ficha.mw, 2) + " g/mol", { anc: ancTabla });

    // El SMILES puede ser largo: va entero, partido en varias líneas.
    fuente("normal", 8.6, TINTA2);
    texto("SMILES", MI, D.y + 2.9);
    D.y += 7;
    fuente("normal", 7.4, TINTA);
    var tro = D.doc.splitTextToSize(limpia(ficha.smi), ancTabla);
    for (var i = 0; i < tro.length; i++) {
      hueco(4);
      fuente("normal", 7.4, TINTA);
      D.doc.text(tro[i], MI, D.y);
      D.y += 3.2;
    }
    D.y += 1;

    // Dibujo 2D a la derecha, alineado con el principio de la tabla.
    var altoDib = Math.round(anchoDib * 132 / 150);
    caja(xDib, yDib, anchoDib, altoDib + 5.5, [255, 255, 255], LINEA, 2);
    if (png) {
      try { D.doc.addImage(png, "PNG", xDib + 2, yDib + 2, anchoDib - 4, altoDib - 4); }
      catch (e) { console.error(e); png = null; }
    }
    if (!png) {
      fuente("normal", 7, TINTA3);
      var c = D.doc.splitTextToSize("El navegador no ha podido convertir el dibujo 2D a imagen.",
                                    anchoDib - 6);
      for (var j = 0; j < c.length; j++) D.doc.text(c[j], xDib + 3, yDib + 10 + j * 3);
    }
    fuente("normal", 6.6, TINTA3);
    texto("Estructura 2D · RDKit", xDib + 2, yDib + altoDib + 3.2);

    if (D.y < yDib + altoDib + 7) D.y = yDib + altoDib + 7;

    como("Cómo se ha calculado: el SMILES es el que se ha buscado o pegado en la aplicación " +
      "(lista local verificada contra PubChem, búsqueda en vivo en PubChem o entrada manual). " +
      "La fórmula molecular es la capa de fórmula del InChI que genera RDKit a partir de ese " +
      "SMILES; el peso molecular es el peso molecular medio (descriptor amw de RDKit, con las " +
      "masas atómicas estándar y los hidrógenos implícitos incluidos). El dibujo 2D lo genera el " +
      "depictor de RDKit en el navegador: las coordenadas son de conveniencia para ver la " +
      "estructura, no una geometría real.");
  }

  /* ========================== 2. Descriptores ============================= */
  function descriptores() {
    apartado("2", "Descriptores moleculares");

    // Cabecera de la tabla
    fuente("bold", 7, TINTA3);
    texto("DESCRIPTOR", MI, D.y, { charSpace: 0.22 });
    texto("VALOR", MI + 96, D.y, { charSpace: 0.22 });
    texto("RANGO DE ENTRENAMIENTO", MI + 122, D.y, { charSpace: 0.22 });
    D.y += 2.2;
    linea(MI, D.y, MI + ANC, D.y, LINEA, 0.3);
    D.y += 1.6;

    var fuera = [];
    ficha.descriptores.forEach(function (d) {
      // [clave, etiqueta, valor, decimales, lo, hi]
      var mal = d[2] < d[4] || d[2] > d[5];
      if (mal) fuera.push(d[1]);
      hueco(7);
      fuente("normal", 8.6, TINTA);
      texto(d[1], MI, D.y + 2.9);
      fuente("bold", 8.6, mal ? AVI : TINTA);
      texto(num(d[2], d[3]), MI + 96, D.y + 2.9);
      fuente("normal", 8, mal ? AVI : TINTA2);
      texto(num(d[4], d[3]) + " a " + num(d[5], d[3]) + (mal ? "  (fuera)" : ""),
            MI + 122, D.y + 2.9);
      D.y += 5;
      linea(MI, D.y, MI + ANC, D.y, LINEA, 0.15);
      D.y += 1.6;
    });

    como("Cómo se han calculado: los siete los calcula RDKit compilado a WebAssembly dentro del " +
      "propio navegador, a partir del SMILES y sin enviar nada a ningún servidor " +
      "(mol.get_descriptors()). La lipofilia es el log P de Crippen (CrippenClogP, método de " +
      "contribución de fragmentos atómicos); TPSA es la superficie polar topológica; los " +
      "donadores y aceptores de hidrógeno, los enlaces rotables y los anillos aromáticos son " +
      "recuentos estructurales. Son exactamente los siete descriptores con los que se entrenó el " +
      "modelo, y en el mismo orden. El rango de entrenamiento es el mínimo y el máximo de cada " +
      "descriptor en las 1.128 moléculas del conjunto Delaney/ESOL usado: fuera de él el modelo " +
      "extrapola.");

    if (fuera.length) {
      aviso("en " + fuera.join(", ") + ". Para esos descriptores la molécula cae fuera del " +
        "espacio químico con el que se entrenó el modelo y la predicción es poco fiable.",
        "Fuera del rango de entrenamiento");
    }
  }

  /* ====================== 3. Predicción de solubilidad ==================== */
  function prediccion() {
    apartado("3", "Predicción de solubilidad acuosa");

    var y0 = D.y;
    cifra("log S predicho", num(ficha.logs, 2), "± " + num(ficha.sd, 2), MI, 60);
    cifra("Solubilidad", mgmlTxt(ficha.mgml), "mg/mL", MI + 62, 60);
    D.y = y0 + 9;
    pildora(ficha.clase, MI, D.y, false);
    D.y += 9;

    fila("log S · Random Forest (100 árboles)", num(ficha.logs, 2));
    fila("Dispersión entre los 100 árboles", "± " + num(ficha.sd, 2));
    fila("log S · regresión lineal (comparación)", num(ficha.lin, 2));
    fila("Solubilidad másica", mgmlTxt(ficha.mgml) + " mg/mL");
    fila("Clase cualitativa", ficha.clase);

    como("Cómo se ha calculado: log S es el logaritmo decimal de la solubilidad acuosa en mol/L. " +
      "Lo predice un Random Forest de 100 árboles entrenado con 1.128 moléculas del conjunto " +
      "público Delaney/ESOL (Delaney, J. S., J. Chem. Inf. Comput. Sci. 2004, 44, 1000-1005, " +
      "DOI 10.1021/ci034243x) a partir de los siete descriptores del apartado 2; el modelo se " +
      "entrenó con scikit-learn y se exportó a JSON (docs/modelo.json), de modo que la predicción " +
      "se evalúa árbol a árbol en el navegador. Sobre 226 moléculas no vistas da RMSE 0,81 y " +
      "R2 0,86 (la regresión lineal, que se muestra solo como comparación, se queda en R2 0,77). " +
      "La dispersión ± es la desviación típica de las 100 predicciones individuales: mide cuánto " +
      "se ponen de acuerdo los árboles, no el error real. La solubilidad másica es " +
      "10^(log S) x peso molecular, que convierte mol/L en g/L = mg/mL. La clase cualitativa " +
      "aplica los cortes de la aplicación: > 100 muy soluble, > 10 soluble, > 1 poco soluble, " +
      "> 0,1 muy poco soluble y por debajo prácticamente insoluble, en mg/mL.");

    if (ficha.sd > 0.9) {
      aviso("(dispersión " + num(ficha.sd, 2) + " unidades de log S). Conviene tomar la " +
        "predicción con reservas.", "Los árboles no se ponen de acuerdo");
    }
    aviso("el error típico del modelo es de ±0,8 unidades de log S, es decir, un factor de unas " +
      "6 veces en la concentración. Sirve para ordenar y comparar moléculas, no para fijar una " +
      "concentración. El modelo no tiene en cuenta pH, forma salina, polimorfo ni temperatura.",
      "Qué fiabilidad tiene:");
  }

  /* ================== 4. Solubilidad intrínseca y pH ====================== */

  /* Estado del apartado de ionización, leído de sus propios controles: así el
     informe dice lo mismo que la pantalla, con el pKa que haya escrito el
     usuario. */
  function estadoIonizacion() {
    var carBtn = document.querySelector('#ion-car button[aria-pressed="true"]');
    var pka = document.getElementById("ion-pka");
    var ph = document.getElementById("ion-ph");
    if (!carBtn || !pka || !ph) return null;
    var v = parseFloat(String(pka.value).replace(",", "."));
    var fuenteTxt = (document.getElementById("ion-fuente") || {}).textContent || "";
    var ver = document.getElementById("ion-ver");
    return {
      caracter: carBtn.dataset.c,
      pKa: isNaN(v) ? null : v,
      pH: parseFloat(ph.value),
      phMin: parseFloat(ph.min) || 1,
      phMax: parseFloat(ph.max) || 8,
      verificado: !!(ver && !ver.hidden),
      fuente: fuenteTxt.trim()
    };
  }

  /* Hitos de pH fisiológico, tomados de los atajos que pinta ionizacion.js. */
  function hitosPH() {
    var out = [];
    var bs = document.querySelectorAll("#ion-hitos button");
    for (var i = 0; i < bs.length; i++) {
      var p = parseFloat(bs[i].dataset.ph);
      if (!isNaN(p)) out.push({ pH: p, et: bs[i].textContent.replace(/[\d,.\s]+$/, "") });
    }
    return out;
  }

  function logSpH(logS0, caracter, pKa, pH) {
    if (window.Ionizacion && window.Ionizacion.logSpH) {
      return window.Ionizacion.logSpH(logS0, caracter, pKa, pH);
    }
    return logS0;
  }
  function factorHH(caracter, pKa, pH) {
    if (window.Ionizacion && window.Ionizacion.factorHH) {
      return window.Ionizacion.factorHH(caracter, pKa, pH);
    }
    return 1;
  }
  function factorTxt(fac) {
    if (!isFinite(fac)) return "—";
    if (fac < 10) return "x" + num(fac, 1);
    if (fac < 10000) return "x" + num(fac, 0);
    return "x" + cientifica(fac);
  }

  /* La curva log S frente al pH, dibujada con líneas del PDF (vectorial, no
     una captura): los mismos valores que la gráfica de la pantalla, porque
     salen de la misma función Ionizacion.logSpH. */
  function curva(ion, logS0, mw, techoMgml) {
    var W = 150, H = 48;
    hueco(H + 15);
    D.y += 3;                              // aire para el rótulo del eje vertical
    var x0 = MI, y0 = D.y, x1 = x0 + W, y1 = y0 + H;
    var phLo = ion.phMin, phHi = ion.phMax;

    var pts = [], i, ph;
    for (i = 0; i <= 140; i++) {
      ph = phLo + (phHi - phLo) * i / 140;
      pts.push([ph, logSpH(logS0, ion.caracter, ion.pKa, ph)]);
    }
    var techo = Math.log10(techoMgml / mw);
    var ys = pts.map(function (p) { return p[1]; });
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    hi = Math.min(hi, techo + 0.4);
    if (hi - lo < 1) { var c = (hi + lo) / 2; lo = c - 0.6; hi = c + 0.6; }
    var pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
    // Si el techo físico cae justo en el borde superior, se deja aire para que
    // su línea discontinua no se confunda con el marco del gráfico.
    if (techo < hi && techo > lo && hi - techo < (hi - lo) * 0.06) {
      hi = techo + (hi - lo) * 0.07;
    }

    var X = function (p) { return x0 + (p - phLo) / (phHi - phLo) * W; };
    var Y = function (v) { return y1 - (v - lo) / (hi - lo) * H; };

    caja(x0, y0, W, H, [255, 255, 255], LINEA, 0);

    // Rejilla horizontal con su rótulo de log S
    var paso = Math.max(1, Math.ceil((hi - lo) / 4));
    var yy = Math.ceil(lo / paso) * paso;
    for (; yy <= hi; yy += paso) {
      linea(x0, Y(yy), x1, Y(yy), [232, 228, 218], 0.15);
      fuente("normal", 6, TINTA3);
      texto(num(yy, 0), x0 - 1.5, Y(yy) + 1, { align: "right" });
    }
    // Marcas de pH de la aplicación (estómago, duodeno, plasma)
    hitosPH().forEach(function (h) {
      if (h.pH < phLo || h.pH > phHi) return;
      D.doc.setLineDashPattern([0.6, 0.8], 0);
      linea(X(h.pH), y0, X(h.pH), y1, TINTA3, 0.15);
      D.doc.setLineDashPattern([], 0);
      // Las etiquetas se centran bajo su marca, pero sin salirse del gráfico.
      fuente("normal", 5.8, TINTA3);
      var et = h.et.trim() + " " + num(h.pH, 1);
      var mitad = D.doc.getTextWidth(limpia(et)) / 2;
      var xe = Math.min(Math.max(X(h.pH), x0 + mitad), x1 - mitad);
      texto(et, xe, y1 + 3, { align: "center" });
    });
    // Techo físico de 1 g/mL
    var hayTecho = techo < hi && techo > lo;
    if (hayTecho) {
      D.doc.setLineDashPattern([1.2, 0.9], 0);
      linea(x0, Y(techo), x1, Y(techo), AVI, 0.35);
      D.doc.setLineDashPattern([], 0);
    }
    // La curva
    D.doc.setDrawColor(AC[0], AC[1], AC[2]);
    D.doc.setLineWidth(0.55);
    D.doc.setLineJoin("round");
    for (i = 1; i < pts.length; i++) {
      var ya = Math.min(Math.max(Y(pts[i - 1][1]), y0), y1);
      var yb = Math.min(Math.max(Y(pts[i][1]), y0), y1);
      D.doc.line(X(pts[i - 1][0]), ya, X(pts[i][0]), yb);
    }
    // El pH elegido
    var px = X(ion.pH), py = Math.min(Math.max(Y(logSpH(logS0, ion.caracter, ion.pKa, ion.pH)), y0), y1);
    D.doc.setFillColor(AC[0], AC[1], AC[2]);
    D.doc.circle(px, py, 0.9, "F");

    fuente("normal", 6, TINTA3);
    texto("log S", x0, y0 - 1.2);          // rótulo del eje, encima del marco
    texto("pH", x1 + 1.5, y1 + 0.5);
    D.y = y1 + 6;

    parrafo((ion.caracter === "neutro" || ion.pKa === null
        ? "Sin grupo ionizable la curva es plana: S(pH) = S0 en todo el intervalo."
        : "log S frente al pH entre " + num(phLo, 0) + " y " + num(phHi, 0) +
          ", calculado con Henderson-Hasselbalch a partir de S0. El punto marca el pH elegido.") +
      (hayTecho ? " La línea ámbar discontinua es el techo físico de 1 g/mL: por encima, la " +
        "ecuación pediría más fármaco que agua." : ""),
      { tam: 7.2, color: TINTA3, salto: 3.1 });
    D.y += 2;
  }

  function ionizacion(K) {
    apartado("4", "Solubilidad intrínseca (S0) y solubilidad frente al pH");

    var ion = estadoIonizacion();
    if (!ion) {
      parrafo("No se ha podido leer el apartado de solubilidad intrínseca de la aplicación, " +
        "así que este apartado no se ha calculado.", { tam: 8.6, color: AVI });
      return;
    }

    var S0 = Math.pow(10, ficha.logs);
    var S0mg = S0 * ficha.mw;
    var y0 = D.y;
    cifra("log S0", num(ficha.logs, 2), "log10 de mol/L", MI, 56);
    cifra("S0 molar", cientifica(S0), "mol/L", MI + 58, 56);
    cifra("S0 másica", mgmlTxt(S0mg), "mg/mL", MI + 118, 56);
    D.y = y0 + 11;

    parrafo("La solubilidad intrínseca S0 es la de la especie no ionizada, la forma neutra del " +
      "fármaco. Es el punto de partida: a partir de ella, el pH del medio decide cuánto se " +
      "disuelve de verdad.", { tam: 8.4, color: TINTA2 });
    D.y += 2;

    como("Cómo se ha calculado: se lee la salida del modelo como log S0. Está justificado porque " +
      "Delaney (2004) entrenó ESOL con 2.874 compuestos neutros, excluyendo a propósito el 12 % " +
      "que se predijo cargado a pH 7, y porque en el subconjunto de 1.128 moléculas que usa esta " +
      "aplicación no hay ni un solo ácido carboxílico ni ácido sulfónico (comprobado con SMARTS " +
      "sobre el propio conjunto). Para esas moléculas, S en agua y S0 coinciden. S0 molar es " +
      "10^(log S0) y S0 másica es S0 x peso molecular. No es una S0 medida en el laboratorio " +
      "ajustando el pH hasta la meseta de la especie neutra: es la predicción del modelo.");

    var hayIon = ion.caracter !== "neutro" && ion.pKa !== null;

    fila("Carácter ácido-base", ion.caracter === "acido" ? "ácido débil"
        : ion.caracter === "base" ? "base débil" : "no ionizable");
    fila("pKa utilizado", ion.pKa === null ? "sin introducir" : num(ion.pKa, 2),
         { colorV: ion.pKa === null && ion.caracter !== "neutro" ? AVI : TINTA });

    if (!hayIon && ion.caracter !== "neutro") {
      // El usuario ha dicho que es ionizable pero no ha puesto el pKa.
      aviso("el carácter ácido-base está puesto como " +
        (ion.caracter === "acido" ? "ácido débil" : "base débil") + ", pero no hay ningún pKa " +
        "introducido, así que la solubilidad frente al pH NO SE HA CALCULADO en este informe. " +
        "La aplicación no inventa pKa: hay que escribirlo en el apartado «Solubilidad intrínseca " +
        "y pH» y volver a descargar el informe.", "Falta el pKa.");
      como("Cómo se calcularía: con el pKa, S(pH) = S0 · (1 + 10^(pH - pKa)) para un ácido débil " +
        "y S(pH) = S0 · (1 + 10^(pKa - pH)) para una base débil (Henderson-Hasselbalch, un solo " +
        "grupo ionizable).");
      return;
    }

    var logS = logSpH(ficha.logs, ion.caracter, ion.pKa, ion.pH);
    var fac = factorHH(ion.caracter, ion.pKa, ion.pH);
    var SpH = Math.pow(10, logS), SpHmg = SpH * ficha.mw;
    var pasaTecho = SpHmg > K.TECHO_MGML;

    fila("pH del medio elegido", "pH " + num(ion.pH, 1));
    fila("Factor de Henderson-Hasselbalch sobre S0", factorTxt(fac) + " S0",
         { colorV: pasaTecho ? AVI : TINTA });
    fila("Solubilidad a ese pH",
         pasaTecho ? "> " + num(K.TECHO_MGML, 0) + " mg/mL" : mgmlTxt(SpHmg) + " mg/mL",
         { colorV: pasaTecho ? AVI : TINTA });
    fila("log S a ese pH", num(logS, 2));

    if (ion.fuente) {
      parrafo((ion.verificado ? "Procedencia del pKa: " : "") + ion.fuente,
        { tam: 7.2, color: TINTA3, salto: 3.1 });
      D.y += 2;
    }

    como("Cómo se ha calculado: Henderson-Hasselbalch sobre S0, con un solo grupo ionizable. " +
      "Para un ácido débil (HA <-> A- + H+), S(pH) = S0 · (1 + 10^(pH - pKa)); para una base " +
      "débil (BH+ <-> B + H+), S(pH) = S0 · (1 + 10^(pKa - pH)); si no hay grupo ionizable, " +
      "S(pH) = S0. El cálculo se hace en logaritmos para no desbordar con pKa extremos. El pKa " +
      "es el que hay escrito en la aplicación: o lo ha puesto el usuario, o viene de una fuente " +
      "citada, y nunca se inventa.");

    curva(ion, ficha.logs, ficha.mw, K.TECHO_MGML);

    if (pasaTecho) {
      aviso("a este pH, Henderson-Hasselbalch pide " + mgmlTxt(SpHmg) + " mg/mL, más de 1 g de " +
        "fármaco por mL de agua. La ecuación no sabe que el disolvente se acaba. En la realidad, " +
        "mucho antes de ese punto la forma ionizada alcanza su producto de solubilidad (Ksp) con " +
        "el contraión y la curva se aplana. Léase como «a este pH se disuelve muchísimo más», no " +
        "como una concentración.", "El resultado se sale del rango físico.");
    } else if (hayIon && fac > 1000) {
      aviso("un aumento de más de tres órdenes de magnitud casi nunca se observa: antes de llegar " +
        "ahí suele precipitar la sal.", "Factor " + factorTxt(fac) + ": tómese con pinzas.");
    }
    if (hayIon) {
      aviso("Henderson-Hasselbalch supone disolución ideal: no tiene en cuenta el producto de " +
        "solubilidad de la sal, ni la fuerza iónica, ni los coeficientes de actividad, ni el " +
        "efecto del ion común, y los datos de partida son a 25 °C. Además se modela un único " +
        "equilibrio: para un anfótero o un polipróstico habría que sumar un término por grupo, " +
        "S = S0 · (1 + 10^(pH - pKa,ácido) + 10^(pKa,base - pH) + ...), y al quedarse con uno " +
        "solo la estimación infraestima la solubilidad en el extremo opuesto del intervalo.",
        "Supuestos del cálculo.");
    }
    aviso("S0 no está medida: la predice el Random Forest con un error típico de ±0,8 unidades " +
      "de log S, y ese error se arrastra entero a S(pH), porque Henderson-Hasselbalch solo lo " +
      "multiplica.", "Es una estimación sobre otra estimación.");
  }

  /* ======================= 5. Clasificación BCS =========================== */
  function bcs(K) {
    apartado("5", "Clasificación BCS provisional");

    var est = (window.BCS && window.BCS._est) || null;
    if (!est || !window.BCS._evaluaSolubilidad) {
      parrafo("No se ha podido leer el apartado del BCS de la aplicación, así que este apartado " +
        "no se ha calculado.", { tam: 8.6, color: AVI });
      return;
    }

    /* --- sin dosis no hay clasificación: se dice, no se omite --- */
    if (est.dosis === null || !isFinite(est.dosis)) {
      aviso("el BCS no clasifica moléculas, clasifica moléculas CON UNA DOSIS: el criterio de " +
        "solubilidad es si la dosis única más alta cabe en " + num(K.VOL_REF_ML, 0) + " mL de " +
        "agua. Como no hay ninguna dosis introducida, la clasificación biofarmacéutica NO SE HA " +
        "CALCULADO en este informe. Para obtenerla hay que escribir la dosis única más alta en " +
        "mg en el apartado «Clasificación BCS provisional» de la aplicación y volver a " +
        "descargar el informe.", "Falta la dosis.");
      como("Cómo se calcularía: con la dosis, el número de dosis es D0 = (dosis / " +
        num(K.VOL_REF_ML, 0) + " mL) / S, con S la solubilidad MÍNIMA en el intervalo pH " +
        num(K.PH_LO, 1) + "-" + num(K.PH_HI, 1) + "; se considera alta solubilidad si " +
        "D0 <= " + num(K.D0_LIMITE, 0) + " (ICH M9, ap. 2.1; Kasim et al. 2004). La " +
        "permeabilidad se estima comparando el MolLogP del fármaco con el del metoprolol " +
        "calculado con el mismo RDKit (criterio sustitutivo de la clasificación provisional).");
      return;
    }

    var sol = window.BCS._evaluaSolubilidad(est.logS0, est.dosis);
    var solLo = window.BCS._evaluaSolubilidad(est.logS0 - K.ERROR_LOGS, est.dosis);
    var solHi = window.BCS._evaluaSolubilidad(est.logS0 + K.ERROR_LOGS, est.dosis);
    var ref = window.BCS.logPmetoprolol ? window.BCS.logPmetoprolol() : null;
    var hayPerm = typeof est.logP === "number" && typeof ref === "number";
    var dif = hayPerm ? est.logP - ref : null;
    var altaPerm = hayPerm ? dif >= 0 : false;
    var cl = hayPerm ? window.BCS._clase(sol.alta, altaPerm) : null;

    /* --- la clase --- */
    var y0 = D.y;
    fuente("normal", 7, TINTA3);
    texto("CLASE PROVISIONAL", MI, D.y, { charSpace: 0.22 });
    pildora("estimación docente", MI + ANC - 30, D.y - 3.6, true);
    fuente("bold", 26, TINTA);
    texto(cl ? "Clase " + cl : "Sin clase", MI, D.y + 10);
    D.y = y0 + 14;
    fuente("normal", 8.4, TINTA2);
    texto(cl
      ? (sol.alta ? "alta" : "baja") + " solubilidad · " +
        (altaPerm ? "alta" : "baja") + " permeabilidad (aprox.)"
      : "no se ha podido calcular el log P, así que no se asigna clase", MI, D.y);
    D.y += 7;

    /* --- criterio de solubilidad --- */
    fuente("bold", 8, TINTA);
    texto("Criterio de solubilidad", MI, D.y);
    var w = D.doc.getTextWidth(limpia("Criterio de solubilidad"));
    pildora(sol.alta ? "Alta solubilidad" : "Baja solubilidad", MI + w + 3, D.y - 3.7, !sol.alta);
    D.y += 4.5;
    fila("Dosis única más alta", num(est.dosis, 0) + " mg");
    fila("Solubilidad mínima en pH " + num(K.PH_LO, 1) + "-" + num(K.PH_HI, 1),
         (sol.tope ? "> " + num(K.TECHO_MGML, 0) : mgmlTxt(sol.Smgml)) + " mg/mL");
    fila("pH del peor caso", "pH " + num(sol.pH, 1));
    fila("Agua necesaria para disolver la dosis", volTxt(sol.volML));
    fila("Número de dosis D0", d0Txt(sol.d0), { colorV: sol.alta ? AC : AVI });

    if (est.caracter !== "neutro" && (est.pKa === null || isNaN(est.pKa))) {
      parrafo("Sin pKa no hay curva de pH, así que la solubilidad mínima que se ha usado aquí " +
        "es directamente S0 en todo el intervalo, igual que en la aplicación. Para un ácido " +
        "débil eso casi no cambia nada, porque el peor caso ya está en pH " + num(K.PH_LO, 1) +
        "; para una base débil es un suelo demasiado pesimista.",
        { tam: 7.2, color: AVI, salto: 3.1 });
      D.y += 1.5;
    }
    if (est.dosisFuente) {
      parrafo("Procedencia de la dosis: " + est.dosisFuente.nota + " Fuente: " +
        est.dosisFuente.txt + ".", { tam: 7.2, color: TINTA3, salto: 3.1 });
    } else {
      parrafo("Dosis introducida a mano en la aplicación. El criterio pide la dosis única más " +
        "alta de la especie (ICH M9: «highest single therapeutic dose»), no la dosis diaria ni " +
        "la habitual.", { tam: 7.2, color: TINTA3, salto: 3.1 });
    }
    D.y += 2;

    como("Cómo se ha calculado: la ICH M9, adoptada por la FDA, considera un principio activo " +
      "altamente soluble «if the highest single therapeutic dose is completely soluble in 250 " +
      "milliliter (mL) or less of aqueous media over the pH range of 1.2 - 6.8 at 37±1 °C», y " +
      "clasifica con la solubilidad más baja del intervalo (ap. 2.1); la EMA pide lo mismo pero " +
      "desde pH 1. Ese criterio se expresa en la literatura de clasificación provisional como el " +
      "número de dosis D0 = (dosis / " + num(K.VOL_REF_ML, 0) + " mL) / S, con alta solubilidad " +
      "si D0 <= " + num(K.D0_LIMITE, 0) + " (Kasim et al., Mol. Pharm. 2004). Aquí se recorre el " +
      "intervalo pH " + num(K.PH_LO, 1) + "-" + num(K.PH_HI, 1) + " en pasos de 0,05 con la " +
      "misma curva del apartado 4 y se toma la solubilidad mínima; el volumen de agua es la " +
      "dosis dividida por esa solubilidad. Las cifras por encima de " + num(K.TECHO_MGML, 0) +
      " mg/mL se recortan a ese techo, que es 1 g/mL, el sólido puro, y además es el lado " +
      "conservador. Ojo: el cálculo es en agua y a 25 °C, no en tampones a " + K.TEMP_C + " °C.");

    /* --- criterio de permeabilidad --- */
    D.y += 4;
    hueco(30);
    fuente("bold", 8, TINTA);
    texto("Criterio de permeabilidad (sustitutivo)", MI, D.y);
    var w2 = D.doc.getTextWidth(limpia("Criterio de permeabilidad (sustitutivo)"));
    pildora(hayPerm ? (altaPerm ? "Alta permeabilidad (aprox.)" : "Baja permeabilidad (aprox.)")
                    : "No disponible", MI + w2 + 3, D.y - 3.7, !hayPerm || !altaPerm);
    D.y += 4.5;
    if (hayPerm) {
      fila("MolLogP del fármaco", num(est.logP, 2));
      fila("MolLogP del metoprolol (mismo RDKit)", num(ref, 2));
      fila("Diferencia", (dif >= 0 ? "+" : "-") + num(Math.abs(dif), 2),
           { colorV: altaPerm ? AC : AVI });
      fila("log P experimental del metoprolol", num(K.METOPROLOL_LOGP_EXP, 2));
    } else {
      parrafo("Sin el log P de la molécula no hay criterio sustitutivo de permeabilidad.",
        { tam: 8.4, color: AVI });
    }

    como("Cómo se ha calculado: esto NO es una medida de permeabilidad. La norma la da por alta " +
      "cuando la biodisponibilidad absoluta o la fracción absorbida en humanos es >= " +
      num(K.ABS_PCT, 0) + " % (ICH M9 ap. 2.2; EMA anexo III.2), o con un Caco-2 validado. Aquí " +
      "se usa el sustituto documentado de la clasificación provisional: Kasim et al. (2004) " +
      "correlacionaron la permeabilidad yeyunal humana de 29 fármacos con su log P y tomaron el " +
      "metoprolol como compuesto frontera por estar absorbido un " + num(K.METOPROLOL_ABS_PCT, 0) +
      " % (Dahan, Miller y Amidon, AAPS J. 2009). Para no mezclar escalas, se compara el MolLogP " +
      "del fármaco con el MolLogP del metoprolol calculado con el mismo RDKit y en la misma " +
      "ejecución, no con su log P experimental de " + num(K.METOPROLOL_LOGP_EXP, 2) + ", que se " +
      "muestra solo como referencia.");

    /* --- cuánto aguanta la clase --- */
    var clLo = hayPerm ? window.BCS._clase(solLo.alta, altaPerm) : null;
    var clHi = hayPerm ? window.BCS._clase(solHi.alta, altaPerm) : null;
    var mueve = solLo.alta !== sol.alta || solHi.alta !== sol.alta;
    aviso("log S0 no está medida: la predice el Random Forest con un error típico de ±" +
      num(K.ERROR_LOGS, 1) + " unidades de log S, un factor de unas " +
      num(Math.pow(10, K.ERROR_LOGS), 1) + " veces en la concentración. Repitiendo el cálculo en " +
      "los dos extremos de ese error: log S0 -" + num(K.ERROR_LOGS, 1) + " da D0 " +
      d0Txt(solLo.d0) + " (" + (solLo.alta ? "alta" : "baja") + " solubilidad" +
      (clLo ? ", clase " + clLo : "") + "); el valor central, D0 " + d0Txt(sol.d0) + " (" +
      (sol.alta ? "alta" : "baja") + " solubilidad" + (cl ? ", clase " + cl : "") + "); y " +
      "log S0 +" + num(K.ERROR_LOGS, 1) + " da D0 " + d0Txt(solHi.d0) + " (" +
      (solHi.alta ? "alta" : "baja") + " solubilidad" + (clHi ? ", clase " + clHi : "") + "). " +
      (mueve
        ? "LA CLASE CAMBIA DENTRO DEL ERROR DEL MODELO: con este fármaco y esta dosis el criterio " +
          "cae tan cerca del umbral que la predicción no distingue entre una clase y otra. " +
          "Quédese con «está en la frontera», no con la clase central."
        : "El criterio de solubilidad aguanta en los dos extremos del error, así que al menos por " +
          "ese lado la clase es estable. Eso no arregla lo demás: S0 aproximada, pKa de fuente, " +
          "25 °C en vez de " + K.TEMP_C + " °C y una permeabilidad sustitutiva."),
      "Cuánto se puede fiar de esta clase.");

    if (hayPerm && Math.abs(dif) < K.MARGEN_LOGP) {
      aviso("solo " + num(Math.abs(dif), 2) + " unidades de log P separan a este fármaco del " +
        "metoprolol. Ese margen de " + num(K.MARGEN_LOGP, 1) + " unidades para avisar no sale de " +
        "ninguna guía ni de ningún artículo: lo fija la propia aplicación. Un caso así puede caer " +
        "a un lado o a otro según qué calculadora de log P se use.",
        "En permeabilidad está pegado al límite:");
    }
    if (hayPerm && altaPerm) {
      aviso("el sustituto de lipofilia da falsos positivos con los sustratos de bombas de eflujo: " +
        "Dahan (2009) señala que con CLogP «furosemide and losartan, two low-permeability drugs, " +
        "were false-positives» (furosemida por MRP2, losartán por P-gp). Si este fármaco es " +
        "sustrato de P-gp, BCRP o MRP2, esta «alta permeabilidad» puede ser falsa.",
        "Un log P alto no garantiza que el fármaco se absorba.");
    } else if (hayPerm) {
      aviso("el sustituto de lipofilia da falsos negativos con todo lo que entra por un " +
        "transportador activo: Dahan (2009) cita glucosa, L-leucina, fenilalanina y L-dopa.",
        "Un log P bajo no garantiza que el fármaco NO se absorba.");
    }
    aviso("es una estimación orientativa y docente. No vale para solicitar una bioexención ni " +
      "para sustituir el expediente que piden la FDA (ICH M9) o la EMA: esos exigen solubilidad " +
      "de equilibrio medida en tampones a " + K.TEMP_C + " ± 1 °C por triplicado, estabilidad del " +
      "principio activo en el medio, y permeabilidad demostrada con farmacocinética humana o " +
      "Caco-2 validado. Aquí no se ha medido nada. Además, las dosis de las fichas técnicas " +
      "suelen expresarse como la sal, mientras que el SMILES que calcula la aplicación es la " +
      "molécula libre.", "No es una clasificación regulatoria.");
  }

  /* ============================= 6. Fuentes =============================== */
  function fuentes() {
    apartado("6", "De dónde sale cada número");

    var F = (window.BCS && window.BCS._fuentes) || {};
    var refs = [
      "Delaney, J. S. «ESOL: Estimating Aqueous Solubility Directly from Molecular Structure». " +
        "J. Chem. Inf. Comput. Sci. 2004, 44, 1000-1005. DOI 10.1021/ci034243x. Conjunto de " +
        "entrenamiento del modelo (subconjunto de 1.128 moléculas distribuido por " +
        "DeepChem/MoleculeNet).",
      "RDKit (versión WebAssembly, MinimalLib): cálculo de los siete descriptores, de la fórmula " +
        "molecular vía InChI y del dibujo 2D, todo en el navegador."
    ];
    ["m9", "ema", "kasim", "dahan", "lindenberg"].forEach(function (k) {
      if (F[k]) refs.push(F[k].txt + " — " + F[k].url);
    });
    var ion = estadoIonizacion();
    if (ion && ion.fuente && ion.verificado) refs.push("pKa: " + ion.fuente);
    var est = (window.BCS && window.BCS._est) || null;
    if (est && est.dosisFuente) refs.push("Dosis: " + est.dosisFuente.txt + " — " + est.dosisFuente.url);

    refs.forEach(function (r, i) {
      hueco(12);
      fuente("normal", 7.4, TINTA2);
      var ls = D.doc.splitTextToSize(limpia(r), ANC - 6);
      fuente("bold", 7.4, TINTA3);
      texto(String(i + 1) + ".", MI, D.y + 2.4);
      fuente("normal", 7.4, TINTA2);
      for (var j = 0; j < ls.length; j++) {
        D.doc.text(ls[j], MI + 5, D.y + 2.4 + j * 3.1);
      }
      D.y += 2.4 + ls.length * 3.1;
    });
  }

  /* ============================== Pies ==================================== */
  function pies(ahora) {
    var total = D.doc.getNumberOfPages();
    for (var p = 1; p <= total; p++) {
      D.doc.setPage(p);
      var y = ALTO - 15;
      linea(MI, y, MI + ANC, y, LINEA, 0.3);
      fuente("bold", 6.8, AVI);
      D.doc.text(limpia("Estimación orientativa y docente calculada in silico: no es una " +
        "determinación experimental ni una clasificación regulatoria."), MI, y + 3.6);
      fuente("normal", 6.8, TINTA3);
      D.doc.text(limpia("Generado el " + fechaTexto(ahora) + " con " + APP), MI, y + 7.4);
      D.doc.text(limpia("Página " + p + " de " + total), MI + ANC, y + 7.4, { align: "right" });
    }
  }

  /* =========================== Armado del PDF ============================= */
  function construye(png, ahora) {
    var jsPDF = window.jspdf.jsPDF;
    D.doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    D.doc.setProperties({
      title: "Informe de preformulación · " + (ficha.nombre || "molécula"),
      subject: "Estimación in silico de solubilidad acuosa, S0, perfil de pH y clase BCS provisional",
      creator: "Predictor de solubilidad acuosa (" + APP + ")"
    });
    D.doc.setLineJoin("round");
    D.doc.setLineCap("round");

    /* Constantes del criterio BCS: se leen de bcs.js para que el informe y la
       pantalla no puedan discrepar; si no estuvieran, valores de respaldo con
       la misma procedencia documentada en ese archivo. */
    var K = (window.BCS && window.BCS.constantes) || {
      VOL_REF_ML: 250, PH_LO: 1.2, PH_HI: 6.8, TEMP_C: 37, D0_LIMITE: 1, ABS_PCT: 85,
      METOPROLOL_LOGP_EXP: 1.72, METOPROLOL_ABS_PCT: 95, ERROR_LOGS: 0.8,
      TECHO_MGML: 1000, MARGEN_LOGP: 0.3
    };

    cabecera();
    identificacion(png);
    descriptores();
    prediccion();
    ionizacion(K);
    bcs(K);
    fuentes();
    pies(ahora);
    return D.doc;
  }

  /* ============================== Interfaz ================================ */
  var CSS = [
    '#inf-aviso{font-size:12.5px;line-height:1.5;margin:8px 0 0;border-radius:10px;padding:9px 11px;' +
      'background:var(--ac-sup);color:var(--ac-tx);font-weight:500}',
    '#inf-aviso.err{background:var(--avi-sup);color:var(--avi);border:1px solid var(--avi-lin)}',
    '#inf-aviso[hidden]{display:none}'
  ].join("\n");

  function inyectaCSS() {
    if (document.getElementById("inf-css")) return;
    var s = document.createElement("style");
    s.id = "inf-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  var tempAviso = null;
  function mensaje(txt, error) {
    var p = document.getElementById("inf-aviso");
    if (!p) return;
    p.textContent = txt;
    p.className = error ? "err" : "";
    p.hidden = !txt;
    clearTimeout(tempAviso);
    if (txt && !error) tempAviso = setTimeout(function () { p.hidden = true; }, 7000);
  }

  /* Carga perezosa de jsPDF: 357 kB que no tiene sentido descargar en el móvil
     hasta que alguien pide de verdad un informe. */
  function cargaJsPDF() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve();
    if (cargandoJsPDF) return cargandoJsPDF;
    cargandoJsPDF = new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = JSPDF_SRC;
      s.onload = function () {
        (window.jspdf && window.jspdf.jsPDF) ? res()
          : rej(new Error("jsPDF se ha cargado pero no se ha registrado"));
      };
      s.onerror = function () {
        cargandoJsPDF = null;
        rej(new Error("no se ha podido cargar " + JSPDF_SRC));
      };
      document.head.appendChild(s);
    });
    return cargandoJsPDF;
  }

  /* Descarga del archivo. En el móvil algunos navegadores no permiten la
     descarga de un blob; entonces se abre en una pestaña, que es lo que sí
     admiten, y se explica. */
  function descarga(blob, nombre) {
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    var ok = false;
    try {
      if ("download" in a) {
        a.href = url;
        a.download = nombre;
        a.rel = "noopener";
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        ok = true;
      } else {
        ok = !!window.open(url, "_blank");
      }
    } catch (e) {
      console.error(e);
      ok = false;
    }
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 60000);
    return ok;
  }

  var generando = false;
  function pulsa() {
    var bot = document.getElementById("informe-pdf");
    if (generando) return;
    if (!ficha) { mensaje("Primero calcula una molécula.", true); return; }
    generando = true;
    var etq = bot ? bot.textContent : "";
    if (bot) { bot.disabled = true; bot.textContent = "Generando…"; }
    mensaje("", false);

    cargaJsPDF()
      .then(function () {
        // 4x el tamaño del dibujo de la tarjeta: nítido en papel y pocos kB.
        return pngDelSVG(ficha.svg, 600, 528);
      })
      .then(function (png) {
        var ahora = new Date();
        var doc = construye(png, ahora);
        var nombre = nombreArchivo(ahora);
        var blob = doc.output("blob");
        var kb = Math.round(blob.size / 1024);
        if (descarga(blob, nombre)) {
          mensaje("Descargando «" + nombre + "» · " + doc.getNumberOfPages() +
                  " páginas · " + kb + " kB.", false);
        } else {
          mensaje("Tu navegador no ha dejado descargar el archivo. Prueba a mantener pulsado el " +
                  "botón y «Descargar enlace», o usa otro navegador.", true);
        }
      })
      .catch(function (e) {
        console.error(e);
        mensaje("No se ha podido generar el informe (" +
                ((e && e.message) || e) + "). La predicción de arriba sigue siendo válida.", true);
      })
      .then(function () {
        generando = false;
        if (bot) { bot.disabled = false; bot.textContent = etq || "Informe PDF"; }
      });
  }

  function arranca() {
    var bot = document.getElementById("informe-pdf");
    if (!bot) return;                       // index.html sin el botón: no hacemos nada
    inyectaCSS();
    if (!document.getElementById("inf-aviso")) {
      var p = document.createElement("p");
      p.id = "inf-aviso";
      p.hidden = true;
      p.setAttribute("role", "status");
      (bot.parentNode || document.body).appendChild(p);
    }
    bot.addEventListener("click", pulsa);
  }

  /* ---------------------------- API pública ------------------------------ */
  window.INFORME = {
    /* Lo llama calcular() al final, con la molécula recién calculada. */
    registra: function (f) {
      if (f && f.smi) ficha = f;
    },
    // Expuesto solo para las pruebas automáticas.
    _construye: construye,
    _nombre: nombreArchivo,
    _cargaJsPDF: cargaJsPDF
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arranca);
  else arranca();
})();
