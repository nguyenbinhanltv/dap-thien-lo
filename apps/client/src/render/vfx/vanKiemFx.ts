import * as THREE from 'three/webgpu';
import { abs, atan, attribute, clamp, cos, dot, exp, float, max, min, mix, normalView, positionGeometry, positionViewDirection, pow, sin, smoothstep, step, texture, time, uniform, uv, vec2, vec3 } from 'three/tsl';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { longUyenTexture } from '../weapons/longUyen/materials';
import { DEFAULT_LONG_UYEN_STYLE, LONG_UYEN_STYLES, type LongUyenStyleKey } from '../weapons/longUyen/styles';
import { vnoise, type N } from './common';

/**
 * Vạn Kiếm Quy Tông (tối thượng Kiếm tu), port demo "Vạn Kiếm Quy Tông — Thủy Mặc Tiên Kiếm" (`v_n_ki_m_quy_t_ng_th_y_m_c_ti_n_ki_m_3d_vfx.html`, 02/12) sang TSL.
 * Năm giai đoạn của demo (13 s) NÉN về nhịp chiêu của game (`VK_T.end` = 3,2 s, cự kiếm chạm đất ở `VK_T.impact` = 1,67 s, khớp mốc va chạm của timeline `skl_van_kiem_quy_tong__kiem.json`: rung, hitstop, âm impact):
 *   1. Tụ Mặc Thành Kiếm: kiếm mọc từ sương mực lên thành trận sen xoáy trên không.
 *   2. Vạn Kiếm Quy Tâm: mọi mũi kiếm quay về vùng chiêu, trận đồ dưới đất nở ra.
 *   3. Mặc Vũ Oanh Tạc: kiếm rơi lệch nhịp, cắm xuống sân (1/5 cắm sát tâm).
 *   4. Cự Kiếm Thiên Giáng: ấn trời xoay, cự kiếm mực + vòng hào quang giáng xuống, hai vòm xung kích, rạn đất.
 *   5. Dư Chấn: kiếm bật tỏa ra rồi tan bay lên thành mực.
 * Khác demo: bỏ bù nhìn/sàn/núi/trời/HUD/bloom/Dạ Mặc của demo; CHU SA ĐỎ thay bằng kim tuyến (đỏ chỉ dành cho vạch cảnh báo của địch); kích thước co theo
 * bán kính chiêu 10 m (`VK_S`); 640 kiếm (demo 1.850). Chỉ là hình: sát thương/thời điểm do mô phỏng quyết định.
 *
 * Tám draw call khi đang chạy (đàn kiếm instanced, trận đồ đất, ấn trời, hai lớp cự kiếm, hào quang, hai vòm), 0 khi rảnh (ẩn hết). Một lượt chạy một lúc:
 * gọi `play` khi đang chạy thì bắt đầu lại ở tâm mới.
 */

/** Mốc thời gian (giây kể từ lúc gọi `play`). */
export const VK_T = {
  aim: 0.48,
  rain: 0.75,
  giantIn: 1.15,
  plunge: 1.5,
  impact: 1.67,
  end: 3.2,
} as const;
/** Tỉ lệ không gian so với demo (vùng mưa kiếm demo ~17,5 m → 10 m). */
export const VK_S = 0.57;
export const VK_SWORDS = 640;
/** Cỡ một thanh kiếm đàn (demo cao ~4,1 đơn vị). */
const SWORD_K = 0.62;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Bảng màu 4 phong cách đồng bộ với Âm Dương Long Uyên Kiếm (`thuymac`, `donghua` Ngân Long, `khackim` Khắc Kim, `uminh` U Minh).
const initS = LONG_UYEN_STYLES[DEFAULT_LONG_UYEN_STYLE];
const uVk = {
  yang: uniform(new THREE.Color(initS.bladeYang)),
  yin: uniform(new THREE.Color(initS.bladeYin)),
  rune: uniform(new THREE.Color(initS.bladeRune)),
  edge: uniform(new THREE.Color(initS.bladeEdge)),
  metal: uniform(new THREE.Color(initS.metal)),
  accent: uniform(new THREE.Color(initS.accent)),
  hilt: uniform(new THREE.Color(initS.hilt)),
  tassel: uniform(new THREE.Color(initS.tassel)),
  ripple: uniform(new THREE.Color(initS.ripple)),
  ring: uniform(new THREE.Color(initS.runeRing)),
  light: uniform(initS.light ? 1 : 0),
};
let vkStyleKey: LongUyenStyleKey = DEFAULT_LONG_UYEN_STYLE;

/** Đổi phong cách toàn bộ Vạn Kiếm Quy Tông và kiếm bay/cự kiếm dùng chung (`inkSwordColor`) theo 4 phong cách Long Uyên. */
export function setVanKiemStyle(key: LongUyenStyleKey): void {
  vkStyleKey = key;
  const s = LONG_UYEN_STYLES[key];
  uVk.yang.value.set(s.bladeYang);
  uVk.yin.value.set(s.bladeYin);
  uVk.rune.value.set(s.bladeRune);
  uVk.edge.value.set(s.bladeEdge);
  uVk.metal.value.set(s.metal);
  uVk.accent.value.set(s.accent);
  uVk.hilt.value.set(s.hilt);
  uVk.tassel.value.set(s.tassel);
  uVk.ripple.value.set(s.ripple);
  uVk.ring.value.set(s.runeRing);
  uVk.light.value = s.light ? 1 : 0;
}
export const getVanKiemStyle = (): LongUyenStyleKey => vkStyleKey;

/** Vật liệu Standard tắt đèn (an toàn trên pass MRT của WebGL2, tránh lỗi `MeshBasicNodeMaterial`). */
function vkMat(transparent = true, depthWrite = false): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ transparent, depthWrite, side: THREE.DoubleSide, fog: false });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  if (transparent) m.forceSinglePass = true;
  return m;
}

