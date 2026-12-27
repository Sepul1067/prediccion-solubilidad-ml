# -*- coding: utf-8 -*-
"""
===============================================================================
PREDICCION DE LA SOLUBILIDAD ACUOSA (logS) DE MOLECULAS A PARTIR DE
DESCRIPTORES MOLECULARES CALCULADOS CON RDKit.

Autor: Miguel Sepúlveda Peral - Estudiante de último curso del Grado en Farmacia (UMH)
Proyecto de aprendizaje asociado al TFG "Machine learning aplicado al diseno
de formulaciones farmaceuticas y seleccion de excipientes".

QUE HACE ESTE SCRIPT, EN UNA FRASE:
Toma 1.128 moleculas con su solubilidad acuosa medida en laboratorio, calcula
para cada una unas pocas propiedades fisicoquimicas con RDKit, y entrena dos
modelos (uno lineal sencillo y un Random Forest) para predecir la solubilidad
de una molecula nueva. Despues explica que propiedades pesan mas usando SHAP.

COMO SE EJECUTA:
    python analisis.py
Genera tres imagenes en la carpeta figuras/ y escribe los resultados por
pantalla. No necesita internet si ya existe el archivo datos/delaney.csv.
===============================================================================
"""

# -----------------------------------------------------------------------------
# BLOQUE 0: IMPORTACIONES
# Aqui cargamos las "cajas de herramientas" que vamos a usar. Cada import trae
# un conjunto de funciones ya escritas por otras personas; no reinventamos nada.
# -----------------------------------------------------------------------------

import os                      # para crear carpetas y comprobar si un archivo existe
import io                      # para leer texto como si fuera un archivo (datos de ejemplo)
import urllib.request          # para descargar el CSV de datos desde internet

import numpy as np             # calculo numerico con vectores y matrices
import pandas as pd            # tablas de datos (como un Excel dentro de Python)
import matplotlib              # libreria de graficos
matplotlib.use("Agg")          # modo "sin ventana": guarda imagenes en disco, no abre ventanas
import matplotlib.pyplot as plt

from rdkit import Chem                 # nucleo de RDKit: lee moleculas a partir de su SMILES
from rdkit.Chem import Descriptors      # catalogo de descriptores (peso molecular, logP, TPSA...)
from rdkit import RDLogger
RDLogger.DisableLog("rdApp.*")          # silencia los avisos de RDKit para que la salida sea limpia

from sklearn.model_selection import train_test_split, cross_val_score, KFold
from sklearn.linear_model import LinearRegression       # modelo lineal (la "regla sencilla")
from sklearn.ensemble import RandomForestRegressor      # modelo de arboles (el "modelo potente")
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.dummy import DummyRegressor                # modelo tonto, sirve de linea base

# Semilla aleatoria fija. Esto es MUY importante para poder defender el trabajo:
# garantiza que cada vez que se ejecute el script salgan exactamente los mismos
# numeros (mismo reparto entrenamiento/test, mismos arboles). Sin esto, los
# resultados cambiarian un poco en cada ejecucion y no serian reproducibles.
SEMILLA = 42


# -----------------------------------------------------------------------------
# BLOQUE 1: OBTENCION DE LOS DATOS
#
# Conjunto de datos: "ESOL / Delaney" (Delaney, J. Chem. Inf. Comput. Sci. 2004).
# Son 1.128 compuestos organicos con su solubilidad acuosa MEDIDA en laboratorio,
# expresada como logS (logaritmo decimal de la solubilidad en mol/L).
# Lo distribuye el proyecto DeepChem en su repositorio de GitHub, bajo licencia MIT.
#
# La funcion intenta, en este orden:
#   1) leer el archivo local datos/delaney.csv (si ya se descargo antes),
#   2) descargarlo de internet y guardarlo en local,
#   3) si no hay internet, usar una muestra de 40 moleculas incrustada en el
#      propio script, para que el codigo SIEMPRE se pueda ejecutar.
# -----------------------------------------------------------------------------

URL_DATOS = ("https://raw.githubusercontent.com/deepchem/deepchem/master/"
             "datasets/delaney-processed.csv")

RUTA_LOCAL = os.path.join("datos", "delaney.csv")

