import * as THREE from 'three/webgpu';
import {
  abs,
  clamp,
  exp,
  float,
  fwidth,
  instancedBufferAttribute,
  max,
  min,
  mix,
  positionGeometry,
  pow,
  screenUV,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
  viewportResolution,
  viewportSharedTexture,
} from 'three/tsl';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { DEFAULT_LONG_UYEN_STYLE, type LongUyenStyleKey } from '../weapons/longUyen/styles';
import type { N } from './common';

/**
 * Liệt Không Toái Trảm — port nguyên bản không nén `dimensional-rend.js` (`裂空碎斬`, `3,4 s`, `quantity: 18`, `panelCount: 9`,
 * `spread: 2`, `size: 2`, `density: 0,3` → `38` mảnh kính vỡ) sang TSL WebGPU/WebGL2, thay VFX chiêu `thuan_di_tram` (Thuấn Di Trảm):
 *   - Báo hiệu (`0,01 → 0,20 s`): 3 tia dẫn đường mảnh hé mở vị trí chém xé không gian.
 *   - 18 vết chém xé không gian 3D (`0,20 → 1,20 s`) + 18 vệt dư ảnh echo (`0,98 → 1,90 s`) luôn hướng mặt mềm về camera dọc đúng trục chém 3D (`utility-rend-glow`).
 *   - 9 cửa sổ tam giác bẻ cong không gian độc lập (`0,20 → 1,20 s`) khúc xạ trực tiếp nền 3D phía sau qua `viewportSharedTexture` (`utility-rend-cuts`).
 *   - Chớp kim cương bùng phát tại tâm không gian đúng mốc vỡ (`REND_RELEASE = 1,00 → 1,18 s`, `utility-rend-impact`).
 *   - 38 mảnh kính tam giác/hình thang không gian (hạt giống LCG `671423` nguyên bản) văng tỏa tròn từ `rendCenter` rồi lơ lửng vỡ khúc xạ nền tới `3,40 s` (`utility-rend-particles`).
 *
 * Đúng 4 draw calls cố định khi đang phát (`<= FX_KIEM_DRAWS`), 0 draw call khi rảnh, 0 cấp phát trong `update()`, đồng bộ đủ 4 phong cách Long Uyên.
 */

export const LK_DURATION = 3.4;
const REND_RELEASE = 1.0;
const REND_EXIT = 1.2;
const QUANTITY = 18;
const PANEL_COUNT = 9;
const SHARD_COUNT = Math.round(128 * 0.3); // 38 mảnh khớp defaultOptions.density = 0.3
const REND_SIZE = 2.0;
const REND_SPREAD = 2.0;
const REND_SEED = 671423;
const SEED_PHASE = ((REND_SEED % 997) / 997) * 73;

interface LkPalette {
  /** Sắc chủ đạo của 18 vết chém & hào quang (JS gốc là `#729dff`). */
  main: string;
  /** Sắc lõi sắc lẹm trung tâm vết chém & chớp kim cương. */
  core: string;
  /** Sắc viền vết rạn thủy tinh/mực trên 9 cửa sổ và 38 mảnh kính vỡ. */
  rim: string;
  /** Sắc phủ nhẹ bên trong mặt kính vỡ để đọc khối trên nền giấy sáng. */
  glassTint: string;
  /** 0 = nền sáng giấy tuyên (Thủy Mặc), >0 = phong cách đậm rực HDR. */
  darkMode: number;
}

const STYLE_PALETTES: Readonly<Record<LongUyenStyleKey, LkPalette>> = {
  // Thủy Mặc: vết chém mực ngọc trầm + lõi kim bạch + mảnh kính khói mực viền vàng kim cổ sắc nét trên giấy xuyến
  thuymac: { main: '#245850', core: '#FFFDF2', rim: '#C8A858', glassTint: '#14201E', darkMode: 0 },
  // Ngân Long: nguyên bản sắc tinh giới `#729dff` của `dimensional-rend.js`
  donghua: { main: '#729DFF', core: '#F4FAFF', rim: '#9EC4FF', glassTint: '#1C2E52', darkMode: 0.78 },
  // Khắc Kim: vết chém hoàng kim cổ + viền rạn chu sa + lõi kim bạch
  khackim: { main: '#E8B230', core: '#FFF7D6', rim: '#E0482A', glassTint: '#361A10', darkMode: 0.68 },
  // U Minh: vết chém huyết sát tử quang + viền rạn đỏ thẫm + kính u minh
  uminh: { main: '#E82658', core: '#FFE2EC', rim: '#FF6090', glassTint: '#260A18', darkMode: 0.82 },
};

const initPal = STYLE_PALETTES[DEFAULT_LONG_UYEN_STYLE];
const uLk = {
  main: uniform(new THREE.Color(initPal.main)),
  core: uniform(new THREE.Color(initPal.core)),
  rim: uniform(new THREE.Color(initPal.rim)),
  glassTint: uniform(new THREE.Color(initPal.glassTint)),
  darkMode: uniform(initPal.darkMode),
  detail: uniform(1),
  impactAlpha: uniform(0),
};

