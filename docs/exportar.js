/* ===================== Exportar la comparación a CSV =====================
   Toda la lógica de exportación vive aquí para tocar index.html lo mínimo.
   index.html solo hace tres cosas:
     1) cargar este archivo,
     2) llamar a EXPORTA.registra(...) al final de calcular(), con los números
        ya calculados y las mismas funciones de formato que pinta la pantalla,
     3) llamar a EXPORTA.sincroniza(lista) al final de pintaComp().

   El CSV está pensado para abrirse de un doble clic en Excel en español:
     · separador «;» (el que espera Excel con configuración regional española),
     · coma decimal (los números vienen ya formateados con es-ES, igual que en
       pantalla, así que el archivo y la página dicen exactamente lo mismo),
     · UTF-8 con BOM (EF BB BF) para que Excel no se coma las tildes,
     · fin de línea CRLF, que es lo que marca el RFC 4180 y lo que Excel
       interpreta mejor en Windows.

   Si el navegador no deja descargar (algunos navegadores de móvil bloquean las
   descargas de blobs), se ofrece copiar el mismo texto al portapapeles y, si
   tampoco eso funciona, se muestra en un cuadro de texto para seleccionarlo a
   mano. La interfaz lo explica siempre, no solo cuando falla.          */
(function(){
"use strict";

var APP = "https://sepul1067.github.io/prediccion-solubilidad-ml/";
var SEP = ";";
var FIN = "\r\n";
var BOM = "\uFEFF";

/* Nombre visible de cada descriptor en la cabecera del CSV. Se usan los
   mismos nombres que en la tabla «Descriptores calculados», con la unidad
   añadida donde hace falta, que en una hoja de cálculo se agradece. */
var CABECERA_DESC = {
  MolLogP:            "Lipofilia (MolLogP)",
  MolWt:              "Peso molecular (Da)",
  NumHDonors:         "Donadores de H",
  NumHAcceptors:      "Aceptores de H",
  TPSA:               "Superficie polar TPSA (Å²)",
  NumRotatableBonds:  "Enlaces rotables",
  NumAromaticRings:   "Anillos aromáticos"
};

/* registro: SMILES -> ficha completa de la última vez que se calculó esa
   molécula. La tabla de comparación solo guarda log S y mg/mL; aquí está
   todo lo demás (dispersión, clase, los 7 descriptores y la lineal). */
var registro = Object.create(null);
var orden = [];          // SMILES en el mismo orden que las filas en pantalla
var fmt = null;          // {f, fmg} prestados por index.html

/* ----------------------------- utilidades ----------------------------- */

function dosCifras(n){ return (n < 10 ? "0" : "") + n; }

function fechaArchivo(d){            // 2026-12-27, para el nombre del archivo
  return d.getFullYear() + "-" + dosCifras(d.getMonth()+1) + "-" + dosCifras(d.getDate());
}
function fechaTexto(d){              // 27/12/2026 a las 22:50, para la procedencia
  return dosCifras(d.getDate()) + "/" + dosCifras(d.getMonth()+1) + "/" + d.getFullYear() +
         " a las " + dosCifras(d.getHours()) + ":" + dosCifras(d.getMinutes());
}

/* Entrecomillado RFC 4180: solo cuando hace falta, duplicando las comillas. */
function celda(v){
  var s = (v === null || v === undefined) ? "" : String(v);
  // Un salto de línea dentro de una celda también va en CRLF, como el resto.
  s = s.replace(/\r\n|\r|\n/g, FIN);
  if(/[";\r\n]/.test(s) || s !== s.trim()) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}
function linea(campos){ return campos.map(celda).join(SEP); }

/* --------------------------- armado del CSV --------------------------- */

function filas(){
  var out = [];
  for(var i = 0; i < orden.length; i++){
    var r = registro[orden[i]];
    if(r) out.push(r);
  }
  return out;
}

function texto(ahora){
  var rs = filas();
  var desc = rs.length ? rs[0].descriptores : [];

  var cab = ["Molécula", "SMILES", "log S predicho (Random Forest)",
             "Dispersión entre árboles (±)", "Solubilidad (mg/mL)", "Clase cualitativa"];
  desc.forEach(function(d){ cab.push(CABECERA_DESC[d[0]] || d[1] || d[0]); });
  cab.push("log S (regresión lineal)");

  var lineas = [linea(cab)];

  rs.forEach(function(r){
    var campos = [r.nombre, r.smi, fmt.f(r.logs), fmt.f(r.sd), fmt.fmg(r.mgml), r.clase];
    r.descriptores.forEach(function(d){ campos.push(fmt.f(d[2], d[3])); });
    campos.push(fmt.f(r.lin));
    lineas.push(linea(campos));
  });

  // Línea de procedencia: de dónde sale el archivo y con qué modelo.
  lineas.push("");
  lineas.push(linea(["Procedencia",
    "Modelo Random Forest (100 árboles) entrenado con el conjunto público Delaney/ESOL; " +
    "RMSE 0,81 y R² 0,86 sobre 226 moléculas de prueba. " +
    "Descargado el " + fechaTexto(ahora) + " desde " + APP]));

  return lineas.join(FIN) + FIN;
}

function nombreArchivo(ahora){
  return "comparacion-solubilidad-" + fechaArchivo(ahora) + ".csv";
}

/* ------------------------------ interfaz ------------------------------ */

var ESTILO =
  "#exp{margin-top:4px}" +
  "#exp[hidden]{display:none}" +
  ".exp-bot{display:flex;flex-wrap:wrap;gap:8px}" +
  ".exp-bot .btn{flex:1 1 150px;min-width:0;font-size:13.5px;padding:10px 10px}" +
  ".exp-ayuda{font-size:12.5px;line-height:1.5;color:var(--tinta2);margin:10px 0 0}" +
  ".exp-ayuda b{color:var(--tinta);font-weight:600}" +
  ".exp-aviso{font-size:12.5px;line-height:1.5;margin:10px 0 0;border-radius:10px;padding:9px 11px;" +
    "background:var(--ac-sup);color:var(--ac-tx);font-weight:500}" +
  ".exp-aviso.err{background:var(--avi-sup);color:var(--avi);border:1px solid var(--avi-lin)}" +
  ".exp-aviso[hidden]{display:none}" +
  "#exp-texto{width:100%;margin-top:10px;min-height:110px;resize:vertical;" +
    "font:400 11px/1.45 var(--mono);color:var(--tinta);background:var(--sup2);" +
    "border:1px solid var(--linea2);border-radius:11px;padding:10px}" +
  "#exp-texto[hidden]{display:none}" +
  "@media (max-width:420px){.exp-bot .btn{flex:1 1 100%}}";

function estilo(){
  var s = document.createElement("style");
  s.id = "exp-estilo";
  s.textContent = ESTILO;
  document.head.appendChild(s);
}

var $ = function(id){ return document.getElementById(id); };
var temporizAviso = null;

function aviso(txt, error){
  var p = $("exp-aviso");
  if(!p) return;
  p.textContent = txt;
  p.className = "exp-aviso" + (error ? " err" : "");
  p.hidden = !txt;
  clearTimeout(temporizAviso);
  if(txt && !error) temporizAviso = setTimeout(function(){ p.hidden = true; }, 6000);
}

function muestraTexto(csv, motivo){
  var t = $("exp-texto");
  if(!t) return;
  t.value = csv;
  t.hidden = false;
  aviso(motivo + " Tienes el contenido aquí abajo: tócalo, selecciona todo y cópialo a mano.", true);
  // Seleccionado entero para copiarlo de un tirón, pero enseñando la cabecera.
  try{ t.focus(); t.select(); t.scrollTop = 0; }catch(e){}
}

/* Descarga de verdad. Devuelve false si el navegador no la permite. */
function descarga(csv, nombre){
  if(typeof Blob !== "function" && typeof Blob !== "object") return false;
  var a = document.createElement("a");
  if(!("download" in a)) return false;
  var url = null;
  try{
    var blob = new Blob([BOM + csv], {type: "text/csv;charset=utf-8"});
    url = URL.createObjectURL(blob);
    a.href = url;
    a.download = nombre;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }catch(e){
    console.error(e);
    return false;
  }finally{
    if(url) setTimeout(function(){ try{ URL.revokeObjectURL(url); }catch(e){} }, 20000);
  }
  return true;
}

function copia(csv){
  // El BOM no se copia: al pegar en una hoja de cálculo sobra y se vería
  // como un carácter raro al principio.
  if(navigator.clipboard && navigator.clipboard.writeText){
    return navigator.clipboard.writeText(csv);
  }
  return new Promise(function(res, rej){
    try{
      var t = document.createElement("textarea");
      t.value = csv;
      t.setAttribute("readonly", "");
      t.style.position = "fixed"; t.style.left = "-9999px";
      document.body.appendChild(t);
      t.select();
      var ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(t);
      ok ? res() : rej(new Error("el navegador no ha dejado copiar"));
    }catch(e){ rej(e); }
  });
}

function pulsaDescargar(){
  var rs = filas();
  if(!rs.length){ aviso("No hay ninguna molécula en la comparación.", true); return; }
  var ahora = new Date();
  var csv = texto(ahora);
  var nombre = nombreArchivo(ahora);
  if(descarga(csv, nombre)){
    aviso("Descargando «" + nombre + "» · " + rs.length +
          (rs.length === 1 ? " molécula." : " moléculas."), false);
  }else{
    muestraTexto(csv, "Tu navegador no ha dejado descargar el archivo.");
  }
}

function pulsaCopiar(){
  var rs = filas();
  if(!rs.length){ aviso("No hay ninguna molécula en la comparación.", true); return; }
  var csv = texto(new Date());
  copia(csv).then(function(){
    var t = $("exp-texto"); if(t) t.hidden = true;
    aviso("Copiado: " + rs.length + (rs.length === 1 ? " molécula" : " moléculas") +
          " en formato CSV. Pégalo en una hoja de cálculo vacía.", false);
  }).catch(function(e){
    console.error(e);
    muestraTexto(csv, "No se ha podido copiar al portapapeles.");
  });
}

function arranca(){
  if(!$("exp")) return;            // index.html sin la tarjeta: no hacemos nada
  estilo();
  $("exp-csv").onclick = pulsaDescargar;
  $("exp-copia").onclick = pulsaCopiar;
}

/* ---------------------------- API pública ---------------------------- */

window.EXPORTA = {
  /* Lo llama calcular() con la ficha completa de la molécula recién
     calculada y con las funciones de formato de la página, para que el CSV
     enseñe exactamente los mismos números que la pantalla. */
  registra: function(ficha, formatos){
    fmt = formatos || fmt;
    if(ficha && ficha.smi) registro[ficha.smi] = ficha;
  },

  /* Lo llama pintaComp() con la lista ya ordenada, para exportar en el
     mismo orden en que se ven las filas. */
  sincroniza: function(lista){
    orden = (lista || []).map(function(r){ return r[0]; });
    var caja = $("exp");
    if(caja){
      caja.hidden = !(orden.length && fmt);
      if(!orden.length){
        aviso("", false);
        var t = $("exp-texto"); if(t) t.hidden = true;
      }
    }
  },

  // Expuesto solo para poder comprobarlo desde las pruebas automáticas.
  _texto: texto,
  _nombre: nombreArchivo
};

if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", arranca);
else arranca();

})();