# Muestra de 40 moleculas reales extraidas del mismo conjunto Delaney (licencia MIT).
# Solo se usa como plan B si no hay conexion a internet. Con tan pocos datos los
# resultados no son fiables, pero el codigo se ejecuta entero y se ve el flujo.
DATOS_DE_EMERGENCIA = """nombre,smiles,logS_medido
1;3-Dichloropropane,ClCCCCl,-1.62
3;4-Dichloronitrobenzene,O=N(=O)c1cc(Cl)c(Cl)cc1,-3.2
RTI 16,CCN2c1ncccc1N(C)C(=S)c3cccnc23,-4.634
styrene oxide,C1OC1c2ccccc2,-1.6
2-Butanone,CCC(=O)C,0.52
Eicosane,CCCCCCCCCCCCCCCCCCCC,-8.172
Propoxur,CNC(=O)Oc1ccccc1OC(C)C,-2.05
fensulfothion,CCOP(=S)(OCC)Oc1ccc(cc1)S(C)=O,-2.3
Hexylbenzene,CCCCCCc1ccccc1,-5.21
Spironolactone,CC(=O)SC4CC1=CC(=O)CCC1(C)C5CCC2(C)C(CCC23CCC(=O)O3)C45,-4.173
1-Chloro-2-bromoethane,ClCCBr,-1.32
3-Hexanoyloxymethylphenyltoin,O=C1N(COC(=O)CCCCC)C(=O)C(N1)(c2ccccc2)c3ccccc3,-5.886
isophorone,CC1=CC(=O)CC(C)(C)C1,-1.06
chlorothiazide,NS(=O)(=O)c2cc1c(N=CNS1(=O)=O)cc2Cl,-3.05
Isobutyl formate,CC(C)COC=O,-1.01
1-Napthylamine,Nc1cccc2ccccc12,-1.92
1;3;5-Trinitrobenzene,O=N(=O)c1cc(cc(c1)N(=O)=O)N(=O)=O,-2.89
Ethisterone,CC12CCC(=O)C=C1CCC3C2CCC4(C)C3CCC4(O)C#C,-5.66
Naled,COP(=O)(OC)OC(Br)C(Cl)(Cl)Br,-2.28
2;3;4-Trimethylpentane,CC(C)C(C)C(C)C,-4.8
O-Ethyl carbamate,CCOC(=O)N,0.85
3;4-Dichlorophenol,Oc1ccc(Cl)c(Cl)c1,-1.25
dimethirimol,CCCCc1c(C)nc(nc1O)N(C)C,-2.24
osthole,c1cc2ccc(OC)c(CC=C(C)(C))c2oc1=O,-4.314
chlorquinox,c2(Cl)c(Cl)c(Cl)c1nccnc1c2(Cl),-5.43
1-Chloronapthalene,Clc1cccc2ccccc12,-3.93
diethylstilbestrol,CCC(=C(CC)c1ccc(O)cc1)c2ccc(O)cc2,-4.07
Deltamethrin,CC1(C)C(C=C(Br)Br)C1C(=O)OC(C#N)c2cccc(Oc3ccccc3)c2,-8.402
3-Propanoyloxymethylphenytoin,O=C1N(COC(=O)CC)C(=O)C(N1)(c2ccccc2)c3ccccc3,-4.907
RTI 13,CCN2c1nc(C)cc(C(F)(F)F)c1NC(=O)c3cccnc23,-4.207
p-Nitroanisole,COc1ccc(cc1)N(=O)=O,-2.41
Isocarboxazid,Cc1cc(no1)C(=O)NNCc2ccccc2,-2.461
m-Methylaniline,Cc1cccc(N)c1,-0.85
Aniline,Nc1ccccc1,-0.41
Buthidazole,CN1CC(O)N(C1=O)c2nnc(s2)C(C)(C)C,-1.877
2;2-Dimethylpentane,CCCC(C)(C)C,-4.36
1-Octene,CCCCCCC=C,-4.44
2-Methy-2-Butene,CC=C(C)C,-2.56
Diisopropyl ether,CC(C)OC(C)C,-1.1
Phthalonitrile,N#Cc1ccccc1C#N,-2.38
"""


