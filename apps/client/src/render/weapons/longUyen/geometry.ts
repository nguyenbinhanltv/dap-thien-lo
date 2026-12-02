// Hình học "Âm Dương Long Uyên Kiếm" (PR4): dựng theo số đo của bản nguồn (hệ nguồn: mũi kiếm Y = 0,12 hướng XUỐNG, đốc Y ≈ 9,02, đơn vị tùy ý) rồi
// đưa về quy ước kiếm của game (`game/character/swordModel.ts`): đốc Y = 0, mũi +Y, cạnh lưỡi dọc X, mặt lưỡi dọc Z, mét thật, dài `LONG_UYEN_LEN`.
// Phép đưa về: quay 180° quanh Z (không soi gương, giữ chiều mặt) → tịnh tiến Y + `SRC_TOP` → phóng `K`.
//
// Năm lưới (≈ 5 draw call mỗi thanh):
//   blade  lưỡi hình thoi 4 mặt, thuộc tính `aSide` (−1 mép âm … 0 sống … +1 mép dương), uv.y 0 = mũi → 1 = gốc lưỡi;
//   body   hộ thủ (vành + vành trong + 8 móng rồng), chuôi, rồng cuộn + vây lưng, đốc + chóp, tua (dây, hạt, đuôi) GỘP một khối:
//          `aMat` chọn màu theo phong cách (0 kim loại, 1 điểm nhấn, 2 chuôi, 3 tua), `aSway` = trọng số đung đưa của tua (0 ở chỗ buộc);
//   emblem hai đĩa thái cực (hộ thủ + đốc): `aDisc` toạ độ đĩa (−1..1) để shader xoay hình thái cực, `aSpin` tốc độ/chiều xoay;
//   aura   bốn tấm hào quang (hai dương, hai âm) gộp một lưới: `aYin`, pháp tuyến/tiếp tuyến tấm để vẫy trong vertex shader;
//   motes  hạt linh khí (quad billboard), quỹ đạo tính trong vertex shader: `aCorner`, `aSeed` (góc, bán kính, độ cao, tốc độ), `aYin`.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Độ dài chuẩn (m) = `SWORD_BASE_LEN` của game (kiểm ở test). */
export const LONG_UYEN_LEN = 0.95;
/** Đỉnh đốc (chóp) trong hệ nguồn và mũi kiếm trong hệ nguồn. */
const SRC_TOP = 9.02;
const SRC_TIP = 0.12;
/** Hệ số đổi đơn vị nguồn → mét. */
export const K = LONG_UYEN_LEN / (SRC_TOP - SRC_TIP);

/** Y trong hệ game (m) của một Y nguồn. */
export const gameY = (srcY: number): number => (SRC_TOP - srcY) * K;

/** Số đo theo quy ước `BladeInfo` (m, dọc Y từ đốc). */
export const LONG_UYEN_INFO = {
  len: LONG_UYEN_LEN,
  /** Chỗ bàn tay nắm: lệch về phía đốc so với giữa chuôi (7,38) để nắm tay không chạm móng rồng hướng chuôi của hộ thủ. */
  grip: gameY(7.6),
  /** Tâm hộ thủ (đĩa đứng trong mặt phẳng lưỡi, bán kính tới móng ≈ 0,082 m). */
  guard: gameY(6.3),
  /** Gốc lưỡi (lưỡi chạy từ đây tới mũi). */
  bladeStart: gameY(6.27),
} as const;

const TO_GAME = new THREE.Matrix4()
  .makeScale(K, K, K)
  .multiply(new THREE.Matrix4().makeTranslation(0, SRC_TOP, 0))
  .multiply(new THREE.Matrix4().makeRotationZ(Math.PI));

