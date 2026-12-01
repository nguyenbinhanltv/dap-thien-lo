import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  exp,
  float,
  floor,
  fract,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  normalView,
  positionLocal,
  pow,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { groundAt } from '../../base/levelCtx';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { seededRandom, vnoise, type N } from './common';

/**
 * Vạn Kiếm Quy Tông, bản port từ demo Gemini (`?vkqt=gemini` trung thành, `?vkqt=ink` Thủy Mặc hóa; xem docs/handbook/vfx-animation.md).
 *
 * Bốn pha ~5,5 s (dàn kiếm + dư chấn): Khai Trận & Tụ Lực 0–0,75 → Hiện Hình & Dàn Kiếm tới 1,6 (vòm quạt 5 tầng phi kiếm 3D sau lưng người ra chiêu)
 * → Vạn Kiếm Tề Phát tới ~2,85 (kiếm bay đường cong Bezier theo đợt, vệt sáng) → Va Chạm & Dư Chấn (cự kiếm giáng, sóng xung kích, tia lửa).
 *
 * Tám draw call bất kể số kiếm: kiếm (≤ 200 instance), vệt, vòng xung kích, tia/hạt, hai trận đồ (một lưới instanced), cự kiếm, trụ sáng.
 * Mọi lưới/material dựng MỘT LẦN khi chiêu được gọi lần đầu (lười) rồi sống suốt phiên; phát chiêu không cấp phát (mảng phẳng + ma trận dùng lại).
 * Một trận một lúc: chiêu mới thay trận đang chạy (hai Vạn Kiếm chồng nhau là hiếm; xem PR).
 */

export type VkVariant = 'gemini' | 'ink';

/** Tổng thời lượng một lần (giây): VƯỢT trần 4 s của cổng VFX, ngoại lệ riêng chiêu này trong cờ `?vkqt` (xem `validateFxTimeline`). */
export const VK_TOTAL = 5.5;
export const VK_SWORDS = 200;
const MAX_RINGS = 140;
const MAX_SPARKS = 700;
/** Hệ số cỡ so với demo (người ra chiêu cao ~1,7 m, camera chéo ~20 m). */
const KS = 1.45;
/** Cỡ kiếm lúc lơ lửng (vòm gần camera): nhỏ hơn lúc bay/cắm để vòm không che màn hình. */
const KHOVER = 0.6;
/** Hệ số cỡ vòm kiếm (vị trí hover, độ nâng Bezier): camera chéo ở gần nên thu nhỏ so với demo để vòm không che màn hình. */
const KP = 0.75;
/** Độ dốc đường bay: tỉ lệ ngang của điểm điều khiển so với hover (0 = thẳng đứng trên đích) và độ cao cộng thêm (m). */
const VK_DIVE = 0.22;
const VK_DIVE_H = 9;
const TIERS = 5;

// Mốc giờ (giây từ lúc bấm chiêu), đúng demo Gemini.
export const VK_T = { circleIn: 0.65, chargeEnd: 1.5, giantIn: 2.05, giantFall: 2.15, giantHit: 2.55, giantFade: 3.7, giantEnd: 4.7, circleOut: 4.2 } as const;

// ---------- uniform theo biến thể ----------
const uP = uniform(new THREE.Color(0x00f0ff));
const uS = uniform(new THREE.Color(0xffd166));
/** Bảng màu kiem_tu (Thủy Mặc): lõi lam sẫm, thân lam ngọc, viền bạc; vàng chỉ điểm nhỏ. */
const uCore = uniform(new THREE.Color(0x0a3f5e));
const uBody = uniform(new THREE.Color(0x2cc7dc));
const uRim = uniform(new THREE.Color(0xf2fdff));
const uGold = uniform(new THREE.Color(0xe8c66a));
const uGiantA = uniform(0);
const uBeamA = uniform(0);

/** Trần HDR một lớp: bản Gemini như game (2,4), bản mực ≤ 1,6. */
const hdrCap = (k: N) => float(FX_MAX_HDR).sub(k.mul(FX_MAX_HDR - 1.6));

const instAttr = (cap: number, n = 4) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
const SW_ATTR = instAttr(VK_SWORDS);
const TR_ATTR = instAttr(VK_SWORDS);
const RG_ATTR = instAttr(MAX_RINGS);
const CI_ATTR = instAttr(2);

// ---------- hình học ----------

/** Phi kiếm 3D: mũi +Z, chuôi -Z, dài ~2,2 (port nguyên `createJianGeometry` của demo). */
export function jianGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  type V = [number, number, number];
  const tri = (a: V, b: V, c: V) => pos.push(...a, ...b, ...c);
  const quad = (a: V, b: V, c: V, d: V) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const zBase = -0.25,
    zMid = 0.95,
    zTip = 1.42;
  const wBase = 0.075,
    wMid = 0.055,
    tBase = 0.022,
    tMid = 0.014;
  const bL: V = [-wBase, 0, zBase],
    bR: V = [wBase, 0, zBase],
    bT: V = [0, tBase, zBase],
    bB: V = [0, -tBase, zBase];
  const mL: V = [-wMid, 0, zMid],
    mR: V = [wMid, 0, zMid],
    mT: V = [0, tMid, zMid],
    mB: V = [0, -tMid, zMid];
  const tip: V = [0, 0, zTip];
  quad(bL, bT, mT, mL);
  quad(bT, bR, mR, mT);
  quad(bR, bB, mB, mR);
  quad(bB, bL, mL, mB);
  tri(mL, mT, tip);
  tri(mT, mR, tip);
  tri(mR, mB, tip);
  tri(mB, mL, tip);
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
  const h1 = -0.32,
    h2 = -0.72,
    hr = 0.028;
  const h1L: V = [-hr, 0, h1],
    h1R: V = [hr, 0, h1],
    h1T: V = [0, hr, h1],
    h1B: V = [0, -hr, h1];
  const h2L: V = [-hr, 0, h2],
    h2R: V = [hr, 0, h2],
    h2T: V = [0, hr, h2],
    h2B: V = [0, -hr, h2];
  const pommel: V = [0, 0, -0.82];
  quad(h2L, h2T, h1T, h1L);
  quad(h2T, h2R, h1R, h1T);
  quad(h2R, h2B, h1B, h1R);
  quad(h2B, h2L, h1L, h1B);
  tri(h2L, pommel, h2T);
  tri(h2T, pommel, h2R);
  tri(h2R, pommel, h2B);
  tri(h2B, pommel, h2L);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Bọc lưới thành `InstancedBufferGeometry`: số vẽ thật qua `instanceCount` (xem giải thích ở swordRain.ts `instancedGeometry`). */