def cargar_datos():
    """Devuelve un DataFrame con dos columnas: 'smiles' y 'logS_medido'."""

    # --- Opcion 1: el archivo ya esta descargado en el ordenador ---------------
    if os.path.exists(RUTA_LOCAL):
        print(f"[datos] Usando el archivo local {RUTA_LOCAL}")
        tabla = pd.read_csv(RUTA_LOCAL)
        return _normalizar(tabla, origen="local")

    # --- Opcion 2: descargarlo de internet ------------------------------------
    try:
        print(f"[datos] Descargando de {URL_DATOS} ...")
        os.makedirs("datos", exist_ok=True)          # crea la carpeta si no existe
        urllib.request.urlretrieve(URL_DATOS, RUTA_LOCAL)   # descarga y guarda
        tabla = pd.read_csv(RUTA_LOCAL)
        return _normalizar(tabla, origen="descarga")
    except Exception as error:
        # Si falla la descarga (sin internet, proxy, firewall del trabajo...)
        # avisamos CLARAMENTE y seguimos con la muestra incrustada.
        print(f"[datos] AVISO: no se ha podido descargar ({error}).")
        print("[datos] Se usara la muestra de 40 moleculas incrustada en el script.")
        print("[datos] Los resultados NO seran comparables con los del README.")
        tabla = pd.read_csv(io.StringIO(DATOS_DE_EMERGENCIA))
        return _normalizar(tabla, origen="emergencia")


def _normalizar(tabla, origen):
    """Deja la tabla siempre con las mismas dos columnas, venga de donde venga.

    El CSV oficial de Delaney trae 10 columnas con nombres largos en ingles;
    la muestra de emergencia trae 3 columnas ya con nombres cortos. Esta funcion
    unifica ambos casos para que el resto del script no tenga que preocuparse.
    """
    columna_logs_oficial = "measured log solubility in mols per litre"
    if columna_logs_oficial in tabla.columns:
        tabla = tabla.rename(columns={columna_logs_oficial: "logS_medido"})
    # .str.strip() quita espacios sobrantes al principio y al final del SMILES:
    # el CSV original tiene algunos con un espacio final que RDKit tolera, pero
    # es buena practica limpiarlo.
    tabla["smiles"] = tabla["smiles"].astype(str).str.strip()
    tabla = tabla[["smiles", "logS_medido"]].dropna()   # nos quedamos con lo imprescindible
    print(f"[datos] Origen='{origen}' -> {len(tabla)} moleculas cargadas.")
    return tabla.reset_index(drop=True)


# -----------------------------------------------------------------------------
# BLOQUE 2: CALCULO DE LOS DESCRIPTORES MOLECULARES
#
# Un "descriptor" es simplemente un numero que resume una propiedad de la
# molecula. El modelo no entiende de estructuras quimicas: solo entiende numeros.
# Por eso traducimos cada molecula a una fila de 7 numeros.
#
# Elegimos descriptores que un farmaceutico puede justificar en una entrevista:
#   - MolLogP   : lipofilia calculada (metodo Crippen). Cuanto mas lipofila,
#                 menos soluble en agua. Es el factor dominante.
#   - MolWt     : peso molecular. Las moleculas grandes suelen disolverse peor.
#   - TPSA      : superficie polar topologica (A^2). Mas polaridad -> mas soluble.
#   - NumHDonors / NumHAcceptors : enlaces de hidrogeno posibles con el agua.
#   - NumRotatableBonds : flexibilidad de la molecula.
#   - FraccionAromatica : proporcion de atomos pesados que son aromaticos. Los
#                 anillos aromaticos planos se empaquetan bien en el cristal y
#                 eso penaliza la solubilidad (es uno de los cuatro descriptores
#                 que uso Delaney en su ecuacion ESOL original de 2004).
# -----------------------------------------------------------------------------

NOMBRES_DESCRIPTORES = ["MolLogP", "MolWt", "TPSA", "NumHDonors",
                        "NumHAcceptors", "NumRotatableBonds", "FraccionAromatica"]


def fraccion_aromatica(mol):
    """Proporcion de atomos pesados (no hidrogenos) que forman parte de anillos aromaticos."""
    atomos_pesados = mol.GetNumHeavyAtoms()
    if atomos_pesados == 0:                       # defensa ante moleculas vacias
        return 0.0
    aromaticos = sum(1 for atomo in mol.GetAtoms() if atomo.GetIsAromatic())
    return aromaticos / atomos_pesados