/** Trộn nhân alpha sẵn (vòng #28): vẽ đồng thời lớp mực nền + lõi sáng cộng HDR trong 1 draw call cho cả 4 phong cách. */
function vkPremul(): THREE.MeshStandardNodeMaterial {
  const m = vkMat(true, false);
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return m;
}
const VK_HDR = vec3(FX_MAX_HDR);
const VK_ADD_CAP = vec3(FX_MAX_HDR * 0.5);
const VK_INK = vec3(0.03, 0.035, 0.04);
/** Lũy thừa an toàn WGSL/GLSL: tránh `pow(0, e)` hoặc số âm sinh NaN làm nổ bloom HalfFloat. */
const safePow = (x: N, e: N | number): N => pow(max(x, float(1e-5)), e);
/** `smoothstep` đảo chiều an toàn WGSL (luôn giữ `lo < hi` tránh UB trên WebGPU). */
const invSmooth = (hi: number | N, lo: number | N, x: N): N => float(1).sub(smoothstep(lo, hi, x));
/** Nén tiệm cận đỉnh sáng HDR giữ bão hòa sắc độ 4 phong cách thay vì cắt bệt trắng cứng ở trần `FX_MAX_HDR`. */
const softCapHDR = (col: N, knee = 1.55, slope = 0.34): N => {
  const k = float(knee);
  const peak = max(max(col.x, col.y), col.z);
  const excess = max(peak.sub(k), float(0));
  const softPeak = min(peak, k).add(excess.div(float(1).add(excess.mul(slope))));
  const scale = softPeak.div(max(peak, float(1e-5)));
  return min(col.mul(scale), VK_HDR);
};

/**
 * Thanh Âm Dương Long Uyên Kiếm bản instanced (vòng #23) dùng chung cho Vạn Kiếm Quy Tông và toàn bộ phi kiếm/cự kiếm của Kiếm tu:
 * mũi +Y (y = 3,18), chuôi xuống tới -0,92, tua lụa tới -1,55. Thuộc tính `aPart`:
 *   0 lưỡi Âm Dương 6 cạnh vát (uv.x 0..0,5 = nửa Dương, 0,5..1 = nửa Âm),
 *   1 hộ thủ vành tròn mây rồng + cổ ngậm lưỡi,
 *   2 chuôi quấn + rồng cuộn + vành đốc,
 *   3 đĩa thái cực (hộ thủ + đốc, uv 0..1 lấy mẫu atlas Thái Cực),
 *   4 tua lụa (lắc trong shader).
 */
