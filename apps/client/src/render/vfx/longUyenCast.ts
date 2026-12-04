// VFX chiến đấu "Âm Dương Long Uyên Kiếm" (PR9 chế độ hành động): port phần hình của bản nguồn WebGL người dùng gửi (4 phong cách):
//   - thái cực trận dưới đất: thái cực xoay ở tâm + vòng bát quái phù văn xoay ngược + gợn sóng đồng tâm (tụ vào khi tụ khí, lan ra sau khi phát);
//   - sóng xung kích: vành lan trên đất lúc phát chiêu;
//   - lưỡi trăng kiếm khí: mọc theo đường vung, bay tới mục tiêu, tan bằng nhiễu (viền sáng ở mép tan).
// Hai draw call cố định (chỉ khi có hiệu ứng sống): MỘT `InstancedMesh` trận đồ + sóng xung kích (tối đa `GROUND_CAP` trận cùng lúc), MỘT `InstancedMesh`
// lưỡi trăng (tối đa `CRESCENT_CAP`). Hạt (linh khí âm/dương) đi qua `PARTICLES` dùng chung ở `game/fx/longUyenFx.ts`, không thêm draw call.
// Màu theo phong cách là thuộc tính từng instance (kiếm của mình theo Cài đặt, đối thủ luôn `thuymac`): một vật liệu vẽ được cả 4 phong cách cùng lúc.
// Trộn màu kiểu "nhân alpha sẵn" như vật liệu kiếm (render/weapons/longUyen/materials.ts): phần mực trộn thường, phần sáng (phong cách tối) cộng sáng
// với alpha = 0; mỗi lớp cộng sáng ≤ nửa trần HDR (`FX_MAX_HDR` 2,4) nên trận + lưỡi + hạt chồng nhau vẫn ≤ 2,4.
// KHÔNG `MeshBasicNodeMaterial` (hỏng dưới MRT bloom trên WebGL2): `MeshStandardNodeMaterial` tắt đèn. Shader chỉ đọc `uv()` + thuộc tính instance.
// Chỉ là hình: ai trúng, bao nhiêu sát thương do mô phỏng/server quyết.
import * as THREE from 'three/webgpu';
import { abs, atan, cameraNear, clamp, exp, float, floor, fract, instancedBufferAttribute, length, max, min, mix, modelViewProjection, pow, sin, smoothstep, step, uv, vec2, vec3, vec4 } from 'three/tsl';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { markUpload, type N, vnoise } from './common';
import { LONG_UYEN_STYLES, type LongUyenStyleKey } from '../weapons/longUyen/styles';

/** Số trận đồ / lưỡi trăng sống cùng lúc tối đa (mình + đối thủ Luận Đạo, chiêu chồng nhau). Quá thì bỏ hiệu ứng mới (không cướp chỗ cái đang chạy). */
export const GROUND_CAP = 4;
export const CRESCENT_CAP = 12;
/** Thời gian tan của trận đồ sau khi phát (giây hiệu ứng, bản nguồn 1,0 s) + thời gian lan của sóng xung kích. */
export const ARRAY_DISSOLVE = 1.0;
export const SHOCK_SEC = 0.5;
/** Bán kính trận đồ so với vùng vẽ (vùng vẽ = tầm lan tối đa của sóng xung kích). */
const ARRAY_FRAC = 0.5;
/** Nửa trần HDR cho mỗi lớp cộng sáng (kiếm + trận + lưỡi + hạt chồng nhau vẫn ≤ `FX_MAX_HDR`). */
const ADD_CAP = FX_MAX_HDR * 0.5;
/** Kéo độ sâu trận đồ về phía camera (m) để không chìm dưới chỗ đất gồ (xem `groundMaterial`). */
const DEPTH_PULL = 0.3;
/** Độ phủ tối đa của trận đồ (vạch cảnh báo vẽ sau, `renderOrder` cao hơn, vẫn nổi trên nó). */
const ARRAY_OPACITY = 0.8;

export interface LuArraySpec {
  x: number;
  y: number;
  z: number;
  /** Bán kính lan tối đa của sóng xung kích (m); trận đồ = một nửa. */
  radius: number;
  /** Thời gian tụ khí (giây hiệu ứng) trước khi phát (sóng xung kích + tan). */
  charge: number;
  style: LongUyenStyleKey;
  /** Hệ số thời gian (tốc độ phát lại x1/x2/x4). */
  rate: number;
  seed: number;
}

