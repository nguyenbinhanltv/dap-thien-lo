// Đổi model trang phục v4 rig Mixamo (65 xương `mixamorig:*`) sang bộ xương Tripo 78 xương của model gốc cùng giới, để dùng chung thư viện clip
// `anim_tripo_v4_<giới>` và toàn bộ engine (IK, kiếm, nhuộm…) mà không phải retarget clip.
//
// Vì sao chuyển trọng số thay vì retarget clip: hai bộ xương cùng đứng ở một tư thế A-pose, cùng kích thước (khác vài cm chỗ đặt khớp) và mesh
// Mixamo giữ nguyên vị trí đỉnh; chỉ cần gán lại JOINTS/WEIGHTS sang xương Tripo tương ứng và tính lại inverse bind từ tư thế nghỉ của bộ xương
// gốc. Tại tư thế nghỉ phép skin cho đúng đỉnh ban đầu (W · W⁻¹ = I), nên mesh không méo; khi chạy clip mọi thứ y hệt model gốc. Retarget clip sang
// Mixamo phải bù bind pose theo từng xương và vẫn không dùng được IK/pose chiêu (tên xương Tripo).
import { Accessor, Document, type Node as GNode } from '@gltf-transform/core';
import { type Rig, forward, inverseRigid } from './chr-v4-math.js';

export const MIXAMO_PREFIX = 'mixamorig:';

const FINGER: Record<string, string> = { Index: 'Index', Middle: 'Mid', Ring: 'Ring', Pinky: 'Pinky', Thumb: 'Thumb' };

/** Tên xương Mixamo (đã bỏ tiền tố) → tên xương Tripo nhận trọng số. Xương xoắn/chia sẻ của Tripo không nhận trọng số (mesh Mixamo không có). */
export function mixamoToTripo(name: string): string | null {
  const side = name.startsWith('Left') ? 'L' : name.startsWith('Right') ? 'R' : '';
  const base = side ? name.slice(side === 'L' ? 4 : 5) : name;
  const m = /^Hand(Index|Middle|Ring|Pinky|Thumb)([1-4])$/.exec(base);
  if (m) return `${side}_${FINGER[m[1]!]}${Math.min(3, +m[2]!)}`;
  switch (base) {
    case 'Hips':
      return 'Pelvis';
    case 'Spine':
      return 'Waist';
    case 'Spine1':
      return 'Spine01';
    case 'Spine2':
      return 'Spine02';
    case 'Neck':
      return 'NeckTwist01';
    case 'Head':
    case 'HeadTop_End':
      return 'Head';
    case 'Shoulder':
      return `${side}_Clavicle`;
    case 'Arm':
      return `${side}_Upperarm`;
    case 'ForeArm':
      return `${side}_Forearm`;
    case 'Hand':
      return `${side}_Hand`;
    case 'UpLeg':
      return `${side}_Thigh`;
    case 'Leg':
      return `${side}_Calf`;
    case 'Foot':
      return `${side}_Foot`;
    case 'ToeBase':
    case 'Toe_End':
      return `${side}_ToeBase`;
    default:
      return null;
  }
}

export const isMixamoDoc = (doc: Document): boolean => !!doc.getRoot().listSkins()[0]?.listJoints().some((j) => j.getName().startsWith(MIXAMO_PREFIX));

export interface MixamoReport {
  verts: number;
  /** Xương Mixamo có trọng số nhưng không ánh xạ được (phải rỗng). */
  unmapped: string[];
  /** Số đỉnh trọng số > 1e-3 vào mỗi xương Tripo (để soát vùng bị bỏ trống). */
  used: Record<string, number>;
}

/**
 * Thay skin Mixamo của `doc` bằng bộ xương `rig` (Tripo 78 xương của model gốc). Sửa tại chỗ: xóa cây xương Mixamo, thêm cây xương Tripo dưới
 * `Armature`, tính inverse bind từ tư thế nghỉ, ánh xạ JOINTS_0/WEIGHTS_0 (gộp trọng số trùng đích, giữ 4 lớn nhất, chuẩn hóa).
 */