function instGeo(src: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  if (src.index) g.setIndex(src.index);
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.getAttribute(k));
  g.instanceCount = 0;
  return g;
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** Lưới instanced có số instance vẽ điều khiển bằng `instanceCount`; không cấp phát khi phát. */
class Inst {
  readonly mesh: THREE.InstancedMesh;
  /** Số instance đang vẽ (0..cap). */
  n = 0;
  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    readonly cap: number,
    readonly attr: THREE.InstancedBufferAttribute | null,
    order = 0,
  ) {
    this.mesh = new THREE.InstancedMesh(instGeo(geo), mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, ZERO);
  }
  sync(n: number): void {
    this.n = n;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.mesh.visible = n > 0;
    if (n <= 0) return;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, n * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.attr) {
      const k = this.attr.itemSize;
      this.attr.clearUpdateRanges();
      this.attr.addUpdateRange(0, n * k);
      this.attr.needsUpdate = true;
    }
  }
}

// ---------- material ----------

/** Kiếm: bản Gemini = phát quang cyan/vàng + viền; bản mực = lõi lam sẫm, thân lam ngọc, viền bạc, vàng chỉ ở đốc kiếm (flag f.x). */
function swordMaterial(isInk = false): THREE.MeshBasicNodeMaterial {
  const uInk = float(isInk ? 1 : 0);
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
  const f = instancedBufferAttribute(SW_ATTR) as N; // x = màu phụ, y = độ sáng, z = seed
  const rim = pow(float(1).sub(abs(normalView.z)), 2);
  const gem = mix(vec3(uP), vec3(uS), f.x)
    .mul(rim.mul(0.9).add(0.95))
    .add(vec3(1, 1, 1).mul(pow(rim, 3)).mul(0.5))
    .mul(f.y);
  // Mực: sống kiếm (giữa lưỡi) lõi lam sẫm, mép lưỡi lam ngọc rồi viền bạc; đốc có vàng chỉ điểm (kiếm màu phụ).
  const wz = float(0.075).mul(float(1).sub(max(min(positionLocal.z.add(0.25).div(1.67), 1), 0).mul(0.8)));
  const edge = min(abs(positionLocal.x).div(wz.add(0.004)), 1);
  const lit = normalView.y.mul(0.5).add(0.5);
  const body = mix(vec3(uCore), vec3(uBody).mul(0.9), smoothstep(0.35, 1, edge).mul(0.4).add(lit.mul(0.05)));
  const guard = step(positionLocal.z, float(-0.2)).mul(f.x);
  const ink = mix(body, vec3(uGold).mul(1.1), guard)
    .add(vec3(uRim).mul(smoothstep(0.88, 1, edge)).mul(0.55))
    .mul(f.y);
  m.colorNode = min(mix(gem, ink, uInk), hdrCap(uInk));
  m.name = 'fx-vkqt-sword';
  markBloom(m, 0.55 * VFX_BLOOM_K);
  return m;
}

/** Vệt sáng sau kiếm: nón hở, đầu sáng đuôi tắt; bản mực = nét cọ khô (dải bút nhiễu, mép rách). */
function trailGeometry(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.065, 2.8, 6, 1, true);
  g.rotateX(-Math.PI / 2); // đỉnh nón ra sau (-Z)
  g.translate(0, 0, -1.6);
  return g;
}

function trailMaterial(isInk = false): THREE.MeshBasicNodeMaterial {
  const uInk = float(isInk ? 1 : 0);
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: isInk ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  m.forceSinglePass = true;
  const f = instancedBufferAttribute(TR_ATTR) as N; // x = độ trong, y = seed
  const along = max(min(positionLocal.z.negate().sub(0.2).div(2.8), 1), 0);
  const ang = atan(positionLocal.y, positionLocal.x);
  const head = pow(float(1).sub(along), 1.6);
  const bands = smoothstep(0.25, 0.6, vnoise(vec2(ang.mul(2.2).add(f.y), along.mul(9))));
  const lumInk = head.mul(bands.mul(0.7).add(0.3)).mul(smoothstep(0, 0.06, along));
  const gem = mix(vec3(uP), vec3(1, 1, 1), head.mul(0.45)).mul(head).mul(1.3);
  // Mực: pha trộn thường (nét cọ khô trên giấy): lõi lam sẫm, đầu nét sáng ngả bạc; độ trong theo dải bút.
  const ink = mix(vec3(uCore).mul(1.3), mix(vec3(uBody), vec3(uRim), pow(head, 8)), head);
  m.colorNode = min(mix(gem, ink, uInk), hdrCap(uInk));
  m.opacityNode = f.x.mul(mix(float(0.65), min(lumInk.mul(1.1), 0.7), uInk));
  m.name = 'fx-vkqt-trail';
  markBloom(m, 0.35 * VFX_BLOOM_K);
  return m;
}

function flatGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(2, 2);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Sóng xung kích: vòng mỏng cộng sáng (Gemini) hoặc loang mực: mép nhiễu, nền loang mờ, vành nét cọ khô (mực). */
function ringMaterial(isInk = false): THREE.MeshBasicNodeMaterial {
  const uInk = float(isInk ? 1 : 0);
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: isInk ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  m.forceSinglePass = true;
  const f = instancedBufferAttribute(RG_ATTR) as N; // x = tiến độ, y = seed, z = độ trong gốc
  const p = uv().sub(0.5).mul(2);
  const r = length(p);
  const a = atan(p.y, p.x);
  const gemRing = smoothstep(0.76, 0.8, r).mul(float(1).sub(smoothstep(0.96, 1, r)));
  const rr = r.add(vnoise(vec2(a.mul(3).add(f.y), f.x.mul(2))).sub(0.5).mul(0.2));
  const inkRing = smoothstep(0.68, 0.78, rr).mul(float(1).sub(smoothstep(0.9, 1, rr)));
  const dry = vnoise(vec2(a.mul(14).add(f.y), rr.mul(6))).mul(0.6).add(0.5);
  const wash = float(1).sub(smoothstep(0.05, 0.95, rr)).mul(0.28).mul(step(r, 1));
  const maskInk = min(inkRing.mul(dry).add(wash), 1);
  const col = mix(vec3(uS).mul(1.6), mix(vec3(uCore).mul(1.6), vec3(uBody), inkRing.mul(0.7)), uInk);
  m.colorNode = min(col, hdrCap(uInk));
  m.opacityNode = mix(gemRing.mul(0.85), maskInk.mul(0.8), uInk).mul(f.z).mul(pow(float(1).sub(f.x), 0.8));
  m.name = 'fx-vkqt-ring';
  markBloom(m, 0.35 * VFX_BLOOM_K);
  return m;
}

/** Tia lửa/hạt tụ lực: bát diện nhỏ cộng sáng. */
function sparkMaterial(isInk = false): THREE.MeshBasicNodeMaterial {
  const uInk = float(isInk ? 1 : 0);
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: isInk ? THREE.NormalBlending : THREE.AdditiveBlending,
    fog: false,
    opacity: 0.9,
  });
  m.forceSinglePass = true;
  m.colorNode = min(mix(vec3(uP).mul(1.8), vec3(uRim).mul(1.3), uInk), hdrCap(uInk));
  m.name = 'fx-vkqt-spark';
  markBloom(m, 0.4 * VFX_BLOOM_K);
  return m;
}

/**
 * Trận đồ dưới đất. Gemini: bát quái (5 vòng, hai hình vuông chồng thành sao 8 cánh, 8 quẻ, 32 vạch) vẽ thủ tục trong fragment.
 * Mực: vòng nét cọ (enso) dày mỏng, hở một đoạn, vòng nhỏ đứt, nền loang mực.
 */
function circleMaterial(isInk = false): THREE.MeshBasicNodeMaterial {
  const uInk = float(isInk ? 1 : 0);
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: isInk ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  m.forceSinglePass = true;
  const f = instancedBufferAttribute(CI_ATTR) as N; // x = độ trong, y = seed
  const p = uv().sub(0.5).mul(2);
  const r = length(p);
  const a = atan(p.y, p.x);
  const TAU = Math.PI * 2;
  const line = (d: N, w: number) => float(1).sub(smoothstep(w, w * 2.2, abs(d)));
  // --- bát quái ---
  let g: N = line(r.sub(0.898), 0.012).add(line(r.sub(0.863), 0.005));
  g = g.add(line(r.sub(0.703), 0.005)).add(line(r.sub(0.469), 0.008)).add(line(r.sub(0.234), 0.004));
  const sq1 = line(max(abs(p.x), abs(p.y)).sub(0.494), 0.006).mul(step(r, 0.71));
  const u = p.x.add(p.y).mul(0.7071);
  const v = p.x.sub(p.y).mul(0.7071);
  const sq2 = line(max(abs(u), abs(v)).sub(0.494), 0.006).mul(step(r, 0.71));
  g = g.add(sq1).add(sq2);
  const sec = floor(a.div(TAU / 8).add(0.5)); // 0..7 (và -4..-1)
  const idx = floor(fract(sec.div(8)).mul(8).add(0.5)); // 0..7
  const tang = r.mul(sin(a.sub(idx.mul(TAU / 8))));
  let tri: N = float(0);
  for (let row = 0; row < 3; row++) {
    const rowR = 0.742 + row * 0.035;
    const bit = float(1).sub(fract(floor(idx.div(2 ** row)).div(2)).mul(2)); // 1 - ((i >> row) & 1)
    const inBar = step(abs(r.sub(rowR)), 0.009).mul(step(abs(tang), 0.07));
    const gap = float(1).sub(step(abs(tang), 0.012)).max(bit);
    tri = tri.add(inBar.mul(gap));
  }
  const ticks = step(fract(a.mul(32 / TAU)), 0.07).mul(step(abs(r.sub(0.51)), 0.025));
  g = g.add(tri).add(ticks.mul(0.7));
  const gemMask = min(g, 1);
  // --- enso mực ---
  const wob = vnoise(vec2(a.mul(3).add(f.y), 1.7)).sub(0.5).mul(0.06);
  const turn = fract(a.div(TAU).add(f.y.mul(0.13)));
  const thick = float(0.012).add(float(0.05).mul(pow(float(1).sub(turn), 1.3)));
  const gap2 = smoothstep(0.0, 0.05, turn).mul(smoothstep(0.0, 0.04, float(0.93).sub(turn)));
  const enso = float(1).sub(smoothstep(thick.mul(0.5), thick, abs(r.sub(0.82).sub(wob)))).mul(gap2);
  const dryI = smoothstep(0.2, 0.55, vnoise(vec2(a.mul(34).add(f.y), r.mul(70)))).mul(0.65).add(0.35);
  const inner = float(1).sub(smoothstep(0.012, 0.03, abs(r.sub(0.5).sub(wob)))).mul(step(0.5, vnoise(vec2(a.mul(5), f.y))));
  const washC = float(1).sub(smoothstep(0.0, 0.9, r.add(wob.mul(2)))).mul(0.2).mul(step(r, 1));
  const inkMask = min(enso.mul(dryI).add(inner.mul(0.6)).add(washC), 1);
  m.colorNode = min(mix(vec3(uP).mul(1.6), mix(vec3(uCore).mul(1.6), vec3(uBody), enso.mul(0.6)), uInk), hdrCap(uInk));
  m.opacityNode = mix(gemMask, inkMask, uInk).mul(f.x).mul(step(r, 1));
  m.name = 'fx-vkqt-circle';
  markBloom(m, 0.3 * VFX_BLOOM_K);
  return m;
}