export interface LuCrescentSpec {
  /** Điểm xuất phát và điểm tới (m, thế giới; thường ngang ngực). */
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Chờ trước khi mọc (giây hiệu ứng). */
  delay: number;
  /** Thời gian bay tới `to` (lưỡi mọc theo đường vung trong ~60% đầu). */
  travel: number;
  /** Thời gian tan sau khi tới (tiếp tục trôi tới trước một đoạn ngắn). */
  linger: number;
  /** Nửa bề ngang lưỡi (m) lúc mọc và lúc tới. */
  size0: number;
  size1: number;
  /** Góc nghiêng quanh hướng bay (rad): 0 = nằm ngang, ± = chém chéo. */
  roll: number;
  /** Mọc từ mép phải sang trái (−1) hay ngược lại (1): theo chiều vung. */
  dir: 1 | -1;
  style: LongUyenStyleKey;
  rate: number;
  seed: number;
}

export interface ArrayInst extends LuArraySpec {
  t: number;
}
interface CrescentInst extends LuCrescentSpec {
  t: number;
}

/** Hình học instanced (`instanceCount` = số instance vẽ; `InstancedMesh.count` giữ nguyên sức chứa, bẫy r178). */
function instGeo(src: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  if (src.index) g.setIndex(src.index);
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.getAttribute(k));
  g.instanceCount = 0;
  return g;
}
const instAttr = (cap: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** Màu theo phong cách (dựng sẵn một lần). */
interface StyleCol {
  ripple: THREE.Color;
  rune: THREE.Color;
  slash: THREE.Color;
  light: number;
  add: number;
}
const STYLE_COL = Object.fromEntries(
  Object.entries(LONG_UYEN_STYLES).map(([k, s]) => [
    k,
    { ripple: new THREE.Color(s.ripple), rune: new THREE.Color(s.runeRing), slash: new THREE.Color(s.slash), light: s.light ? 1 : 0, add: s.slashAdditive ? 1 : 0 },
  ]),
) as Record<LongUyenStyleKey, StyleCol>;

function flatMat(name: string): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  m.name = name;
  // Màu đã nhân alpha trong shader; alpha = 0 ở phần cộng sáng ⇒ một lưới vừa trộn thường (mực) vừa cộng sáng (phong cách tối).
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.forceSinglePass = true;
  return m;
}

const ring = (x: N, c: N | number, w: number): N => float(1).sub(smoothstep(0, w, abs(x.sub(c))));
const rot2 = (p: N, a: N): N => vec2(p.x.mul(a.cos()).sub(p.y.mul(a.sin())), p.x.mul(a.sin()).add(p.y.mul(a.cos())));
const hash1 = (x: N): N => fract(sin(x.mul(91.7).add(17.3)).mul(43758.5453));
/** Lũy thừa an toàn WGSL/GLSL: tránh `pow(0, e)` hoặc số âm sinh NaN làm nổ bloom HalfFloat. */
const safePow = (x: N, e: N | number): N => pow(max(x, float(1e-5)), e);
/** Nén tiệm cận đỉnh sáng HDR giữ bão hòa màu thay vì cắt bệt trắng cứng ở trần `FX_MAX_HDR`. */
const softCapHDR = (col: N, knee = 1.55, slope = 0.34): N => {
  const k = float(knee);
  const peak = max(max(col.x, col.y), col.z);
  const excess = max(peak.sub(k), float(0));
  const softPeak = min(peak, k).add(excess.div(float(1).add(excess.mul(slope))));
  const scale = softPeak.div(max(peak, float(1e-5)));
  return min(col.mul(scale), vec3(FX_MAX_HDR));
};

