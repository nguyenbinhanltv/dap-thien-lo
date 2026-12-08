// Model Tripo dựng 01/12 (Kiếm tu nam, Lâm Thồn, bản low-poly) nhìn theo +X khi bind (rig nguồn clip chung `rig_v04.glb` nhìn theo +Z như quy ước game).
// `bakeFacing` xoay xương gốc quanh Y (quay + dịch) để cả model lẫn khung thế giới của rig quay về +Z: lưới skin giữ nguyên
// (ma trận bind nghịch đảo không đổi), nhờ đó retarget thế giới của chr-build.ts dùng nguyên.
import type { Document } from '@gltf-transform/core';
import { type Q, type V, qmul, qnorm, qrot } from './chr-math.js';

/** Góc xoay Y để model Tripo mới (nhìn +X) nhìn +Z. */
export const TRIPO_FACE_DEG = -90;

/** Quaternion quay quanh Y một góc `deg` (độ). */
export const yawQ = (deg: number): Q => [0, Math.sin((deg * Math.PI) / 360), 0, Math.cos((deg * Math.PI) / 360)];

/** Xoay mọi xương gốc của skin (xương không có cha trong skin) quanh Y `deg` độ. */
export function bakeFacing(doc: Document, deg: number): void {
  if (!deg) return;
  const skin = doc.getRoot().listSkins()[0];
  if (!skin) throw new Error('bakeFacing: không có skin');
  const joints = new Set(skin.listJoints());
  const q = yawQ(deg);
  for (const j of joints) {
    if (joints.has(j.getParentNode() as never)) continue;
    j.setRotation(qnorm(qmul(q, j.getRotation() as Q)));
    j.setTranslation(qrot(q, j.getTranslation() as V));
  }
}

/** Số tam giác của mọi mesh trong tài liệu. */
export function triCount(doc: Document): number {
  return doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
}