function finish(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.applyMatrix4(TO_GAME);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

// ---------- lưỡi ----------

/** Lưỡi hình thoi (bản nguồn `createDiamondBladeGeometry(6.15, 0.46, 0.14, 0.13)`, đặt ở Y nguồn 0,12). */
export function bladeGeometry(segs = 40): THREE.BufferGeometry {
  const length = 6.15;
  const baseW = 0.46;
  const baseT = 0.14;
  const tipRatio = 0.13;
  const pos: number[] = [];
  const uv: number[] = [];
  const side: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = SRC_TIP + t * length;
    const w = t < tipRatio ? Math.pow(t / tipRatio, 0.72) : 0.84 + (1 - 0.84) * ((t - tipRatio) / (1 - tipRatio));
    const hw = baseW * 0.5 * w;
    const ht = baseT * 0.5 * w;
    const ring: [number, number, number, number, number][] = [
      [-hw, 0, -1, 0, t],
      [0, ht, 0, 0.25, t],
      [hw, 0, 1, 0.5, t],
      [0, -ht, 0, 0.75, t],
      [-hw, 0, -1, 1, t],
    ];
    for (const [x, z, s, u, v] of ring) {
      pos.push(x, y, z);
      uv.push(u, v);
      side.push(s);
    }
    if (i < segs) {
      const a = i * 5;
      const b = (i + 1) * 5;
      for (let j = 0; j < 4; j++) idx.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return finish(g);
}

// ---------- thân (hộ thủ, chuôi, rồng, đốc, tua) ----------

export const MAT_METAL = 0;
export const MAT_ACCENT = 1;
export const MAT_HILT = 2;
export const MAT_TASSEL = 3;

/** Chỗ buộc tua (hệ nguồn) và chiều dài tua: trọng số đung đưa tăng dần theo khoảng cách từ chỗ buộc. */
const TASSEL_TOP = 8.5;
const TASSEL_LEN = 1.75;

function part(g: THREE.BufferGeometry, mat: number, m?: THREE.Matrix4, sway = false): THREE.BufferGeometry {
  if (m) g.applyMatrix4(m);
  g.deleteAttribute('uv');
  const p = g.getAttribute('position');
  const aMat = new Float32Array(p.count).fill(mat);
  const aSway = new Float32Array(p.count);
  if (sway) for (let i = 0; i < p.count; i++) aSway[i] = Math.min(1, Math.max(0, (p.getY(i) - TASSEL_TOP) / TASSEL_LEN));
  g.setAttribute('aMat', new THREE.BufferAttribute(aMat, 1));
  g.setAttribute('aSway', new THREE.BufferAttribute(aSway, 1));
  return g;
}

const at = (x: number, y: number, z = 0, rz = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z);

export function bodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Hộ thủ: vành kim loại + vành trong viền kim + 8 móng rồng/ngọn lửa bao quanh thái cực.
  parts.push(part(new THREE.TorusGeometry(0.47, 0.085, 8, 32), MAT_METAL, at(0, 6.3)));
  parts.push(part(new THREE.TorusGeometry(0.39, 0.025, 5, 32), MAT_ACCENT, at(0, 6.3)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(part(new THREE.ConeGeometry(0.085, i % 2 === 0 ? 0.42 : 0.28, 5), MAT_METAL, at(Math.cos(a) * 0.56, 6.3 + Math.sin(a) * 0.56, 0, a - Math.PI / 2)));
  }
  // Chuôi quấn: bắt đầu sau mặt sau đĩa thái cực (bản nguồn 6,43 làm chuôi xuyên qua mặt đĩa), tới đốc 8,33.
  parts.push(part(new THREE.CylinderGeometry(0.11, 0.13, 8.33 - 6.68, 12), MAT_HILT, at(0, (6.68 + 8.33) / 2)));
  // Rồng cuộn quanh chuôi + vây lưng.
  const steps = 64;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * Math.PI * 2 * 2.9;
    const r = 0.165 + Math.sin(t * Math.PI) * 0.032;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, 6.7 + t * 1.54, Math.sin(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  parts.push(part(new THREE.TubeGeometry(curve, 72, 0.05, 6, false), MAT_METAL));
  const o = new THREE.Object3D();
  for (let i = 4; i < steps - 2; i += 4) {
    const p = curve.getPoint(i / steps);
    o.position.copy(p).multiplyScalar(1.06);
    o.position.y = p.y;
    o.rotation.set(0, 0, 0);
    o.lookAt(0, p.y, 0);
    o.rotateX(-Math.PI / 2);
    o.updateMatrix();
    parts.push(part(new THREE.ConeGeometry(0.032, 0.12, 4), MAT_ACCENT, o.matrix.clone()));
  }
  // Đốc: vành + chóp.
  parts.push(part(new THREE.TorusGeometry(0.24, 0.055, 6, 20), MAT_METAL, at(0, 8.52)));
  parts.push(part(new THREE.ConeGeometry(0.11, 0.32, 6), MAT_METAL, at(0, 8.86)));
  // Tua: buộc ở mép vành đốc, rủ ra xa lưỡi (sau khi lật là phía dưới đốc): dây kim, hạt, đuôi tua xoè.
  const cordTilt = -0.12;
  parts.push(part(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 4), MAT_ACCENT, at(0.3 - Math.sin(cordTilt) * 0.36, TASSEL_TOP + 0.36, 0, cordTilt), true));
  const beadX = 0.3 - Math.sin(cordTilt) * 0.72;
  parts.push(part(new THREE.SphereGeometry(0.075, 8, 6), MAT_ACCENT, at(beadX, TASSEL_TOP + 0.78), true));
  parts.push(part(new THREE.ConeGeometry(0.088, 0.9, 8), MAT_TASSEL, at(beadX, TASSEL_TOP + 0.84 + 0.45, 0, Math.PI), true));
  const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  for (const g of parts) g.dispose();
  if (!merged) throw new Error('longUyen: gộp thân kiếm lỗi');
  return finish(merged);
}

// ---------- đĩa thái cực ----------

/** Đĩa thái cực (trụ dẹt quay mặt ±Z) ở hộ thủ và ở đốc; hai đĩa gộp một lưới, xoay hình trong shader. */
export function emblemGeometry(): THREE.BufferGeometry {
  const disc = (r: number, depth: number, segs: number, y: number, spin: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(r, r, depth, segs);
    const p = g.getAttribute('position');
    const disc = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      disc[i * 2] = p.getX(i) / r;
      disc[i * 2 + 1] = p.getZ(i) / r;
    }
    g.setAttribute('aDisc', new THREE.BufferAttribute(disc, 2));
    g.setAttribute('aSpin', new THREE.BufferAttribute(new Float32Array(p.count).fill(spin), 1));
    g.deleteAttribute('uv');
    g.rotateX(Math.PI / 2);
    g.translate(0, y, 0);
    return g.toNonIndexed();
  };
  const merged = mergeGeometries([disc(0.36, 0.14, 32, 6.3, 0.75), disc(0.19, 0.09, 24, 8.52, -0.9)]);
  if (!merged) throw new Error('longUyen: gộp đĩa thái cực lỗi');
  return finish(merged);
}

// ---------- hào quang ----------

/** Bốn tấm hào quang (nguồn: PlaneGeometry 1,75 × 6,1 ở x ±0,62, Y 3,28; tấm thứ hai xoay ±0,44π quanh Y). */
export function auraGeometry(): THREE.BufferGeometry {
  const sheet = (yin: boolean, rot: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(1.75, 6.1, 8, 24);
    const n = g.getAttribute('position').count;
    const tan = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) tan.set([1, 0, 0, 1], i * 4);
    g.setAttribute('tangent', new THREE.BufferAttribute(tan, 4));
    g.setAttribute('aYin', new THREE.BufferAttribute(new Float32Array(n).fill(yin ? 1 : 0), 1));
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(rot).setPosition(yin ? 0.62 : -0.62, 3.28, 0));
    return g.toNonIndexed();
  };
  const merged = mergeGeometries([sheet(false, 0), sheet(false, Math.PI * 0.44), sheet(true, 0), sheet(true, -Math.PI * 0.44)]);
  if (!merged) throw new Error('longUyen: gộp hào quang lỗi');
  return finish(merged);
}

