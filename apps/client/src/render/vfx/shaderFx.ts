import * as THREE from 'three/webgpu';
import { positionWorld, texture, atan, float, length, max, min, mix, smoothstep, step, uv, vec2, vec3, floor, fract, abs } from 'three/tsl';
import { FLAGS } from '../../base/flags';
import { hash21, invSmooth, safePow, vnoise, type FxUniforms, type N } from './common';

/**
 * VFX shader-first (pilot `?fxsh=1`, tháng 11/2026): hình chiêu do FRAGMENT sinh bằng SDF + nhiễu fbm / domain-warp + tan theo ngưỡng,
 * không dùng sprite vẽ tay (kỹ thuật: gokayfem/glsl-studies, MIT; KHÔNG raymarch). Mesh chỉ là tấm vuông, `uv` 0..1 → `P` ∈ [-1, 1]².
 * Chạy như nhau trên WebGPU và WebGL2: chỉ dùng phép toán TSL cơ bản (không texture, không vòng lặp động, không derivative).
 *
 * Tham số theo lưới (như `brush`): `fxA` = (tiến độ k 0..1, ngưỡng tan giấy 0..1,1, seed, 0), `fxB` = (màu viền mực rgb, độ rách 0..1).
 * Ba builder: `shArcNodes` nhát chém cung (Kiếm Khí Trảm), `shRingNodes` sóng xung kích + nổ mực (Thiết Quyền Chấn Địa),
 * `shBoltNodes` tia sét gãy khúc lõi sáng viền mực (Lôi Ấn Kích). Mực = NormalBlending, lõi ngà + kim tuyến là điểm nhấn duy nhất sáng.
 */

const GOLD = new THREE.Color(0xb6a15a);
const IVORY = new THREE.Color(0xfff7e0);
const gold = () => vec3(GOLD.r, GOLD.g, GOLD.b);
const ivory = () => vec3(IVORY.r, IVORY.g, IVORY.b);

/**
 * Texture nhiễu 256 px sinh bằng mã lúc chạy (không file, không R2): tuần hoàn nên lát kín.
 * R = fbm (chu kỳ 4/8/16), G = sợi cọ kéo dài theo x (chu kỳ 3 × 48), B = fbm thứ hai lệch pha (cho domain warp), A = 1.
 * Thay fbm bằng hash 3 tầng (12 phép hash/điểm ảnh) bằng một lần lấy mẫu.
 */
