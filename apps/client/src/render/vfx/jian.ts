import * as THREE from 'three/webgpu';
import { abs, color, float, max, min, mix, normalView, positionGeometry, smoothstep, step, uniform } from 'three/tsl';
import { markBloom } from '../post';
import { VFX_BLOOM_K } from '../materials/vfx';
import { invSmooth, safePow, type N } from './common';

/**
 * Thanh kiếm (jian) Thủy Mặc DÙNG CHUNG: bộ VFX Kiếm tu (`kiemFx.ts`) vẽ 340 phi kiếm instanced bằng nó, và kiếm CẦM TAY của nhân vật dùng cùng hình/vật liệu
 * (thay model GLB). Port `createJianGeometry` của demo "Donghua Cinematic VFX" (`lac-kiem-quyet-v3-thuymac.html`) + shader `materialize` (kiếm hiện dần từ chuôi tới mũi).
 *
 * Hệ tọa độ: mũi +Z (z = 1,42), chuôi -Z (cái đốc z = -0,82), thân lưỡi z từ -0,25; dài tổng ~2,24 đơn vị, rộng ~0,15. Tỉ lệ dùng `scale` của mesh/instance.
 *
 * Kiểu Thủy Mặc (bảng màu `isInk` của demo): thân mực `#262A29`, sống/viền bạc xám `#647470`, hộ thủ + chuôi + đốc kim tuyến nhạt `#B6A15A`, viền mực đậm mảnh ở rìa
 * lưỡi (nhìn nghiêng). Không dùng cộng sáng (biến mất trên nền giấy sáng): vật liệu đặc, bloom chọn lọc rất nhẹ.
 *
 * API cho kiếm cầm tay:
 *   const { mesh, setReveal } = createJianMesh();   // mesh: THREE.Mesh, gắn vào xương tay: mesh.position/rotation/scale tùy ý
 *   setReveal(0 → 1.2)                               // rút kiếm: lưỡi hiện từ chuôi tới mũi; ≥ 1,2 là hiện đủ, không viền sáng (mặc định 2)
 */

/** Hằng số hình học (đơn vị demo). */
export const JIAN = {
  tipZ: 1.42,
  pommelZ: -0.82,
  guardZ: -0.22,
  bladeStartZ: -0.25,
  /** Dài từ đốc tới mũi. */
  length: 1.42 + 0.82,
} as const;

/** Bảng màu Thủy Mặc của kiếm (khớp `THEMES.thuymac` của demo). */
export const INK_JIAN = {
  body: 0x262a29,
  silver: 0x647470,
  gold: 0xb6a15a,
  outline: 0x101413,
} as const;