export function vanKiemSwordGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const uvs: number[] = [];
  const part: number[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: number[], ub: number[], uc: number[], p: number) => {
    const n = ab.subVectors(b, a).cross(ac.subVectors(c, a)).normalize();
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    norm.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    uvs.push(ua[0]!, ua[1]!, ub[0]!, ub[1]!, uc[0]!, uc[1]!);
    part.push(p, p, p);
  };
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, p: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => {
    tri(a, b, c, [u0, v0], [u1, v0], [u1, v1], p);
    tri(a, c, d, [u0, v0], [u1, v1], [u0, v1], p);
  };
  // 1. Lưỡi Âm Dương vát sống giữa: mặt trước & sau đều có u = 0 ở mép trái (-X, Dương), 0,5 ở sống giữa, 1 ở mép phải (+X, Âm)
  const segs = [
    { y: 0.08, w: 0.105, t: 0.036 },
    { y: 0.75, w: 0.095, t: 0.033 },
    { y: 1.75, w: 0.088, t: 0.029 },
    { y: 2.55, w: 0.082, t: 0.025 },
    { y: 2.86, w: 0.05, t: 0.017 },
  ];
  for (let i = 0; i < segs.length - 1; i++) {
    const s0 = segs[i]!;
    const s1 = segs[i + 1]!;
    const v0 = s0.y / 3.18;
    const v1 = s1.y / 3.18;
    const aL = V(-s0.w, s0.y, 0), aR = V(s0.w, s0.y, 0), aF = V(0, s0.y, s0.t), aB = V(0, s0.y, -s0.t);
    const bL = V(-s1.w, s1.y, 0), bR = V(s1.w, s1.y, 0), bF = V(0, s1.y, s1.t), bB = V(0, s1.y, -s1.t);
    quad(aL, aF, bF, bL, 0, 0, 0.5, v0, v1);
    quad(aF, aR, bR, bF, 0, 0.5, 1, v0, v1);
    quad(aR, aB, bB, bR, 0, 1, 0.5, v0, v1);
    quad(aB, aL, bL, bB, 0, 0.5, 0, v0, v1);
  }
  const ls = segs[segs.length - 1]!;
  const tL = V(-ls.w, ls.y, 0), tR = V(ls.w, ls.y, 0), tF = V(0, ls.y, ls.t), tB = V(0, ls.y, -ls.t), tip = V(0, 3.18, 0);
  tri(tL, tF, tip, [0, 0.9], [0.5, 0.9], [0.5, 1], 0);
  tri(tF, tR, tip, [0.5, 0.9], [1, 0.9], [0.5, 1], 0);
  tri(tR, tB, tip, [1, 0.9], [0.5, 0.9], [0.5, 1], 0);
  tri(tB, tL, tip, [0.5, 0.9], [0, 0.9], [0.5, 1], 0);

  // 2. Hộ thủ Long Uyên: vành tròn chạm nổi + 6 cánh mây rồng ôm vành + cổ ngậm lưỡi (aPart = 1)
  const addRing = (cy: number, rIn: number, rOut: number, halfZ: number, seg: number, p: number) => {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      // Cánh mây gợn sóng quanh vành ngoài (6 thùy mây rồng)
      const w0 = rOut * (1 + 0.16 * Math.abs(Math.sin(a0 * 3)));
      const w1 = rOut * (1 + 0.16 * Math.abs(Math.sin(a1 * 3)));
      const i0F = V(c0 * rIn, cy + s0 * rIn, halfZ), i1F = V(c1 * rIn, cy + s1 * rIn, halfZ);
      const o0F = V(c0 * w0, cy + s0 * w0, halfZ * 0.72), o1F = V(c1 * w1, cy + s1 * w1, halfZ * 0.72);
      const i0B = V(c0 * rIn, cy + s0 * rIn, -halfZ), i1B = V(c1 * rIn, cy + s1 * rIn, -halfZ);
      const o0B = V(c0 * w0, cy + s0 * w0, -halfZ * 0.72), o1B = V(c1 * w1, cy + s1 * w1, -halfZ * 0.72);
      quad(i0F, o0F, o1F, i1F, p);
      quad(o0B, i0B, i1B, o1B, p);
      quad(o0F, o0B, o1B, o1F, p);
    }
  };
  addRing(0, 0.165, 0.275, 0.056, 16, 1);
  // Cổ ngậm lưỡi (ricasso) nối từ hộ thủ lên gốc lưỡi
  quad(V(-0.13, 0.12, 0.046), V(0.13, 0.12, 0.046), V(0.11, 0.28, 0.038), V(-0.11, 0.28, 0.038), 1);
  quad(V(0.13, 0.12, -0.046), V(-0.13, 0.12, -0.046), V(-0.11, 0.28, -0.038), V(0.11, 0.28, -0.038), 1);

  // 3. Đĩa Thái Cực mặt cầu nhẹ ở hộ thủ & đốc (aPart = 3, uv 0..1 lấy mẫu trực tiếp atlas Thái Cực)
  const addDisc = (cy: number, r: number, z: number, seg: number) => {
    for (const sgn of [1, -1]) {
      const c = V(0, cy, z * sgn);
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2;
        const a1 = ((i + 1) / seg) * Math.PI * 2;
        const p0 = V(Math.cos(a0) * r, cy + Math.sin(a0) * r, z * 0.65 * sgn);
        const p1 = V(Math.cos(a1) * r, cy + Math.sin(a1) * r, z * 0.65 * sgn);
        const u0 = [Math.cos(a0) * 0.5 + 0.5, Math.sin(a0) * 0.5 + 0.5];
        const u1 = [Math.cos(a1) * 0.5 + 0.5, Math.sin(a1) * 0.5 + 0.5];
        if (sgn > 0) tri(p0, p1, c, u0, u1, [0.5, 0.5], 3);
        else tri(p1, p0, c, u1, u0, [0.5, 0.5], 3);
      }
    }
  };
  addDisc(0, 0.172, 0.068, 12);
  addDisc(-0.8, 0.095, 0.046, 10);

  // 4. Chuôi quấn + rồng cuộn nổi quanh chuôi + vành đốc vương miện (aPart = 2)
  const rings = [
    { y: -0.18, r: 0.056 },
    { y: -0.32, r: 0.072 }, // vòng cuộn rồng 1
    { y: -0.44, r: 0.052 },
    { y: -0.56, r: 0.068 }, // vòng cuộn rồng 2
    { y: -0.68, r: 0.05 },
    { y: -0.78, r: 0.054 },
  ];
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i]!;
    const r1 = rings[i + 1]!;
    for (let s = 0; s < 6; s++) {
      const a0 = (s / 6) * Math.PI * 2;
      const a1 = ((s + 1) / 6) * Math.PI * 2;
      quad(
        V(Math.cos(a0) * r0.r, r0.y, Math.sin(a0) * r0.r),
        V(Math.cos(a0) * r1.r, r1.y, Math.sin(a0) * r1.r),
        V(Math.cos(a1) * r1.r, r1.y, Math.sin(a1) * r1.r),
        V(Math.cos(a1) * r0.r, r0.y, Math.sin(a1) * r0.r),
        2,
      );
    }
  }
  addRing(-0.8, 0.092, 0.145, 0.04, 10, 1);

  // 5. Tua lụa (lắc trong shader, aPart = 4)
  for (let i = 0; i < 4; i++) {
    const v0 = i / 4;
    const v1 = (i + 1) / 4;
    const y0 = -0.92 - v0 * 0.63;
    const y1 = -0.92 - v1 * 0.63;
    const w0 = 0.036 * (1 - v0 * 0.55);
    const w1 = 0.036 * (1 - v1 * 0.55);
    const a = V(-w0, y0, 0), b = V(w0, y0, 0), c = V(w1, y1, 0), d = V(-w1, y1, 0);
    quad(a, b, c, d, 4, 0, 1, v0, v1);
    quad(b, a, d, c, 4, 0, 1, v0, v1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Thanh cổ kiếm của Vạn Kiếm DÙNG CHUNG cho mọi phi kiếm/cự kiếm của bộ Kiếm tu (`kiemFx.ts`), đặt theo hệ của `jian.ts`: mũi +Z (z = `JIAN.tipZ` 1,42),
 * đốc ở -0,82 (`JIAN.pommelZ`), tua lụa thõng tới ~-1,16. Co đều `VK_JIAN_K` (dài đốc→mũi 4,10 → 2,24) nên kịch bản cũ giữ nguyên cỡ/ngưỡng materialize.
 */
export const VK_JIAN_K = 2.24 / 4.1;
const VK_JIAN_DZ = -0.82 + 0.92 * VK_JIAN_K;
export function vanKiemJianGeometry(): THREE.BufferGeometry {
  const g = vanKiemSwordGeometry();
  g.scale(VK_JIAN_K, VK_JIAN_K, VK_JIAN_K);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, VK_JIAN_DZ);
  g.computeBoundingSphere();
  return g;
}

let auraSwordGeo: THREE.BufferGeometry | null = null;
/**
 * Lưới Âm Dương Long Uyên Kiếm chuẩn hóa dài ~1 dọc +Z (mũi ở +Z) cho hào quang cảnh giới (`realmAura.ts`, vòng #33):
 * tái dùng hình chạm rồng + hộ thủ mây rồng + tua lụa của `vanKiemSwordGeometry`, bỏ `aPart`, gắn `index` tuần tự khớp `FxBatch`
 * và trải UV `v` từ chuôi (0) tới mũi (1) để shader `crystal` phát sáng dần về mũi theo viền phong cách.
 */
export function longUyenAuraSwordGeometry(): THREE.BufferGeometry {
  if (auraSwordGeo) return auraSwordGeo;
  const g = vanKiemSwordGeometry();
  g.deleteAttribute('aPart');
  g.rotateX(Math.PI / 2);
  const scale = 1 / 4.35;
  g.scale(scale, scale, scale);
  g.translate(0, 0, 1.05 * scale);
  const posAttr = g.getAttribute('position');
  const uvAttr = g.getAttribute('uv');
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const z = posAttr.getZ(i);
    if (z < lo) lo = z;
    if (z > hi) hi = z;
  }
  const span = Math.max(1e-6, hi - lo);
  for (let i = 0; i < posAttr.count; i++) uvAttr.setY(i, Math.min(1, Math.max(0, (posAttr.getZ(i) - lo) / span)));
  uvAttr.needsUpdate = true;
  g.setIndex(Array.from({ length: posAttr.count }, (_, i) => i));
  g.computeBoundingSphere();
  auraSwordGeo = g;
  return g;
}
/** Tọa độ dọc/ngang thân theo đơn vị demo (+Y) từ hình hệ +Z của `vanKiemJianGeometry`. */
export const vkJianAxes = (lp: N): { along: N; across: N } => ({ along: lp.z.sub(VK_JIAN_DZ).div(VK_JIAN_K), across: lp.x.div(VK_JIAN_K) });

