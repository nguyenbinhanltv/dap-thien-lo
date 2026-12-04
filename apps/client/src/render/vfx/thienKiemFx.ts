import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dot,
  exp,
  float,
  floor,
  fract,
  frontFacing,
  fwidth,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  normalView,
  normalWorld,
  normalize,
  positionGeometry,
  positionWorld,
  pow,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { groundAt } from '../../base/levelCtx';
import { DEFAULT_LONG_UYEN_STYLE, type LongUyenStyleKey } from '../weapons/longUyen/styles';
import type { N } from './common';

/**
 * Thiên Kiếm Hóa Hình — port nguyên bản không nén `fire-god-sword.js` (`火神劍墜落 / Fire God Sword Descent`,
 * đủ 17 lớp, 6 giai đoạn, `12,45 s` chạy ở `TIME_SPEED = 2,75` → `4,53 s`) sang TSL WebGPU/WebGL2:
 *   - Pha 1 (`0,0–2,0 s`): Đĩa mây bão xoáy 156 m kèm tia sét phân nhánh (`cloudDisc`) + 58 đám mây bão xoay quanh (`cloudInst`).
 *   - Pha 2 (`1,65–3,5 s`): Khe nứt thiên khung (`skyRift`) + 2 vòng phù văn xoay ngược chiều (`celestialRingInner/Outer`) +
 *     14 luồng thiên quang (`godRays`) + 44 sợi tụ khí hội tụ (`filamentInst`) + Cự kiếm 70 m 9 tiết diện (`swordLowerCore` + `swordLowerAura` + `swordTipHalo`)
 *     trồi ra từ tầng mây, khắc phù văn nóng chảy và lơ lửng tích thế + 28 luồng nhiệt bốc lên (`heatVapor`).
 *   - Pha 3 (`3,5–6,25 s`): Lao thẳng như thiên thạch bọc 2 tầng sóng xung kích Mach (`machCone` với viền mực đen răng cưa, 6 gân sét mực,
 *     vệt tốc độ khử răng cưa `fwidth`, và mép cuộn ngược khi chạm đất + `outerBowShock`) + vòng mây vỡ thiên khung (`skyCloudHalo`).
 *   - Pha 4 (`6,25–8,25 s`): Cắm sâu vào đất (`y: 0 → -11`), rung quá tải kèm vết nứt phát sáng, 2 vòng xung kích mặt đất (`shockRing1A/1B`),
 *     mạng vết nứt Voronoi 3 tầng có chiều sâu thị sai góc nhìn + vòng phù văn cháy sém (`groundFissures`), 56 phiến đá kiến tạo trồi lên (`tectonicSlabs`),
 *     44 cột lửa phun khe nứt (`fissureGeysers`), vòm & trụ lửa va chạm sơ cấp (`impactDome`, `impactPillar`), 44 đá văng đợt 1, 32 tia sao tỏa đợt 1, 44 đám khói cuồn cuộn.
 *   - Pha 5 (`8,25–11,85 s`): Cự kiếm vỡ tung ngược lên thành 68 mảnh vỡ (`shardInst`); siêu trụ lửa năng lượng 1,5x→2x (`finaleInnerBeam` uốn lượn +
 *     `finaleOuterColumn` 3 dải toon cel kèm tia chớp viền + `baseLavaCollar` + thành hố & 48 gai hắc diện thạch + 26 khói chân trụ + 4 dải lốc xoáy),
 *     hệ gió đáy 3 lớp (24 cung gió mặt đất + phễu gió Fresnel sườn + 7 luồng gió xoắn ốc), 2 vòng xung kích đợt 2, 40 đá văng đợt 2, 56 tia sao đợt 2,
 *     44 tảng đá bay quỹ đạo, 90 tàn lông vũ kim cương, 280 tàn lửa xoắn ốc.
 *   - Pha 6 (`11,45–12,45 s`): Khe nứt dung nham nguội kết vảy và tan dần bằng noise erosion kèm viền tàn sáng + tàn lửa tan sạch.
 *
 * Gộp lossless đúng 12 lưới, tối đa 11 draw calls đồng thời ở mọi khung (`<= FX_KIEM_DRAWS`, `skyRiftRings` tắt ở `6,45 s` trước khi `vortexWind` bật ở `8,25 s`),
 * 0 draw call khi rảnh, 0 cấp phát trong `update()`, đồng bộ đủ 4 phong cách Long Uyên (`Thủy Mặc`, `Ngân Long`, `Khắc Kim`, `U Minh`).
 */

export const TK_RAW_DURATION = 12.45;
/** Nhịp phát chuẩn trận đấu (~4,53 s cho đủ 6 giai đoạn & 17 lớp nguyên bản không cắt giảm, khớp nhịp tuyệt chiêu Vạn Kiếm 4,2 s). */
const TIME_SPEED = 2.75; // 12.45 / 2.75 = 4.53 s
export const TK_DURATION = TK_RAW_DURATION / TIME_SPEED;
const DETONATION = 8.25;
const SEED_INIT = 133791;
/** Tỉ lệ sân đấu: 70 m cự kiếm → 19,6 m, tầng mây bão & vòng phù văn ở y ≈ 10,8–11,8 m (nằm trọn khung hình camera game), vết nứt Voronoi r ≈ 17,3 m. */
const WORLD_SCALE = 0.28;
/** Cao độ trần mây/thiên khung trong hệ local (42 × 0,28 = 11,76 m — thấy trọn mây bão + vòng phù văn + cự kiếm giáng lâm cùng lúc). */
const SKY_Y_OFFSET = -12.5;

const CLOUD_COUNT = 58;
const VAPOR_COUNT = 28;
const BASE_SMOKE_COUNT = 26;
const SMOKE_COUNT = 44;
const CLOUD_SMOKE_CAP = CLOUD_COUNT + VAPOR_COUNT + BASE_SMOKE_COUNT + SMOKE_COUNT; // 156

const GOD_RAY_COUNT = 14;
const FILAMENT_COUNT = 44;
const GEYSER_COUNT = 44;
const STARBURST_COUNT = 88;
const SHARD_COUNT = 68;
const RAYS_SHARDS_CAP = GOD_RAY_COUNT + FILAMENT_COUNT + GEYSER_COUNT + STARBURST_COUNT + SHARD_COUNT; // 258

const SHOCK_RING_COUNT = 4;
const WIND1_COUNT = 24;
const SHOCK_RINGS_CAP = SHOCK_RING_COUNT + WIND1_COUNT; // 28

const SLAB_COUNT = 56;
const DEBRIS_COUNT = 84;
const SPIKE_COUNT = 48;
const ORBIT_ROCK_COUNT = 44;
const CRATER_WALL_BLOCKS = 24;
const ROCKS_CAP = SLAB_COUNT + DEBRIS_COUNT + SPIKE_COUNT + ORBIT_ROCK_COUNT + CRATER_WALL_BLOCKS; // 256

const VORTEX_RIBBON_COUNT = 4;
const WIND3_COUNT = 7;
const VORTEX_WIND_CAP = VORTEX_RIBBON_COUNT + WIND3_COUNT; // 11

const EMBER_COUNT = 280;
const FEATHER_EMBER_COUNT = 90;
const EMBERS_CAP = EMBER_COUNT + FEATHER_EMBER_COUNT + 1; // 371 (+1 swordTipHalo)

interface TkPalette {
  core: string;
  flame: string;
  deep: string;
  cloud: string;
  rimSpark: string;
  inkShadow: string;
  /** 0 = nền sáng giấy tuyên (Thủy Mặc), >0 = phong cách đậm rực HDR. */
  darkMode: number;
}

const STYLE_PALETTES: Readonly<Record<LongUyenStyleKey, TkPalette>> = {
  // Thủy Mặc: tầng mây mực tàu + khe nứt mặc ngọc trầm + kiếm & trụ kim quang cổ đậm nét + lõi giấy xuyến bạch kim
  thuymac: { core: '#FFFDF0', flame: '#C89B34', deep: '#17453D', cloud: '#131B1A', rimSpark: '#8CE0C4', inkShadow: '#0A1211', darkMode: 0 },
  // Ngân Long: thiên lôi thương lam + ngân bạch long khí
  donghua: { core: '#F2FEFF', flame: '#3AD6FF', deep: '#1448A8', cloud: '#0E192D', rimSpark: '#B8DCFF', inkShadow: '#080E1E', darkMode: 0.78 },
  // Khắc Kim: nguyên bản bảng màu Hỏa Thần Kiếm (`fire-god-sword.js`)
  khackim: { core: '#FFF5C4', flame: '#FF7A14', deep: '#9C1224', cloud: '#1C141D', rimSpark: '#C8D8FF', inkShadow: '#1E040C', darkMode: 0.72 },
  // U Minh: huyết diễm u minh + tử quang sát khí
  uminh: { core: '#FFE4EE', flame: '#FF2458', deep: '#680A38', cloud: '#180A18', rimSpark: '#D890FF', inkShadow: '#140412', darkMode: 0.82 },
};

const initPal = STYLE_PALETTES[DEFAULT_LONG_UYEN_STYLE];
const uTk = {
  core: uniform(new THREE.Color(initPal.core)),
  flame: uniform(new THREE.Color(initPal.flame)),
  deep: uniform(new THREE.Color(initPal.deep)),
  cloud: uniform(new THREE.Color(initPal.cloud)),
  rimSpark: uniform(new THREE.Color(initPal.rimSpark)),
  inkShadow: uniform(new THREE.Color(initPal.inkShadow)),
  darkMode: uniform(initPal.darkMode),
  time: uniform(0),
  // sky canopy
  gather: uniform(0),
  cloudLit: uniform(0),
  cloudAlpha: uniform(0),
  haloAlpha: uniform(0),
  haloExpand: uniform(1),
  // sky rift & rune rings
  riftInt: uniform(0),
  ringAlpha: uniform(0),
  ringScale: uniform(1),
  // sword & bow
  swordY: uniform(50.5),
  swordReveal: uniform(0),
  swordSpawn: uniform(0),
  swordOverload: uniform(0),
  swordFracture: uniform(0),
  swordDropDim: uniform(1),
  bowAlpha: uniform(0),
  bowImpact: uniform(0),
  bowW: uniform(1),
  bowH: uniform(1),
  // fissures
  fissureSpread: uniform(0),
  fissureHeat: uniform(0),
  fissureCool: uniform(0),
  fissureDissolve: uniform(0),
  // rocks
  rockHeat: uniform(1),
  // pillar & wind2
  impAlpha: uniform(0),
  impDomeXZ: uniform(1),
  impDomeY: uniform(1),
  impPilXZ: uniform(1),
  impPilY: uniform(1),
  finAlpha: uniform(0),
  finErode: uniform(0),
  finW: uniform(1.5),
  finH: uniform(1),
  wind2Alpha: uniform(0),
  wind2W: uniform(1.5),
  wind2H: uniform(1),
};

export function setThienKiemStyle(key: LongUyenStyleKey): void {
  const p = STYLE_PALETTES[key];
  uTk.core.value.set(p.core);
  uTk.flame.value.set(p.flame);
  uTk.deep.value.set(p.deep);
  uTk.cloud.value.set(p.cloud);
  uTk.rimSpark.value.set(p.rimSpark);
  uTk.inkShadow.value.set(p.inkShadow);
  uTk.darkMode.value = p.darkMode;
}

const HDR = vec3(Math.min(FX_MAX_HDR, 2.0));
const INK_DARK = vec3(0.014, 0.01, 0.018);
const safePow = (x: N, p: number | N): N => pow(max(x, 1e-5), p);
/** smoothstep đảo chiều (hi > lo) an toàn trên cả WGSL (WebGPU) và GLSL (WebGL2). */
const invSmooth = (hi: number | N, lo: number | N, x: N): N => float(1).sub(smoothstep(lo, hi, x));
const softCapHDR = (col: N, knee = 1.24, slope = 0.82): N => {
  const pk = max(col.x, max(col.y, col.z)).toVar();
  const ex = max(pk.sub(knee), 0);
  const sc = float(knee).add(ex.div(float(1).add(ex.mul(slope)))).div(max(pk, 1e-5));
  return min(max(col.mul(mix(float(1), sc, step(knee, pk))), vec3(0)), HDR);
};

function makePremulMat(side: THREE.Side = THREE.DoubleSide): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side, fog: false });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.forceSinglePass = true;
  return m;
}

function makeNormalMat(side: THREE.Side = THREE.DoubleSide, depthWrite = false): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite, blending: THREE.NormalBlending, side, fog: false });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  m.forceSinglePass = true;
  return m;
}

function makeOpaqueMat(side: THREE.Side = THREE.DoubleSide): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: false, depthWrite: true, side, fog: false });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  m.forceSinglePass = true;
  return m;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
};
const easeOutExpo = (t: number) => {
  const c = clamp01(t);
  return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
};

// ---------- Procedural DataTextures (dùng chung toàn module, tạo đúng 1 lần) ----------

let sharedNoiseTex: THREE.DataTexture | null = null;
let sharedVoroTex: THREE.DataTexture | null = null;

function getNoiseTexture(): THREE.DataTexture {
  if (sharedNoiseTex) return sharedNoiseTex;
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  const perm = (x: number, y: number, period: number) => {
    const ix = ((x % period) + period) % period;
    const iy = ((y % period) + period) % period;
    let h = Math.imul(ix * 374761393 + iy * 668265263, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const sampleTile = (u: number, v: number, freq: number) => {
    const x = u * freq;
    const y = v * freq;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = perm(ix, iy, freq);
    const b = perm(ix + 1, iy, freq);
    const c = perm(ix, iy + 1, freq);
    const d = perm(ix + 1, iy + 1, freq);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const f1 = sampleTile(u, v, 4) * 0.55 + sampleTile(u, v, 8) * 0.3 + sampleTile(u, v, 16) * 0.15;
      const f2 = sampleTile(u, v, 8) * 0.45 + sampleTile(u, v, 16) * 0.35 + sampleTile(u, v, 32) * 0.2;
      const ridge = 1 - Math.abs(f2 * 2 - 1);
      const idx = (y * N + x) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.floor(f1 * 255)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.floor(f2 * 255)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.floor(ridge * 255)));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  sharedNoiseTex = tex;
  return tex;
}

/** Voronoi edge distance 3 tầng lặp liền mạch (period 4 / 9 / 16 ở R/G/B) — giữ nguyên độ sắc nét của `voronoiEdge()` trong JS gốc. */
function getVoronoiTexture(): THREE.DataTexture {
  if (sharedVoroTex) return sharedVoroTex;
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  const hashCell = (ix: number, iy: number, salt: number): [number, number] => {
    let h1 = Math.imul((ix + salt * 13) * 374761393 + (iy - salt * 7) * 668265263, 1274126177);
    h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177);
    let h2 = Math.imul((ix - salt * 17) * 668265263 + (iy + salt * 29) * 374761393, 2246822519);
    h2 = Math.imul(h2 ^ (h2 >>> 13), 3266489917);
    return [0.15 + 0.7 * (((h1 ^ (h1 >>> 16)) >>> 0) / 4294967296), 0.15 + 0.7 * (((h2 ^ (h2 >>> 16)) >>> 0) / 4294967296)];
  };
  const evalPeriod = (period: number, salt: number, outChannel: number) => {
    const ox = new Float32Array(period * period);
    const oy = new Float32Array(period * period);
    for (let cy = 0; cy < period; cy++) {
      for (let cx = 0; cx < period; cx++) {
        const [rx, ry] = hashCell(cx, cy, salt);
        ox[cy * period + cx] = rx;
        oy[cy * period + cx] = ry;
      }
    }
    for (let y = 0; y < N; y++) {
      const py = (y / N) * period;
      const ny = Math.floor(py);
      const fy = py - ny;
      for (let x = 0; x < N; x++) {
        const px = (x / N) * period;
        const nx = Math.floor(px);
        const fx = px - nx;
        let md = 8;
        let mrx = 0;
        let mry = 0;
        let mgx = 0;
        let mgy = 0;
        for (let j = -1; j <= 1; j++) {
          const cy = (((ny + j) % period) + period) % period;
          for (let i = -1; i <= 1; i++) {
            const cx = (((nx + i) % period) + period) % period;
            const ci = cy * period + cx;
            const rx = i + ox[ci]! - fx;
            const ry = j + oy[ci]! - fy;
            const d = rx * rx + ry * ry;
            if (d < md) {
              md = d;
              mrx = rx;
              mry = ry;
              mgx = i;
              mgy = j;
            }
          }
        }
        let ed = 8;
        for (let j = -1; j <= 1; j++) {
          const gy = mgy + j;
          const cy = (((ny + gy) % period) + period) % period;
          for (let i = -1; i <= 1; i++) {
            const gx = mgx + i;
            const cx = (((nx + gx) % period) + period) % period;
            const ci = cy * period + cx;
            const rx = gx + ox[ci]! - fx;
            const ry = gy + oy[ci]! - fy;
            const dx = rx - mrx;
            const dy = ry - mry;
            const l2 = dx * dx + dy * dy;
            if (l2 > 1e-4) {
              const inv = 1 / Math.sqrt(l2);
              const d = 0.5 * (mrx + rx) * dx * inv + 0.5 * (mry + ry) * dy * inv;
              if (d < ed) ed = d;
            }
          }
        }
        data[(y * N + x) * 4 + outChannel] = Math.min(255, Math.max(0, Math.floor(clamp01(ed) * 255)));
      }
    }
  };
  evalPeriod(4, 1, 0);
  evalPeriod(9, 2, 1);
  evalPeriod(16, 3, 2);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedVoroTex = tex;
  return tex;
}

// ---------- Hình học (khớp chính xác 100% với `fire-god-sword.js`) ----------

interface MergePart {
  geo: THREE.BufferGeometry;
  part: number;
}

function mergeWithPart(parts: MergePart[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const { geo } of parts) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const pos = geo.attributes.position as THREE.BufferAttribute;
    totalVerts += pos.count;
    totalIdx += geo.index ? geo.index.count : pos.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const partAttr = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIdx);
  let vOff = 0;
  let iOff = 0;
  for (const { geo, part } of parts) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
    const n = pos.count;
    for (let i = 0; i < n; i++) {
      positions[(vOff + i) * 3] = pos.getX(i);
      positions[(vOff + i) * 3 + 1] = pos.getY(i);
      positions[(vOff + i) * 3 + 2] = pos.getZ(i);
      normals[(vOff + i) * 3] = norm.getX(i);
      normals[(vOff + i) * 3 + 1] = norm.getY(i);
      normals[(vOff + i) * 3 + 2] = norm.getZ(i);
      uvs[(vOff + i) * 2] = uvAttr ? uvAttr.getX(i) : 0;
      uvs[(vOff + i) * 2 + 1] = uvAttr ? uvAttr.getY(i) : 0;
      partAttr[vOff + i] = part;
    }
    if (geo.index) {
      for (let i = 0; i < geo.index.count; i++) indices[iOff++] = geo.index.getX(i) + vOff;
    } else {
      for (let i = 0; i < n; i++) indices[iOff++] = vOff + i;
    }
    vOff += n;
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('aPart', new THREE.BufferAttribute(partAttr, 1));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

interface BladeRing {
  y: number;
  w: number;
  t: number;
}

const MAIN_BLADE_RINGS: readonly BladeRing[] = [
  { y: 0, w: 0, t: 0 },
  { y: 8.5, w: 4.2, t: 1.44 },
  { y: 16.5, w: 6.8, t: 2.36 },
  { y: 26, w: 6.5, t: 2.28 },
  { y: 36, w: 6.24, t: 2.2 },
  { y: 48, w: 6, t: 2.12 },
  { y: 59, w: 5.76, t: 2.04 },
  { y: 68.5, w: 5.5, t: 1.96 },
  { y: 70, w: 0, t: 0 },
];