export function convertMixamoToTripo(doc: Document, rig: Rig): MixamoReport {
  const root = doc.getRoot();
  const skin = root.listSkins()[0]!;
  const oldJoints = skin.listJoints();
  const oldNames = oldJoints.map((j) => j.getName().slice(MIXAMO_PREFIX.length));
  const target = rig.names;
  const tIndex = new Map(target.map((n, i) => [n, i]));
  const map = oldNames.map((n) => {
    const t = mixamoToTripo(n);
    return t === null ? -1 : (tIndex.get(t) ?? -1);
  });

  const meshNode = root.listNodes().find((n) => n.getSkin() === skin)!;
  const armature = (meshNode.getParentNode() as GNode | null) ?? null;
  const report: MixamoReport = { verts: 0, unmapped: [], used: {} };
  const unmapped = new Set<string>();
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const J = prim.getAttribute('JOINTS_0')!;
      const W = prim.getAttribute('WEIGHTS_0')!;
      const ja = J.getArray()!;
      const wa = W.getArray()!;
      const n = J.getCount();
      const nj = Uint8Array.from({ length: n * 4 }, () => 0);
      const nw = new Float32Array(n * 4);
      const wScale = wa instanceof Float32Array ? 1 : wa instanceof Uint16Array ? 65535 : 255;
      for (let v = 0; v < n; v++) {
        const acc = new Map<number, number>();
        for (let k = 0; k < 4; k++) {
          const w = wa[v * 4 + k]! / wScale;
          if (w <= 0) continue;
          const t = map[ja[v * 4 + k]!]!;
          if (t < 0) {
            unmapped.add(oldNames[ja[v * 4 + k]!]!);
            continue;
          }
          acc.set(t, (acc.get(t) ?? 0) + w);
        }
        const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const sum = top.reduce((s, x) => s + x[1], 0) || 1;
        top.forEach(([t, w], k) => {
          nj[v * 4 + k] = t;
          nw[v * 4 + k] = w / sum;
          if (w / sum > 1e-3) report.used[target[t]!] = (report.used[target[t]!] ?? 0) + 1;
        });
        if (!top.length) {
          nj[v * 4] = tIndex.get('Pelvis')!;
          nw[v * 4] = 1;
        }
      }
      const buf = J.getBuffer();
      const dead = [J, W];
      prim.setAttribute('JOINTS_0', doc.createAccessor().setArray(nj).setType('VEC4').setBuffer(buf));
      prim.setAttribute('WEIGHTS_0', doc.createAccessor().setArray(nw).setType('VEC4').setBuffer(buf));
      dead.forEach((a) => a.dispose());
      report.verts += n;
    }
  report.unmapped = [...unmapped];

  // Cây xương mới (tư thế nghỉ của model gốc) + inverse bind.
  const nodes: GNode[] = rig.names.map((name, i) => doc.createNode(name).setTranslation(rig.t[i]!).setRotation(rig.q[i]!));
  let top: GNode | null = null;
  rig.parent.forEach((p, i) => {
    if (p < 0) top = nodes[i]!;
    else nodes[p]!.addChild(nodes[i]!);
  });
  const parentOfOld = oldJoints[0]!.getParentNode() as GNode | null;
  for (const j of oldJoints) j.dispose();
  (armature ?? parentOfOld)?.addChild(top!);
  if (!armature && !parentOfOld) doc.getRoot().getDefaultScene()?.addChild(top!);
  const { Wq, Wp } = forward(rig, rig.q, rig.t);
  const ibm = new Float32Array(rig.names.length * 16);
  rig.names.forEach((_, i) => ibm.set(inverseRigid(Wq[i]!, Wp[i]!), i * 16));
  const ibmAcc: Accessor = doc.createAccessor().setArray(ibm).setType('MAT4').setBuffer(root.listBuffers()[0]!);
  for (const j of skin.listJoints()) skin.removeJoint(j);
  nodes.forEach((nd) => skin.addJoint(nd));
  skin.getInverseBindMatrices()?.dispose();
  skin.setInverseBindMatrices(ibmAcc);
  return report;
}
