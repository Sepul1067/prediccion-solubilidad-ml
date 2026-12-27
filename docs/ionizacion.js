/* ===========================================================================
   ionizacion.js — Solubilidad intrínseca (S0) y solubilidad dependiente del pH
   ---------------------------------------------------------------------------
   Añadido a petición del tutor del TFG: «Un cálculo de S0 y LogS0
   (solubilidad intrínseca)».

   ·······························································
   1. ¿QUÉ MAGNITUD PREDICE EL MODELO DE ESTA PÁGINA?
   ·······························································
   El Random Forest de la app se entrenó con el conjunto Delaney/ESOL, columna
   «measured log solubility in mols per litre». Antes de llamar «log S0» a esa
   salida hay que comprobar qué se midió en realidad. Lo comprobado:

   (a) Delaney, J. S. «ESOL: Estimating Aqueous Solubility Directly from
       Molecular Structure». J. Chem. Inf. Comput. Sci. 2004, 44, 1000-1005.
       DOI 10.1021/ci034243x. En el apartado METHOD dice literalmente:
         «Multiple linear regression […] was performed on a training set of
          2874 NEUTRAL compounds (12% of original set of compounds predicted
          to be charged at pH7 were excluded) with measured aqueous
          solubilities (log M/L at 25 °C)».
       Es decir: el conjunto está depurado a propósito de especies ionizadas.
       Los compuestos que se predijo que estarían cargados a pH 7 se tiraron.
       Las medidas son solubilidades en agua en equilibrio a 25 °C, de tres
       orígenes distintos (recopilación bibliográfica del grupo de Abraham,
       solubilidades del Pesticide Manual y medidas internas de Syngenta).

   (b) El subconjunto concreto que usa este proyecto es el CSV de 1.128
       moléculas que distribuyen DeepChem/MoleculeNet
       (datasets/delaney-processed.csv). Su documentación solo describe la
       etiqueta como «Log-scale water solubility of the compound»: no menciona
       pH, ni tampón, ni corrección por ionización
       (deepchem.readthedocs.io, load_delaney).

   (c) Comprobación propia sobre ese CSV con RDKit (SMARTS): de las 1.128
       moléculas, 0 tienen ácido carboxílico, 0 tienen ácido sulfónico y solo
       6 tienen un nitrógeno básico alifático (y son hidrazinas/hidrazidas,
       bases muy débiles: metribuzina, metilhidrazina, benfuracarb,
       fenilhidrazina, isoniazida, isocarboxazida). Hay 91 fenoles, con pKa
       en torno a 10, también neutros a pH fisiológico.

   CONCLUSIÓN HONESTA, que es la que se muestra en la interfaz:
   el modelo predice la solubilidad acuosa en equilibrio de sustancias que en
   agua están esencialmente SIN IONIZAR. Para esas moléculas S(agua) y S0
   coinciden, así que leer su salida como log S0 es razonable y es lo que se
   hace aquí. Pero NO es lo mismo que una S0 medida como se define en
   Tecnología Farmacéutica (ajustando el pH para que domine la especie neutra
   y midiendo esa meseta): son solubilidades en agua sin pH controlado ni
   corrección por ionización. Y, sobre todo, el modelo nunca vio un solo
   ácido carboxílico: cuando se le da ibuprofeno o diclofenaco está
   extrapolando fuera de su espacio químico, y a los ±0,8 unidades de log S
   del error de test hay que sumarle un error extra que nadie ha cuantificado.

   ·······························································
   2. SOLUBILIDAD DEPENDIENTE DEL pH (Henderson-Hasselbalch)
   ·······························································
   Partiendo de S0 y de un único grupo ionizable:

     ácido débil (HA ⇌ A⁻ + H⁺)   S(pH) = S0 · (1 + 10^(pH − pKa))
     base débil  (BH⁺ ⇌ B + H⁺)   S(pH) = S0 · (1 + 10^(pKa − pH))
     neutro                        S(pH) = S0

   SIMPLIFICACIÓN APLICADA: se modela UN SOLO grupo ionizable (monoprótico).
   Para un anfótero o un polipróstico (p. ej. amoxicilina, ciprofloxacino)
   la expresión completa sería
     S(pH) = S0 · (1 + 10^(pH − pKa,ácido) + 10^(pKa,base − pH) + …)
   y lo que hace esta página es quedarse con el grupo que el usuario elija,
   el que domine en el tramo de pH que le interese. En consecuencia la app
   INFRAESTIMA la solubilidad en el extremo opuesto del intervalo (un anfótero
   tratado solo como ácido sale demasiado insoluble a pH muy bajo). Se avisa
   en la interfaz.

   SUPUESTOS DE HENDERSON-HASSELBALCH que la app no corrige:
   · disolución ideal, coeficientes de actividad = 1, fuerza iónica nula;
   · no hay producto de solubilidad de la sal: en la realidad, en cuanto el
     ácido o la base ionizados alcanzan su Ksp con el contraión, la curva
     deja de crecer y se aplana (sal límite). Por eso los factores de
     multiplicación de varios órdenes de magnitud son irreales;
   · 25 °C, sin polimorfos, sin tampones, sin tensioactivos, sin efecto
     del ion común.

   ·······························································
   3. pKa
   ·······························································
   NO se inventan pKa. Lo normal es que lo escriba el usuario. Solo se
   precargan los valores verificados uno a uno en una fuente citable, que se
   enseña en pantalla junto al valor (ver PKA_VERIFICADOS más abajo).
   =========================================================================== */

