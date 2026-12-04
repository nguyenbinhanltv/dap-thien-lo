import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  attribute,
  clamp,
  dot,
  exp,
  float,
  fwidth,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  normalView,
  positionGeometry,
  positionWorld,
  pow,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { groundAt } from '../../base/levelCtx';
import { DEFAULT_LONG_UYEN_STYLE, type LongUyenStyleKey } from '../weapons/longUyen/styles';
import { vnoise, type N } from './common';

/**
 * Kiếm Khí Quạt — port nguyên bản không nén `energy-sword-wave.js` (`EnergySwordWaveFanVFX`, `扇形劍氣`, 1,55 s, 5 đạo quạt 60°, bay 17,5 m)
 * sang TSL WebGPU/WebGL2, thay VFX chiêu `thien_kiem_hoa_hinh` (Thiên Kiếm Hóa Hình) của Kiếm tu:
 *   - 5 đạo trăng khuyết khối 3D quạt 60° (0°, ±15°, ±30°), mỗi đạo đủ 4 lớp (`blade` 44×24 + `aura` 32×16 + `inkVeil` 36×16 + `ribbon` 28×6).
 *   - Mặt đất cho đủ 5 đạo: `trench` rãnh cày xé đất (polygonOffset) + `seam` vệt sáng tiếp xúc vuốt kim + `headPlow` sóng cày chữ V +
 *     `headSplash` vây bắn 2 sườn 14×16 + `headFlare` chớp plasma tiếp xúc (billboard) + `originBurst` chớp phóng mặt đất.
 *   - Đầy đủ mọi bể hạt nguyên bản cho cả 5 đạo (không giảm số lượng): 290 đá nảy 3 nhịp (`58×5`), 360 tia lửa (`72×5`), 230 tia kim (`46×5`),
 *     110 vệt tốc độ mực vuốt nhọn (`22×5`), 190 sao 4 cánh lấp lánh (`38×5`), 18 khối khói phóng.
 *
 * Gộp lossless đúng 11 draw calls cố định (`<= FX_KIEM_DRAWS`), 0 draw call khi rảnh, 0 cấp phát trong `update()`, đồng bộ đủ 4 phong cách Long Uyên.
 */

export const KQ_DURATION = 1.55;
const WAVE_COUNT = 5;
const SPREAD_RAD = THREE.MathUtils.degToRad(60);
const TRAVEL_DIST = 17.5;
const START_Z = 0;
const ROCKS_PER_WAVE = 58;
const SPARKS_PER_WAVE = 72;
const NEEDLES_PER_WAVE = 46;
const INK_LINES_PER_WAVE = 22;
const STARS_PER_WAVE = 38;
const MAX_ROCKS = ROCKS_PER_WAVE * WAVE_COUNT; // 290
const MAX_SPARKS = SPARKS_PER_WAVE * WAVE_COUNT; // 360
const MAX_NEEDLES = NEEDLES_PER_WAVE * WAVE_COUNT; // 230
const MAX_INK_LINES = INK_LINES_PER_WAVE * WAVE_COUNT; // 110
const MAX_STARS = STARS_PER_WAVE * WAVE_COUNT; // 190
const MAX_SMOKE = 18;
const MAX_FLARES = WAVE_COUNT + 1; // 5 headFlares + 1 originBurst

interface KqPalette {
  core: string;
  mid: string;
  deep: string;
  ink: string;
  spark: string;
  smoke: string;
  rock: string;
  /** 0 = nền sáng giấy tuyên (Thủy Mặc), >0 = phong cách đậm rực HDR. */
  darkMode: number;
}

const STYLE_PALETTES: Readonly<Record<LongUyenStyleKey, KqPalette>> = {
  // Thủy Mặc: mực tàu + thanh ngọc trầm + vàng kim cổ (rõ nét trên nền giấy sáng)
  thuymac: { core: '#FFFDF2', mid: '#3B7D70', deep: '#163530', ink: '#101616', spark: '#E8C872', smoke: '#4A5D58', rock: '#353C3B', darkMode: 0 },
  // Ngân Long: nguyên bản bảng màu 蒼藍劍氣 (`azure` của JS gốc)
  donghua: { core: '#E6FFFF', mid: '#0095FF', deep: '#0033CC', ink: '#080C1A', spark: '#FFA833', smoke: '#486685', rock: '#323A46', darkMode: 0.72 },
  // Khắc Kim: bảng màu 聖光金焰 (`solar`) + điểm chu sa
  khackim: { core: '#FFFBF0', mid: '#F5B824', deep: '#9E3814', ink: '#1C120C', spark: '#FFEE98', smoke: '#6A5648', rock: '#3E332C', darkMode: 0.6 },
  // U Minh: bảng màu 緋紅幽冥 (`crimson` + `void` huyết sát)
  uminh: { core: '#FFF0F5', mid: '#F02255', deep: '#6E0A26', ink: '#16060D', spark: '#FF98B0', smoke: '#523B4B', rock: '#33242C', darkMode: 0.78 },
};

const initPal = STYLE_PALETTES[DEFAULT_LONG_UYEN_STYLE];
const uKq = {
  core: uniform(new THREE.Color(initPal.core)),
  mid: uniform(new THREE.Color(initPal.mid)),
  deep: uniform(new THREE.Color(initPal.deep)),
  ink: uniform(new THREE.Color(initPal.ink)),
  spark: uniform(new THREE.Color(initPal.spark)),
  smoke: uniform(new THREE.Color(initPal.smoke)),
  rock: uniform(new THREE.Color(initPal.rock)),
  darkMode: uniform(initPal.darkMode),
  intensity: uniform(1.25),
  time: uniform(0),
  bladeFade: uniform(0),
  trenchFade: uniform(0),
  bladeTipZ: uniform(0),
  maxTrailLen: uniform(13.5),
  originAlpha: uniform(0),
  smokeOpacity: uniform(0),
  floorY: uniform(0),
};

export function setKiemQuatStyle(key: LongUyenStyleKey): void {
  const p = STYLE_PALETTES[key];
  uKq.core.value.set(p.core);
  uKq.mid.value.set(p.mid);
  uKq.deep.value.set(p.deep);
  uKq.ink.value.set(p.ink);
  uKq.spark.value.set(p.spark);
  uKq.smoke.value.set(p.smoke);
  uKq.rock.value.set(p.rock);
  uKq.darkMode.value = p.darkMode;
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

/** Nhiễu mượt 2D biên độ [-1, 1] tương đương `snoise` trong `energy-sword-wave.js`. */
const snoise2 = (p: N): N => vnoise(p).mul(2).sub(1);
/** FBM 3 tầng khớp hệ số 0,55 / 0,30 / 0,15 của `EnergySwordWaveVFX.GLSL_NOISE`. */
const fbm3 = (p: N): N =>
  snoise2(p)
    .mul(0.55)
    .add(snoise2(p.mul(2.13).add(vec2(13.7, 7.1))).mul(0.3))
    .add(snoise2(p.mul(4.31).add(vec2(3.2, 19.4))).mul(0.15));

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** PRNG Park-Miller khớp chính xác `_seededRandom(202607)` của `energy-sword-wave.js`. */
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeMat(
  colorNode: N,
  opacityNode: N,
  mode: 'premul' | 'normal',
  doubleSide = true,
  bloom = 0,
  polyOff = false,
): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial();
  m.lights = false;
  m.roughness = 1;
  m.metalness = 0;
  m.emissiveNode = vec3(0, 0, 0);
  m.transparent = true;
  m.depthWrite = false;
  m.side = doubleSide ? THREE.DoubleSide : THREE.FrontSide;
  m.forceSinglePass = true;
  if (polyOff) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -4;
    m.polygonOffsetUnits = -4;
  }
  if (mode === 'premul') {
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendEquation = THREE.AddEquation;
  } else {
    m.blending = THREE.NormalBlending;
  }
  m.colorNode = colorNode;
  m.opacityNode = opacityNode;
  if (bloom > 0) markBloom(m, bloom);
  return m;
}