/**
 * Màu kiếm Âm Dương Long Uyên cho toàn bộ phi kiếm / cự kiếm (đồng bộ 4 phong cách `setVanKiemStyle` + atlas 512²):
 *   - lưỡi (`aPart = 0`): chia nửa Dương / nửa Âm sắc nét, phù văn cổ triện dọc sống, ấn Thái Cực tròn giữa lưỡi, viền sáng cạnh lưỡi;
 *   - hộ thủ (`aPart = 1`): kim loại rồng chạm nổi + viền fresnel ánh điểm nhấn;
 *   - chuôi + rồng cuộn (`aPart = 2`): ngấn dây da tối xen cuộn kim loại rồng;
 *   - đĩa Thái Cực (`aPart = 3`): lấy mẫu trực tiếp hình Thái Cực xoay + vành kim kép từ `longUyenTexture()`;
 *   - tua lụa (`aPart = 4`): chuyển sắc thân tua → điểm nhấn.
 */
export function inkSwordColor(along: N, across: N): N {
  const atlas = longUyenTexture();
  const part = attribute('aPart', 'float') as N;
  const u = uv() as N;
  const light = float(uVk.light);
  const key = max(dot(normalView, vec3(0.42, 0.78, 0.46).normalize()), 0).toVar();
  const fres = safePow(float(1).sub(abs(normalView.dot(positionViewDirection)).clamp(0, 1)), 2.2).toVar() as N;

  // Lưỡi Âm Dương: side ∈ [-1, 1] từ u.x (0 = mép Dương, 0,5 = sống giữa, 1 = mép Âm)
  const side = u.x.mul(2).sub(1).toVar();
  const flow = vnoise(vec2(along.mul(2.8).sub(time.mul(1.8)), across.mul(12))).toVar() as N;
  const yinSide = smoothstep(-0.08, 0.08, side.add(flow.sub(0.5).mul(0.08))).toVar();
  const yang = mix(vec3(uVk.yang).mul(0.86), vec3(uVk.yang).mul(mix(1.32, 1.06, light)), flow.mul(0.4).add(fres.mul(0.45)));
  const yin = mix(vec3(uVk.yin), vec3(uVk.yin).add(vec3(0.14, 0.15, 0.17)), flow.mul(0.3).add(fres.mul(0.4)));
  const runeBand = float(1).sub(smoothstep(0, 0.46, abs(side.sub(0.12))));
  const rune = texture(atlas, vec2(clamp(side.sub(0.12).mul(1.8).add(0.5), 0, 1), u.y.mul(8))).r;
  const pulse = sin(time.mul(2.8).sub(along.mul(3.2))).mul(0.22).add(0.88);
  const withRune = mix(mix(yang, yin, yinSide), vec3(uVk.rune).mul(mix(1.5, 1.12, light)).mul(pulse), rune.mul(runeBand).mul(0.9)).toVar();
  // Ấn Thái Cực giữa lưỡi
  const emX = side.mul(1.55).toVar();
  const emY = u.y.sub(0.48).mul(26.0).toVar();
  const emMask = float(1).sub(smoothstep(0.85, 1.0, vec2(emX, emY).length()));
  const emT = texture(atlas, clamp(vec2(emX, emY).mul(0.5).add(0.5), 0.01, 0.99)).toVar();
  const emC = mix(mix(vec3(uVk.yang), vec3(uVk.yin), emT.g), vec3(uVk.rune), emT.b);
  const bladeBase = mix(withRune, emC, emMask.mul(0.88)).mul(key.mul(0.32).add(0.76));
  const edgeGlint = vec3(uVk.edge).mul(smoothstep(0.7, 0.98, abs(side)).mul(mix(0.65, 0.22, light)));
  const blade = mix(bladeBase.add(edgeGlint), vec3(uVk.yin), smoothstep(0.88, 0.99, abs(side)).mul(light).mul(0.7));

  // Hộ thủ mây rồng + chuôi quấn rồng
  const guard = vec3(uVk.metal)
    .mul(key.mul(0.72).add(0.42))
    .add(vec3(uVk.accent).mul(fres.mul(mix(0.7, 0.35, light))));
  const bands = smoothstep(0.35, 0.72, sin(along.mul(26)).mul(0.5).add(0.5));
  const hilt = mix(vec3(uVk.hilt), vec3(uVk.metal), bands.mul(0.78)).mul(key.mul(0.65).add(0.45));

  // Đĩa Thái Cực xoay ở hộ thủ & đốc
  const disc = u.mul(2).sub(1).toVar();
  const ang = time.mul(0.9).toVar();
  const ca = cos(ang);
  const sa = sin(ang);
  const rotP = vec2(disc.x.mul(ca).sub(disc.y.mul(sa)), disc.x.mul(sa).add(disc.y.mul(ca)));
  const tj = texture(atlas, clamp(rotP.mul(0.5).add(0.5), 0.01, 0.99)).toVar();
  const seal = mix(mix(vec3(0.95, 0.93, 0.88), vec3(0.03, 0.035, 0.04), tj.g), vec3(uVk.rune).mul(mix(1.35, 1.05, light)), tj.b);

  // Tua lụa
  const tassel = mix(vec3(uVk.tassel), vec3(uVk.accent), smoothstep(0.25, 0.95, u.y));

  let col = blade as N;
  col = mix(col, guard, step(0.5, part));
  col = mix(col, hilt, step(1.5, part));
  col = mix(col, seal, step(2.5, part));
  col = mix(col, tassel, step(3.5, part));
  return col;
}

/** Lắc tua lụa (aPart = 4) quanh vị trí gốc `lp`; `along` theo đơn vị demo, `k` cỡ hình so với demo; `zUp` = hình hệ +Z (lắc theo x, y) thay vì hệ +Y (x, z). */
export function tasselSway(lp: N, along: N, k: number, zUp: boolean): N {
  const part = attribute('aPart', 'float') as N;
  const sway = smoothstep(0, 1, (uv() as N).y).mul(step(3.5, part));
  const ph = time.mul(7.5).add(along.mul(4));
  const a = sin(ph).mul(0.095 * k);
  const b = cos(ph.mul(0.85)).mul(0.075 * k);
  return lp.add((zUp ? vec3(a, b, 0) : vec3(a, 0, b)).mul(sway));
}