// ---------- hạt linh khí ----------

/** Số hạt dương / âm (bản nguồn 180 / 160 điểm cho kiếm cao 9 đơn vị; ở cỡ cầm tay ít hơn nhiều là đủ). */
export const MOTES_YANG = 22;
export const MOTES_YIN = 18;

/** Quad billboard cho mỗi hạt; vị trí thật tính trong vertex shader (`aSeed`: góc, bán kính m, độ cao 0..1, tốc độ). Seed cố định (mọi kiếm như nhau). */
export function motesGeometry(): THREE.BufferGeometry {
  const total = MOTES_YANG + MOTES_YIN;
  const pos = new Float32Array(total * 4 * 3);
  const corner = new Float32Array(total * 4 * 2);
  const seed = new Float32Array(total * 4 * 4);
  const yin = new Float32Array(total * 4);
  const idx: number[] = [];
  let s = 0x9e3779b9 >>> 0;
  const rnd = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const C = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (let q = 0; q < total; q++) {
    const sd = [rnd() * Math.PI * 2, (0.55 + rnd() * 1.55) * K, rnd(), 0.45 + rnd() * 0.95];
    for (let c = 0; c < 4; c++) {
      const v = q * 4 + c;
      pos.set([0, LONG_UYEN_INFO.bladeStart + 0.3, 0], v * 3);
      corner.set(C[c]!, v * 2);
      seed.set(sd, v * 4);
      yin[v] = q >= MOTES_YANG ? 1 : 0;
    }
    const b = q * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('aYin', new THREE.BufferAttribute(yin, 1));
  g.setIndex(idx);
  // Hạt bay quanh lưỡi tới ~0,25 m: khối bao đủ rộng (lưới tắt frustum cull dù sao).
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 0.6);
  return g;
}
