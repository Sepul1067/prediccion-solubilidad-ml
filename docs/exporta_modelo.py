"""Reentrena el modelo con descriptores que RDKit.js tambien sabe calcular
y lo exporta a JSON para la app web."""
import json, urllib.request, io
import numpy as np, pandas as pd
from rdkit import Chem
from rdkit.Chem import Descriptors, Crippen, rdMolDescriptors
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score

URL = "https://raw.githubusercontent.com/deepchem/deepchem/master/datasets/delaney-processed.csv"
df = pd.read_csv(io.StringIO(urllib.request.urlopen(URL).read().decode()))
print("filas:", len(df))

NOMBRES = ["MolLogP", "MolWt", "NumHDonors", "NumHAcceptors",
           "TPSA", "NumRotatableBonds", "NumAromaticRings"]

def descriptores(smiles):
    m = Chem.MolFromSmiles(smiles)
    if m is None:
        return None
    return [Crippen.MolLogP(m), Descriptors.MolWt(m),
            rdMolDescriptors.CalcNumHBD(m), rdMolDescriptors.CalcNumHBA(m),
            rdMolDescriptors.CalcTPSA(m), rdMolDescriptors.CalcNumRotatableBonds(m),
            rdMolDescriptors.CalcNumAromaticRings(m)]

X, y = [], []
for _, fila in df.iterrows():
    d = descriptores(fila["smiles"])
    if d is not None:
        X.append(d); y.append(fila["measured log solubility in mols per litre"])
X = np.array(X); y = np.array(y)
print("moleculas validas:", len(X))

Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, random_state=42)

lin = LinearRegression().fit(Xtr, ytr)
rf = RandomForestRegressor(n_estimators=100, max_depth=14, min_samples_leaf=2,
                           random_state=42, n_jobs=-1).fit(Xtr, ytr)

def metricas(m):
    p = m.predict(Xte)
    return dict(rmse=float(np.sqrt(mean_squared_error(yte, p))),
                mae=float(mean_absolute_error(yte, p)),
                r2=float(r2_score(yte, p)))

met = {"lineal": metricas(lin), "rf": metricas(rf)}
met["lineal"]["cv_rmse"] = float(-cross_val_score(lin, X, y, cv=5, scoring="neg_root_mean_squared_error").mean())
met["rf"]["cv_rmse"] = float(-cross_val_score(rf, X, y, cv=5, scoring="neg_root_mean_squared_error").mean())
print(json.dumps(met, indent=1))

def exporta_arbol(t):
    tt = t.tree_
    return {"f": [int(v) for v in tt.feature],
            "u": [round(float(v), 4) for v in tt.threshold],
            "i": [int(v) for v in tt.children_left],
            "d": [int(v) for v in tt.children_right],
            "v": [round(float(v[0][0]), 4) for v in tt.value]}

modelo = {
    "descriptores": NOMBRES,
    "lineal": {"coef": [float(c) for c in lin.coef_], "intercepto": float(lin.intercept_)},
    "rf": [exporta_arbol(t) for t in rf.estimators_],
    "metricas": met,
    "n_entrenamiento": int(len(Xtr)), "n_prueba": int(len(Xte)),
    "rangos": {n: [float(X[:, j].min()), float(X[:, j].max())] for j, n in enumerate(NOMBRES)},
}
with open("/home/claude/modelo.json", "w") as f:
    json.dump(modelo, f, separators=(",", ":"))

import os
print("tamano JSON MB:", round(os.path.getsize("/home/claude/modelo.json") / 1e6, 2))

for nombre, smi in [("paracetamol", "CC(=O)Nc1ccc(O)cc1"), ("cafeina", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"),
                    ("ibuprofeno", "CC(C)Cc1ccc(cc1)C(C)C(=O)O"), ("aspirina", "CC(=O)Oc1ccccc1C(=O)O")]:
    d = np.array([descriptores(smi)])
    print(nombre, "RF:", round(float(rf.predict(d)[0]), 2), "lineal:", round(float(lin.predict(d)[0]), 2))