/** Vật liệu kiếm Long Uyên của đàn kiếm & cự kiếm Vạn Kiếm (vòng #36): ngưng tụ / tan biến bằng nhiễu mực 2 tầng + viền cháy theo 4 phong cách. */
function inkSwordMaterial(opacity: N): THREE.MeshStandardNodeMaterial {
  const m = vkMat(true, true);
  const part = attribute('aPart', 'float') as N;
  const lp = positionGeometry as N;
  const u = uv() as N;
  const op = (opacity as N).clamp(0, 1).toVar();
  m.positionNode = tasselSway(lp, lp.y, 1, false);
  // Trường nhiễu mực 2 tầng chảy dọc thân kiếm: khi op 0→1→0, kiếm ngưng tụ từ sương mực và tan từ mũi/mép trước thành khói mực kèm viền cháy 4 style
  const along01 = lp.y.add(1.55).div(4.73).clamp(0, 1);
  const n1 = vnoise(vec2(lp.y.mul(2.1).sub(time.mul(1.8)), lp.x.add(lp.z).mul(5.5)));
  const n2 = vnoise(vec2(lp.y.mul(6.2).sub(time.mul(3.4)), lp.x.sub(lp.z).mul(11.0)));
  const field = n1.mul(0.55).add(n2.mul(0.25)).add(float(1).sub(along01).mul(0.2)).toVar();
  const th = float(1).sub(op).mul(1.12).toVar();
  const active = invSmooth(0.99, 0.78, op).mul(smoothstep(0.01, 0.14, op)).toVar();
  const alive = smoothstep(th.sub(0.08), th.add(0.08), field).toVar();
  const burn = invSmooth(0.18, 0.0, abs(field.sub(th))).mul(active).toVar();
  const isLight = float(uVk.light);
  const burnCol = mix(vec3(uVk.rune).mul(1.9), vec3(uVk.edge).mul(1.25), isLight);
  const inkEdge = mix(vec3(uVk.yin), burnCol, smoothstep(0.06, 0.2, field.sub(th).add(0.12)));
  const baseCol = inkSwordColor(lp.y, lp.x);
  m.colorNode = softCapHDR(mix(baseCol, inkEdge, burn.mul(0.9)).add(burnCol.mul(burn.mul(burn).mul(0.65))));
  const tasselFade = float(1).sub(smoothstep(0.7, 1, u.y).mul(0.65).mul(step(3.5, part)));
  const alpha = mix(alive, float(1), smoothstep(0.94, 1.0, op)).mul(smoothstep(0, 0.06, op)).mul(tasselFade);
  m.opacityNode = alpha.clamp(0, 1);
  markBloom(m, 0.55 * VFX_BLOOM_K);
  return m;
}

/** Trận đồ dưới đất (vòng #28 + #53): bát quái kiếm trận + ấn Thái Cực xoay ở tâm + rạn đất phân nhánh lúc cự kiếm chạm, trộn 2 lớp mực nền + sáng HDR cho đủ 4 phong cách. */
const VK_GROUND_R = 11.5;
function groundMaterial(u: { arr: N; scale: N; crack: N }): THREE.MeshStandardNodeMaterial {
  const m = vkPremul();
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -2;
  const atlas = longUyenTexture();
  const p = (positionGeometry as N).xy;
  const r = p.length().toVar();
  const ang = atan(p.y, p.x);
  const sr = r.div(max(u.scale, 0.05)).div(VK_S).toVar();
  const c1 = invSmooth(0.14, 0, abs(sr.sub(4.2))).toVar();
  const c2 = invSmooth(0.16, 0, abs(sr.sub(10.5)));
  const c3 = invSmooth(0.2, 0, abs(sr.sub(17.5)));
  const oct = invSmooth(0.06, 0, abs(cos(ang.mul(4).add(time.mul(0.55))).mul(10.5).sub(sr))).mul(step(sr, 17.5));
  const ticks = smoothstep(0.85, 0.98, sin(ang.mul(24).sub(time.mul(1.4)))).mul(invSmooth(0.45, 0, abs(sr.sub(14))));
  // Ấn Thái Cực xoay ở tâm trận đồ (sr < 3,9), lấy mẫu trực tiếp từ atlas 512² của Long Uyên
  const tjP = p.div(max(u.scale, 0.05).mul(VK_S * 3.9)).toVar();
  const tjAng = time.mul(1.15).toVar();
  const cT = cos(tjAng);
  const sT = sin(tjAng);
  const rotP = vec2(tjP.x.mul(cT).sub(tjP.y.mul(sT)), tjP.x.mul(sT).add(tjP.y.mul(cT)));
  const tj = texture(atlas, clamp(rotP.mul(0.5).add(0.5), 0.01, 0.99)).toVar();
  const inDisc = float(1).sub(smoothstep(0.92, 1.0, tjP.length())).toVar();
  const tjYin = inDisc.mul(tj.g).mul(u.arr).toVar();
  const tjYang = inDisc.mul(float(1).sub(tj.g)).mul(u.arr).toVar();
  const tjRim = inDisc.mul(tj.b).mul(u.arr).toVar();

  const sigil = c1.add(c2).add(c3).add(oct.mul(0.7)).add(ticks.mul(0.85)).add(tjRim).clamp(0, 1).mul(u.arr).toVar();
  const n = vnoise(p.div(VK_S).mul(0.85)) as N;
  const n2 = vnoise(p.div(VK_S).mul(2.15).add(vec2(7.3, 4.1))) as N;
  const jag = sin(ang.mul(9).add(n.mul(4.2)));
  const subJag = sin(ang.mul(18).sub(n2.mul(5.2)));
  const rr = r.div(VK_S);
  const mainCrack = invSmooth(0.13, 0, abs(jag)).mul(float(1).sub(smoothstep(1, 21, rr)));
  const subCrack = invSmooth(0.08, 0, abs(subJag)).mul(float(1).sub(smoothstep(2.5, 14.5, rr))).mul(0.65);
  const crack = mainCrack.add(subCrack).clamp(0, 1).toVar();
  const crater = float(1).sub(smoothstep(0, 5.5, rr)).mul(0.85).toVar();
  const ck = crack.add(crater).clamp(0, 1).mul(u.crack).toVar();
  const edge = float(1).sub(smoothstep(VK_GROUND_R - 1.2, VK_GROUND_R, r)).toVar();

  const isLight = float(uVk.light);
  // Thủy Mặc: mực + giấy tuyên + sợi kim tuyến cộng sáng trên vòng trong, vành thái cực và khe rạn
  const lA = max(max(sigil, ck), inDisc.mul(u.arr).mul(0.82)).mul(edge).mul(0.9).toVar();
  const sigColL = mix(vec3(uVk.ripple), vec3(uVk.ring), clamp(c1.mul(0.85).add(tjRim), 0, 1));
  const discColL = mix(vec3(0.94, 0.92, 0.86), vec3(uVk.yin), tj.g);
  const baseL = mix(sigColL, discColL, inDisc.mul(0.85));
  const crColL = mix(vec3(uVk.yin), vec3(uVk.accent), crater.mul(0.55));
  const lC = mix(baseL, crColL, ck.div(max(ck.add(sigil).add(inDisc.mul(u.arr)), 0.001)))
    .mul(lA)
    .add(min(vec3(uVk.ring).mul(clamp(c1.add(tjRim).mul(u.arr).add(crack.mul(u.crack).mul(0.88)), 0, 1).mul(edge).mul(0.95)), VK_ADD_CAP));
  // Ngân Long / Khắc Kim / U Minh: lớp bóng mực nền + vòng năng lượng, Thái Cực dương và rạn đất cộng HDR
  const dA = clamp(tjYin.mul(0.85).add(sigil.mul(0.45)).add(ck.mul(0.68)), 0, 0.9).mul(edge).toVar();
  const dAdd = vec3(uVk.ripple)
    .mul(sigil.mul(0.95).add(tjYang.mul(0.85)))
    .add(vec3(uVk.ring).mul(c1.mul(u.arr).add(tjRim).mul(1.15)))
    .add(vec3(uVk.accent).mul(crack.mul(0.92).add(crater.mul(0.6)).mul(u.crack)))
    .mul(edge);
  const dC = VK_INK.mul(dA).add(min(dAdd, VK_ADD_CAP));
  m.colorNode = softCapHDR(mix(dC, lC, isLight));
  m.opacityNode = clamp(mix(dA, lA, isLight), 0, 1);
  markBloom(m, 0.45 * VFX_BLOOM_K);
  return m;
}

