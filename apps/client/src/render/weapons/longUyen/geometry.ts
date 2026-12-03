// Hình học "Âm Dương Long Uyên Kiếm" (PR4 + nâng cấp chi tiết cao vòng #22): dựng trong hệ nguồn (mũi Y = 0,12 hướng XUỐNG, đốc Y ≈ 9,02) rồi
// đưa về quy ước kiếm của game (`game/character/swordModel.ts`): đốc Y = 0, mũi +Y, cạnh lưỡi dọc X, mặt lưỡi dọc Z, mét thật, dài `LONG_UYEN_LEN`.
// Phép đưa về: quay 180° quanh Z (không soi gương, giữ chiều mặt) → tịnh tiến Y + `SRC_TOP` → phóng `K`.
//
// Giữ nguyên 5 lưới (≈ 5 draw call mỗi thanh) nhưng nâng mật độ chạm khắc:
//   blade  lưỡi 6 cạnh vát sống giữa (64 đốt), mũi thon nhọn, `aSide` (−1 mép âm … 0 sống … +1 mép dương), uv.y 0 = mũi → 1 = gốc lưỡi;
//   body   hộ thủ mây lửa chạm khắc + vành kép + cổ ngậm lưỡi, chuôi quấn nổi nhiều ngấn, rồng cuộn thuôn thân có đầu/sừng/râu/móng/vây lưng,
//          đốc vương miện lửa, tua dây hạt + khung mặt dây thái cực nhỏ + chuông tua nhiều múi — GỘP một khối (`aMat`, `aSway`);
//   emblem ba đĩa thái cực mặt cầu lồi (hộ thủ, đốc, mặt dây tua nhỏ) gộp một lưới: `aDisc`, `aSpin`, `aSway`;
//   aura   bốn dải khí uốn lượn ôm sát mép dương/âm của lưỡi (thon dần về mũi), gộp một lưới: `aYin`, normal/tangent;
//   motes  60 hạt linh khí (quad billboard, 32 dương + 28 âm), quỹ đạo tính trong vertex shader.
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
  /** Tâm hộ thủ (đĩa đứng trong mặt phẳng lưỡi, bán kính tới mây lửa ≈ 0,084 m). */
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

// ---------- bộ dựng ống thuôn theo đường cong (cho thân rồng, mây lửa, sừng, dây tua) ----------