function createIndexedProfileGeometry(rings: readonly BladeRing[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const nMid = rings.length - 2;
  positions.push(0, rings[0]!.y, 0);
  uvs.push(0.5, 0);
  for (let r = 1; r <= nMid; r++) {
    const { y, w, t } = rings[r]!;
    const v = r / (rings.length - 1);
    positions.push(w, y, 0);
    uvs.push(1, v);
    positions.push(0, y, -t);
    uvs.push(0.5, v);
    positions.push(-w, y, 0);
    uvs.push(0, v);
    positions.push(0, y, t);
    uvs.push(0.5, v);
  }
  const topIdx = 1 + nMid * 4;
  positions.push(0, rings[rings.length - 1]!.y, 0);
  uvs.push(0.5, 1);
  for (let k = 0; k < 4; k++) {
    const kN = (k + 1) % 4;
    indices.push(0, 1 + kN, 1 + k);
  }
  for (let r = 0; r < nMid - 1; r++) {
    const baseA = 1 + r * 4;
    const baseB = 1 + (r + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const kN = (k + 1) % 4;
      indices.push(baseA + k, baseB + kN, baseB + k);
      indices.push(baseA + k, baseA + kN, baseB + kN);
    }
  }
  const lastRing = 1 + (nMid - 1) * 4;
  for (let k = 0; k < 4; k++) {
    const kN = (k + 1) % 4;
    indices.push(topIdx, lastRing + k, lastRing + kN);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** 2 tấm vuông góc nhau chữ X (`y in [0..1]`, `u in [0..1]`) để mọi tia/lửa phun/mảnh vỡ đọc sắc nét từ mọi góc nhìn. */
function createCrossedCardGeo(): THREE.BufferGeometry {
  const pos = new Float32Array([
    // Tấm XY
    -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0,
    // Tấm ZY
    0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  const idx = new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

/** Khối đá/gai hắc diện thạch góc cạnh 5 cạnh cho toàn bộ 256 instance đá kiến tạo, mảnh đá văng, gai hố và đá quỹ đạo. */
function createJaggedRockGeo(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.16, 1.0, 1.2, 5, 1);
  g.translate(0, 0.42, 0);
  const sp = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) {
    const vx = sp.getX(i);
    const vy = sp.getY(i);
    const vz = sp.getZ(i);
    const jag = 1 + Math.sin(vx * 5.7 + vz * 4.9) * 0.22;
    sp.setXYZ(i, vx * jag, vy, vz * jag);
  }
  g.computeVertexNormals();
  return g;
}

function instGeo(src: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  if (src.index) g.setIndex(src.index);
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.getAttribute(k));
  g.instanceCount = 0;
  return g;
}

// ---------- Cấu trúc dữ liệu xác định (seed 133791 nguyên bản) ----------

interface CloudItem {
  baseAngle: number;
  startRadius: number;
  endRadius: number;
  y: number;
  sx: number;
  sy: number;
  speed: number;
  phase: number;
  seed: number;
}
interface VaporItem {
  angle: number;
  phase: number;
  speed: number;
  yLocal: number;
  startR: number;
  driftR: number;
  riseY: number;
  size: number;
  seed: number;
}
interface BaseSmokeItem {
  angle: number;
  rMult: number;
  yBase: number;
  size: number;
  phase: number;
  seed: number;
}
interface SmokeItem {
  ang: number;
  dist: number;
  riseSpeed: number;
  spreadSpeed: number;
  baseScale: number;
  delay: number;
  seed: number;
}
interface GodRayItem {
  angle: number;
  tilt: number;
  width: number;
  length: number;
  phase: number;
}
interface FilamentItem {
  dir: THREE.Vector3;
  startR: number;
  cycleOffset: number;
  speed: number;
  thickness: number;
}
interface GeyserItem {
  angle: number;
  dist: number;
  normDist: number;
  width: number;
  height: number;
  speed: number;
  phase: number;
  shaderPhase: number;
}
interface StarburstItem {
  wave: 1 | 2;
  dir: THREE.Vector3;
  len: number;
  thick: number;
  speed: number;
  life: number;
}
interface ShardItem {
  startPos: THREE.Vector3;
  vel: THREE.Vector3;
  rotSpd: THREE.Vector3;
  scale: number;
  life: number;
}
interface SlabItem {
  angle: number;
  dist: number;
  normDist: number;
  sx: number;
  sy: number;
  sz: number;
  yawJitter: number;
  tiltMax: number;
  roll: number;
  popDelay: number;
}
interface DebrisItem {
  wave: 1 | 2;
  delay: number;
  spawnX: number;
  spawnZ: number;
  vx: number;
  vy: number;
  vz: number;
  sx: number;
  sy: number;
  sz: number;
  rx: number;
  ry: number;
  rz: number;
  gravMult: number;
  life: number;
}
interface SpikeItem {
  angle: number;
  radius: number;
  tilt: number;
  sx: number;
  sy: number;
}
interface OrbitRockItem {
  baseAngle: number;
  phase: number;
  speed: number;
  spinRate: number;
  rExtra: number;
  maxY: number;
  scale: number;
  rx: number;
  ry: number;
}
interface Wind1Item {
  angle: number;
  phase: number;
  speed: number;
  yHeight: number;
  tilt: number;
  maxReach: number;
}
interface Wind3Item {
  baseAngle: number;
  phase: number;
  speed: number;
  spinRate: number;
  rMult: number;
  yScale: number;
}
interface EmberItem {
  ang0: number;
  r: number;
  h0: number;
  spd: number;
  size: number;
}
interface FeatherEmberItem {
  baseAngle: number;
  phase: number;
  speed: number;
  spinRate: number;
  radius: number;
  maxY: number;
  sx: number;
  sy: number;
  tilt: number;
  warm: number;
}

const RIBBON_CONFIGS = [
  { r: 17.2, h: 5.2, y: 46.5, speed: 2.2, tiltX: 0.11, tiltZ: 0.08, warm: 0.55 },
  { r: 14.5, h: 2.4, y: 34.5, speed: 3.1, tiltX: -0.08, tiltZ: 0.09, warm: 0.65 },
  { r: 12.8, h: 2.2, y: 22, speed: 3.6, tiltX: 0.07, tiltZ: -0.08, warm: 0.18 },
  { r: 14.4, h: 2.6, y: 11.5, speed: 3.3, tiltX: -0.05, tiltZ: 0.07, warm: 0.24 },
] as const;

// Scratch objects (0 cấp phát trong update)
const _dummy = new THREE.Object3D();
const _camLocal = new THREE.Vector3();
const _camQuat = new THREE.Quaternion();
const _lookMat = new THREE.Matrix4();
const _centerVec = new THREE.Vector3(0, 18, 0);
const _upVec = new THREE.Vector3(0, 1, 0);
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

// ---------- Lớp chính ThienKiemFx ----------

export class ThienKiemFx {
  readonly group = new THREE.Group();
  private readonly swordGroup = new THREE.Group();

  // 12 lưới cố định (tối đa 11 lưới đồng thời nhờ skyRiftRings kết thúc ở 6.45s < vortexWind bắt đầu 8.25s)
  private readonly skyCanopyMesh: THREE.Mesh;
  private readonly skyRiftRingsMesh: THREE.Mesh;
  private readonly cloudSmokeMesh: THREE.InstancedMesh;
  private readonly swordCoreMesh: THREE.Mesh;
  private readonly swordBowMesh: THREE.Mesh;
  private readonly fissuresMesh: THREE.Mesh;
  private readonly shockRingsMesh: THREE.InstancedMesh;
  private readonly rocksSpikesMesh: THREE.InstancedMesh;
  private readonly pillarMesh: THREE.Mesh;
  private readonly vortexWindMesh: THREE.InstancedMesh;
  private readonly raysShardsMesh: THREE.InstancedMesh;
  private readonly embersMesh: THREE.InstancedMesh;

  // Instanced buffer attributes
  private readonly cloudAttr: THREE.InstancedBufferAttribute;
  private readonly shockAttr: THREE.InstancedBufferAttribute;
  private readonly rockAttr: THREE.InstancedBufferAttribute;
  private readonly ribAttr: THREE.InstancedBufferAttribute;
  private readonly rayAttr: THREE.InstancedBufferAttribute;
  private readonly embAttr: THREE.InstancedBufferAttribute;

  // Deterministic particle arrays
  private readonly cloudData: CloudItem[] = [];
  private readonly vaporData: VaporItem[] = [];
  private readonly baseSmokeData: BaseSmokeItem[] = [];
  private readonly smokeData: SmokeItem[] = [];
  private readonly godRayData: GodRayItem[] = [];
  private readonly filamentData: FilamentItem[] = [];
  private readonly geyserData: GeyserItem[] = [];
  private readonly starburstData: StarburstItem[] = [];
  private readonly shardData: ShardItem[] = [];
  private readonly slabData: SlabItem[] = [];
  private readonly debrisData: DebrisItem[] = [];
  private readonly spikeData: SpikeItem[] = [];
  private readonly orbitRockData: OrbitRockItem[] = [];
  private readonly wind1Data: Wind1Item[] = [];
  private readonly wind3Data: Wind3Item[] = [];
  private readonly emberData: EmberItem[] = [];
  private readonly featherData: FeatherEmberItem[] = [];

  private seed = SEED_INIT;
  private rawTime = 0;
  private active = false;
  private ox = 0;
  private oy = 0;
  private oz = 0;

  constructor() {
    this.group.visible = false;
    this.group.scale.setScalar(WORLD_SCALE);
    this.group.add(this.swordGroup);

    const noiseTex = getNoiseTexture();
    const voroTex = getVoronoiTexture();

    this.initParticleData();

    // 1. skyCanopyMesh (cloudDisc aPart=0 + skyCloudHalo aPart=1)
    this.skyCanopyMesh = this.buildSkyCanopy(noiseTex);
    this.group.add(this.skyCanopyMesh);

    // 2. skyRiftRingsMesh (skyRift aPart=0 + celestialRingInner aPart=1 + celestialRingOuter aPart=2)
    this.skyRiftRingsMesh = this.buildSkyRiftRings(noiseTex);
    this.group.add(this.skyRiftRingsMesh);

    // 3. cloudSmokeMesh (156 billboards: 58 storm clouds + 28 heat vapor + 26 base smoke + 44 billowing smoke)
    this.cloudAttr = new THREE.InstancedBufferAttribute(new Float32Array(CLOUD_SMOKE_CAP * 4), 4);
    this.cloudSmokeMesh = this.buildCloudSmoke(noiseTex, this.cloudAttr);
    this.group.add(this.cloudSmokeMesh);

    // 4. swordCoreMesh (9-ring faceted 70m greatsword core)
    this.swordCoreMesh = this.buildSwordCore(noiseTex);
    this.swordGroup.add(this.swordCoreMesh);

    // 5. swordBowMesh (swordLowerAura aPart=0 + machCone aPart=1 + outerBowShock aPart=2)
    this.swordBowMesh = this.buildSwordBow(noiseTex);
    this.swordGroup.add(this.swordBowMesh);

    // 6. fissuresMesh (124m Voronoi 3-tier parallax canyons + arcane rings + cooling crust + noise dissolve)
    this.fissuresMesh = this.buildFissures(noiseTex, voroTex);
    this.group.add(this.fissuresMesh);

    // 7. shockRingsMesh (4 shockwave rings + 24 ground wind1 gust arcs)
    this.shockAttr = new THREE.InstancedBufferAttribute(new Float32Array(SHOCK_RINGS_CAP * 4), 4);
    this.shockRingsMesh = this.buildShockRings(noiseTex, this.shockAttr);
    this.group.add(this.shockRingsMesh);

    // 8. rocksSpikesMesh (56 tectonic slabs + 84 ballistic debris + 48 crater spikes + 44 orbit rocks + 24 crater wall blocks)
    this.rockAttr = new THREE.InstancedBufferAttribute(new Float32Array(ROCKS_CAP * 4), 4);
    this.rocksSpikesMesh = this.buildRocksSpikes(this.rockAttr);
    this.group.add(this.rocksSpikesMesh);

    // 9. pillarMesh (impactDome 0 + impactPillar 1 + finaleInnerBeam 2 + finaleOuterColumn 3 + baseLavaCollar 4 + wind2Funnel 5)
    this.pillarMesh = this.buildPillar(noiseTex);
    this.group.add(this.pillarMesh);

    // 10. vortexWindMesh (4 orbiting vortex ribbons + 7 helical rising wind3 streams — CHỈ bật 8.25..11.85s)
    this.ribAttr = new THREE.InstancedBufferAttribute(new Float32Array(VORTEX_WIND_CAP * 4), 4);
    this.vortexWindMesh = this.buildVortexWind(noiseTex, this.ribAttr);
    this.group.add(this.vortexWindMesh);

    // 11. raysShardsMesh (14 godRays + 44 filaments + 44 fissureGeysers + 88 starbursts + 68 fractureShards)
    this.rayAttr = new THREE.InstancedBufferAttribute(new Float32Array(RAYS_SHARDS_CAP * 4), 4);
    this.raysShardsMesh = this.buildRaysShards(noiseTex, this.rayAttr);
    this.group.add(this.raysShardsMesh);

    // 12. embersMesh (280 spiral embers + 90 diamond feather embers + 1 swordTipHalo)
    this.embAttr = new THREE.InstancedBufferAttribute(new Float32Array(EMBERS_CAP * 4), 4);
    this.embersMesh = this.buildEmbers(this.embAttr);
    this.group.add(this.embersMesh);
  }

  private rand(): number {
    let t = (this.seed += 1831565813);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private initParticleData(): void {
    // Storm clouds (58)
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const ang = (i / CLOUD_COUNT) * Math.PI * 2 + this.rand() * 0.35;
      const ring = 0.22 + this.rand() * 0.78;
      this.cloudData.push({
        baseAngle: ang,
        startRadius: 42 + ring * 36,
        endRadius: 9 + ring * 36,
        y: 47 + SKY_Y_OFFSET + (this.rand() - 0.5) * 8.0,
        sx: 16 + this.rand() * 14,
        sy: 7.5 + this.rand() * 6.5,
        speed: (0.24 + this.rand() * 0.32) * (ring < 0.55 ? 1.2 : 0.75),
        phase: this.rand() * Math.PI * 2,
        seed: this.rand(),
      });
    }
    // God rays (14)
    for (let i = 0; i < GOD_RAY_COUNT; i++) {
      this.godRayData.push({
        angle: (i / GOD_RAY_COUNT) * Math.PI * 2 + this.rand() * 0.2,
        tilt: 0.25 + this.rand() * 0.55,
        width: 0.75 + this.rand() * 1.1,
        length: 0.75 + this.rand() * 0.5,
        phase: this.rand() * Math.PI * 2,
      });
    }
    // Heat vapor wisps (28)
    for (let i = 0; i < VAPOR_COUNT; i++) {
      this.vaporData.push({
        seed: this.rand(),
        angle: (i / VAPOR_COUNT) * Math.PI * 2 + (this.rand() - 0.5) * 0.35,
        phase: this.rand(),
        speed: 0.42 + this.rand() * 0.38,
        yLocal: 3 + this.rand() * 20,
        startR: 3.8 + this.rand() * 2.4,
        driftR: 8.5 + this.rand() * 8,
        riseY: 6.5 + this.rand() * 7.5,
        size: 7.5 + this.rand() * 6.5,
      });
    }
    // Converging filaments (44)
    for (let i = 0; i < FILAMENT_COUNT; i++) {
      const theta = this.rand() * Math.PI * 2;
      const phi = (this.rand() - 0.35) * 1.05;
      this.filamentData.push({
        dir: new THREE.Vector3(Math.cos(theta) * Math.cos(phi), Math.sin(phi) + 0.2, Math.sin(theta) * Math.cos(phi)).normalize(),
        startR: 26 + this.rand() * 22,
        cycleOffset: this.rand(),
        speed: 0.65 + this.rand() * 0.55,
        thickness: 0.6 + this.rand() * 0.9,
      });
    }
    // Tectonic slabs (56)
    const clusterAngles = [0.18, 1.05, 2.28, 3.42, 4.75, 5.62];
    for (let i = 0; i < SLAB_COUNT; i++) {
      const useCluster = this.rand() < 0.78;
      const cAng = clusterAngles[Math.floor(this.rand() * clusterAngles.length)]!;
      const baseAng = useCluster ? cAng + (this.rand() - 0.5) * (0.45 + this.rand() * 0.55) : this.rand() * Math.PI * 2;
      const dist = 9.5 + Math.pow(this.rand(), 1.35) * 42;
      const sizeRoll = this.rand();
      let sx: number;
      let sy: number;
      let sz: number;
      if (sizeRoll < 0.16) {
        sx = 3.6 + this.rand() * 2.8;
        sy = 2 + this.rand() * 1.8;
        sz = 3.2 + this.rand() * 2.6;
      } else if (sizeRoll < 0.52) {
        sx = 1.6 + this.rand() * 1.8;
        sy = 0.85 + this.rand() * 1.1;
        sz = 1.5 + this.rand() * 1.9;
      } else {
        sx = 0.65 + this.rand() * 1.05;
        sy = 0.42 + this.rand() * 0.65;
        sz = 0.65 + this.rand() * 1.15;
      }
      this.slabData.push({
        angle: baseAng,
        dist,
        normDist: dist / 54,
        sx,
        sy,
        sz,
        yawJitter: (this.rand() - 0.5) * 1.35,
        tiltMax: 0.18 + this.rand() * 0.72,
        roll: (this.rand() - 0.5) * 0.85,
        popDelay: this.rand() * 0.14,
      });
    }
    // Fissure flame geysers (44)
    for (let i = 0; i < GEYSER_COUNT; i++) {
      const shaderPhase = this.rand() * 10;
      const baseAng = ((i % 9) / 9) * Math.PI * 2 + (this.rand() - 0.5) * 0.18;
      const dist = 11.5 + this.rand() * 30;
      this.geyserData.push({
        angle: baseAng,
        dist,
        normDist: dist / 46,
        width: 1.8 + this.rand() * 2.4,
        height: 4.5 + this.rand() * 7.5,
        speed: 1.6 + this.rand() * 1.8,
        phase: this.rand() * Math.PI * 2,
        shaderPhase,
      });
    }
    // Ballistic debris (84: 44 wave 1 + 40 wave 2)
    const burstDirs = [0.35, 1.45, 2.75, 4.1, 5.3];
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const wave: 1 | 2 = i < 44 ? 1 : 2;
      const inBurst = this.rand() < 0.72;
      const bAng = burstDirs[Math.floor(this.rand() * burstDirs.length)]!;
      const ang = inBurst ? bAng + (this.rand() - 0.5) * 0.75 : this.rand() * Math.PI * 2;
      const spawnR = (wave === 1 ? 2.5 : 5.5) + Math.pow(this.rand(), 1.2) * (wave === 1 ? 10.5 : 14);
      const tierRoll = this.rand();
      let baseScale: number;
      let spdMult: number;
      let rotMult: number;
      let gravMult: number;
      if (tierRoll < 0.16) {
        baseScale = 1.45 + this.rand() * 1.25;
        spdMult = 0.58 + this.rand() * 0.25;
        rotMult = 3.5;
        gravMult = 1.25;
      } else if (tierRoll < 0.5) {
        baseScale = 0.65 + this.rand() * 0.65;
        spdMult = 0.85 + this.rand() * 0.35;
        rotMult = 7.5;
        gravMult = 1;
      } else {
        baseScale = 0.22 + this.rand() * 0.34;
        spdMult = 1.1 + this.rand() * 0.55;
        rotMult = 13.5;
        gravMult = 0.85;
      }
      const speedH = (wave === 1 ? 10 + this.rand() * 19 : 14 + this.rand() * 24) * spdMult;
      const speedV = (wave === 1 ? 12 + this.rand() * 20 : 22 + this.rand() * 36) * spdMult;
      const delay = wave === 1 ? Math.pow(this.rand(), 1.6) * 0.65 : Math.pow(this.rand(), 1.8) * 0.35;
      this.debrisData.push({
        wave,
        delay,
        spawnX: Math.cos(ang) * spawnR,
        spawnZ: Math.sin(ang) * spawnR,
        vx: Math.cos(ang) * speedH,
        vy: speedV,
        vz: Math.sin(ang) * speedH,
        sx: baseScale * (0.65 + this.rand() * 0.75),
        sy: baseScale * (0.45 + this.rand() * 0.65),
        sz: baseScale * (0.65 + this.rand() * 0.75),
        rx: (this.rand() - 0.5) * rotMult,
        ry: (this.rand() - 0.5) * rotMult,
        rz: (this.rand() - 0.5) * rotMult,
        gravMult,
        life: 1.7 + this.rand() * 1.9,
      });
    }
    // Sword fracture shards (68)
    for (let i = 0; i < SHARD_COUNT; i++) {
      const yStart = 1.5 + this.rand() * 22;
      const ang = this.rand() * Math.PI * 2;
      const radial = 0.6 + this.rand() * 3;
      const spd = 16 + this.rand() * 26;
      this.shardData.push({
        startPos: new THREE.Vector3(Math.cos(ang) * radial, yStart, Math.sin(ang) * radial),
        vel: new THREE.Vector3(Math.cos(ang) * spd, 12 + this.rand() * 26, Math.sin(ang) * spd),
        rotSpd: new THREE.Vector3((this.rand() - 0.5) * 14, (this.rand() - 0.5) * 14, (this.rand() - 0.5) * 14),
        scale: 0.55 + this.rand() * 1.35,
        life: 1.55 + this.rand() * 1.25,
      });
    }
    // Crater crown spikes (48: 26 inner + 22 outer)
    for (let i = 0; i < SPIKE_COUNT; i++) {
      const isOuter = i >= 26;
      const tierCount = isOuter ? 22 : 26;
      const a = ((isOuter ? i - 26 : i) / tierCount) * Math.PI * 2 + (isOuter ? 0.14 : 0) + (this.rand() - 0.5) * 0.1;
      this.spikeData.push({
        angle: a,
        radius: isOuter ? 10.6 + this.rand() * 1.5 : 9.1 + this.rand() * 0.9,
        tilt: isOuter ? 0.44 + this.rand() * 0.34 : 0.18 + this.rand() * 0.28,
        sx: (isOuter ? 0.88 : 0.78) + this.rand() * 0.68,
        sy: (isOuter ? 0.62 : 0.88) + this.rand() * 1.15,
      });
    }
    // Base smoke collar (26)
    for (let i = 0; i < BASE_SMOKE_COUNT; i++) {
      this.baseSmokeData.push({
        angle: (i / BASE_SMOKE_COUNT) * Math.PI * 2 + (this.rand() - 0.5) * 0.16,
        rMult: 1 + this.rand() * 0.22,
        yBase: 0.95 + this.rand() * 1.15,
        size: 4.8 + this.rand() * 3,
        phase: this.rand() * Math.PI * 2,
        seed: this.rand(),
      });
    }
    // Starburst rays (88: 32 wave 1 + 56 wave 2)
    for (let i = 0; i < STARBURST_COUNT; i++) {
      const wave: 1 | 2 = i < 32 ? 1 : 2;
      const theta = this.rand() * Math.PI * 2;
      const elev = wave === 1 ? 0.08 + this.rand() * 1.1 : 0.55 + this.rand() * 0.92;
      const longTail = Math.pow(this.rand(), 1.5);
      this.starburstData.push({
        wave,
        dir: new THREE.Vector3(Math.cos(theta) * Math.cos(elev), Math.sin(elev), Math.sin(theta) * Math.cos(elev)).normalize(),
        len: (wave === 1 ? 0.75 : 1.1) + longTail * (wave === 1 ? 1.9 : 3.2),
        thick: 0.65 + (1 - longTail) * 0.85,
        speed: (wave === 1 ? 28 : 48) + this.rand() * 34,
        life: (wave === 1 ? 0.65 : 1.25) + this.rand() * 0.55,
      });
    }
    // Billowing smoke (44)
    for (let i = 0; i < SMOKE_COUNT; i++) {
      this.smokeData.push({
        ang: this.rand() * Math.PI * 2,
        dist: 4.5 + this.rand() * 20,
        riseSpeed: 3.8 + this.rand() * 5.8,
        spreadSpeed: 3.2 + this.rand() * 5.2,
        baseScale: 8 + this.rand() * 9,
        delay: this.rand() * 0.65,
        seed: this.rand(),
      });
    }
    // Rising spiral embers (280)
    for (let i = 0; i < EMBER_COUNT; i++) {
      this.emberData.push({
        ang0: this.rand() * Math.PI * 2,
        r: 2 + this.rand() * 36,
        h0: this.rand(),
        spd: 0.5 + this.rand() * 1.3,
        size: 0.72 + Math.pow(this.rand(), 1.8) * 1.35,
      });
    }
    // Wind1 ground gusts (24)
    for (let i = 0; i < WIND1_COUNT; i++) {
      this.wind1Data.push({
        angle: (i / WIND1_COUNT) * Math.PI * 2 + this.rand() * 0.3,
        phase: this.rand(),
        speed: 0.95 + this.rand() * 0.75,
        yHeight: 0.45 + this.rand() * 1.85,
        tilt: (this.rand() - 0.5) * 0.14,
        maxReach: 24 + this.rand() * 20,
      });
    }
    // Wind3 helical streams (7)
    for (let i = 0; i < WIND3_COUNT; i++) {
      this.wind3Data.push({
        baseAngle: (i / WIND3_COUNT) * Math.PI * 2 + this.rand() * 0.25,
        phase: i / WIND3_COUNT + this.rand() * 0.08,
        speed: 0.52 + this.rand() * 0.3,
        spinRate: 2.2 + this.rand() * 1.4,
        rMult: 1.18 + this.rand() * 0.26,
        yScale: 0.85 + this.rand() * 0.55,
      });
    }
    // Orbiting levitating rocks (44)
    for (let i = 0; i < ORBIT_ROCK_COUNT; i++) {
      this.orbitRockData.push({
        baseAngle: (i / ORBIT_ROCK_COUNT) * Math.PI * 2 + this.rand() * 0.4,
        phase: this.rand(),
        speed: 0.42 + this.rand() * 0.45,
        spinRate: 1.8 + this.rand() * 2.2,
        rExtra: 14 + this.rand() * 14,
        maxY: 14 + this.rand() * 34,
        scale: 0.35 + this.rand() * 0.72,
        rx: (this.rand() - 0.5) * 6,
        ry: (this.rand() - 0.5) * 6,
      });
    }
    // Diamond feather embers (90)
    for (let i = 0; i < FEATHER_EMBER_COUNT; i++) {
      this.featherData.push({
        warm: this.rand(),
        baseAngle: this.rand() * Math.PI * 2,
        phase: this.rand(),
        speed: 0.32 + this.rand() * 0.42,
        spinRate: 1.1 + this.rand() * 1.6,
        radius: 6 + this.rand() * 28,
        maxY: 22 + this.rand() * 44,
        sx: 0.28 + this.rand() * 0.55,
        sy: 0.75 + this.rand() * 1.55,
        tilt: (this.rand() - 0.5) * 0.8,
      });
    }
  }

  // ---------- 1. skyCanopyMesh (cloudDisc aPart=0 + skyCloudHalo aPart=1) ----------

  private buildSkyCanopy(noiseTex: THREE.DataTexture): THREE.Mesh {
    const discGeo = new THREE.PlaneGeometry(156, 156, 24, 24);
    discGeo.rotateX(Math.PI / 2);
    const posA = discGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posA.count; i++) {
      const x = posA.getX(i);
      const z = posA.getZ(i);
      const r = Math.hypot(x, z);
      posA.setY(i, 54.5 + SKY_Y_OFFSET - r * r * 0.0014);
    }
    discGeo.computeVertexNormals();

    const haloGeo = new THREE.RingGeometry(6, 48, 56, 3);
    haloGeo.rotateX(-Math.PI / 2);

    const geo = mergeWithPart([
      { geo: discGeo, part: 0 },
      { geo: haloGeo, part: 1 },
    ]);

    const mat = makeNormalMat(THREE.DoubleSide, false);
    const part = attribute('aPart', 'float') as N;
    const isHalo = step(0.5, part);
    const lp = positionGeometry as N;

    // Vertex: halo mở rộng theo uTk.haloExpand và dợn sóng Y quanh trần mây; ẩn hoàn toàn nếu alpha <= 0.01
    const haloR = length(vec2(lp.x, lp.z));
    const haloWaveY = sin(haloR.mul(0.25).sub(uTk.time.mul(6.0))).mul(1.1);
    const haloPos = vec3(lp.x.mul(uTk.haloExpand), float(51.8 + SKY_Y_OFFSET).add(haloWaveY), lp.z.mul(uTk.haloExpand)).mul(step(0.01, uTk.haloAlpha));
    const discPos = lp.mul(step(0.01, uTk.cloudAlpha));
    mat.positionNode = mix(discPos, haloPos, isHalo);

    // Fragment: part 0 = cloudDisc
    const st = uv();
    const p = st.sub(0.5).mul(2);
    const rDisc = length(p).toVar();
    const angD = atan(p.y, p.x);
    const swirl = angD.add(float(1.35).sub(rDisc).mul(2.7)).sub(uTk.time.mul(0.48));
    const sp = vec2(cos(swirl), sin(swirl)).mul(rDisc).toVar();
    const n1D = texture(noiseTex, sp.mul(0.9).add(vec2(uTk.time.mul(0.04), uTk.time.mul(-0.03)))).r;
    const n2D = texture(noiseTex, sp.mul(2.2).sub(vec2(uTk.time.mul(0.07), uTk.time.mul(0.05)))).g;
    const ridgeD = texture(noiseTex, sp.mul(3.0).add(vec2(0, uTk.time.mul(0.09)))).b;
    const cloud = smoothstep(0.2, 0.78, n1D.mul(0.68).add(n2D.mul(0.44)));
    const innerEye = smoothstep(0.05, 0.25, rDisc);
    const outerFade = invSmooth(1.0, float(0.42).add(uTk.gather.mul(0.48)), rDisc);
    const gatherMask = invSmooth(float(1.06).sub(uTk.gather.mul(0.96)), 0.14, rDisc);
    const density = cloud.mul(outerFade).mul(mix(float(0.45), float(1), gatherMask)).mul(mix(float(1), innerEye, uTk.cloudLit.mul(0.85)));
    const eyeGlow = invSmooth(0.56, 0.03, rDisc).mul(uTk.gather.mul(0.58).add(uTk.cloudLit.mul(0.98))).toVar();
    const boltPulse = sin(uTk.time.mul(3.2).add(angD.mul(2))).mul(0.5).add(0.5);
    const stormVein = smoothstep(0.72, 0.92, ridgeD).mul(invSmooth(0.6, 0.06, rDisc)).mul(uTk.gather);
    const branchArc = smoothstep(0.86, 0.97, texture(noiseTex, sp.mul(3.8).add(vec2(uTk.time.mul(0.12), uTk.time.mul(-0.09)))).b)
      .mul(boltPulse.mul(0.65).add(0.35))
      .mul(invSmooth(0.72, 0.1, rDisc))
      .mul(uTk.gather);
    let colD: N = mix(vec3(uTk.cloud).mul(0.28), vec3(uTk.cloud).mul(1.78).add(vec3(0.06, 0.04, 0.08)), n2D);
    colD = mix(colD, vec3(uTk.deep).mul(1.4), eyeGlow.mul(n2D.mul(0.5).add(0.5)));
    colD = colD.add(vec3(uTk.flame).mul(eyeGlow.mul(smoothstep(0.4, 0.8, n2D)).mul(uTk.cloudLit.mul(0.82).add(0.48)).add(stormVein.mul(0.85))));
    colD = colD.add(vec3(uTk.core).mul(branchArc.mul(0.95)));
    const aDisc = clamp(density.mul(0.95).mul(uTk.cloudAlpha), 0, 0.96).mul(step(rDisc, 1.0));

    // Fragment: part 1 = skyCloudHalo
    const rH = clamp(haloR.sub(6.0).div(42.0), 0, 1).toVar();
    const angH = atan(lp.z, lp.x);
    const hn1 = texture(noiseTex, vec2(angH.mul(0.95).add(uTk.time.mul(0.18)), rH.mul(2.2).sub(uTk.time.mul(1.15)))).r;
    const hn2 = texture(noiseTex, vec2(angH.mul(1.9).sub(uTk.time.mul(0.25)), rH.mul(4.0).sub(uTk.time.mul(1.75)))).g;
    const waveH = hn1.mul(0.62).add(hn2.mul(0.45)).toVar();
    const ringEnv = smoothstep(0.08, 0.26, rH).mul(invSmooth(0.96, 0.46, rH.add(waveH.sub(0.5).mul(0.34))));
    const celH = smoothstep(0.46, 0.62, ringEnv.mul(waveH.mul(0.82).add(0.55))).toVar();
    let colH: N = mix(vec3(uTk.inkShadow), vec3(uTk.deep).mul(1.32), smoothstep(0.2, 0.52, waveH));
    colH = mix(colH, vec3(uTk.flame).mul(1.18), smoothstep(0.54, 0.78, waveH.add(float(1).sub(rH).mul(0.28))));
    colH = mix(colH, vec3(uTk.core).mul(1.08), smoothstep(0.8, 0.96, float(1).sub(rH).mul(waveH).mul(1.25)));
    const aHalo = celH.mul(uTk.haloAlpha).mul(0.62);

    mat.colorNode = softCapHDR(mix(colD, colH, isHalo));
    mat.opacityNode = clamp(mix(aDisc, aHalo, isHalo), 0, 1);
    mat.name = 'fx-thienkiem-sky-canopy';
    markBloom(mat, 0.36 * VFX_BLOOM_K);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 1;
    return mesh;
  }

  // ---------- 2. skyRiftRingsMesh (skyRift aPart=0 + celestialRingInner 1 + celestialRingOuter 2) ----------

  private buildSkyRiftRings(noiseTex: THREE.DataTexture): THREE.Mesh {
    const riftGeo = new THREE.PlaneGeometry(46, 46);
    riftGeo.rotateX(-Math.PI / 2);
    const ringInGeo = new THREE.RingGeometry(10.5, 16.5, 64, 1);
    ringInGeo.rotateX(-Math.PI / 2);
    const ringOutGeo = new THREE.RingGeometry(18.5, 25.5, 64, 1);
    ringOutGeo.rotateX(-Math.PI / 2);

    const geo = mergeWithPart([
      { geo: riftGeo, part: 0 },
      { geo: ringInGeo, part: 1 },
      { geo: ringOutGeo, part: 2 },
    ]);

    const mat = makePremulMat(THREE.DoubleSide);
    const part = attribute('aPart', 'float') as N;
    const isRing = step(0.5, part);
    const isOuter = step(1.5, part);
    const lp = positionGeometry as N;

    // Vertex: rift quay y = t * 0.18 tại trần mây; ringIn/ringOut nằm sát dưới trần mây
    const angRift = uTk.time.mul(0.18);
    const cR = cos(angRift);
    const sR = sin(angRift);
    const riftPos = vec3(lp.x.mul(cR).sub(lp.z.mul(sR)), float(49.8 + SKY_Y_OFFSET), lp.x.mul(sR).add(lp.z.mul(cR))).mul(step(0.01, uTk.riftInt));
    const scRing = uTk.ringScale.mul(mix(float(1), float(1.04), isOuter));
    const ringY = mix(float(49.0 + SKY_Y_OFFSET), float(50.6 + SKY_Y_OFFSET), isOuter);
    const ringPos = vec3(lp.x.mul(scRing), ringY, lp.z.mul(scRing)).mul(step(0.01, uTk.ringAlpha));
    mat.positionNode = mix(riftPos, ringPos, isRing);

    // Fragment: part 0 = skyRift
    const st = uv();
    const p = st.sub(0.5).mul(2);
    const rn1 = texture(noiseTex, vec2(st.x.mul(2.2).sub(uTk.time.mul(0.08)), st.y.mul(1.8).add(uTk.time.mul(0.06)))).r;
    const rn2 = texture(noiseTex, vec2(st.x.mul(4.4).add(uTk.time.mul(0.12)), st.y.mul(3.2).sub(uTk.time.mul(0.1)))).g;
    const warped = vec2(p.x.mul(0.92), p.y.mul(1.45).add(rn1.sub(0.5).mul(0.45)));
    const rRift = length(warped).toVar();
    const slit = exp(p.y.mul(p.y).mul(-7.5)).mul(exp(p.x.mul(p.x).mul(-1.9)));
    const core = exp(rRift.mul(rRift).mul(-9.0));
    const mist = exp(rRift.mul(-2.4)).mul(rn2.mul(0.65).add(0.48));
    // Thủy Mặc: giảm lõi trắng bệt ở tâm khe nứt thiên khung (`0,56`) để mũi cự kiếm 70 m tách khối sắc nét khi trồi ra khỏi vòng phù văn
    const riftCoreK = mix(float(0.56), float(1.15), uTk.darkMode);
    const colRift = vec3(uTk.deep)
      .mul(mist.mul(mix(float(1.15), float(0.85), uTk.darkMode)))
      .add(vec3(uTk.flame).mul(slit.mul(0.95).add(exp(rRift.mul(-3.2)).mul(0.72))))
      .add(vec3(uTk.core).mul(core.mul(riftCoreK).add(slit.mul(mix(float(0.24), float(0.45), uTk.darkMode)))));
    const aRift = clamp(mist.add(slit).add(core.mul(mix(float(0.65), float(1.0), uTk.darkMode))).mul(uTk.riftInt).mul(0.86), 0, 0.9).mul(invSmooth(1.05, 0.65, rRift)).mul(step(rRift, 1.05));

    // Fragment: part 1 & 2 = celestialRingInner (10.5..16.5, 16 segs, +1) / celestialRingOuter (18.5..25.5, 24 segs, -1)
    const rRing = length(vec2(lp.x, lp.z));
    const innerR = mix(float(10.5), float(18.5), isOuter);
    const spanR = mix(float(6.0), float(7.0), isOuter);
    const radNorm = clamp(rRing.sub(innerR).div(spanR), 0, 1).toVar();
    const rotSign = mix(float(1), float(-1), isOuter);
    const segCount = mix(float(16), float(24), isOuter);
    const angRing = atan(lp.z, lp.x).add(uTk.time.mul(0.48).mul(rotSign)).toVar();
    const nRing = texture(noiseTex, vec2(angRing.mul(0.45), radNorm.mul(1.5).sub(uTk.time.mul(0.35)))).r;
    const outerRim = invSmooth(0.08, 0.0, abs(radNorm.sub(0.92)));
    const innerRim = invSmooth(0.08, 0.0, abs(radNorm.sub(0.1)));
    const glyphBands = smoothstep(0.18, 0.26, sin(angRing.mul(segCount)).mul(sin(angRing.mul(segCount.mul(0.5)).add(0.8))));
    const glyphZone = smoothstep(0.2, 0.28, radNorm).mul(invSmooth(0.84, 0.74, radNorm));
    const ticks = smoothstep(0.86, 0.94, cos(angRing.mul(segCount.mul(2)))).mul(glyphZone);
    const maskRing = clamp(max(max(outerRim, innerRim), max(glyphBands.mul(glyphZone).mul(0.88), ticks.mul(0.72))), 0, 1).mul(nRing.mul(0.35).add(0.75)).toVar();
    const colRing = mix(vec3(uTk.flame).mul(1.15), vec3(uTk.core).mul(1.18), smoothstep(0.35, 0.85, outerRim.add(innerRim).add(ticks)));
    const aRing = maskRing.mul(uTk.ringAlpha).mul(mix(float(0.82), float(0.705), isOuter)).mul(step(0.05, maskRing));

    // Premul: nền sáng Thủy Mặc giữ viền mực nhẹ để đọc sắc nét trên trời sáng; phong cách tối cộng sáng HDR rực
    const rawCol = mix(colRift.mul(uTk.riftInt), colRing, isRing);
    const rawA = mix(aRift, aRing, isRing).toVar();
    const inkOp = rawA.mul(mix(float(0.78), float(0.22), uTk.darkMode));
    const outCol = INK_DARK.mul(inkOp.mul(0.32)).add(rawCol.mul(rawA.mul(mix(float(1.15), float(1.45), uTk.darkMode))));

    mat.colorNode = softCapHDR(outCol);
    mat.opacityNode = clamp(inkOp, 0, 1);
    mat.name = 'fx-thienkiem-sky-rift';
    markBloom(mat, 0.56 * VFX_BLOOM_K);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 3;
    return mesh;
  }

  // ---------- 3. cloudSmokeMesh (58 storm clouds + 28 heat vapor + 26 base smoke + 44 billowing smoke) ----------

  private buildCloudSmoke(noiseTex: THREE.DataTexture, attr: THREE.InstancedBufferAttribute): THREE.InstancedMesh {
    const geo = instGeo(new THREE.PlaneGeometry(1, 1));
    const mat = makeNormalMat(THREE.DoubleSide, false);
    const f = instancedBufferAttribute(attr) as N; // x=kind(0,1,2,3), y=seed, z=alpha, w=extra(dist/warmth)
    const st = uv();
    const p = st.sub(0.5).mul(2);
    const r = length(p).toVar();
    const inCirc = step(r, 1.0);

    const k1 = step(0.5, f.x);
    const k2 = step(1.5, f.x);
    const k3 = step(2.5, f.x);

    // kind 0: storm cloud puffs
    const cn1 = texture(noiseTex, st.mul(1.45).add(vec2(f.y, uTk.time.mul(0.04)))).r;
    const cn2 = texture(noiseTex, st.mul(3.1).sub(vec2(uTk.time.mul(0.06), f.y))).g;
    const cMask = smoothstep(0.28, 0.72, float(1).sub(r.mul(r)).mul(cn1.mul(0.85).add(0.55)).add(cn2.mul(0.14))).toVar();
    const nearC0 = invSmooth(46.0, 6.0, f.w);
    const botLit0 = invSmooth(0.85, 0.12, st.y);
    let col0: N = mix(vec3(uTk.cloud).mul(0.32), vec3(uTk.cloud).mul(1.6).add(vec3(0.07, 0.05, 0.09)), cn2.mul(0.6).add(st.y.mul(0.4)));
    col0 = mix(col0, vec3(uTk.deep).mul(1.35), nearC0.mul(botLit0).mul(uTk.gather.mul(0.45).add(uTk.cloudLit.mul(0.88))));
    col0 = col0.add(vec3(uTk.flame).mul(nearC0).mul(safePow(botLit0, 2.0)).mul(smoothstep(0.4, 0.85, cn2)).mul(uTk.gather.mul(0.38).add(uTk.cloudLit.mul(0.95))));
    const a0 = cMask.mul(0.84).mul(f.z);

    // kind 1: rising thermal heat vapor wisps
    const vn1 = texture(noiseTex, vec2(st.x.mul(1.8).add(f.y.mul(2.3)), st.y.mul(1.4).sub(uTk.time.mul(0.55)))).r;
    const vn2 = texture(noiseTex, vec2(st.x.mul(3.4).sub(f.y.mul(1.7)), st.y.mul(2.6).sub(uTk.time.mul(0.92)))).g;
    const wisp1 = float(1).sub(r.mul(r)).mul(vn1.mul(0.85).add(0.42)).mul(vn2.mul(0.45).add(0.65)).toVar();
    const cloudClip1 = invSmooth(48.2 + SKY_Y_OFFSET, 43.5 + SKY_Y_OFFSET, f.w);
    const m1 = smoothstep(0.24, 0.72, wisp1).mul(cloudClip1);
    let col1: N = mix(vec3(uTk.deep).mul(0.85), vec3(uTk.flame).mul(1.08), smoothstep(0.18, 0.68, wisp1));
    col1 = mix(col1, vec3(uTk.core).mul(1.05), smoothstep(0.68, 0.95, wisp1).mul(0.55));
    const a1 = m1.mul(f.z).mul(0.34);

    // kind 2: base smoke collar
    const bn1 = texture(noiseTex, st.mul(1.7).add(vec2(f.y, uTk.time.mul(-0.28)))).r;
    const bn2 = texture(noiseTex, st.mul(3.2).sub(vec2(uTk.time.mul(0.35), f.y))).g;
    const m2 = smoothstep(0.32, 0.76, float(1).sub(r.mul(r)).mul(bn1.mul(0.92).add(0.45)).add(bn2.mul(0.16)));
    const under2 = invSmooth(0.72, 0.08, st.y);
    const col2 = mix(vec3(uTk.cloud).mul(0.32), vec3(uTk.cloud).mul(1.05), st.y)
      .add(vec3(uTk.deep).mul(under2).mul(0.85))
      .add(vec3(uTk.flame).mul(safePow(under2, 2.4)).mul(0.55));
    const a2 = m2.mul(f.z).mul(0.24);

    // kind 3: billowing smoke
    const sn1 = texture(noiseTex, st.mul(1.55).add(vec2(f.y, uTk.time.mul(-0.14)))).r;
    const sn2 = texture(noiseTex, st.mul(3.1).sub(vec2(uTk.time.mul(0.18), f.y))).g;
    const m3 = smoothstep(0.3, 0.78, float(1).sub(r.mul(r)).mul(sn1.mul(0.92).add(0.42)).add(sn2.mul(0.16)));
    const under3 = invSmooth(0.85, 0.1, st.y);
    const col3 = mix(vec3(uTk.cloud).mul(0.32), vec3(uTk.cloud).mul(1.1).add(vec3(0.06, 0.05, 0.07)), sn2.mul(0.5).add(st.y.mul(0.5)))
      .add(vec3(uTk.deep).mul(under3).mul(f.w).mul(0.65))
      .add(vec3(uTk.flame).mul(safePow(under3, 2.8)).mul(f.w).mul(0.35));
    const a3 = m3.mul(0.52).mul(f.z);

    const col01 = mix(col0, col1, k1);
    const col012 = mix(col01, col2, k2);
    const finalCol = mix(col012, col3, k3);
    const a01 = mix(a0, a1, k1);
    const a012 = mix(a01, a2, k2);
    const finalA = mix(a012, a3, k3).mul(inCirc);

    mat.colorNode = softCapHDR(finalCol);
    mat.opacityNode = clamp(finalA, 0, 1);
    mat.name = 'fx-thienkiem-clouds-smoke';

    const mesh = new THREE.InstancedMesh(geo, mat, CLOUD_SMOKE_CAP);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 5;
    for (let i = 0; i < CLOUD_SMOKE_CAP; i++) mesh.setMatrixAt(i, _zeroMat);
    return mesh;
  }

  // ---------- 4. swordCoreMesh (9-ring faceted 70m greatsword) ----------

  private buildSwordCore(noiseTex: THREE.DataTexture): THREE.Mesh {
    const geo = createIndexedProfileGeometry(MAIN_BLADE_RINGS);
    const mat = makeNormalMat(THREE.FrontSide, true);
    mat.alphaTest = 0.03; // cắt lỗ không ghi depth khi nứt vỡ / trồi khỏi mây

    const lp = positionGeometry as N;
    const ov = uTk.swordOverload;
    const vibX = sin(lp.y.mul(2.2).add(uTk.time.mul(22.0))).mul(0.035).mul(ov);
    const vibZ = cos(lp.y.mul(2.0).sub(uTk.time.mul(19.0))).mul(0.035).mul(ov);
    mat.positionNode = vec3(lp.x.add(vibX), lp.y, lp.z.add(vibZ));

    const st = uv();
    const rootY = lp.y.add(uTk.swordY).toVar();
    const flowUv = vec2(lp.x.mul(0.12), lp.y.mul(0.075).sub(uTk.time.mul(0.35)));
    const n = texture(noiseTex, flowUv).r;
    const nHi = texture(noiseTex, flowUv.mul(2.3).add(vec2(0, uTk.time.mul(-0.25)))).g;

    const fractureField = clamp(rootY.div(52.0), 0, 1).mul(0.66).add(nHi.mul(0.34));
    const fracAlive = mix(float(1), step(uTk.swordFracture, fractureField), step(0.001, uTk.swordFracture));
    const cloudCap = invSmooth(52.2 + SKY_Y_OFFSET, 46.0 + SKY_Y_OFFSET, rootY.add(nHi.sub(0.5).mul(3.6)));
    const fLo = float(1).sub(uTk.swordSpawn.mul(1.28));
    const forgeMask = smoothstep(fLo, fLo.add(0.28), n.mul(0.65).add(0.45));
    const topDissolve = cloudCap.mul(forgeMask).mul(uTk.swordSpawn).mul(fracAlive).toVar();

    const ndv = max(normalView.z, 0);
    const fresnel = safePow(float(1).sub(ndv), 2.5);
    const facetShade = dot(normalize(normalWorld), normalize(vec3(0.6, 0.35, 0.72))).mul(0.5).add(0.5);
    const tipHeat = invSmooth(11.5, 0.0, lp.y);
    const edgeDist = abs(st.x.sub(0.5)).mul(2.0).toVar();
    const edgeBlade = safePow(edgeDist, 3.2);
    const centerSpine = safePow(float(1).sub(edgeDist), 7.5);
    const troughDark = float(1).sub(edgeBlade).mul(float(1).sub(centerSpine)).mul(smoothstep(0.1, 0.88, st.y));

    const magma = smoothstep(0.26, 0.76, n.mul(0.65).add(nHi.mul(0.42)));
    const runeWave = sin(lp.y.mul(0.85).sub(uTk.time.mul(5.2)).add(abs(lp.x).mul(1.2)));
    const runeMask = smoothstep(0.84, 0.96, runeWave).mul(smoothstep(0.55, 0.85, nHi)).mul(float(1).sub(edgeBlade)).mul(0.85);
    // Thủy Mặc: giữ rãnh thân kiếm hắc ngọc sâu (`inkShade = 0,52`) để làm bật phù văn vàng kim cổ, sống kiếm & cạnh vát sắc lẹm thay vì cháy trắng bệt
    const inkShade = mix(float(0.52), float(1.0), uTk.darkMode);
    const innerBase = mix(vec3(uTk.inkShadow), vec3(uTk.deep).mul(facetShade.mul(0.56).add(0.46)), float(1).sub(troughDark.mul(0.84))).mul(inkShade);
    let col: N = mix(innerBase, vec3(uTk.flame).mul(1.05), clamp(magma.mul(mix(float(0.42), float(0.7), uTk.darkMode)).add(runeMask.mul(0.78)), 0, 1));
    const coreW = clamp(
      tipHeat.mul(mix(float(0.46), float(0.88), uTk.darkMode))
        .add(edgeBlade.mul(mix(float(0.62), float(0.9), uTk.darkMode)))
        .add(centerSpine.mul(mix(float(0.68), float(0.82), uTk.darkMode)))
        .add(runeMask.mul(mix(float(0.36), float(0.76), uTk.darkMode)))
        .add(fresnel.mul(mix(float(0.2), float(0.38), uTk.darkMode))),
      0,
      mix(float(0.82), float(0.96), uTk.darkMode),
    );
    const edgeHiCol = mix(mix(vec3(uTk.flame).mul(1.18), vec3(uTk.core), 0.55), vec3(uTk.core).mul(1.06), uTk.darkMode);
    col = mix(col, edgeHiCol, coreW);

    const crackN = texture(noiseTex, vec2(lp.x, lp.y).mul(0.25).add(vec2(0, uTk.time.mul(0.15)))).b;
    const cracks = smoothstep(float(0.76).sub(ov.mul(0.1)), 0.94, crackN);
    col = mix(col, vec3(uTk.core).mul(1.42), cracks.mul(ov).mul(0.72));

    const forgeFlash = float(1).sub(uTk.swordReveal).mul(0.85);
    const fwDiff = lp.y.sub(uTk.swordReveal.mul(42.0)).mul(0.18);
    const forgeWave = exp(fwDiff.mul(fwDiff).negate()).mul(invSmooth(1.0, 0.85, uTk.swordReveal));
    col = mix(col, vec3(uTk.core).mul(1.25), clamp(forgeFlash.mul(0.65).add(forgeWave.mul(0.85)), 0, 0.92));

    mat.colorNode = softCapHDR(col);
    mat.opacityNode = clamp(topDissolve.mul(0.99), 0, 1);
    mat.name = 'fx-thienkiem-sword-core';
    markBloom(mat, 0.54 * VFX_BLOOM_K);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return mesh;
  }

  // ---------- 5. swordBowMesh (swordLowerAura 0 + machCone 1 + outerBowShock 2) ----------

  private buildSwordBow(noiseTex: THREE.DataTexture): THREE.Mesh {
    const auraRings = MAIN_BLADE_RINGS.map((r) => ({ y: r.y === 0 ? -0.3 : r.y, w: r.w * 1.1, t: r.t * 1.2 }));
    const auraGeo = createIndexedProfileGeometry(auraRings);

    const bowSteps = 26;
    const bowPts: THREE.Vector2[] = [];
    const outerBowPts: THREE.Vector2[] = [];
    for (let i = 0; i <= bowSteps; i++) {
      const t = i / bowSteps;
      bowPts.push(new THREE.Vector2(0.55 + Math.pow(t, 0.54) * 36.2, -1.2 + Math.pow(t, 1.82) * 26.5));
      outerBowPts.push(new THREE.Vector2(1.6 + Math.pow(t, 0.5) * 40.8, -1.6 + Math.pow(t, 1.88) * 23));
    }
    const bowGeo = new THREE.LatheGeometry(bowPts, 48);
    const outerBowGeo = new THREE.LatheGeometry(outerBowPts, 48);

    const geo = mergeWithPart([
      { geo: auraGeo, part: 0 },
      { geo: bowGeo, part: 1 },
      { geo: outerBowGeo, part: 2 },
    ]);

    const mat = makeNormalMat(THREE.DoubleSide, false);
    const part = attribute('aPart', 'float') as N;
    const isBow = step(0.5, part);
    const isOuter = step(1.5, part);
    const lp = positionGeometry as N;
    const st = uv();

    // Vertex: part 0 (aura) rung theo overload; part 1 & 2 (machCone & outerBowShock) scale + dợn sóng + uốn mép chống đâm xuyên đất
    const ov = uTk.swordOverload;
    const auraPos = vec3(lp.x.add(sin(lp.y.mul(2.2).add(uTk.time.mul(22.0))).mul(0.035).mul(ov)), lp.y, lp.z.add(cos(lp.y.mul(2.0).sub(uTk.time.mul(19.0))).mul(0.035).mul(ov)));

    const bW = uTk.bowW.mul(mix(float(1), float(1.05), isOuter));
    const bH = uTk.bowH.mul(mix(float(1), float(0.96), isOuter));
    const wave1 = sin(st.x.mul(25.1327).add(uTk.time.mul(13.0))).mul(0.55).add(cos(st.x.mul(37.699).sub(uTk.time.mul(10.0))).mul(0.3));
    const wave2 = sin(st.x.mul(18.849).sub(uTk.time.mul(11.0))).mul(0.5);
    const wave = mix(wave1, wave2, isOuter);
    const xzScale = float(1).add(wave.mul(mix(smoothstep(0.15, 1.0, st.y).mul(0.022), st.y.mul(0.02), isOuter)));
    const bx0 = lp.x.mul(xzScale).mul(bW);
    const bz0 = lp.z.mul(xzScale).mul(bW);
    const by0 = lp.y.add(wave.mul(0.35).mul(smoothstep(0.25, 1.0, st.y)).mul(float(1).sub(isOuter))).mul(bH);

    // Chống đâm xuống dưới mặt đất: tính trong hệ tọa độ root (`rootY = by0 + swordY`)
    const floorThresh = mix(float(0.45), float(0.5), isOuter);
    const rawRootY = by0.add(uTk.swordY).toVar();
    const underV = max(float(0), floorThresh.sub(rawRootY)).toVar();
    const radLen = max(length(vec2(bx0, bz0)), 0.001);
    const pushOut = underV.mul(mix(float(1.25), float(1.35), isOuter));
    const bx = bx0.add(bx0.div(radLen).mul(pushOut));
    const bz = bz0.add(bz0.div(radLen).mul(pushOut));
    const lipCurl = mix(
      sin(st.x.mul(18.8495).add(uTk.time.mul(7.5))).mul(0.45).add(0.55),
      cos(st.x.mul(12.566).sub(uTk.time.mul(8.0))).mul(0.5).add(0.5),
      isOuter,
    );
    const rimLift = safePow(clamp(underV.mul(0.18), 0, 1), 1.32).mul(lipCurl.mul(2.3).add(2.5)).mul(smoothstep(0.15, 0.75, st.y));
    const by = select(rawRootY.lessThan(floorThresh), floorThresh.add(rimLift).sub(uTk.swordY), by0);
    const bowPos = vec3(bx, by, bz).mul(step(0.01, uTk.bowAlpha));
    mat.positionNode = mix(auraPos, bowPos, isBow);

    // Fragment: part 0 = swordLowerAura
    const rootYA = lp.y.add(uTk.swordY);
    const flowUvA = vec2(lp.x.mul(0.12), lp.y.mul(0.075).sub(uTk.time.mul(0.35)));
    const nA = texture(noiseTex, flowUvA).r;
    const nHiA = texture(noiseTex, flowUvA.mul(2.3).add(vec2(0, uTk.time.mul(-0.25)))).g;
    const fracAliveA = mix(float(1), step(uTk.swordFracture, clamp(rootYA.div(52.0), 0, 1).mul(0.66).add(nHiA.mul(0.34))), step(0.001, uTk.swordFracture));
    const fLoA = float(1).sub(uTk.swordSpawn.mul(1.28));
    const topDissA = invSmooth(52.2 + SKY_Y_OFFSET, 46.0 + SKY_Y_OFFSET, rootYA.add(nHiA.sub(0.5).mul(3.6))).mul(smoothstep(fLoA, fLoA.add(0.28), nA.mul(0.65).add(0.45))).mul(uTk.swordSpawn).mul(fracAliveA);
    const ndv = abs(normalView.z).toVar();
    const fresA = safePow(float(1).sub(ndv), 2.5);
    const edgeA = safePow(abs(st.x.sub(0.5)).mul(2.0), 3.2);
    const tipA = invSmooth(11.5, 0.0, lp.y);
    const colA = mix(vec3(uTk.flame), mix(vec3(uTk.flame).mul(1.2), vec3(uTk.core).mul(1.15), uTk.darkMode), clamp(tipA.mul(0.75).add(edgeA.mul(0.8)).add(fresA.mul(0.4)), 0, 1));
    const aA = clamp(fresA.mul(0.65).add(edgeA.mul(0.42)).add(tipA.mul(0.22)).mul(mix(float(0.22), float(0.3), uTk.darkMode)).mul(uTk.swordDropDim).mul(topDissA), 0, 0.42);

    // Fragment: part 1 = machCone (viền mực đen răng cưa + 6 gân mực + vệt tốc độ fwidth AA + tia plasma)
    const rawRootYF = lp.y.mul(bH).add(uTk.swordY);
    const gSquash = clamp(max(float(0), floorThresh.sub(rawRootYF)).mul(0.16), 0, 1).toVar();
    const faceMult1 = select(frontFacing, float(1), float(0.18));
    const rim1 = safePow(float(1).sub(ndv), 1.25);
    const st1 = texture(noiseTex, vec2(st.x.mul(16.0), st.y.mul(0.55).sub(uTk.time.mul(3.2)))).r;
    const st2 = texture(noiseTex, vec2(st.x.mul(30.0).add(0.37), st.y.mul(0.95).sub(uTk.time.mul(4.8)))).g;
    const st3 = texture(noiseTex, vec2(st.x.mul(7.0).sub(0.21), st.y.mul(1.4).sub(uTk.time.mul(2.4)))).b;
    const vertStreaks = st1.mul(0.5).add(st2.mul(0.38)).add(st3.mul(0.28)).toVar();
    const gErode = uTk.bowImpact.mul(0.62).add(gSquash.mul(0.3)).toVar();
    const touchFade = invSmooth(0.38, 0.04, gSquash).mul(float(1).sub(uTk.bowImpact)).toVar();
    const wy = st.y.add(st3.sub(0.5).mul(0.08)).add(st1.sub(0.5).mul(0.04)).toVar();
    const leadEdgeInk = smoothstep(0.015, 0.045, wy).mul(invSmooth(0.115, 0.065, wy)).mul(touchFade);
    const veinWarp = texture(noiseTex, vec2(st.x.mul(8.0), st.y.mul(4.2).sub(uTk.time.mul(3.0)))).r.sub(0.5).mul(0.24)
      .add(texture(noiseTex, vec2(st.x.mul(18.0), st.y.mul(8.5).sub(uTk.time.mul(5.2)))).g.sub(0.5).mul(0.11));
    const veinPhase = abs(fract(st.x.mul(6.0).add(veinWarp)).sub(0.5)).mul(2.0).toVar();
    const veinThick = float(0.065).add(float(1).sub(st.y).mul(0.035)).mul(mix(float(1.24), float(1.0), uTk.darkMode)).toVar();
    const jaggedVeins = invSmooth(veinThick, veinThick.mul(0.45), veinPhase).mul(smoothstep(0.03, 0.14, st.y)).mul(invSmooth(0.98, 0.76, st.y)).mul(touchFade);

    // Screen-space AA hairline speed lines (`aaFineSpeedLines`)
    const xScaled = st.x.mul(82.0).toVar();
    const id = floor(xScaled);
    const fx = fract(xScaled).sub(0.5);
    const h1 = fract(sin(id.mul(12.9898).add(30.34)).mul(43758.5453)).toVar();
    const h2 = fract(sin(id.mul(22.47).add(11.4)).mul(43758.5453)).toVar();
    const yFlow = fract(st.y.mul(h2.mul(0.55).add(0.82)).sub(uTk.time.mul(h2.mul(1.1).add(2.8))).add(h1.mul(5.0)));
    const yTaper = smoothstep(0.0, 0.18, yFlow).mul(invSmooth(1.0, 0.68, yFlow));
    const halfW = float(0.08).mul(h2.mul(0.55).add(0.58)).mul(yTaper);
    const fw = max(fwidth(xScaled), 0.015);
    const aaW = max(halfW, fw.mul(0.72));
    const cov = clamp(halfW.div(fw), 0, 1);
    const slZone = smoothstep(0.18, 0.3, st.y).mul(invSmooth(0.98, 0.76, st.y));
    const fineBlack = invSmooth(aaW.add(fw), aaW.sub(fw), abs(fx)).mul(cov).mul(yTaper).mul(step(0.58, h1)).mul(slZone).mul(touchFade);
    const allInk = clamp(max(max(leadEdgeInk.mul(0.95), jaggedVeins.mul(0.92)), fineBlack.mul(0.85)), 0, 1).toVar();

    const bodyFade = smoothstep(0.03, 0.12, wy).mul(invSmooth(0.98, 0.56, wy.add(st3.sub(0.5).mul(0.22))));
    const bodyMask = smoothstep(gErode.mul(0.55).add(0.24), gErode.mul(0.55).add(0.48), vertStreaks.add(float(1).sub(wy).mul(0.28)).add(rim1.mul(0.18))).mul(bodyFade);
    const totalMask1 = max(bodyMask.mul(0.88), allInk.mul(0.96));
    const flareHot = clamp(safePow(vertStreaks, 1.45).mul(1.35).mul(smoothstep(0.1, 0.42, wy)).add(rim1.mul(0.25)), 0, 1);
    let col1: N = mix(vec3(uTk.inkShadow), vec3(uTk.deep).mul(1.35), smoothstep(0.08, 0.34, vertStreaks.add(wy.mul(0.35))));
    col1 = mix(col1, vec3(uTk.flame).mul(1.28), smoothstep(0.36, 0.62, vertStreaks.add(flareHot.mul(0.42))));
    col1 = mix(col1, vec3(uTk.core).mul(1.22), smoothstep(0.66, 0.88, flareHot.add(safePow(st1.mul(st2), 0.8).mul(0.55))));
    const boltEdge = smoothstep(veinThick.mul(0.9), veinThick.mul(2.1), veinPhase).mul(invSmooth(veinThick.mul(3.4), veinThick.mul(2.1), veinPhase));
    const boltSpark = boltEdge.mul(smoothstep(0.55, 0.82, st2)).mul(smoothstep(0.08, 0.25, st.y)).mul(touchFade);
    col1 = col1.add(vec3(uTk.core).mul(boltSpark.mul(0.85)));
    col1 = mix(col1.mul(1.12), INK_DARK, clamp(allInk.mul(0.97), 0, 1));
    const a1 = clamp(totalMask1.mul(faceMult1), 0, 0.95).mul(uTk.bowAlpha);

    // Fragment: part 2 = outerBowShock (FrontSide only)
    const flank2 = safePow(float(1).sub(ndv), 1.35).mul(smoothstep(0.04, 0.42, ndv)).mul(1.65);
    const ost1 = texture(noiseTex, vec2(st.x.mul(14.0).add(0.17), st.y.mul(0.65).sub(uTk.time.mul(3.6)))).r;
    const ost2 = texture(noiseTex, vec2(st.x.mul(24.0).sub(0.23), st.y.mul(1.2).sub(uTk.time.mul(5.0)))).g;
    const oStreaks = ost1.mul(0.6).add(ost2.mul(0.4)).toVar();
    const oErode = uTk.bowImpact.mul(0.58).add(gSquash.mul(0.28));
    const oBand = smoothstep(0.06, 0.22, st.y).mul(invSmooth(0.96, 0.48, st.y.add(ost1.sub(0.5).mul(0.26))));
    const oVeil = smoothstep(oErode.mul(0.45).add(0.36), oErode.mul(0.45).add(0.64), oStreaks.add(flank2.mul(0.35))).mul(oBand);
    let col2: N = mix(vec3(uTk.deep).mul(1.15), vec3(uTk.flame).mul(1.22), smoothstep(0.35, 0.72, oStreaks));
    col2 = mix(col2, vec3(uTk.core).mul(1.08), smoothstep(0.74, 0.94, oStreaks).mul(0.65));
    const a2 = oVeil.mul(flank2.mul(0.36).add(0.34)).mul(uTk.bowAlpha).mul(select(frontFacing, float(1), float(0)));

    const bowCol = mix(col1, col2, isOuter);
    const bowA = mix(a1, a2, isOuter);
    mat.colorNode = softCapHDR(mix(colA, bowCol, isBow));
    mat.opacityNode = clamp(mix(aA, bowA, isBow), 0, 1);
    mat.name = 'fx-thienkiem-sword-bow';
    markBloom(mat, 0.46 * VFX_BLOOM_K);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    return mesh;
  }

  // ---------- 6. fissuresMesh (124m 3-tier Voronoi + view parallax + arcane rings + cooling crust + noise dissolve) ----------

  private buildFissures(noiseTex: THREE.DataTexture, voroTex: THREE.DataTexture): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(124, 124);
    geo.rotateX(-Math.PI / 2);

    const mat = makeNormalMat(THREE.DoubleSide, false);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -4;
    mat.polygonOffsetUnits = -4;

    const st = uv();
    const p = st.sub(0.5).mul(2).toVar();
    const r = length(p).toVar();
    const spread = uTk.fissureSpread;
    const heat = uTk.fissureHeat;
    const cool = uTk.fissureCool;
    const diss = uTk.fissureDissolve;
    const inSpread = step(r, spread.add(0.08)).mul(step(0.005, heat));

    // Camera view parallax on XZ ground plane for 3D abyssal canyon depth
    const V = normalize(cameraPosition.sub(positionWorld));
    const parDir = vec2(V.x, V.z).div(max(V.y, 0.28)).toVar();

    const ang = atan(p.y, p.x);
    const warp = texture(noiseTex, p.mul(0.65).add(0.5)).rg.sub(0.5).mul(0.28).toVar();
    const wp = p.add(warp).toVar();

    // Tier 1: radial tectonic rifts + coarse Voronoi (period 4 in R)
    const radSpokes = abs(sin(ang.add(warp.x.mul(1.45)).mul(4.5)));
    const v1 = texture(voroTex, wp.mul(4.2 / 4.0)).r;
    const radialCut = invSmooth(float(0.145).mul(float(1).sub(r.mul(0.42))), 0.0, radSpokes);
    const voroCut1 = invSmooth(float(0.095).mul(float(1).sub(r.mul(0.35))), 0.0, v1);
    const fade1 = invSmooth(spread.mul(0.96), spread.mul(0.35), r);
    const c1 = clamp(max(radialCut.mul(0.95), voroCut1.mul(0.92)).mul(fade1), 0, 1).toVar();

    // Tier 2: branching secondary Voronoi veins (period 9 in G)
    const v2 = texture(voroTex, wp.mul(9.5 / 9.0).add(vec2(0.41, 0.21))).g;
    const fade2 = invSmooth(spread, spread.mul(0.42), r);
    const c2 = invSmooth(0.072, 0.0, v2).mul(fade2).toVar();

    // Tier 3: fine spiderweb micro-fractures (period 16 in B)
    const v3 = texture(voroTex, wp.mul(18.0 / 16.0).add(vec2(-0.15, 0.32))).b;
    const fade3 = invSmooth(spread.mul(0.82), spread.mul(0.25), r);
    const c3 = invSmooth(0.052, 0.0, v3).mul(fade3).toVar();

    // Recessed parallax layers (p1, p2)
    const p1 = p.sub(parDir.mul(0.022));
    const p2 = p.sub(parDir.mul(0.048));
    const w1 = texture(noiseTex, p1.mul(0.65).add(0.5)).rg.sub(0.5).mul(0.28);
    const w2 = texture(noiseTex, p2.mul(0.65).add(0.5)).rg.sub(0.5).mul(0.28);
    const f1 = invSmooth(spread.mul(0.96), spread.mul(0.35), length(p1));
    const f2 = invSmooth(spread.mul(0.96), spread.mul(0.35), length(p2));
    const d1a = invSmooth(0.095, 0.0, texture(voroTex, p1.add(w1).mul(4.2 / 4.0)).r).mul(f1).toVar();
    const d2a = invSmooth(0.095, 0.0, texture(voroTex, p2.add(w2).mul(4.2 / 4.0)).r).mul(f2).toVar();

    // Scorched basalt outer lip
    const lip1 = smoothstep(0.02, 0.26, c1).mul(invSmooth(0.85, 0.45, c1));
    const lip2 = smoothstep(0.04, 0.3, c2).mul(invSmooth(0.9, 0.55, c2));
    const scorchField = exp(r.mul(r).mul(-3.8)).mul(invSmooth(spread.mul(0.98), spread.mul(0.35), r));

    // Flowing magma texture
    const flow1 = texture(noiseTex, p.mul(2.4).add(vec2(uTk.time.mul(0.14), uTk.time.mul(-0.18)))).r;
    const flow2 = texture(noiseTex, p.mul(5.2).sub(vec2(uTk.time.mul(0.22), uTk.time.mul(0.16)))).g;
    const magmaFlow = flow1.mul(0.6).add(flow2.mul(0.45)).toVar();

    // Burned concentric arcane impact rings
    const runeRing1 = invSmooth(0.028, 0.0, abs(r.sub(spread.mul(0.46)))).mul(smoothstep(0.32, 0.65, sin(ang.mul(16.0).add(flow1.mul(2.2)))));
    const runeRing2 = invSmooth(0.018, 0.0, abs(r.sub(spread.mul(0.72)))).mul(smoothstep(0.42, 0.75, cos(ang.mul(24.0).sub(flow2.mul(2.0)))));
    const arcaneBurn = runeRing1.mul(0.85).add(runeRing2.mul(0.65)).mul(float(1).sub(cool.mul(0.45)));

    const abyssFloor = clamp(d2a.mul(0.95).add(d1a.mul(0.55)), 0, 1);
    const lavaMask = clamp(max(max(c1, c2.mul(0.85)), max(c3.mul(0.68), arcaneBurn.mul(0.75))), 0, 1);
    const craterCore = exp(r.mul(r).mul(-11.0)).mul(magmaFlow.mul(0.35).add(0.72)).mul(float(1).sub(cool.mul(0.72)));
    const hotGlow = clamp(lavaMask.add(craterCore.mul(0.88)), 0, 1).toVar();

    // Procedural noise dissolve at finale end
    const dissolveNoise = magmaFlow.mul(0.72).add(float(1).sub(clamp(r.div(max(spread, 0.05)), 0, 1)).mul(0.36)).toVar();
    const dCut = diss.mul(1.18).sub(0.08).toVar();
    const keepMask = smoothstep(dCut, dCut.add(0.14), dissolveNoise).mul(step(diss, 0.99));

    const charAlpha = clamp(scorchField.mul(0.62).add(lip1.mul(0.82)).add(lip2.mul(0.48)), 0, 0.88);
    const finalAlpha = clamp(max(charAlpha.mul(heat.mul(0.35).add(0.65)), hotGlow.mul(clamp(heat.mul(1.25), 0, 1))), 0, 0.98).mul(keepMask).mul(inSpread);

    // Cooling crust color ramp
    const basaltBlack = vec3(uTk.inkShadow);
    const whiteGold = mix(vec3(uTk.flame).mul(1.25), vec3(uTk.core).mul(1.32), float(1).sub(cool.mul(0.55)));
    const wallHeat = clamp(hotGlow.mul(magmaFlow.mul(0.44).add(0.76)), 0, 1).toVar();
    let col: N = mix(basaltBlack, vec3(uTk.deep).mul(1.48), smoothstep(0.1, 0.38, wallHeat));
    col = mix(col, vec3(uTk.flame).mul(1.38), smoothstep(0.36, 0.68, wallHeat.add(d1a.mul(0.28))));
    const crustBreak = mix(float(1), smoothstep(0.28, 0.76, magmaFlow), cool.mul(0.85));
    col = mix(col, whiteGold, smoothstep(0.66, 0.94, wallHeat.mul(0.72).add(abyssFloor.mul(0.52).mul(magmaFlow)).add(craterCore.mul(0.48).mul(crustBreak))));
    const dissolveRim = invSmooth(0.16, 0.0, dissolveNoise.sub(dCut)).mul(smoothstep(0.05, 0.25, diss));
    col = mix(col, vec3(uTk.flame).mul(1.35).add(vec3(uTk.core).mul(0.4)), dissolveRim.mul(0.8));

    mat.colorNode = softCapHDR(col.mul(heat.mul(0.34).add(0.9)));
    mat.opacityNode = clamp(finalAlpha, 0, 1);
    mat.name = 'fx-thienkiem-fissures';
    markBloom(mat, 0.48 * VFX_BLOOM_K);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.06;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 3;
    return mesh;
  }

  // ---------- 7. shockRingsMesh (4 shockwave rings kind=0 + 24 ground wind1 gust arcs kind=1) ----------

  private buildShockRings(noiseTex: THREE.DataTexture, attr: THREE.InstancedBufferAttribute): THREE.InstancedMesh {
    const src = new THREE.RingGeometry(0.68, 1.0, 56, 1);
    src.rotateX(-Math.PI / 2);
    const geo = instGeo(src);
    src.dispose();

    const mat = makePremulMat(THREE.DoubleSide);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -4;
    mat.polygonOffsetUnits = -4;

    const f = instancedBufferAttribute(attr) as N; // x=kind(0=shockRing,1=wind1), y=alpha
    const isWind = step(0.5, f.x);
    const lp = positionGeometry as N;
    const r = length(vec2(lp.x, lp.z)).toVar();

    // kind 0: shockwave ring
    const t0 = clamp(r.sub(0.68).div(0.32), 0, 1);
    const dir = vec2(lp.x, lp.z).div(max(r, 0.001));
    const n1 = texture(noiseTex, dir.mul(1.15).add(vec2(uTk.time.mul(0.22), uTk.time.mul(-0.16)))).r;
    const n2 = texture(noiseTex, dir.mul(2.6).sub(vec2(uTk.time.mul(0.42), uTk.time.mul(0.42)))).g;
    const rPert = clamp(t0.add(n1.sub(0.5).mul(0.26)), 0, 1).toVar();
    const sharpFront = smoothstep(0.08, 0.72, rPert).mul(invSmooth(1.0, 0.78, rPert));
    const tornTrail = smoothstep(0.24, 0.84, n2.add(rPert.mul(0.38)));
    const col0 = mix(vec3(uTk.flame), vec3(uTk.core), safePow(rPert, 1.8).mul(0.75)).mul(1.12);
    const a0 = sharpFront.mul(tornTrail).mul(f.y);

    // kind 1: wind1 ground gust arc (r in 0.76..1.0, ang in -0.52..0.52)
    const rad1 = clamp(r.sub(0.76).div(0.24), 0, 1).toVar();
    const ang1 = atan(lp.z, lp.x);
    const angFade = safePow(max(float(1).sub(abs(ang1).div(0.52)), 0), 1.4).mul(step(0.76, r));
    const wn = texture(noiseTex, vec2(ang1.mul(3.5), rad1.mul(1.4).sub(uTk.time.mul(1.6)))).g;
    const leadEdge = smoothstep(0.55, 0.88, rad1).mul(invSmooth(1.0, 0.88, rad1));
    const trail1 = smoothstep(0.05, 0.65, rad1).mul(wn.mul(0.75).add(0.45));
    const m1 = smoothstep(0.16, 0.34, leadEdge.mul(1.3).add(trail1.mul(0.65)).mul(angFade));
    const wakeCol = mix(vec3(uTk.deep).mul(0.65), vec3(0.55, 0.5, 0.56), uTk.darkMode);
    const edgeCol = mix(vec3(uTk.core), mix(vec3(uTk.core), vec3(uTk.flame), 0.3), 0.45);
    const col1 = mix(wakeCol, edgeCol, smoothstep(0.35, 0.85, rad1));
    const a1 = m1.mul(f.y).mul(0.8);

    const rawCol = mix(col0, col1, isWind);
    const rawA = mix(a0, a1, isWind).toVar();
    // Wind gusts dùng alpha bình thường (premul opacity = rawA); shockwave dùng lai mực nền + lõi sáng HDR
    const op = mix(rawA.mul(mix(float(0.72), float(0.28), uTk.darkMode)), rawA, isWind);
    const outCol = INK_DARK.mul(op.mul(0.28).mul(float(1).sub(isWind))).add(rawCol.mul(rawA));

    mat.colorNode = softCapHDR(outCol);
    mat.opacityNode = clamp(op, 0, 1);
    mat.name = 'fx-thienkiem-shock-rings';
    markBloom(mat, 0.44 * VFX_BLOOM_K);

    const mesh = new THREE.InstancedMesh(geo, mat, SHOCK_RINGS_CAP);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 4;
    for (let i = 0; i < SHOCK_RINGS_CAP; i++) mesh.setMatrixAt(i, _zeroMat);
    return mesh;
  }

  // ---------- 8. rocksSpikesMesh (opaque basalt/obsidian: 56 slabs + 84 debris + 48 spikes + 44 orbitRocks + 24 craterWall) ----------

  private buildRocksSpikes(attr: THREE.InstancedBufferAttribute): THREE.InstancedMesh {
    const src = createJaggedRockGeo();
    const geo = instGeo(src);
    src.dispose();

    const mat = makeOpaqueMat(THREE.DoubleSide);
    const f = instancedBufferAttribute(attr) as N; // x=kind(0=slab,1=debris,2=spike,3=orbitRock,4=craterWall)
    const lp = positionGeometry as N;
    const st = uv();
    const nw = normalize(normalWorld);

    const k1 = step(0.5, f.x);
    const k2 = step(1.5, f.x);
    const k3 = step(2.5, f.x);

    // kind 0: tectonic slab (underGlow + rimGlow)
    const under0 = clamp(invSmooth(0.1, -0.18, lp.y), 0, 1);
    const rim0 = clamp(float(1).sub(abs(nw.y)), 0, 1).mul(0.65);
    const col0 = vec3(uTk.inkShadow).add(vec3(uTk.deep).mul(under0.mul(0.85).add(rim0.mul(0.55))).mul(uTk.rockHeat)).add(vec3(uTk.flame).mul(safePow(under0, 1.8)).mul(0.95).mul(uTk.rockHeat));

    // kind 1: ballistic debris (charred dark rock + hot emissive rim)
    const rim1 = clamp(float(0.6).sub(nw.y.mul(0.45)), 0, 1);
    const col1 = vec3(uTk.inkShadow).mul(1.25).add(vec3(uTk.deep).mul(0.55)).add(vec3(uTk.flame).mul(rim1.mul(0.9)));

    // kind 2 & 4: obsidian crater crown spikes & crater wall (jet-black obsidian + razor-thin ground seam glow)
    const baseGlow = safePow(invSmooth(0.18, 0.0, st.y), 2.5);
    const col2 = vec3(uTk.inkShadow).add(vec3(uTk.deep).mul(baseGlow).mul(0.55)).add(vec3(uTk.flame).mul(safePow(baseGlow, 2.2)).mul(0.5));

    // kind 3: orbiting levitating rocks
    const rim3 = clamp(float(0.5).sub(nw.y.mul(0.5)), 0, 1);
    const col3 = vec3(uTk.inkShadow).mul(1.2).add(vec3(uTk.deep).mul(rim3).mul(0.65)).add(vec3(uTk.flame).mul(safePow(rim3, 2.2)).mul(0.55));

    const c01 = mix(col0, col1, k1);
    const c012 = mix(c01, col2, k2);
    // kind 3 = orbitRock, kind 4 = craterWall (dùng lại col2)
    const k4 = step(3.5, f.x);
    const finalCol = mix(mix(c012, col3, k3), col2, k4);

    mat.colorNode = softCapHDR(finalCol);
    mat.name = 'fx-thienkiem-rocks-spikes';
    markBloom(mat, 0.34 * VFX_BLOOM_K);

    const mesh = new THREE.InstancedMesh(geo, mat, ROCKS_CAP);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 2;
    for (let i = 0; i < ROCKS_CAP; i++) mesh.setMatrixAt(i, _zeroMat);
    return mesh;
  }

  // ---------- 9. pillarMesh (impactDome 0 + impactPillar 1 + finaleInnerBeam 2 + finaleOuterColumn 3 + baseLavaCollar 4 + wind2Funnel 5) ----------

  private buildPillar(noiseTex: THREE.DataTexture): THREE.Mesh {
    const domeGeo = new THREE.CylinderGeometry(11.5, 5.2, 6.2, 32, 8, true);
    domeGeo.translate(0, 3.1, 0);
    const impPilGeo = new THREE.CylinderGeometry(4.2, 6.4, 17.5, 24, 12, true);
    impPilGeo.translate(0, 8.75, 0);
    const innerGeo = new THREE.CylinderGeometry(2.1, 3.2, 68, 28, 18, true);
    innerGeo.translate(0, 34, 0);
    const outerGeo = new THREE.CylinderGeometry(5.8, 8.8, 68, 40, 22, true);
    outerGeo.translate(0, 34, 0);
    const collarGeo = new THREE.TorusGeometry(8.8, 2.2, 14, 48);
    collarGeo.rotateX(Math.PI / 2);
    const funnelGeo = new THREE.CylinderGeometry(19, 10.6, 26, 36, 12, true);
    funnelGeo.translate(0, 13, 0);

    const geo = mergeWithPart([
      { geo: domeGeo, part: 0 },
      { geo: impPilGeo, part: 1 },
      { geo: innerGeo, part: 2 },
      { geo: outerGeo, part: 3 },
      { geo: collarGeo, part: 4 },
      { geo: funnelGeo, part: 5 },
    ]);

    const mat = makePremulMat(THREE.DoubleSide);
    const part = attribute('aPart', 'float') as N;
    const p1 = step(0.5, part);
    const p2 = step(1.5, part);
    const p3 = step(2.5, part);
    const p4 = step(3.5, part);
    const p5 = step(4.5, part);
    const lp = positionGeometry as N;
    const st = uv();

    // Vertex displacement & scaling per part (collapse inactive parts to 0)
    const impVis = step(0.01, uTk.impAlpha);
    const finVis = step(0.01, uTk.finAlpha).mul(step(uTk.finErode, 0.97));
    const w2Vis = step(0.01, uTk.wind2Alpha);

    // Part 0 & 1: impactDome / impactPillar
    const impDisp = sin(lp.y.mul(0.8).sub(uTk.time.mul(5.5))).mul(cos(lp.x.mul(0.45).add(lp.z.mul(0.45)))).mul(0.45);
    const impXZ = mix(uTk.impDomeXZ, uTk.impPilXZ, p1);
    const impY = mix(uTk.impDomeY, uTk.impPilY, p1);
    const posImp = vec3(lp.x.mul(float(1).add(impDisp.mul(0.08))).mul(impXZ), lp.y.mul(impY), lp.z.mul(float(1).add(impDisp.mul(0.08))).mul(impXZ)).mul(impVis);

    // Part 2: finaleInnerBeam (serpentine sway)
    const swayX = sin(st.y.mul(9.0).sub(uTk.time.mul(9.5))).mul(0.72);
    const swayZ = cos(st.y.mul(8.2).sub(uTk.time.mul(8.8))).mul(0.72);
    const posInner = vec3(lp.x.add(swayX).mul(uTk.finW), lp.y.mul(uTk.finH), lp.z.add(swayZ).mul(uTk.finW)).mul(finVis);

    // Part 3: finaleOuterColumn (radial swell)
    const swell = sin(st.y.mul(8.0).sub(uTk.time.mul(11.0))).mul(0.42).add(cos(st.x.mul(18.84).sub(uTk.time.mul(7.5))).mul(0.28));
    const swSc = float(1).add(swell.mul(0.055));
    const posOuter = vec3(lp.x.mul(swSc).mul(uTk.finW), lp.y.mul(uTk.finH), lp.z.mul(swSc).mul(uTk.finW)).mul(finVis);

    // Part 4: baseLavaCollar
    const colY = max(float(0.05), lp.y.add(1.2).add(sin(st.x.mul(37.68).sub(uTk.time.mul(10.0))).mul(0.35)));
    const posCollar = vec3(lp.x.mul(uTk.finW).mul(0.98), colY.mul(uTk.finW.mul(0.22).add(0.85)), lp.z.mul(uTk.finW).mul(0.98)).mul(finVis);

    // Part 5: wind2Funnel (bell flare + flutter)
    const bell = safePow(st.y, 1.3);
    const flutter = sin(st.x.mul(25.13).add(uTk.time.mul(14.0))).mul(0.55).mul(bell);
    const fSc = float(1).add(bell.mul(0.14)).add(flutter.mul(0.035));
    const posFunnel = vec3(lp.x.mul(fSc).mul(uTk.wind2W), lp.y.mul(uTk.wind2H), lp.z.mul(fSc).mul(uTk.wind2W)).mul(w2Vis);

    let finalPos: N = posImp;
    finalPos = mix(finalPos, posInner, p2);
    finalPos = mix(finalPos, posOuter, p3);
    finalPos = mix(finalPos, posCollar, p4);
    finalPos = mix(finalPos, posFunnel, p5);
    mat.positionNode = finalPos;

    // Fragment per part
    const ndvAbs = abs(normalView.z).toVar();
    const ndvPos = max(normalView.z, 0).toVar();
    const isFront = select(frontFacing, float(1), float(0));

    // Part 0 & 1: impactDome / impactPillar
    const impDet = texture(noiseTex, vec2(st.x.mul(3.0), st.y.mul(1.8).sub(uTk.time.mul(0.85)))).g;
    const impTop = invSmooth(1.0, 0.3, st.y);
    const impBase = smoothstep(0.0, 0.14, st.y);
    const impCut = smoothstep(0.24, 0.56, impDet.mul(0.88).add(0.22).mul(impTop).mul(impBase));
    const impFres = safePow(float(1).sub(ndvAbs), 1.9);
    const impHeat = clamp(impDet.mul(1.15).add(0.18).sub(impFres.mul(0.38)), 0, 1);
    let colImp: N = mix(vec3(uTk.inkShadow), vec3(uTk.deep).mul(1.25), smoothstep(0.12, 0.42, impHeat));
    colImp = mix(colImp, vec3(uTk.flame).mul(1.08), smoothstep(0.4, 0.68, impHeat));
    colImp = mix(colImp, vec3(uTk.core), smoothstep(0.72, 0.96, impHeat));
    colImp = colImp.add(vec3(uTk.flame).mul(impFres).mul(0.5));
    const aImp = impCut.mul(uTk.impAlpha).mul(mix(float(0.72), float(0.66), p1));

    // Part 2: finaleInnerBeam (FrontSide only, pure noise silhouette dissolve)
    const in1 = texture(noiseTex, vec2(st.x.mul(2.4).add(st.y.mul(0.15)), st.y.mul(1.4).sub(uTk.time.mul(1.75)))).r;
    const in2 = texture(noiseTex, vec2(st.x.mul(5.0).sub(st.y.mul(0.12)), st.y.mul(2.8).sub(uTk.time.mul(2.5)))).g;
    const coreShape = ndvPos.mul(0.26).add(in1.mul(0.62)).add(in2.mul(0.36)).toVar();
    const cutIn = float(0.42).add(uTk.finErode.mul(0.96));
    const celIn = smoothstep(cutIn, cutIn.add(0.06), coreShape);
    const colIn = mix(vec3(uTk.flame).mul(1.15), vec3(uTk.core).mul(1.08), smoothstep(cutIn, cutIn.add(0.2), coreShape)).mul(1.08);
    const aIn = celIn.mul(smoothstep(0.0, 0.045, st.y)).mul(invSmooth(1.0, 0.86, st.y)).mul(uTk.finAlpha).mul(0.94).mul(isFront);

    // Part 3: finaleOuterColumn (3-band toon cel flame + ember dissolve rim + electric violet-white silhouette sparks, FrontSide only)
    const flowA = vec2(st.x.mul(2.5).add(st.y.mul(0.2)), st.y.mul(1.45).sub(uTk.time.mul(1.35)));
    const flowB = vec2(st.x.mul(4.8).sub(st.y.mul(0.16)), st.y.mul(2.7).sub(uTk.time.mul(2.15)));
    const on1 = texture(noiseTex, flowA).r;
    const on2 = texture(noiseTex, flowB).g;
    const oRidge = texture(noiseTex, flowB.mul(1.3)).b;
    const flameVal = on1.mul(0.58).add(on2.mul(0.48)).toVar();
    const cutOut = float(0.14).add(uTk.finErode.mul(0.96)).toVar();
    const maskOut = smoothstep(cutOut, cutOut.add(0.11), flameVal);
    const fresOut = safePow(float(1).sub(ndvPos), 2.1).toVar();
    const darkPocket = mix(vec3(uTk.inkShadow), vec3(uTk.deep).mul(1.25), smoothstep(0.15, 0.55, uTk.finErode));
    let colOut: N = mix(darkPocket, vec3(uTk.deep).mul(1.38), smoothstep(0.27, 0.32, flameVal));
    colOut = mix(colOut, vec3(uTk.flame).mul(1.18), smoothstep(0.43, 0.48, flameVal));
    colOut = mix(colOut, vec3(uTk.core).mul(1.08), smoothstep(0.7, 0.75, flameVal));
    const dissRimO = invSmooth(0.14, 0.0, flameVal.sub(cutOut)).mul(smoothstep(0.12, 0.35, uTk.finErode));
    colOut = mix(colOut, vec3(uTk.flame).mul(1.25).add(vec3(uTk.core).mul(0.45)), dissRimO.mul(0.85));
    colOut = colOut.add(vec3(uTk.flame).mul(fresOut).mul(0.9));
    const sparkEdge = smoothstep(0.8, 0.95, oRidge).mul(safePow(fresOut, 1.4));
    colOut = colOut.add(vec3(uTk.rimSpark).mul(sparkEdge).mul(1.15));
    const aOut = maskOut.mul(smoothstep(0.0, 0.04, st.y)).mul(invSmooth(1.0, 0.84, st.y)).mul(uTk.finAlpha).mul(0.9).mul(isFront);

    // Part 4: baseLavaCollar (additive-feel torus collar)
    const cn = texture(noiseTex, vec2(st.x.mul(5.0).sub(uTk.time.mul(0.7)), st.y.mul(2.0).sub(uTk.time.mul(1.1)))).g;
    const cutC = float(0.22).add(uTk.finErode.mul(0.8));
    const maskC = smoothstep(cutC, cutC.add(0.24), cn.mul(0.8).add(ndvAbs.mul(0.35)));
    let colCollar: N = mix(vec3(uTk.deep), vec3(uTk.flame), smoothstep(0.15, 0.65, cn));
    colCollar = mix(colCollar, vec3(uTk.core), smoothstep(0.68, 0.95, cn.mul(ndvAbs)));
    const aCollar = maskC.mul(uTk.finAlpha).mul(0.65);

    // Part 5: wind2Funnel (flank-only Fresnel cel wind shear lines)
    const flankW = clamp(safePow(float(1).sub(ndvAbs), 1.25).mul(smoothstep(0.05, 0.36, ndvAbs)).mul(1.45), 0, 1);
    const wn1 = texture(noiseTex, vec2(st.x.mul(6.0).add(st.y.mul(0.55)), st.y.mul(1.5).sub(uTk.time.mul(3.1)))).r;
    const wn2 = texture(noiseTex, vec2(st.x.mul(11.0).sub(st.y.mul(0.35)), st.y.mul(2.8).sub(uTk.time.mul(4.4)))).g;
    const wVert = smoothstep(0.16, 0.36, st.y).mul(invSmooth(1.0, 0.5, st.y));
    const celWind = smoothstep(0.6, 0.7, wn1.mul(0.58).add(wn2.mul(0.5))).mul(wVert).mul(flankW);
    const colWind = mix(vec3(0.92, 0.93, 0.98), mix(vec3(uTk.core), vec3(uTk.flame), 0.34), float(1).sub(st.y).mul(0.55));
    const aWind = celWind.mul(uTk.wind2Alpha).mul(0.38);

    let selCol: N = colImp;
    selCol = mix(selCol, colIn, p2);
    selCol = mix(selCol, colOut, p3);
    selCol = mix(selCol, colCollar, p4);
    selCol = mix(selCol, colWind, p5);

    let selA: N = aImp;
    selA = mix(selA, aIn, p2);
    selA = mix(selA, aOut, p3);
    selA = mix(selA, aCollar, p4);
    selA = mix(selA, aWind, p5);

    // Premul: baseLavaCollar (p4=1, p5=0) pha cộng sáng nhẹ hơn (opacity * 0.35), các lớp cel flame giữ alpha chuẩn
    const isCollar = p4.mul(float(1).sub(p5));
    mat.colorNode = softCapHDR(selCol.mul(selA));
    mat.opacityNode = clamp(selA.mul(mix(float(1), float(0.35), isCollar)), 0, 1);
    mat.name = 'fx-thienkiem-pillar';
    markBloom(mat, 0.5 * VFX_BLOOM_K);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 8;
    return mesh;
  }

  // ---------- 10. vortexWindMesh (4 orbiting vortex ribbons + 7 helical rising wind3 streams — ONLY 8.25..11.85s) ----------

  private buildVortexWind(noiseTex: THREE.DataTexture, attr: THREE.InstancedBufferAttribute): THREE.InstancedMesh {
    const src = new THREE.PlaneGeometry(1, 1, 36, 1);
    const geo = instGeo(src);
    src.dispose();

    const mat = makeNormalMat(THREE.DoubleSide, false);
    const f = instancedBufferAttribute(attr) as N; // x=kind(0=vortexRibbon,1=wind3), y=warm, z=alpha, w=shrink
    const isHelix = step(0.5, f.x);
    const st = uv();
    const u = st.x;
    const v = st.y.mul(2).sub(1); // -1..1

    // Parametric curve for vortexRibbon (kind 0)
    const a0 = u.mul(Math.PI * 1.38);
    const hh0 = safePow(max(sin(u.mul(Math.PI)), 0), 0.65).mul(0.5);
    const spiralY0 = u.sub(0.5).mul(0.52);
    const pos0 = vec3(cos(a0), spiralY0.add(v.mul(hh0)), sin(a0));

    // Parametric curve for wind3 helical stream (kind 1)
    const a1 = u.mul(Math.PI * 1.18);
    const hh1 = safePow(max(sin(u.mul(Math.PI)), 0), 0.72).mul(1.025);
    const cy1 = u.mul(18.0);
    const rC1 = float(1).add(u.mul(0.18));
    const pos1 = vec3(cos(a1).mul(rC1), cy1.add(v.mul(hh1)), sin(a1).mul(rC1));

    mat.positionNode = mix(pos0, pos1, isHelix);

    // Fragment: kind 0 (vortexRibbon)
    const n0 = texture(noiseTex, vec2(st.x.mul(3.5).sub(uTk.time.mul(0.9)), st.y.mul(1.5))).g;
    const sCut = f.w.mul(0.46);
    const endMask0 = smoothstep(sCut, sCut.add(0.1), st.x).mul(invSmooth(float(1).sub(sCut), float(1).sub(sCut).sub(0.1), st.x));
    const edgeCut0 = smoothstep(0.14, 0.24, sin(st.y.mul(Math.PI)).add(n0.sub(0.5).mul(0.32)));
    const m0 = endMask0.mul(edgeCut0);
    const baseW0 = mix(vec3(0.76, 0.8, 0.78), vec3(0.86, 0.84, 0.88), uTk.darkMode);
    const warmLit0 = mix(vec3(uTk.core), vec3(uTk.flame), 0.35);
    const col0 = mix(baseW0, warmLit0, clamp(f.y.add(float(1).sub(st.y).mul(0.55)), 0, 1));
    const aOut0 = m0.mul(f.z).mul(0.86);

    // Fragment: kind 1 (wind3 helix)
    const n1 = texture(noiseTex, vec2(st.x.mul(3.8).sub(uTk.time.mul(2.2)), st.y.mul(1.4))).g;
    const across1 = safePow(max(sin(st.y.mul(Math.PI)), 0), 1.2);
    const along1 = smoothstep(0.0, 0.22, st.x).mul(invSmooth(1.0, 0.62, st.x));
    const m1 = smoothstep(0.2, 0.34, across1.mul(along1).mul(n1.mul(0.65).add(0.65)));
    const col1 = mix(vec3(0.92, 0.91, 0.96), mix(vec3(uTk.core), vec3(uTk.flame), 0.28), float(1).sub(st.x).mul(0.5));
    const aOut1 = m1.mul(f.z).mul(0.74);

    mat.colorNode = softCapHDR(mix(col0, col1, isHelix));
    mat.opacityNode = clamp(mix(aOut0, aOut1, isHelix), 0, 1);
    mat.name = 'fx-thienkiem-vortex-wind';
    markBloom(mat, 0.38 * VFX_BLOOM_K);

    const mesh = new THREE.InstancedMesh(geo, mat, VORTEX_WIND_CAP);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 11;
    for (let i = 0; i < VORTEX_WIND_CAP; i++) mesh.setMatrixAt(i, _zeroMat);
    return mesh;
  }

  // ---------- 11. raysShardsMesh (14 godRays + 44 filaments + 44 geysers + 88 starbursts + 68 fractureShards) ----------

  private buildRaysShards(noiseTex: THREE.DataTexture, attr: THREE.InstancedBufferAttribute): THREE.InstancedMesh {
    const src = createCrossedCardGeo();
    const geo = instGeo(src);
    src.dispose();

    const mat = makePremulMat(THREE.DoubleSide);
    const f = instancedBufferAttribute(attr) as N; // x=kind(0..4), y=alpha, z=phase, w=extra
    const lp = positionGeometry as N;
    const st = uv();

    const k1 = step(0.5, f.x);
    const k2 = step(1.5, f.x);
    const k3 = step(2.5, f.x);
    const k4 = step(3.5, f.x);

    // Vertex shaping per kind
    // kind 0: godRay (width 2.6, y: 0..-44)
    const p0 = vec3(lp.x.mul(2.6), st.y.sub(1).mul(44.0), lp.z.mul(2.6));
    // kind 1: filament along +Z (len 6.2, tapered 0.08..0.32)
    const filW = mix(float(0.32), float(0.08), st.y);
    const p1 = vec3(lp.x.mul(filW), lp.z.mul(filW), st.y.sub(0.5).mul(6.2));
    // kind 2: fissure flame geyser (y: 0..1, width 1)
    const p2 = lp;
    // kind 3: starburst along +Z (len 7.6, tapered tip 0.24..0.02)
    const sbW = mix(float(0.24), float(0.02), st.y);
    const p3 = vec3(lp.x.mul(sbW), lp.z.mul(sbW), st.y.mul(7.6));
    // kind 4: fracture shard along Y (h 2.8, diamond taper)
    const shW = mix(float(0.72), float(0.04), st.y);
    const p4 = vec3(lp.x.mul(shW), st.y.sub(0.5).mul(2.8), lp.z.mul(shW));

    let vPos: N = p0;
    vPos = mix(vPos, p1, k1);
    vPos = mix(vPos, p2, k2);
    vPos = mix(vPos, p3, k3);
    vPos = mix(vPos, p4, k4);
    mat.positionNode = vPos;

    // Fragment per kind
    // kind 0: godRay
    const edge0 = safePow(max(sin(st.x.mul(Math.PI)), 0), 2.0);
    const vert0 = smoothstep(0.0, 0.65, st.y).mul(invSmooth(1.0, 0.85, st.y));
    const col0 = mix(vec3(uTk.flame), vec3(uTk.core), st.y.mul(0.6));
    const a0 = edge0.mul(vert0).mul(f.y).mul(0.36);

    // kind 1: converging filament
    const col1 = mix(vec3(uTk.flame), vec3(uTk.core), 0.48).mul(1.15);
    const a1 = safePow(max(sin(st.x.mul(Math.PI)), 0), 1.4).mul(sin(st.y.mul(Math.PI))).mul(f.y).mul(0.78);

    // kind 2: fissure flame geyser
    const gn1 = texture(noiseTex, vec2(st.x.mul(2.2).add(f.z), st.y.mul(1.4).sub(uTk.time.mul(2.6)))).r;
    const gn2 = texture(noiseTex, vec2(st.x.mul(4.5).sub(f.z), st.y.mul(2.8).sub(uTk.time.mul(3.8)))).g;
    const xShape = float(1).sub(abs(st.x.sub(0.5)).mul(2.0));
    const taper2 = safePow(max(xShape, 0), 1.35).mul(invSmooth(1.0, 0.15, st.y)).toVar();
    const m2 = smoothstep(0.28, 0.44, taper2.mul(gn1.mul(0.72).add(gn2.mul(0.35)).add(0.65))).mul(smoothstep(0.0, 0.14, st.y));
    let col2: N = mix(vec3(uTk.deep).mul(1.25), vec3(uTk.flame).mul(1.18), smoothstep(0.15, 0.55, taper2.add(gn1.mul(0.3))));
    col2 = mix(col2, vec3(uTk.core).mul(1.12), smoothstep(0.58, 0.9, taper2.mul(float(1).sub(st.y.mul(0.5)))));
    const a2 = m2.mul(f.y).mul(0.78);

    // kind 3: radial starburst ray
    const h2t = smoothstep(0.0, 0.75, st.y);
    const col3 = mix(vec3(uTk.flame), vec3(uTk.core), h2t).mul(1.18);
    const a3 = h2t.mul(f.y).mul(0.92);

    // kind 4: sword fracture shard
    const col4 = mix(vec3(uTk.core), vec3(uTk.flame), 0.35).mul(1.2);
    const a4 = float(0.92).mul(f.y);

    let selCol: N = col0;
    selCol = mix(selCol, col1, k1);
    selCol = mix(selCol, col2, k2);
    selCol = mix(selCol, col3, k3);
    selCol = mix(selCol, col4, k4);

    let selA: N = a0;
    selA = mix(selA, a1, k1);
    selA = mix(selA, a2, k2);
    selA = mix(selA, a3, k3);
    selA = mix(selA, a4, k4);

    // Premul: giữ tương phản trên sân giấy Thủy Mặc và rực sáng HDR trên phong cách tối
    const op = selA.mul(mix(float(0.62), float(0.18), uTk.darkMode));
    const outCol = INK_DARK.mul(op.mul(0.22)).add(selCol.mul(selA));

    mat.colorNode = softCapHDR(outCol);
    mat.opacityNode = clamp(op, 0, 1);
    mat.name = 'fx-thienkiem-rays-shards';
    markBloom(mat, 0.54 * VFX_BLOOM_K);

    const mesh = new THREE.InstancedMesh(geo, mat, RAYS_SHARDS_CAP);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 11;
    for (let i = 0; i < RAYS_SHARDS_CAP; i++) mesh.setMatrixAt(i, _zeroMat);
    return mesh;
  }

  // ---------- 12. embersMesh (280 spiral embers + 90 diamond feather embers + 1 swordTipHalo) ----------

  private buildEmbers(attr: THREE.InstancedBufferAttribute): THREE.InstancedMesh {
    const geo = instGeo(new THREE.PlaneGeometry(1, 1));
    const mat = makePremulMat(THREE.DoubleSide);
    const f = instancedBufferAttribute(attr) as N; // x=kind(0=ember,1=feather,2=tipHalo), y=heat/warm, z=alpha
    const k1 = step(0.5, f.x);
    const k2 = step(1.5, f.x);
    const p = uv().sub(0.5).mul(2);
    const d = length(p).toVar();

    // kind 0: spiral rising ember dot (exp core + halo)
    const eCore = exp(d.mul(d).mul(-7.0));
    const eHalo = exp(d.mul(d).mul(-2.12)).mul(0.58);
    const col0 = mix(vec3(uTk.flame), vec3(uTk.core), clamp(eCore.mul(0.92).add(f.y.mul(0.28)), 0, 1)).mul(1.35);
    const a0 = eCore.add(eHalo).mul(f.z).mul(step(d, 1.0));

    // kind 1: sleek diamond/feather ember
    const shape1 = invSmooth(1.0, 0.15, abs(p.x).mul(1.45).add(abs(p.y).mul(0.85)));
    const col1 = mix(vec3(uTk.flame).mul(1.25), vec3(uTk.core).mul(1.35), f.y.mul(0.6).add(shape1.mul(0.5)));
    const a1 = shape1.mul(f.z).mul(0.92).mul(step(0.05, shape1));

    // kind 2: swordTipHalo soft radial glow
    const haloG = exp(d.mul(d).mul(-3.2)).mul(step(d, 1.0));
    const col2 = mix(vec3(uTk.flame), vec3(uTk.core), exp(d.mul(d).mul(-9.5))).mul(1.1);
    const a2 = haloG.mul(f.z);

    const selCol = mix(mix(col0, col1, k1), col2, k2);
    const selA = mix(mix(a0, a1, k1), a2, k2).toVar();
    const op = selA.mul(mix(float(0.52), float(0.14), uTk.darkMode));
    const outCol = INK_DARK.mul(op.mul(0.2)).add(selCol.mul(selA));

    mat.colorNode = softCapHDR(outCol);
    mat.opacityNode = clamp(op, 0, 1);
    mat.name = 'fx-thienkiem-embers';
    markBloom(mat, 0.62 * VFX_BLOOM_K);

    const mesh = new THREE.InstancedMesh(geo, mat, EMBERS_CAP);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 13;
    for (let i = 0; i < EMBERS_CAP; i++) mesh.setMatrixAt(i, _zeroMat);
    return mesh;
  }

  // ---------- Điều khiển phát chiêu & cập nhật từng khung ----------

  play(tx: number, ty: number, tz: number): void {
    const gy = Math.max(ty, groundAt(tx, tz));
    this.ox = tx;
    this.oy = gy;
    this.oz = tz;
    this.group.position.set(tx, gy, tz);
    this.group.visible = true;
    this.rawTime = 0;
    this.active = true;
    this.applyFrame(0, null);
  }

  clear(): void {
    this.active = false;
    this.rawTime = 0;
    this.group.visible = false;
    this.skyCanopyMesh.visible = false;
    this.skyRiftRingsMesh.visible = false;
    this.cloudSmokeMesh.visible = false;
    this.swordGroup.visible = false;
    this.swordCoreMesh.visible = false;
    this.swordBowMesh.visible = false;
    this.fissuresMesh.visible = false;
    this.shockRingsMesh.visible = false;
    this.rocksSpikesMesh.visible = false;
    this.pillarMesh.visible = false;
    this.vortexWindMesh.visible = false;
    this.raysShardsMesh.visible = false;
    this.embersMesh.visible = false;
  }

  get isActive(): boolean {
    return this.active;
  }

  draws(): number {
    if (!this.active || !this.group.visible) return 0;
    let n = 0;
    if (this.skyCanopyMesh.visible) n++;
    if (this.skyRiftRingsMesh.visible) n++;
    if (this.cloudSmokeMesh.visible) n++;
    if (this.swordGroup.visible && this.swordCoreMesh.visible) n++;
    if (this.swordGroup.visible && this.swordBowMesh.visible) n++;
    if (this.fissuresMesh.visible) n++;
    if (this.shockRingsMesh.visible) n++;
    if (this.rocksSpikesMesh.visible) n++;
    if (this.pillarMesh.visible) n++;
    if (this.vortexWindMesh.visible) n++;
    if (this.raysShardsMesh.visible) n++;
    if (this.embersMesh.visible) n++;
    return n;
  }

  update(dt: number, cam?: THREE.Vector3): void {
    if (!this.active) return;
    this.rawTime += Math.max(0, dt) * TIME_SPEED;
    if (this.rawTime >= TK_RAW_DURATION) {
      this.clear();
      return;
    }
    this.applyFrame(this.rawTime, cam ?? null);
  }

  private syncInst(mesh: THREE.InstancedMesh, attr: THREE.InstancedBufferAttribute, count: number): void {
    (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
    mesh.visible = count > 0;
    if (count <= 0) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }

  private applyFrame(t: number, cam: THREE.Vector3 | null): void {
    uTk.time.value = t;

    // Camera-facing billboard quaternion trong hệ tọa độ cục bộ của this.group (0 cấp phát)
    let camYaw = 0;
    if (cam) {
      _camLocal.set((cam.x - this.ox) / WORLD_SCALE, (cam.y - this.oy) / WORLD_SCALE, (cam.z - this.oz) / WORLD_SCALE);
      camYaw = Math.atan2(_camLocal.x, _camLocal.z);
      _lookMat.lookAt(_camLocal, _centerVec, _upVec);
      _camQuat.setFromRotationMatrix(_lookMat);
    } else {
      _camQuat.identity();
    }

    // --- 1. Sky canopy (cloudDisc + skyCloudHalo) ---
    const gather = sstep(0, 2, t);
    const cloudLit = sstep(1.8, 3, t) * (1 - sstep(10.45, 12.15, t));
    const cloudFade = sstep(0, 0.55, t) * (1 - sstep(11.05, 12.45, t));
    const haloW1 = sstep(3.55, 3.95, t) * (1 - sstep(5.85, 6.55, t));
    const haloW2 = sstep(8.28, 8.57, t) * (1 - sstep(10.3, 11.7, t));
    const haloAlpha = Math.max(haloW1 * 0.85, haloW2);
    const haloExpand = haloW2 > haloW1 ? 0.98 + easeOutCubic(clamp01((t - 8.28) / 1.9)) * 0.98 : 0.5 + easeOutCubic(clamp01((t - 3.55) / 2.5)) * 0.5;
    uTk.gather.value = gather;
    uTk.cloudLit.value = cloudLit;
    uTk.cloudAlpha.value = cloudFade;
    uTk.haloAlpha.value = haloAlpha;
    uTk.haloExpand.value = haloExpand;
    this.skyCanopyMesh.visible = cloudFade > 0.01 || haloAlpha > 0.01;

    // --- 2. Sky rift & celestial rune rings (TẮT hoàn toàn sau 6.45 s) ---
    const riftInt = sstep(1.65, 2.65, t) * (1 - sstep(5.65, 6.45, t));
    const ringAlpha = sstep(1.85, 2.55, t) * (1 - sstep(5.25, 6, t));
    const ringScale = 0.55 + 0.45 * easeOutCubic(clamp01((t - 1.85) / 1.1));
    uTk.riftInt.value = riftInt;
    uTk.ringAlpha.value = ringAlpha;
    uTk.ringScale.value = ringScale;
    this.skyRiftRingsMesh.visible = riftInt > 0.01 || ringAlpha > 0.01;

    // --- 4 & 5. Giant Fire God Sword + Mach Bow Shock ---
    const fracture = clamp01((t - DETONATION) / 0.065);
    const swordVisible = t >= 1.95 && fracture < 1;
    this.swordGroup.visible = swordVisible;
    const swordStartY = 50.5 + SKY_Y_OFFSET;
    const swordHoverY = 26.5 + SKY_Y_OFFSET * 0.55;
    let swordY = t < 1.95 ? swordStartY : swordHoverY;
    let spawnAlpha = 0;
    let emergeProg = 0;
    let overloadProg = 0;
    let dropDim = 1;
    if (swordVisible) {
      spawnAlpha = sstep(1.95, 2.38, t);
      emergeProg = clamp01((t - 1.95) / 1.05);
      const formProg = sstep(2, 3, t);
      const diveProg = clamp01((t - 3.5) / 2.75);
      const embedProg = clamp01((t - 6.25) / 2);
      overloadProg = sstep(7.25, 8.25, t);
      dropDim = 1 - 0.34 * sstep(3.5, 4.05, t) * (1 - sstep(6.15, 6.6, t));
      if (t < 3) swordY = swordStartY + (swordHoverY - swordStartY) * easeOutCubic(emergeProg);
      else if (t < 3.5) swordY = swordHoverY;
      else if (t < 6.25) swordY = swordHoverY * (1 - (diveProg < 0.25 ? 2 * diveProg * diveProg : diveProg - 0.125) / 0.875);
      else {
        const uInv = 1 - embedProg;
        swordY = -11 * (1 - uInv * uInv);
      }
      this.swordGroup.position.set(0, swordY, 0);
      const scaleXZ = 0.68 + 0.32 * easeOutCubic(emergeProg);
      this.swordGroup.scale.set(scaleXZ, 1, scaleXZ);
      uTk.swordY.value = swordY;
      uTk.swordReveal.value = formProg;
      uTk.swordSpawn.value = spawnAlpha;
      uTk.swordOverload.value = overloadProg;
      uTk.swordFracture.value = fracture;
      uTk.swordDropDim.value = dropDim;
      this.swordCoreMesh.visible = true;

      const bowAlpha = sstep(3.55, 3.95, t) * (1 - sstep(6.35, 6.95, t));
      const plungeP = clamp01((t - 3.5) / 2.75);
      const impactProg = clamp01((t - 6.2) / 0.65);
      const impactFlare = easeOutCubic(impactProg);
      uTk.bowAlpha.value = bowAlpha;
      uTk.bowImpact.value = impactProg;
      uTk.bowW.value = 0.76 + easeOutCubic(plungeP) * 0.34 + impactFlare * 0.36;
      uTk.bowH.value = (0.94 + easeOutCubic(plungeP) * 0.14) * (1 - impactFlare * 0.3);
      this.swordBowMesh.visible = true;
    } else {
      this.swordCoreMesh.visible = false;
      this.swordBowMesh.visible = false;
    }

    // --- Finale Pillar & Wind timing (shared across pillar, clouds, rocks, wind, embers) ---
    const finDt = t - DETONATION;
    const finDur = 3.6;
    const finActive = finDt >= 0 && finDt < finDur;
    let currentPillarWidth = 1.5;
    let finP = 0;
    let finRiseH = 0;
    let finColAlpha = 0;
    let finTexErode = 0;
    let windMasterAlpha = 0;
    if (finActive) {
      finP = finDt / finDur;
      finRiseH = easeOutExpo(finDt / 0.3);
      currentPillarWidth = (0.9 + easeOutCubic(clamp01(finDt / 1.65)) * 1.15) * 1.5;
      finTexErode = sstep(0.42, 0.96, finP);
      finColAlpha = sstep(0, 0.045, finDt) * (1 - sstep(0.86, 1, finP));
      windMasterAlpha = sstep(0, 0.14, finDt) * (1 - sstep(0.42, 0.82, finP));
    }

    // --- 3. cloudSmokeMesh (storm clouds + heat vapor + base smoke collar + billowing smoke) ---
    let csCount = 0;
    if (cloudFade > 0.01) {
      const blastPush = sstep(8.25, 10.45, t) * 26;
      const gEase = easeOutCubic(gather);
      const scBase = (0.52 + 0.48 * gather) * (1 - sstep(11.05, 12.45, t) * 0.4);
      for (let i = 0; i < CLOUD_COUNT; i++) {
        const d = this.cloudData[i]!;
        const ang = d.baseAngle + t * d.speed;
        const r = d.startRadius + (d.endRadius - d.startRadius) * gEase + blastPush;
        _dummy.position.set(Math.cos(ang) * r, d.y + Math.sin(t * 1.1 + d.phase) * 0.85, Math.sin(ang) * r);
        _dummy.quaternion.copy(_camQuat);
        _dummy.scale.set(d.sx * scBase, d.sy * scBase, 1);
        _dummy.updateMatrix();
        this.cloudSmokeMesh.setMatrixAt(csCount, _dummy.matrix);
        this.cloudAttr.setXYZW(csCount, 0, d.seed, cloudFade, r);
        csCount++;
      }
    }
    const vaporAlpha = sstep(2.05, 2.55, t) * (1 - sstep(7.9, 8.3, t));
    if (vaporAlpha > 0.01) {
      const vDt = Math.max(0, t - 2);
      for (let i = 0; i < VAPOR_COUNT; i++) {
        const d = this.vaporData[i]!;
        const cyc = (vDt * d.speed + d.phase) % 1;
        const vis = Math.sin(cyc * Math.PI);
        if (vis < 0.02) continue;
        const r = d.startR + easeOutCubic(cyc) * d.driftR;
        const py = Math.max(1.5, swordY + d.yLocal + cyc * d.riseY);
        const ang = d.angle + vDt * 0.22;
        const sc = d.size * (0.65 + cyc * 0.75) * vis;
        _dummy.position.set(Math.cos(ang) * r, py, Math.sin(ang) * r);
        _dummy.quaternion.copy(_camQuat);
        _dummy.scale.set(sc, sc * 0.85, 1);
        _dummy.updateMatrix();
        this.cloudSmokeMesh.setMatrixAt(csCount, _dummy.matrix);
        this.cloudAttr.setXYZW(csCount, 1, d.seed, vaporAlpha, py);
        csCount++;
      }
    }
    if (finActive) {
      const bsAlpha = sstep(0.05, 0.28, finDt) * (1 - sstep(0.48, 0.86, finP));
      if (bsAlpha > 0.01) {
        const outerSmokeR = 16.5 * currentPillarWidth;
        for (let i = 0; i < BASE_SMOKE_COUNT; i++) {
          const d = this.baseSmokeData[i]!;
          const ang = d.angle + finDt * 0.35;
          const r = outerSmokeR * d.rMult + Math.sin(finDt * 2.5 + d.phase);
          const sc = d.size * (0.75 + currentPillarWidth * 0.28);
          _dummy.position.set(Math.cos(ang) * r, d.yBase + Math.sin(finDt * 3 + d.phase) * 0.45, Math.sin(ang) * r);
          _dummy.quaternion.copy(_camQuat);
          _dummy.scale.set(sc * 1.25, sc * 0.78, 1);
          _dummy.updateMatrix();
          this.cloudSmokeMesh.setMatrixAt(csCount, _dummy.matrix);
          this.cloudAttr.setXYZW(csCount, 2, d.seed, bsAlpha, 0);
          csCount++;
        }
      }
    }
    const smokeDt = t - 6.4;
    if (smokeDt >= 0 && t < 12.45) {
      const smokeAlpha = sstep(0, 0.75, smokeDt) * (1 - sstep(4.2, 6.05, smokeDt));
      if (smokeAlpha > 0.01) {
        const smokeWarm = 1 - sstep(2, 4.4, smokeDt);
        const boost = sstep(8.25, 9.15, t) * 18;
        for (let i = 0; i < SMOKE_COUNT; i++) {
          const d = this.smokeData[i]!;
          const lt = Math.max(0, smokeDt - d.delay);
          const r = d.dist + lt * d.spreadSpeed * 0.55 + boost;
          const y = 2.5 + lt * d.riseSpeed;
          const sc = d.baseScale * (0.58 + lt * 0.4);
          _dummy.position.set(Math.cos(d.ang) * r, y, Math.sin(d.ang) * r);
          _dummy.quaternion.copy(_camQuat);
          _dummy.scale.set(sc, sc * 0.85, 1);
          _dummy.updateMatrix();
          this.cloudSmokeMesh.setMatrixAt(csCount, _dummy.matrix);
          const nearCore = 1 - sstep(3, 28, r);
          this.cloudAttr.setXYZW(csCount, 3, d.seed, smokeAlpha, smokeWarm * nearCore);
          csCount++;
        }
      }
    }
    this.syncInst(this.cloudSmokeMesh, this.cloudAttr, csCount);

    // --- 6. fissuresMesh ---
    let spread = 0;
    let heat = 0;
    if (t >= 6.25) {
      const p1 = easeOutCubic((t - 6.25) / 1.15);
      const p2 = easeOutCubic(Math.max(0, t - 8.25) / 0.75);
      spread = 0.44 * p1 + 0.56 * p2;
      const coolProg = sstep(10.25, 12.25, t);
      const rawHeat = (1 - sstep(10.85, 12.45, t) * 0.52) * (0.9 + 0.32 * sstep(8.2, 8.4, t) * (1 - sstep(9.45, 10.85, t)));
      heat = Math.max(rawHeat, 0.48 * (1 - sstep(11.85, 12.45, t)));
      const diss = sstep(10.85, 12.42, t);
      uTk.fissureSpread.value = spread;
      uTk.fissureHeat.value = heat;
      uTk.fissureCool.value = coolProg;
      uTk.fissureDissolve.value = diss;
      this.fissuresMesh.visible = heat > 0.01 && diss < 0.99;
    } else {
      this.fissuresMesh.visible = false;
    }

    // --- 7. shockRingsMesh (4 shockwave rings + 24 ground wind1 gust arcs) ---
    let srCount = 0;
    const pushRing = (tStart: number, dur: number, maxR: number, intensity: number) => {
      const dt = t - tStart;
      if (dt < 0 || dt > dur) return;
      const p = dt / dur;
      const a = (1 - sstep(0.12, 1, p)) * intensity;
      if (a <= 0.01) return;
      const r = 2.4 + easeOutExpo(p) * maxR;
      _dummy.position.set(0, 0.18, 0);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(r, 1, r);
      _dummy.updateMatrix();
      this.shockRingsMesh.setMatrixAt(srCount, _dummy.matrix);
      this.shockAttr.setXYZW(srCount, 0, a, 0, 0);
      srCount++;
    };
    pushRing(6.25, 1.3, 34, 0.68);
    pushRing(6.45, 1.45, 26, 0.45);
    pushRing(8.25, 1.4, 74, 0.72);
    pushRing(8.45, 1.6, 62, 0.48);
    if (finActive && windMasterAlpha > 0.01) {
      const outerBaseR = 11.4 * currentPillarWidth;
      for (let i = 0; i < WIND1_COUNT; i++) {
        const d = this.wind1Data[i]!;
        const cyc = (finDt * d.speed + d.phase) % 1;
        const r = outerBaseR + easeOutCubic(cyc) * d.maxReach;
        const sc = (0.55 + cyc * 1.45) * Math.sin(cyc * Math.PI);
        _dummy.position.set(0, d.yHeight + cyc * 1.1, 0);
        _dummy.rotation.set(d.tilt, d.angle + cyc * 0.35, 0);
        _dummy.scale.set(r, 1, r * (0.85 + sc * 0.2));
        _dummy.updateMatrix();
        this.shockRingsMesh.setMatrixAt(srCount, _dummy.matrix);
        this.shockAttr.setXYZW(srCount, 1, windMasterAlpha, 0, 0);
        srCount++;
      }
    }
    this.syncInst(this.shockRingsMesh, this.shockAttr, srCount);

    // --- 8. rocksSpikesMesh (56 slabs + 84 debris + 48 spikes + 44 orbitRocks + 24 craterWall blocks) ---
    let rkCount = 0;
    uTk.rockHeat.value = heat;
    if (t >= 6.25) {
      const slabFade = 1 - sstep(11.55, 12.45, t);
      if (slabFade > 0.02) {
        for (let i = 0; i < SLAB_COUNT; i++) {
          const d = this.slabData[i]!;
          const localPop = easeOutCubic(clamp01((spread - d.normDist * 0.76 - d.popDelay) / 0.22)) * slabFade;
          if (localPop < 0.02) continue;
          _dummy.position.set(Math.cos(d.angle) * d.dist, -0.48 + localPop * 0.44, Math.sin(d.angle) * d.dist);
          _dummy.rotation.set(0, -d.angle + d.yawJitter, 0);
          _dummy.rotateZ(-(0.18 + d.tiltMax * 0.72) * localPop);
          _dummy.rotateX(d.roll * 0.7);
          _dummy.scale.set(d.sx * 0.78 * localPop, d.sy * 1.05 * localPop, d.sz * 0.42 * localPop);
          _dummy.updateMatrix();
          this.rocksSpikesMesh.setMatrixAt(rkCount, _dummy.matrix);
          this.rockAttr.setXYZW(rkCount, 0, 0, 0, 0);
          rkCount++;
        }
      }
      if (t < 12.15) {
        const gravity = 28;
        for (let i = 0; i < DEBRIS_COUNT; i++) {
          const d = this.debrisData[i]!;
          const dt = t - ((d.wave === 1 ? 6.25 : 8.25) + d.delay);
          if (dt < 0 || dt > d.life) continue;
          const drag = 1 / (1 + dt * 0.4);
          const px = d.spawnX + d.vx * dt * drag;
          const pz = d.spawnZ + d.vz * dt * drag;
          const gravEff = (d.wave === 2 ? 13.5 : gravity) * d.gravMult;
          const py = Math.max(0.22, 0.5 + d.vy * dt * drag - 0.5 * gravEff * dt * dt);
          const shrink = 1 - sstep(d.life * 0.68, d.life, dt);
          _dummy.position.set(px, py, pz);
          _dummy.rotation.set(d.rx * dt, d.ry * dt, d.rz * dt);
          _dummy.scale.set(d.sx * 0.58 * shrink, d.sy * 0.58 * shrink, d.sz * 0.58 * shrink);
          _dummy.updateMatrix();
          this.rocksSpikesMesh.setMatrixAt(rkCount, _dummy.matrix);
          this.rockAttr.setXYZW(rkCount, 1, 0, 0, 0);
          rkCount++;
        }
      }
    }
    if (finActive) {
      const crownScale = easeOutExpo(finDt / 0.22) * (1 - sstep(0.54, 0.88, finP));
      if (crownScale > 0.02) {
        // 48 obsidian crater crown spikes
        for (let i = 0; i < SPIKE_COUNT; i++) {
          const d = this.spikeData[i]!;
          const r = d.radius * currentPillarWidth * 0.96;
          _dummy.position.set(Math.cos(d.angle) * r, -2 * (1 - crownScale), Math.sin(d.angle) * r);
          _dummy.rotation.set(0, -d.angle, 0);
          _dummy.rotateZ(-d.tilt);
          const wScale = d.sx * crownScale * currentPillarWidth * 0.96;
          _dummy.scale.set(wScale * 1.45, d.sy * 6.5 * crownScale, wScale * 1.45);
          _dummy.updateMatrix();
          this.rocksSpikesMesh.setMatrixAt(rkCount, _dummy.matrix);
          this.rockAttr.setXYZW(rkCount, 2, 0, 0, 0);
          rkCount++;
        }
        // 24 obsidian crater wall blocks forming jagged rim ring
        const wallR = 10.2 * currentPillarWidth * 0.98;
        const wallY = -2.2 * (1 - crownScale);
        for (let i = 0; i < CRATER_WALL_BLOCKS; i++) {
          const ang = (i / CRATER_WALL_BLOCKS) * Math.PI * 2;
          const jag = 1 + Math.sin(ang * 11) * 0.18 + Math.cos(ang * 19 + 1.2) * 0.12;
          _dummy.position.set(Math.cos(ang) * wallR, wallY, Math.sin(ang) * wallR);
          _dummy.rotation.set(0, -ang, 0);
          _dummy.scale.set(1.65 * currentPillarWidth, 2.0 * jag * crownScale, 2.85 * currentPillarWidth);
          _dummy.updateMatrix();
          this.rocksSpikesMesh.setMatrixAt(rkCount, _dummy.matrix);
          this.rockAttr.setXYZW(rkCount, 4, 0, 0, 0);
          rkCount++;
        }
      }
    }
    const rockAlpha = sstep(8.28, 8.6, t) * (1 - sstep(10.3, 11.6, t));
    if (rockAlpha > 0.02) {
      const rDt = Math.max(0, t - 8.25);
      for (let i = 0; i < ORBIT_ROCK_COUNT; i++) {
        const d = this.orbitRockData[i]!;
        const cyc = (rDt * d.speed + d.phase) % 1;
        const vis = Math.sin(cyc * Math.PI) * rockAlpha;
        if (vis < 0.02) continue;
        const ang = d.baseAngle + rDt * d.spinRate;
        const rOrbit = 13.8 * currentPillarWidth + d.rExtra * (0.45 + cyc * 0.85);
        const py = 1.6 + easeOutCubic(cyc) * d.maxY;
        _dummy.position.set(Math.cos(ang) * rOrbit, py, Math.sin(ang) * rOrbit);
        _dummy.rotation.set(rDt * d.rx, rDt * d.ry, ang);
        _dummy.scale.setScalar(d.scale * 0.95 * vis);
        _dummy.updateMatrix();
        this.rocksSpikesMesh.setMatrixAt(rkCount, _dummy.matrix);
        this.rockAttr.setXYZW(rkCount, 3, 0, 0, 0);
        rkCount++;
      }
    }
    this.syncInst(this.rocksSpikesMesh, this.rockAttr, rkCount);

    // --- 9. pillarMesh (impactDome + impactPillar + finaleInnerBeam + finaleOuterColumn + baseLavaCollar + wind2Funnel) ---
    const impDt = t - 6.25;
    const impActive = impDt >= 0 && impDt < 2.05;
    let impFade = 0;
    if (impActive) {
      const p = impDt / 2.05;
      const grow = easeOutExpo(impDt / 0.48);
      impFade = 1 - sstep(0.55, 1, p);
      const dScale = 0.72 + grow * 1.15;
      uTk.impDomeXZ.value = dScale * 1.15;
      uTk.impDomeY.value = dScale * 0.78;
      uTk.impPilXZ.value = 0.55 + grow * 0.75;
      uTk.impPilY.value = 0.45 + grow * 1.15;
    }
    uTk.impAlpha.value = impFade;
    uTk.finAlpha.value = finColAlpha;
    uTk.finErode.value = finTexErode;
    uTk.finW.value = currentPillarWidth;
    uTk.finH.value = Math.max(0.05, finRiseH);
    uTk.wind2Alpha.value = windMasterAlpha;
    uTk.wind2W.value = currentPillarWidth * 1.18;
    uTk.wind2H.value = 0.85 + easeOutCubic(clamp01(Math.max(0, finDt) / 0.8)) * 0.45;
    this.pillarMesh.visible = impFade > 0.01 || (finColAlpha > 0.01 && finTexErode < 0.98) || windMasterAlpha > 0.01;

    // --- 10. vortexWindMesh (CHỈ hoạt động 8.25..11.85s) ---
    let vwCount = 0;
    if (finActive) {
      const rAlpha = sstep(0.02, 0.16, finDt) * (1 - sstep(0.44, 0.84, finP));
      if (rAlpha > 0.01) {
        const rExpand = (0.82 + easeOutCubic(clamp01(finDt / 1.65)) * 1.04) * 1.5;
        const shrink = sstep(0.32, 0.84, finP);
        for (let i = 0; i < VORTEX_RIBBON_COUNT; i++) {
          const cfg = RIBBON_CONFIGS[i]!;
          _dummy.position.set(0, cfg.y * (0.82 + 0.24 * finRiseH) + finDt * 1.6, 0);
          _dummy.rotation.set(cfg.tiltX, finDt * cfg.speed, cfg.tiltZ);
          _dummy.scale.set(cfg.r * rExpand, cfg.h * (0.88 + rExpand * 0.14), cfg.r * rExpand);
          _dummy.updateMatrix();
          this.vortexWindMesh.setMatrixAt(vwCount, _dummy.matrix);
          this.ribAttr.setXYZW(vwCount, 0, cfg.warm, rAlpha, shrink);
          vwCount++;
        }
      }
      if (windMasterAlpha > 0.01) {
        for (let i = 0; i < WIND3_COUNT; i++) {
          const d = this.wind3Data[i]!;
          const cyc = (finDt * d.speed + d.phase) % 1;
          const vis = Math.sin(cyc * Math.PI);
          if (vis <= 0.02) continue;
          const rHelix = 10.5 * currentPillarWidth * d.rMult + cyc * 5;
          _dummy.position.set(0, cyc * 42, 0);
          _dummy.rotation.set(0, d.baseAngle + cyc * d.spinRate, 0);
          _dummy.scale.set(rHelix, d.yScale * (0.7 + 0.5 * vis), rHelix);
          _dummy.updateMatrix();
          this.vortexWindMesh.setMatrixAt(vwCount, _dummy.matrix);
          this.ribAttr.setXYZW(vwCount, 1, 0, windMasterAlpha, 0);
          vwCount++;
        }
      }
    }
    this.syncInst(this.vortexWindMesh, this.ribAttr, vwCount);

    // --- 11. raysShardsMesh (godRays + filaments + fissureGeysers + starbursts + fractureShards) ---
    let rsCount = 0;
    const rayInt = sstep(1.85, 2.95, t) * (1 - sstep(5.45, 6.25, t));
    if (rayInt > 0.01) {
      const lenGrow = 0.65 + 0.35 * sstep(2, 3.8, t);
      for (let i = 0; i < GOD_RAY_COUNT; i++) {
        const d = this.godRayData[i]!;
        const pulse = 0.8 + 0.22 * Math.sin(t * 3 + d.phase);
        _dummy.position.set(0, 52 + SKY_Y_OFFSET, 0);
        _dummy.rotation.set(0, d.angle + t * 0.08, 0);
        _dummy.rotateX(d.tilt);
        _dummy.scale.set(d.width * pulse, d.length * lenGrow, d.width * pulse);
        _dummy.updateMatrix();
        this.raysShardsMesh.setMatrixAt(rsCount, _dummy.matrix);
        this.rayAttr.setXYZW(rsCount, 0, rayInt, 0, 0);
        rsCount++;
      }
    }
    const filAlpha = sstep(1.55, 2.2, t) * (1 - sstep(3.4, 3.85, t));
    if (filAlpha > 0.01) {
      const targetY = Math.min(49.5 + SKY_Y_OFFSET, swordY + 10);
      for (let i = 0; i < FILAMENT_COUNT; i++) {
        const d = this.filamentData[i]!;
        const prog = (t * d.speed + d.cycleOffset) % 1;
        const s = Math.sin(prog * Math.PI) * d.thickness;
        if (s < 0.02) continue;
        const r = d.startR + (2.2 - d.startR) * prog * prog;
        _dummy.position.set(d.dir.x * r, targetY + d.dir.y * r, d.dir.z * r);
        _dummy.lookAt(0, targetY, 0);
        _dummy.scale.set(s, s, s * (0.7 + prog * 0.8));
        _dummy.updateMatrix();
        this.raysShardsMesh.setMatrixAt(rsCount, _dummy.matrix);
        this.rayAttr.setXYZW(rsCount, 1, filAlpha * 0.68, 0, 0);
        rsCount++;
      }
    }
    if (t >= 6.25) {
      const geyserAlpha = sstep(6.3, 6.63, t) * (1 - sstep(10.65, 12.15, t));
      if (geyserAlpha > 0.01) {
        const surge = 0.72 + 0.55 * sstep(8.25, 8.6, t) * (1 - sstep(9.65, 11.05, t));
        for (let i = 0; i < GEYSER_COUNT; i++) {
          const d = this.geyserData[i]!;
          const localOpen = sstep(d.normDist * 0.78, d.normDist * 0.78 + 0.16, spread);
          if (localOpen < 0.02) continue;
          const pulse = 0.38 + 0.62 * Math.pow(0.5 + 0.5 * Math.sin(t * d.speed * 3.4 + d.phase), 1.6);
          _dummy.position.set(Math.cos(d.angle) * d.dist, 0.05, Math.sin(d.angle) * d.dist);
          _dummy.rotation.set(0, camYaw, Math.cos(d.angle) * 0.26);
          _dummy.scale.set(d.width * 1.15 * localOpen, d.height * 0.72 * localOpen * pulse * surge, d.width * 1.15 * localOpen);
          _dummy.updateMatrix();
          this.raysShardsMesh.setMatrixAt(rsCount, _dummy.matrix);
          this.rayAttr.setXYZW(rsCount, 2, geyserAlpha, d.shaderPhase, 0);
          rsCount++;
        }
      }
    }
    if (t >= 6.25 && t < 10.45) {
      for (let i = 0; i < STARBURST_COUNT; i++) {
        const d = this.starburstData[i]!;
        const dt = t - (d.wave === 1 ? 6.25 : 8.25);
        if (dt < 0 || dt > d.life) continue;
        const p = dt / d.life;
        const fade = 1 - sstep(0.15, 1, p);
        if (fade < 0.02) continue;
        const originY = d.wave === 1 ? 1.8 : 4.5;
        const dist = (d.wave === 1 ? 3.2 : 5.5) + easeOutCubic(p) * d.speed * d.life * 0.55;
        _dummy.position.set(d.dir.x * dist, originY + d.dir.y * dist, d.dir.z * dist);
        _dummy.lookAt(_dummy.position.x + d.dir.x, _dummy.position.y + d.dir.y, _dummy.position.z + d.dir.z);
        _dummy.scale.set(fade * d.thick, fade * d.thick, d.len * (0.45 + 0.85 * fade));
        _dummy.updateMatrix();
        this.raysShardsMesh.setMatrixAt(rsCount, _dummy.matrix);
        this.rayAttr.setXYZW(rsCount, 3, fade, 0, 0);
        rsCount++;
      }
    }
    const shardDt = t - DETONATION;
    if (shardDt >= 0 && shardDt < 2.8) {
      for (let i = 0; i < SHARD_COUNT; i++) {
        const d = this.shardData[i]!;
        if (shardDt > d.life) continue;
        const drag = 1 / (1 + shardDt * 0.72);
        const fade = 1 - sstep(d.life * 0.45, d.life, shardDt);
        if (fade < 0.02) continue;
        _dummy.position.set(
          d.startPos.x + d.vel.x * shardDt * drag,
          Math.max(0.4, d.startPos.y + d.vel.y * shardDt * drag - 8 * shardDt * shardDt),
          d.startPos.z + d.vel.z * shardDt * drag,
        );
        _dummy.rotation.set(d.rotSpd.x * shardDt, d.rotSpd.y * shardDt, d.rotSpd.z * shardDt);
        _dummy.scale.setScalar(d.scale * fade);
        _dummy.updateMatrix();
        this.raysShardsMesh.setMatrixAt(rsCount, _dummy.matrix);
        this.rayAttr.setXYZW(rsCount, 4, fade, 0, 0);
        rsCount++;
      }
    }
    this.syncInst(this.raysShardsMesh, this.rayAttr, rsCount);

    // --- 12. embersMesh (280 spiral embers + 90 diamond feather embers + 1 swordTipHalo) ---
    let emCount = 0;
    const emberDensity = 0.55 + 0.7 * sstep(6.1, 6.6, t);
    const emberInt = sstep(1.85, 2.9, t) * (1 - sstep(11.75, 12.45, t)) * emberDensity;
    if (emberInt > 0.01) {
      for (let i = 0; i < EMBER_COUNT; i++) {
        const d = this.emberData[i]!;
        const ang = d.ang0 + t * (0.32 + d.spd * 0.25);
        const h = (d.h0 * 52 + t * (6.2 + d.spd * 5)) % 56;
        const twinkle = 0.65 + 0.35 * Math.sin(t * 11 + d.ang0 * 9);
        const a = sstep(0, 3.5, h) * (1 - sstep(42, 56, h)) * emberInt * twinkle;
        if (a < 0.02) continue;
        _dummy.position.set(Math.cos(ang) * d.r, h, Math.sin(ang) * d.r);
        _dummy.quaternion.copy(_camQuat);
        _dummy.scale.setScalar(d.size * 0.72);
        _dummy.updateMatrix();
        this.embersMesh.setMatrixAt(emCount, _dummy.matrix);
        this.embAttr.setXYZW(emCount, 0, d.h0, a, 0);
        emCount++;
      }
    }
    const feAlpha = sstep(8.25, 8.6, t) * (1 - sstep(11.5, 12.43, t));
    if (feAlpha > 0.01) {
      const feDt = Math.max(0, t - 8.25);
      for (let i = 0; i < FEATHER_EMBER_COUNT; i++) {
        const d = this.featherData[i]!;
        const cyc = (feDt * d.speed + d.phase) % 1;
        const vis = Math.sin(cyc * Math.PI);
        if (vis < 0.03) continue;
        const ang = d.baseAngle + feDt * d.spinRate;
        const r = d.radius * (0.65 + currentPillarWidth * 0.45) + cyc * 10;
        _dummy.position.set(Math.cos(ang) * r, 1.5 + cyc * d.maxY, Math.sin(ang) * r);
        _dummy.quaternion.copy(_camQuat);
        _dummy.rotateZ(d.tilt + Math.sin(feDt * 3 + d.phase * 6.28) * 0.35);
        _dummy.scale.set(d.sx * vis, d.sy * vis, 1);
        _dummy.updateMatrix();
        this.embersMesh.setMatrixAt(emCount, _dummy.matrix);
        this.embAttr.setXYZW(emCount, 1, d.warm, feAlpha, 0);
        emCount++;
      }
    }
    if (swordVisible) {
      const tipOp = Math.min(0.6, Math.max(0, (0.32 + overloadProg * 0.24) * spawnAlpha * dropDim)) * (1 - fracture);
      if (tipOp > 0.01) {
        const haloS = 12 + 4.5 * easeOutCubic(emergeProg) + overloadProg * 7;
        _dummy.position.set(0, swordY + 8, -0.8);
        _dummy.quaternion.copy(_camQuat);
        _dummy.scale.set(haloS, haloS * 1.35, 1);
        _dummy.updateMatrix();
        this.embersMesh.setMatrixAt(emCount, _dummy.matrix);
        this.embAttr.setXYZW(emCount, 2, 0, tipOp, 0);
        emCount++;
      }
    }
    this.syncInst(this.embersMesh, this.embAttr, emCount);
  }
}