/** Cự kiếm cộng sáng (vàng ở bản Gemini; bản mực: thân lam ngọc, viền bạc). */
function giantMaterial(isInk = false): THREE.MeshBasicNodeMaterial {
  const uInk = float(isInk ? 1 : 0);
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: isInk ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  m.forceSinglePass = true;
  const rim = pow(float(1).sub(abs(normalView.z)), 2);
  const ink = mix(vec3(uBody).mul(0.8), vec3(uRim), smoothstep(0.4, 0.95, rim)).mul(0.9);
  m.colorNode = min(mix(vec3(uS).mul(0.9), ink, uInk), hdrCap(uInk));
  m.opacityNode = uGiantA;
  m.name = 'fx-vkqt-giant';
  markBloom(m, 0.45 * VFX_BLOOM_K);
  return m;
}

/** Trụ sáng quanh cự kiếm (nón cụt hở): bản mực có sớ bút dọc. */
function beamMaterial(isInk = false): THREE.MeshBasicNodeMaterial {
  const uInk = float(isInk ? 1 : 0);
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: isInk ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  m.forceSinglePass = true;
  const ang = atan(positionLocal.z, positionLocal.x);
  const streak = smoothstep(0.2, 0.7, vnoise(vec2(ang.mul(5), positionLocal.y.mul(0.35)))).mul(0.7).add(0.3);
  const edge = exp(positionLocal.y.sub(9).abs().mul(-0.05)); // sáng dần về phía chân
  const col = mix(vec3(uP), mix(vec3(uBody), vec3(uRim), edge.mul(0.5)), uInk);
  m.colorNode = min(col.mul(mix(float(1.2), streak.mul(1.1), uInk)), hdrCap(uInk));
  m.opacityNode = uBeamA;
  m.name = 'fx-vkqt-beam';
  markBloom(m, 0.25 * VFX_BLOOM_K);
  return m;
}

// ---------- bố cục (thuần, kiểm thử được) ----------

export interface VkSword {
  /** Hover cục bộ: lùi sau người ra chiêu, lệch ngang, cao (chưa nhân KS). */
  back: number;
  lat: number;
  h: number;
  /** Điểm rơi cục bộ trong vùng chiêu (dịch từ tâm, mét). */
  tx: number;
  tz: number;
  /** Điểm điều khiển Bezier: nâng thêm (m) so với giữa đoạn hover→đích. */
  lift: number;
  spawn: number;
  launch: number;
  flight: number;
  dissolve: number;
  scale: number;
  phase: number;
  secondary: boolean;
}

/** Bố cục phi kiếm theo seed (cùng seed thì cùng chỗ). `r` = bán kính vùng chiêu (m); `secRate` = tỉ lệ kiếm màu phụ. */
export function vkLayout(seed: number, n: number, r: number, secRate = 0.28): VkSword[] {
  const rnd = seededRandom(seed);
  const out: VkSword[] = [];
  for (let i = 0; i < n; i++) {
    const norm = i / n;
    const tier = i % TIERS;
    const tierNorm = tier / (TIERS - 1);
    const fan = (rnd() - 0.5) * Math.PI * 0.92;
    const radius = 2.2 + tier * 1.15 + (rnd() - 0.5) * 0.45;
    const h = 2.0 + tier * 1.15 + Math.cos(fan) * 1.6 + (rnd() - 0.5) * 0.6;
    const ta = rnd() * Math.PI * 2;
    const tr = Math.sqrt(rnd()) * r * 0.85;
    const launch = 1.58 + norm * 0.92 + rnd() * 0.08;
    const flight = 0.34 + rnd() * 0.14;
    out.push({
      back: 1.2 + Math.cos(fan) * radius * 0.55 + tier * 0.35,
      lat: Math.sin(fan) * radius * 1.35,
      h,
      tx: Math.cos(ta) * tr,
      tz: Math.sin(ta) * tr,
      lift: 2.2 + rnd() * 2.4,
      spawn: 0.55 + tierNorm * 0.35 + rnd() * 0.25,
      launch,
      flight,
      dissolve: launch + flight + 1.45 + rnd() * 0.35,
      scale: 0.78 + rnd() * 0.42,
      phase: rnd() * Math.PI * 2,
      secondary: rnd() < secRate,
    });
  }
  return out;
}

/**
 * Hướng "sau lưng" của vòm kiếm. Demo Gemini nhìn ngang nên vòm nằm hẳn sau lưng; camera chéo của game nhìn từ phía sau lưng, vòm ở đó sẽ che người ra chiêu
 * và kiếm to sát màn hình. Nên quay trục vòm sang bên TRÁI màn hình (60° so với sau lưng) khi biết vị trí camera.
 */
export function fanYawFor(aimYaw: number, actor: { x: number; z: number }, cam?: { x: number; z: number }): number {
  const back = aimYaw + Math.PI;
  if (!cam) return back;
  const fx = actor.x - cam.x;
  const fz = actor.z - cam.z;
  const len = Math.hypot(fx, fz);
  if (len < 1e-3) return back;
  // phải màn hình (ngang) = (-fz, fx)/len; trục ngang 'lateral' của hướng sau = (cos back, -sin back)
  const rx = -fz / len;
  const rz = fx / len;
  const sideSign = Math.cos(back) * rx - Math.sin(back) * rz > 0 ? -1 : 1; // chọn nhánh hướng về trái màn hình
  return back + sideSign * (Math.PI / 3);
}