/** Ống thuôn bán kính biến thiên `rad(t)` dọc theo `curve`; có nắp đóng hai đầu khi `cap = true`. */
function taperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegs: number,
  radialSegs: number,
  rad: (t: number, ang: number) => number,
  cap = true,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const pos: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const ringStride = radialSegs + 1;
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const r = Math.max(0.001, rad(t, ang));
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      v.copy(p).addScaledVector(N, c * r).addScaledVector(B, s * r);
      pos.push(v.x, v.y, v.z);
    }
    if (i < tubularSegs) {
      const a = i * ringStride;
      const b = (i + 1) * ringStride;
      for (let j = 0; j < radialSegs; j++) idx.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
    }
  }
  if (cap) {
    const p0 = curve.getPointAt(0);
    const c0 = pos.length / 3;
    pos.push(p0.x, p0.y, p0.z);
    for (let j = 0; j < radialSegs; j++) idx.push(c0, j + 1, j);
    const p1 = curve.getPointAt(1);
    const c1 = pos.length / 3;
    pos.push(p1.x, p1.y, p1.z);
    const last = tubularSegs * ringStride;
    for (let j = 0; j < radialSegs; j++) idx.push(c1, last + j, last + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- lưỡi ----------

/** Lưỡi 6 cạnh vát sống giữa (cạnh sắc + vai vát + sống nổi, 64 đốt) để ánh kim bắt nét đúng như kiếm rèn thật. */
export function bladeGeometry(segs = 64): THREE.BufferGeometry {
  const length = 6.15;
  const baseW = 0.48;
  const baseT = 0.145;
  const tipRatio = 0.14;
  const pos: number[] = [];
  const uv: number[] = [];
  const side: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = SRC_TIP + t * length;
    // Thon nhọn tinh tế ở mũi, phình nhẹ ở gốc gần hộ thủ
    const w = t < tipRatio ? Math.pow(t / tipRatio, 0.72) : 0.82 + 0.18 * Math.pow((t - tipRatio) / (1 - tipRatio), 1.15);
    const hw = baseW * 0.5 * w;
    const ht = baseT * 0.5 * w;
    const sw = hw * 0.42; // vai vát cạnh lưỡi
    const st = ht * 0.68;
    // 8 đỉnh quanh chu vi khép kín: 2 mép sắc ±hw, 4 vai vát, 2 sống giữa ±ht
    const ring: [number, number, number, number, number][] = [
      [-hw, 0, -1, 0, t],
      [-sw, st, -0.45, 0.125, t],
      [0, ht, 0, 0.25, t],
      [sw, st, 0.45, 0.375, t],
      [hw, 0, 1, 0.5, t],
      [sw, -st, 0.45, 0.625, t],
      [0, -ht, 0, 0.75, t],
      [-sw, -st, -0.45, 0.875, t],
      [-hw, 0, -1, 1, t],
    ];
    for (const [x, z, s, u, vCoord] of ring) {
      pos.push(x, y, z);
      uv.push(u, vCoord);
      side.push(s);
    }
    if (i < segs) {
      const a = i * 9;
      const b = (i + 1) * 9;
      for (let j = 0; j < 8; j++) idx.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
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

// ---------- thân (hộ thủ mây lửa, cổ ngậm lưỡi, chuôi quấn nổi, rồng cuộn có đầu/sừng/vây, đốc vương miện, tua có mặt dây thái cực) ----------

export const MAT_METAL = 0;
export const MAT_ACCENT = 1;
export const MAT_HILT = 2;
export const MAT_TASSEL = 3;

/** Chỗ buộc tua (hệ nguồn) và chiều dài tua: trọng số đung đưa tăng dần theo khoảng cách từ chỗ buộc. */
const TASSEL_TOP = 8.52;
const TASSEL_LEN = 1.75;
/** Toạ độ mặt dây thái cực nhỏ trên dây tua (dùng chung giữa `bodyGeometry` và `emblemGeometry`). */
const CHARM_X = 0.36;
const CHARM_Y = 9.04;
const CHARM_SWAY = Math.min(1, Math.max(0, (CHARM_Y - TASSEL_TOP) / TASSEL_LEN));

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

/** Một dải mây lửa chạm khắc ôm sát quanh vành tròn tâm (0, cy) với đầu uốn cuộn gọn, không chĩa râu mảnh ra ngoài. */
function flameScroll(cy: number, baseAng: number, r0: number, reach: number, sweep: number, thick: number, zOff = 0): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const a = baseAng + sweep * Math.pow(t, 0.92);
    // Phình ở giữa cung rồi uốn ôm nhẹ trở vào vành ở đầu mút để tạo thế mây rồng cuộn chặt
    const r = r0 + reach * Math.sin(t * Math.PI * 0.86);
    const z = zOff * (1 - t * 0.65) + Math.sin(t * Math.PI) * 0.032;
    pts.push(new THREE.Vector3(Math.cos(a) * r, cy + Math.sin(a) * r, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return taperedTube(curve, 14, 7, (t) => thick * (1 - t * 0.78) * (0.78 + 0.32 * Math.sin(t * Math.PI)), true);
}

export function bodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. HỘ THỦ CHẠM KHẮC: vành kép nổi + 8 dải mây rồng dày ôm sát vành + 8 hạt châu chạm nổi + cổ ngậm lưỡi (ricasso)
  parts.push(part(new THREE.TorusGeometry(0.47, 0.095, 10, 36), MAT_METAL, at(0, 6.3)));
  parts.push(part(new THREE.TorusGeometry(0.395, 0.034, 8, 36), MAT_ACCENT, at(0, 6.3, 0.032)));
  parts.push(part(new THREE.TorusGeometry(0.395, 0.034, 8, 36), MAT_ACCENT, at(0, 6.3, -0.032)));
  // Cánh mây rồng dày ôm trọn chu vi hộ thủ (đường kính tổng ≈ 1,62 đv ≈ 0,173 m < 0,2 m)
  const scrolls: [number, number, number, number][] = [
    [0, 0.21, 0.88, 0.095],
    [0, 0.19, -0.88, 0.088],
    [Math.PI, 0.21, -0.88, 0.095],
    [Math.PI, 0.19, 0.88, 0.088],
    [Math.PI * 0.5, 0.16, 0.72, 0.078],
    [Math.PI * 0.5, 0.16, -0.72, 0.078],
    [-Math.PI * 0.5, 0.15, -0.68, 0.074],
    [-Math.PI * 0.5, 0.15, 0.68, 0.074],
  ];
  for (const [ang, reach, sweep, thick] of scrolls) {
    parts.push(part(flameScroll(6.3, ang, 0.455, reach, sweep, thick, 0.028), MAT_METAL));
  }
  // 8 hạt châu điểm nhấn chạm nổi đều quanh vành hộ thủ
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    parts.push(part(new THREE.SphereGeometry(0.044, 8, 6), MAT_ACCENT, at(Math.cos(a) * 0.535, 6.3 + Math.sin(a) * 0.535)));
  }
  // Cổ ngậm lưỡi (ricasso collar) ngay gốc lưỡi y = 5,86..6,15: ôm chuyển tiếp từ hộ thủ xuống lưỡi
  const ricasso = new THREE.CylinderGeometry(0.28, 0.19, 0.34, 8);
  ricasso.scale(1.05, 1, 0.48);
  parts.push(part(ricasso, MAT_METAL, at(0, 5.95)));
  const ricTrim = new THREE.TorusGeometry(0.21, 0.024, 6, 16);
  ricTrim.rotateX(Math.PI / 2);
  ricTrim.scale(1.15, 1, 0.55);
  parts.push(part(ricTrim, MAT_ACCENT, at(0, 5.8)));

  // 2. CHUÔI QUẤN NỔI: 10 ngấn dây bọc da (Lathe) + hai cổ đồng ở đầu/cuối chuôi
  const gripPts: THREE.Vector2[] = [];
  const gripN = 36;
  const gBot = 6.72;
  const gTop = 8.32;
  for (let i = 0; i <= gripN; i++) {
    const t = i / gripN;
    const y = gBot + t * (gTop - gBot);
    const baseR = 0.132 - t * 0.018;
    const ridge = Math.abs(Math.sin(t * Math.PI * 10)) * 0.015;
    gripPts.push(new THREE.Vector2(baseR + ridge, y));
  }
  parts.push(part(new THREE.LatheGeometry(gripPts, 16), MAT_HILT));
  parts.push(part(new THREE.TorusGeometry(0.145, 0.028, 6, 18), MAT_ACCENT, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, gBot + 0.02, 0)));
  parts.push(part(new THREE.TorusGeometry(0.13, 0.026, 6, 18), MAT_ACCENT, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, gTop - 0.02, 0)));

  // 3. RỒNG CUỘN CHẠM KHẮC QUANH CHUÔI: thân thuôn (dày phía đầu, thon dần về đuôi) + vây lưng + đầu rồng có sừng & râu
  const steps = 72;
  const dPts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * Math.PI * 2 * 2.85 + 0.35;
    const r = 0.172 + Math.sin(t * Math.PI) * 0.028 - t * 0.014;
    dPts.push(new THREE.Vector3(Math.cos(ang) * r, 6.74 + t * 1.52, Math.sin(ang) * r));
  }
  const dCurve = new THREE.CatmullRomCurve3(dPts);
  parts.push(
    part(
      taperedTube(dCurve, 84, 8, (t, ang) => {
        const taper = 0.072 * (1 - t * 0.58) * (0.9 + 0.15 * Math.sin(t * Math.PI));
        // vảy/gờ nhẹ dọc lưng rồng
        const ridge = 1 + 0.12 * Math.sin(t * 75) * Math.max(0, Math.cos(ang));
        return taper * ridge;
      }),
      MAT_METAL,
    ),
  );
  // Vây lưng rồng dọc theo sống lưng
  const o = new THREE.Object3D();
  for (let i = 4; i < steps - 4; i += 3) {
    const t = i / steps;
    const p = dCurve.getPointAt(t);
    o.position.copy(p).multiplyScalar(1.08);
    o.position.y = p.y;
    o.rotation.set(0, 0, 0);
    o.lookAt(0, p.y, 0);
    o.rotateX(-Math.PI / 2);
    o.updateMatrix();
    const s = 1 - t * 0.45;
    parts.push(part(new THREE.ConeGeometry(0.026 * s, 0.115 * s, 4), MAT_ACCENT, o.matrix.clone()));
  }
  // Đầu rồng chạm nổi ở đầu gần hộ thủ (t = 0): mõm + gờ mày + cặp sừng cong + cặp râu
  const headPos = dCurve.getPointAt(0);
  const headTan = dCurve.getTangentAt(0).negate().normalize();
  const hObj = new THREE.Object3D();
  hObj.position.copy(headPos);
  hObj.lookAt(headPos.clone().add(headTan));
  hObj.updateMatrix();
  const hMat = hObj.matrix.clone();
  const snout = new THREE.ConeGeometry(0.082, 0.24, 6);
  snout.rotateX(Math.PI / 2);
  snout.translate(0, 0, 0.07);
  parts.push(part(snout, MAT_METAL, hMat));
  const cranium = new THREE.SphereGeometry(0.088, 8, 6);
  cranium.scale(1.05, 0.9, 1.2);
  parts.push(part(cranium, MAT_METAL, hMat));
  // Mắt rồng sáng điểm nhấn + cặp sừng cong vút ra sau
  for (const sgn of [-1, 1]) {
    parts.push(part(new THREE.SphereGeometry(0.022, 6, 5), MAT_ACCENT, hMat.clone().multiply(at(sgn * 0.056, 0.028, 0.045))));
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sgn * 0.045, 0.05, -0.02),
      new THREE.Vector3(sgn * 0.095, 0.11, -0.1),
      new THREE.Vector3(sgn * 0.11, 0.15, -0.2),
    ]);
    parts.push(part(taperedTube(hornCurve, 8, 5, (t) => 0.024 * (1 - t * 0.8)), MAT_ACCENT, hMat));
  }

  // 4. ĐỐC KIẾM VƯƠNG MIỆN LỬA: vành kép + 6 cánh lửa ôm gọn viên thái cực trên đỉnh + chóp ngọn lửa
  parts.push(part(new THREE.TorusGeometry(0.245, 0.064, 8, 24), MAT_METAL, at(0, 8.52)));
  parts.push(part(new THREE.TorusGeometry(0.205, 0.024, 6, 24), MAT_ACCENT, at(0, 8.52, 0.026)));
  parts.push(part(new THREE.TorusGeometry(0.205, 0.024, 6, 24), MAT_ACCENT, at(0, 8.52, -0.026)));
  const crownScrolls: [number, number, number][] = [
    [Math.PI * 0.5, 0.13, 0.72],
    [Math.PI * 0.5, 0.13, -0.72],
    [0, 0.11, 0.78],
    [0, 0.11, -0.78],
    [Math.PI, 0.11, -0.78],
    [Math.PI, 0.11, 0.78],
  ];
  for (const [ang, reach, sweep] of crownScrolls) {
    parts.push(part(flameScroll(8.52, ang, 0.235, reach, sweep, 0.055, 0.015), MAT_METAL));
  }
  parts.push(part(new THREE.ConeGeometry(0.095, 0.26, 6), MAT_METAL, at(0, 8.88)));

  // 5. TUA KIẾM TINH XẢO: dây rủ uốn nhẹ + hạt châu + khung mặt dây thái cực nhỏ + mũ hoa sen + đuôi tua nhiều múi
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.28, TASSEL_TOP, 0),
    new THREE.Vector3(0.35, TASSEL_TOP + 0.26, 0.01),
    new THREE.Vector3(CHARM_X, CHARM_Y, 0),
    new THREE.Vector3(CHARM_X + 0.02, CHARM_Y + 0.34, -0.01),
  ]);
  parts.push(part(taperedTube(cordCurve, 14, 5, () => 0.018), MAT_ACCENT, undefined, true));
  // Hạt châu trên mặt dây + vành kim bao mặt dây thái cực nhỏ
  parts.push(part(new THREE.SphereGeometry(0.046, 8, 6), MAT_ACCENT, at(0.345, TASSEL_TOP + 0.28), true));
  parts.push(part(new THREE.TorusGeometry(0.118, 0.024, 6, 18), MAT_ACCENT, at(CHARM_X, CHARM_Y), true));
  // Mũ chụp tua + đuôi tua xòe 2 lớp
  const capY = CHARM_Y + 0.38;
  parts.push(part(new THREE.SphereGeometry(0.068, 8, 6), MAT_ACCENT, at(CHARM_X + 0.02, capY), true));
  parts.push(part(new THREE.ConeGeometry(0.095, 0.78, 12), MAT_TASSEL, at(CHARM_X + 0.02, capY + 0.42, 0, Math.PI), true));
  parts.push(part(new THREE.ConeGeometry(0.06, 0.86, 8), MAT_TASSEL, at(CHARM_X + 0.02, capY + 0.46, 0, Math.PI), true));

  const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  for (const g of parts) g.dispose();
  if (!merged) throw new Error('longUyen: gộp thân kiếm lỗi');
  return finish(merged);
}

