// Chạy sbx_prop_prep.py cho vật Sandbox v2 trong sbx_props.json: GLB Tripo gốc (DTL_ASSET_SOURCE/3d/prop/<asset>/tripo/raw_v01.glb)
// → GLB đã tách cụm + chỉnh tỉ lệ (DTL_ASSET_SOURCE/3d/prop/<asset>/prep/prep_v01.glb), đầu vào của import.source trong meta.json.
//   node tools/blender/sbx_props_prep.mjs [<asset>...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findAssetSource, findBlender, runBlender } from './find-blender.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const table = JSON.parse(fs.readFileSync(path.join(here, 'sbx_props.json'), 'utf8'));
const only = new Set(process.argv.slice(2));
const src = findAssetSource(root);
const blender = findBlender();
if (!src || !blender) {
  console.error('[sbx-prep] thiếu DTL_ASSET_SOURCE hoặc Blender');
  process.exit(1);
}
let bad = 0;
for (const p of table.props) {
  if (only.size && !only.has(p.asset)) continue;
  const dir = path.join(src, '3d', 'prop', p.asset);
  const raw = path.join(dir, 'tripo', 'raw_v01.glb');
  if (!fs.existsSync(raw)) {
    console.warn(`[sbx-prep] bỏ qua ${p.asset}: thiếu ${raw}`);
    continue;
  }
  const out = path.join(dir, 'prep', 'prep_v01.glb');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const spec = JSON.stringify({ ...p.spec, name: p.asset });
  const code = runBlender(blender, path.join(here, 'sbx_prop_prep.py'), [raw, out, spec]);
  if (code !== 0) bad++;
}
process.exit(bad ? 1 : 0);