/** Hình học thanh kiếm (soup tam giác phẳng, có pháp tuyến phẳng). Mỗi lần gọi trả hình mới; dùng `sharedJianGeometry()` nếu không cần bản riêng. */
export function jianGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  type V = [number, number, number];
  const tri = (a: V, b: V, c: V) => pos.push(...a, ...b, ...c);
  const quad = (a: V, b: V, c: V, d: V) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const bL: V = [-0.075, 0, -0.25],
    bR: V = [0.075, 0, -0.25],
    bT: V = [0, 0.022, -0.25],
    bB: V = [0, -0.022, -0.25];
  const mL: V = [-0.052, 0, 0.95],
    mR: V = [0.052, 0, 0.95],
    mT: V = [0, 0.015, 0.95],
    mB: V = [0, -0.015, 0.95];
  const tip: V = [0, 0, 1.42];
  quad(bL, bT, mT, mL);
  quad(bT, bR, mR, mT);
  quad(bR, bB, mB, mR);
  quad(bB, bL, mL, mB);
  tri(mL, mT, tip);
  tri(mT, mR, tip);
  tri(mR, mB, tip);
  tri(mB, mL, tip);
  // hộ thủ loe
  const gFL: V = [-0.19, 0, -0.22],
    gFR: V = [0.19, 0, -0.22],
    gBT: V = [0, 0.045, -0.33],
    gBB: V = [0, -0.045, -0.33],
    gFT: V = [0, 0.045, -0.22],
    gFB: V = [0, -0.045, -0.22];
  tri(gFL, gFT, gBT);
  tri(gFR, gBT, gFT);
  tri(gFL, gBB, gFB);
  tri(gFR, gFB, gBB);
  tri(gFL, gBT, gBB);
  tri(gFR, gBB, gBT);
  // chuôi + đốc
  const h1L: V = [-0.028, 0, -0.32],
    h1R: V = [0.028, 0, -0.32],
    h1T: V = [0, 0.028, -0.32],
    h1B: V = [0, -0.028, -0.32];
  const h2L: V = [-0.028, 0, -0.72],
    h2R: V = [0.028, 0, -0.72],
    h2T: V = [0, 0.028, -0.72],
    h2B: V = [0, -0.028, -0.72];
  const pom: V = [0, 0, -0.82];
  quad(h2L, h2T, h1T, h1L);
  quad(h2T, h2R, h1R, h1T);
  quad(h2R, h2B, h1B, h1R);
  quad(h2B, h2L, h1L, h1B);
  tri(h2L, pom, h2T);
  tri(h2T, pom, h2R);
  tri(h2R, pom, h2B);
  tri(h2B, pom, h2L);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Quy ước +Y (cho kiếm cầm tay): mũi +Y, tâm CHUÔI (chỗ nắm) ở Y = 0. Cùng hình với `jianGeometry` (xoay z→y rồi dịch +0,52).
 * Số đo theo trục Y: `len` tổng 2,24; `tip` 1,94; `pommel` -0,30; chuôi nắm từ `gripMin` -0,20 tới `gripMax` 0,20 (`grip` dài 0,4); `guard` (mặt trước hộ thủ) 0,30; `bladeStart` 0,27.
 */
export const JIAN_Y = {
  len: JIAN.length,
  tip: JIAN.tipZ + 0.52,
  pommel: JIAN.pommelZ + 0.52,
  gripMin: -0.72 + 0.52,
  gripMax: -0.32 + 0.52,
  grip: 0.4,
  guard: JIAN.guardZ + 0.52,
  bladeStart: JIAN.bladeStartZ + 0.52,
  /** Nửa bề rộng hộ thủ. */
  guardHalfWidth: 0.19,
} as const;

/** Hình học thanh kiếm theo quy ước +Y (mũi +Y, tâm chuôi Y = 0): bản mới mỗi lần gọi. Vật liệu `jianMaterial` dựng cho trục +Z: gắn mesh con xoay -90° quanh X nếu dùng. */
export function jianGeometryY(): THREE.BufferGeometry {
  const g = jianGeometry();
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.52, 0);
  g.computeVertexNormals();
  return g;
}

let shared: THREE.BufferGeometry | null = null;
/** Hình học dùng chung toàn phiên (đừng `dispose`). */
export function sharedJianGeometry(): THREE.BufferGeometry {
  return (shared ??= jianGeometry());
}

/**
 * Mọi tọa độ theo thân kiếm dùng `positionGeometry` (thuộc tính gốc), KHÔNG dùng `positionLocal`: với `InstancedMesh` three gán đè `positionLocal = instanceMatrix * positionLocal`
 * nên fragment nhận tọa độ THẾ GIỚI (xem `sigil.ts`). `positionGeometry` đúng cho cả mesh đơn lẫn instanced.
 */
/** Tọa độ dọc thân 0 (đốc) … 1 (mũi), dùng cho `reveal`. */
const along = (p: N) => p.z.sub(JIAN.pommelZ).div(JIAN.length);