def calcular_descriptores(tabla):
    """Convierte la columna de SMILES en una tabla de 7 descriptores numericos."""
    filas = []          # aqui iremos guardando los descriptores de cada molecula
    validas = []        # indices de las moleculas que RDKit ha sabido interpretar

    for indice, smiles in enumerate(tabla["smiles"]):
        mol = Chem.MolFromSmiles(smiles)   # convierte el texto SMILES en un objeto molecula
        if mol is None:
            # Si el SMILES esta mal escrito, RDKit devuelve None. Descartamos la
            # molecula en lugar de inventarnos valores: es mas honesto.
            continue
        filas.append([
            Descriptors.MolLogP(mol),
            Descriptors.MolWt(mol),
            Descriptors.TPSA(mol),
            Descriptors.NumHDonors(mol),
            Descriptors.NumHAcceptors(mol),
            Descriptors.NumRotatableBonds(mol),
            fraccion_aromatica(mol),
        ])
        validas.append(indice)

    X = pd.DataFrame(filas, columns=NOMBRES_DESCRIPTORES)   # variables de entrada
    y = tabla.loc[validas, "logS_medido"].reset_index(drop=True)  # variable a predecir
    descartadas = len(tabla) - len(X)
    print(f"[descriptores] {len(X)} moleculas procesadas, {descartadas} descartadas por SMILES invalido.")
    return X, y


# -----------------------------------------------------------------------------
# BLOQUE 3: FUNCION AUXILIAR PARA EVALUAR UN MODELO
#
# Usamos tres metricas, porque cada una cuenta algo distinto:
#   - RMSE : error cuadratico medio, en unidades de logS. Penaliza mucho los
#            fallos grandes. Es la metrica principal en este tipo de trabajos.
#   - MAE  : error absoluto medio. Mas facil de explicar: "de media fallo X".
#   - R2   : que fraccion de la variabilidad explica el modelo (1 = perfecto,
#            0 = no mejor que predecir siempre la media).
# -----------------------------------------------------------------------------

def evaluar(nombre, modelo, X_entrena, y_entrena, X_prueba, y_prueba):
    modelo.fit(X_entrena, y_entrena)              # el modelo "aprende" con los datos de entrenamiento
    prediccion = modelo.predict(X_prueba)         # y predice sobre datos que NO ha visto nunca

    rmse = float(np.sqrt(mean_squared_error(y_prueba, prediccion)))
    mae = float(mean_absolute_error(y_prueba, prediccion))
    r2 = float(r2_score(y_prueba, prediccion))

    print(f"  {nombre:<22} RMSE={rmse:5.3f}  MAE={mae:5.3f}  R2={r2:5.3f}")
    return {"nombre": nombre, "modelo": modelo, "pred": prediccion,
            "RMSE": rmse, "MAE": mae, "R2": r2}


# -----------------------------------------------------------------------------
# BLOQUE 4: PROGRAMA PRINCIPAL
# -----------------------------------------------------------------------------