export function setLietKhongStyle(key: LongUyenStyleKey): void {
  const p = STYLE_PALETTES[key];
  uLk.main.value.set(p.main);
  uLk.core.value.set(p.core);
  uLk.rim.value.set(p.rim);
  uLk.glassTint.value.set(p.glassTint);
  uLk.darkMode.value = p.darkMode;
}

const HDR = vec3(Math.min(FX_MAX_HDR, 2.0));
const safePow = (x: N, p: number | N): N => pow(max(x, 1e-5), p);
/** smoothstep đảo chiều (hi > lo) an toàn tuyệt đối trên cả WGSL (WebGPU) và GLSL (WebGL2). */
const invSmooth = (hi: number | N, lo: number | N, x: N): N => float(1).sub(smoothstep(lo, hi, x));
const softCapHDR = (col: N, knee = 1.24, slope = 0.8): N => {
  const pk = max(col.x, max(col.y, col.z)).toVar();
  const ex = max(pk.sub(knee), 0);
  const sc = float(knee).add(ex.div(float(1).add(ex.mul(slope)))).div(max(pk, 1e-5));
  return min(max(col.mul(mix(float(1), sc, step(knee, pk))), vec3(0)), HDR);
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

// ---------- Toán học xác định 100% khớp nguyên bản `dimensional-rend.js` ----------

function rh(n: number): number {
  const v = Math.sin(n * 127.1 + SEED_PHASE) * 43758.5453;
  return v - Math.floor(v);
}
const rl = (i: number) => 1.35 + rh(i + 71) * 2.05;
const rw = (i: number) => 0.036 + rh(i + 89) * 0.024;
const rb = (i: number) => 0.2 + (0.36 * i) / Math.max(1, QUANTITY - 1);

interface CutFrame {
  d: THREE.Vector3;
  s: THREE.Vector3;
  n: THREE.Vector3;
  center: THREE.Vector3;
  panelCenter: THREE.Vector3;
  len: number;
  width: number;
  anchor: number;
  birth: number;
  panelHeight: number;
  panelSkew: number;
}

function buildCutFrame(i: number): CutFrame {
  const a = i < 0.5 ? 0.38 : rh(i + 109) * Math.PI * 2;
  const tilt = i < 0.5 ? 0.12 : (rh(i + 93) - 0.5) * 2.4;
  const twist = (rh(i + 19) - 0.5) * 2.6;
  const d = new THREE.Vector3(Math.cos(a), Math.sin(a), tilt).normalize();
  const s0 = new THREE.Vector3(0, 0, 1).cross(d).normalize();
  const n0 = new THREE.Vector3().crossVectors(d, s0);
  const ct = Math.cos(twist);
  const st = Math.sin(twist);
  const s = new THREE.Vector3(s0.x * ct + n0.x * st, s0.y * ct + n0.y * st, s0.z * ct + n0.z * st);
  const n = new THREE.Vector3().crossVectors(d, s);
  const len = rl(i);
  const width = rw(i);
  const cx = i < 0.5 ? 0 : (rh(i + 11) - 0.5) * 3.6 * REND_SPREAD;
  const cz = i < 0.5 ? 0 : (rh(i + 57) - 0.5) * 2.8 * REND_SPREAD;
  const cy = Math.abs(d.y) * len * REND_SIZE + (i < 0.5 ? 0.04 * REND_SIZE : 0.1 * REND_SIZE + rh(i + 31) * 0.45 * REND_SPREAD);
  const px = (rh(i + 211) - 0.5) * 3.6 * REND_SPREAD;
  const pz = (rh(i + 239) - 0.5) * 2.8 * REND_SPREAD;
  const py = Math.abs(d.y) * len * REND_SIZE + (0.03 + rh(i + 263) * 0.42) * REND_SIZE;
  return {
    d,
    s,
    n,
    center: new THREE.Vector3(cx, cy, cz),
    panelCenter: new THREE.Vector3(px, py, pz),
    len,
    width,
    anchor: d.y >= 0 ? -1 : 1,
    birth: rb(i),
    panelHeight: (width * 18 + 0.18) * (0.117 + (0.5 - 0.117) * rh(i + 151)),
    panelSkew: -0.65 + (1.65 - -0.65) * rh(i + 173),
  };
}

interface ShardItem {
  cutIdx: number;
  sx: number;
  sy: number;
  sz: number;
  sw: number;
  topWidth: number;
  apexNorm: number;
  basePos: THREE.Vector3;
  burstDir: THREE.Vector3;
  spinSign: number;
  spinAmp: number;
  baseAngle: number;
  fadeStart: number;
  shiftSign: number;
}

/** Sinh danh sách 38 mảnh kính không gian khớp chính xác hạt giống LCG `671423` & `rendShardVertex` của `dimensional-rend.js`. */
function buildShardItems(frames: readonly CutFrame[], rendCenter: THREE.Vector3): ShardItem[] {
  const seeds = new Float32Array(SHARD_COUNT * 4);
  let state = REND_SEED >>> 0;
  for (let i = 0; i < seeds.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    seeds[i] = state / 4294967296;
  }

  const h = 1 / Math.sqrt(3);
  const corners: readonly [number, number][] = [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ];
  const items: ShardItem[] = [];
  const tmpDir = new THREE.Vector3();
  for (let s = 0; s < SHARD_COUNT; s++) {
    const sx = seeds[s * 4]!;
    const sy = seeds[s * 4 + 1]!;
    const sz = seeds[s * 4 + 2]!;
    const sw = seeds[s * 4 + 3]!;
    const cutIdx = Math.min(QUANTITY - 1, Math.floor(sx * QUANTITY));
    const f = frames[cutIdx]!;

    const shardScale = sw < 0.58 ? 0.9 + (1.2 - 0.9) * sz : 0.2 + (0.4 - 0.2) * sz;
    const lenScale = 0.65 + (2.4 - 0.65) * rh(sx * 997 + 307);
    const widthScale = 0.2 + (1.4 - 0.2) * rh(sy * 997 + 331);
    const apexNorm = (-1.4 + 2.8 * rh(sz * 997 + 359)) * 0.577350269;
    const topWidth = sx < 0.5 ? 0 : 0.35 + (1.1 - 0.35) * rh(sw * 997 + 383);

    let maxR = 0;
    for (let c = 0; c < 4; c++) {
      const [cx, cy] = corners[c]!;
      const top = cy >= 0 ? 1 : 0;
      const vx = (cx * (top ? topWidth : 1) + top * apexNorm) * lenScale * shardScale * REND_SIZE;
      const vy = cy * widthScale * shardScale * REND_SIZE;
      const r = Math.hypot(vx, vy);
      if (r > maxR) maxR = r;
    }

    const lx = (sy * 2 - 1) * f.len * REND_SIZE;
    const ly = (sz - 0.5) * 0.15 * REND_SIZE;
    const lz = (sw - 0.5) * 0.15 * REND_SIZE;
    const basePos = new THREE.Vector3(
      f.center.x + f.d.x * lx + f.s.x * ly + f.n.x * lz,
      f.center.y + f.d.y * lx + f.s.y * ly + f.n.y * lz,
      f.center.z + f.d.z * lx + f.s.z * ly + f.n.z * lz,
    );
    const minY = 0.02 * REND_SIZE + maxR * 1.65;
    if (basePos.y < minY) basePos.y = minY;

    tmpDir.subVectors(basePos, rendCenter);
    tmpDir.y = Math.max(0, tmpDir.y);
    if (tmpDir.length() < 0.01 * REND_SIZE) {
      tmpDir.set(Math.cos(sx * Math.PI * 2), 0, Math.sin(sx * Math.PI * 2));
    } else {
      tmpDir.normalize();
    }

    items.push({
      cutIdx,
      sx,
      sy,
      sz,
      sw,
      topWidth,
      apexNorm,
      basePos,
      burstDir: tmpDir.clone(),
      spinSign: sx < 0.5 ? -1 : 1,
      spinAmp: 0.7 + 0.5 * sz,
      baseAngle: sy * Math.PI * 2,
      fadeStart: 2.2 + sz * 0.15,
      shiftSign: sw < 0.5 ? -1 : 1,
    });
  }
  return items;
}

// ---------- Vật liệu TSL (4 draw calls cố định) ----------

/** Draw 1: 9 cửa sổ tam giác bẻ cong không gian (khúc xạ nền thực `viewportSharedTexture` + viền rạn mảnh theo phong cách Long Uyên). */
function buildPanelsMat(dataAttr: THREE.InstancedBufferAttribute, shiftAttr: THREE.InstancedBufferAttribute): THREE.MeshStandardNodeMaterial {
  const data = instancedBufferAttribute(dataAttr); // (alpha, strength, sweep, _)
  const shift = instancedBufferAttribute(shiftAttr); // (dirX, dirY) hướng dịch màn hình
  const uv0 = uv();
  const alphaIn = data.x;
  const strength = data.y;
  const sweep = data.z;

  // Cắt mượt theo tiến độ quét dọc chiều dài cửa sổ
  const sweepMask = invSmooth(sweep.add(0.04), max(float(0), sweep.sub(0.06)), uv0.x);
  const alpha = clamp(alphaIn.mul(sweepMask), 0, 1);

  // Khúc xạ nền thực phía sau qua viewportSharedTexture (có bảo vệ mép khung hình như `displacedScene` dòng 5787)
  const res = max(viewportResolution, vec2(1, 1));
  const inset = vec2(0.5).div(res);
  const suv = screenUV;
  const edge = max(float(0), min(min(suv.x.sub(inset.x), float(1).sub(inset.x).sub(suv.x)), min(suv.y.sub(inset.y), float(1).sub(inset.y).sub(suv.y))));
  const amtRaw = float(0.032).mul(uLk.detail).mul(strength);
  const guard = smoothstep(0, max(float(0.08), abs(amtRaw).mul(1.25)), edge);
  const aspectScale = vec2(min(res.x, res.y)).div(res);
  const delta = shift.mul(aspectScale).mul(amtRaw).mul(guard);
  const bg = viewportSharedTexture(clamp(suv.add(delta), inset, vec2(1).sub(inset))).rgb;

  // Viền rạn kép Thủy Mặc (nét mực mảnh kề nét vàng kim cổ) dọc 3 cạnh tam giác, giữ ruột kính trong suốt khúc xạ nền thực như `dimensional-rend.js`
  const dEdge = min(uv0.x, min(uv0.y, float(1).sub(uv0.y))).toVar();
  const rim = invSmooth(0.026, 0.0, dEdge);
  const inkEdge = smoothstep(0.012, 0.028, dEdge).mul(invSmooth(0.056, 0.026, dEdge)).mul(float(1).sub(uLk.darkMode));
  const facet = mix(bg, uLk.glassTint, mix(float(0.11), float(0.03), uLk.darkMode));
  const edged = mix(facet, uLk.glassTint, inkEdge.mul(0.58));
  const col = softCapHDR(mix(edged, uLk.rim.mul(1.38), rim.mul(0.92)));

  const m = new THREE.MeshStandardNodeMaterial();
  m.lights = false;
  m.roughness = 1;
  m.metalness = 0;
  m.emissiveNode = vec3(0, 0, 0);
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.blending = THREE.NormalBlending;
  m.colorNode = col;
  m.opacityNode = alpha;
  return m;
}

/** Draw 2: 18 vết chém xé không gian + 18 dư ảnh echo (`utility-rend-glow` nguyên bản). */
function buildGlowMat(dataAttr: THREE.InstancedBufferAttribute): THREE.MeshStandardNodeMaterial {
  // aData = (alpha, exitPow, isEcho, sweep)
  const data = instancedBufferAttribute(dataAttr);
  const uv0 = uv();
  const alphaIn = data.x;
  const exitMul = data.y;
  const isEcho = data.z;
  const sweep = data.w;

  // qx in [-1, sweep*2 - 1]
  const qx = mix(float(-1), sweep.mul(2).sub(1), uv0.x);
  const taper = safePow(max(float(0), float(1).sub(qx.mul(qx))), 0.7);
  const py = uv0.y.mul(2).sub(1);
  const band = py.mul(taper);
  const radial = abs(band).div(max(taper, 1e-5)).mul(5.5);

  const halo1 = exp(radial.sub(1.02).mul(1.3).mul(radial.sub(1.02).mul(1.3)).negate()).mul(0.6);
  const halo2 = exp(radial.sub(1.0).mul(0.53).mul(radial.sub(1.0).mul(0.53)).negate()).mul(0.16);
  const halo = halo1.add(halo2).mul(smoothstep(0.73, 1.1, radial));

  const distToBlade = abs(band).sub(float(0.65 / 5.5).mul(max(taper, 0)));
  const aa = clamp(fwidth(distToBlade), 0.0001, 0.5 / 5.5);
  const blade = invSmooth(aa, aa.negate(), distToBlade).mul(step(0.001, taper));

  const alpha = clamp(max(halo.mul(float(0.58).add(uLk.detail.mul(0.45))), blade).mul(alphaIn).mul(exitMul), 0, 1);
  const coreMix = mix(float(0.88), float(0.55), isEcho);
  // Thủy Mặc: viền hào quang mực-ngọc đậm bọc lõi vàng kim cổ sắc lẹm (chống trắng hòa giấy); phong cách tối giữ lõi HDR nguyên bản
  const haloCol = mix(mix(uLk.glassTint, uLk.main, 0.58), uLk.main, uLk.darkMode);
  const tipCol = mix(mix(uLk.rim.mul(1.22), uLk.core, 0.42), uLk.core, uLk.darkMode);
  const col = softCapHDR(mix(haloCol, mix(uLk.main, tipCol, coreMix).mul(1.42), blade));

  const m = new THREE.MeshStandardNodeMaterial();
  m.lights = false;
  m.roughness = 1;
  m.metalness = 0;
  m.emissiveNode = vec3(0, 0, 0);
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendEquation = THREE.AddEquation;
  m.colorNode = col.mul(alpha);
  m.opacityNode = alpha.mul(mix(float(0.84), float(0.14), uLk.darkMode));
  markBloom(m, VFX_BLOOM_K);
  return m;
}

/** Draw 3: 38 mảnh kính không gian vỡ tung lơ lửng (`utility-rend-particles` nguyên bản + hình tam giác/hình thang `positionNode` + khúc xạ nền thực `viewportSharedTexture`). */
function buildShardsMat(dataAttr: THREE.InstancedBufferAttribute, shiftAttr: THREE.InstancedBufferAttribute): THREE.MeshStandardNodeMaterial {
  const data = instancedBufferAttribute(dataAttr); // (alpha, tone, topWidth, apexNorm)
  const shift = instancedBufferAttribute(shiftAttr); // (dirX, dirY)
  const uv0 = uv();
  const alpha = data.x;
  const tone = data.y;
  const topW = data.z;
  const apexN = data.w;

  const res = max(viewportResolution, vec2(1, 1));
  const inset = vec2(0.5).div(res);
  const suv = screenUV;
  const edge = max(float(0), min(min(suv.x.sub(inset.x), float(1).sub(inset.x).sub(suv.x)), min(suv.y.sub(inset.y), float(1).sub(inset.y).sub(suv.y))));
  const strength = float(5.0).mul(float(0.65).add(tone.mul(0.65))).mul(alpha);
  const amtRaw = float(0.032).mul(uLk.detail).mul(strength);
  const guard = smoothstep(0, max(float(0.08), abs(amtRaw).mul(1.25)), edge);
  const aspectScale = vec2(min(res.x, res.y)).div(res);
  const delta = shift.mul(aspectScale).mul(amtRaw).mul(guard);
  const bg = viewportSharedTexture(clamp(suv.add(delta), inset, vec2(1).sub(inset))).rgb;

  // Viền vát kính vỡ kép (mực đậm + nhũ vàng kim cổ) + độ sâu khói mực nhẹ trên Thủy Mặc, giữ ruột kính trong suốt khúc xạ nền thực
  const dEdge = min(min(uv0.x, float(1).sub(uv0.x)), min(uv0.y, float(1).sub(uv0.y))).toVar();
  const bevel = invSmooth(0.032, 0.0, dEdge);
  const inkBevel = smoothstep(0.016, 0.034, dEdge).mul(invSmooth(0.072, 0.032, dEdge)).mul(float(1).sub(uLk.darkMode));
  const spec = smoothstep(0.64, 0.96, uv0.x.mul(0.6).add(uv0.y.mul(0.4))).mul(0.14);
  const tinted = mix(bg, uLk.glassTint, mix(float(0.13), float(0.03), uLk.darkMode)).add(mix(uLk.rim, uLk.core, uLk.darkMode).mul(spec));
  const framed = mix(tinted, uLk.glassTint, inkBevel.mul(0.62));
  const bevelCol = mix(uLk.rim.mul(1.38), mix(uLk.rim, uLk.core, 0.45).mul(1.35), uLk.darkMode);
  const col = softCapHDR(mix(framed, bevelCol, bevel.mul(0.92)));

  const m = new THREE.MeshStandardNodeMaterial();
  m.lights = false;
  m.roughness = 1;
  m.metalness = 0;
  m.emissiveNode = vec3(0, 0, 0);
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.blending = THREE.NormalBlending;
  // Biến dạng đỉnh tứ giác thành tam giác nhọn (`topW = 0`) hoặc hình thang lồi (`topW > 0`) khớp `rendShardVertex`
  const pg = positionGeometry;
  const isTop = step(0, pg.y);
  m.positionNode = vec3(pg.x.mul(mix(float(1), topW, isTop)).add(isTop.mul(apexN)), pg.y, pg.z);
  m.colorNode = col;
  m.opacityNode = alpha;
  return m;
}

/** Draw 4: Chớp kim cương bùng phát tại `rendCenter` đúng mốc vỡ (`utility-rend-impact` nguyên bản). */
function buildImpactMat(): THREE.MeshStandardNodeMaterial {
  const p = uv().sub(0.5).mul(2);
  const diamond = abs(p.x).add(abs(p.y).mul(1.15));
  const core = invSmooth(0.28, 0.03, diamond);
  const halo = safePow(max(float(0), float(1).sub(diamond)), 2);
  const alpha = clamp(uLk.impactAlpha.mul(core.mul(0.78).add(halo.mul(0.68))).mul(float(0.75).add(uLk.detail.mul(0.25))), 0, 1);
  const impCore = mix(mix(uLk.rim.mul(1.32), uLk.core, 0.45), uLk.core.mul(1.6), uLk.darkMode);
  const col = softCapHDR(mix(uLk.main, impCore, core.mul(0.86)));

  const m = new THREE.MeshStandardNodeMaterial();
  m.lights = false;
  m.roughness = 1;
  m.metalness = 0;
  m.emissiveNode = vec3(0, 0, 0);
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendEquation = THREE.AddEquation;
  m.colorNode = col.mul(alpha);
  m.opacityNode = alpha.mul(mix(float(0.75), float(0.12), uLk.darkMode));
  markBloom(m, VFX_BLOOM_K * 1.1);
  return m;
}

// ---------- Vật thể & bộ đệm tiền cấp phát (0 cấp phát trong `update`) ----------

const _mat4 = new THREE.Matrix4();
const _basis = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _lookMat = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _camLocal = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _axisX = new THREE.Vector3();
const _axisY = new THREE.Vector3();
const _axisZ = new THREE.Vector3();
const _rotX = new THREE.Vector3();
const _rotY = new THREE.Vector3();

export class LietKhongFx {
  readonly group = new THREE.Group();
  private active = false;
  private elapsed = 0;

  private readonly frames: CutFrame[] = [];
  private readonly rendCenter = new THREE.Vector3();
  private readonly shards: ShardItem[];

  private readonly panelsMesh: THREE.InstancedMesh;
  private readonly panelDataArr = new Float32Array(PANEL_COUNT * 4);
  private readonly panelDataAttr: THREE.InstancedBufferAttribute;
  private readonly panelShiftArr = new Float32Array(PANEL_COUNT * 2);
  private readonly panelShiftAttr: THREE.InstancedBufferAttribute;

  private readonly glowMesh: THREE.InstancedMesh;
  private readonly glowDataArr = new Float32Array(QUANTITY * 2 * 4);
  private readonly glowDataAttr: THREE.InstancedBufferAttribute;

  private readonly shardsMesh: THREE.InstancedMesh;
  private readonly shardDataArr = new Float32Array(SHARD_COUNT * 4);
  private readonly shardDataAttr: THREE.InstancedBufferAttribute;
  private readonly shardShiftArr = new Float32Array(SHARD_COUNT * 2);
  private readonly shardShiftAttr: THREE.InstancedBufferAttribute;

  private readonly impactMesh: THREE.Mesh;

  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  constructor() {
    this.group.name = 'LietKhongFx';
    this.group.visible = false;

    for (let i = 0; i < QUANTITY; i++) {
      const f = buildCutFrame(i);
      this.frames.push(f);
      this.rendCenter.add(f.center);
    }
    this.rendCenter.divideScalar(QUANTITY);

    // Draw 1: 9 cửa sổ tam giác bẻ cong không gian (instanced 9 tấm từ hình học tam giác đơn vị)
    // Dùng InstancedMesh(PlaneGeometry(1, 1, 16, 1)) cho từng cửa sổ để mỗi instance nhận trực tiếp aPanelData & aPanelShift!
    const panelGeo = new THREE.BufferGeometry();
    const xSegs = 16;
    const pPos: number[] = [];
    const pUv: number[] = [];
    const pIdx: number[] = [];
    for (let ix = 0; ix <= xSegs; ix++) {
      const along = ix / xSegs;
      const x = along * 2 - 1;
      const taper = (1 - x) * 0.5;
      pPos.push(x, 0, 0, x, taper, 0);
      pUv.push(along, 0, along, 1);
    }
    for (let ix = 0; ix < xSegs; ix++) {
      const a = ix * 2;
      pIdx.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }
    panelGeo.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
    panelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pUv, 2));
    panelGeo.setIndex(pIdx);
    panelGeo.computeVertexNormals();
    this.panelDataAttr = new THREE.InstancedBufferAttribute(this.panelDataArr, 4);
    this.panelShiftAttr = new THREE.InstancedBufferAttribute(this.panelShiftArr, 2);
    panelGeo.setAttribute('aPanelData', this.panelDataAttr);
    panelGeo.setAttribute('aPanelShift', this.panelShiftAttr);
    const panelMat = buildPanelsMat(this.panelDataAttr, this.panelShiftAttr);
    this.geos.push(panelGeo);
    this.mats.push(panelMat);
    this.panelsMesh = new THREE.InstancedMesh(panelGeo, panelMat, PANEL_COUNT);
    this.panelsMesh.frustumCulled = false;
    this.panelsMesh.renderOrder = 3;
    this.group.add(this.panelsMesh);

    // Draw 2: 36 vết chém (18 chính + 18 echo)
    const glowGeo = new THREE.PlaneGeometry(2, 2, 16, 1);
    this.glowDataAttr = new THREE.InstancedBufferAttribute(this.glowDataArr, 4);
    glowGeo.setAttribute('aGlowData', this.glowDataAttr);
    const glowMat = buildGlowMat(this.glowDataAttr);
    this.geos.push(glowGeo);
    this.mats.push(glowMat);
    this.glowMesh = new THREE.InstancedMesh(glowGeo, glowMat, QUANTITY * 2);
    this.glowMesh.frustumCulled = false;
    this.glowMesh.renderOrder = 2;
    this.group.add(this.glowMesh);

    // Draw 3: 38 mảnh kính không gian vỡ tung (tứ giác đơn vị biến dạng thành tam giác/hình thang lồi qua `positionNode`)
    this.shards = buildShardItems(this.frames, this.rendCenter);
    const shardGeo = new THREE.BufferGeometry();
    const h = 1 / Math.sqrt(3);
    shardGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-h, -h, 0, h, -h, 0, h, h, 0, -h, h, 0], 3),
    );
    shardGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    shardGeo.setIndex([0, 1, 2, 0, 2, 3]);
    shardGeo.computeVertexNormals();
    this.shardDataAttr = new THREE.InstancedBufferAttribute(this.shardDataArr, 4);
    this.shardShiftAttr = new THREE.InstancedBufferAttribute(this.shardShiftArr, 2);
    shardGeo.setAttribute('aShardData', this.shardDataAttr);
    shardGeo.setAttribute('aShardShift', this.shardShiftAttr);
    const shardMat = buildShardsMat(this.shardDataAttr, this.shardShiftAttr);
    this.geos.push(shardGeo);
    this.mats.push(shardMat);
    this.shardsMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
    this.shardsMesh.frustumCulled = false;
    this.shardsMesh.renderOrder = 4;
    this.group.add(this.shardsMesh);

    // Draw 4: Chớp kim cương trung tâm
    const impactGeo = new THREE.PlaneGeometry(2, 2);
    const impactMat = buildImpactMat();
    this.geos.push(impactGeo);
    this.mats.push(impactMat);
    this.impactMesh = new THREE.Mesh(impactGeo, impactMat);
    this.impactMesh.frustumCulled = false;
    this.impactMesh.renderOrder = 5;
    this.group.add(this.impactMesh);
  }

  /** Phát Liệt Không Toái Trảm (3,4 s) tại tâm mục tiêu `(tx, ty, tz)` xoay theo hướng chém `yaw`. */
  play(tx: number, ty: number, tz: number, yaw = 0): void {
    this.group.position.set(tx, ty, tz);
    this.group.rotation.set(0, yaw, 0);
    this.elapsed = 0;
    this.active = true;
    this.group.visible = true;
    this.sample(0, null);
  }

  clear(): void {
    this.active = false;
    this.elapsed = 0;
    this.group.visible = false;
  }

  get isActive(): boolean {
    return this.active;
  }

  draws(): number {
    if (!this.active || !this.group.visible) return 0;
    return (
      (this.panelsMesh.visible ? 1 : 0) +
      (this.glowMesh.visible ? 1 : 0) +
      (this.shardsMesh.visible ? 1 : 0) +
      (this.impactMesh.visible ? 1 : 0)
    );
  }

  update(dt: number, camPos: THREE.Vector3 | null = null): void {
    if (!this.active) return;
    this.elapsed += Math.min(Math.max(dt, 0), 0.1);
    if (this.elapsed >= LK_DURATION) {
      this.clear();
      return;
    }
    this.sample(this.elapsed, camPos);
  }

  private sample(t: number, camPos: THREE.Vector3 | null): void {
    // Đổi tọa độ camera về hệ cục bộ của group để hướng billboard/slash quanh trục 3D chuẩn xác
    if (camPos) {
      const cy = Math.cos(-this.group.rotation.y);
      const sy = Math.sin(-this.group.rotation.y);
      const dx = camPos.x - this.group.position.x;
      const dy = camPos.y - this.group.position.y;
      const dz = camPos.z - this.group.position.z;
      _camLocal.set(dx * cy + dz * sy, dy, -dx * sy + dz * cy);
    } else {
      _camLocal.set(0, 6, 18);
    }

    // --- Draw 1: 9 cửa sổ tam giác bẻ cong không gian (0,20 → 1,20 s) ---
    const showPanels = t >= 0.2 && t < REND_EXIT;
    this.panelsMesh.visible = showPanels;
    if (showPanels) {
      const exitP = sstep(REND_RELEASE, REND_EXIT, t);
      const fade = 1 - exitP;
      for (let i = 0; i < PANEL_COUNT; i++) {
        const f = this.frames[i]!;
        const age = t - (0.2 + (0.36 * i) / Math.max(1, PANEL_COUNT - 1));
        if (age >= 0) {
          const sweep = sstep(0, 0.06, age);
          const reveal = sstep(0, 0.04, age);
          const expand = 1 + 0.8 * exitP;
          const xScale = f.len * 2 * REND_SIZE * expand;
          const yScale = f.panelHeight * 4 * REND_SIZE;
          // Đặt ma trận cơ sở (d + skew, s, n) của cửa sổ tam giác
          _axisX.copy(f.d).multiplyScalar(xScale);
          _axisY.copy(f.s).multiplyScalar(yScale).addScaledVector(f.d, f.panelSkew * f.len * 2 * REND_SIZE);
          _axisZ.copy(f.n);
          _basis.makeBasis(_axisX, _axisY, _axisZ);
          _pos.copy(f.panelCenter).addScaledVector(f.d, f.anchor * (1 - expand) * f.len * 2 * REND_SIZE);
          _basis.setPosition(_pos);
          this.panelsMesh.setMatrixAt(i, _basis);

          this.panelDataArr[i * 4] = fade * fade;
          this.panelDataArr[i * 4 + 1] = 2.0 * reveal * fade;
          this.panelDataArr[i * 4 + 2] = sweep;
          this.panelDataArr[i * 4 + 3] = 0;

          // Hướng dịch màn hình xấp xỉ chiếu của vector trục d vuông góc hướng nhìn
          const sdLen = Math.hypot(f.d.x, f.d.y) || 1;
          this.panelShiftArr[i * 2] = f.d.x / sdLen;
          this.panelShiftArr[i * 2 + 1] = f.d.y / sdLen;
        } else {
          _mat4.makeScale(0, 0, 0);
          this.panelsMesh.setMatrixAt(i, _mat4);
          this.panelDataArr[i * 4] = 0;
        }
      }
      this.panelsMesh.instanceMatrix.needsUpdate = true;
      this.panelDataAttr.needsUpdate = true;
      this.panelShiftAttr.needsUpdate = true;
    }

    // --- Draw 2: 18 vết chém chính + 18 dư ảnh echo (0,00 → 1,90 s) ---
    const showGlow = t > 0 && t < 1.9;
    this.glowMesh.visible = showGlow;
    if (showGlow) {
      for (let echo = 0; echo < 2; echo++) {
        for (let i = 0; i < QUANTITY; i++) {
          const idx = echo * QUANTITY + i;
          const f = this.frames[i]!;
          let localT = t - echo * 0.12;
          if (echo === 1) localT = Math.min(localT, REND_RELEASE + 0.1);
          const age = localT - f.birth;
          const exitP = echo === 1 ? sstep(1.15, 1.9, t) : sstep(REND_RELEASE, REND_EXIT, localT);
          const alive = age >= 0 && localT < REND_EXIT ? 1 : 0;
          const guide = echo === 0 && i <= 2 ? sstep(0.01, 0.1, t) * (1 - sstep(0.14, 0.2, t)) : 0;
          let alpha = Math.max(alive, guide * 0.24);
          if (echo === 1) alpha *= sstep(0.98, 1.03, t) * 0.65;
          const exitMul = echo === 1 ? 1 - exitP : (1 - exitP) * (1 - exitP);

          if (alpha * exitMul > 0.003) {
            const sweep = age < 0 ? 1 : sstep(0, 0.06, age);
            const expand = 1 + 0.8 * sstep(REND_RELEASE, REND_EXIT, localT);
            const halfLen = f.len * REND_SIZE * expand;
            let halfW = f.width * 5.5 * 0.375 * REND_SIZE;
            if (echo === 1) halfW *= 1.5;
            if (age < 0) halfW *= 0.1;

            // Hướng bề rộng của dải hào quang vuông góc cả trục chém `f.d` lẫn tia tới camera
            _toCam.subVectors(_camLocal, f.center).normalize();
            _axisY.crossVectors(_toCam, f.d);
            if (_axisY.lengthSq() < 1e-6) _axisY.copy(f.s);
            else _axisY.normalize();
            _axisZ.crossVectors(f.d, _axisY).normalize();
            _axisX.copy(f.d).multiplyScalar(halfLen);
            _axisY.multiplyScalar(halfW);
            _basis.makeBasis(_axisX, _axisY, _axisZ);
            _pos.copy(f.center).addScaledVector(f.d, f.anchor * (1 - expand) * f.len * REND_SIZE);
            _basis.setPosition(_pos);
            this.glowMesh.setMatrixAt(idx, _basis);

            this.glowDataArr[idx * 4] = alpha;
            this.glowDataArr[idx * 4 + 1] = exitMul;
            this.glowDataArr[idx * 4 + 2] = echo;
            this.glowDataArr[idx * 4 + 3] = sweep;
          } else {
            _mat4.makeScale(0, 0, 0);
            this.glowMesh.setMatrixAt(idx, _mat4);
            this.glowDataArr[idx * 4] = 0;
          }
        }
      }
      this.glowMesh.instanceMatrix.needsUpdate = true;
      this.glowDataAttr.needsUpdate = true;
    }

    // --- Draw 3: 38 mảnh kính không gian vỡ tung lơ lửng (1,00 → 3,40 s) ---
    const showShards = t > REND_RELEASE && t < LK_DURATION;
    this.shardsMesh.visible = showShards;
    if (showShards) {
      const impAge = Math.max(0, t - REND_RELEASE);
      const kick = 1 - Math.exp(-5 * impAge);
      const growth = 1 + 0.65 * sstep(0, 0.1, impAge);
      const enter = sstep(0, 0.045, impAge);
      for (let s = 0; s < SHARD_COUNT; s++) {
        const sh = this.shards[s]!;
        const f = this.frames[sh.cutIdx]!;
        const alpha = enter * (1 - sstep(sh.fadeStart, LK_DURATION, t));
        if (alpha > 0.004) {
          const shardScale = (sh.sw < 0.58 ? 0.9 + (1.2 - 0.9) * sh.sz : 0.2 + (0.4 - 0.2) * sh.sz) * growth * REND_SIZE;
          const lenScale = 0.65 + (2.4 - 0.65) * rh(sh.sx * 997 + 307);
          const widScale = 0.2 + (1.4 - 0.2) * rh(sh.sy * 997 + 331);
          const ang = sh.baseAngle + sh.spinSign * sh.spinAmp * kick;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);

          // Xoay trong mặt phẳng (d, s) của đường chém gốc
          _rotX.copy(f.d).multiplyScalar(ca).addScaledVector(f.s, sa).multiplyScalar(lenScale * shardScale);
          _rotY.copy(f.d).multiplyScalar(-sa).addScaledVector(f.s, ca).multiplyScalar(widScale * shardScale);
          _basis.makeBasis(_rotX, _rotY, f.n);
          _pos.copy(sh.basePos).addScaledVector(sh.burstDir, 2.2 * REND_SIZE * kick);
          _basis.setPosition(_pos);
          this.shardsMesh.setMatrixAt(s, _basis);

          this.shardDataArr[s * 4] = alpha;
          this.shardDataArr[s * 4 + 1] = sh.sw;
          this.shardDataArr[s * 4 + 2] = sh.topWidth;
          this.shardDataArr[s * 4 + 3] = sh.apexNorm;

          const sdLen = Math.hypot(f.d.x, f.d.y) || 1;
          this.shardShiftArr[s * 2] = (f.d.x / sdLen) * sh.shiftSign;
          this.shardShiftArr[s * 2 + 1] = (f.d.y / sdLen) * sh.shiftSign;
        } else {
          _mat4.makeScale(0, 0, 0);
          this.shardsMesh.setMatrixAt(s, _mat4);
          this.shardDataArr[s * 4] = 0;
        }
      }
      this.shardsMesh.instanceMatrix.needsUpdate = true;
      this.shardDataAttr.needsUpdate = true;
      this.shardShiftAttr.needsUpdate = true;
    }

    // --- Draw 4: Chớp kim cương trung tâm (1,00 → 1,18 s) ---
    const impA = sstep(REND_RELEASE, REND_RELEASE + 0.025, t) * (1 - sstep(REND_RELEASE + 0.08, REND_RELEASE + 0.18, t));
    uLk.impactAlpha.value = impA;
    this.impactMesh.visible = impA > 0.004;
    if (this.impactMesh.visible) {
      this.impactMesh.position.copy(this.rendCenter);
      _lookMat.lookAt(_camLocal, this.rendCenter, _up);
      this.impactMesh.quaternion.setFromRotationMatrix(_lookMat);
      this.impactMesh.scale.setScalar(0.8 * REND_SIZE);
    }
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.panelsMesh.dispose();
    this.glowMesh.dispose();
    this.shardsMesh.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
