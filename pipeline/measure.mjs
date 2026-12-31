// node measure.mjs <modelsDir>: where the wheels, lamps, tail and tips of each car are, for data.js
import { NodeIO, getBounds } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs'; import path from 'path';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), f = (a) => a.map((v) => +v.toFixed(2)).join(',');
for (const n of fs.readdirSync(process.argv[2]).filter((x) => x.endsWith('.glb') && !/lod|words|heli/.test(x))) {
  const d = await io.read(path.join(process.argv[2], n)), sc = d.getRoot().listScenes()[0], b = getBounds(sc); console.log(`\n${n} min ${f(b.min)} max ${f(b.max)}`);
  for (const w of d.getRoot().listNodes()) { if (/^wheel_[fr]l$/.test(w.getName())) { const c = getBounds(w); console.log('  ', w.getName(), f(c.min.map((v, i) => (v + c.max[i]) / 2)), 'r', ((c.max[1] - c.min[1]) / 2).toFixed(2)); } }
  for (const w of d.getRoot().listNodes()) { const m = w.getMesh(); if (!m) continue; const mt = m.listPrimitives().map((p) => p.getMaterial()?.getName()).join('|'); if (/light|red_gl|exhaust|badge|manufact|engine/i.test(mt + w.getName())) { const c = getBounds(w); console.log('  ', mt.slice(0, 40), f(c.min), '..', f(c.max)); } }
}