// ---------- đĩa thái cực ----------

/** Ba đĩa thái cực mặt cầu lồi (hộ thủ, đốc, mặt dây tua nhỏ) gộp một lưới; `aSway` đồng bộ đung đưa với tua. */
export function emblemGeometry(): THREE.BufferGeometry {
  const disc = (r: number, depth: number, segs: number, cx: number, cy: number, spin: number, swayVal: number): THREE.BufferGeometry => {
    // Hai mặt cầu dẹt (cabochon) ghép thành viên ngọc lồi để ánh sáng lướt mềm trên mặt thái cực
    const g = new THREE.SphereGeometry(r, segs, 10);
    g.scale(1, 1, (depth * 0.65) / r);
    const p = g.getAttribute('position');
    const dAttr = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      dAttr[i * 2] = Math.max(-1, Math.min(1, p.getX(i) / r));
      dAttr[i * 2 + 1] = Math.max(-1, Math.min(1, p.getY(i) / r));
    }
    g.setAttribute('aDisc', new THREE.BufferAttribute(dAttr, 2));
    g.setAttribute('aSpin', new THREE.BufferAttribute(new Float32Array(p.count).fill(spin), 1));
    g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(p.count).fill(swayVal), 1));
    g.deleteAttribute('uv');
    g.translate(cx, cy, 0);
    return g.toNonIndexed();
  };
  const merged = mergeGeometries([
    disc(0.365, 0.16, 32, 0, 6.3, 0.68, 0),
    disc(0.19, 0.1, 24, 0, 8.52, -0.88, 0),
    disc(0.105, 0.055, 16, CHARM_X, CHARM_Y, 0.42, CHARM_SWAY),
  ]);
  if (!merged) throw new Error('longUyen: gộp đĩa thái cực lỗi');
  return finish(merged);
}

