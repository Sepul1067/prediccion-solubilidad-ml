<h1 align="center">Predicción de la solubilidad acuosa de moléculas con machine learning</h1>

<p align="center">
  <em>Estima la solubilidad en agua de una molécula a partir de su estructura química,<br>
  comparando un modelo lineal clásico con un Random Forest y explicando sus decisiones con SHAP.</em>
</p>

<p align="center">
  <img alt="Python 3.11+" src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white">
  <img alt="scikit-learn 1.9.1" src="https://img.shields.io/badge/scikit--learn-1.9.1-F7931E?logo=scikitlearn&logoColor=white">
  <img alt="RDKit 2025.3.3" src="https://img.shields.io/badge/RDKit-2025.3.3-0D7A5F">
  <img alt="SHAP 0.54.1" src="https://img.shields.io/badge/SHAP-0.54.1-6E40AA">
  <img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-green">
  <a href="https://sepul1067.github.io/prediccion-solubilidad-ml/"><img alt="Demo en línea" src="https://img.shields.io/badge/demo-abrir%20calculadora-2EA44F?logo=githubpages&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://sepul1067.github.io/prediccion-solubilidad-ml/">
    <img src="figuras/demo.png" alt="Captura de la calculadora web: se introduce el SMILES del paracetamol y el modelo devuelve log S = −1,52 ± 0,46, los descriptores calculados y la predicción de los dos modelos" width="760">
  </a>
</p>

<p align="center">
  <sub>La demo en vivo: se escribe un SMILES y el modelo devuelve la estimación en el navegador. <a href="https://sepul1067.github.io/prediccion-solubilidad-ml/">Probarla aquí</a>.</sub>
</p>

---

Proyecto personal de aprendizaje.

Autor: **Miguel Sepúlveda Peral**, estudiante de último curso del Grado en Farmacia (Universidad Miguel Hernández). Proyecto vinculado a mi Trabajo de Fin de Grado, *«Machine learning aplicado al diseño de formulaciones farmacéuticas y selección de excipientes»*.

## Índice

