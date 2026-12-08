// Kiếm cầm tay + vỏ kiếm THỦ TỤC (Thủy Mặc), dựng bằng Three.js: không còn GLB. Quy ước model kiếm (`swordModel.ts`): mũi +Y, cạnh lưỡi dọc X, pháp tuyến mặt lưỡi dọc Z,
// đốc ở Y = 0, mét thật (kiếm dài ~0,95 m).
//
// Hình (jian thẳng hai lưỡi): lưỡi dẹt có sống nổi, cắt ngang 12 đỉnh tô màu theo đỉnh: sống giấy sáng #F0EADF → thân loang #A5AAA1 → xám lục #647470 → viền mực #262A29 mảnh
// ở rìa; hộ thủ kim tuyến có khối vát, cổ hộ thủ ôm gốc lưỡi, chuôi quấn mực (đai xen kẽ), đốc kim tuyến + tua xám lục. Một BufferGeometry gộp, màu theo đỉnh,
// vật liệu Basic dùng chung ⇒ 1 draw call cho kiếm, 1 cho vỏ. Không dùng đỏ/cam.
//
// Biến thể theo bậc (`swordStyleOf`): bậc 0–4 chỉnh nhẹ bề rộng lưỡi, độ dài, cỡ hộ thủ, thêm hạt đốc; dạng cuối (+10, hậu tố `_cuoi`) sáng viền kim tuyến mảnh dọc lưỡi.
import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { markBloom } from '../../render/post';
import { VFX_BLOOM_K } from '../../render/materials/vfx';
import type { BladeInfo, SwordTemplate } from './swordModel';

export const INK = { ink: 0x262a29, ink2: 0x3b403e, grey: 0x647470, wash: 0xa5aaa1, paper: 0xf0eadf, gold: 0xb6a15a, goldLight: 0xd2c27c, goldDark: 0x8a7a42 } as const;

/** Độ dài gốc (m) của kiếm chuẩn: heroModels.ts thu mesh theo độ dài này (không theo độ dài từng bậc) để bậc cao dài hơn thật. */
export const SWORD_BASE_LEN = 0.95;

export interface SwordStyle {
  /** Bậc 0..4 (mốc: Thiết 0 … Tinh Khuyết 4). */
  rank: number;
  /** Dạng cuối +10. */
  final: boolean;
}

const RANK_OF: Record<string, number> = {
  prop_kiem_thiet: 0,
  prop_kiem_thanh_phong: 1,
  prop_kiem_han_quang: 2,
  prop_kiem_han_giao: 2,
  prop_kiem_tram_ta: 3,
  prop_kiem_liet_mach: 3,
  prop_kiem_kinh_quang: 4,
  prop_kiem_tinh_khuyet: 4,
};

/** Kiểu kiếm theo id model (`swordModelOf`): bậc theo bảng, id lạ → bậc 1; hậu tố `_cuoi` = dạng cuối. */
export function swordStyleOf(id?: string): SwordStyle {
  const final = !!id && id.endsWith('_cuoi');
  const base = id && final ? id.slice(0, -'_cuoi'.length) : id;
  return { rank: (base ? RANK_OF[base] : undefined) ?? 1, final };
}

type V3 = [number, number, number];

