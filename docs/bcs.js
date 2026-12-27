/* ===========================================================================
   bcs.js — Clasificación BIOFARMACÉUTICA PROVISIONAL (BCS)
   ---------------------------------------------------------------------------
   Añadido a petición del tutor del TFG: «Con lo que ya tienes y la dosis
   podrías hacer una clasificación provisional del BCS».

   ESTE ARCHIVO NO CONTIENE NINGÚN UMBRAL DE MEMORIA. Cada número que llega a
   la pantalla sale de una de las fuentes de FUENTES (abajo), y la propia
   página las enseña y las enlaza.

   ···························································································
   1. QUÉ DICE LA NORMA: «ALTAMENTE SOLUBLE»
   ···························································································
   (a) ICH M9, adoptada por la FDA como guía para la industria
       («M9 Biopharmaceutics Classification System-Based Biowaivers»,
       FDA/CDER, mayo de 2021), apartado 2.1 Solubility, literalmente:

         «A drug substance is classified as highly soluble if the highest
          single therapeutic dose is completely soluble in 250 milliliter (mL)
          or less of aqueous media over the pH range of 1.2 – 6.8 at 37±1 °C.»

       y, más abajo, la regla del peor caso, que es la que implementa este
       archivo:

         «The lowest measured solubility over the pH range of 1.2–6.8 will be
          used to classify the drug substance.»

       La guía pide además medir al menos a pH 1,2, 4,5 y 6,8 y en el pH de
       mínima solubilidad si cae dentro del intervalo.

   (b) EMA, «Guideline on the Investigation of Bioequivalence»
       (CPMP/EWP/QWP/1401/98 Rev. 1), ANEXO III, apartado III.1 Solubility:

         «The drug substance is considered highly soluble if the highest single
          dose administered as immediate release formulation(s) is completely
          dissolved in 250 ml of buffers within the range of pH 1 – 6.8 at
          37±1 °C.»

       Dos diferencias con la ICH M9 que conviene no esconder: la EMA empieza
       en pH 1 (no en 1,2) y habla de «dosis única más alta administrada»,
       no de «dosis terapéutica única más alta». Esta página usa el intervalo
       de la ICH M9 (1,2–6,8) porque es el harmonizado y el vigente, y lo dice
       en pantalla.

   (c) La forma en que la literatura de clasificación PROVISIONAL expresa ese
       mismo criterio es el número de dosis D₀ (Kasim et al., Mol. Pharm. 2004,
       1, 85-96, DOI 10.1021/mp034006h):

         «Drugs with dose numbers less than or equal to unity
          [Do = (maximum dose strength/250 mL)/solubility ≤ 1] are defined as
          high-solubility drugs.»

       D₀ ≤ 1 y «la dosis cabe en 250 mL» son la misma condición escrita de dos
       maneras. La app enseña las dos: D₀ y el volumen de agua necesario.

   ···························································································
   2. QUÉ DICE LA NORMA: «ALTAMENTE PERMEABLE», Y POR QUÉ AQUÍ NO SE MIDE
   ···························································································
   ICH M9, apartado 2.2 Permeability:

     «High permeability can be concluded when the absolute bioavailability is
      ≥85%. High permeability can also be concluded if ≥85% of the administered
      dose is recovered in urine as unchanged (parent drug), or as the sum of
      parent drug, Phase 1 oxidative and Phase 2 conjugative metabolites.»

   EMA, anexo III.2: «complete absorption is considered to be established where
   measured extent of absorption is ≥ 85 %».

   Es decir: la permeabilidad se determina EXPERIMENTALMENTE, con
   farmacocinética humana (biodisponibilidad absoluta o balance de masas) o,
   subsidiariamente, con Caco-2 validado. Esta página no mide nada de eso.

   LO QUE SÍ HACE: el criterio sustitutivo documentado de la clasificación
   provisional. Kasim et al. (2004) correlacionaron la permeabilidad yeyunal
   humana de 29 fármacos de referencia con su log P / CLogP y tomaron el
   metoprolol como compuesto frontera. Dahan, Miller y Amidon lo resumen así
   (AAPS J. 2009, 11, 740-746, DOI 10.1208/s12248-009-9144-x, PMC2782078):

     «Drugs exhibiting n-octanol/water partition coefficient value greater than
      metoprolol (Log P 1.72) were categorized as high-permeability since
      metoprolol is known to be 95% absorbed from the GI and hence may be used
      as a reference standard for the low/high class boundary.»

   CÓMO SE APLICA AQUÍ, Y POR QUÉ ASÍ:
   la app ya calcula MolLogP (log P de Crippen) con RDKit para alimentar el
   modelo. Comparar ese MolLogP con el 1,72 EXPERIMENTAL del metoprolol sería
   mezclar dos escalas distintas. Lo que se hace es lo que hizo Kasim con
   CLogP: comparar el descriptor del fármaco con EL MISMO DESCRIPTOR calculado
   para el metoprolol, con el mismo RDKit y en la misma ejecución. El valor de
   referencia no está escrito en este archivo: se calcula al vuelo a partir del
   SMILES del metoprolol (el mismo de docs/farmacos.js). En pantalla se enseñan
   los dos números y también el 1,72 experimental, para que se vea la
   diferencia entre escalas.

   LÍMITES DEL SUSTITUTO, que la propia fuente reconoce (Dahan 2009):
   · los fármacos con absorción mediada por transportador salen FALSOS
     NEGATIVOS (glucosa, L-leucina, fenilalanina, L-dopa);
   · los sustratos de eflujo salen FALSOS POSITIVOS: con CLogP, «furosemide
     and losartan, two low-permeability drugs, were false-positives»
     (furosemida por MRP2, losartán por P-gp). La furosemida es justo uno de
     los casos de prueba de esta app;
   · el propio metoprolol se considera un límite conservador
     (Zur et al., Mol. Pharm. 2014, PMID 24735251).

   ···························································································
   3. LA CADENA DE ERRORES, QUE ES LO QUE DE VERDAD IMPORTA
   ···························································································
   El resultado de esta sección es una estimación sobre una estimación sobre
   una aproximación:
     1. log S₀ no está medida: la predice el Random Forest con RMSE 0,81
        (±0,8 unidades de log S ≈ factor 6,3 en la concentración);
     2. el conjunto de entrenamiento (Delaney/ESOL, subconjunto de 1.128
        moléculas) no contiene NI UN SOLO ácido carboxílico, así que con
        ibuprofeno, naproxeno, diclofenaco o furosemida el modelo extrapola
        fuera de su espacio químico (ver la cabecera de ionizacion.js);
     3. S(pH) sale de Henderson-Hasselbalch con un solo grupo ionizable, sin
        Ksp de la sal, sin fuerza iónica y a 25 °C, no a los 37 °C del
        criterio;
     4. el pKa lo escribe el usuario (o viene de una fuente, pero entre
        fuentes hay hasta ~1 unidad de diferencia);
     5. la permeabilidad es un sustituto de lipofilia, no una medida.
   Por eso la app calcula también la clase en los extremos log S₀ ± 0,8 y, si
   cambia, lo dice: ese es el resultado honesto, no la clase central.

   NUNCA es una clasificación regulatoria ni sirve para pedir una bioexención.
   =========================================================================== */