1. [Qué problema resuelve](#1-qué-problema-resuelve)
2. [Por qué importa en formulación](#2-por-qué-importa-en-formulación)
3. [De dónde salen los datos](#3-de-dónde-salen-los-datos)
4. [Cómo ejecutarlo desde cero](#4-cómo-ejecutarlo-desde-cero)
5. [Qué hace el código, en cinco pasos](#5-qué-hace-el-código-en-cinco-pasos)
6. [Resultados obtenidos](#6-resultados-obtenidos)
7. [Limitaciones (lo que este proyecto NO es)](#7-limitaciones-lo-que-este-proyecto-no-es)
8. [Nota honesta](#8-nota-honesta)
9. [Estructura del repositorio](#9-estructura-del-repositorio)
10. [Licencia](#10-licencia)

## Demo en línea

**[Abrir la calculadora](https://sepul1067.github.io/prediccion-solubilidad-ml/)** — busca un fármaco por su nombre o pega un SMILES, y el modelo estima su solubilidad en el navegador, sin instalar nada. Trae una lista de 120 fármacos conocidos agrupados por categoría, que funciona sin conexión, y busca en vivo en PubChem lo que no esté en ella.

La demo calcula los descriptores con RDKit compilado a WebAssembly y aplica el mismo Random Forest entrenado aquí, exportado a JSON (`docs/modelo.json`, generado con `docs/exporta_modelo.py`). Avisa cuando la molécula queda fuera del rango de entrenamiento o cuando los árboles del modelo discrepan entre sí, en lugar de dar un número con falsa seguridad.

Todo ocurre en el navegador, sin servidor: los descriptores se calculan con RDKit compilado a WebAssembly y el modelo viaja como JSON. Además del dibujo plano, el botón **Ver en 3D** genera un confórmero de la molécula con OpenChemLib y lo muestra en un visor propio que se puede girar con el dedo, acercar y cambiar entre varillas, esferas y varillas o espacio lleno. Es un confórmero plausible, no el de menor energía: sirve para ver la forma de la molécula, no para hacer cálculos sobre ella.

A partir de la predicción, la aplicación añade tres cosas sugeridas por el tutor de este TFG, profesor de Tecnología Farmacéutica:

- **Solubilidad intrínseca (S₀) y solubilidad frente al pH.** El conjunto Delaney/ESOL se depuró de especies ionizadas (Delaney 2004 excluyó el 12 % de compuestos cargados a pH 7), así que la predicción se interpreta como log S₀. A partir de ahí, con el carácter ácido-base y el pKa que introduce el usuario, se aplica Henderson-Hasselbalch y se dibuja la curva entre pH 1 y 8.
- **Clasificación provisional del BCS.** Con la dosis, el número de dosis D₀ = (dosis/250 mL)/S, usando la solubilidad mínima del intervalo pH 1,2–6,8 (criterio de la ICH M9), y un criterio sustitutivo de permeabilidad comparando el log P con el del metoprolol. Es orientativa y docente, nunca una clasificación regulatoria.
- **Informe en PDF** de la molécula, con todos los datos y, junto a cada uno, cómo se ha calculado y de qué fuente sale cada umbral.

La tabla de comparación se exporta a **CSV** listo para Excel en español.

---

## 1. Qué problema resuelve

Dada la estructura de una molécula (escrita como SMILES, el formato de texto estándar para representar estructuras químicas), el programa predice su **logS**: el logaritmo decimal de su solubilidad acuosa en mol/L.

Ejemplo real de salida del programa:

```
Paracetamol     logS predicho =  -1.41  (~   5.943 mg/mL)
Ibuprofeno      logS predicho =  -3.32  (~   0.098 mg/mL)
Cafeina         logS predicho =  -1.09  (~  15.862 mg/mL)
Griseofulvina   logS predicho =  -3.39  (~   0.144 mg/mL)
```

## 2. Por qué importa en formulación

La solubilidad acuosa es el primer cuello de botella de cualquier forma farmacéutica oral. Se estima que una gran parte de los candidatos actuales en desarrollo son moléculas poco solubles (clases II y IV del Sistema de Clasificación Biofarmacéutica), y una molécula que no se disuelve no se absorbe, por muy buena que sea su afinidad por la diana.

En la práctica de un departamento de formulación, saber de antemano si un principio activo va a ser problemático condiciona decisiones muy concretas:

- si hace falta recurrir a **ciclodextrinas, tensioactivos o cosolventes**,
- si conviene una **dispersión sólida amorfa** o una **reducción de tamaño de partícula**,
- qué **excipientes** incluir en el primer diseño de experimentos (DoE),
- y, en términos de Quality by Design, dónde están los **atributos críticos de calidad** que hay que vigilar.

Medir la solubilidad en laboratorio cuesta tiempo y material. Un modelo predictivo no sustituye al ensayo, pero **prioriza**: permite descartar o marcar candidatos antes de pesar un solo miligramo. Ese es exactamente el tipo de uso del machine learning que reviso en mi TFG.

## 3. De dónde salen los datos

| | |
|---|---|
| **Conjunto** | ESOL / Delaney (*Delaney, J. S. «ESOL: Estimating Aqueous Solubility Directly from Molecular Structure», J. Chem. Inf. Comput. Sci. 2004, 44, 3, 1000–1005*) |
| **Archivo** | `delaney-processed.csv` |
| **URL de descarga** | https://raw.githubusercontent.com/deepchem/deepchem/master/datasets/delaney-processed.csv |
| **Tamaño** | **1.128 filas** (moléculas) × **10 columnas** |
| **Columnas** | `Compound ID`, `ESOL predicted log solubility in mols per litre`, `Minimum Degree`, `Molecular Weight`, `Number of H-Bond Donors`, `Number of Rings`, `Number of Rotatable Bonds`, `Polar Surface Area`, `measured log solubility in mols per litre`, `smiles` |
| **Columnas que uso** | solo `smiles` (entrada) y `measured log solubility in mols per litre` (valor real a predecir). Las demás las ignoro a propósito: los descriptores los recalculo yo con RDKit, y la columna `ESOL predicted...` es la predicción del modelo de 2004, usarla sería hacer trampa. |
| **Licencia** | El repositorio DeepChem que lo distribuye está publicado bajo **licencia MIT** (*Copyright 2017 PandeLab*), que permite uso, copia y redistribución libres citando la fuente. |
| **Registro necesario** | Ninguno. Descarga directa y gratuita. |

Verificado el 23 de diciembre de 2026: la URL responde correctamente y el archivo tiene 1.128 filas de datos.

Si no hay conexión a internet, el script usa automáticamente una **muestra de 40 moléculas del mismo conjunto incrustada en el código**, avisa por pantalla de que lo está haciendo y continúa. Así el proyecto se puede ejecutar siempre, aunque con 40 moléculas los resultados no son fiables.

## 4. Cómo ejecutarlo desde cero

Pensado para alguien que no ha programado nunca. Son unos 10 minutos.

### Paso 1 — Instalar Python

Descarga Python 3.11 o superior desde https://www.python.org/downloads/ y ejecuta el instalador.

- **En Windows**: marca la casilla **«Add Python to PATH»** en la primera pantalla del instalador. Es el error más común si no se marca.
- **En macOS**: el instalador funciona sin más.

Para comprobar que ha ido bien, abre una terminal (*Símbolo del sistema* o *PowerShell* en Windows, *Terminal* en macOS) y escribe:

```bash
python --version
```

Debe responder algo como `Python 3.13.1`. Si en macOS o Linux no funciona, prueba con `python3 --version`.

### Paso 2 — Descargar este proyecto

En la página de GitHub del proyecto: botón verde **Code** → **Download ZIP** → descomprimir.

### Paso 3 — Entrar en la carpeta del proyecto

En la terminal, escribe `cd ` (con el espacio) y después arrastra la carpeta descomprimida a la ventana de la terminal; se escribirá sola la ruta. Pulsa Enter.

### Paso 4 — Crear un entorno virtual (recomendado)

Un entorno virtual es una «caja» aislada donde se instalan las librerías de este proyecto, sin tocar el resto del ordenador.

```bash
python -m venv venv
```

Y después se activa:

```bash
# Windows (PowerShell)
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate
```

Sabrás que está activo porque al principio de la línea aparece `(venv)`.

### Paso 5 — Instalar las librerías

```bash
pip install -r requirements.txt
```

Tarda unos minutos (RDKit es grande). Se instalan pandas, scikit-learn, RDKit, SHAP y matplotlib.

### Paso 6 — Ejecutar el análisis

```bash
python analisis.py
```

El programa descarga los datos (solo la primera vez), calcula los descriptores, entrena los modelos, imprime los resultados por pantalla y guarda tres gráficos en la carpeta `figuras/`.

Si prefieres verlo paso a paso con explicaciones intercaladas, abre el cuaderno:

```bash
jupyter lab notebook.ipynb
```

## 5. Qué hace el código, en cinco pasos

1. **Carga** las 1.128 moléculas con su solubilidad medida en laboratorio.
2. **Traduce** cada estructura química a 7 números (descriptores moleculares) con RDKit: lipofilia calculada (`MolLogP`), peso molecular, superficie polar topológica (TPSA), donores y aceptores de enlace de hidrógeno, enlaces rotables y fracción aromática. Un modelo no entiende de anillos de benceno, solo de números.
3. **Separa** un 20 % de las moléculas que el modelo no verá nunca durante el entrenamiento, para poder medir honestamente si ha aprendido o simplemente ha memorizado.
4. **Entrena y compara** tres cosas: una línea base tonta (predecir siempre la media), una regresión lineal múltiple y un Random Forest de 300 árboles.
5. **Explica** el Random Forest con SHAP, que reparte cada predicción entre los descriptores y dice cuánto empuja cada uno hacia arriba o hacia abajo.

> **Nota sobre las dos cifras.** El bloque de arriba es la salida de `analisis.py`, que entrena el modelo en tu ordenador. La demo web usa un modelo reentrenado aparte (`docs/exporta_modelo.py`) con los siete descriptores que RDKit sabe calcular dentro del navegador: usa el número de anillos aromáticos donde el script local usa la fracción de átomos aromáticos. Por eso sus predicciones no coinciden exactamente (paracetamol: −1,41 en local, −1,52 en la web). Las métricas globales son prácticamente iguales, y la diferencia da una idea honesta de la incertidumbre real del método.

## 6. Resultados obtenidos

Resultados reales de una ejecución completa del 23 de diciembre de 2026, con semilla aleatoria fija (`random_state=42`), por lo que son reproducibles: quien ejecute el script obtendrá exactamente estos números.

**Conjunto de prueba (226 moléculas nunca vistas por el modelo):**

| Modelo | RMSE (log) ↓ | MAE (log) ↓ | R² ↑ |
|:---|---:|---:|---:|
| Media (línea base) | 2,174 | 1,732 | −0,000 |
| Regresión lineal | 1,096 | 0,821 | 0,746 |
| **Random Forest** | **0,814** | **0,557** | **0,860** |

**Validación cruzada de 5 particiones sobre las 1.128 moléculas** (más robusta que un único reparto):

| Modelo | RMSE medio ↓ |
|:---|---:|
| Regresión lineal | 0,989 ± 0,063 |
| **Random Forest** | **0,712 ± 0,063** |

Lectura: el Random Forest se equivoca de media en unas **0,56 unidades de logS**, es decir, un factor de aproximadamente 3,6× en la solubilidad real. Suena mucho, pero el rango del conjunto cubre más de 13 unidades de logS (de −11,60 a +1,58), así que el modelo acierta claramente el orden de magnitud. La regresión lineal es peor pero no ridícula, lo que confirma que la solubilidad tiene un componente lineal fuerte (la lipofilia) más efectos no lineales que los árboles sí captan.

### 6.1. Predicho frente a medido

<p align="center">
  <img src="figuras/predicho_vs_medido.png" alt="Diagrama de dispersión de logS predicho frente a logS medido en el conjunto de prueba, con la diagonal de predicción perfecta" width="620">
</p>

<p align="center">
  <sub>Cada punto es una molécula del conjunto de prueba: cuanto más cerca de la diagonal discontinua, mejor la predicción (naranja, Random Forest; azul, regresión lineal).</sub>
</p>

### 6.2. Qué descriptores pesan más

<p align="center">
  <img src="figuras/importancia_variables.png" alt="Diagrama de barras con la importancia relativa de los siete descriptores en el Random Forest, encabezado por MolLogP" width="680">
</p>

<p align="center">
  <sub>Importancia relativa de cada descriptor dentro del Random Forest: la lipofilia calculada (<code>MolLogP</code>) se lleva la mayor parte y el resto queda muy por detrás.</sub>
</p>

**Coeficientes de la regresión lineal** (signo negativo = sube esa propiedad, baja la solubilidad):

```
MolLogP            -0,8648
MolWt              -0,0048
TPSA               -0,0143
NumHDonors         -0,0659
NumHAcceptors      +0,1811
NumRotatableBonds  -0,0199
FraccionAromatica  -0,3086
(ordenada origen)  +0,3720
```

**Impacto medio de cada descriptor según SHAP** (en unidades de logS):

```
MolLogP            1,527
MolWt              0,289
TPSA               0,153
FraccionAromatica  0,046
NumHAcceptors      0,044
NumRotatableBonds  0,032
NumHDonors         0,014
```

El resultado es químicamente coherente y por eso me fío de él: **la lipofilia calculada domina con diferencia**, seguida del tamaño molecular. Es exactamente lo que esperaría cualquier farmacéutico, y es la mejor señal de que el modelo no está aprendiendo artefactos del conjunto de datos.

### 6.3. En qué dirección empuja cada descriptor (SHAP)

<p align="center">
  <img src="figuras/shap_resumen.png" alt="Gráfico resumen de SHAP: un punto por molécula y descriptor, coloreado por el valor del descriptor" width="680">
</p>

<p align="center">
  <sub>SHAP no solo dice qué descriptor pesa, sino hacia dónde empuja cada molécula: un punto por molécula, coloreado según el valor del descriptor (rojo = alto, azul = bajo).</sub>
</p>

En el gráfico SHAP, cada punto es una molécula del conjunto de prueba y el color es el valor del descriptor (rojo = alto, azul = bajo). Los puntos rojos de `MolLogP` caen sistemáticamente a la izquierda: **a más lipofilia, menos solubilidad**. El modelo ha aprendido química, no ruido.

**Los tres gráficos** los genera `analisis.py` y quedan guardados en `figuras/`:

| Archivo | Qué muestra |
|---|---|
| `predicho_vs_medido.png` | Cada molécula de prueba como un punto; cuanto más cerca de la diagonal, mejor la predicción |
| `importancia_variables.png` | Peso relativo de cada descriptor en el Random Forest |
| `shap_resumen.png` | SHAP: no solo qué descriptor pesa, sino en qué dirección empuja |

## 7. Limitaciones (lo que este proyecto NO es)

Soy consciente de ellas y me parecen tan importantes como los resultados:

- **No sustituye a un ensayo de laboratorio.** Un error medio de 0,56 unidades de logS es útil para priorizar candidatos, no para fijar una concentración en un protocolo.
- **El conjunto Delaney es antiguo (2004) y poco farmacéutico.** Contiene muchos pesticidas e hidrocarburos pequeños, y pocas moléculas del tamaño y complejidad de los fármacos actuales. Un modelo entrenado aquí extrapola mal a un candidato moderno de 600 Da.
- **Solo predigo solubilidad intrínseca en agua.** No hay pH, ni fuerza iónica, ni forma salina, ni polimorfo, ni temperatura. En formulación real, todo eso cambia el resultado, a veces en órdenes de magnitud.
- **Los datos vienen de fuentes experimentales distintas**, con métodos y condiciones heterogéneos. Parte del error del modelo es en realidad ruido del propio conjunto de datos.
- **No he optimizado hiperparámetros.** Uso los valores por defecto de scikit-learn con 300 árboles. Se podría mejorar con búsqueda en rejilla u optimización bayesiana (técnica que reviso en el TFG), pero he preferido un código que entiendo del todo antes que unas décimas más de R².
- **La división entrenamiento/prueba es aleatoria.** Una evaluación más exigente usaría una división por scaffold (por esqueleto molecular), que impide que moléculas casi idénticas caigan a ambos lados y da resultados bastante peores, pero más realistas.
- **Riesgo de fuga de información:** lo he evitado conscientemente ignorando la columna `ESOL predicted...` del CSV original, que contiene la predicción de otro modelo.

## 8. Nota honesta

**Esto es un proyecto de aprendizaje, no una herramienta de producción ni una aportación científica.** Soy estudiante de Farmacia, no científico de datos. Lo he construido para entender de verdad, escribiéndolo línea a línea, los métodos que reviso en mi Trabajo de Fin de Grado sobre machine learning aplicado al diseño de formulaciones. El conjunto de datos y el problema son conocidos y están resueltos en la literatura desde hace veinte años; el valor de este repositorio no está en el resultado, sino en que puedo explicar cada decisión que hay dentro.

Toda crítica o corrección es bienvenida.

## 9. Estructura del repositorio

```
prediccion-solubilidad-ml/
├── README.md           este archivo
├── LICENSE             licencia MIT
├── requirements.txt    librerías y versiones exactas
├── analisis.py         el análisis completo, comentado línea a línea
├── notebook.ipynb      el mismo análisis en formato cuaderno, paso a paso
├── datos/              el CSV se descarga aquí automáticamente (no se sube)
├── figuras/            los gráficos que genera el script, más la captura de la demo
└── docs/               la demo web publicada en GitHub Pages
    ├── index.html      la calculadora
    ├── modelo.json     el Random Forest exportado
    ├── exporta_modelo.py   script que genera ese JSON
    └── RDKit_minimal.js / .wasm   RDKit compilado a WebAssembly
```

## 10. Licencia

Código bajo licencia MIT. Los datos pertenecen a sus autores originales (Delaney 2004) y se distribuyen vía DeepChem bajo licencia MIT.