/** Ấn trời 32 tia trên đỉnh xoáy (vòng #28 + #53): trộn 2 lớp mực nền + lõi & vòng phù văn cộng HDR cho đủ 4 phong cách. */
function skySealMaterial(op: N): THREE.MeshStandardNodeMaterial {
  const m = vkPremul();
  const p = (uv() as N).mul(2).sub(1);
  const r = p.length().toVar();
  const ang = atan(p.y, p.x);
  const shimmer = vnoise(vec2(ang.mul(6), r.mul(6).sub(time.mul(2.5)))).mul(0.28).add(0.82);
  const rays = smoothstep(0.86, 0.99, abs(cos(ang.mul(16)))).mul(float(1).sub(smoothstep(0.7, 0.96, r))).toVar();
  const ring = invSmooth(0.03, 0, abs(r.sub(0.88))).add(invSmooth(0.025, 0, abs(r.sub(0.48)))).toVar();
  const core = exp(r.mul(-3.6)).toVar();
  const mask = rays.mul(0.9).add(ring).add(core).clamp(0, 1).mul(float(1).sub(smoothstep(0.92, 1, r))).mul(op).toVar();
  const isLight = float(uVk.light);
  const lC = mix(vec3(uVk.ripple), vec3(uVk.ring), ring.mul(0.85).add(core.mul(0.55)).clamp(0, 1))
    .mul(mask)
    .add(min(vec3(uVk.edge).mul(core.add(ring.mul(0.7)).mul(op).mul(0.85)), VK_ADD_CAP));
  const dA = mask.mul(0.42);
  const dAdd = mix(vec3(uVk.ripple), vec3(uVk.ring), ring.add(core).clamp(0, 1)).mul(mask.mul(shimmer).mul(1.35));
  const dC = VK_INK.mul(dA).add(min(dAdd, VK_ADD_CAP));
  m.colorNode = softCapHDR(mix(dC, lC, isLight));
  m.opacityNode = clamp(mix(dA, mask, isLight), 0, 1);
  markBloom(m, 0.52 * VFX_BLOOM_K);
  return m;
}

/** Vòng hào quang quanh chuôi cự kiếm (vòng #28 + #53 + #56): trộn 2 lớp cọ mực + cung năng lượng xoay cộng HDR. */
function haloMaterial(op: N): THREE.MeshStandardNodeMaterial {
  const m = vkPremul();
  const p = (uv() as N).mul(2).sub(1);
  const r = p.length().toVar();
  const ang = atan(p.y, p.x);
  const brush = invSmooth(0.14, 0, abs(r.sub(0.72).add(sin(ang.mul(3).add(time.mul(3))).mul(0.04)))).toVar();
  const inner = invSmooth(0.05, 0, abs(r.sub(0.45))).mul(0.75).toVar();
  const arc = invSmooth(0.06, 0, abs(r.sub(0.86))).mul(smoothstep(0.3, 0.9, sin(ang.mul(6).sub(time.mul(2.5))))).toVar();
  const mask = brush.add(inner).add(arc).clamp(0, 1).mul(step(r, 1)).mul(op).toVar();
  const isLight = float(uVk.light);
  const lC = mix(vec3(uVk.ripple), vec3(uVk.accent), arc.mul(0.9))
    .mul(mask)
    .add(min(vec3(uVk.accent).mul(arc.add(inner.mul(0.5)).mul(op).mul(0.9)), VK_ADD_CAP));
  const dA = mask.mul(0.45);
  const dAdd = mix(vec3(uVk.ripple), vec3(uVk.accent), arc.add(inner.mul(0.5)).clamp(0, 1)).mul(mask.mul(1.35));
  const dC = VK_INK.mul(dA).add(min(dAdd, VK_ADD_CAP));
  m.colorNode = softCapHDR(mix(dC, lC, isLight));
  m.opacityNode = clamp(mix(dA, mask, isLight), 0, 1);
  markBloom(m, 0.5 * VFX_BLOOM_K);
  return m;
}