// Thuộc tính instance của trận đồ: A = (t giây, tụ khí giây, seed, —), B = (màu gợn rgb, sáng), C = (màu phù văn rgb, cộng sáng)
function groundMaterial(A: THREE.InstancedBufferAttribute, B: THREE.InstancedBufferAttribute, Cc: THREE.InstancedBufferAttribute): THREE.MeshStandardNodeMaterial {
  const m = flatMat('long-uyen-array');
  const a = instancedBufferAttribute(A) as N;
  const b = instancedBufferAttribute(B) as N;
  const c = instancedBufferAttribute(Cc) as N;
  const t = a.x.toVar();
  const C = max(a.y, 0.05).toVar();
  const seed = a.z;
  const light = b.w;
  const add = c.w;
  // Kéo độ sâu về phía camera, giữ nguyên vị trí trên màn hình (chỉ đổi z của clip, w giữ): đất sân khấu không phẳng tuyệt đối nên tấm phẳng bán kính
  // vài mét bị nửa chìm dưới gò đất. Δz_clip = pull·near/w ≈ kéo `DEPTH_PULL` m theo tia nhìn (WebGPU; WebGL2 ~ một nửa), mọi khoảng cách camera.
  const mvp = modelViewProjection;
  m.vertexNode = vec4(mvp.x, mvp.y, mvp.z.sub(float(DEPTH_PULL).mul(cameraNear).div(max(mvp.w, 0.01))), mvp.w);
  const p = uv().sub(0.5).mul(2).toVar(); // vùng vẽ [-1,1]², 1 = tầm sóng xung kích
  const r = length(p).toVar();
  const charge = clamp(t.div(C), 0, 1).toVar();
  const after = max(t.sub(C), 0).toVar();
  // trận đồ hiện dần khi tụ khí, nở từ 0,8 → 1 bán kính, nảy nhẹ lúc phát
  const appear = smoothstep(0, 0.55, charge);
  const ra = float(ARRAY_FRAC).mul(mix(0.8, 1, smoothstep(0, 1, charge)).add(smoothstep(0, 0.12, after).mul(float(1).sub(smoothstep(0.12, 0.5, after))).mul(0.06)));
  const q = r.div(ra).toVar(); // bán kính trong hệ trận đồ (1 = vành ngoài)
  // tan: nhiễu theo vị trí, ngưỡng tăng dần sau khi phát; mép tan sáng
  const dis = clamp(after.sub(0.12).div(ARRAY_DISSOLVE), 0, 1).toVar();
  const nz = vnoise(p.mul(5.5).add(vec2(seed, seed.mul(1.7))))
    .mul(0.7)
    .add(vnoise(p.mul(13).add(seed)).mul(0.3))
    .mul(0.86)
    .add(0.1)
    .toVar();
  const keep = smoothstep(dis, dis.add(0.06), nz).toVar();
  const edgeBand = keep.mul(float(1).sub(smoothstep(dis.add(0.06), dis.add(0.16), nz))).mul(step(0.001, dis));
  const live = appear.mul(keep).toVar();

  // thái cực ở tâm: quay nhanh dần theo tụ khí (pha = t + 3·charge²), giữ quay chậm khi tan
  const spin = t.mul(1.1).add(charge.mul(charge).mul(3.2));
  const tu = rot2(p.div(ra.mul(0.3)), spin).toVar(); // đĩa thái cực bán kính 0,3 trận đồ
  const tr = length(tu);
  const dLo = length(tu.sub(vec2(0, -0.5)));
  const dHi = length(tu.sub(vec2(0, 0.5)));
  const yin0 = step(0, tu.x);
  const yin1 = mix(yin0, 1, step(dLo, 0.5));
  const yin2 = mix(yin1, 0, step(dHi, 0.5));
  const yin3 = mix(yin2, 0, step(dLo, 0.14));
  const yin = mix(yin3, 1, step(dHi, 0.14)).toVar();
  const disc = float(1).sub(smoothstep(0.93, 0.98, tr)).toVar();
  const tRim = ring(tr, 1.0, 0.06);

  // vòng bát quái: 8 quẻ (ba hào liền/đứt theo bit của số quẻ), xoay ngược
  const ang = atan(p.y, p.x);
  const TAU = Math.PI * 2;
  const ag = ang.add(t.mul(0.55)).add(charge.mul(1.6)).div(TAU).add(1).fract().mul(8).toVar(); // 0..8
  const sector = floor(ag);
  const s = fract(ag);
  const bit = (k: number): N => step(0.5, fract(floor(sector.div(2 ** k)).mul(0.5)));
  const bar = (k: number, qk: number): N => {
    const band = float(1).sub(smoothstep(0.018, 0.03, abs(q.sub(qk))));
    const span = smoothstep(0.16, 0.2, s).mul(float(1).sub(smoothstep(0.8, 0.84, s)));
    const gap = float(1).sub(float(1).sub(bit(k)).mul(step(0.43, s)).mul(step(s, 0.57)));
    return band.mul(span).mul(gap);
  };
  const bagua = bar(0, 0.5).add(bar(1, 0.585)).add(bar(2, 0.67)).toVar();
  const lines = ring(q, 0.42, 0.014).add(ring(q, 0.74, 0.012)).add(ring(q, 1.0, 0.018)).add(ring(q, 0.36, 0.01)).toVar();
  // dải phù văn ngoài (0,78..0,96): 24 ô, mỗi ô một nét dọc + nét ngang/chấm từ hash (không phải chữ đọc được), xoay cùng chiều thái cực
  const ag2 = ang.sub(t.mul(0.35)).sub(charge.mul(0.9)).div(TAU).add(1).fract().mul(24).toVar();
  const cell = floor(ag2);
  const cs = fract(ag2);
  const ch = clamp(q.sub(0.79).div(0.15), 0, 1);
  const inBand = step(0.78, q).mul(step(q, 0.95));
  const hA = hash1(cell.add(seed));
  const hB = hash1(cell.mul(1.37).add(seed).add(5.1));
  const vStroke = float(1).sub(smoothstep(0.05, 0.09, abs(cs.sub(0.5)))).mul(step(ch, hA.mul(0.6).add(0.4)));
  const hStroke = float(1).sub(smoothstep(0.04, 0.07, abs(ch.sub(mix(0.25, 0.7, step(0.5, hB)))))).mul(step(0.22, cs)).mul(step(cs, 0.78));
  const dot = float(1).sub(smoothstep(0.06, 0.1, length(vec2(cs.sub(0.5).mul(1.2), ch.sub(0.9)))));
  const runes = clamp(vStroke.add(hStroke.mul(step(0.35, hA))).add(dot.mul(step(hB, 0.4))), 0, 1).mul(inBand).toVar();

  // gợn sóng đồng tâm + 2 dải xoáy linh khí âm/dương tụ vào tâm Thái Cực khi tụ khí, bung ra khi phát
  const flow = mix(t.mul(-5), after.mul(7), step(0.001, after));
  const rip = safePow(sin(r.mul(30).add(flow)).mul(0.5).add(0.5), 6).mul(float(1).sub(smoothstep(0.85, 1.12, q))).mul(smoothstep(0.32, 0.45, q)).toVar();
  const swirl = safePow(sin(ang.mul(2).sub(q.mul(10)).add(t.mul(5.5))).mul(0.5).add(0.5), 5).mul(smoothstep(0.28, 0.45, q)).mul(float(1).sub(smoothstep(0.75, 1.05, q))).mul(charge).mul(float(1).sub(smoothstep(0, 0.25, after))).toVar();

  // sóng xung kích 2 tầng: vành chính sắc + vệt gợn theo sau + 8 tia kiếm khí bùng từ tâm lúc phát chiêu
  const sk = clamp(after.div(SHOCK_SEC), 0, 1);
  const rs = float(1).sub(safePow(float(1).sub(sk), 3));
  const rs2 = float(1).sub(safePow(float(1).sub(clamp(sk.mul(1.15).sub(0.08), 0, 1)), 2.5));
  const shockW = mix(0.065, 0.018, sk);
  const sNoise = smoothstep(0.2, 0.65, vnoise(vec2(ang.mul(6), r.mul(3.5).sub(after.mul(4.5))).add(seed))).mul(0.6).add(0.4).toVar();
  const shockMain = exp(abs(r.sub(rs)).div(shockW).negate().mul(2.4)).mul(float(1).sub(sk)).mul(step(0.0005, after)).mul(sNoise);
  const shockWake = exp(abs(r.sub(rs2)).div(shockW.mul(1.7)).negate().mul(2.0)).mul(float(1).sub(sk)).mul(step(0.03, after)).mul(0.48);
  const burstFlash = smoothstep(0, 0.04, after).mul(float(1).sub(smoothstep(0.04, 0.24, after))).toVar();
  const rays = safePow(abs(sin(ang.mul(4).add(seed))), 12).mul(float(1).sub(smoothstep(0.2, 0.98, r))).mul(burstFlash).mul(0.85).toVar();
  const shock = clamp(shockMain.add(shockWake), 0, 1.2).toVar();
  // nền mực mỏng dưới trận đồ: đọc được trên đất sáng (cả phong cách tối)
  const under = float(1).sub(smoothstep(0.9, 1.08, q)).mul(0.2).mul(live);
  // mép tan sáng chỉ trên nét của trận đồ (không loang ra nền)
  const edge = edgeBand.mul(clamp(disc.add(bagua).add(lines).add(runes).add(tRim), 0, 1)).mul(appear);

  const ripple = vec3(b.x, b.y, b.z);
  const rune = vec3(c.x, c.y, c.z);
  const paper = vec3(0.93, 0.91, 0.86);
  const ink = vec3(0.03, 0.035, 0.04);
  const yinA = disc.mul(yin).mul(live);
  const yangA = disc.mul(float(1).sub(yin)).mul(live);
  // Phong cách sáng (Thủy Mặc): mọi lớp trộn thường: mực (màu gợn) + giấy + kim tuyến (màu phù văn) + xoáy tụ khí & tia bùng lúc phát.
  const lA = yinA
    .mul(0.92)
    .add(yangA.mul(0.85))
    .add(bagua.mul(live).mul(0.92))
    .add(lines.mul(live).mul(0.78))
    .add(rip.mul(live).mul(0.32))
    .add(swirl.mul(live).mul(0.42))
    .add(shock.mul(0.8))
    .add(rays.mul(0.55))
    .add(tRim.mul(live).mul(0.92))
    .add(runes.mul(live).mul(0.95))
    .add(edge.mul(0.92))
    .add(under);
  const lC = ripple
    .mul(yinA.mul(0.92).add(bagua.mul(live).mul(0.92)).add(lines.mul(live).mul(0.78)).add(rip.mul(live).mul(0.32)).add(shock.mul(0.8)))
    .add(paper.mul(yangA.mul(0.85)))
    .add(rune.mul(tRim.mul(live).mul(0.92).add(runes.mul(live).mul(0.95)).add(swirl.mul(live).mul(0.42)).add(rays.mul(0.55)).add(edge.mul(0.92))))
    .add(ink.mul(under));
  // Phong cách tối (Ngân Long / Khắc Kim / U Minh): thêm lớp bóng mực dưới bát quái, phù văn & sóng xung kích để nổi sắc trên đất giấy sáng.
  const darkBack = clamp(bagua.add(runes).add(tRim).mul(live).add(shock.mul(0.7)).add(rays.mul(0.5)), 0, 1).mul(0.44);
  const dA = yinA.mul(0.88).add(under).add(darkBack);
  const dAdd = ripple
    .mul(yangA.mul(0.92).add(rip.mul(live).mul(0.58)).add(swirl.mul(live).mul(0.65)).add(shock.mul(1.2)).add(bagua.mul(live).mul(1.0)).add(lines.mul(live).mul(0.65)))
    .add(rune.mul(tRim.mul(live).add(runes.mul(live)).add(rays.mul(1.1)).add(edge.mul(1.35))));
  const dC = ink.mul(dA).add(min(dAdd, vec3(ADD_CAP)));
  const isAdd = add.mul(float(1).sub(light));
  // tổng độ phủ ≤ ARRAY_OPACITY (chuẩn hóa màu nhân sẵn theo cùng hệ số): vạch cảnh báo của địch dưới chân vẫn đọc được
  const rawA = mix(lA, dA, isAdd).toVar();
  const norm = min(float(1), float(ARRAY_OPACITY).div(max(rawA, ARRAY_OPACITY)));
  // Thủy Mặc: đỉnh sóng xung kích + tia bùng có sợi kim tuyến cộng sáng (alpha 0) nằm trên vành mực: lúc phát đọc rõ trên đất giấy.
  const crest = shock.mul(shock).mul(shock).add(rays.mul(0.65)).mul(float(1).sub(isAdd));
  m.colorNode = softCapHDR(mix(lC, dC, isAdd).mul(norm).add(min(rune.mul(crest.mul(1.12)), vec3(ADD_CAP))));
  m.opacityNode = clamp(rawA.mul(norm), 0, 1);
  markBloom(m, 0.48 * VFX_BLOOM_K);
  return m;
}