class Mesher {
  pos: number[] = [];
  col: number[] = [];
  private c = new THREE.Color();
  vert(p: V3, hex: number): void {
    this.pos.push(p[0], p[1], p[2]);
    this.c.setHex(hex);
    this.col.push(this.c.r, this.c.g, this.c.b);
  }
  tri(a: V3, ca: number, b: V3, cb: number, c: V3, cc: number): void {
    this.vert(a, ca);
    this.vert(b, cb);
    this.vert(c, cc);
  }
  /** Nối hai vòng đỉnh cùng số đỉnh (mặt hai phía, không cần thứ tự cuốn). */
  band(r0: { p: V3; c: number }[], r1: { p: V3; c: number }[]): void {
    const n = r0.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.tri(r0[i]!.p, r0[i]!.c, r0[j]!.p, r0[j]!.c, r1[i]!.p, r1[i]!.c);
      this.tri(r0[j]!.p, r0[j]!.c, r1[j]!.p, r1[j]!.c, r1[i]!.p, r1[i]!.c);
    }
  }
  fan(ring: { p: V3; c: number }[], apex: V3, ca: number): void {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.tri(ring[i]!.p, ring[i]!.c, ring[j]!.p, ring[j]!.c, apex, ca);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

interface Ring {
  /** Tâm vòng. */
  c: V3;
  /** Hai nửa trục (vectơ) của vòng. */
  a: V3;
  b: V3;
  color: number;
  /** Màu riêng theo đỉnh (thay `color`). */
  shade?: (k: number) => number;
}

const N = 8;
function ringPts(r: Ring): { p: V3; c: number }[] {
  const out: { p: V3; c: number }[] = [];
  for (let k = 0; k < N; k++) {
    const t = (k / N) * Math.PI * 2;
    const ca = Math.cos(t);
    const sa = Math.sin(t);
    out.push({
      p: [r.c[0] + ca * r.a[0] + sa * r.b[0], r.c[1] + ca * r.a[1] + sa * r.b[1], r.c[2] + ca * r.a[2] + sa * r.b[2]],
      c: r.shade ? r.shade(k) : r.color,
    });
  }
  return out;
}

/** Dựng khối từ các vòng liên tiếp; đóng hai đầu bằng nắp phẳng (nón về tâm). */
function loft(m: Mesher, rings: Ring[], capStart = true, capEnd = true): void {
  const pts = rings.map(ringPts);
  for (let i = 0; i + 1 < pts.length; i++) m.band(pts[i]!, pts[i + 1]!);
  if (capStart) m.fan(pts[0]!, rings[0]!.c, rings[0]!.color);
  if (capEnd) m.fan(pts[pts.length - 1]!, rings[rings.length - 1]!.c, rings[rings.length - 1]!.color);
}

/** Vòng theo trục Y (cắt ngang chuôi/đốc): nửa trục X = rx, Z = rz. */
const ringY = (y: number, rx: number, rz: number, color: number, x = 0, z = 0, shade?: Ring['shade']): Ring => ({ c: [x, y, z], a: [rx, 0, 0], b: [0, 0, rz], color, shade });

// Mặt cắt ngang lưỡi: (vị trí ngang theo nửa rộng, độ dày theo nửa dày, màu). Mặt trên rồi mặt dưới; sống ở giữa.
function bladeSection(w: number, t: number, colors: { ridge: number; wash: number; grey: number; edge: number }): { p: V3; c: number }[] {
  const top: [number, number, number][] = [
    [1, 0, colors.edge],
    [0.8, 0.35, colors.grey],
    [0.45, 0.7, colors.wash],
    [0, 1, colors.ridge],
    [-0.45, 0.7, colors.wash],
    [-0.8, 0.35, colors.grey],
    [-1, 0, colors.edge],
  ];
  const bottom: [number, number, number][] = [
    [-0.8, -0.35, colors.grey],
    [-0.45, -0.7, colors.wash],
    [0, -1, colors.ridge],
    [0.45, -0.7, colors.wash],
    [0.8, -0.35, colors.grey],
  ];
  return [...top, ...bottom].map(([u, v, c]) => ({ p: [u * w, 0, v * t] as V3, c }));
}

function buildSword(style: SwordStyle): { geo: THREE.BufferGeometry; info: BladeInfo; len: number } {
  const { rank, final } = style;
  const m = new Mesher();
  const lenK = 0.96 + 0.02 * rank;
  const widK = 0.9 + 0.045 * rank;
  const len = SWORD_BASE_LEN * lenK;
  const gripBottom = 0.03;
  const gripTop = 0.205;
  const guardY = 0.222;
  const collarTop = 0.256;
  const bladeBase = guardY;
  const w0 = 0.022 * widK;
  const t0 = 0.0058;

  // Lưỡi: các trạm cắt ngang thu hẹp về mũi; trạm gốc nằm trong cổ hộ thủ.
  const colors = {
    ridge: INK.paper,
    wash: final ? INK.goldLight : INK.wash,
    grey: final ? INK.gold : INK.grey,
    edge: INK.ink,
  };
  const stations: [number, number, number][] = [
    [bladeBase, w0, t0],
    [bladeBase + (len - bladeBase) * 0.5, w0 * 0.88, t0 * 0.95],
    [bladeBase + (len - bladeBase) * 0.86, w0 * 0.62, t0 * 0.8],
  ];
  const sections = stations.map(([y, w, t]) => bladeSection(w, t, colors).map((v) => ({ p: [v.p[0], y, v.p[2]] as V3, c: v.c })));
  for (let i = 0; i + 1 < sections.length; i++) m.band(sections[i]!, sections[i + 1]!);
  m.fan(sections[sections.length - 1]!, [0, len, 0], INK.paper);

  // Hộ thủ: khối ngang kim tuyến, hai đầu vát nhỏ và cong lên; cổ hộ thủ ôm gốc lưỡi.
  const hw = (0.075 + 0.006 * rank) * 1;
  const gh = 0.013;
  const gz = 0.017;
  const lift = rank >= 3 ? 0.014 : 0.008;
  const guard = (x: number, ry: number, rz: number, dy: number, color: number): Ring => ({ c: [x, guardY + dy, 0], a: [0, ry, 0], b: [0, 0, rz], color });
  loft(m, [
    guard(-hw, 0.004, 0.006, lift, INK.goldDark),
    guard(-hw * 0.8, 0.008, 0.011, lift * 0.55, INK.gold),
    guard(-hw * 0.4, gh * 0.9, gz * 0.95, lift * 0.12, INK.gold),
    guard(0, gh, gz, 0, INK.goldLight),
    guard(hw * 0.4, gh * 0.9, gz * 0.95, lift * 0.12, INK.gold),
    guard(hw * 0.8, 0.008, 0.011, lift * 0.55, INK.gold),
    guard(hw, 0.004, 0.006, lift, INK.goldDark),
  ]);
  loft(m, [
    ringY(guardY - 0.012, 0.021, 0.0125, INK.goldDark),
    ringY(guardY + 0.004, 0.026, 0.0135, INK.gold),
    ringY(collarTop - 0.01, 0.024, 0.0125, INK.goldLight),
    ringY(collarTop, 0.017, 0.009, INK.gold),
  ]);

  // Chuôi quấn mực: đai tối/nhạt xen kẽ, mỗi đai hai vòng cùng màu, gờ nhỏ giữa các đai.
  const wraps: Ring[] = [];
  const bands = 7;
  const span = (gripTop - gripBottom) / bands;
  for (let i = 0; i < bands; i++) {
    const y = gripBottom + i * span;
    const col = i % 2 === 0 ? INK.ink : INK.ink2;
    wraps.push(ringY(y + span * 0.12, 0.0128, 0.0105, col), ringY(y + span * 0.88, 0.0128, 0.0105, col));
  }
  loft(m, wraps);

  // Đốc kim tuyến + hạt (bậc ≥ 2) + tua xám lục.
  loft(m, [
    ringY(0, 0.006, 0.006, INK.goldDark),
    ringY(0.006, 0.014, 0.012, INK.gold),
    ringY(0.017, 0.0165, 0.0135, INK.goldLight),
    ringY(gripBottom, 0.012, 0.01, INK.gold),
  ]);
  if (rank >= 2) loft(m, [ringY(-0.004, 0.004, 0.004, INK.goldDark), ringY(-0.012, 0.0075, 0.0075, INK.gold), ringY(-0.02, 0.004, 0.004, INK.goldDark)]);
  const tasselTop = rank >= 2 ? -0.02 : 0;
  loft(
    m,
    [
      ringY(tasselTop, 0.0045, 0.0045, INK.grey, 0, 0),
      ringY(tasselTop - 0.025, 0.0042, 0.0042, INK.grey, 0.004, 0),
      ringY(tasselTop - 0.05, 0.0034, 0.0034, INK.grey, 0.007, 0),
      ringY(tasselTop - 0.072, 0.0006, 0.0006, INK.wash, 0.0085, 0),
    ],
    false,
    true,
  );
  loft(
    m,
    [ringY(tasselTop, 0.0035, 0.0035, INK.wash, 0, 0), ringY(tasselTop - 0.03, 0.003, 0.003, INK.wash, -0.004, 0), ringY(tasselTop - 0.058, 0.0005, 0.0005, INK.grey, -0.007, 0)],
    false,
    true,
  );

  const info: BladeInfo = { len, grip: (gripBottom + gripTop) / 2, guard: guardY + gh, bladeStart: collarTop };
  return { geo: m.geometry(), info, len };
}

/** Vỏ: ống mực dẹt phủ lưỡi từ miệng (gốc lưỡi) tới mũi, đai kim tuyến ở miệng + đầu vỏ, mặt trước xám lục. */
function buildScabbard(style: SwordStyle): THREE.BufferGeometry {
  const { rank } = style;
  const m = new Mesher();
  const len = SWORD_BASE_LEN * (0.96 + 0.02 * rank);
  const mouth = 0.236;
  const end = len + 0.03;
  const shade = (base: number): Ring['shade'] => (k) => (k === 2 ? INK.ink2 : base);
  const w = 0.021;
  const t = 0.0115;
  const ring = (y: number, k: number, color: number, sh = true): Ring => ringY(y, w * k, t * k, color, 0, 0, sh ? shade(color) : undefined);
  loft(m, [
    ringY(mouth - 0.006, w * 0.78, t * 0.78, INK.gold),
    ringY(mouth, w * 1.08, t * 1.1, INK.goldLight),
    ringY(mouth + 0.028, w * 1.08, t * 1.1, INK.gold),
    ringY(mouth + 0.03, w * 0.98, t * 0.98, INK.gold),
  ]);
  loft(
    m,
    [
      ring(mouth + 0.03, 1, INK.ink),
      ring(mouth + (end - mouth) * 0.5, 0.92, INK.ink),
      ring(mouth + (end - mouth) * 0.88, 0.7, INK.ink),
      ring(end - 0.045, 0.62, INK.ink),
    ],
    false,
    false,
  );
  loft(
    m,
    [
      ringY(end - 0.05, w * 0.7, t * 0.7, INK.gold),
      ringY(end - 0.044, w * 0.64, t * 0.64, INK.goldLight),
      ringY(end - 0.012, w * 0.5, t * 0.5, INK.gold),
      ringY(end, w * 0.12, t * 0.12, INK.goldDark),
    ],
    false,
    true,
  );
  // Đai giữa vỏ: dải xám lục mảnh.
  const yb = mouth + (end - mouth) * 0.45;
  loft(m, [ringY(yb, w * 0.97, t * 1.04, INK.grey), ringY(yb + 0.012, w * 0.97, t * 1.04, INK.grey)], false, false);
  return m.geometry();
}

let material: THREE.MeshStandardNodeMaterial | null = null;
/**
 * Vật liệu dùng chung của kiếm/vỏ. KHÔNG dùng `MeshBasicNodeMaterial`: trong cảnh có pass MRT (bloom) vật liệu Basic ném `TypeError ... reading 'r'` ở
 * `NodeUniformsGroup.updateColor` mỗi khung trên WebGL2 và cả khung đen (cùng lỗi đã ghi ở `createHeroGhostMaterial`). Dùng Standard tắt đèn: màu phẳng theo
 * màu đỉnh, không đèn, không phát sáng.
 */
function sharedMaterial(): THREE.MeshStandardNodeMaterial {
  if (!material) {
    material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, fog: false, vertexColors: true });
    material.lights = false;
    material.emissiveNode = vec3(0, 0, 0);
    material.name = 'sword-ink';
    markBloom(material, 0.2 * VFX_BLOOM_K);
  }
  return material;
}

const cache = new Map<string, SwordTemplate & { scabbard: THREE.Mesh }>();

/** Mẫu kiếm thủ tục theo id model (một mẫu cho mỗi (bậc, dạng cuối); mọi bản sao dùng chung hình học và vật liệu). `scabbard`: vỏ (cùng hệ toạ độ, gắn lưng). */
export function proceduralSword(id?: string): SwordTemplate & { scabbard: THREE.Mesh } {
  const style = swordStyleOf(id);
  const key = `${style.rank}${style.final ? 'f' : ''}`;
  let t = cache.get(key);
  if (t) return t;
  const { geo, info } = buildSword(style);
  const mesh = new THREE.Mesh(geo, sharedMaterial());
  mesh.name = 'sword-proc';
  mesh.frustumCulled = false;
  const scabbard = new THREE.Mesh(buildScabbard(style), sharedMaterial());
  scabbard.name = 'scabbard-proc';
  scabbard.frustumCulled = false;
  t = { mesh, info, release: () => {}, scabbard };
  cache.set(key, t);
  return t;
}