/** Vòm xung kích 2 lớp (vòng #28 + #53): viền fresnel xé gợn bằng nhiễu + làm mềm tiếp đất + trộn mực nền / sáng HDR theo 4 phong cách. */
function domeMaterial(accent: boolean, op: N): THREE.MeshStandardNodeMaterial {
  const m = vkPremul();
  const u = uv() as N;
  const nz = vnoise(vec2(u.x.mul(14), u.y.mul(8).sub(time.mul(3.5)))).mul(0.32).add(0.78);
  const fres = safePow(float(1).sub(abs(normalView.dot(positionViewDirection)).clamp(0, 1)), 2.2).toVar() as N;
  // làm mềm chân tiếp xúc mặt đất (u.y = 0 ở vành đáy bán cầu) tránh đường cắt cứng trên sân
  const groundSoft = smoothstep(0.0, 0.14, u.y);
  const a = fres.mul(0.85).add(0.12).mul(nz).mul(groundSoft).mul(op).toVar();
  const c = accent ? vec3(uVk.accent) : vec3(uVk.ripple);
  const isLight = float(uVk.light);
  const lC = c.mul(a).add(min(vec3(uVk.ring).mul(fres.mul(fres).mul(groundSoft).mul(op).mul(0.8)), VK_ADD_CAP));
  const dA = a.mul(0.35);
  const dC = VK_INK.mul(dA).add(min(mix(c, vec3(uVk.edge), fres.mul(0.45)).mul(a.mul(1.35)), VK_ADD_CAP));
  m.colorNode = softCapHDR(mix(dC, lC, isLight));
  m.opacityNode = clamp(mix(dA, a, isLight), 0, 1);
  markBloom(m, 0.45 * VFX_BLOOM_K);
  return m;
}

const rnd = (i: number, k: number) => Math.abs((Math.sin(i * k) * 43758.5453) % 1);

export class VanKiemFx {
  readonly group = new THREE.Group();
  private swarm: THREE.InstancedMesh;
  private ground: THREE.Mesh;
  private skySeal: THREE.Mesh;
  private giant = new THREE.Group();
  private halo: THREE.Mesh;
  private domes: THREE.Mesh[];
  private u = {
    sword: uniform(1),
    giant: uniform(0),
    halo: uniform(0),
    arr: uniform(0),
    scale: uniform(1),
    crack: uniform(0),
    seal: uniform(0),
    dome0: uniform(0),
    dome1: uniform(0),
  };
  /** [u, góc, trễ rơi, bán kính đích, góc đích, cỡ] mỗi kiếm. */
  private data = new Float32Array(VK_SWORDS * 6);
  private age = -1;
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private onImpact: (() => void) | null = null;
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const geo = vanKiemSwordGeometry();
    this.swarm = new THREE.InstancedMesh(geo, inkSwordMaterial(this.u.sword), VK_SWORDS);
    this.swarm.frustumCulled = false;
    this.swarm.name = 'vankiem-swarm';
    this.swarm.renderOrder = 2;

    const gGeo = new THREE.CircleGeometry(VK_GROUND_R, 96);
    // Đĩa giữ trong mặt xy (shader đọc positionGeometry.xy), lật nằm bằng mesh.
    this.ground = new THREE.Mesh(gGeo, groundMaterial({ arr: this.u.arr, scale: this.u.scale, crack: this.u.crack }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.renderOrder = -1;
    this.ground.name = 'vankiem-ground';

    this.skySeal = new THREE.Mesh(new THREE.PlaneGeometry(38 * VK_S, 38 * VK_S), skySealMaterial(this.u.seal));
    this.skySeal.rotation.x = Math.PI / 2;
    this.skySeal.name = 'vankiem-seal';

    const gMat = inkSwordMaterial(this.u.giant);
    const core = new THREE.Mesh(geo, gMat);
    core.rotation.x = Math.PI;
    core.scale.set(6.8 * VK_S, 7.2 * VK_S, 6.8 * VK_S);
    core.position.y = 22.8 * VK_S;
    const layer = new THREE.Mesh(geo, gMat);
    layer.rotation.set(Math.PI, Math.PI * 0.5, 0);
    layer.scale.setScalar(5.2 * VK_S);
    layer.position.y = 22.8 * VK_S;
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(16 * VK_S, 16 * VK_S), haloMaterial(this.u.halo));
    this.halo.position.y = 24 * VK_S;
    this.giant.add(core, layer, this.halo);
    this.giant.name = 'vankiem-giant';

    const half = new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    this.domes = [
      new THREE.Mesh(half, domeMaterial(true, this.u.dome0)),
      new THREE.Mesh(half, domeMaterial(false, this.u.dome1)),
    ];
    this.group.add(this.ground, this.swarm, this.skySeal, this.giant, ...this.domes);
    this.group.name = 'vankiem';

    for (let i = 0; i < VK_SWORDS; i++) {
      const r1 = rnd(i, 12.9898);
      const r2 = rnd(i, 78.233);
      const r3 = rnd(i, 39.425);
      const direct = i % 5 === 0;
      const o = i * 6;
      this.data[o] = i / VK_SWORDS;
      this.data[o + 1] = r1 * Math.PI * 2;
      this.data[o + 2] = r3 * 0.6;
      this.data[o + 3] = (direct ? 0.35 + r2 * 2.1 : 2.6 + Math.sqrt(r2) * 16.5) * VK_S;
      this.data[o + 4] = r2 * Math.PI * 2;
      this.data[o + 5] = (0.82 + r3 * 0.58) * SWORD_K;
    }
    this.group.visible = false;
  }

  /** Bắt đầu một lượt ở tâm vùng chiêu (chân mục tiêu). `onImpact` gọi đúng lúc cự kiếm chạm đất. */
  play(x: number, y: number, z: number, onImpact?: () => void): void {
    this.cx = x;
    this.cy = y;
    this.cz = z;
    this.age = 0;
    this.onImpact = onImpact ?? null;
    this.group.visible = true;
    this.ground.position.set(x, y + 0.04, z);
    this.skySeal.position.set(x, y + 33 * VK_S, z);
    for (const d of this.domes) d.position.set(x, y, z);
    this.update(0);
  }

  get active(): boolean {
    return this.age >= 0;
  }