// Thuộc tính instance của lưỡi trăng: A = (mọc 0..1, tan 0..1, seed, chiều vung ±1), B = (màu kiếm khí rgb, sáng), C = (màu viền rgb, cộng sáng)
function crescentMaterial(A: THREE.InstancedBufferAttribute, B: THREE.InstancedBufferAttribute, Cc: THREE.InstancedBufferAttribute): THREE.MeshStandardNodeMaterial {
  const m = flatMat('long-uyen-crescent');
  const a = instancedBufferAttribute(A) as N;
  const b = instancedBufferAttribute(B) as N;
  const c = instancedBufferAttribute(Cc) as N;
  const sweep = a.x;
  const dis = a.y.toVar();
  const seed = a.z;
  const light = b.w;
  const add = c.w;
  const p = uv().sub(0.5).mul(2).toVar(); // +y = hướng bay, x = ngang lưỡi
  // trăng khuyết: trong đường tròn ngoài (tâm 0, r 0,95), ngoài đường tròn trong cùng cỡ lệch về sau 0,45 → dày 0,45 ở giữa, nhọn dần tới hai mũi (x ≈ ±0,92)
  const d1 = length(p).toVar();
  const d2 = length(p.sub(vec2(0, -0.45))).toVar();
  const outer = float(1).sub(smoothstep(0.93, 0.96, d1));
  const inner = smoothstep(0.93, 0.97, d2);
  const across = clamp(float(0.95).sub(d1).div(max(d2.sub(d1), 0.02)), 0, 1).toVar(); // 0 mép trước (sáng) → 1 mép sau (mực)
  const along = clamp(p.x.div(0.92).mul(a.w).mul(0.5).add(0.5), 0, 1).toVar(); // 0..1 theo chiều vung
  const tips = float(1).sub(smoothstep(0.8, 0.95, abs(p.x)).mul(0.6));
  // mọc dọc đường vung: phần đã vung tới hiện, đầu mút mềm
  const grown = float(1).sub(smoothstep(sweep.mul(1.15).sub(0.12), sweep.mul(1.15), along));
  const body = outer.mul(inner).mul(tips).mul(grown).toVar();
  // vệt cọ khô & tia khí xé đuôi (domain-warped) + sợi tia sáng chạy dọc lưỡi + vết rách nét cọ khô khi tan (dry-brush ink-tear erosion, vòng #52)
  const warp = vnoise(vec2(along.mul(4).add(seed), across.mul(7))).toVar();
  const streak = vnoise(vec2(along.mul(6.5).add(warp.mul(1.2)).add(seed), across.mul(16))).toVar();
  const dryBrush = vnoise(vec2(along.mul(3.2).add(warp.mul(0.9)).add(seed.mul(1.9)), across.mul(26).sub(dis.mul(3.5)))).toVar();
  const filament = safePow(float(1).sub(abs(streak.mul(2).sub(1))), 3.2).mul(float(1).sub(smoothstep(0.15, 0.72, across))).toVar();
  // pha tan: ưu tiên xé rách thành sợi lông cọ khô dọc theo đường vung từ đuôi tiến ra mép trước (across)
  const baseNz = vnoise(vec2(along.mul(7.5).add(warp.mul(0.8)), across.mul(3.5)).add(seed.mul(3.1)));
  const nz = baseNz
    .mul(0.46)
    .add(streak.mul(0.24))
    .add(dryBrush.mul(0.3))
    .mul(0.76)
    .add(float(1).sub(across).mul(0.18))
    .add(0.06)
    .toVar();
  const keep = smoothstep(dis, dis.add(0.065), nz);
  const dEdge = keep.mul(float(1).sub(smoothstep(dis.add(0.065), dis.add(0.19), nz))).mul(step(0.001, dis)).toVar();
  const shape = body.mul(keep).toVar();
  const lead = float(1).sub(smoothstep(0, 0.28, across)).toVar(); // mép trước
  const core = float(1).sub(smoothstep(0.03, 0.17, across)).toVar(); // sợi lõi sáng sát mép trước
  const trail = smoothstep(0.42, 1, across).toVar();
  // nhá sáng lúc lưỡi đang mọc (pha trúng), lắng lại khi đã vung hết
  const hot = float(1).add(float(1).sub(smoothstep(0.55, 1, sweep)).mul(0.45));

  const slash = vec3(b.x, b.y, b.z);
  const rim = vec3(c.x, c.y, c.z);
  const ink = vec3(0.03, 0.035, 0.04);
  // Thủy Mặc, hai lớp: (1) mực trộn thường: thân đặc từ mép trước tới giữa lưỡi, đuôi gãy thành vệt cọ khô sắc; (2) kim tuyến cộng sáng (alpha 0)
  // ở sợi lõi mép trước + sợi tia khí + mép tan rách cọ khô: vàng sáng trên nền mực đậm nên đọc rõ trên đất giấy.
  const tailBreak = smoothstep(0.24, 0.66, streak.mul(0.65).add(dryBrush.mul(0.35))).mul(0.9);
  const inkA = shape.mul(mix(float(0.96), tailBreak, trail)).toVar();
  const lA = clamp(inkA.add(dEdge.mul(body).mul(0.9)), 0, 1);
  const goldHot = mix(rim, vec3(1, 0.94, 0.78), core.mul(0.24));
  const lAdd = goldHot.mul(core.mul(1.25).add(lead.mul(0.28)).add(filament.mul(0.68)).mul(shape).mul(hot)).add(rim.mul(dEdge.mul(body).mul(1.08)));
  const lC = slash.mul(inkA).add(ink.mul(dEdge.mul(body).mul(0.9))).add(min(lAdd, vec3(ADD_CAP)));
  // Phong cách tối (Ngân Long / Khắc Kim / U Minh): thân cộng sáng có sợi tia năng lượng sắc + lớp mực nền đủ đậm để nổi bật trên sân giấy sáng.
  const glow = mix(slash, mix(slash, vec3(1), 0.62), lead)
    .mul(shape.mul(mix(1.22, 0.58, trail)))
    .add(mix(rim, vec3(1), 0.35).mul(filament.mul(shape).mul(hot).mul(0.95)))
    .add(rim.mul(dEdge.mul(body).mul(1.5)));
  const dA = shape.mul(mix(float(0.56), tailBreak.mul(0.48), trail));
  const dC = ink.mul(dA).add(min(glow, vec3(ADD_CAP)));
  const isAdd = add.mul(float(1).sub(light));
  m.colorNode = softCapHDR(mix(lC, dC, isAdd));
  m.opacityNode = clamp(mix(lA, dA, isAdd), 0, 1);
  markBloom(m, 0.58 * VFX_BLOOM_K);
  return m;
}