// ---------- hào quang ----------

/** Bốn dải khí âm/dương uốn lượn ôm sát hai mép lưỡi, thuôn dần về mũi để tạo sợi mây/mực mảnh thay vì mảng vuông đục. */
export function auraGeometry(): THREE.BufferGeometry {
  const sheet = (yin: boolean, rot: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(1.18, 6.0, 10, 32);
    const p = g.getAttribute('position');
    const uvAttr = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i); // 0 = mũi, 1 = gốc
      // Thuôn dần về mũi (v → 0) và hơi cong chữ S dọc lưỡi để trông như lụa khí cuộn
      const taper = 0.35 + 0.65 * Math.sin(Math.min(1, v * 1.1) * Math.PI * 0.65);
      const x = p.getX(i) * taper + Math.sin(v * Math.PI * 2.2) * 0.08 * (yin ? 1 : -1);
      const z = p.getZ(i) + Math.sin((u - 0.5) * Math.PI + v * 4) * 0.07;
      p.setXYZ(i, x, p.getY(i), z);
    }
    g.computeVertexNormals();
    const n = p.count;
    const tan = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) tan.set([1, 0, 0, 1], i * 4);
    g.setAttribute('tangent', new THREE.BufferAttribute(tan, 4));
    g.setAttribute('aYin', new THREE.BufferAttribute(new Float32Array(n).fill(yin ? 1 : 0), 1));
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(rot).setPosition(yin ? 0.36 : -0.36, 3.24, 0));
    return g.toNonIndexed();
  };
  const merged = mergeGeometries([sheet(false, 0), sheet(false, Math.PI * 0.42), sheet(true, 0), sheet(true, -Math.PI * 0.42)]);
  if (!merged) throw new Error('longUyen: gộp hào quang lỗi');
  return finish(merged);
}

// ---------- hạt linh khí ----------

/** Số hạt dương / âm (tổng 60 quad trong 1 draw call duy nhất). */
export const MOTES_YANG = 32;
export const MOTES_YIN = 28;

/** Quad billboard cho mỗi hạt; vị trí thật tính trong vertex shader (`aSeed`: góc, bán kính m, độ cao 0..1, tốc độ). Seed cố định. */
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
    // Quỹ đạo ôm gần lưỡi hơn để tia sáng/hạt mực đọc sắc nét quanh thân kiếm
    const sd = [rnd() * Math.PI * 2, (0.34 + rnd() * 1.15) * K, rnd(), 0.48 + rnd() * 1.05];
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
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 0.6);
  return g;
}