(function () {
  "use strict";

  /* ============================== FUENTES ================================= */
  var FUENTES = {
    m9: {
      txt: "ICH M9, guía de la FDA sobre bioexenciones basadas en el BCS (CDER, mayo 2021), ap. 2.1 y 2.2",
      url: "https://www.fda.gov/media/148472/download"
    },
    ema: {
      txt: "EMA, Guideline on the Investigation of Bioequivalence (CPMP/EWP/QWP/1401/98 Rev. 1), anexo III",
      url: "https://www.ema.europa.eu/en/documents/scientific-guideline/guideline-investigation-bioequivalence-rev1_en.pdf"
    },
    kasim: {
      txt: "Kasim et al., Mol. Pharm. 2004, 1, 85-96 (número de dosis D₀ ≤ 1 y metoprolol como referencia de permeabilidad)",
      url: "https://doi.org/10.1021/mp034006h"
    },
    dahan: {
      txt: "Dahan, Miller y Amidon, AAPS J. 2009, 11, 740-746 (metoprolol: log P 1,72, 95 % absorbido; falsos positivos por eflujo)",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2782078/"
    },
    lindenberg: {
      txt: "Lindenberg, Kopp y Dressman, Eur. J. Pharm. Biopharm. 2004, 58, 265-278 (clasificación de la lista modelo de la OMS)",
      url: "https://doi.org/10.1016/j.ejpb.2004.03.001"
    }
  };

  /* Criterio de solubilidad. Cada número con su fuente al lado; no hay
     ninguno escrito «a ojo».                                               */
  var VOL_REF_ML = 250;        // ICH M9 ap. 2.1 / EMA anexo III.1
  var PH_LO = 1.2;             // ICH M9 ap. 2.1 (la EMA empieza en pH 1)
  var PH_HI = 6.8;             // ICH M9 ap. 2.1 y EMA anexo III.1
  var TEMP_C = 37;             // ICH M9 ap. 2.1 y EMA anexo III.1 (37 ± 1 °C)
  var D0_LIMITE = 1;           // Kasim et al. 2004
  var ABS_PCT = 85;            // ICH M9 ap. 2.2 / EMA anexo III.2
  var METOPROLOL_LOGP_EXP = 1.72;   // log P experimental citado por Dahan 2009
  var METOPROLOL_ABS_PCT = 95;      // % absorbido del metoprolol, Dahan 2009

  /* SMILES del metoprolol, copiado tal cual de docs/farmacos.js. De aquí sale
     el log P de referencia, calculado con el MISMO RDKit que el del fármaco. */
  var METOPROLOL_SMILES = "CC(C)NCC(COC1=CC=C(C=C1)CCOC)O";

  /* Error típico del modelo de esta app (README y tarjeta de notas: RMSE 0,81
     sobre 226 moléculas de prueba). Se usa para ver si la clase aguanta.   */
  var ERROR_LOGS = 0.8;

  /* Techo físico, el mismo que aplica ionizacion.js: 1 g/mL ya es el sólido
     puro. Henderson-Hasselbalch no sabe que el disolvente se acaba y con una
     base fuerte devuelve cifras como 1.900 mg/mL, que no significan nada. Se
     recorta ahí, que además es el lado conservador (recortar S empeora D₀). */
  var TECHO_MGML = 1000;

  /* Margen de «empate técnico» en permeabilidad. ATENCIÓN: este 0,3 NO sale de
     ninguna guía ni de ningún artículo; lo fijamos nosotros solo para avisar
     de que el caso está pegado al límite del metoprolol. Se dice en pantalla
     con esas palabras.                                                      */
  var MARGEN_LOGP = 0.3;

  /* ---------------------------------------------------------------------
     DOSIS VERIFICADAS, UNA A UNA, EN LA FICHA TÉCNICA DE LA AEMPS (CIMA)
     ---------------------------------------------------------------------
     El criterio del BCS necesita «la dosis única más alta». No se inventa
     ninguna: solo están aquí los fármacos cuya posología se ha leído en la
     ficha técnica autorizada en España, con el enlace a la sección 4.2. Para
     todos los demás el campo sale VACÍO y lo rellena el usuario.

     La clave es el SMILES exacto de docs/farmacos.js.                      */
  var DOSIS_VERIFICADAS = {
    // Paracetamol — GELOCATIL 1 g comprimidos (nº registro 66204).
    // FT 4.2: «Administrar 1 comprimido cada 6-8 horas […] No se excederá de
    // 3 g/24 horas» → dosis única más alta 1.000 mg.
    "CC(=O)NC1=CC=C(C=C1)O": {
      mg: 1000,
      nota: "GELOCATIL 1 g comprimidos: 1 comprimido (1.000 mg) cada 6-8 h, máximo 3 g/24 h.",
      txt: "Ficha técnica AEMPS nº 66204 (paracetamol 1 g comprimidos), sección 4.2",
      url: "https://cima.aemps.es/cima/dochtml/ft/66204/FT_66204.html"
    },
    // Ibuprofeno — IBUPROFENO KERN PHARMA 600 mg comprimidos (nº 62974).
    // FT 4.2: «se tomará un comprimido (600 mg) cada 6 a 8 horas […] la dosis
    // máxima diaria es de 2.400 mg» → dosis única más alta 600 mg.
    "CC(C)CC1=CC=C(C=C1)C(C)C(=O)O": {
      mg: 600,
      nota: "Ibuprofeno 600 mg comprimidos: 1 comprimido (600 mg) cada 6-8 h, máximo 2.400 mg/día.",
      txt: "Ficha técnica AEMPS nº 62974 (ibuprofeno 600 mg comprimidos), sección 4.2",
      url: "https://cima.aemps.es/cima/dochtml/ft/62974/FT_62974.html"
    },
    // Metoprolol — METOPROLOL AUROVITAS 100 mg comprimidos (nº 82000).
    // FT 2: «Cada comprimido […] contiene 100 mg de metoprolol tartrato».
    // FT 4.2 (hipertensión): «100-200 mg diarios en una sola toma o dividida
    // en dos tomas» → dosis única más alta 200 mg DE TARTRATO.
    "CC(C)NCC(COC1=CC=C(C=C1)CCOC)O": {
      mg: 200,
      nota: "Metoprolol tartrato: 100-200 mg al día «en una sola toma» (hipertensión). " +
            "Ojo: son mg de TARTRATO y la molécula de la app es la base libre.",
      txt: "Ficha técnica AEMPS nº 82000 (metoprolol tartrato 100 mg comprimidos), secciones 2 y 4.2",
      url: "https://cima.aemps.es/cima/dochtml/ft/82000/FT_82000.html"
    },
    // Atenolol — ATENOLOL CINFA 100 mg comprimidos (nº 63146).
    // FT 4.2 (angina): «La dosis eficaz es generalmente 100 mg en una dosis
    // única oral […] No suele aumentar la eficacia si se supera esta dosis».
    "CC(C)NCC(COC1=CC=C(C=C1)CC(=O)N)O": {
      mg: 100,
      nota: "Atenolol: 100 mg en una dosis única oral; la ficha técnica no recomienda pasar de ahí.",
      txt: "Ficha técnica AEMPS nº 63146 (atenolol 100 mg comprimidos), sección 4.2",
      url: "https://cima.aemps.es/cima/dochtml/ft/63146/FT_63146.html"
    },
    // Furosemida — SEGURIL 40 mg comprimidos (nº 39969).
    // FT 4.2: «iniciar el tratamiento con medio, uno o dos comprimidos
    // diarios». La ficha no fija una dosis única máxima: se precarga la
    // presentación oral más alta comercializada en España, 40 mg, y se avisa.
    "C1=COC(=C1)CNC2=CC(=C(C=C2C(=O)O)S(=O)(=O)N)Cl": {
      mg: 40,
      nota: "Furosemida 40 mg = el comprimido más alto comercializado en España. " +
            "La ficha técnica habla de «medio, uno o dos comprimidos diarios» y no fija " +
            "una dosis única máxima: si en tu caso la toma es de 80 mg, cámbialo.",
      txt: "Ficha técnica AEMPS nº 39969 (furosemida 40 mg comprimidos), sección 4.2",
      url: "https://cima.aemps.es/cima/dochtml/ft/39969/FT_39969.html"
    }
  };

  /* ---------------------- Qué significa cada clase ----------------------- */
  var CLASES = {
    I:   { t: "alta solubilidad · alta permeabilidad (aprox.)",
           q: "Ni la disolución ni el paso por la membrana limitan la absorción: el " +
              "factor limitante suele ser el vaciado gástrico. Es la clase más " +
              "cómoda de formular y la única para la que la FDA admitía bioexención " +
              "desde el principio." },
    II:  { t: "baja solubilidad · alta permeabilidad (aprox.)",
           q: "La velocidad de disolución manda sobre la absorción. Aquí es donde " +
              "la Tecnología Farmacéutica gana biodisponibilidad: reducción de " +
              "tamaño de partícula, sales, dispersiones sólidas amorfas, " +
              "autoemulsionables, ciclodextrinas." },
    III: { t: "alta solubilidad · baja permeabilidad (aprox.)",
           q: "Se disuelve bien pero cruza mal la membrana: la permeabilidad es el " +
              "cuello de botella y formular mejor la disolución apenas ayuda. " +
              "Biodisponibilidad oral típicamente baja y variable." },
    IV:  { t: "baja solubilidad · baja permeabilidad (aprox.)",
           q: "Lo peor de los dos mundos: mala disolución y mala absorción. " +
              "Biodisponibilidad oral baja y errática; a menudo obliga a otra vía o " +
              "a un profármaco." }
  };

  /* ============================== Formato ================================= */
  function num(v, d) {
    return v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  var SUPER = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
                "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
  function cientifica(v) {
    if (!isFinite(v) || v <= 0) return "0";
    var e = Math.floor(Math.log10(v));
    var m = v / Math.pow(10, e);
    if (m >= 9.995) { m /= 10; e += 1; }
    if (e === 0) return num(m, 2);
    var exp = String(e).split("").map(function (c) { return SUPER[c] || c; }).join("");
    return num(m, 2) + " · 10" + exp;
  }
  function mgmlTxt(v) {
    if (!isFinite(v)) return "—";
    if (v >= 1)     return num(v, 1);
    if (v >= 0.1)   return num(v, 2);
    if (v >= 0.001) return num(v, 3);
    return cientifica(v);
  }
  // Volumen en mL o, si se dispara, en litros: «3.400 mL» se lee peor que «3,4 L».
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

  /* ============================== Estilos ================================= */
  var CSS = [
    '#bcs{padding:0 18px 18px}',
    '#bcs .sep-bcs{height:1px;background:var(--linea);margin:0 -18px 18px;border:0}',

    '.bcs-dosis{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px}',
    '.bcs-dosis > label{flex:0 0 auto}',
    '#bcs-mg{width:104px;flex:0 0 auto;padding:8px 10px;font:500 14px/1.2 var(--mono);text-align:right}',
    '.bcs-ud{font:500 12px/1 var(--mono);color:var(--tinta3);flex:0 0 auto;margin-left:-4px}',
    '.bcs-ver{font:500 10px/1.4 var(--mono);letter-spacing:.08em;text-transform:uppercase;' +
      'color:var(--ac-tx);background:var(--ac-sup);padding:4px 8px;border-radius:999px;flex:0 0 auto}',
    '.bcs-fuente{font-size:11.5px;color:var(--tinta3);line-height:1.45;margin:-2px 0 0;flex:1 1 100%}',
    '.bcs-fuente a{color:var(--tinta3)}',

    '.bcs-falta{font-size:13px;color:var(--avi);background:var(--avi-sup);border:1px solid var(--avi-lin);' +
      'border-radius:11px;padding:11px 13px;margin:0 0 14px;line-height:1.5}',
    '.bcs-falta b{font-weight:600}',

    // Tarjeta del resultado
    '.bcs-res{border:1px solid var(--linea);border-radius:12px;background:var(--sup2);padding:14px;margin:0 0 14px}',
    '.bcs-res .cab{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}',
    '.bcs-clase{font:600 clamp(34px,11vw,44px)/1 var(--mono);letter-spacing:-.04em;margin:6px 0 0;display:block}',
    '.bcs-clase small{font:500 11px/1.4 var(--mono);letter-spacing:.1em;text-transform:uppercase;' +
      'color:var(--tinta3);display:block;margin-top:7px}',
    '.bcs-prov{font:600 10px/1 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--avi);' +
      'background:var(--avi-sup);padding:5px 9px;border-radius:999px;flex:0 0 auto}',
    '.bcs-que{font-size:13.5px;line-height:1.55;color:var(--tinta2);margin:12px 0 0}',

    // Dos columnas: solubilidad y permeabilidad
    '.bcs-crit{display:grid;grid-template-columns:1fr;gap:10px;margin:0 0 14px}',
    '@media (min-width:560px){.bcs-crit{grid-template-columns:1fr 1fr}}',
    '.bcs-caja{border:1px solid var(--linea);border-radius:12px;padding:12px 13px;background:var(--sup)}',
    '.bcs-caja h3{font:500 10px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;' +
      'color:var(--tinta3);margin:0 0 9px;font-weight:500}',
    '.bcs-vd{font:600 12px/1 var(--mono);padding:5px 9px;border-radius:999px;display:inline-block;' +
      'background:var(--ac-sup);color:var(--ac-tx)}',
    '.bcs-vd.no{background:var(--avi-sup);color:var(--avi)}',
    '.bcs-lin{display:flex;justify-content:space-between;gap:10px;font-size:13px;line-height:1.5;' +
      'padding:5px 0;border-bottom:1px solid var(--linea)}',
    '.bcs-lin:last-child{border-bottom:0}',
    '.bcs-lin span:first-child{color:var(--tinta2);min-width:0}',
    '.bcs-lin span:last-child{font:500 13px/1.5 var(--mono);font-variant-numeric:tabular-nums;' +
      'white-space:nowrap;flex:0 0 auto}',
    '.bcs-caja .pie{font-size:11.5px;line-height:1.45;color:var(--tinta3);margin:9px 0 0}',
    '.bcs-caja .pie b{color:var(--tinta2);font-weight:600}',
    '.bcs-mt{margin-top:9px}',

    // Franja de incertidumbre
    '.bcs-rango{border:1px solid var(--avi-lin);background:var(--avi-sup);border-radius:12px;' +
      'padding:12px 13px;margin:0 0 14px;font-size:13px;line-height:1.55;color:var(--avi)}',
    '.bcs-rango b{font-weight:600}',
    '.bcs-rango .fila{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}',
    '.bcs-rango .fila span{font:600 11px/1 var(--mono);background:var(--sup);border:1px solid var(--avi-lin);' +
      'color:var(--avi);padding:6px 9px;border-radius:999px}',

    '#bcs .aviso{margin-top:0}',
    '#bcs .aviso + .aviso{margin-top:9px}',

    '.bcs-refs{font-size:11.5px;line-height:1.55;color:var(--tinta3);margin:14px 0 0}',
    '.bcs-refs b{color:var(--tinta2);font-weight:600;display:block;margin-bottom:4px;' +
      'font:500 10px/1.4 var(--mono);letter-spacing:.12em;text-transform:uppercase}',
    '.bcs-refs ol{margin:0;padding-left:17px}',
    '.bcs-refs li{margin-bottom:4px}',
    '.bcs-refs a{color:var(--tinta3)}'
  ].join("\n");

  function inyectaCSS() {
    if (document.getElementById("bcs-css")) return;
    var s = document.createElement("style");
    s.id = "bcs-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ============================== Estado ================================== */
  var est = {
    smi: null, nombre: null,
    logS0: null, mw: null, logP: null,
    dosis: null,            // mg, la que está en la casilla
    dosisFuente: null,      // {txt,url,nota} si viene verificada
    // lo que mande ionizacion.js
    caracter: "neutro", pKa: null
  };
  var logPref = null;       // MolLogP del metoprolol, calculado con el mismo RDKit
  var motor = null;         // función SMILES -> descriptores de RDKit (la presta index.html)
  var dom = {};

  /* ============================== Cálculo ================================= */

  /* log S a un pH dado. Se reutiliza Henderson-Hasselbalch de ionizacion.js
     para que las dos secciones de la página no puedan discrepar. Si ese
     archivo no estuviera cargado, se cae a S₀ constante. */
  function logSpH(pH) {
    if (window.Ionizacion && window.Ionizacion.logSpH) {
      return window.Ionizacion.logSpH(est.logS0, est.caracter, est.pKa, pH);
    }
    return est.logS0;
  }

  /* Peor caso del criterio: la solubilidad MÍNIMA dentro del intervalo de pH
     («The lowest measured solubility over the pH range of 1.2–6.8 will be used
     to classify the drug substance», ICH M9 ap. 2.1).
     Se barre el intervalo en pasos de 0,05 en vez de resolverlo a mano: para un
     ácido débil el mínimo cae en pH 1,2 y para una base débil en pH 6,8, pero
     barrer vale igual si algún día se modela más de un grupo ionizable. */
  function peorCaso(logS0) {
    var mejor = null, paso = 0.05, ph;
    var guardado = est.logS0;
    est.logS0 = logS0;
    for (ph = PH_LO; ph <= PH_HI + 1e-9; ph += paso) {
      var v = logSpH(Math.round(ph * 100) / 100);
      if (mejor === null || v < mejor.logS) mejor = { pH: Math.round(ph * 100) / 100, logS: v };
    }
    est.logS0 = guardado;
    return mejor;
  }

  /* Del log S mínimo al veredicto de solubilidad. */
  function evaluaSolubilidad(logS0, dosis) {
    var p = peorCaso(logS0);
    var bruta = Math.pow(10, p.logS) * est.mw;       // mol/L · g/mol = g/L = mg/mL
    var tope = bruta > TECHO_MGML;                    // la ecuación se ha disparado
    var Smgml = tope ? TECHO_MGML : bruta;
    var volML = dosis / Smgml;                        // mL de agua para la dosis
    var d0 = volML / VOL_REF_ML;                      // = (dosis/250)/S
    return {
      pH: p.pH, logS: p.logS, Smgml: Smgml, bruta: bruta, tope: tope,
      volML: volML, d0: d0,
      alta: d0 <= D0_LIMITE
    };
  }

  /* Permeabilidad sustitutiva: MolLogP del fármaco frente al MolLogP del
     metoprolol, los dos con el mismo RDKit (criterio de Kasim 2004). */
  function evaluaPermeabilidad() {
    if (est.logP === null || logPref === null) return null;
    var dif = est.logP - logPref;
    return { logP: est.logP, ref: logPref, dif: dif, alta: dif >= 0,
             pegado: Math.abs(dif) < MARGEN_LOGP };
  }

  function clase(altaSol, altaPerm) {
    if (altaSol  && altaPerm)  return "I";
    if (!altaSol && altaPerm)  return "II";
    if (altaSol  && !altaPerm) return "III";
    return "IV";
  }

  /* =============================== Interfaz =============================== */

  function monta(cont) {
    inyectaCSS();
    cont.innerHTML =
      '<hr class="sep-bcs">' +
      '<h2>Clasificación BCS provisional</h2>' +

      '<div class="bcs-dosis">' +
        '<label class="micro" for="bcs-mg">Dosis única más alta</label>' +
        '<input id="bcs-mg" type="number" inputmode="decimal" step="any" min="0" ' +
               'placeholder="—" autocomplete="off" aria-label="Dosis única más alta en miligramos">' +
        '<span class="bcs-ud">mg</span>' +
        '<span class="bcs-ver" id="bcs-ver" hidden>dosis verificada</span>' +
        '<p class="bcs-fuente" id="bcs-dfuente"></p>' +
      '</div>' +

      '<div id="bcs-falta" class="bcs-falta" hidden></div>' +

      '<div id="bcs-cuerpo" hidden>' +
        '<div class="bcs-res">' +
          '<div class="cab">' +
            '<span class="micro">Clase provisional</span>' +
            '<span class="bcs-prov">estimación docente</span>' +
          '</div>' +
          '<span class="bcs-clase" id="bcs-clase">—<small id="bcs-clasesub">—</small></span>' +
          '<p class="bcs-que" id="bcs-que"></p>' +
        '</div>' +

        '<div class="bcs-crit">' +
          '<div class="bcs-caja">' +
            '<h3>Solubilidad</h3>' +
            '<span class="bcs-vd" id="bcs-vsol">—</span>' +
            '<div class="bcs-mt" id="bcs-tsol"></div>' +
            '<p class="pie" id="bcs-psol"></p>' +
          '</div>' +
          '<div class="bcs-caja">' +
            '<h3>Permeabilidad</h3>' +
            '<span class="bcs-vd" id="bcs-vperm">—</span>' +
            '<div class="bcs-mt" id="bcs-tperm"></div>' +
            '<p class="pie" id="bcs-pperm"></p>' +
          '</div>' +
        '</div>' +

        '<div class="bcs-rango" id="bcs-rango"></div>' +
        '<div id="bcs-avisos"></div>' +
        '<div class="bcs-refs" id="bcs-refs"></div>' +
      '</div>';

    ["mg", "ver", "dfuente", "falta", "cuerpo", "clase", "clasesub", "que",
     "vsol", "tsol", "psol", "vperm", "tperm", "pperm", "rango", "avisos", "refs"]
      .forEach(function (k) { dom[k] = document.getElementById("bcs-" + k); });

    dom.mg.addEventListener("input", function () {
      var v = parseFloat(dom.mg.value.replace(",", "."));
      est.dosis = (isNaN(v) || v <= 0) ? null : v;
      est.dosisFuente = null;           // la ha tocado el usuario
      pinta();
    });

    dom.refs.innerHTML = '<b>De dónde sale cada número</b><ol>' +
      ["m9", "ema", "kasim", "dahan", "lindenberg"].map(function (k) {
        return '<li><a href="' + FUENTES[k].url + '" target="_blank" rel="noopener">' +
               FUENTES[k].txt + '</a></li>';
      }).join("") + '</ol>';
  }

  function filas(cont, pares) {
    cont.innerHTML = pares.map(function (p) {
      return '<div class="bcs-lin"><span>' + p[0] + '</span><span>' + p[1] + '</span></div>';
    }).join("");
  }

  /* ------------------------------ Repintado ------------------------------ */
  function pinta() {
    if (!dom.mg || est.logS0 === null) return;

    /* --- fuente de la dosis --- */
    if (est.dosisFuente) {
      dom.ver.hidden = false;
      dom.dfuente.innerHTML = est.dosisFuente.nota + ' Fuente: <a href="' +
        est.dosisFuente.url + '" target="_blank" rel="noopener">' +
        est.dosisFuente.txt + '</a>.';
    } else {
      dom.ver.hidden = true;
      dom.dfuente.innerHTML = est.dosis === null
        ? "Esta página no inventa dosis: si el fármaco no trae una comprobada en su ficha técnica, la escribes tú."
        : "Dosis introducida a mano. El criterio pide <b>la dosis única más alta</b> de la especie " +
          "(ICH M9: «highest single therapeutic dose»), no la dosis diaria ni la habitual.";
    }

    /* --- sin dosis no hay clasificación --- */
    if (est.dosis === null) {
      dom.falta.hidden = false;
      dom.falta.innerHTML = "<b>Falta la dosis.</b> El BCS no clasifica moléculas, clasifica " +
        "<i>moléculas con una dosis</i>: el criterio de solubilidad es si esa dosis cabe en " +
        num(VOL_REF_ML, 0) + " mL de agua. Escribe arriba la dosis única más alta en mg.";
      dom.cuerpo.hidden = true;
      return;
    }
    dom.falta.hidden = true;
    dom.cuerpo.hidden = false;

    /* --- solubilidad: central y en los extremos del error del modelo --- */
    var sol   = evaluaSolubilidad(est.logS0, est.dosis);
    var solLo = evaluaSolubilidad(est.logS0 - ERROR_LOGS, est.dosis);
    var solHi = evaluaSolubilidad(est.logS0 + ERROR_LOGS, est.dosis);

    /* --- permeabilidad --- */
    var per = evaluaPermeabilidad();
    var hayPerm = per !== null;
    var altaPerm = hayPerm ? per.alta : false;

    /* --- clase --- */
    var cl = clase(sol.alta, altaPerm);
    dom.clase.innerHTML = (hayPerm ? "Clase " + cl : "Sin clase") +
      '<small>' + (hayPerm ? CLASES[cl].t : "no se ha podido calcular el log P") + '</small>';
    dom.que.textContent = hayPerm ? CLASES[cl].q
      : "Sin el log P de la molécula no hay criterio sustitutivo de permeabilidad, " +
        "así que no se asigna clase. El criterio de solubilidad sí está calculado.";

    /* --- caja de solubilidad --- */
    var hayIon = est.caracter !== "neutro" && est.pKa !== null && !isNaN(est.pKa);
    dom.vsol.textContent = sol.alta ? "Alta solubilidad" : "Baja solubilidad";
    dom.vsol.className = "bcs-vd" + (sol.alta ? "" : " no");
    filas(dom.tsol, [
      ["S mínima en pH " + num(PH_LO, 1) + "–" + num(PH_HI, 1),
        (sol.tope ? "&gt; " + num(TECHO_MGML, 0) : mgmlTxt(sol.Smgml)) + " mg/mL"],
      ["pH del peor caso", "pH " + num(sol.pH, 1)],
      ["Agua para disolver " + num(est.dosis, 0) + " mg", volTxt(sol.volML)],
      ["Número de dosis D₀", d0Txt(sol.d0)]
    ]);
    dom.psol.innerHTML =
      "Criterio: la dosis única más alta se disuelve entera en <b>" + num(VOL_REF_ML, 0) +
      " mL o menos</b> de medio acuoso en todo el intervalo <b>pH " + num(PH_LO, 1) + "–" +
      num(PH_HI, 1) + "</b> a <b>" + TEMP_C + " ± 1 °C</b>, y se clasifica con la " +
      "solubilidad más baja del intervalo (ICH M9, ap. 2.1). Equivale a <b>D₀ ≤ " +
      num(D0_LIMITE, 0) + "</b> (Kasim 2004). La EMA pide lo mismo pero desde pH 1. " +
      (hayIon
        ? "Aquí S(pH) sale de S₀ y del pKa " + num(est.pKa, 2) + " (" +
          (est.caracter === "acido" ? "ácido débil" : "base débil") +
          ") por Henderson-Hasselbalch, en el apartado de arriba."
        : "<b>Esta molécula está marcada como no ionizable</b>, así que S(pH) = S₀ en todo " +
          "el intervalo y la S mínima es S₀. Para un ácido débil eso casi no cambia nada, " +
          "porque su solubilidad solo crece con el pH y el peor caso ya está en pH " +
          num(PH_LO, 1) + ". Para una base débil, en cambio, esta S mínima es un suelo " +
          "demasiado pesimista: ponle arriba su carácter y su pKa.") +
      (sol.tope
        ? " <b>Aquí Henderson-Hasselbalch se ha disparado:</b> pedía " +
          mgmlTxt(sol.bruta) + " mg/mL, más de 1 g de fármaco por mL de agua, " +
          "que es físicamente imposible. Se ha recortado al techo de " +
          num(TECHO_MGML, 0) + " mg/mL, que además es el lado conservador. " +
          "Mucho antes de ese punto, en la realidad, precipitaría la sal."
        : "");

    /* --- caja de permeabilidad --- */
    if (hayPerm) {
      dom.vperm.textContent = per.alta ? "Alta permeabilidad (aprox.)" : "Baja permeabilidad (aprox.)";
      dom.vperm.className = "bcs-vd" + (per.alta ? "" : " no");
      filas(dom.tperm, [
        ["MolLogP del fármaco", num(per.logP, 2)],
        ["MolLogP del metoprolol", num(per.ref, 2)],
        ["Diferencia", (per.dif >= 0 ? "+" : "−") + num(Math.abs(per.dif), 2)],
        ["log P experimental del metoprolol", num(METOPROLOL_LOGP_EXP, 2)]
      ]);
    } else {
      dom.vperm.textContent = "No disponible";
      dom.vperm.className = "bcs-vd no";
      dom.tperm.innerHTML = "";
    }
    dom.pperm.innerHTML =
      "<b>Esto no es una medida de permeabilidad.</b> La permeabilidad real se determina " +
      "experimentalmente: la norma la da por alta cuando la biodisponibilidad absoluta o la " +
      "fracción absorbida en humanos es <b>≥ " + ABS_PCT + " %</b> (ICH M9 ap. 2.2; EMA anexo III.2), " +
      "o con Caco-2 validado. Aquí se usa el sustituto de la clasificación provisional: " +
      "el metoprolol como compuesto frontera, por estar absorbido un " + METOPROLOL_ABS_PCT +
      " % (Kasim 2004; Dahan 2009). Se compara el MolLogP del fármaco con el del metoprolol " +
      "calculado con el mismo RDKit, no con su log P experimental de " +
      num(METOPROLOL_LOGP_EXP, 2) + ", que está en otra escala.";

    /* --- franja de incertidumbre: ¿aguanta la clase? --- */
    var clLo = hayPerm ? clase(solLo.alta, altaPerm) : null;
    var clHi = hayPerm ? clase(solHi.alta, altaPerm) : null;
    var mueveSol = solLo.alta !== sol.alta || solHi.alta !== sol.alta;
    var r = "<b>Cuánto te puedes fiar de esta clase.</b> ";
    r += "log S₀ no está medida: la predice el Random Forest con un error típico de ±" +
         num(ERROR_LOGS, 1) + " unidades de log S, un factor ~" +
         num(Math.pow(10, ERROR_LOGS), 1) + " en la concentración. Repitiendo el cálculo en " +
         "los dos extremos de ese error:";
    r += '<div class="fila">' +
         '<span>log S₀ −' + num(ERROR_LOGS, 1) + ": D₀ " + d0Txt(solLo.d0) + " · " +
           (solLo.alta ? "alta" : "baja") + " sol." + (clLo ? " · clase " + clLo : "") + '</span>' +
         '<span>central: D₀ ' + d0Txt(sol.d0) + " · " +
           (sol.alta ? "alta" : "baja") + " sol." + (hayPerm ? " · clase " + cl : "") + '</span>' +
         '<span>log S₀ +' + num(ERROR_LOGS, 1) + ": D₀ " + d0Txt(solHi.d0) + " · " +
           (solHi.alta ? "alta" : "baja") + " sol." + (clHi ? " · clase " + clHi : "") + '</span>' +
         '</div>';
    if (mueveSol) {
      r += '<p style="margin:10px 0 0"><b>La clase cambia dentro del error del modelo.</b> ' +
           'Con este fármaco y esta dosis el criterio de solubilidad cae tan cerca del umbral ' +
           'que la predicción no distingue entre clase ' +
           (clLo && clHi ? clLo + " y clase " + clHi : "una y otra") +
           '. Quédate con «está en la frontera», no con la clase central.</p>';
    } else {
      r += '<p style="margin:10px 0 0">El criterio de solubilidad <b>aguanta</b> en los dos ' +
           'extremos del error, así que al menos por ese lado la clase es estable. ' +
           'Eso no arregla lo demás: S₀ aproximada, pKa de fuente, 25 °C en vez de ' + TEMP_C +
           ' °C y una permeabilidad sustitutiva.</p>';
    }
    if (hayPerm && est.smi === METOPROLOL_SMILES) {
      r += '<p style="margin:10px 0 0"><b>Este fármaco <i>es</i> el compuesto de referencia.</b> ' +
           'El metoprolol es justo la frontera: su log P comparado consigo mismo da 0,00, así que ' +
           'sale «alta permeabilidad» por definición, no porque se haya demostrado nada. Lo que sí ' +
           'está medido es que se absorbe un ' + METOPROLOL_ABS_PCT + ' % (Dahan 2009), que es la ' +
           'razón por la que se eligió como límite.</p>';
    } else if (hayPerm && per.pegado) {
      r += '<p style="margin:10px 0 0"><b>Y en permeabilidad está pegado al límite:</b> ' +
           'solo ' + num(Math.abs(per.dif), 2) + ' unidades de log P separan a este fármaco del ' +
           'metoprolol. Ese margen de ' + num(MARGEN_LOGP, 1) + ' unidades para avisar no sale de ' +
           'ninguna guía ni de ningún artículo: lo hemos fijado nosotros. Un caso así puede ' +
           'caer a un lado o a otro según qué calculadora de log P uses.</p>';
    }
    dom.rango.innerHTML = r;

    /* --- avisos --- */
    var av = [];

    av.push('<div class="aviso"><b>No es una clasificación regulatoria.</b> Es una estimación ' +
      'orientativa y docente. No vale para solicitar una bioexención ni para sustituir el ' +
      'expediente que piden la FDA (ICH M9) o la EMA: esos exigen solubilidad de equilibrio ' +
      'medida en tampones a ' + TEMP_C + ' ± 1 °C por triplicado, estabilidad del principio ' +
      'activo en el medio, y permeabilidad demostrada con farmacocinética humana o Caco-2 ' +
      'validado. Aquí no se ha medido nada.</div>');

    av.push('<div class="aviso"><b>Dónde se rompe la cadena.</b> La clase de arriba es el ' +
      'resultado de encadenar: (1) una log S₀ predicha, no medida, con ±' + num(ERROR_LOGS, 1) +
      ' de error; (2) Henderson-Hasselbalch con un solo grupo ionizable, sin Ksp de la sal, sin ' +
      'fuerza iónica y a 25 °C, no a los ' + TEMP_C + ' °C del criterio; (3) un pKa que viene de ' +
      'una fuente o del usuario, y que entre fuentes varía hasta ~1 unidad; (4) una ' +
      'permeabilidad deducida de la lipofilia. Cada eslabón multiplica el error del anterior.</div>');

    av.push('<div class="aviso"><b>El criterio provisional usa la solubilidad en agua; el ' +
      'regulatorio, en tampones.</b> Las clasificaciones provisionales publicadas (Kasim 2004, ' +
      'Dahan 2009) toman la solubilidad en agua de la forma neutra, no el perfil de solubilidad ' +
      'frente al pH en tampones que exige la guía. Esta página va un paso más allá y recorre el ' +
      'intervalo de pH con Henderson-Hasselbalch, pero sigue sin ser una medida en tampón: no hay ' +
      'efecto de los iones del tampón, ni del ion común, ni precipitación de la sal.</div>');

    if (hayPerm && per.alta) {
      av.push('<div class="aviso"><b>Un log P alto no garantiza que el fármaco se absorba.</b> ' +
        'El sustituto de lipofilia da falsos positivos justo con los sustratos de bombas de ' +
        'eflujo: Dahan (2009) señala que con CLogP «furosemide and losartan, two low-permeability ' +
        'drugs, were false-positives» (furosemida por MRP2, losartán por P-gp), y que a la ' +
        'sulfasalazina le pasa lo mismo. Si este fármaco es sustrato de P-gp, BCRP o MRP2, esta ' +
        '«alta permeabilidad» puede ser falsa.</div>');
    } else if (hayPerm) {
      av.push('<div class="aviso"><b>Un log P bajo no garantiza que el fármaco NO se absorba.</b> ' +
        'El sustituto de lipofilia da falsos negativos con todo lo que entra por un transportador ' +
        'activo: Dahan (2009) cita glucosa, L-leucina, fenilalanina y L-dopa. Si este fármaco se ' +
        'absorbe por un transportador, su permeabilidad real puede ser alta aunque aquí salga baja.</div>');
    }

    if (hayPerm) {
      av.push('<div class="aviso"><b>El propio metoprolol es un límite discutido.</b> Se eligió ' +
        'porque se absorbe un ' + METOPROLOL_ABS_PCT + ' %, pero se le reconoce conservador: ' +
        'Zur et al. (Mol. Pharm. 2014) lo describen como «overly conservative» y proponen el ' +
        'labetalol como alternativa. Mover la frontera mueve la clase.</div>');
    }

    av.push('<div class="aviso"><b>El modelo nunca vio un ácido carboxílico.</b> El subconjunto ' +
      'Delaney/ESOL de 1.128 moléculas con el que se entrenó no contiene ni uno. Con ibuprofeno, ' +
      'naproxeno, diclofenaco o furosemida la log S₀ de partida es una extrapolación fuera del ' +
      'espacio químico del modelo, y al error de ±' + num(ERROR_LOGS, 1) + ' hay que sumarle otro ' +
      'que nadie ha cuantificado. Si el fármaco de arriba es un ácido, desconfía del resultado ' +
      'más de lo que ya sugiere la franja ámbar.</div>');

    av.push('<div class="aviso"><b>Sal frente a base o ácido libre.</b> Las dosis de las fichas ' +
      'técnicas suelen expresarse como la sal (tartrato, clorhidrato, maleato…) mientras que el ' +
      'SMILES que calcula esta página es la molécula libre. Si la dosis que has puesto es de la ' +
      'sal, los mg no son comparables con la solubilidad de la forma libre; y la sal, además, ' +
      'suele ser bastante más soluble.</div>');

    dom.avisos.innerHTML = av.join("");
  }

  /* ----------------------- Entrada desde index.html ---------------------- */

  /* index.html presta su RDKit una sola vez: así el log P de referencia del
     metoprolol se calcula con el mismo motor y la misma versión que el del
     fármaco, que es justo lo que exige comparar dos valores calculados. */
  function usaMotor(fn) {
    motor = fn;
    if (logPref !== null || !motor) return;
    try {
      var d = motor(METOPROLOL_SMILES);
      if (d && typeof d.CrippenClogP === "number") logPref = d.CrippenClogP;
    } catch (e) { console.error(e); logPref = null; }
  }

  // Llamado por calcular() cada vez que hay una predicción nueva.
  function actualiza(datos) {
    var cont = document.getElementById("bcs");
    if (!cont) return;
    if (!dom.mg) monta(cont);

    var nuevo = datos.smi !== est.smi;
    est.smi = datos.smi;
    est.nombre = datos.nombre || null;
    est.logS0 = datos.logS;
    est.mw = datos.mw;
    est.logP = (typeof datos.logP === "number") ? datos.logP : null;

    if (nuevo) {
      var v = DOSIS_VERIFICADAS[datos.smi];
      if (v) {
        est.dosis = v.mg;
        est.dosisFuente = v;
        dom.mg.value = String(v.mg);
      } else {
        // Nada comprobado: casilla vacía. No se inventa ninguna dosis.
        est.dosis = null;
        est.dosisFuente = null;
        dom.mg.value = "";
      }
    }
    pinta();
  }

  /* Lo llama ionizacion.js cada vez que cambian carácter ácido-base, pKa o la
     propia S₀, para que el peor caso de pH se calcule con lo mismo que se ve
     en la curva de arriba. */
  function ionizacionCambia(e) {
    est.caracter = e.caracter;
    est.pKa = e.pKa;
    if (typeof e.logS0 === "number") est.logS0 = e.logS0;
    if (typeof e.mw === "number") est.mw = e.mw;
    if (dom.mg) pinta();
  }

  window.BCS = {
    actualiza: actualiza,
    usaMotor: usaMotor,
    ionizacionCambia: ionizacionCambia,
    // expuesto solo para poder comprobarlo desde la consola o desde las pruebas
    _evaluaSolubilidad: evaluaSolubilidad,
    _clase: clase,
    _est: est,
    _fuentes: FUENTES,
    /* inicio: informe — el informe PDF (informe.js) necesita los mismos umbrales
       y el mismo log P de referencia que se han usado en pantalla, para no poder
       decir algo distinto. Se exponen de solo lectura, sin duplicar ningún
       número en el otro archivo. */
    constantes: {
      VOL_REF_ML: VOL_REF_ML, PH_LO: PH_LO, PH_HI: PH_HI, TEMP_C: TEMP_C,
      D0_LIMITE: D0_LIMITE, ABS_PCT: ABS_PCT, ERROR_LOGS: ERROR_LOGS,
      METOPROLOL_LOGP_EXP: METOPROLOL_LOGP_EXP, METOPROLOL_ABS_PCT: METOPROLOL_ABS_PCT,
      METOPROLOL_SMILES: METOPROLOL_SMILES, TECHO_MGML: TECHO_MGML, MARGEN_LOGP: MARGEN_LOGP
    },
    logPmetoprolol: function () { return logPref; },
    /* fin: informe */
    DOSIS_VERIFICADAS: DOSIS_VERIFICADAS
  };
})();