const easeOut3 = (x: number) => 1 - Math.pow(1 - x, 3);

/** Người ra chiêu theo tham chiếu sống (vị trí/hướng đọc mỗi khung; điểm tụ lực lấy từ chuôi kiếm nếu model có). */
export interface VkActor {
  x: number;
  y: number;
  z: number;
  yaw: number;
  model?: { bladePoints?(b: THREE.Vector3, t: THREE.Vector3): boolean };
}

export interface VkPlay {
  variant: VkVariant;
  actor: VkActor;
  /** Tâm và bán kính vùng chiêu (m). */
  cx: number;
  cz: number;
  r: number;
  seed: number;
  /** Số kiếm (≤ 200). */
  n?: number;
  /** Vị trí camera: vòm kiếm xoay sang nửa trái-phía-sau màn hình để không che người ra chiêu (camera chéo nhìn từ phía sau lưng). */
  cam?: { x: number; z: number };
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _d = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const FWD = new THREE.Vector3(0, 0, 1);

export class VanKiemFx {
  readonly group = new THREE.Group();
  private swords: Inst;
  private trails: Inst;
  private rings: Inst;
  private sparks: Inst;
  private circles: Inst;
  private giant: THREE.Mesh;
  private beam: THREE.Mesh;

  private active = false;
  private t = 0;
  private actor: VkActor | null = null;
  private lay: VkSword[] = [];
  private n = 0;
  private cx = 0;
  private cz = 0;
  private r = 10;
  private gyT = 0;
  private yaw = 0;
  /** Hướng 'sau lưng' của vòm kiếm (rad, 0 = +Z) và hệ cục bộ của nó. */
  private fanYaw = 0;
  private hover = new Float32Array(VK_SWORDS * 3);
  private quat = new Float32Array(VK_SWORDS * 4);
  private hit = new Uint8Array(VK_SWORDS);
  private giantHit = false;

  // vòng xung kích (vòng đệm)
  private ringAge = new Float32Array(MAX_RINGS);
  private ringMax = new Float32Array(MAX_RINGS);
  private ringLive = new Uint8Array(MAX_RINGS);
  private ringPos = new Float32Array(MAX_RINGS * 3);
  private ringScale = new Float32Array(MAX_RINGS);
  private ringSeed = new Float32Array(MAX_RINGS);
  private ringCursor = 0;
  private ringHi = 0;

  // tia lửa / hạt (vòng đệm). kind 0 = đạn tự do, 1 = hạt tụ lực bay về điểm neo
  private sp = new Float32Array(MAX_SPARKS * 12); // pos3 vel3 age maxAge gravity scale kind swirl
  private spLive = new Uint8Array(MAX_SPARKS);
  private spCursor = 0;
  private spHi = 0;

  private rnd = Math.random;
  readonly ink: boolean;

  /** `ink`: bản Thủy Mặc (pha trộn thường, nét cọ/loang mực); không: bản Gemini (cộng sáng). Cờ `?vkqt` cố định cả phiên nên chỉ dựng một bản. */
  constructor(ink = false) {
    this.ink = ink;
    const jian = jianGeometry();
    this.swords = new Inst(jian, swordMaterial(ink), VK_SWORDS, SW_ATTR);
    this.trails = new Inst(trailGeometry(), trailMaterial(ink), VK_SWORDS, TR_ATTR, 1);
    const flat = flatGeometry();
    this.rings = new Inst(flat, ringMaterial(ink), MAX_RINGS, RG_ATTR, 2);
    this.circles = new Inst(flat, circleMaterial(ink), 2, CI_ATTR, -1);
    this.sparks = new Inst(new THREE.OctahedronGeometry(0.065, 0), sparkMaterial(ink), MAX_SPARKS, null, 3);
    this.giant = new THREE.Mesh(jian, giantMaterial(ink));
    this.giant.scale.setScalar(6.5 * KS);
    this.giant.rotation.x = Math.PI / 2;
    this.giant.frustumCulled = false;
    const holder = new THREE.Group();
    holder.add(this.giant);
    const beamGeo = new THREE.CylinderGeometry(0.18, 0.9, 18, 12, 1, true);
    this.beam = new THREE.Mesh(beamGeo, beamMaterial(ink));
    this.beam.position.y = 9;
    this.beam.frustumCulled = false;
    holder.add(this.beam);
    holder.visible = false;
    holder.name = 'vkqt-giant';
    this.holder = holder;
    this.group.add(this.circles.mesh, this.swords.mesh, this.trails.mesh, this.rings.mesh, this.sparks.mesh, holder);
    this.group.name = 'vkqt';
  }

  private holder: THREE.Group;