export interface JianMaterialOpts {
  /** Nút vị trí trong hệ GỐC của jian (mũi +Z, đơn vị demo) khi hình học đã bị biến đổi (xoay/thu nhỏ); mặc định `positionGeometry` (không dùng `positionLocal`: bị instanceMatrix gán đè). */
  local?: N;
  /** Nút ngưỡng hiện dần theo thân (instanced: `instancedBufferAttribute`), mặc định hiện đủ. Điểm có `along > reveal` bị cắt; mép hiện sáng kim tuyến. */
  reveal?: N;
  /** Nút độ sáng nhân màu (mặc định 1). */
  glow?: N;
  /** Hệ số bloom (mặc định 0,25: nhẹ, nền giấy). */
  bloom?: number;
}

/**
 * Vật liệu kiếm Thủy Mặc: thân mực, sống/viền bạc xám (Fresnel + sống lưỡi), hộ thủ/chuôi/đốc kim tuyến nhạt, viền mực mảnh ở rìa. Đặc (không trong suốt) trừ phần chưa hiện
 * của `reveal`.
 */
export function jianMaterial(o: JianMaterialOpts = {}): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false, transparent: false });
  const P: N = o.local ?? positionGeometry;
  const a = along(P);
  const fres = safePow(float(1).sub(abs(normalView.z)), 2);
  // chiều ngang lưỡi quy về 0 (sống) … 1 (rìa), rộng giảm dần về mũi
  const wz = float(0.075).mul(float(1).sub(max(min(P.z.add(0.25).div(1.67), 1), 0).mul(0.8)));
  const edge = min(abs(P.x).div(wz.add(0.004)), 1);
  const ridge = float(1).sub(smoothstep(0.0, 0.4, edge)); // sống lưỡi sáng bạc
  const silver = max(ridge.mul(0.7), fres.mul(0.8));
  let col: N = mix(color(INK_JIAN.body), color(INK_JIAN.silver), min(silver, 1));
  // hộ thủ, chuôi, đốc: kim tuyến nhạt
  // kim tuyến chỉ ở điểm nhỏ: mép hộ thủ loe và đầu đốc (chuôi nắm giữ màu mực/bạc), không phủ cả chuôi
  const guardBand = step(P.z, float(JIAN.guardZ)).mul(step(float(-0.36), P.z));
  const pommelTip = step(P.z, float(JIAN.pommelZ + 0.07));
  const hilt = max(guardBand, pommelTip);
  col = mix(col, mix(color(INK_JIAN.gold), color(INK_JIAN.silver), 0.45).mul(0.85), hilt);
  // viền mực mảnh ở rìa nhìn nghiêng (sống lưỡi vẫn bạc)
  col = mix(col, color(INK_JIAN.outline), smoothstep(0.82, 0.97, fres).mul(float(1).sub(hilt)).mul(0.75));
  if (o.reveal) {
    // mép đang hiện: sáng kim tuyến; tắt hẳn khi đã hiện đủ (reveal ≥ 1,2)
    const front = invSmooth(0.14, 0, o.reveal.sub(a)).mul(float(1).sub(smoothstep(1.0, 1.2, o.reveal)));
    col = mix(col, color(INK_JIAN.gold).mul(1.15), front);
    m.opacityNode = step(a, o.reveal);
    m.alphaTest = 0.5;
    m.transparent = true;
  }
  m.colorNode = o.glow ? col.mul(o.glow) : col;
  m.name = 'jian-ink';
  markBloom(m, (o.bloom ?? 0.25) * VFX_BLOOM_K);
  return m;
}

/** Kiếm cầm tay / kiếm đơn: một mesh với vật liệu riêng (uniform `reveal`). Mũi +Z; gắn vào xương tay rồi chỉnh `mesh.position/rotation/scale`. */
export function createJianMesh(reveal = 2): { mesh: THREE.Mesh; setReveal(v: number): void; dispose(): void } {
  const u = uniform(reveal);
  const mat = jianMaterial({ reveal: u });
  const mesh = new THREE.Mesh(sharedJianGeometry(), mat);
  mesh.name = 'jian';
  mesh.frustumCulled = false;
  return {
    mesh,
    setReveal(v: number) {
      u.value = v;
    },
    dispose() {
      mat.dispose();
    },
  };
}
