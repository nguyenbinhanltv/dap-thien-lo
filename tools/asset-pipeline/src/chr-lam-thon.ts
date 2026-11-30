// Lâm Thồn (hướng Tuyệt Thức Kiếm Tu, nhân vật gốc): dựng GLB thô `chr_lam_thon` từ model Tripo đã rig (bộ xương 78 xương kiểu v4).
//   pnpm --filter @dtl/asset-pipeline exec tsx src/chr-lam-thon.ts [--faces 24000]
// Nguồn: <DTL_ASSET_SOURCE>/3d/nhan-vat/chr_lam_thon/tripo/rig_v01.glb (multiview HD v3.1 từ ảnh Codex, ~37,7k tam giác).
// Làm gì: bỏ clip, hàn đỉnh, giảm lưới về ≤ faces (mặc định 24 000, trần `player_v4` 25 000) giữ skin/UV, ghi assets/build/raw/chr_lam_thon.glb.
// Sau đó: pnpm assets:optimize --only chr_lam_thon, pnpm assets:push. Clip: xem docs/handbook/chr-v4.md (clip v4 nam retarget qua chr-v4.ts, 3 clip riêng ở tripo/clips).
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { ROOT } from './config.js';

const arg = (k: string, d: string): string => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1]! : d;
};
const faces = Number(arg('faces', '24000'));
const srcRoot = process.env.DTL_ASSET_SOURCE ?? path.resolve(ROOT, '../dtl-asset-source');
const input = path.join(srcRoot, '3d/nhan-vat/chr_lam_thon/tripo/rig_v01.glb');
const out = path.join(ROOT, 'assets/build/raw/chr_lam_thon.glb');

await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(input);
for (const a of doc.getRoot().listAnimations()) a.dispose();
const count = (): number => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const before = count();
await doc.transform(weld());
if (before > faces) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: faces / before, error: 0.01, lockBorder: false }));
for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose(); // GLB thô không nén (optimize sẽ nén lại)
fs.mkdirSync(path.dirname(out), { recursive: true });
await io.write(out, doc);
console.log(`chr_lam_thon: ${before} → ${count()} tam giác, ${doc.getRoot().listSkins()[0]?.listJoints().length} xương → ${path.relative(ROOT, out)}`);
