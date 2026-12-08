// Model người chơi Tripo (bộ xương 78 xương kiểu Tripo): dựng GLB thô cho `chr_kiem_tu_nam`, `chr_kiem_tu_nu`, `chr_lam_thon` từ file đã rig.
//   pnpm chr:build (model + thư viện clip, chr-build.ts) hoặc pnpm --filter @dtl/asset-pipeline exec tsx src/chr-tripo-model.ts [--only chr_kiem_tu_nam]
// Nguồn (<DTL_ASSET_SOURCE>/3d/nhan-vat/…/tripo/rig_lp.glb): chr_kiem_tu_nam (low-poly ~4,9k tam giác, sinh từ ảnh concept low-poly),
// chr_kiem_tu_nu (low-poly ~5k), chr_lam_thon (low-poly ~5k). 08/12 bỏ bản chi tiết (nam rig_v05, nữ rig_hd, Lâm Thồn rig_v02; file nguồn ở `<DTL_ASSET_SOURCE>/luu-tru/nhan-vat/`).
// Làm gì: bỏ clip, xoay về +Z (`bakeFacing`, cùng góc với chr-build.ts khi dựng thư viện clip), hàn đỉnh, giảm lưới về ≤ faces
// (mặc định 24 000, trần `player_v4` 25 000; bản low-poly không giảm) giữ skin/UV, ghi assets/build/raw/<id>.glb.
// Sau đó: pnpm assets:optimize --only <id>, pnpm assets:push. Clip: chr-build.ts (retarget từ rig nguồn clip chung `rig_v04.glb`). Xem docs/handbook/nhan-vat.md.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { ROOT } from './config.js';
import { TRIPO_FACE_DEG, bakeFacing, triCount } from './chr-tripo-facing.js';

export interface TripoModel {
  id: string;
  /** Đường dẫn file rig, tương đối `3d/nhan-vat`. */
  file: string;
  faces: number;
}
export const TRIPO_MODELS: TripoModel[] = [
  { id: 'chr_kiem_tu_nam', file: 'chr_kiem_tu_nam/tripo/rig_lp.glb', faces: 24000 },
  { id: 'chr_lam_thon', file: 'chr_lam_thon/tripo/rig_lp.glb', faces: 24000 },
  { id: 'chr_kiem_tu_nu', file: 'chr_kiem_tu_nu/tripo/rig_lp.glb', faces: 24000 },
];

export async function buildTripoModel(srcRoot: string, m: TripoModel, outDir: string): Promise<string> {
  await MeshoptDecoder.ready;
  await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(path.join(srcRoot, '3d/nhan-vat', m.file));
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  const before = triCount(doc);
  await doc.transform(weld());
  if (before > m.faces) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: m.faces / before, error: 0.01, lockBorder: false }));
  bakeFacing(doc, TRIPO_FACE_DEG);
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) n.setName('body');
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose(); // GLB thô không nén (optimize sẽ nén lại)
  fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, `${m.id}.glb`);
  await io.write(out, doc);
  return `${m.id}: ${before} → ${triCount(doc)} tam giác, ${doc.getRoot().listSkins()[0]?.listJoints().length} xương → ${path.relative(ROOT, out)}`;
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const oi = process.argv.indexOf('--only');
  const only = oi >= 0 ? process.argv[oi + 1] : undefined;
  const srcRoot = process.env.DTL_ASSET_SOURCE ?? path.resolve(ROOT, '../dtl-asset-source');
  for (const m of TRIPO_MODELS) if (!only || only === m.id) console.log(await buildTripoModel(srcRoot, m, path.join(ROOT, 'assets/build/raw')));
}