/** Gộp nhiều BufferGeometry cùng cấu trúc (position, uv) kèm thuộc tính `aLayer` để giảm draw call lossless. */
function mergeLayered(parts: readonly { geo: THREE.BufferGeometry; layer: number }[]): THREE.BufferGeometry {
  let vTotal = 0;
  let iTotal = 0;
  for (const p of parts) {
    const pAttr = p.geo.getAttribute('position') as THREE.BufferAttribute;
    vTotal += pAttr.count;
    iTotal += p.geo.index ? p.geo.index.count : pAttr.count;
  }
  const pos = new Float32Array(vTotal * 3);
  const uvs = new Float32Array(vTotal * 2);
  const lay = new Float32Array(vTotal);
  const idx = new Uint32Array(iTotal);
  let vOff = 0;
  let iOff = 0;
  for (const p of parts) {
    const pAttr = p.geo.getAttribute('position') as THREE.BufferAttribute;
    const uAttr = p.geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const n = pAttr.count;
    for (let i = 0; i < n; i++) {
      pos[(vOff + i) * 3] = pAttr.getX(i);
      pos[(vOff + i) * 3 + 1] = pAttr.getY(i);
      pos[(vOff + i) * 3 + 2] = pAttr.getZ(i);
      uvs[(vOff + i) * 2] = uAttr ? uAttr.getX(i) : 0;
      uvs[(vOff + i) * 2 + 1] = uAttr ? uAttr.getY(i) : 0;
      lay[vOff + i] = p.layer;
    }
    if (p.geo.index) {
      const ix = p.geo.index;
      for (let i = 0; i < ix.count; i++) idx[iOff + i] = ix.getX(i) + vOff;
      iOff += ix.count;
    } else {
      for (let i = 0; i < n; i++) idx[iOff + i] = vOff + i;
      iOff += n;
    }
    vOff += n;
    p.geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('aLayer', new THREE.BufferAttribute(lay, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeVertexNormals();
  return out;
}

/** Dựng hình học trăng khuyết 3D nguyên bản `_createCrescentGeometry` của `energy-sword-wave.js`. */
function createCrescentGeo(uSegs: number, vSegs: number, trailScale: number, radiusScale: number, flareWidth: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sides = [-1, 1];
  const vertsPerSide = (uSegs + 1) * (vSegs + 1);
  for (let s = 0; s < 2; s++) {
    const side = sides[s]!;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = -0.12 + (1.88 - -0.12) * u;
      const yBase = (Math.sin(theta) - Math.sin(-0.12)) * 5.25 * radiusScale;
      const zBase = Math.cos(theta - 0.16) * 3.25 * radiusScale;
      const wakeProfile = 0.42 + 0.58 * Math.sin(Math.pow(u, 0.78) * Math.PI * 0.92 + 0.16);
      const trailLen = 8.4 * trailScale * wakeProfile;
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        const z = zBase - v * trailLen;
        const yLift = Math.sin(v * Math.PI * 0.7) * (0.28 - u * 0.55) * radiusScale;
        const y = Math.max(-0.08, yBase + yLift);
        const arcEnv = Math.sin(u * Math.PI * 0.95 + 0.05);
        const x = side * Math.pow(v, 0.75) * flareWidth * (0.35 + 0.65 * arcEnv);
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    const baseOff = s * vertsPerSide;
    for (let iu = 0; iu < uSegs; iu++) {
      for (let iv = 0; iv < vSegs; iv++) {
        const a = baseOff + iu * (vSegs + 1) + iv;
        const b = a + 1;
        const c = a + (vSegs + 1);
        const d = c + 1;
        if (side > 0) indices.push(a, b, d, a, d, c);
        else indices.push(a, d, b, a, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Dải lụa năng lượng đỉnh lưỡi nguyên bản (`ribbonGeo` 28×6). */
function createRibbonGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 28, 6);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) + 0.5;
    const w = pos.getY(i);
    const z = -0.35 - t * 10.5;
    const y = 6 - Math.pow(t, 1.35) * 1.45 + Math.sin(t * 4.2) * 0.28 + w * (1.25 - t * 0.7);
    const x = Math.sin(t * 3.5) * 0.35 + w * 0.22;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Vây năng lượng bắn hai sườn tiếp đất nguyên bản (`splashGeo` 14×16 × 2 bên). */
function createSplashGeo(): THREE.BufferGeometry {
  const uSegs = 14;
  const vSegs = 16;
  const spPos: number[] = [];
  const spUvs: number[] = [];
  const spIdx: number[] = [];
  const sides = [-1, 1];
  const vertsPerSide = (uSegs + 1) * (vSegs + 1);
  for (let s = 0; s < 2; s++) {
    const side = sides[s]!;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        const z = 3.38 - v * 3.15 - u * 0.55;
        const y = 0.04 + u * (0.26 + Math.sin(Math.pow(v, 0.7) * Math.PI * 0.82) * 1.48);
        const xFlare = 0.05 + Math.pow(v, 0.82) * 0.88 + Math.pow(u, 1.15) * (0.34 + v * 0.52);
        spPos.push(side * xFlare, y, z);
        spUvs.push(u, v);
      }
    }
    const baseOff = s * vertsPerSide;
    for (let iu = 0; iu < uSegs; iu++) {
      for (let iv = 0; iv < vSegs; iv++) {
        const a = baseOff + iu * (vSegs + 1) + iv;
        const b = a + 1;
        const c = a + (vSegs + 1);
        const d = c + 1;
        if (side > 0) spIdx.push(a, b, d, a, d, c);
        else spIdx.push(a, d, b, a, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(spUvs, 2));
  geo.setIndex(spIdx);
  geo.computeVertexNormals();
  return geo;
}

/** Đá vụn góc cạnh nguyên bản `IcosahedronGeometry(0.18, 0)` có jitter đỉnh. */
function createRockGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.18, 0);
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const j = 0.78 + ((i * 37) % 10) * 0.045;
    p.setXYZ(i, p.getX(i) * j * 1.15, p.getY(i) * j * 0.82, p.getZ(i) * j * 1.05);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------- Vật liệu TSL (11 draw calls cố định) ----------

/** Draw 1: Gộp lossless 3 lớp phát sáng trên thân trăng khuyết (`aLayer = 0 blade | 1 aura | 2 ribbon`). */
function buildBladeLayersMat(): THREE.MeshStandardNodeMaterial {
  const layer = attribute('aLayer', 'float');
  const isBlade = step(layer, 0.5);
  const isRibbon = step(1.5, layer);
  const isAura = float(1).sub(isBlade).sub(isRibbon);
  const uv0 = uv();
  const u = uv0.x;
  const v = uv0.y;
  const t = uKq.time;

  // --- Layer 0: bladeMaterial nguyên bản ---
  const streak1 = snoise2(vec2(u.mul(14), v.mul(2.6).sub(t.mul(8.5))));
  const streak2 = snoise2(vec2(u.mul(28).add(4.1), v.mul(4.5).sub(t.mul(13))));
  const wisps = fbm3(vec2(u.mul(7), v.mul(2.2).sub(t.mul(6))));
  const edgeThick = mix(float(0.11), float(0.045), safePow(u, 1.2));
  const edgeDist = v.add(streak1.mul(0.014));
  const hotCore = invSmooth(edgeThick, 0, edgeDist);
  const crispRim = invSmooth(edgeThick.mul(0.48), 0, edgeDist);
  const groundHot = invSmooth(0.22, 0, u).mul(invSmooth(0.45, 0, v));
  const tailFade = invSmooth(1, 0.08, v.add(wisps.mul(0.34)));
  // Khi 5 đạo sóng tan (`bladeFade` giảm 1→0), đẩy ngưỡng xé phi bạch tăng động + ánh vàng kim bám mép rách (vòng #63)
  const dis = clamp(float(1).sub(uKq.bladeFade), 0, 1);
  const streakField = streak1.mul(0.65).add(streak2.mul(0.35)).toVar();
  const cutLo = float(-0.25).add(dis.mul(0.75));
  const streakBands = smoothstep(cutLo, cutLo.add(0.92), streakField);
  const tearGlint = streakBands.mul(invSmooth(cutLo.add(1.05), cutLo.add(0.25), streakField)).mul(dis);
  const bodyEnergy = tailFade.mul(float(0.38).add(streakBands.mul(0.75)));
  const topFeather = invSmooth(1, 0.78, u.add(v.mul(0.16)));
  const bottomEdge = smoothstep(0, 0.055, u.add(streak1.mul(0.012)));
  // Vai mực tàu đậm sát sau mép sắc (`v = 0,06..0,44`, chỉ kích trên Thủy Mặc `darkMode = 0`) chống hòa trắng trên sân giấy
  const inkShoulder = smoothstep(0.05, 0.14, v).mul(invSmooth(0.44, 0.16, v)).mul(float(1).sub(uKq.darkMode));
  const bCol0 = mix(uKq.deep, uKq.mid, clamp(bodyEnergy.mul(1.15).add(hotCore.mul(0.6)), 0, 1));
  const bColInk = mix(bCol0, uKq.ink, inkShoulder.mul(0.56));
  const tipCol = mix(mix(uKq.spark.mul(1.22), uKq.core, 0.38), uKq.core.mul(1.65), uKq.darkMode);
  const bCol1 = mix(bColInk, tipCol, clamp(hotCore.mul(0.92).add(crispRim.mul(0.65)).add(groundHot.mul(0.75)), 0, 1));
  const fineHi = smoothstep(0.55, 0.88, streak2).mul(invSmooth(0.85, 0.05, v)).mul(0.55);
  const bladeCol = bCol1.add(mix(uKq.spark, uKq.core, uKq.darkMode).mul(fineHi.add(tearGlint.mul(0.65)))).mul(uKq.intensity);
  const bladeA = clamp(hotCore.mul(1.15).add(bodyEnergy.mul(0.78)).add(groundHot.mul(0.65)).add(inkShoulder.mul(0.22)).mul(topFeather).mul(bottomEdge), 0, 1).mul(uKq.bladeFade);

  // --- Layer 1: auraMaterial nguyên bản ---
  const an = snoise2(vec2(u.mul(6), v.mul(2).sub(t.mul(5))));
  const edgeGlow = exp(v.mul(-4.2)).mul(float(0.65).add(invSmooth(0.85, 0, u).mul(0.35)));
  const softBody = invSmooth(0.95, 0, v.add(an.mul(0.25))).mul(0.22);
  const tipMask = invSmooth(1, 0.72, u);
  const botMask = smoothstep(0, 0.07, u.add(an.mul(0.015)));
  const auraCol = mix(uKq.mid, uKq.core, exp(v.mul(-9)).mul(0.7)).mul(uKq.intensity);
  const auraA = edgeGlow.mul(0.42).add(softBody).mul(tipMask).mul(botMask).mul(uKq.bladeFade);

  // --- Layer 2: ribbonMaterial nguyên bản ---
  const rw = abs(v.sub(0.5)).mul(2);
  const rn = snoise2(vec2(u.mul(5).sub(t.mul(7.5)), v.mul(4.5)));
  const rib = invSmooth(1, 0, rw.add(rn.mul(0.38)));
  const lenMask = smoothstep(0, 0.12, u).mul(invSmooth(1, 0.15, u));
  const ribCol = mix(uKq.mid, uKq.core, invSmooth(0.65, 0, rw).mul(0.55)).mul(uKq.intensity);
  const ribA = rib.mul(lenMask).mul(0.52).mul(uKq.bladeFade);

  const col = softCapHDR(bladeCol.mul(isBlade).add(auraCol.mul(isAura)).add(ribCol.mul(isRibbon)));
  const alpha = clamp(bladeA.mul(isBlade).add(auraA.mul(isAura)).add(ribA.mul(isRibbon)), 0, 1);
  // Premultiplied: nền giấy sáng (darkMode=0) giữ độ đục sắc nét để nổi trên giấy; phong cách tối chuyển mạnh sang phát sáng cộng
  const op = alpha.mul(mix(float(0.82), float(0.18), uKq.darkMode));
  return makeMat(col.mul(alpha), op, 'premul', true, VFX_BLOOM_K * 0.92);
}

/** Draw 2: Lớp mực tàu loang sau mép cắt (`inkVeilMaterial` nguyên bản, NormalBlending). */
function buildInkVeilMat(): THREE.MeshStandardNodeMaterial {
  const uv0 = uv();
  const u = uv0.x;
  const v = uv0.y;
  const t = uKq.time;
  const bandMask = smoothstep(0.11, 0.22, v).mul(invSmooth(0.86, 0.32, v));
  const arcMask = smoothstep(0.05, 0.2, u).mul(invSmooth(0.9, 0.65, u));
  const n1 = snoise2(vec2(u.mul(10), v.mul(3.8).sub(t.mul(7.2))));
  const n2 = snoise2(vec2(u.mul(21).add(3), v.mul(6.5).sub(t.mul(10.5))));
  const shape = n1.mul(0.65).add(n2.mul(0.35));
  const inkCut = float(0.32).add(clamp(float(1).sub(uKq.bladeFade), 0, 1).mul(0.34));
  const inkBlob = smoothstep(inkCut, inkCut.add(0.12), shape).mul(bandMask).mul(arcMask);
  const alpha = clamp(inkBlob.mul(mix(float(0.88), float(0.68), uKq.darkMode)).mul(uKq.bladeFade), 0, 1);
  return makeMat(uKq.ink, alpha, 'normal', true, 0);
}

/** Draw 3: Rãnh xé đất cháy sém dưới 5 đạo sóng (`trenchMaterial` nguyên bản, polygonOffset chống cắt sàn). */
function buildTrenchMat(): THREE.MeshStandardNodeMaterial {
  const p = positionGeometry;
  const z = p.z;
  const x = abs(p.x);
  const tipZ = uKq.bladeTipZ;
  const inRange = step(float(START_Z - 0.5), z).mul(step(z, tipZ));
  const distBehind = max(float(0), tipZ.sub(z));
  const startCap = smoothstep(START_Z - 0.5, START_Z + 0.7, z);
  const frontCap = invSmooth(tipZ, tipZ.sub(0.55), z);
  const edgeNoise = snoise2(vec2(z.mul(0.75), float(1.7))).mul(0.34).add(snoise2(vec2(z.mul(2.1), float(4.2))).mul(0.14));
  const width = float(1.15).add(edgeNoise).mul(float(0.14).add(frontCap.mul(0.86)));
  const trenchMask = invSmooth(width, width.mul(0.12), x).mul(startCap).mul(invSmooth(tipZ, tipZ.sub(0.18), z));
  const crackPat = abs(snoise2(vec2(p.x.mul(2.4), z.mul(1.45))));
  const cracks = invSmooth(0.14, 0.02, crackPat);
  const recency = exp(distBehind.mul(-0.12));
  const thinFissure = invSmooth(0.055, 0, x).mul(recency).mul(frontCap);
  const scorched = mix(uKq.ink.mul(1.15), vec3(0.04, 0.045, 0.06), uKq.darkMode);
  const emberGlow = mix(uKq.mid, uKq.spark, 0.35).mul(cracks).mul(recency).mul(1.35);
  const fissureGlow = mix(uKq.mid, uKq.core, 0.65).mul(thinFissure).mul(0.95);
  const col = softCapHDR(scorched.add(emberGlow).add(fissureGlow));
  const alpha = clamp(trenchMask.mul(0.88).add(thinFissure.mul(0.3)), 0, 1).mul(uKq.trenchFade).mul(inRange);
  return makeMat(col, alpha, 'normal', true, 0, true);
}

/** Draw 4: Gộp lossless 3 lớp tiếp xúc mặt đất (`aLayer = 0 seam | 1 headPlow | 2 headSplash`). */
function buildContactLayersMat(): THREE.MeshStandardNodeMaterial {
  const layer = attribute('aLayer', 'float');
  const isSeam = step(layer, 0.5);
  const isSplash = step(1.5, layer);
  const isPlow = float(1).sub(isSeam).sub(isSplash);
  const uv0 = uv();
  const p = positionGeometry;
  const t = uKq.time;

  // --- Layer 0: seamMaterial nguyên bản ---
  const distB = float(3.05).sub(p.z);
  const seamIn = step(0, distB).mul(step(distB, uKq.maxTrailLen));
  const tailToHead = clamp(float(1).sub(distB.div(max(uKq.maxTrailLen, 0.01))), 0, 1);
  const headToTail = float(1).sub(tailToHead);
  const frontPinch = smoothstep(0, 0.035, headToTail);
  const needleProf = safePow(tailToHead, 1.85);
  const curHalfW = max(float(0.012), needleProf.mul(float(0.45).add(frontPinch.mul(0.55))));
  const sx = abs(uv0.x.sub(0.5)).mul(2);
  const flick = snoise2(vec2(distB.mul(2.2).sub(t.mul(16)), float(2))).mul(0.08).mul(needleProf);
  const nx = max(float(0), sx.sub(abs(flick).mul(0.2))).div(curHalfW);
  const coreLine = invSmooth(0.4, 0, nx);
  const tightHalo = exp(nx.mul(-3.6)).mul(0.45);
  const tailTipFade = smoothstep(0, 0.07, tailToHead);
  const tipFlare = exp(length(vec2(sx.mul(2.8), headToTail.mul(15))).mul(-2.5)).mul(0.9).mul(frontPinch);
  const seamTip = mix(mix(uKq.spark.mul(1.22), uKq.core, 0.42), uKq.core.mul(1.55), uKq.darkMode);
  const seamBase = mix(uKq.deep, uKq.mid, uKq.darkMode);
  const seamCol = mix(seamBase, seamTip, clamp(coreLine.mul(0.92).add(tipFlare.mul(0.5)), 0, 1)).mul(uKq.intensity);
  const seamA = clamp(coreLine.add(tightHalo).mul(tailTipFade).add(tipFlare), 0, 1).mul(uKq.bladeFade).mul(seamIn);

  // --- Layer 1: headPlowMat nguyên bản ---
  const dz = float(3.18).sub(p.z);
  const ax = abs(p.x);
  const pn1 = snoise2(vec2(p.x.mul(2.8), dz.mul(2.2).sub(t.mul(15))));
  const pn2 = snoise2(vec2(p.x.mul(6.2).add(3.1), dz.mul(4).sub(t.mul(22))));
  const noseDist = length(vec2(ax.mul(1.45), dz.sub(0.12).mul(0.92)));
  const nosePool = exp(noseDist.mul(float(2.65).sub(pn1.mul(0.42)).negate()));
  const noseHot = exp(noseDist.mul(-5.2));
  const wingActive = smoothstep(-0.32, 0.18, dz).mul(invSmooth(3.15, 0.45, dz));
  const wingCurve = float(0.14).add(safePow(max(float(0), dz.add(0.12)), 0.74).mul(0.64));
  const wingDist = abs(ax.sub(wingCurve).add(pn1.mul(0.11)));
  const bowWing = exp(wingDist.mul(-5.6)).mul(wingActive).mul(float(0.65).add(smoothstep(-0.3, 0.7, pn2).mul(0.45)));
  const crackle = smoothstep(0.58, 0.9, pn2).mul(exp(noseDist.mul(-2))).mul(0.45);
  const plowBounds = invSmooth(1.88, 1.15, ax).mul(smoothstep(-1.15, -0.35, dz)).mul(invSmooth(3.25, 1.8, dz));
  const plowTip = mix(mix(uKq.spark.mul(1.2), uKq.core, 0.42), uKq.core.mul(1.6), uKq.darkMode);
  const plowCol = mix(mix(uKq.deep, uKq.mid, uKq.darkMode), plowTip, clamp(noseHot.mul(0.95).add(bowWing.mul(0.45)).add(nosePool.mul(0.35)), 0, 1))
    .add(uKq.spark.mul(crackle).mul(0.55))
    .mul(uKq.intensity);
  const plowA = clamp(nosePool.mul(0.85).add(bowWing.mul(0.72)).add(crackle), 0, 1).mul(plowBounds).mul(uKq.bladeFade);

  // --- Layer 2: headSplashMat nguyên bản ---
  const su = uv0.x;
  const sv = uv0.y;
  const ss1 = snoise2(vec2(su.mul(8.5), sv.mul(3.5).sub(t.mul(16))));
  const ss2 = snoise2(vec2(su.mul(18).add(2.4), sv.mul(6.5).sub(t.mul(23))));
  const swisps = ss1.mul(0.65).add(ss2.mul(0.35));
  const frontIn = smoothstep(0, 0.09, sv);
  const backOut = invSmooth(1, 0.14, sv.add(swisps.mul(0.34)));
  const topOut = invSmooth(1, 0.12, su.add(swisps.mul(0.36)));
  const baseHot = invSmooth(0.38, 0, su).mul(invSmooth(0.55, 0, sv));
  const sbands = smoothstep(-0.22, 0.68, swisps);
  const splashCol = mix(uKq.mid, uKq.core.mul(1.55), clamp(baseHot.mul(0.85).add(smoothstep(0.45, 0.88, ss2).mul(0.45)), 0, 1)).mul(uKq.intensity);
  const splashA = clamp(baseHot.mul(0.92).add(frontIn.mul(backOut).mul(topOut).mul(float(0.36).add(sbands.mul(0.72)))).mul(frontIn).mul(topOut), 0, 1)
    .mul(0.85)
    .mul(uKq.bladeFade);

  const col = softCapHDR(seamCol.mul(isSeam).add(plowCol.mul(isPlow)).add(splashCol.mul(isSplash)));
  const alpha = clamp(seamA.mul(isSeam).add(plowA.mul(isPlow)).add(splashA.mul(isSplash)), 0, 1);
  const op = alpha.mul(mix(float(0.72), float(0.16), uKq.darkMode));
  return makeMat(col.mul(alpha), op, 'premul', true, VFX_BLOOM_K * 0.9, true);
}

/** Draw 5: 5 chớp plasma tiếp xúc đầu lưỡi (`aKind=0`, billboard) + 1 chớp phóng gốc (`aKind=1`, mặt đất). */
function buildFlareBurstMat(kindAttr: THREE.InstancedBufferAttribute): THREE.MeshStandardNodeMaterial {
  const kind = instancedBufferAttribute(kindAttr);
  const isOrigin = step(0.5, kind);
  const isHead = float(1).sub(isOrigin);
  const uv0 = uv();
  const p = uv0.sub(0.5).mul(2);
  const r = length(p);
  const t = uKq.time;

  // --- Head Contact Flare (billboard) ---
  const ang = atan(p.y, p.x);
  const boil = snoise2(vec2(ang.mul(3), r.mul(4.2).sub(t.mul(12))));
  const rayFlick = float(0.5).add(snoise2(vec2(ang.mul(7.5).add(t.mul(4)), float(1.7))).mul(0.5));
  const hCore = exp(r.mul(float(4.5).sub(boil.mul(0.65)).negate()));
  const hStreak = exp(abs(p.y).mul(-12.5)).mul(exp(abs(p.x).mul(-1.95))).mul(float(0.78).add(rayFlick.mul(0.22)));
  const diagRays = exp(abs(p.x.sub(p.y)).mul(-14)).add(exp(abs(p.x.add(p.y)).mul(-14))).mul(exp(r.mul(-2.9)));
  const outerHalo = exp(r.mul(-2.15)).mul(0.44);
  const groundSoft = smoothstep(-0.01, 0.24, positionWorld.y.sub(uKq.floorY));
  const edgeFade = invSmooth(1, 0.34, r);
  const headA = clamp(hCore.mul(1.15).add(hStreak.mul(0.85)).add(diagRays.mul(0.32)).add(outerHalo).mul(edgeFade).mul(groundSoft), 0, 1).mul(uKq.bladeFade);
  const flareTip = mix(mix(uKq.spark.mul(1.22), uKq.core, 0.4), uKq.core.mul(1.65), uKq.darkMode);
  const headCol = mix(mix(uKq.deep, uKq.mid, uKq.darkMode), flareTip, clamp(hCore.mul(0.92).add(hStreak.mul(0.62)), 0, 1))
    .add(uKq.spark.mul(smoothstep(0.62, 1, rayFlick)).mul(exp(r.mul(-3.6))).mul(0.35))
    .mul(uKq.intensity);

  // --- Origin Launch Burst (ground plane) ---
  const od = length(vec2(p.x, p.y.mul(1.8)));
  const oCore = exp(od.mul(-4.5));
  const oGlow = exp(od.mul(-1.9)).mul(0.6);
  const oClip = invSmooth(1, 0.55, od);
  const origA = clamp(oCore.add(oGlow), 0, 1).mul(oClip).mul(uKq.originAlpha);
  const origCol = mix(mix(uKq.deep, uKq.mid, uKq.darkMode), mix(uKq.spark.mul(1.22), uKq.core.mul(1.5), uKq.darkMode), oCore).mul(uKq.intensity);

  const col = softCapHDR(headCol.mul(isHead).add(origCol.mul(isOrigin)));
  const alpha = clamp(headA.mul(isHead).add(origA.mul(isOrigin)), 0, 1);
  const op = alpha.mul(mix(float(0.65), float(0.14), uKq.darkMode));
  return makeMat(col.mul(alpha), op, 'premul', true, VFX_BLOOM_K, true);
}

/** Draw 6: 290 đá nảy 3 nhịp (ánh sáng giả lập góc cạnh sắc nét, không phụ thuộc đèn cảnh). */
function buildRockMat(): THREE.MeshStandardNodeMaterial {
  const n = normalView;
  const ndl = clamp(dot(n, vec3(0.42, 0.78, 0.46)).mul(0.55).add(0.45), 0.25, 1.05);
  const rim = safePow(float(1).sub(abs(n.z)), 2.2).mul(0.28);
  const col = uKq.rock.mul(ndl).add(uKq.mid.mul(rim));
  const m = new THREE.MeshStandardNodeMaterial();
  m.lights = false;
  m.roughness = 0.88;
  m.metalness = 0.12;
  m.emissiveNode = vec3(0, 0, 0);
  m.colorNode = col;
  m.forceSinglePass = true;
  return m;
}

/** Draw 7: 360 tia lửa (`sparkMat` nguyên bản). */
function buildSparkMat(): THREE.MeshStandardNodeMaterial {
  const uv0 = uv();
  const w = abs(uv0.x.sub(0.5)).mul(2);
  const l = smoothstep(0, 0.25, uv0.y).mul(invSmooth(1, 0.3, uv0.y));
  const core = invSmooth(1, 0, w).mul(l);
  const col = softCapHDR(mix(uKq.spark, vec3(1, 0.98, 0.88), core.mul(0.7)).mul(1.6).mul(uKq.intensity));
  return makeMat(col.mul(core), core.mul(mix(float(0.7), float(0.14), uKq.darkMode)), 'premul', true, VFX_BLOOM_K * 0.9);
}

/** Draw 8: 230 tia kim tốc độ (`needleMat` nguyên bản). */
function buildNeedleMat(): THREE.MeshStandardNodeMaterial {
  const uv0 = uv();
  const w = invSmooth(0.5, 0, abs(uv0.x.sub(0.5)));
  const l = smoothstep(0, 0.3, uv0.y).mul(invSmooth(1, 0.2, uv0.y));
  const a = w.mul(l).mul(0.9);
  const col = softCapHDR(mix(uKq.mid, uKq.core.mul(1.5), w.mul(0.75)).mul(uKq.intensity));
  return makeMat(col.mul(a), a.mul(mix(float(0.68), float(0.15), uKq.darkMode)), 'premul', true, VFX_BLOOM_K * 0.85);
}

/** Draw 9: 110 vệt tốc độ mực tàu vuốt nhọn có viền dịu (`inkLineMat` nguyên bản, NormalBlending). */
function buildInkLineMat(): THREE.MeshStandardNodeMaterial {
  const uv0 = uv();
  const taper = mix(float(0.3), float(1), smoothstep(0, 0.74, uv0.y));
  const crossStroke = uv0.x.mul(2).sub(1).div(taper);
  const x = abs(crossStroke);
  const edgeSoft = clamp(fwidth(crossStroke).mul(0.55), 0.08, 0.32);
  const coverage = invSmooth(float(0.84).add(edgeSoft), float(0.84).sub(edgeSoft), x)
    .mul(smoothstep(0, 0.18, uv0.y))
    .mul(invSmooth(1, 0.82, uv0.y));
  const rim = smoothstep(0.24, float(0.64).add(edgeSoft.mul(0.5)), x);
  const a = clamp(coverage.mul(mix(float(0.91), float(0.7), rim)), 0, 1);
  const col = mix(uKq.ink, mix(vec3(0.42, 0.47, 0.55), uKq.mid, 0.24), rim);
  return makeMat(col, a, 'normal', true, 0);
}

/** Draw 10: 190 sao 4 cánh lấp lánh billboard (`starMat` nguyên bản). */
function buildStarMat(): THREE.MeshStandardNodeMaterial {
  const p = abs(uv().sub(0.5)).mul(2);
  const rays = float(0.055).div(p.x.mul(p.y).add(0.022)).mul(invSmooth(1, 0.05, max(p.x, p.y)));
  const core = invSmooth(0.32, 0, length(p));
  const alpha = clamp(rays.mul(0.38).add(core), 0, 1);
  const col = softCapHDR(mix(uKq.mid, uKq.core.mul(1.6), clamp(core.add(rays.mul(0.35)), 0, 1)).mul(uKq.intensity));
  return makeMat(col.mul(alpha), alpha.mul(mix(float(0.65), float(0.14), uKq.darkMode)), 'premul', true, VFX_BLOOM_K * 0.9);
}

/** Draw 11: 18 khối khói phóng tại gốc (`smokeMat` nguyên bản làm mềm mép Fresnel). */
function buildSmokeMat(): THREE.MeshStandardNodeMaterial {
  const fresnel = clamp(abs(normalView.z), 0, 1);
  const soft = safePow(fresnel, 1.35);
  return makeMat(uKq.smoke, soft.mul(uKq.smokeOpacity), 'normal', false, 0);
}

// ---------- Dữ liệu hạt xác định (khớp nguyên bản 100%) ----------

interface RockItem {
  wave: number;
  spawnP: number;
  x0: number;
  y0: number;
  zOff: number;
  vx: number;
  vy: number;
  vz: number;
  rx0: number;
  ry0: number;
  rz0: number;
  rvx: number;
  rvy: number;
  rvz: number;
  scale: number;
  life: number;
}
interface SparkItem {
  wave: number;
  spawnP: number;
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  life: number;
}
interface NeedleItem {
  wave: number;
  phase: number;
  x: number;
  y: number;
  zLag: number;
  speed: number;
  lenScale: number;
  roll: number;
}
interface InkLineItem {
  wave: number;
  phase: number;
  x: number;
  y: number;
  zLag: number;
  speed: number;
  lenScale: number;
  pitch: number;
}
interface StarItem {
  wave: number;
  x: number;
  y: number;
  zLag: number;
  twinkleFreq: number;
  twinklePhase: number;
  scale: number;
}
interface SmokeItem {
  x0: number;
  y0: number;
  z0: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
}

const _mat4 = new THREE.Matrix4();
const _waveMat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _wPos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _wQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _lookMat = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _camLocal = new THREE.Vector3();

/** Góc quạt đối xứng 5 đạo xếp từ giữa ra ngoài: 0°, -15°, +15°, -30°, +30°. */
function computeFanOffsets(): number[] {
  const stepA = SPREAD_RAD / (WAVE_COUNT - 1);
  const raw: number[] = [];
  for (let i = 0; i < WAVE_COUNT; i++) raw.push(-SPREAD_RAD * 0.5 + i * stepA);
  raw.sort((a, b) => Math.abs(a) - Math.abs(b));
  return raw;
}

export class KiemQuatFx {
  readonly group = new THREE.Group();
  private active = false;
  private elapsed = 0;
  private readonly fanAngles = computeFanOffsets();
  private readonly fanSin = new Float32Array(WAVE_COUNT);
  private readonly fanCos = new Float32Array(WAVE_COUNT);

  private readonly bladeLayersMesh: THREE.InstancedMesh;
  private readonly inkVeilMesh: THREE.InstancedMesh;
  private readonly trenchMesh: THREE.InstancedMesh;
  private readonly contactLayersMesh: THREE.InstancedMesh;
  private readonly flareBurstMesh: THREE.InstancedMesh;
  private readonly rocksMesh: THREE.InstancedMesh;
  private readonly sparksMesh: THREE.InstancedMesh;
  private readonly needlesMesh: THREE.InstancedMesh;
  private readonly inkLinesMesh: THREE.InstancedMesh;
  private readonly starsMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;

  private readonly rocksData: RockItem[] = [];
  private readonly sparksData: SparkItem[] = [];
  private readonly needlesData: NeedleItem[] = [];
  private readonly inkLinesData: InkLineItem[] = [];
  private readonly starsData: StarItem[] = [];
  private readonly smokeData: SmokeItem[] = [];

  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  constructor() {
    this.group.name = 'KiemQuatFx';
    this.group.visible = false;
    for (let w = 0; w < WAVE_COUNT; w++) {
      this.fanSin[w] = Math.sin(this.fanAngles[w]!);
      this.fanCos[w] = Math.cos(this.fanAngles[w]!);
    }

    // Draw 1: blade + aura + ribbon (5 instances)
    const bladeLayersGeo = mergeLayered([
      { geo: createCrescentGeo(44, 24, 1, 1, 0.24), layer: 0 },
      { geo: createCrescentGeo(32, 16, 1.12, 1.045, 0.58), layer: 1 },
      { geo: createRibbonGeo(), layer: 2 },
    ]);
    const bladeLayersMat = buildBladeLayersMat();
    this.geos.push(bladeLayersGeo);
    this.mats.push(bladeLayersMat);
    this.bladeLayersMesh = new THREE.InstancedMesh(bladeLayersGeo, bladeLayersMat, WAVE_COUNT);
    this.bladeLayersMesh.frustumCulled = false;
    this.bladeLayersMesh.renderOrder = 3;
    this.group.add(this.bladeLayersMesh);

    // Draw 2: inkVeil (5 instances)
    const inkGeo = createCrescentGeo(36, 16, 0.88, 0.96, 0.32);
    const inkMat = buildInkVeilMat();
    this.geos.push(inkGeo);
    this.mats.push(inkMat);
    this.inkVeilMesh = new THREE.InstancedMesh(inkGeo, inkMat, WAVE_COUNT);
    this.inkVeilMesh.frustumCulled = false;
    this.inkVeilMesh.renderOrder = 1;
    this.group.add(this.inkVeilMesh);

    // Draw 3: ground trench (5 instances)
    const trenchLen = TRAVEL_DIST + 10.5;
    const trenchGeo = new THREE.PlaneGeometry(5.5, trenchLen, 1, 1);
    trenchGeo.rotateX(-Math.PI / 2);
    trenchGeo.translate(0, 0.08, START_Z + TRAVEL_DIST * 0.55);
    const trenchMat = buildTrenchMat();
    this.geos.push(trenchGeo);
    this.mats.push(trenchMat);
    this.trenchMesh = new THREE.InstancedMesh(trenchGeo, trenchMat, WAVE_COUNT);
    this.trenchMesh.frustumCulled = false;
    this.trenchMesh.renderOrder = 1;
    this.group.add(this.trenchMesh);

    // Draw 4: seam + headPlow + headSplash (5 instances)
    const seamGeo = new THREE.PlaneGeometry(0.62, 13.5, 1, 1);
    seamGeo.rotateX(-Math.PI / 2);
    seamGeo.translate(0, 0.1, -3.7);
    const plowGeo = new THREE.PlaneGeometry(3.8, 4.8, 1, 1);
    plowGeo.rotateX(-Math.PI / 2);
    plowGeo.translate(0, 0.11, 2.25);
    const contactGeo = mergeLayered([
      { geo: seamGeo, layer: 0 },
      { geo: plowGeo, layer: 1 },
      { geo: createSplashGeo(), layer: 2 },
    ]);
    const contactMat = buildContactLayersMat();
    this.geos.push(contactGeo);
    this.mats.push(contactMat);
    this.contactLayersMesh = new THREE.InstancedMesh(contactGeo, contactMat, WAVE_COUNT);
    this.contactLayersMesh.frustumCulled = false;
    this.contactLayersMesh.renderOrder = 4;
    this.group.add(this.contactLayersMesh);

    // Draw 5: 5 headFlares (billboard) + 1 originBurst (ground)
    const flareGeo = new THREE.PlaneGeometry(1, 1);
    const flareKinds = new Float32Array(MAX_FLARES);
    for (let i = 0; i < WAVE_COUNT; i++) flareKinds[i] = 0;
    flareKinds[WAVE_COUNT] = 1;
    const flareKindAttr = new THREE.InstancedBufferAttribute(flareKinds, 1);
    flareGeo.setAttribute('aKind', flareKindAttr);
    const flareMat = buildFlareBurstMat(flareKindAttr);
    this.geos.push(flareGeo);
    this.mats.push(flareMat);
    this.flareBurstMesh = new THREE.InstancedMesh(flareGeo, flareMat, MAX_FLARES);
    this.flareBurstMesh.frustumCulled = false;
    this.flareBurstMesh.renderOrder = 5;
    this.group.add(this.flareBurstMesh);

    // Draw 6: 290 rocks
    const rockGeo = createRockGeo();
    const rockMat = buildRockMat();
    this.geos.push(rockGeo);
    this.mats.push(rockMat);
    this.rocksMesh = new THREE.InstancedMesh(rockGeo, rockMat, MAX_ROCKS);
    this.rocksMesh.frustumCulled = false;
    this.rocksMesh.renderOrder = 2;
    this.group.add(this.rocksMesh);

    // Draw 7: 360 sparks
    const sparkGeo = new THREE.PlaneGeometry(0.075, 0.95);
    sparkGeo.rotateX(Math.PI / 2);
    const sparkMat = buildSparkMat();
    this.geos.push(sparkGeo);
    this.mats.push(sparkMat);
    this.sparksMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparksMesh.frustumCulled = false;
    this.sparksMesh.renderOrder = 4;
    this.group.add(this.sparksMesh);

    // Draw 8: 230 needles
    const needleGeo = new THREE.PlaneGeometry(0.06, 3.6);
    needleGeo.rotateX(Math.PI / 2);
    const needleMat = buildNeedleMat();
    this.geos.push(needleGeo);
    this.mats.push(needleMat);
    this.needlesMesh = new THREE.InstancedMesh(needleGeo, needleMat, MAX_NEEDLES);
    this.needlesMesh.frustumCulled = false;
    this.needlesMesh.renderOrder = 4;
    this.group.add(this.needlesMesh);

    // Draw 9: 110 ink speed lines
    const inkLineGeo = new THREE.PlaneGeometry(0.22, 5.2);
    inkLineGeo.rotateX(Math.PI / 2);
    const inkLineMat = buildInkLineMat();
    this.geos.push(inkLineGeo);
    this.mats.push(inkLineMat);
    this.inkLinesMesh = new THREE.InstancedMesh(inkLineGeo, inkLineMat, MAX_INK_LINES);
    this.inkLinesMesh.frustumCulled = false;
    this.inkLinesMesh.renderOrder = 1;
    this.group.add(this.inkLinesMesh);

    // Draw 10: 190 4-point twinkling stars
    const starGeo = new THREE.PlaneGeometry(0.68, 0.68);
    const starMat = buildStarMat();
    this.geos.push(starGeo);
    this.mats.push(starMat);
    this.starsMesh = new THREE.InstancedMesh(starGeo, starMat, MAX_STARS);
    this.starsMesh.frustumCulled = false;
    this.starsMesh.renderOrder = 5;
    this.group.add(this.starsMesh);

    // Draw 11: 18 launch smoke billows
    const smokeGeo = new THREE.IcosahedronGeometry(0.75, 1);
    const smokeMat = buildSmokeMat();
    this.geos.push(smokeGeo);
    this.mats.push(smokeMat);
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.renderOrder = 2;
    this.group.add(this.smokeMesh);

    this.initDeterministicPools();
  }

  private initDeterministicPools(): void {
    for (let w = 0; w < WAVE_COUNT; w++) {
      // Mỗi đạo dùng PRNG cùng hạt giống (lệch nhẹ theo w để 5 đạo không chồng y hệt nhau, vẫn giữ phân bố gốc)
      const rand = seededRandom(202607 + w * 97);
      for (let i = 0; i < ROCKS_PER_WAVE; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const spawnP = rand() * 0.64;
        const energyFalloff = 1 - 0.42 * sstep(0.34, 0.64, spawnP);
        this.rocksData.push({
          wave: w,
          spawnP,
          x0: side * (0.28 + rand() * 0.62),
          y0: 0.1 + rand() * 0.16,
          zOff: (rand() - 0.5) * 0.75,
          vx: side * (1.2 + rand() * 2.8) * energyFalloff,
          vy: (2.9 + rand() * 4.4) * energyFalloff,
          vz: -(1 + rand() * 3.2) * energyFalloff,
          rx0: rand() * 6,
          ry0: rand() * 6,
          rz0: rand() * 6,
          rvx: (rand() - 0.5) * 14,
          rvy: (rand() - 0.5) * 14,
          rvz: (rand() - 0.5) * 14,
          scale: (0.45 + rand() * 1.25) * (0.72 + 0.28 * energyFalloff),
          life: 0.52 + rand() * 0.38,
        });
      }
      for (let i = 0; i < SPARKS_PER_WAVE; i++) {
        this.sparksData.push({
          wave: w,
          spawnP: rand() * 0.7,
          x0: (rand() - 0.5) * 0.75,
          y0: 0.1 + rand() * 0.45,
          vx: (rand() - 0.5) * 3.8,
          vy: 1.5 + rand() * 4,
          vz: -(6.5 + rand() * 9),
          scale: 0.55 + rand() * 1.15,
          life: 0.18 + rand() * 0.28,
        });
      }
      for (let i = 0; i < NEEDLES_PER_WAVE; i++) {
        this.needlesData.push({
          wave: w,
          phase: rand(),
          x: (rand() - 0.5) * 2.2,
          y: 0.35 + rand() * 5.2,
          zLag: -(0.8 + rand() * 8.5),
          speed: 4 + rand() * 7,
          lenScale: 0.55 + rand() * 1.45,
          roll: rand() * Math.PI,
        });
      }
      for (let i = 0; i < INK_LINES_PER_WAVE; i++) {
        this.inkLinesData.push({
          wave: w,
          phase: rand(),
          x: (rand() - 0.5) * 2.6,
          y: 1.8 + rand() * 4.4,
          zLag: -(2 + rand() * 10),
          speed: 3 + rand() * 5,
          lenScale: 0.65 + rand() * 1.35,
          pitch: -0.06 + (rand() - 0.5) * 0.14,
        });
      }
      for (let i = 0; i < STARS_PER_WAVE; i++) {
        this.starsData.push({
          wave: w,
          x: (rand() - 0.5) * 3.4,
          y: 0.4 + rand() * 5.6,
          zLag: -(0.3 + rand() * 11.5),
          twinkleFreq: 6 + rand() * 10,
          twinklePhase: rand() * Math.PI * 2,
          scale: 0.35 + rand() * 1.05,
        });
      }
      if (w === 0) {
        for (let i = 0; i < MAX_SMOKE; i++) {
          const ang = (i / MAX_SMOKE) * Math.PI * 1.4 - Math.PI * 0.2;
          this.smokeData.push({
            x0: (rand() - 0.5) * 1.4,
            y0: 0.5 + Math.sin(ang) * 1.6 + rand() * 0.6,
            z0: START_Z - 0.6 - rand() * 1.8,
            vx: (rand() - 0.5) * 1.8,
            vy: 0.5 + rand() * 1.6,
            vz: -(1.2 + rand() * 2.2),
            baseScale: 0.55 + rand() * 1,
          });
        }
      }
    }
  }

  /** Phóng 5 đạo kiếm khí quạt 60° từ vị trí người ra chiêu hướng về mục tiêu. */
  play(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number): void {
    const dx = tx - ox;
    const dz = tz - oz;
    const len = Math.hypot(dx, dz);
    const fx = len > 1e-4 ? dx / len : 0;
    const fz = len > 1e-4 ? dz / len : 1;
    // Lấy cao độ trần mặt sàn dọc theo đường quạt để rãnh đất và sóng cày không bị cắt khuất trên sân khấu hơi dốc
    const floorY = Math.max(
      oy,
      ty,
      groundAt(ox + fx * 6, oz + fz * 6),
      groundAt(ox + fx * 12, oz + fz * 12),
      groundAt(ox + fx * 17, oz + fz * 17),
    );
    this.group.position.set(ox, floorY, oz);
    this.group.rotation.set(0, len > 1e-4 ? Math.atan2(dx, dz) : 0, 0);
    uKq.floorY.value = floorY;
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
    return this.active && this.group.visible ? 11 : 0;
  }

  update(dt: number, camPos: THREE.Vector3 | null = null): void {
    if (!this.active) return;
    this.elapsed += Math.min(Math.max(dt, 0), 0.1);
    if (this.elapsed >= KQ_DURATION) {
      this.clear();
      return;
    }
    this.sample(this.elapsed / KQ_DURATION, camPos);
  }

  /** Biến đổi tọa độ cục bộ của đạo sóng `w` sang hệ tọa độ của `this.group`. */
  private waveLocalToGroup(w: number, lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    const c = this.fanCos[w]!;
    const s = this.fanSin[w]!;
    return out.set(lx * c + lz * s, ly, -lx * s + lz * c);
  }

  private sample(p: number, camPos: THREE.Vector3 | null): void {
    const tSec = p * KQ_DURATION;
    const bladeP = Math.min(p / 0.86, 1);
    const easedTravel = 1 - Math.pow(1 - bladeP, 1.52);
    const bladeZ = START_Z + easedTravel * TRAVEL_DIST;
    const enterFade = sstep(0, 0.05, p);
    const bladeFade = enterFade * (1 - sstep(0.64, 0.85, p));
    const scalePunch = 0.72 + 0.28 * sstep(0, 0.15, p);
    const bladeScaleZ = 0.85 + 0.15 * scalePunch;
    const groundCutZ = bladeZ + 3.05 * bladeScaleZ;
    const maxTrailLen = Math.max(0.45, Math.min(13.5, (groundCutZ - (START_Z - 0.15)) / bladeScaleZ));
    const trenchFade = enterFade * (1 - sstep(0.72, 0.97, p));
    const burstP = Math.min(p * 2.2, 1);

    uKq.time.value = tSec * 1.15;
    uKq.bladeFade.value = bladeFade;
    uKq.trenchFade.value = trenchFade;
    uKq.bladeTipZ.value = groundCutZ;
    uKq.maxTrailLen.value = maxTrailLen;
    uKq.originAlpha.value = enterFade * (1 - sstep(0.08, 0.5, p));

    // Chuyển vị trí camera sang hệ cục bộ của group để xoay billboard chuẩn xác
    if (camPos) {
      const cy = Math.cos(-this.group.rotation.y);
      const sy = Math.sin(-this.group.rotation.y);
      const rdx = camPos.x - this.group.position.x;
      const rdy = camPos.y - this.group.position.y;
      const rdz = camPos.z - this.group.position.z;
      _camLocal.set(rdx * cy + rdz * sy, rdy, -rdx * sy + rdz * cy);
    } else {
      _camLocal.set(0, 6, 18);
    }

    const headPulse = 0.92 + 0.14 * Math.sin(tSec * 36);

    // --- 5 đạo sóng chính (Draw 1..5) ---
    for (let w = 0; w < WAVE_COUNT; w++) {
      const ang = this.fanAngles[w]!;
      const yOff = w * 0.0025;
      _euler.set(0, ang, 0);
      _wQuat.setFromEuler(_euler);

      // Trench đứng yên trên mặt đất theo góc quạt từng đạo
      _pos.set(0, yOff, 0);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _wQuat, _scale);
      this.trenchMesh.setMatrixAt(w, _mat4);

      // Nhóm bladeGroup trượt tiến dọc trục của đạo w
      this.waveLocalToGroup(w, 0, yOff, bladeZ, _pos);
      _scale.set(1, scalePunch, bladeScaleZ);
      _mat4.compose(_pos, _wQuat, _scale);
      this.bladeLayersMesh.setMatrixAt(w, _mat4);
      this.inkVeilMesh.setMatrixAt(w, _mat4);
      this.contactLayersMesh.setMatrixAt(w, _mat4);

      // Head contact flare (billboard tại điểm cắt đất (0, 0.28, bladeZ + 3.16 * bladeScaleZ))
      if (bladeFade > 0.01) {
        this.waveLocalToGroup(w, 0, 0.28 * scalePunch + yOff, bladeZ + 3.16 * bladeScaleZ, _pos);
        _lookMat.lookAt(_camLocal, _pos, _up);
        _quat.setFromRotationMatrix(_lookMat);
        _scale.set(3.2 * headPulse, 2.3 * headPulse, 1);
        _mat4.compose(_pos, _quat, _scale);
      } else {
        _mat4.makeScale(0, 0, 0);
      }
      this.flareBurstMesh.setMatrixAt(w, _mat4);
    }
    this.trenchMesh.instanceMatrix.needsUpdate = true;
    this.bladeLayersMesh.instanceMatrix.needsUpdate = true;
    this.inkVeilMesh.instanceMatrix.needsUpdate = true;
    this.contactLayersMesh.instanceMatrix.needsUpdate = true;

    // Origin burst ở ô thứ 5 (nằm ngang trên mặt đất tại gốc)
    if (uKq.originAlpha.value > 0.01) {
      const s = 0.8 + burstP * 0.7;
      _pos.set(0, 0.07, START_Z + 0.8);
      _euler.set(-Math.PI / 2, 0, Math.PI * 0.5);
      _quat.setFromEuler(_euler);
      _scale.set(3.6 * s, 1.4 * s, 1);
      _mat4.compose(_pos, _quat, _scale);
    } else {
      _mat4.makeScale(0, 0, 0);
    }
    this.flareBurstMesh.setMatrixAt(WAVE_COUNT, _mat4);
    this.flareBurstMesh.instanceMatrix.needsUpdate = true;

    // --- Draw 6: 290 đá nảy 3 nhịp (vật lý g = 22 nguyên bản) ---
    const g = 22;
    const rockEndLimit = KQ_DURATION * 0.97;
    for (let i = 0; i < MAX_ROCKS; i++) {
      const r = this.rocksData[i]!;
      const spawnT = r.spawnP * KQ_DURATION;
      const effLife = Math.min(r.life, Math.max(0.18, rockEndLimit - spawnT));
      const age = tSec - spawnT;
      if (age > 0 && age < effLife) {
        const spawnBladeP = Math.min(r.spawnP / 0.86, 1);
        const spawnEased = 1 - Math.pow(1 - spawnBladeP, 1.52);
        const spawnZ = START_Z + spawnEased * TRAVEL_DIST + 2.45 + r.zOff;
        const groundY = 0.09;
        const vImp1 = Math.sqrt(r.vy * r.vy + 44 * Math.max(0, r.y0 - groundY));
        const t1 = (r.vy + vImp1) / g;
        let lx: number;
        let ly: number;
        let lz: number;
        let rotT: number;
        if (age <= t1) {
          lx = r.x0 + r.vx * age;
          ly = r.y0 + r.vy * age - 0.5 * g * age * age;
          lz = spawnZ + r.vz * age;
          rotT = age;
        } else {
          const dt1 = age - t1;
          const vy1 = vImp1 * 0.36;
          const t2Dur = (2 * vy1) / g;
          const damp1 = 0.54;
          if (dt1 <= t2Dur) {
            lx = r.x0 + r.vx * (t1 + dt1 * damp1);
            ly = groundY + vy1 * dt1 - 0.5 * g * dt1 * dt1;
            lz = spawnZ + r.vz * (t1 + dt1 * damp1);
            rotT = t1 + dt1 * 0.52;
          } else {
            const dt2 = dt1 - t2Dur;
            const vy2 = vy1 * 0.34;
            const t3Dur = (2 * vy2) / g;
            const damp2 = 0.24;
            if (dt2 <= t3Dur) {
              lx = r.x0 + r.vx * (t1 + t2Dur * damp1 + dt2 * damp2);
              ly = groundY + vy2 * dt2 - 0.5 * g * dt2 * dt2;
              lz = spawnZ + r.vz * (t1 + t2Dur * damp1 + dt2 * damp2);
              rotT = t1 + t2Dur * 0.52 + dt2 * 0.22;
            } else {
              const dt3 = dt2 - t3Dur;
              const slide = (1 - Math.exp(-dt3 * 6)) * 0.05;
              const distF = t1 + t2Dur * damp1 + t3Dur * damp2 + slide;
              lx = r.x0 + r.vx * distF;
              ly = groundY;
              lz = spawnZ + r.vz * distF;
              rotT = t1 + t2Dur * 0.52 + t3Dur * 0.22 + slide * 0.5;
            }
          }
        }
        const lifeRatio = age / effLife;
        const outroT = sstep(0.62, 1, lifeRatio);
        const shrink = (1 - outroT) * (1 - outroT * 0.45);
        const finalScale = r.scale * shrink * sstep(0, 0.06, lifeRatio);
        ly = Math.max(-0.08, ly - outroT * 0.14 * r.scale);
        if (finalScale > 0.005) {
          this.waveLocalToGroup(r.wave, lx, ly, lz, _pos);
          _euler.set(r.rx0 + r.rvx * rotT, r.ry0 + r.rvy * rotT + this.fanAngles[r.wave]!, r.rz0 + r.rvz * rotT);
          _quat.setFromEuler(_euler);
          _scale.setScalar(finalScale);
          _mat4.compose(_pos, _quat, _scale);
        } else {
          _mat4.makeScale(0, 0, 0);
        }
      } else {
        _mat4.makeScale(0, 0, 0);
      }
      this.rocksMesh.setMatrixAt(i, _mat4);
    }
    this.rocksMesh.instanceMatrix.needsUpdate = true;

    // --- Draw 7: 360 tia lửa ---
    const sparkEndLimit = KQ_DURATION * 0.94;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = this.sparksData[i]!;
      const spawnT = sp.spawnP * KQ_DURATION;
      const effLife = Math.min(sp.life, Math.max(0.1, sparkEndLimit - spawnT));
      const age = tSec - spawnT;
      if (age > 0 && age < effLife) {
        const spawnBladeP = Math.min(sp.spawnP / 0.86, 1);
        const spawnEased = 1 - Math.pow(1 - spawnBladeP, 1.52);
        const spawnZ = START_Z + spawnEased * TRAVEL_DIST + 2.85;
        const lx = sp.x0 + sp.vx * age;
        const ly = Math.max(0.06, sp.y0 + sp.vy * age - 5.5 * age * age);
        const lz = spawnZ + sp.vz * age;
        const lifeFade = 1 - age / effLife;
        _euler.set(0, this.fanAngles[sp.wave]!, 0);
        _waveMat.makeRotationFromEuler(_euler);
        _pos.set(lx, ly, lz);
        _euler.set(0.18, sp.vx * 0.08, 0);
        _quat.setFromEuler(_euler);
        _scale.set(sp.scale * lifeFade, 1, sp.scale * (0.45 + lifeFade * 0.95));
        _localMat.compose(_pos, _quat, _scale);
        _mat4.multiplyMatrices(_waveMat, _localMat);
      } else {
        _mat4.makeScale(0, 0, 0);
      }
      this.sparksMesh.setMatrixAt(i, _mat4);
    }
    this.sparksMesh.instanceMatrix.needsUpdate = true;

    // --- Draw 8: 230 tia kim ---
    for (let i = 0; i < MAX_NEEDLES; i++) {
      const nd = this.needlesData[i]!;
      if (bladeFade > 0.02) {
        const cycle = (nd.phase + tSec * nd.speed * 0.25) % 1;
        const lz = bladeZ + 1.5 + nd.zLag - cycle * 3.8;
        const originMask = sstep(START_Z - 0.2, START_Z + 1.8, lz);
        const fade = Math.sin(cycle * Math.PI) * bladeFade * originMask;
        if (fade > 0.015) {
          _euler.set(0, this.fanAngles[nd.wave]!, 0);
          _waveMat.makeRotationFromEuler(_euler);
          _pos.set(nd.x, nd.y, lz);
          _euler.set(0, 0, nd.roll);
          _quat.setFromEuler(_euler);
          _scale.set(fade * 1.1, 1, nd.lenScale * (0.6 + fade * 0.6));
          _localMat.compose(_pos, _quat, _scale);
          _mat4.multiplyMatrices(_waveMat, _localMat);
        } else {
          _mat4.makeScale(0, 0, 0);
        }
      } else {
        _mat4.makeScale(0, 0, 0);
      }
      this.needlesMesh.setMatrixAt(i, _mat4);
    }
    this.needlesMesh.instanceMatrix.needsUpdate = true;

    // --- Draw 9: 110 vệt tốc độ mực ---
    for (let i = 0; i < MAX_INK_LINES; i++) {
      const il = this.inkLinesData[i]!;
      if (bladeFade > 0.02) {
        const cycle = (il.phase + tSec * il.speed * 0.2) % 1;
        const lz = bladeZ + il.zLag - cycle * 4.5;
        const originMask = sstep(START_Z - 0.1, START_Z + 2.2, lz);
        const fade = Math.sin(cycle * Math.PI) * bladeFade * originMask;
        if (fade > 0.015) {
          _euler.set(0, this.fanAngles[il.wave]!, 0);
          _waveMat.makeRotationFromEuler(_euler);
          _pos.set(il.x, il.y, lz);
          _euler.set(il.pitch, 0, 0);
          _quat.setFromEuler(_euler);
          _scale.set(fade, 1, il.lenScale * (0.7 + fade * 0.5));
          _localMat.compose(_pos, _quat, _scale);
          _mat4.multiplyMatrices(_waveMat, _localMat);
        } else {
          _mat4.makeScale(0, 0, 0);
        }
      } else {
        _mat4.makeScale(0, 0, 0);
      }
      this.inkLinesMesh.setMatrixAt(i, _mat4);
    }
    this.inkLinesMesh.instanceMatrix.needsUpdate = true;

    // --- Draw 10: 190 sao 4 cánh billboard ---
    for (let i = 0; i < MAX_STARS; i++) {
      const st = this.starsData[i]!;
      if (bladeFade > 0.02) {
        const lz = bladeZ + 1.2 + st.zLag;
        const originMask = sstep(START_Z - 0.3, START_Z + 1.4, lz);
        const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(tSec * st.twinkleFreq + st.twinklePhase), 2);
        const s = st.scale * twinkle * bladeFade * originMask;
        if (s > 0.015) {
          this.waveLocalToGroup(st.wave, st.x, st.y, lz, _wPos);
          _lookMat.lookAt(_camLocal, _wPos, _up);
          _quat.setFromRotationMatrix(_lookMat);
          _scale.setScalar(s);
          _mat4.compose(_wPos, _quat, _scale);
        } else {
          _mat4.makeScale(0, 0, 0);
        }
      } else {
        _mat4.makeScale(0, 0, 0);
      }
      this.starsMesh.setMatrixAt(i, _mat4);
    }
    this.starsMesh.instanceMatrix.needsUpdate = true;

    // --- Draw 11: 18 khói phóng tại gốc ---
    const smokeEnv = sstep(0, 0.12, p) * (1 - sstep(0.42, 0.86, p));
    uKq.smokeOpacity.value = 0.24 * smokeEnv;
    _quat.identity();
    for (let i = 0; i < MAX_SMOKE; i++) {
      const sm = this.smokeData[i]!;
      if (smokeEnv > 0.01) {
        const grow = sm.baseScale * (0.45 + tSec * 1.15);
        _pos.set(sm.x0 + sm.vx * tSec, sm.y0 + sm.vy * tSec, sm.z0 + sm.vz * tSec);
        _scale.setScalar(grow);
        _mat4.compose(_pos, _quat, _scale);
      } else {
        _mat4.makeScale(0, 0, 0);
      }
      this.smokeMesh.setMatrixAt(i, _mat4);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    for (const m of [
      this.bladeLayersMesh,
      this.inkVeilMesh,
      this.trenchMesh,
      this.contactLayersMesh,
      this.flareBurstMesh,
      this.rocksMesh,
      this.sparksMesh,
      this.needlesMesh,
      this.inkLinesMesh,
      this.starsMesh,
      this.smokeMesh,
    ]) {
      m.dispose();
    }
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