def main():
    os.makedirs("figuras", exist_ok=True)   # carpeta donde se guardan los graficos

    # --- 4.1 Datos y descriptores --------------------------------------------
    tabla = cargar_datos()
    X, y = calcular_descriptores(tabla)

    print("\n[exploracion] Estadisticos basicos de logS medido:")
    print(f"  minimo={y.min():.2f}  maximo={y.max():.2f}  media={y.mean():.2f}  desv.tipica={y.std():.2f}")

    # --- 4.2 Reparto entrenamiento / prueba ----------------------------------
    # Separamos un 20% de las moleculas y las guardamos "en un cajon". El modelo
    # no las vera durante el entrenamiento. Solo asi sabremos si de verdad ha
    # aprendido quimica o simplemente se ha memorizado los datos (sobreajuste).
    X_entrena, X_prueba, y_entrena, y_prueba = train_test_split(
        X, y, test_size=0.20, random_state=SEMILLA)
    print(f"\n[reparto] {len(X_entrena)} moleculas para entrenar, {len(X_prueba)} para probar.")

    # --- 4.3 Entrenamiento y comparacion de modelos --------------------------
    print("\n[resultados sobre el conjunto de prueba]")

    # Linea base "tonta": predice siempre la solubilidad media. Si un modelo no
    # supera esto, no sirve para nada. Es la referencia minima honesta.
    base = evaluar("Media (linea base)", DummyRegressor(strategy="mean"),
                   X_entrena, y_entrena, X_prueba, y_prueba)

    # Modelo 1: regresion lineal multiple. Es el equivalente estadistico de la
    # ecuacion ESOL original de Delaney: una suma ponderada de descriptores.
    # Ventaja: totalmente transparente, cada coeficiente se puede interpretar.
    lineal = evaluar("Regresion lineal", LinearRegression(),
                     X_entrena, y_entrena, X_prueba, y_prueba)

    # Modelo 2: Random Forest. Entrena 300 arboles de decision sobre muestras
    # distintas de los datos y promedia sus predicciones. Capta relaciones no
    # lineales e interacciones entre descriptores que la recta no puede captar.
    #   n_estimators=300 -> numero de arboles (mas arboles = mas estable, mas lento)
    #   random_state     -> reproducibilidad
    #   n_jobs=-1        -> usa todos los nucleos del procesador
    bosque = evaluar("Random Forest", RandomForestRegressor(
                         n_estimators=300, random_state=SEMILLA, n_jobs=-1),
                     X_entrena, y_entrena, X_prueba, y_prueba)

    # --- 4.4 Validacion cruzada ----------------------------------------------
    # Un unico reparto puede haber salido "con suerte". La validacion cruzada
    # repite el experimento 5 veces con repartos distintos y da la media y la
    # dispersion: es la forma correcta de afirmar que un modelo es mejor que otro.
    print("\n[validacion cruzada 5 particiones, RMSE sobre todo el conjunto]")
    particiones = KFold(n_splits=5, shuffle=True, random_state=SEMILLA)
    for nombre, modelo in [("Regresion lineal", LinearRegression()),
                           ("Random Forest", RandomForestRegressor(
                               n_estimators=300, random_state=SEMILLA, n_jobs=-1))]:
        # scikit-learn devuelve el error en negativo (porque internamente
        # maximiza puntuaciones); por eso le cambiamos el signo con el menos.
        puntuaciones = -cross_val_score(modelo, X, y, cv=particiones,
                                        scoring="neg_root_mean_squared_error")
        print(f"  {nombre:<22} RMSE medio={puntuaciones.mean():.3f} +/- {puntuaciones.std():.3f}")

    # --- 4.5 Coeficientes del modelo lineal ----------------------------------
    # Un coeficiente negativo significa: "si esta propiedad sube, la solubilidad
    # baja". Es la lectura quimica directa del modelo.
    print("\n[coeficientes de la regresion lineal]")
    for nombre, coeficiente in zip(NOMBRES_DESCRIPTORES, lineal["modelo"].coef_):
        print(f"  {nombre:<20} {coeficiente:+.4f}")
    print(f"  {'(ordenada en origen)':<20} {lineal['modelo'].intercept_:+.4f}")

    # --- 4.6 Grafico 1: predicho frente a medido -----------------------------
    # Es EL grafico de cualquier modelo de regresion. Cuanto mas pegados a la
    # diagonal esten los puntos, mejor predice el modelo.
    plt.figure(figsize=(6, 6))
    plt.scatter(y_prueba, lineal["pred"], alpha=0.5, s=22, label="Regresion lineal")
    plt.scatter(y_prueba, bosque["pred"], alpha=0.5, s=22, label="Random Forest")
    limites = [float(min(y_prueba)) - 0.5, float(max(y_prueba)) + 0.5]
    plt.plot(limites, limites, "k--", linewidth=1, label="Prediccion perfecta")
    plt.xlabel("logS medido en laboratorio")
    plt.ylabel("logS predicho por el modelo")
    plt.title("Solubilidad acuosa: predicho frente a medido\n(conjunto de prueba)")
    plt.legend()
    plt.tight_layout()
    plt.savefig("figuras/predicho_vs_medido.png", dpi=150)
    plt.close()

    # --- 4.7 Grafico 2: importancia de variables del Random Forest -----------
    importancias = pd.Series(bosque["modelo"].feature_importances_,
                             index=NOMBRES_DESCRIPTORES).sort_values()
    plt.figure(figsize=(7, 4))
    plt.barh(importancias.index, importancias.values)
    plt.xlabel("Importancia relativa (suma = 1)")
    plt.title("Que descriptores usa mas el Random Forest")
    plt.tight_layout()
    plt.savefig("figuras/importancia_variables.png", dpi=150)
    plt.close()

    print("\n[importancia de variables en el Random Forest]")
    for nombre, valor in importancias.sort_values(ascending=False).items():
        print(f"  {nombre:<20} {valor:.3f}")

    # --- 4.8 Explicabilidad con SHAP -----------------------------------------
    # La importancia anterior dice QUE descriptor pesa, pero no EN QUE DIRECCION.
    # SHAP reparte la prediccion de cada molecula entre sus descriptores: dice
    # cuanto ha empujado hacia arriba o hacia abajo cada propiedad. Es lo que en
    # el TFG se llama "explicabilidad": convertir una caja negra en algo que un
    # formulador pueda leer y, llegado el caso, un regulador pueda auditar.
    try:
        import shap
        explicador = shap.TreeExplainer(bosque["modelo"])
        valores_shap = explicador.shap_values(X_prueba)

        plt.figure()
        shap.summary_plot(valores_shap, X_prueba,
                          feature_names=NOMBRES_DESCRIPTORES, show=False)
        plt.tight_layout()
        plt.savefig("figuras/shap_resumen.png", dpi=150, bbox_inches="tight")
        plt.close()

        # Media del valor absoluto de SHAP = importancia media en unidades de logS.
        medias = pd.Series(np.abs(valores_shap).mean(axis=0),
                           index=NOMBRES_DESCRIPTORES).sort_values(ascending=False)
        print("\n[SHAP: impacto medio absoluto de cada descriptor, en unidades de logS]")
        for nombre, valor in medias.items():
            print(f"  {nombre:<20} {valor:.3f}")
    except Exception as error:
        print(f"\n[SHAP] No se ha podido calcular ({error}). El resto del analisis es valido.")

    # --- 4.9 Prediccion de ejemplo sobre farmacos conocidos ------------------
    # Pequena demostracion practica: usamos el modelo ya entrenado sobre cuatro
    # principios activos conocidos. Sirve para enseñarlo en una entrevista.
    print("\n[prediccion de ejemplo con el Random Forest ya entrenado]")
    ejemplos = {
        "Paracetamol": "CC(=O)Nc1ccc(O)cc1",
        "Ibuprofeno": "CC(C)Cc1ccc(cc1)C(C)C(=O)O",
        "Cafeina": "Cn1cnc2c1c(=O)n(C)c(=O)n2C",
        "Griseofulvina": "COC1=CC(=O)CC(C)C12Oc1c(Cl)c(OC)cc(OC)c1C2=O",
    }
    for nombre, smiles in ejemplos.items():
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            print(f"  {nombre:<15} SMILES no valido")
            continue
        fila = pd.DataFrame([[
            Descriptors.MolLogP(mol), Descriptors.MolWt(mol), Descriptors.TPSA(mol),
            Descriptors.NumHDonors(mol), Descriptors.NumHAcceptors(mol),
            Descriptors.NumRotatableBonds(mol), fraccion_aromatica(mol)
        ]], columns=NOMBRES_DESCRIPTORES)
        logs = float(bosque["modelo"].predict(fila)[0])
        # Convertimos logS a mg/mL para que sea legible por un farmaceutico:
        #   S (mol/L) = 10**logS
        #   S (g/L)   = S(mol/L) * PM(g/mol)   y 1 g/L es exactamente 1 mg/mL
        solubilidad_mg_ml = (10 ** logs) * Descriptors.MolWt(mol)
        print(f"  {nombre:<15} logS predicho = {logs:6.2f}  (~{solubilidad_mg_ml:8.3f} mg/mL)")

    print("\n[fin] Graficos guardados en la carpeta figuras/.")
    print("[recordatorio] Estas predicciones son orientativas y NO sustituyen")
    print("               a un ensayo de solubilidad en laboratorio.")


# Esta condicion hace que el codigo solo se ejecute cuando lanzamos el archivo
# directamente (python analisis.py), y no cuando otro script lo importa.
if __name__ == "__main__":
    main()
