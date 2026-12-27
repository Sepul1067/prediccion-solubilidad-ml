// Worker: genera coordenadas 3D a partir de un SMILES con OpenChemLib.
// Va en un worker para que el móvil no se quede congelado mientras calcula
// (una molécula grande puede tardar varios segundos).
import * as OCL from "./openchemlib.js";

let recursos = null;

// La librería necesita las tablas de torsiones de la CSD (archivo recortado:
// solo /resources/cod/*). Se cargan una vez y se reutilizan.
function preparaRecursos(){
  if(!recursos){
    recursos = fetch("./openchemlib-recursos.json")
      .then(r => { if(!r.ok) throw new Error("recursos HTTP " + r.status); return r.text(); })
      .then(t => OCL.Resources.register(t))
      .catch(e => { recursos = null; throw e; });
  }
  return recursos;
}

function extrae(mol){
  const na = mol.getAllAtoms(), nb = mol.getAllBonds();
  const el = new Int16Array(na), xyz = new Float32Array(na * 3);
  for(let i = 0; i < na; i++){
    el[i] = mol.getAtomicNo(i);
    xyz[i*3] = mol.getAtomX(i); xyz[i*3+1] = mol.getAtomY(i); xyz[i*3+2] = mol.getAtomZ(i);
  }
  const enl = new Int32Array(nb * 3);
  for(let b = 0; b < nb; b++){
    enl[b*3] = mol.getBondAtom(0, b);
    enl[b*3+1] = mol.getBondAtom(1, b);
    enl[b*3+2] = Math.max(1, Math.min(3, mol.getBondOrder(b) || 1));
  }
  return {el, xyz, enl};
}

self.onmessage = async (ev) => {
  const {id, smiles} = ev.data || {};
  try{
    await preparaRecursos();
    const mol = OCL.Molecule.fromSmiles(smiles);
    const gen = new OCL.ConformerGenerator(20250101);
    // Rellena las valencias con hidrógenos y busca un confórmero sin colisiones.
    const conf = gen.getOneConformerAsMolecule(mol);
    if(!conf) throw new Error("no se ha podido generar un confórmero");
    const geo = extrae(conf);
    self.postMessage({id, ok:true, geo}, [geo.el.buffer, geo.xyz.buffer, geo.enl.buffer]);
  }catch(e){
    self.postMessage({id, ok:false, error: (e && e.message) ? e.message : String(e)});
  }
};
