// Model người chơi Tripo (bộ xương 78 xương kiểu v4): dựng GLB thô cho `chr_v4_nam`, `chr_v4_nam_lp`, `chr_lam_thon`, `chr_lam_thon_lp`, `chr_v4_nu_lp`, `chr_v4_nu` (nữ HD v3.1 02/12, thay rig v03) từ file đã rig.
//   pnpm --filter @dtl/asset-pipeline exec tsx src/chr-tripo-model.ts [--only chr_v4_nam]
// Nguồn (<DTL_ASSET_SOURCE>/3d/nhan-vat/…/tripo/): chr_v4_nam/rig_v05.glb (Kiếm tu nam, multiview HD v3.1 2K, ~29k tam giác),
// chr_v4_nam/rig_lp.glb (bản low-poly ~4,9k, sinh từ ảnh concept low-poly), chr_lam_thon/rig_v02.glb (Lâm Thồn ~28,8k), chr_lam_thon/rig_lp.glb (Lâm Thồn low-poly ~5k).
// Làm gì: bỏ clip, xoay về +Z (`bakeFacing`, cùng góc với chr-v4.ts khi dựng thư viện clip), hàn đỉnh, giảm lưới về ≤ faces
// (mặc định 24 000, trần `player_v4` 25 000; bản lp không giảm) giữ skin/UV, ghi assets/build/raw/<id>.glb.
// Sau đó: pnpm assets:optimize --only <id>, pnpm assets:push. Clip: chr-v4.ts (retarget từ rig v4 nam cũ). Xem docs/handbook/chr-v4.md.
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
  { id: 'chr_v4_nam', file: 'chr_v4_nam/tripo/rig_v05.glb', faces: 24000 },
  { id: 'chr_v4_nam_lp', file: 'chr_v4_nam/tripo/rig_lp.glb', faces: 24000 },
  { id: 'chr_lam_thon', file: 'chr_lam_thon/tripo/rig_v02.glb', faces: 24000 },
  { id: 'chr_lam_thon_lp', file: 'chr_lam_thon/tripo/rig_lp.glb', faces: 24000 },
  { id: 'chr_v4_nu_lp', file: 'chr_v4_nu/tripo/rig_lp.glb', faces: 24000 },
  { id: 'chr_v4_nu', file: 'chr_v4_nu/tripo/rig_hd.glb', faces: 24000 },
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