  /** Vẽ ấm mọi lưới vài khung (không thấy gì) để biên dịch shader trước lần dùng đầu. */
  prewarm(): void {
    for (const s of [this.swords, this.trails, this.rings, this.sparks, this.circles]) {
      (s.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 1;
      s.mesh.visible = true;
    }
    this.holder.visible = true;
    this.holder.position.set(0, -1000, 0);
    uGiantA.value = 0;
    uBeamA.value = 0;
    this.warm = 3;
  }
  private warm = 0;

  play(o: VkPlay): void {
    this.clear();
    this.actor = o.actor;
    this.cx = o.cx;
    this.cz = o.cz;
    this.r = Math.max(2, o.r);
    this.gyT = groundAt(o.cx, o.cz);
    this.yaw = Math.atan2(o.cx - o.actor.x, o.cz - o.actor.z);
    this.fanYaw = fanYawFor(this.yaw, o.actor, o.cam);
    this.n = Math.min(VK_SWORDS, Math.max(8, o.n ?? VK_SWORDS));
    this.lay = vkLayout(o.seed, this.n, this.r, o.variant === 'ink' ? 0.1 : 0.28);
    const rnd = seededRandom(o.seed ^ 0x5bd1e995);
    this.rnd = rnd;
    for (let i = 0; i < this.n; i++) {
      const s = this.lay[i]!;
      SW_ATTR.setXYZW(i, s.secondary ? 1 : 0, 1, rnd() * 50, 0);
      TR_ATTR.setXYZW(i, 0, rnd() * 50, 0, 0);
      this.hit[i] = 0;
    }
    this.giantHit = false;
    this.t = 0;
    this.active = true;
    this.warm = 0;
  }

  /** Tụ lực: điểm neo (chuôi kiếm nếu có, không thì ngực). */
  private anchor(out: THREE.Vector3): THREE.Vector3 {
    const a = this.actor!;
    if (a.model?.bladePoints?.(out, _b)) return out;
    return out.set(a.x, a.y + 1.15, a.z);
  }

  private spawnSpark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, grav: number, scale: number, kind = 0, swirl = 0): void {
    const i = this.spCursor;
    this.spCursor = (i + 1) % MAX_SPARKS;
    const o = i * 12;
    const S = this.sp;
    S[o] = x;
    S[o + 1] = y;
    S[o + 2] = z;
    S[o + 3] = vx;
    S[o + 4] = vy;
    S[o + 5] = vz;
    S[o + 6] = 0;
    S[o + 7] = life;
    S[o + 8] = grav;
    S[o + 9] = scale;
    S[o + 10] = kind;
    S[o + 11] = swirl;
    this.spLive[i] = 1;
    if (i + 1 > this.spHi) this.spHi = i + 1;
  }

  private spawnRing(x: number, y: number, z: number, scale: number, life: number): void {
    const i = this.ringCursor;
    this.ringCursor = (i + 1) % MAX_RINGS;
    this.ringLive[i] = 1;
    this.ringAge[i] = 0;
    this.ringMax[i] = life;
    this.ringScale[i] = scale;
    this.ringPos[i * 3] = x;
    this.ringPos[i * 3 + 1] = y;
    this.ringPos[i * 3 + 2] = z;
    this.ringSeed[i] = this.rnd() * 50;
    if (i + 1 > this.ringHi) this.ringHi = i + 1;
  }

  /** Bước thời gian (giây trình diễn). */
  update(dt: number): void {
    if (this.warm > 0) {
      this.warm--;
      if (this.warm === 0 && !this.active) {
        for (const s of [this.swords, this.trails, this.rings, this.sparks, this.circles]) s.sync(0);
        this.holder.visible = false;
      }
    }
    if (!this.active && this.ringHi === 0 && this.spHi === 0) return;
    if (this.active) this.stepSwarm(dt);
    this.stepRings(dt);
    this.stepSparks(dt);
    if (!this.active) {
      this.swords.sync(0);
      this.trails.sync(0);
      this.circles.sync(0);
      this.holder.visible = false;
    }
  }