const NOISE_N = 256;
let NOISE_TEX: THREE.DataTexture | null = null;
export function noiseData(n = NOISE_N): Uint8Array {
  const hash = (x: number, y: number, sd: number): number => {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(sd | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  /** Nhiễu giá trị tuần hoàn chu kỳ (px, py) ô trên cả ảnh, u v trong [0,1). */
  const vn = (u: number, v: number, px: number, py: number, sd: number): number => {
    const x = u * px;
    const y = v * py;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const wx = fx * fx * (3 - 2 * fx);
    const wy = fy * fy * (3 - 2 * fy);
    const h = (a: number, b: number) => hash(((a % px) + px) % px, ((b % py) + py) % py, sd);
    const a = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * wx;
    const b = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * wx;
    return a + (b - a) * wy;
  };
  const out = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const v = j / n;
      const f1 = (vn(u, v, 4, 4, 1) * 0.5 + vn(u, v, 8, 8, 2) * 0.25 + vn(u, v, 16, 16, 3) * 0.125) / 0.875;
      const f2 = (vn(u, v, 4, 4, 11) * 0.5 + vn(u, v, 8, 8, 12) * 0.25 + vn(u, v, 16, 16, 13) * 0.125) / 0.875;
      const br = vn(u, v, 3, 48, 21) * 0.65 + vn(u, v, 6, 96, 22) * 0.35;
      const k = (j * n + i) * 4;
      out[k] = Math.round(f1 * 255);
      out[k + 1] = Math.round(br * 255);
      out[k + 2] = Math.round(f2 * 255);
      out[k + 3] = 255;
    }
  return out;
}
function noiseTexture(): THREE.DataTexture {
  if (NOISE_TEX) return NOISE_TEX;
  const t = new THREE.DataTexture(noiseData(), NOISE_N, NOISE_N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  NOISE_TEX = t;
  return t;
}
/**
 * Làm mềm chỗ chạm sàn (bản VFX AAA, mặc định; `?fxq=0` hoặc `?fxsoft=0` tắt): mờ dần khi điểm ảnh sát mặt đất (độ cao thế giới < `softM` mét) thay vì cắt cứng trên sàn.
 * GHI CHÚ (1/12): bản đầu dùng `viewportLinearDepth` (đọc depth cảnh để mềm cả chỗ cắt thân địch) KHÔNG hoạt động trong đường ống
 * Thủy Mặc/Dạ Họa: `viewportDepthTexture` trả độ sâu của chính mảnh đang vẽ (gap ≡ 0, đo bằng màu debug), nên bỏ; sàn Sandbox/idle phẳng ở y = 0
 * nên dùng độ cao thế giới. Mềm theo thân địch cần pass depth riêng (chưa làm). `?fxsoft=0` tắt, hệ số nhân `softM`.
 */
const softFade = (softM: number): N => {
  if (!(FLAGS.fxsoft > 0)) return float(1);
  return smoothstep(0, softM * FLAGS.fxsoft, positionWorld.y);
};

/** Lấy mẫu texture nhiễu (đơn vị: 1 ô = 1 chu kỳ lát). */
const nt = (p: N): N => texture(noiseTexture(), p);

/** fbm tuần hoàn (0..1): kênh R. `p` đơn vị P; hệ số 0,31 khớp độ mịn của fbm hash cũ. */
const fbm = (p: N): N => nt(p.mul(0.31)).r;

/** Domain warp: méo tọa độ bằng hai fbm lệch pha, `amt` là biên độ (đơn vị P). Mép SDF sau đó tự rách như mực loang. */
const warp = (p: N, seed: N, amt: N): N => {
  const q = vec2(fbm(p.mul(1.7).add(seed)), fbm(p.mul(1.7).add(seed).add(vec2(5.2, 1.3))));
  return p.add(q.sub(0.5).mul(amt));
};

/** Tan theo sợi giấy chung: `e` nhiễu sợi 0..1; trả (alive, gold) như `paperErode` ở brush.ts (không tan khi erode ≈ 0). */
const erodeNodes = (P: N, seed: N, erode: N): { alive: N; goldBand: N } => {
  const fibre = vnoise(P.mul(15).add(seed.mul(3))).mul(0.55).add(vnoise(P.mul(5).sub(seed)).mul(0.45));
  const has = smoothstep(0.001, 0.02, erode);
  const alive = mix(float(1), smoothstep(erode.sub(0.05), erode, fibre), has);
  const goldBand = mix(float(0), alive.mul(float(1).sub(smoothstep(erode, erode.add(0.045), fibre))), has);
  return { alive, goldBand };
};

/** Nhát chém cung: lưỡi liềm mảnh SDF (đĩa ngoài trừ đĩa trong gần phẳng), quét theo trục x, vân cọ khô + khe giấy, mép đậm. */
export function shArcNodes(U: FxUniforms): { color: N; opacity: N } {
  const P = uv().sub(0.5).mul(2);
  const k = U.a.x;
  const seed = U.a.z;
  const rag = U.b.w;
  // Domain warp nhỏ (lưỡi liềm mảnh) + gợn dọc nét để mép rách như cọ lướt.
  const pw = warp(P, seed, rag.mul(0.07).add(0.035));
  const q = vec2(pw.x, pw.y.negate());
  // Lồi về +Z (q.y dương = phía +Z): đĩa ngoài R 1,0 đỉnh +0,4; đĩa trong R 1,3 đỉnh +0,12, cùng đi qua hai đầu nhọn x = ±0,95 → dày giữa, nhọn hai đầu.
  const sdf = max(length(q.sub(vec2(0, -0.6))).sub(1.0), length(q.sub(vec2(0, -1.19))).sub(1.31).negate());
  // s: tọa độ dọc nhát 0..1 (trái → phải), đầu nặng (s nhỏ), cuối khô.
  const s = P.x.mul(0.5).div(0.95).add(0.5);
  const head = min(float(1.08), k.div(0.3).mul(1.08));
  const reveal = float(1).sub(smoothstep(head.sub(0.08), head, s));
  // Vân cọ khô: sợi dọc theo nét (nhiễu kéo dài theo s, dày theo q.y), đứt nhiều dần về cuối nhát; luôn chừa vài khe giấy.
  const bristle = nt(vec2(s.mul(0.32).add(seed.mul(0.17)), q.y.mul(1.4).add(seed.mul(0.31)))).g;
  const streak = vnoise(vec2(s.mul(1.3).sub(seed), q.y.mul(16)));
  const dryK = smoothstep(0.05, 1, s).mul(0.7).add(0.26);
  const dry = float(1).sub(dryK.mul(smoothstep(0.36, 0.7, bristle.mul(0.6).add(streak.mul(0.4)))));
  const inside = float(1).sub(smoothstep(-0.008, 0.012, sdf));
  const depth = invSmooth(0, -0.2, sdf);
  // Loang mép đậm: mép dày mực, giữa là lớp loãng hơn.
  const edgeDark = smoothstep(-0.1, -0.004, sdf);
  const { alive, goldBand } = erodeNodes(P, seed, U.a.y);
  let color: N = mix(U.color, U.b.xyz, edgeDark.mul(0.9));
  // Lõi ngà ngắn ở mũi nhát lúc mới chém.
  const nearHead = float(1).sub(smoothstep(0, 0.3, abs(s.sub(head.mul(0.95)))));
  const core = safePow(float(1).sub(k), 1.4).mul(nearHead).mul(invSmooth(0, -0.12, sdf));
  color = mix(color, ivory(), min(core.mul(1.1), 0.95));
  color = mix(color, gold(), min(goldBand.mul(1.2), 1));
  const wash = mix(float(0.86), float(1), float(1).sub(depth).mul(0.6).add(edgeDark.mul(0.4)));
  const op = U.opacity.mul(inside).mul(dry).mul(reveal).mul(max(alive, goldBand.mul(0.9))).mul(wash).mul(softFade(0.5));
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/** Sóng xung kích + nổ mực: vòng loang rách lan ra, vết nứt tỏa, vẩy mực quanh vành, mảng loang trong tan dần. */
export function shRingNodes(U: FxUniforms): { color: N; opacity: N } {
  const P = uv().sub(0.5).mul(2);
  const k = U.a.x;
  const seed = U.a.z;
  const rag = U.b.w;
  const r0 = length(P);
  const ang = atan(P.y, P.x);
  const e = float(1).sub(safePow(float(1).sub(min(k.mul(2.3), 1)), 3));
  const R = max(e.mul(0.9), 0.002);
  const rw = r0.add(fbm(vec2(ang.mul(2.2).add(seed), r0.mul(3))).sub(0.5).mul(rag.mul(0.16).add(0.08)));
  const w = mix(float(0.15), float(0.04), e);
  const ring = float(1).sub(smoothstep(0, w, abs(rw.sub(R))));
  // Mảng loang trong vòng (nổ mực): ngưỡng theo fbm, tan dần.
  const insideK = float(1).sub(smoothstep(R.mul(0.55), R, rw));
  const blotN = fbm(P.mul(3.6).add(seed));
  const blot = smoothstep(0.52, 0.64, blotN.mul(0.8).add(insideK.mul(0.4))).mul(insideK).mul(float(1).sub(smoothstep(0.3, 0.85, k)));
  // Vết nứt tỏa: sợi theo góc, chỉ trong vòng, mảnh dần ra ngoài.
  const rays = vnoise(vec2(ang.mul(7.5).add(seed.mul(3)), r0.mul(2.2)));
  const crack = smoothstep(0.68, 0.75, rays).mul(smoothstep(0.08, 0.22, rw)).mul(float(1).sub(smoothstep(R.mul(0.8), R.mul(1.02), rw))).mul(float(1).sub(smoothstep(0.5, 1, k)));
  // Vẩy mực: chấm trên lưới ngẫu nhiên quanh vành.
  const g = P.mul(10);
  const cell = floor(g);
  const h = hash21(cell.add(seed));
  const jit = vec2(hash21(cell.add(11.3)), hash21(cell.add(7.7))).sub(0.5).mul(0.5);
  const dotD = length(fract(g).sub(0.5).sub(jit));
  const band = smoothstep(R.mul(0.8), R.mul(0.98), r0).mul(float(1).sub(smoothstep(R.mul(1.06), R.mul(1.24), r0)));
  const dots = float(1).sub(smoothstep(0.1, 0.2, dotD)).mul(step(0.84, h)).mul(band).mul(float(1).sub(smoothstep(0.55, 0.95, k)));
  const ink = max(max(ring, blot.mul(0.85)), max(crack.mul(0.9), dots));
  const fade = float(1).sub(smoothstep(0.62, 1, k)).mul(float(1).sub(smoothstep(0.93, 1, r0)));
  const { alive, goldBand } = erodeNodes(P, seed, U.a.y);
  let color: N = mix(U.color, U.b.xyz, min(ring.mul(0.55).add(blot.mul(0.5)).add(dots), 1));
  const flash = max(float(0), float(1).sub(k.mul(4))).mul(float(1).sub(smoothstep(0, 0.45, r0)));
  color = mix(color, ivory(), min(flash.mul(0.9), 0.9));
  color = mix(color, gold(), min(goldBand.mul(1.4).add(ring.mul(0.18).mul(smoothstep(0.7, 0.9, vnoise(vec2(ang.mul(18), seed))))), 1));
  const op = U.opacity.mul(ink).mul(fade).mul(max(alive, goldBand.mul(0.9)));
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/** Tia sét gãy khúc: đường gấp khúc theo hash, lõi ngà → thân → viền mực, nhánh rẽ, chớp tắt, vết mực chạm đất. Tấm đứng quay mặt về camera. */
export function shBoltNodes(U: FxUniforms): { color: N; opacity: N } {
  const P = uv().sub(0.5).mul(2);
  const v = uv().y;
  const k = U.a.x;
  const seed = U.a.z;
  const rag = U.b.w;
  const t = float(1).sub(v);
  // Đường chính: 9 đoạn thẳng nối đỉnh hash; chặn hai đầu để tia xuất phát và chạm đất đúng giữa tấm.
  const poly = (tt: N, sd: N, amp: N, segs: number): N => {
    const yy = tt.mul(segs).add(sd.mul(0.71));
    const i = floor(yy);
    const f = fract(yy);
    const a = hash21(vec2(i, sd)).sub(0.5);
    const b = hash21(vec2(i.add(1), sd)).sub(0.5);
    return mix(a, b, f).mul(2).mul(amp);
  };
  const env = smoothstep(0, 0.1, t).mul(smoothstep(0, 0.07, v));
  const xMain = poly(t, seed, float(0.5), 9).mul(env).add(vnoise(vec2(t.mul(40), seed)).sub(0.5).mul(0.035));
  const thick = mix(float(1), float(0.6), t);
  const jag = vnoise(vec2(t.mul(60).add(seed), P.x.mul(18))).sub(0.5).mul(rag.mul(0.05).add(0.02));
  const dMain = abs(P.x.sub(xMain)).mul(0.78).add(jag).div(thick);
  // Nhánh rẽ: xuất phát tại t = 0,38, đi lệch ra, mảnh hơn, tắt trước khi tới đất.
  const t0 = float(0.38);
  const x0 = poly(t0, seed, float(0.5), 9).mul(smoothstep(0, 0.1, t0));
  const tb = t.sub(t0);
  const xBr = x0.add(tb.mul(0.9)).add(poly(tb.mul(2.2), seed.add(3), float(0.22), 5).mul(smoothstep(0, 0.1, tb)));
  const brOn = smoothstep(0, 0.03, tb).mul(float(1).sub(smoothstep(0.26, 0.4, tb)));
  const dBr = abs(P.x.sub(xBr)).mul(0.78).add(jag).mul(1.9);
  const d = min(dMain, mix(float(9), dBr, brOn));
  const core = float(1).sub(smoothstep(0.02, 0.05, d));
  const bodyM = float(1).sub(smoothstep(0.05, 0.12, d));
  const outline = float(1).sub(smoothstep(0.11, 0.2, d));
  // Hiện từ trên xuống; chớp tắt theo bước thời gian rời rạc (sét chập chờn).
  const head = min(float(1.06), k.div(0.22).mul(1.06));
  const reveal = float(1).sub(smoothstep(head.sub(0.06), head, t));
  const flick = float(0.78).add(hash21(vec2(floor(k.mul(26)), seed)).mul(0.22));
  const { alive, goldBand } = erodeNodes(P, seed, U.a.y);
  // Vết mực chạm đất: đốm loang rách ở chân tia.
  const foot = length(vec2(P.x.sub(xMain.mul(0)), v.mul(2.6))).add(vnoise(vec2(P.x.mul(11), seed.add(v.mul(7)))).sub(0.5).mul(0.22));
  const splat = float(1).sub(smoothstep(0.2, 0.34, foot)).mul(smoothstep(0.05, 0.25, k));
  let color: N = mix(U.b.xyz, U.color, bodyM);
  color = mix(color, ivory(), core.mul(float(1).sub(smoothstep(0.5, 0.95, k)).mul(0.9).add(0.1)));
  color = mix(color, U.b.xyz, splat.mul(0.6));
  color = mix(color, gold(), min(goldBand.mul(1.4), 1));
  const inkA = max(outline, splat.mul(0.55));
  const op = U.opacity.mul(inkA).mul(reveal).mul(flick).mul(max(alive, goldBand.mul(0.9))).mul(softFade(0.35));
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/**
 * Trận đồ bát quái nằm đất (mảnh, mờ, mép cọ khô): vòng ngoài và vòng trong nét mảnh, tám quẻ ba vạch (liền/đứt theo số quẻ) giữa hai vòng,
 * vòng nhỏ ở tâm; kim tuyến CHỈ là tám chấm nhỏ ở vành. Vẽ dần theo góc, xoay chậm, tan theo giấy. Độ đục tối đa ≈ 0,6 để lộ nền/mây mực bên dưới.
 */
export function shArrayNodes(U: FxUniforms): { color: N; opacity: N } {
  const P = uv().sub(0.5).mul(2);
  const k = U.a.x;
  const seed = U.a.z;
  const rag = U.b.w;
  const TAU = Math.PI * 2;
  const pw = warp(P, seed, rag.mul(0.03).add(0.012));
  const r = length(pw);
  const ang0 = atan(pw.y, pw.x);
  const ang = ang0.add(k.mul(0.5));
  const head = min(float(1.05), k.div(0.4).mul(1.05));
  const along = ang0.div(TAU).add(0.5);
  const reveal = float(1).sub(smoothstep(head.sub(0.08), head, along));
  // Độ dày nét thay đổi dọc vòng (áp lực cọ) + vân khô từ texture nhiễu.
  const wob = nt(vec2(along.mul(1.7).add(seed.mul(0.21)), r.mul(0.9))).g.sub(0.5).mul(0.02);
  const dryTex = nt(vec2(along.mul(2.6).add(seed.mul(0.13)), r.mul(2.3)));
  const dryM = float(1).sub(smoothstep(0.5, 0.82, dryTex.g).mul(0.75));
  const ringOut = float(1).sub(smoothstep(0.006, 0.02, abs(r.sub(0.9).add(wob))));
  const ringIn = float(1).sub(smoothstep(0.005, 0.015, abs(r.sub(0.56).add(wob.mul(0.5)))));
  const core = float(1).sub(smoothstep(0.004, 0.012, abs(r.sub(0.13))));
  // Bát quái: sector i = 0..7, ba vạch ở r = 0,68 / 0,73 / 0,78; bit j của i = 1 → vạch liền, 0 → đứt giữa.
  const secf = ang.div(TAU).mul(8);
  const idx = floor(secf);
  const local = fract(secf).sub(0.5);
  const arcW = float(1).sub(smoothstep(0.26, 0.3, abs(local)));
  const bit = (j: number): N => fract(floor(idx.mul(1 / Math.pow(2, j))).mul(0.5)).mul(2).step(0.5).oneMinus();
  const line = (rj: number, j: number): N => {
    const rad = float(1).sub(smoothstep(0.004, 0.011, abs(r.sub(rj))));
    const gap = smoothstep(0.05, 0.08, abs(local));
    return rad.mul(arcW).mul(mix(gap, float(1), bit(j)));
  };
  const trig = max(max(line(0.68, 0), line(0.73, 1)), line(0.78, 2));
  const dotsA = fract(secf.add(0.5)).sub(0.5);
  const dots = float(1).sub(smoothstep(0.02, 0.04, length(vec2(abs(dotsA).mul(r).mul(TAU / 8), r.sub(0.9)))));
  const ink = max(max(ringOut.mul(0.85), ringIn.mul(0.7)), max(trig.mul(0.9), core.mul(0.7)));
  const { alive, goldBand } = erodeNodes(P, seed, U.a.y);
  let color: N = mix(U.color, U.b.xyz, min(ringOut.mul(0.5).add(trig.mul(0.4)), 1));
  const flash = max(float(0), float(1).sub(k.mul(5))).mul(float(1).sub(smoothstep(0, 0.35, r)));
  color = mix(color, ivory(), min(flash.mul(0.8), 0.8));
  color = mix(color, gold(), min(dots.mul(1.2).add(goldBand.mul(1.2)), 1));
  const op = U.opacity.mul(max(ink.mul(dryM).mul(0.6), dots.mul(0.9))).mul(reveal).mul(max(alive, goldBand.mul(0.9))).mul(float(1).sub(smoothstep(0.96, 1, r)));
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/** Vòng khiên đứng ôm thân: vòng cọ đứt khúc xoay quanh, vòng thứ hai ngược chiều, lớp loang mờ bên trong; nở ra rồi tan. */
export function shShieldNodes(U: FxUniforms): { color: N; opacity: N } {
  const P = uv().sub(0.5).mul(2);
  const k = U.a.x;
  const seed = U.a.z;
  const rag = U.b.w;
  const TAU = Math.PI * 2;
  const pw = warp(P, seed, rag.mul(0.035).add(0.015));
  const r = length(pw);
  const ang = atan(pw.y, pw.x);
  const grow = float(0.7).add(float(0.22).mul(float(1).sub(safePow(float(1).sub(min(k.mul(3), 1)), 3))));
  const arcA = ang.div(TAU).add(0.5).add(k.mul(0.5));
  const arcB = ang.div(TAU).add(0.5).sub(k.mul(0.8));
  // Hai vòng cọ đứt khúc: nhiễu theo góc quyết định chỗ đứt (khe giấy), đầu nặng đuôi khô.
  const gapA = smoothstep(0.12, 0.34, nt(vec2(arcA.mul(2.2).add(seed.mul(0.2)), float(0.25))).r);
  const gapB = smoothstep(0.15, 0.38, nt(vec2(arcB.mul(2.0).add(seed.mul(0.4)), float(0.6))).r);
  const bristle = nt(vec2(arcA.mul(0.9), r.mul(1.6).add(seed))).g;
  const ringA = float(1).sub(smoothstep(0.012, 0.045, abs(r.sub(grow)))).mul(gapA).mul(float(1).sub(smoothstep(0.55, 0.85, bristle).mul(0.55)));
  const ringB = float(1).sub(smoothstep(0.008, 0.028, abs(r.sub(grow.mul(0.82))))).mul(gapB).mul(0.8);
  const wash = float(1).sub(smoothstep(0, grow, r)).mul(0.08);
  const ink = max(max(ringA, ringB), wash);
  const { alive, goldBand } = erodeNodes(P, seed, U.a.y);
  let color: N = mix(U.color, U.b.xyz, min(ringA.mul(0.6), 1));
  const flash = max(float(0), float(1).sub(k.mul(6))).mul(ringA);
  color = mix(color, ivory(), min(flash.mul(0.9), 0.9));
  color = mix(color, gold(), min(goldBand.mul(1.3).add(ringB.mul(0.25)), 1));
  const op = U.opacity.mul(ink).mul(0.7).mul(max(alive, goldBand.mul(0.9))).mul(float(1).sub(smoothstep(0.93, 1, r))).mul(softFade(0.3));
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/**
 * Nét cọ thẳng (thay `brush` có `tm_brush_*`): cùng dải `brushGeometry(0)` (dọc +Z, u dọc nét, v ngang nét), nhưng mép/vân do shader sinh:
 * lưỡi thoi nhọn hai đầu nặng gần đầu, sợi cọ kéo dọc từ texture nhiễu, đứt dần về đuôi, mép đậm, lõi ngà ở đầu nét, kim tuyến ở rìa tan.
 */
export function shStreakNodes(U: FxUniforms): { color: N; opacity: N } {
  const st = uv();
  const u = st.x;
  const v = st.y;
  const k = U.a.x;
  const seed = U.a.z;
  const rag = U.b.w;
  const P = vec2(u.mul(2).sub(1), v.mul(2).sub(1));
  const d = v.sub(0.5).abs().mul(2);
  const lens = safePow(u, float(0.45)).mul(safePow(float(1).sub(u), float(0.8))).mul(2.3);
  // Bề rộng thấy được ≈ 0,42 dải (sprite `tm_brush_*` chỉ dùng nửa giữa ô).
  const prof = min(lens, 1).mul(0.42);
  const wobble = nt(vec2(u.mul(0.9).add(seed.mul(0.13)), v.mul(0.6))).b.sub(0.5).mul(rag.mul(0.2).add(0.07));
  const rough = vnoise(vec2(u.mul(22).add(seed.mul(7)), v.mul(9))).sub(0.5).mul(rag.mul(0.1).add(0.025));
  const inside = float(1).sub(smoothstep(prof.mul(0.86), prof.mul(1.0).add(0.006), d.add(wobble).add(rough)));
  const head = min(float(1.08), k.div(0.32).mul(1.08));
  const reveal = float(1).sub(smoothstep(head.sub(0.07), head, u));
  const bristle = nt(vec2(u.mul(0.36).add(seed.mul(0.17)), v.mul(1.9).add(seed.mul(0.29)))).g;
  const fine = nt(vec2(u.mul(0.9).add(seed.mul(0.11)), v.mul(7))).r;
  const dryK = safePow(smoothstep(0.08, 1, u), 1.3).mul(0.72).add(0.12);
  const dry = float(1).sub(dryK.mul(smoothstep(0.38, 0.72, bristle.mul(0.65).add(fine.mul(0.35)))));
  const edgeDark = smoothstep(0.45, 0.97, d.div(max(prof, 0.06))).mul(0.85);
  const { alive, goldBand } = erodeNodes(P, seed, U.a.y);
  let color: N = mix(U.color, U.b.xyz, edgeDark);
  const core = safePow(float(1).sub(k), 2.2).mul(float(1).sub(smoothstep(0, 0.45, d.div(max(prof, 0.06))))).mul(smoothstep(0, 0.12, u)).mul(float(1).sub(smoothstep(0.3, 0.75, u)));
  color = mix(color, ivory(), min(core.mul(1.0), 0.92));
  color = mix(color, gold(), min(goldBand.mul(1.3), 1));
  const trail = smoothstep(head.sub(0.9), head, u).mul(0.3).add(0.7);
  const op = U.opacity.mul(inside).mul(dry).mul(reveal).mul(max(alive, goldBand.mul(0.9))).mul(trail);
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/**
 * Kiếm hiện thân (thay `tm_sword`): thanh kiếm mực đứng, mũi chúc xuống (tấm đứng quay mặt camera): lưỡi nhọn có sống, tấm chắn, cán + đầu cán, vệt gió mờ phía trên.
 * Mép lưỡi đậm, sống lưỡi sáng ngà, mép cọ rách bằng domain warp; hiện nhanh rồi tan theo giấy.
 */
export function shBladeNodes(U: FxUniforms): { color: N; opacity: N } {
  const P0 = uv().sub(0.5).mul(2);
  const k = U.a.x;
  const seed = U.a.z;
  const rag = U.b.w;
  const P = warp(P0, seed, rag.mul(0.05).add(0.018));
  const x = P.x;
  const y = P.y;
  // Lưỡi: nhọn dần về mũi (y = -0,92), rộng nhất gần tấm chắn (y = 0,22).
  const tipT = smoothstep(-0.95, -0.4, y);
  const wBlade = safePow(tipT, 0.75).mul(0.072).add(0.003);
  const inBlade = float(1).sub(smoothstep(wBlade.sub(0.004), wBlade.add(0.008), abs(x))).mul(step(-0.96, y)).mul(float(1).sub(smoothstep(0.375, 0.385, y)));
  const guardD = max(abs(x).sub(0.19), abs(y.sub(0.41)).sub(0.022));
  const guard = float(1).sub(smoothstep(-0.004, 0.008, guardD));
  const gripD = max(abs(x).sub(0.026), abs(y.sub(0.57)).sub(0.15));
  const grip = float(1).sub(smoothstep(-0.004, 0.008, gripD));
  const pomD = length(vec2(x, y.sub(0.74))).sub(0.05);
  const pom = float(1).sub(smoothstep(-0.004, 0.01, pomD));
  const body = max(max(inBlade, guard), max(grip, pom));
  // Gió/vệt rơi phía trên cán: ba sợi mảnh, tan dần lên trên.
  const sx = abs(x.sub(nt(vec2(y.mul(0.6), seed.mul(0.1))).b.sub(0.5).mul(0.05)));
  const streakLine = (xo: number, w: number): N => float(1).sub(smoothstep(w, w * 2.4, abs(sx.sub(xo)))).mul(smoothstep(0.8, 0.9, y)).mul(float(1).sub(smoothstep(0.9, 1, y)));
  const wisp = max(streakLine(0.0, 0.012), max(streakLine(0.07, 0.008), streakLine(0.15, 0.006))).mul(0.55);
  // Sống lưỡi sáng, mép đậm.
  const ridge = float(1).sub(smoothstep(0.003, 0.014, abs(x))).mul(inBlade).mul(smoothstep(-0.85, -0.5, y));
  const edge = smoothstep(0.55, 1, abs(x).div(max(wBlade, 0.01))).mul(inBlade);
  const dryTex = nt(vec2(y.mul(0.45).add(seed.mul(0.3)), x.mul(1.2))).g;
  const dryM = float(1).sub(smoothstep(0.55, 0.9, dryTex).mul(0.28));
  const { alive, goldBand } = erodeNodes(P0, seed, U.a.y);
  let color: N = mix(U.color, U.b.xyz, max(edge.mul(0.75), max(guard, pom).mul(0.6)));
  color = mix(color, ivory(), min(ridge.mul(0.55).add(safePow(float(1).sub(k), 2.5).mul(inBlade).mul(0.4)), 0.85));
  color = mix(color, gold(), min(goldBand.mul(1.3).add(guard.mul(0.18)), 1));
  const ink = max(body.mul(dryM), wisp);
  const appear = smoothstep(0, 0.1, k);
  const op = U.opacity.mul(ink).mul(appear).mul(max(alive, goldBand.mul(0.9)));
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/**
 * Hoa mai mực (Mai Hoa Phong Ấn): bông năm cánh tròn đứng quay mặt camera, cánh loãng viền mực đậm, nhụy kim tuyến ba chấm + lõi ngà; nở dần rồi tan theo giấy.
 * `seed` đổi góc xoay và độ chụm cánh để mỗi bông một dáng.
 */
export function shMaiNodes(U: FxUniforms): { color: N; opacity: N } {
  const P0 = uv().sub(0.5).mul(2);
  const k = U.a.x;
  const seed = U.a.z;
  const TAU = Math.PI * 2;
  const grow = float(0.62).add(float(0.38).mul(float(1).sub(safePow(float(1).sub(min(k.mul(3), 1)), 3))));
  const P = warp(P0, seed, float(0.03)).div(grow);
  const rot = hash21(vec2(seed, 3.1)).mul(TAU);
  const ang = atan(P.y, P.x).add(rot);
  const r = length(P);
  // 5 cánh: đĩa nhỏ ở khoảng cách 0,38, nở ra theo góc (SDF hợp = min).
  let d: N = float(9);
  for (let i = 0; i < 5; i++) {
    const a = ang.sub((i * TAU) / 5);
    const c = vec2(r.mul(a.cos()), r.mul(a.sin()));
    d = min(d, length(c.sub(vec2(0.4, 0))).sub(0.3));
  }
  const inside = float(1).sub(smoothstep(-0.01, 0.015, d));
  const edge = smoothstep(-0.07, -0.005, d);
  const { alive, goldBand } = erodeNodes(P0, seed, U.a.y);
  const stamen = float(1).sub(smoothstep(0.02, 0.05, abs(r.sub(0.14)))).mul(step(0.6, fract(ang.mul(5 / TAU).add(0.5))));
  const core = float(1).sub(smoothstep(0.05, 0.1, r));
  let color: N = mix(U.color, U.b.xyz, edge.mul(0.85));
  color = mix(color, gold(), min(stamen.mul(1.1).add(goldBand.mul(1.1)), 1));
  color = mix(color, ivory(), core.mul(0.8));
  const op = U.opacity.mul(max(inside.mul(0.78), max(stamen, core))).mul(max(alive, goldBand.mul(0.9))).mul(float(1).sub(smoothstep(1.35, 1.6, r)));
  return { color: min(color, U.maxHdr), opacity: min(op, 1) };
}

/**
 * Lõi năng lượng nhỏ (bản VFX AAA, mặc định): đĩa ngà nóng ở tâm (HDR tối đa 1,6) trong một vòng mực đậm để vẫn đọc được trên giấy sáng; chớp nhanh rồi tan.
 * Dùng cho khung va chạm: cỡ nhỏ (phủ ≤ 5% màn). Tấm đứng quay mặt camera; `fxA.x` = tiến độ k.
 */
export function shCoreNodes(U: FxUniforms): { color: N; opacity: N } {
  const P = uv().sub(0.5).mul(2);
  const k = U.a.x;
  const seed = U.a.z;
  const pw = warp(P, seed, float(0.03));
  const r = length(pw);
  const hot = float(1).sub(smoothstep(0.12, 0.42, r));
  const disc = float(1).sub(smoothstep(0.5, 0.62, r));
  const ring = smoothstep(0.38, 0.5, r).mul(disc);
  const pop = float(1).sub(smoothstep(0.05, 0.55, k));
  let color: N = mix(U.b.xyz, U.color, hot.mul(0.5));
  color = mix(color, ivory().mul(1.6), hot.mul(pop));
  const op = U.opacity.mul(max(disc.mul(0.9), ring)).mul(float(1).sub(smoothstep(0.45, 1, k)));
  return { color: min(color, vec3(1.6, 1.6, 1.6)), opacity: min(op, 1) };
}