/** Đánh dấu `n` instance đầu cần tải lên (không cấp phát mảng mỗi khung). */
function mark(at: THREE.InstancedBufferAttribute, n: number): void {
  markUpload(at, n * at.itemSize);
}

class InstSet {
  readonly mesh: THREE.InstancedMesh;
  readonly A: THREE.InstancedBufferAttribute;
  readonly B: THREE.InstancedBufferAttribute;
  readonly C: THREE.InstancedBufferAttribute;
  constructor(geo: THREE.BufferGeometry, cap: number, mk: (a: THREE.InstancedBufferAttribute, b: THREE.InstancedBufferAttribute, c: THREE.InstancedBufferAttribute) => THREE.Material, name: string, order: number) {
    this.A = instAttr(cap);
    this.B = instAttr(cap);
    this.C = instAttr(cap);
    this.mesh = new THREE.InstancedMesh(instGeo(geo), mk(this.A, this.B, this.C), cap);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, ZERO);
  }
  /** Vẽ `n` instance đầu (các mảng đã ghi); 0 = ẩn lưới (không tốn draw call). `count` giữ = sức chứa (bẫy r178: không hạ `count`). */
  sync(n: number): void {
    this.mesh.visible = n > 0;
    if (n <= 0) return;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    mark(this.mesh.instanceMatrix, n);
    mark(this.A, n);
    mark(this.B, n);
    mark(this.C, n);
  }
  setStyle(i: number, st: StyleCol, slash: boolean): void {
    const c = slash ? st.slash : st.ripple;
    this.B.setXYZW(i, c.r, c.g, c.b, st.light);
    this.C.setXYZW(i, st.rune.r, st.rune.g, st.rune.b, st.add);
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const _s = new THREE.Vector3();
const _y = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const easeOut = (x: number): number => 1 - (1 - x) * (1 - x);

/** Hệ thống trận đồ + lưỡi trăng Long Uyên (singleton lười: `longUyenCast()`). */
export class LongUyenCastFx {
  readonly group = new THREE.Group();
  private ground: InstSet;
  private cres: InstSet;
  private readonly arrays: ArrayInst[] = [];
  private readonly crescents: CrescentInst[] = [];

  constructor() {
    this.group.name = 'long-uyen-cast';
    const plane = new THREE.PlaneGeometry(2, 2);
    plane.rotateX(-Math.PI / 2);
    const quad = new THREE.PlaneGeometry(2, 2);
    this.ground = new InstSet(plane, GROUND_CAP, groundMaterial, 'long-uyen-array', -2);
    this.cres = new InstSet(quad, CRESCENT_CAP, crescentMaterial, 'long-uyen-crescent', 4);
    this.group.add(this.ground.mesh, this.cres.mesh);
  }

  /** Số trận đồ / lưỡi trăng đang sống (đo đạc, kiểm thử). */
  get live(): { arrays: number; crescents: number } {
    return { arrays: this.arrays.length, crescents: this.crescents.length };
  }

  /** Thêm một trận đồ; trả về bản sống (gán `x/y/z` để bám người ra chiêu khi tụ khí), null nếu đã đầy (bỏ, không cướp chỗ). */
  spawnArray(s: LuArraySpec): ArrayInst | null {
    if (this.arrays.length >= GROUND_CAP) return null;
    const a = { ...s, t: 0 };
    this.arrays.push(a);
    return a;
  }

  /** Thêm một lưỡi trăng (false nếu đã đầy). */
  spawnCrescent(s: LuCrescentSpec): boolean {
    if (this.crescents.length >= CRESCENT_CAP) return false;
    this.crescents.push({ ...s, from: s.from.clone(), to: s.to.clone(), t: 0 });
    return true;
  }

  update(dt: number): void {
    const d = Math.min(Math.max(dt, 0), 0.1);
    // dọn tại chỗ (không `filter`/closure mỗi khung: vòng render không cấp phát)
    const arrays = this.arrays;
    let na = 0;
    // vòng chỉ số, không `for…of` (tầng JIT thấp cấp phát kết quả iterator mỗi bước)
    for (let i = 0; i < arrays.length; i++) {
      const a = arrays[i]!;
      if ((a.t += d * a.rate) < a.charge + Math.max(ARRAY_DISSOLVE + 0.15, SHOCK_SEC)) arrays[na++] = a;
    }
    arrays.length = na;
    const cres = this.crescents;
    let nc = 0;
    for (let i = 0; i < cres.length; i++) {
      const c = cres[i]!;
      if ((c.t += d * c.rate) < c.delay + c.travel + c.linger) cres[nc++] = c;
    }
    cres.length = nc;
    for (let i = 0; i < na; i++) {
      const a = arrays[i]!;
      _m.compose(_p.set(a.x, a.y + 0.05, a.z), _q.identity(), _s.set(a.radius, 1, a.radius));
      this.ground.mesh.setMatrixAt(i, _m);
      this.ground.A.setXYZW(i, a.t, a.charge, a.seed, 0);
      this.ground.setStyle(i, STYLE_COL[a.style], false);
    }
    let n = 0;
    for (let ci = 0; ci < cres.length; ci++) {
      const c = cres[ci]!;
      const lt = c.t - c.delay;
      if (lt < 0) continue; // chưa tới lúc mọc: không vẽ
      const k = Math.min(1, lt / c.travel);
      const fly = easeOut(k);
      _f.subVectors(c.to, c.from);
      const dist = _f.length() || 1;
      _f.divideScalar(dist);
      const drift = lt > c.travel ? easeOut(Math.min(1, (lt - c.travel) / c.linger)) * 1.1 : 0;
      _p.copy(c.from).addScaledVector(_f, dist * fly + drift);
      // khung: y = hướng bay, x = ngang lưỡi (nghiêng `roll` quanh hướng bay), z = pháp tuyến
      _r.crossVectors(_f, UP);
      if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0);
      _r.normalize().applyAxisAngle(_f, c.roll);
      _u.crossVectors(_r, _f).normalize();
      const size = c.size0 + (c.size1 - c.size0) * fly + drift * 0.25;
      _m.makeBasis(_r.multiplyScalar(size), _y.copy(_f).multiplyScalar(size), _u);
      _m.setPosition(_p);
      this.cres.mesh.setMatrixAt(n, _m);
      const sweep = Math.min(1, lt / Math.max(0.05, c.travel * 0.6));
      const dis = lt > c.travel ? Math.min(1, (lt - c.travel) / c.linger) : 0;
      this.cres.A.setXYZW(n, sweep, dis, c.seed, c.dir);
      this.cres.setStyle(n, STYLE_COL[c.style], true);
      n++;
    }
    this.ground.sync(this.arrays.length);
    this.cres.sync(n);
  }

  /** Xóa mọi hiệu ứng đang chạy (đổi trận, gỡ sân khấu). */
  clear(): void {
    this.arrays.length = 0;
    this.crescents.length = 0;
    this.ground.sync(0);
    this.cres.sync(0);
  }

  dispose(): void {
    this.clear();
    this.ground.dispose();
    this.cres.dispose();
    this.group.removeFromParent();
  }
}

let inst: LongUyenCastFx | null = null;
export function longUyenCast(): LongUyenCastFx {
  return (inst ??= new LongUyenCastFx());
}
export function longUyenCastIfAny(): LongUyenCastFx | null {
  return inst;
}