  /** Bước thời gian (giây trình diễn). */
  update(dt: number): void {
    if (this.age < 0) return;
    this.age += dt;
    const t = this.age;
    if (t >= VK_T.end) {
      this.stop();
      return;
    }
    const U = this.u;
    const { cx, cy, cz } = this;
    // trận đồ đất + rạn
    U.arr.value = sstep(0.4, 0.68, t) * (1 - sstep(2.4, 3.0, t));
    U.scale.value = lerp(0.2, 1, sstep(0.4, 0.75, t));
    U.crack.value = sstep(VK_T.impact, VK_T.impact + 0.08, t) * (1 - sstep(2.3, VK_T.end, t));
    // ấn trời
    U.seal.value = 0.75 * sstep(0.95, 1.15, t) * (1 - sstep(1.67, 2.1, t));
    this.skySeal.rotation.z = t * 2.4;
    // cự kiếm: thêm nhịp nén lực 80 ms ngay trước cú giáng (1,42→1,50 s): nhấc nhẹ + hào quang xoay gắt & sáng rực
    if (t >= VK_T.giantIn && t <= VK_T.end) {
      this.giant.visible = true;
      const hold = sstep(VK_T.plunge - 0.08, VK_T.plunge, t) * (t < VK_T.plunge ? 1 : 0);
      this.halo.rotation.z = t * 6.5 + hold * 1.4;
      if (t < VK_T.plunge) {
        const k = (t - VK_T.giantIn) / (VK_T.plunge - VK_T.giantIn);
        this.giant.position.set(cx, cy + (lerp(36, 26, sstep(0, 1, k)) + hold * 1.05) * VK_S, cz);
        U.giant.value = sstep(0, 0.4, k);
        U.halo.value = sstep(0, 0.5, k) * (0.9 + hold * 0.35);
      } else {
        const k = clamp01((t - VK_T.plunge) / (VK_T.impact - VK_T.plunge));
        this.giant.position.set(cx, cy + lerp(27.05, -1.2, k * k) * VK_S, cz);
        const fade = 1 - sstep(2.3, 2.95, t);
        U.giant.value = fade;
        U.halo.value = fade * 0.85;
      }
    } else this.giant.visible = false;
    if (t >= VK_T.impact && this.onImpact) {
      const f = this.onImpact;
      this.onImpact = null;
      f();
    }
    // vòm xung kích
    const dk = clamp01((t - VK_T.impact) / 0.85);
    const domeOn = t >= VK_T.impact && dk < 1;
    this.domes[0]!.visible = this.domes[1]!.visible = domeOn;
    if (domeOn) {
      this.domes[0]!.scale.setScalar((1 + dk * 29) * VK_S);
      this.domes[1]!.scale.setScalar((0.8 + dk * 22) * VK_S);
      U.dome0.value = (1 - dk) * 0.55;
      U.dome1.value = (1 - dk) * 0.5;
    }
    // đàn kiếm: ngưng tụ từ sương mực ở đầu pha 1, tan sạch bằng noise dissolve ở cuối pha 5
    const condense = sstep(0, 0.28, t);
    const dissolve = sstep(2.38, 3.16, t);
    U.sword.value = condense * (1 - dissolve);
    const spin = 2.5;
    for (let i = 0; i < VK_SWORDS; i++) {
      const o = i * 6;
      const u = this.data[o]!;
      const ang = this.data[o + 1]!;
      const delay = this.data[o + 2]!;
      const tR = this.data[o + 3]!;
      const tA = this.data[o + 4]!;
      const sc = this.data[o + 5]! * (1 - dissolve * 0.55);
      const ring = Math.floor(u * 5);
      const skyR = (8 + ring * 4.4 + Math.sin(ang * 8) * 2.2) * VK_S;
      const skyA = ang + t * (0.42 - ring * 0.04) * spin;
      const skyX = Math.cos(skyA) * skyR;
      const skyY = (18 + ring * 3) * VK_S + Math.sin(t * 6 + i) * 0.2;
      const skyZ = Math.sin(skyA) * skyR;
      const gX = Math.cos(tA) * tR;
      const gZ = Math.sin(tA) * tR;
      const gY = tR < 1.3 ? 1.0 : 0.2;
      if (t < VK_T.aim) {
        const rise = sstep(0, 0.34, t - u * 0.12);
        this.p.set(skyX * lerp(1.35, 1, rise), lerp(1.2, skyY, rise), skyZ * lerp(1.35, 1, rise));
        this.d.set(-Math.sin(skyA) * 0.25, 1, Math.cos(skyA) * 0.25).normalize();
      } else if (t < VK_T.rain) {
        const k = sstep(VK_T.aim, VK_T.rain - 0.05, t);
        this.p.set(skyX, skyY, skyZ);
        this.s.set(-Math.sin(skyA) * 0.25, 1, Math.cos(skyA) * 0.25).normalize();
        this.d.set(gX - skyX, gY - skyY, gZ - skyZ).normalize();
        this.d.lerpVectors(this.s, this.d, k).normalize();
      } else if (t < VK_T.impact) {
        const dropT = t - (VK_T.rain + delay);
        this.d.set(gX - skyX, gY - skyY, gZ - skyZ).normalize();
        if (dropT < 0) this.p.set(skyX, skyY, skyZ);
        else {
          const k = clamp01(dropT / 0.12);
          const e = k * k;
          this.p.set(lerp(skyX, gX, e), lerp(skyY, gY, e), lerp(skyZ, gZ, e));
          if (k >= 1 && dropT < 0.3) {
            this.d.x += Math.sin(dropT * 130 + i) * 0.055 * (1 - dropT / 0.3);
            this.d.normalize();
          }
        }
      } else {
        const blast = sstep(VK_T.impact, VK_T.impact + 0.12, t);
        const outR = Math.max(5.8 * VK_S, tR * 1.28);
        const rise = sstep(2.2, VK_T.end, t) * (10 + u * 18) * VK_S;
        this.p.set(lerp(gX, Math.cos(tA) * outR, blast), lerp(gY, 0.2, blast) + rise, lerp(gZ, Math.sin(tA) * outR, blast));
        this.d.set(Math.cos(tA) * 0.32, -1, Math.sin(tA) * 0.32).normalize();
      }
      this.p.x += cx;
      this.p.y += cy;
      this.p.z += cz;
      this.q.setFromUnitVectors(this.up, this.d);
      this.s.setScalar(sc);
      this.m.compose(this.p, this.q, this.s);
      this.swarm.setMatrixAt(i, this.m);
    }
    this.swarm.instanceMatrix.needsUpdate = true;
  }

  /** Dừng và ẩn (đổi room, hết lượt). */
  stop(): void {
    this.age = -1;
    this.onImpact = null;
    this.group.visible = false;
  }

  /** Số draw call đang vẽ (đo/kiểm thử). */
  draws(): number {
    if (!this.group.visible) return 0;
    let n = 0;
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.visible) {
        let v: THREE.Object3D | null = o;
        while (v && v !== this.group) {
          if (!v.visible) return;
          v = v.parent;
        }
        n++;
      }
    });
    return n;
  }
}