(function () {
  "use strict";

  /* ---------------------------------------------------------------------
     pKa PRECARGADOS Y VERIFICADOS
     ---------------------------------------------------------------------
     Todos menos la cafeína salen de la misma recopilación experimental:

       Settimo, L.; Bellman, K.; Knegtel, R. M. A. «Comparison of the
       Accuracy of Experimental and Predicted pKa Values of Basic and Acidic
       Compounds». Pharm. Res. 2014, 31 (4), 1082-1095.
       DOI 10.1007/s11095-013-1232-z · PMID 24249037

     Está depositada en ChEMBL y se consulta en PubChem, sección
     «Dissociation Constants», como «Acidic pKa» / «Basic pKa» del bioensayo
     AID 781326. Se eligió una sola fuente a propósito, para que los cinco
     valores sean comparables entre sí.

     Aviso que conviene no perder de vista: el pKa experimental de un mismo
     fármaco varía bastante entre fuentes. Para el ibuprofeno, PubChem recoge
     a la vez 4,45 (Settimo 2014), 4,91 (Sangster, LOGKOW 1994), 5,2 (AHFS
     Drug Information) y 5,3 (DrugBank / Bushra & Aslam 2010): 0,85 unidades
     de diferencia, que son casi un factor 7 en el término 10^(pH−pKa).

     El paracetamol NO se precarga: PubChem no trae ninguna constante de
     disociación experimental para él, así que no hay valor que citar.

     La clave de cada entrada es el SMILES exacto de docs/farmacos.js.      */

  var FUENTE_SETTIMO = {
    txt: "Settimo et al., Pharm. Res. 2014, 31, 1082-1095 (PubChem AID 781326)",
    url: "https://pubchem.ncbi.nlm.nih.gov/bioassay/781326"
  };
  var FUENTE_CAFEINA = {
    txt: "Ficha de producto Sigma-Aldrich C0750 (cafeína, pKa 14)",
    url: "https://www.sigmaaldrich.com/content/dam/sigma-aldrich/docs/Sigma-Aldrich/Product_Information_Sheet/c0750pis.pdf"
  };

  var PKA_VERIFICADOS = {
    // Ibuprofeno — ácido carboxílico
    "CC(C)CC1=CC=C(C=C1)C(C)C(=O)O":
      { caracter: "acido", pKa: 4.45, fuente: FUENTE_SETTIMO },
    // Naproxeno — ácido carboxílico
    "C[C@@H](C1=CC2=C(C=C1)C=C(C=C2)OC)C(=O)O":
      { caracter: "acido", pKa: 4.18, fuente: FUENTE_SETTIMO },
    // Diclofenaco — ácido carboxílico
    "C1=CC=C(C(=C1)CC(=O)O)NC2=C(C=CC=C2Cl)Cl":
      { caracter: "acido", pKa: 3.99, fuente: FUENTE_SETTIMO },
    // Propranolol — amina secundaria
    "CC(C)NCC(COC1=CC=CC2=CC=CC=C21)O":
      { caracter: "base", pKa: 9.53, fuente: FUENTE_SETTIMO },
    // Atenolol — amina secundaria
    "CC(C)NCC(COC1=CC=C(C=C1)CC(=O)N)O":
      { caracter: "base", pKa: 9.54, fuente: FUENTE_SETTIMO },
    // Cafeína — sin grupo ionizable en el intervalo fisiológico
    "CN1C=NC2=C1C(=O)N(C(=O)N2C)C":
      { caracter: "neutro", pKa: null, fuente: FUENTE_CAFEINA }
  };

  /* ------------------------------ pH de referencia ------------------------ */
  var HITOS = [
    { pH: 1.2, et: "estómago", largo: "estómago en ayunas ~1,2" },
    { pH: 6.5, et: "duodeno",  largo: "duodeno ~6,5" },
    { pH: 7.4, et: "plasma",   largo: "plasma 7,4" }
  ];
  var PH_MIN = 1, PH_MAX = 8;

  /* Techo físico. Henderson-Hasselbalch no sabe que el disolvente se acaba:
     con una base fuerte a pH 1 el factor 10^(pKa−pH) da números como
     7·10⁸ mg/mL, y 1.000 mg/mL ya es el sólido puro (1 g/mL). Por encima de
     ese techo no se enseña la cifra, se enseña el techo y el porqué.        */
  var TECHO_MGML = 1000;

  /* ============================== Cálculo ================================= */

  // Factor de multiplicación de Henderson-Hasselbalch sobre S0.
  function factorHH(caracter, pKa, pH) {
    if (caracter === "acido") return 1 + Math.pow(10, pH - pKa);
    if (caracter === "base")  return 1 + Math.pow(10, pKa - pH);
    return 1;                                     // neutro: S(pH) = S0
  }
  // log10 S(pH) a partir de log10 S0. En log para no desbordar con pKa extremos.
  function logSpH(logS0, caracter, pKa, pH) {
    if (caracter === "neutro" || pKa === null || isNaN(pKa)) return logS0;
    var e = caracter === "acido" ? pH - pKa : pKa - pH;
    // log10(1 + 10^e), estable para e grande
    var add = e > 12 ? e : Math.log10(1 + Math.pow(10, e));
    return logS0 + add;
  }

  function clasifica(mgml) {
    if (mgml > 100) return "Muy soluble";
    if (mgml > 10)  return "Soluble";
    if (mgml > 1)   return "Poco soluble";
    if (mgml > 0.1) return "Muy poco soluble";
    return "Prácticamente insoluble";
  }

  /* ============================= Formato ================================== */
  var num = function (v, d) {
    return v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  var SUPER = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
                "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
  // 4,3 · 10⁻⁴  (notación científica con superíndices, en español)
  function cientifica(v) {
    if (!isFinite(v) || v <= 0) return "0";
    var e = Math.floor(Math.log10(v));
    var m = v / Math.pow(10, e);
    if (m >= 9.995) { m /= 10; e += 1; }
    if (e === 0) return num(m, 2);
    var exp = String(e).split("").map(function (c) { return SUPER[c] || c; }).join("");
    return num(m, 2) + " · 10" + exp;
  }
  function mgml(v) {
    if (v >= 1)     return num(v, 1);
    if (v >= 0.1)   return num(v, 2);
    if (v >= 0.001) return num(v, 3);
    return cientifica(v);
  }
  // "×3,2", "×1.200", "×2,5 · 10⁵"
  function factorTxt(fac) {
    if (fac < 10)    return "×" + num(fac, 1);
    if (fac < 10000) return "×" + num(fac, 0);
    return "×" + cientifica(fac);
  }

  /* ============================== Estilos ================================= */
  /* Van aquí, no en index.html, para no tocar ese archivo más de lo justo.
     Reutilizan las variables CSS del tema (claro y oscuro salen solos).    */
  var CSS = [
    '#ionizacion{padding:0 18px 18px}',
    '#ionizacion .sep-ion{height:1px;background:var(--linea);margin:0 -18px 18px;border:0}',
    '.ion-s0{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px 18px;margin:0 0 12px}',
    '.ion-s0 div{min-width:0}',
    '.ion-s0 .v{font:600 21px/1.1 var(--mono);font-variant-numeric:tabular-nums;letter-spacing:-.03em;display:block;margin-top:4px;white-space:nowrap}',
    // la unidad va en su propia línea: «5,57 · 10⁻⁴ mol/L» no cabe a 390 px
    '.ion-s0 .v small{display:block;font:400 11px/1.3 var(--mono);color:var(--tinta3);letter-spacing:.06em;margin-top:3px}',
    '.ion-def{font-size:13px;color:var(--tinta2);line-height:1.5;margin:0 0 14px}',
    '.ion-def b{color:var(--tinta);font-weight:600}',

    '.ion-ctrl{display:flex;flex-direction:column;gap:12px;margin:0 0 14px}',
    '.ion-lin{display:flex;gap:10px;align-items:center;flex-wrap:wrap}',
    '.ion-lin > .micro{flex:0 0 auto}',
    '.ion-seg{display:flex;gap:3px;background:var(--sup2);border:1px solid var(--linea);border-radius:999px;padding:3px}',
    '.ion-seg button{font:500 12px/1.2 var(--sans);padding:5px 11px;border-radius:999px;color:var(--tinta2)}',
    '.ion-seg button:hover{color:var(--tinta)}',
    '.ion-seg button[aria-pressed="true"]{background:var(--ac);color:#fff;font-weight:600}',
    '@media (prefers-color-scheme:dark){.ion-seg button[aria-pressed="true"]{color:#07211b}}',
    '#ion-pka{width:92px;flex:0 0 auto;padding:8px 10px;font:500 14px/1.2 var(--mono);text-align:right}',
    '#ion-pka:disabled{opacity:.4}',
    '.ion-ver{font:500 10px/1.4 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ac-tx);background:var(--ac-sup);padding:4px 8px;border-radius:999px;flex:0 0 auto}',
    '.ion-fuente{font-size:11.5px;color:var(--tinta3);line-height:1.45;margin:-4px 0 0;flex:1 1 100%}',
    '.ion-fuente a{color:var(--tinta3)}',

    '.ion-phfila{display:flex;gap:11px;align-items:center}',
    '#ion-ph{flex:1 1 auto;min-width:0;-webkit-appearance:none;appearance:none;background:none;border:0;padding:0;height:22px;cursor:pointer}',
    '#ion-ph::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:var(--hueco);border:1px solid var(--linea)}',
    '#ion-ph::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:var(--ac);border:2px solid var(--sup);margin-top:-8px}',
    '#ion-ph::-moz-range-track{height:6px;border-radius:3px;background:var(--hueco);border:1px solid var(--linea)}',
    '#ion-ph::-moz-range-thumb{width:18px;height:18px;border:2px solid var(--sup);border-radius:50%;background:var(--ac)}',
    '.ion-phval{font:600 15px/1 var(--mono);font-variant-numeric:tabular-nums;flex:0 0 auto;min-width:4.4em;text-align:right}',
    '.ion-hitos{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}',
    '.ion-hitos button{font:500 11px/1 var(--mono);padding:6px 9px;border-radius:999px;border:1px solid var(--linea);background:var(--sup2);color:var(--tinta2)}',
    '.ion-hitos button:hover{border-color:var(--tinta3);color:var(--tinta)}',
    '.ion-hitos button[aria-pressed="true"]{background:var(--ac-sup);border-color:transparent;color:var(--ac-tx);font-weight:600}',

    '.ion-res{border:1px solid var(--linea);border-radius:12px;background:var(--sup2);padding:13px 14px;margin:0 0 14px}',
    '.ion-res .cab{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}',
    '.ion-res .big{font:600 30px/1.05 var(--mono);font-variant-numeric:tabular-nums;letter-spacing:-.035em;margin-top:5px}',
    '.ion-res .big small{font:400 12px/1 var(--mono);color:var(--tinta3);letter-spacing:.03em;margin-left:5px}',
    '.ion-res .sub2{font:500 13px/1.4 var(--mono);color:var(--tinta2);margin-top:7px;font-variant-numeric:tabular-nums}',
    '.ion-res .fac{font:600 12px/1 var(--mono);color:var(--ac-tx);background:var(--ac-sup);padding:5px 9px;border-radius:999px;flex:0 0 auto}',
    '.ion-res .clase2{display:inline-block;margin-top:10px;font-size:12.5px;font-weight:600;padding:5px 11px;border-radius:999px;background:var(--ac-sup);color:var(--ac-tx)}',
    // ámbar: solo cuando es un aviso (el resultado se sale del rango físico)
    '.ion-res .clase2.avi2{background:var(--avi-sup);color:var(--avi)}',
    '.ion-res .fac.avi2{background:var(--avi-sup);color:var(--avi)}',
    '.ion-amb{color:var(--avi);font-weight:600}',
    '.ion-falta{font-size:13px;color:var(--avi);background:var(--avi-sup);border:1px solid var(--avi-lin);border-radius:11px;padding:11px 13px;margin:0 0 14px;line-height:1.5}',

    '.ion-graf{margin:0 0 14px}',
    // el SVG escala con el ancho; se limita para que en escritorio los
    // rótulos no salgan desproporcionados
    '.ion-graf svg{display:block;width:100%;max-width:540px;height:auto}',
    '.ion-graf .ejeln{stroke:var(--linea2);stroke-width:1}',
    '.ion-graf .rej{stroke:var(--linea);stroke-width:1}',
    '.ion-graf .hito{stroke:var(--tinta3);stroke-width:1;stroke-dasharray:2 3;opacity:.75}',
    '.ion-graf .techo{stroke:var(--avi);stroke-width:1.2;stroke-dasharray:4 3;opacity:.85}',
    '.ion-graf .lblt{font-size:8px;fill:var(--avi)}',
    '.ion-graf .curva{fill:none;stroke:var(--ac);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}',
    '.ion-graf .pt{fill:var(--ac)}',
    '.ion-graf .ptb{fill:none;stroke:var(--sup);stroke-width:2}',
    '.ion-graf text{font-family:var(--mono);fill:var(--tinta3)}',
    '.ion-graf .lbl{font-size:8.5px}',
    '.ion-graf .lblh{font-size:8px;fill:var(--tinta2)}',

    '#ionizacion .aviso{margin-top:0}',
    '#ionizacion .aviso + .aviso{margin-top:9px}'
  ].join("\n");

  function inyectaCSS() {
    if (document.getElementById("ion-css")) return;
    var s = document.createElement("style");
    s.id = "ion-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ============================== Estado ================================== */
  var est = {
    smi: null, logS0: null, mw: null,
    caracter: "neutro", pKa: null, pH: 7.4,
    verificado: null          // {fuente:{txt,url}} si el pKa viene precargado
  };
  var dom = {};

  /* =============================== Interfaz =============================== */

  function monta(cont) {
    inyectaCSS();
    cont.innerHTML =
      '<hr class="sep-ion">' +
      '<h2>Solubilidad intrínseca y pH</h2>' +

      '<div class="ion-s0">' +
        '<div><span class="micro">log S₀</span><span class="v" id="ion-logs0">—' +
          '<small>log₁₀ de mol/L</small></span></div>' +
        '<div><span class="micro">S₀ molar</span><span class="v" id="ion-s0m">—<small>mol/L</small></span></div>' +
        '<div><span class="micro">S₀ másica</span><span class="v" id="ion-s0g">—<small>mg/mL</small></span></div>' +
      '</div>' +

      '<p class="ion-def"><b>Solubilidad intrínseca (S₀):</b> la de la especie ' +
        'no ionizada, la forma neutra del fármaco. Es el punto de partida: a ' +
        'partir de ella, el pH del medio decide cuánto se disuelve de verdad.</p>' +

      '<div class="ion-ctrl">' +
        '<div class="ion-lin">' +
          '<span class="micro">Carácter ácido-base</span>' +
          '<div class="ion-seg" id="ion-car" role="group" aria-label="Carácter ácido-base"></div>' +
        '</div>' +
        '<div class="ion-lin">' +
          '<label class="micro" for="ion-pka">pKa</label>' +
          '<input id="ion-pka" type="number" inputmode="decimal" step="0.01" min="0" max="14" ' +
                 'placeholder="—" autocomplete="off" aria-label="pKa del grupo ionizable">' +
          '<span class="ion-ver" id="ion-ver" hidden>pKa verificado</span>' +
          '<p class="ion-fuente" id="ion-fuente"></p>' +
        '</div>' +
        '<div>' +
          '<div class="ion-lin" style="margin-bottom:7px"><span class="micro">pH del medio</span></div>' +
          '<div class="ion-phfila">' +
            '<input id="ion-ph" type="range" min="1" max="8" step="0.1" value="7.4" ' +
                   'aria-label="pH del medio">' +
            '<span class="ion-phval" id="ion-phval">pH 7,4</span>' +
          '</div>' +
          '<div class="ion-hitos" id="ion-hitos"></div>' +
        '</div>' +
      '</div>' +

      '<div id="ion-falta" class="ion-falta" hidden></div>' +

      '<div class="ion-res" id="ion-res">' +
        '<div class="cab">' +
          '<span class="micro" id="ion-rescab">S a pH 7,4</span>' +
          '<span class="fac" id="ion-fac">×1,0</span>' +
        '</div>' +
        '<div class="big" id="ion-resmg">—<small>mg/mL</small></div>' +
        '<div class="sub2" id="ion-ressub">—</div>' +
        '<div class="clase2" id="ion-resclase">—</div>' +
      '</div>' +

      '<div class="ion-graf" id="ion-graf"></div>' +
      '<div id="ion-avisos"></div>';

    ["logs0", "s0m", "s0g", "pka", "ver", "fuente", "ph", "phval", "hitos",
     "res", "rescab", "fac", "resmg", "ressub", "resclase", "graf", "avisos",
     "falta", "car"].forEach(function (k) {
      dom[k] = document.getElementById("ion-" + k);
    });

    // Segmento de carácter ácido-base
    [["acido", "Ácido débil"], ["base", "Base débil"], ["neutro", "No ionizable"]]
      .forEach(function (par) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = par[1];
        b.dataset.c = par[0];
        b.setAttribute("aria-pressed", par[0] === est.caracter ? "true" : "false");
        b.onclick = function () {
          est.caracter = par[0];
          est.verificado = null;          // lo ha cambiado el usuario a mano
          // Valor por defecto razonable SOLO porque lo pide el usuario al
          // elegir el carácter, y únicamente si la casilla está vacía.
          // No es el pKa de este fármaco: es un punto de partida que hay
          // que sustituir por el valor real.
          if (par[0] !== "neutro" && (est.pKa === null || isNaN(est.pKa))) {
            est.pKa = par[0] === "acido" ? 4.5 : 9.0;
            dom.pka.value = String(est.pKa);
          }
          pinta();
        };
        dom.car.appendChild(b);
      });

    // Atajos a los pH fisiológicos
    HITOS.forEach(function (h) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = h.et + " " + num(h.pH, 1);
      b.dataset.ph = String(h.pH);
      b.setAttribute("aria-pressed", "false");
      b.onclick = function () { est.pH = h.pH; dom.ph.value = String(h.pH); pinta(); };
      dom.hitos.appendChild(b);
    });

    dom.pka.addEventListener("input", function () {
      var v = parseFloat(dom.pka.value.replace(",", "."));
      est.pKa = isNaN(v) ? null : v;
      est.verificado = null;
      pinta();
    });
    dom.ph.addEventListener("input", function () {
      est.pH = parseFloat(dom.ph.value);
      pinta();
    });
  }

  /* ----------------------------- La curva -------------------------------- */
  function dibujaCurva() {
    if (est.logS0 === null) { dom.graf.innerHTML = ""; return; }
    var hayIon = est.caracter !== "neutro" && est.pKa !== null && !isNaN(est.pKa);

    var W = 320, H = 158, L = 36, R = 8, T = 12, B = 34;
    var N = 120, pts = [], i, ph, y;
    for (i = 0; i <= N; i++) {
      ph = PH_MIN + (PH_MAX - PH_MIN) * i / N;
      pts.push([ph, logSpH(est.logS0, est.caracter, est.pKa, ph)]);
    }
    // Techo físico en unidades de log S (mol/L): 1 g/mL = TECHO_MGML mg/mL.
    var techo = Math.log10(TECHO_MGML / est.mw);

    var ys = pts.map(function (p) { return p[1]; });
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    // No dejamos que la rama disparada de H-H se coma todo el eje vertical.
    hi = Math.min(hi, techo + 0.4);
    if (hi - lo < 1) { var c = (hi + lo) / 2; lo = c - 0.6; hi = c + 0.6; }
    var pad = (hi - lo) * 0.12; lo -= pad; hi += pad;

    var X = function (p) { return L + (p - PH_MIN) / (PH_MAX - PH_MIN) * (W - L - R); };
    var Y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };

    var d = pts.map(function (p, k) {
      return (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1);
    }).join(" ");

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +
      'Curva de solubilidad frente al pH entre 1 y 8">' +
      '<defs><clipPath id="ion-clip"><rect x="' + L + '" y="' + T +
      '" width="' + (W - L - R) + '" height="' + (H - T - B) + '"/></clipPath></defs>';

    // rejilla horizontal + etiquetas de log S
    var paso = Math.max(1, Math.ceil((hi - lo) / 4));
    var y0 = Math.ceil(lo / paso) * paso;
    for (y = y0; y <= hi; y += paso) {
      svg += '<line class="rej" x1="' + L + '" y1="' + Y(y).toFixed(1) +
             '" x2="' + (W - R) + '" y2="' + Y(y).toFixed(1) + '"/>' +
             '<text class="lbl" x="' + (L - 5) + '" y="' + (Y(y) + 3).toFixed(1) +
             '" text-anchor="end">' + num(y, 0) + '</text>';
    }
    // marcas de pH fisiológico
    HITOS.forEach(function (h) {
      svg += '<line class="hito" x1="' + X(h.pH).toFixed(1) + '" y1="' + T +
             '" x2="' + X(h.pH).toFixed(1) + '" y2="' + (H - B) + '"/>' +
             '<text class="lblh" x="' + X(h.pH).toFixed(1) + '" y="' + (H - B + 12) +
             '" text-anchor="middle">' + num(h.pH, 1) + '</text>' +
             '<text class="lblh" x="' + X(h.pH).toFixed(1) + '" y="' + (H - B + 22) +
             '" text-anchor="middle">' + h.et + '</text>';
    });
    // ejes
    svg += '<line class="ejeln" x1="' + L + '" y1="' + (H - B) + '" x2="' + (W - R) +
           '" y2="' + (H - B) + '"/>';
    svg += '<line class="ejeln" x1="' + L + '" y1="' + T + '" x2="' + L + '" y2="' + (H - B) + '"/>';
    // Techo físico (1 g/mL): por encima la ecuación ya no significa nada.
    // Sin rótulo dentro del gráfico: la curva lo cruza y se montarían. Se
    // explica en el pie.
    var hayTecho = techo < hi && techo > lo;
    if (hayTecho) {
      svg += '<line class="techo" x1="' + L + '" y1="' + Y(techo).toFixed(1) +
             '" x2="' + (W - R) + '" y2="' + Y(techo).toFixed(1) + '"/>';
    }
    // curva (recortada al área del gráfico)
    svg += '<g clip-path="url(#ion-clip)"><path class="curva" d="' + d + '"/>';
    // punto del pH elegido
    var px = X(est.pH), py = Y(logSpH(est.logS0, est.caracter, est.pKa, est.pH));
    svg += '<circle class="ptb" cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="4.6"/>' +
           '<circle class="pt" cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="3.6"/></g>';
    // rótulo del eje vertical (el horizontal va explicado en el pie, para que
    // «pH 1» no se monte encima de la marca del estómago, que está en 1,2)
    svg += '<text class="lbl" x="' + (L - 5) + '" y="' + (T + 2) + '" text-anchor="end">log S</text>';
    svg += '</svg>';

    svg += '<p class="pista" style="margin-top:6px">' +
      (hayIon
        ? 'log S frente al pH, de pH 1 a pH 8, calculado con Henderson-Hasselbalch a partir de S₀.'
        : 'Sin grupo ionizable la curva es plana: S(pH) = S₀ de pH 1 a pH 8.') +
      (hayTecho
        ? ' La línea ámbar discontinua es el <b class="ion-amb">techo físico de 1 g/mL</b>: ' +
          'por encima, la ecuación pediría más fármaco que agua.'
        : '') +
      '</p>';

    dom.graf.innerHTML = svg;
  }

  /* ------------------------------ Repintado ------------------------------ */
  function pinta() {
    if (est.logS0 === null) return;

    // --- S0 ---
    var S0 = Math.pow(10, est.logS0);              // mol/L
    var S0mg = S0 * est.mw;                        // mg/mL  (mol/L · g/mol = g/L)
    dom.logs0.innerHTML = num(est.logS0, 2) + '<small>log₁₀ de mol/L</small>';
    dom.s0m.innerHTML = cientifica(S0) + '<small>mol/L</small>';
    dom.s0g.innerHTML = mgml(S0mg) + '<small>mg/mL</small>';

    // --- estado de los controles ---
    Array.prototype.forEach.call(dom.car.children, function (b) {
      b.setAttribute("aria-pressed", b.dataset.c === est.caracter ? "true" : "false");
    });
    Array.prototype.forEach.call(dom.hitos.children, function (b) {
      b.setAttribute("aria-pressed", Math.abs(+b.dataset.ph - est.pH) < 0.05 ? "true" : "false");
    });
    dom.pka.disabled = est.caracter === "neutro";
    dom.phval.textContent = "pH " + num(est.pH, 1);

    // --- fuente del pKa ---
    if (est.verificado) {
      dom.ver.hidden = false;
      dom.ver.textContent = est.pKa === null ? "comprobado" : "pKa verificado";
      dom.fuente.innerHTML = 'Valor tomado de <a href="' + est.verificado.url +
        '" target="_blank" rel="noopener">' + est.verificado.txt + '</a>.';
    } else {
      dom.ver.hidden = true;
      dom.fuente.textContent = est.caracter === "neutro"
        ? "Sin grupo ionizable relevante entre pH 1 y 8."
        : "pKa introducido a mano. Compruébalo en una fuente (PubChem, DrugBank, ficha técnica): entre fuentes hay diferencias de hasta ~1 unidad.";
    }

    // --- falta el pKa ---
    var falta = est.caracter !== "neutro" && (est.pKa === null || isNaN(est.pKa));
    dom.falta.hidden = !falta;
    if (falta) {
      dom.falta.innerHTML = "<b>Falta el pKa.</b> Sin él no se puede calcular " +
        "S(pH): escríbelo arriba. Esta página no inventa pKa.";
    }

    // --- S(pH) ---
    var logS = falta ? est.logS0 : logSpH(est.logS0, est.caracter, est.pKa, est.pH);
    var fac = falta ? 1 : factorHH(est.caracter, est.pKa, est.pH);
    var SpH = Math.pow(10, logS), SpHmg = SpH * est.mw;

    var pasaTecho = SpHmg > TECHO_MGML;

    dom.res.style.opacity = falta ? "0.4" : "1";
    dom.rescab.textContent = "S a pH " + num(est.pH, 1) +
      (est.caracter === "neutro" ? " (= S₀)" : "");
    dom.fac.textContent = factorTxt(fac) + " S₀";
    dom.fac.className = "fac" + (pasaTecho ? " avi2" : "");
    dom.resclase.className = "clase2" + (pasaTecho ? " avi2" : "");
    if (pasaTecho) {
      // No se enseña una cifra sin sentido físico.
      dom.resmg.innerHTML = '&gt; ' + num(TECHO_MGML, 0) + '<small>mg/mL</small>';
      dom.ressub.textContent = "la ecuación se dispara: log S " + num(logS, 2) +
        " equivale a más de 1 g por mL de agua";
      dom.resclase.textContent = "Fuera del rango físico";
    } else {
      dom.resmg.innerHTML = mgml(SpHmg) + '<small>mg/mL</small>';
      dom.ressub.textContent = "log S " + num(logS, 2) + " · " + cientifica(SpH) + " mol/L";
      dom.resclase.textContent = clasifica(SpHmg);
    }

    dibujaCurva();

    // --- avisos honestos ---
    var av = [];
    av.push('<div class="aviso"><b>Es una estimación sobre otra estimación.</b> ' +
      'S₀ no está medida: la predice el Random Forest con un error típico de ' +
      '<b>±0,8 unidades de log S</b> (un factor ~6), y ese error se arrastra ' +
      'entero a S(pH), porque Henderson-Hasselbalch solo lo multiplica.</div>');

    av.push('<div class="aviso"><b>Lo que el modelo predice, en rigor.</b> ' +
      'Está entrenado con el conjunto Delaney/ESOL, que Delaney (2004) depuró ' +
      'a propósito: 2.874 compuestos <i>neutros</i>, excluyendo el 12 % que se ' +
      'predijo cargado a pH 7. En el subconjunto de 1.128 moléculas que usa ' +
      'esta app no hay <b>ni un solo ácido carboxílico</b>. Por eso su salida ' +
      'se lee como log S₀, pero con un fármaco ionizable el modelo está ' +
      'extrapolando fuera de su espacio químico.</div>');

    if (!falta && est.caracter !== "neutro") {
      av.push('<div class="aviso"><b>Henderson-Hasselbalch supone disolución ' +
        'ideal.</b> No tiene en cuenta el producto de solubilidad de la sal ' +
        '(Ksp), ni la fuerza iónica, ni los coeficientes de actividad, ni el ' +
        'efecto del ion común. En la realidad la curva se aplana cuando la ' +
        'forma ionizada alcanza su Ksp con el contraión.</div>');

      if (pasaTecho) {
        av.push('<div class="aviso"><b>A este pH el resultado no tiene sentido ' +
          'físico.</b> Henderson-Hasselbalch no sabe que el disolvente se acaba: ' +
          'el factor ' + factorTxt(fac) + ' daría más de 1 g de fármaco por mL de ' +
          'agua. En la realidad, mucho antes de ese punto la forma ionizada ' +
          'alcanza su producto de solubilidad (Ksp) con el contraión y la curva se ' +
          'aplana. Lee la gráfica como «a este pH se disuelve muchísimo más», no ' +
          'como una concentración.</div>');
      } else if (fac > 1000) {
        av.push('<div class="aviso"><b>Factor ' + factorTxt(fac) + ': tómalo con ' +
          'pinzas.</b> Un aumento de más de tres órdenes de magnitud casi nunca se ' +
          'observa: antes de llegar ahí suele precipitar la sal. Sirve para ' +
          'ordenar y comparar, no para fijar una concentración.</div>');
      }
      av.push('<div class="aviso"><b>Un solo grupo ionizable.</b> Se modela un ' +
        'único equilibrio (monoprótico). Para un anfótero o un polipróstico ' +
        '(amoxicilina, ciprofloxacino, un aminoácido) habría que sumar un ' +
        'término por grupo: S = S₀·(1 + 10^(pH−pKa,ácido) + 10^(pKa,base−pH) + …). ' +
        'Al quedarnos con un solo grupo, la app <i>infraestima</i> la ' +
        'solubilidad en el extremo opuesto del intervalo de pH.</div>');
    }
    dom.avisos.innerHTML = av.join("");

    /* inicio: bcs — la clasificación BCS provisional necesita el carácter
       ácido-base y el pKa que hay aquí para calcular la solubilidad del peor
       caso dentro del intervalo de pH. Se le avisa de cada cambio para que las
       dos secciones no puedan decir cosas distintas. */
    if (window.BCS && window.BCS.ionizacionCambia) {
      try {
        window.BCS.ionizacionCambia({
          smi: est.smi, logS0: est.logS0, mw: est.mw,
          caracter: est.caracter, pKa: est.pKa
        });
      } catch (e) { console.error(e); }
    }
    /* fin: bcs */
  }

  /* ----------------------- Entrada desde index.html ---------------------- */
  // Llamado por calcular() cada vez que hay una predicción nueva.
  function actualiza(datos) {
    var cont = document.getElementById("ionizacion");
    if (!cont) return;
    if (!dom.logs0) monta(cont);

    var nuevo = datos.smi !== est.smi;
    est.smi = datos.smi;
    est.logS0 = datos.logS;
    est.mw = datos.mw;

    if (nuevo) {
      // Molécula nueva: ¿tenemos un pKa verificado para ella?
      var v = PKA_VERIFICADOS[datos.smi];
      if (v) {
        est.caracter = v.caracter;
        est.pKa = v.pKa;
        est.verificado = v.fuente;
        dom.pka.value = v.pKa === null ? "" : String(v.pKa);
      } else {
        // Nada verificado: no se inventa nada. Vuelta a «no ionizable» y
        // casilla de pKa vacía; que lo ponga el usuario.
        est.caracter = "neutro";
        est.pKa = null;
        est.verificado = null;
        dom.pka.value = "";
      }
    }
    pinta();
  }

  window.Ionizacion = {
    actualiza: actualiza,
    // expuesto para poder comprobarlo desde la consola o desde una prueba
    logSpH: logSpH,
    factorHH: factorHH,
    PKA_VERIFICADOS: PKA_VERIFICADOS
  };
})();