  private stepSwarm(dt: number): void {
    const t = (this.t += dt);
    const a = this.actor!;
    // `back` = hướng sau lưng của vòm; lệch ngang theo (cos, -sin)
    const sx = -Math.sin(this.fanYaw);
    const cz = -Math.cos(this.fanYaw);
    const ground = a.y; // chân người ra chiêu (y = mặt đất dưới chân)
    // --- trận đồ: dưới chân người ra chiêu, và vùng chiêu ---
    const cin = easeOut3(Math.min(1, t / VK_T.circleIn));
    const cout = t > VK_T.circleOut ? Math.max(0, 1 - (t - VK_T.circleOut) / 1.1) : 1;
    const calpha = cin * cout * (0.78 + Math.sin(t * 7) * 0.12);
    const rc = 3.4 * KS * Math.max(0.001, cin);
    _m.compose(_p.set(a.x, ground + 0.05, a.z), _q.setFromAxisAngle(_s.set(0, 1, 0), t * 0.65), _s.set(rc, 1, rc));
    this.circles.mesh.setMatrixAt(0, _m);
    CI_ATTR.setXYZW(0, calpha, 3.1, 0, 0);
    const rt = Math.max(0.001, this.r * 1.14 * cin);
    _m.compose(_p.set(this.cx, this.gyT + 0.05, this.cz), _q.setFromAxisAngle(_s.set(0, 1, 0), -t * 0.45), _s.set(rt, 1, rt));
    this.circles.mesh.setMatrixAt(1, _m);
    CI_ATTR.setXYZW(1, calpha * 0.9, 7.7, 0, 0);
    this.circles.sync(2);

    // --- tụ lực: hạt bay về chuôi kiếm người ra chiêu ---
    if (t < VK_T.chargeEnd && this.rnd() < 0.55 * dt * 60) {
      const ang = this.rnd() * Math.PI * 2;
      const rad = (0.9 + this.rnd() * 2.4) * KS;
      this.spawnSpark(a.x + Math.cos(ang) * rad, ground + 0.1 + this.rnd() * 1.2, a.z + Math.sin(ang) * rad, 0, 0, 0, 0.85, 0, 0.85 * KS, 1, (this.rnd() - 0.5) * 1.6);
    }

    // --- phi kiếm ---
    let nTr = 0;
    for (let i = 0; i < this.n; i++) {
      const s = this.lay[i]!;
      const hi = i * 3;
      if (t < s.launch) {
        // hover bám người ra chiêu
        this.hover[hi] = a.x - sx * s.back * KP + cz * s.lat * KP;
        this.hover[hi + 1] = ground + s.h * KP;
        this.hover[hi + 2] = a.z - cz * s.back * KP - sx * s.lat * KP;
      }
      const tx = this.cx + s.tx;
      const tz = this.cz + s.tz;
      const ty = groundAt(tx, tz);
      if (t < s.spawn) {
        this.swords.mesh.setMatrixAt(i, ZERO);
        this.trails.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      if (t < s.launch) {
        const appear = Math.min(1, (t - s.spawn) / 0.28);
        const sc = easeOut3(appear) * s.scale * KS * KHOVER;
        const bob = Math.sin(t * 8.5 + s.phase) * 0.12;
        _p.set(this.hover[hi]!, this.hover[hi + 1]! + bob, this.hover[hi + 2]!);
        _d.set(tx - _p.x, ty - _p.y, tz - _p.z).normalize();
        _q.setFromUnitVectors(FWD, _d);
        _m.compose(_p, _q, _s.setScalar(sc));
        this.swords.mesh.setMatrixAt(i, _m);
        this.trails.mesh.setMatrixAt(i, ZERO);
        SW_ATTR.array[i * 4 + 1] = 0.6 + 0.4 * appear;
      } else if (t < s.launch + s.flight) {
        const u = (t - s.launch) / s.flight;
        const ue = u * u * (1.2 - 0.2 * u);
        const inv = 1 - ue;
        const px = this.hover[hi]!;
        const py = this.hover[hi + 1]!;
        const pz = this.hover[hi + 2]!;
        // Rơi dốc từ trên cao (camera chéo ~35°: đường Bezier phẳng đọc như vệt ngang): điểm điều khiển nằm gần phía trên đích.
        const cxp = tx + (px - tx) * VK_DIVE;
        const cyp = Math.max(py, ty) + VK_DIVE_H + s.lift * KP;
        const czp = tz + (pz - tz) * VK_DIVE;
        _p.set(
          inv * inv * px + 2 * inv * ue * cxp + ue * ue * tx,
          inv * inv * py + 2 * inv * ue * cyp + ue * ue * ty,
          inv * inv * pz + 2 * inv * ue * czp + ue * ue * tz,
        );
        _d.set(2 * inv * (cxp - px) + 2 * ue * (tx - cxp), 2 * inv * (cyp - py) + 2 * ue * (ty - cyp), 2 * inv * (czp - pz) + 2 * ue * (tz - czp)).normalize();
        _q.setFromUnitVectors(FWD, _d);
        this.quat[i * 4] = _q.x;
        this.quat[i * 4 + 1] = _q.y;
        this.quat[i * 4 + 2] = _q.z;
        this.quat[i * 4 + 3] = _q.w;
        const k = s.scale * KS;
        _m.compose(_p, _q, _s.set(k, k, k * 1.15));
        this.swords.mesh.setMatrixAt(i, _m);
        SW_ATTR.array[i * 4 + 1] = 1.2;
        _m.compose(_p, _q, _s.set(k, k, k * (0.9 + ue * 0.9)));
        this.trails.mesh.setMatrixAt(i, _m);
        TR_ATTR.array[i * 4] = 1;
      } else {
        if (!this.hit[i]) {
          this.hit[i] = 1;
          if (this.rnd() < 0.45) this.spawnRing(tx, ty + 0.06, tz, (0.9 + this.rnd() * 0.7) * KS, 0.45);
          for (let k = 0; k < 2; k++) {
            const sa = this.rnd() * Math.PI * 2;
            const spd = 2 + this.rnd() * 4.5;
            this.spawnSpark(tx, ty + 0.15, tz, Math.cos(sa) * spd, 2.5 + this.rnd() * 4.5, Math.sin(sa) * spd, 0.55, -16, 0.9 * KS);
          }
        }
        this.trails.mesh.setMatrixAt(i, ZERO);
        const dd = 0.65;
        if (t < s.dissolve + dd) {
          let sc = s.scale * KS;
          let glow = 1;
          if (t > s.dissolve) {
            const dk = (t - s.dissolve) / dd;
            sc *= 1 - dk;
            glow = 1 - dk * 0.5;
            if (this.rnd() < 0.03 * dt * 60) this.spawnSpark(tx, ty + 0.5, tz, (this.rnd() - 0.5) * 0.6, 1.8 + this.rnd() * 2, (this.rnd() - 0.5) * 0.6, 0.75, 0.8, 0.75 * KS);
          }
          _q.set(this.quat[i * 4]!, this.quat[i * 4 + 1]!, this.quat[i * 4 + 2]!, this.quat[i * 4 + 3]!);
          _m.compose(_p.set(tx, ty + 0.35 * KS, tz), _q, _s.setScalar(Math.max(0.001, sc)));
          this.swords.mesh.setMatrixAt(i, _m);
          SW_ATTR.array[i * 4 + 1] = glow;
        } else this.swords.mesh.setMatrixAt(i, ZERO);
      }
      nTr = i + 1;
    }
    this.swords.sync(this.n);
    this.trails.sync(nTr);

    // --- cự kiếm ---
    if (t >= VK_T.giantIn && t <= VK_T.giantEnd) {
      this.holder.visible = true;
      if (t < VK_T.giantFall) {
        const p = (t - VK_T.giantIn) / 0.1;
        this.holder.position.set(this.cx, this.gyT + 19, this.cz);
        this.holder.scale.setScalar(Math.max(0.001, easeOut3(p)));
        uGiantA.value = 0.85 * p;
        uBeamA.value = 0.25 * p;
      } else if (t < VK_T.giantHit) {
        const p = (t - VK_T.giantFall) / (VK_T.giantHit - VK_T.giantFall);
        this.holder.position.set(this.cx, this.gyT + 19 + (3.2 - 19) * p * p, this.cz);
        this.holder.scale.setScalar(1);
        uGiantA.value = 0.95;
        uBeamA.value = 0.45;
      } else {
        if (!this.giantHit) {
          this.giantHit = true;
          this.spawnRing(this.cx, this.gyT + 0.08, this.cz, this.r * 1.25, 0.9);
          this.spawnRing(this.cx, this.gyT + 0.1, this.cz, this.r * 0.75, 0.65);
          for (let k = 0; k < 36; k++) {
            const an = this.rnd() * Math.PI * 2;
            const sp = 4 + this.rnd() * 9;
            this.spawnSpark(this.cx, this.gyT + 0.3, this.cz, Math.cos(an) * sp, 4 + this.rnd() * 7.5, Math.sin(an) * sp, 0.95, -15, 1.6 * KS);
          }
        }
        this.holder.position.set(this.cx, this.gyT + 3.2, this.cz);
        const fade = t > VK_T.giantFade ? Math.max(0, 1 - (t - VK_T.giantFade) / 1) : 1;
        uGiantA.value = 0.9 * fade;
        uBeamA.value = 0.35 * fade;
      }
    } else this.holder.visible = false;

    if (t >= VK_TOTAL) {
      this.active = false;
      this.holder.visible = false;
    }
  }

  private stepRings(dt: number): void {
    if (this.ringHi === 0) {
      if (this.rings.n) this.rings.sync(0);
      return;
    }
    let hi = 0;
    for (let i = 0; i < this.ringHi; i++) {
      if (!this.ringLive[i]) {
        this.rings.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const age = this.ringAge[i]! + dt;
      this.ringAge[i] = age;
      if (age >= this.ringMax[i]!) {
        this.ringLive[i] = 0;
        this.rings.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const p = age / this.ringMax[i]!;
      const sc = easeOut3(p) * this.ringScale[i]!;
      _m.compose(_p.set(this.ringPos[i * 3]!, this.ringPos[i * 3 + 1]!, this.ringPos[i * 3 + 2]!), _q.identity(), _s.set(sc, 1, sc));
      this.rings.mesh.setMatrixAt(i, _m);
      RG_ATTR.setXYZW(i, p, this.ringSeed[i]!, 1, 0);
      hi = i + 1;
    }
    this.ringHi = hi;
    this.rings.sync(hi);
  }

  private stepSparks(dt: number): void {
    if (this.spHi === 0) {
      if (this.sparks.n) this.sparks.sync(0);
      return;
    }
    const S = this.sp;
    let hi = 0;
    if (this.active && this.actor) this.anchor(_a);
    for (let i = 0; i < this.spHi; i++) {
      if (!this.spLive[i]) {
        this.sparks.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const o = i * 12;
      const age = S[o + 6]! + dt;
      S[o + 6] = age;
      const life = S[o + 7]!;
      if (age >= life) {
        this.spLive[i] = 0;
        this.sparks.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const p = age / life;
      let x = S[o]!;
      let y = S[o + 1]!;
      let z = S[o + 2]!;
      if (S[o + 10] === 1) {
        // hạt tụ lực: xoắn bay về điểm neo (gia tốc dần), nhỏ dần khi tới
        const k = p * p * (3 - 2 * p);
        const swirl = S[o + 11]! * (1 - k) * Math.sin(p * 6);
        const w = Math.min(1, dt * (2 + 9 * p));
        x += (_a.x - x) * w;
        y += (_a.y - y) * w;
        z += (_a.z - z) * w;
        S[o] = x;
        S[o + 1] = y;
        S[o + 2] = z;
        const sc = S[o + 9]! * (p < 0.2 ? p / 0.2 : 1 - (p - 0.2) * 0.9);
        _m.compose(_p.set(x + swirl * Math.cos(this.yaw), y, z - swirl * Math.sin(this.yaw)), _q.setFromEuler(_e.set(age * 5, age * 3, 0)), _s.setScalar(Math.max(0.001, sc)));
      } else {
        const damp = 1 - 1.2 * dt;
        const vx = S[o + 3]! * damp;
        const vy = (S[o + 4]! + S[o + 8]! * dt) * damp;
        const vz = S[o + 5]! * damp;
        x += vx * dt;
        y += vy * dt;
        z += vz * dt;
        const floorY = this.gyT + 0.05;
        S[o + 3] = vx;
        S[o + 4] = y < floorY ? vy * -0.35 : vy;
        S[o + 5] = vz;
        if (y < floorY) y = floorY;
        S[o] = x;
        S[o + 1] = y;
        S[o + 2] = z;
        _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(age * 5, age * 3, 0)), _s.setScalar(Math.max(0.001, S[o + 9]! * (1 - p))));
      }
      this.sparks.mesh.setMatrixAt(i, _m);
      hi = i + 1;
    }
    this.spHi = hi;
    this.sparks.sync(hi);
  }

  /** Bỏ trận đang chạy (đổi room, chiêu mới thay). Lưới và material giữ lại. */
  clear(): void {
    this.active = false;
    this.actor = null;
    this.giantHit = false;
    this.ringLive.fill(0);
    this.spLive.fill(0);
    this.ringHi = Math.max(this.ringHi, 0);
    this.holder.visible = false;
    for (let i = 0; i < this.ringHi; i++) this.rings.mesh.setMatrixAt(i, ZERO);
    for (let i = 0; i < this.spHi; i++) this.sparks.mesh.setMatrixAt(i, ZERO);
    for (let i = 0; i < this.n; i++) {
      this.swords.mesh.setMatrixAt(i, ZERO);
      this.trails.mesh.setMatrixAt(i, ZERO);
    }
    this.ringHi = 0;
    this.spHi = 0;
    this.n = 0;
    for (const s of [this.swords, this.trails, this.rings, this.sparks, this.circles]) s.sync(0);
  }

  /** Số instance đang dùng (đo đạc/kiểm thử). */
  stats(): { active: boolean; t: number; swords: number; trails: number; rings: number; sparks: number; draws: number } {
    const vis = [this.swords, this.trails, this.rings, this.sparks, this.circles].filter((s) => s.mesh.visible).length + (this.holder.visible ? 2 : 0);
    return { active: this.active, t: this.t, swords: this.swords.n, trails: this.trails.n, rings: this.rings.n, sparks: this.sparks.n, draws: vis };
  }
}

let inst: VanKiemFx | null = null;
/** Singleton lười: chỉ dựng khi cờ `?vkqt` bật và chiêu được gọi/ấm lần đầu (mặc định không tốn gì). */
export function vanKiem(variant: VkVariant = 'gemini'): VanKiemFx {
  return (inst ??= new VanKiemFx(variant === 'ink'));
}
export function vanKiemIfAny(): VanKiemFx | null {
  return inst;
}
