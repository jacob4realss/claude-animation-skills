// Sculpts the people once and saves the meshes to assets/people (index.json + people.bin).
// render.mjs runs this by itself when the sculpt sources change; it takes a minute or two.
//   node tools/build_people.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const SOURCES = ['src/sdf.js', 'src/face.js', 'src/body.js', 'src/bodymesh.js'];
export function sourceHash() {
  const h = crypto.createHash('sha1');
  for (const f of SOURCES) h.update(fs.readFileSync(path.join(ROOT, f)));
  return h.digest('hex').slice(0, 16);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const M = await import(path.join(ROOT, 'src/bodymesh.js'));
  const T0 = Date.now();
  const step = (name, f) => { const t = Date.now(); f(); console.log(`  ${name} ${((Date.now() - t) / 1000).toFixed(1)} s`); };
  console.log('sculpting the people (once)');
  step('skin', () => { M.skinGeometry(['shirt', 'pants', 'shoes']); M.skinGeometry([]); });
  for (const g of ['shirt', 'pants', 'shoes', 'gloves', 'cowl']) step(g, () => M.garmentGeometry(g));
  step('hair, brows, lashes, teeth', () => { M.hairGeometry(); for (const s of [1, -1]) { M.browGeometry(s); M.lashGeometry(s, true); M.lashGeometry(s, false); } M.teeth(false); M.teeth(true); M.hoodGeometry(); });
  step('knight', () => { M.helmetGeometry(); for (const g of ['shirt', 'pants']) M.garmentGeometry(g, { plate: true }); });
  step('gun hand', () => { M.gunHandGeometry('skin'); M.gunHandGeometry('sleeve'); });
  const { index, bin } = M.packCache();
  const out = path.join(ROOT, 'assets/people');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'people.bin'), bin);
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ version: sourceHash(), geometries: index }));
  console.log(`wrote assets/people (${(bin.byteLength / 1e6).toFixed(1)} MB) in ${((Date.now() - T0) / 1000).toFixed(0)} s`);
}
