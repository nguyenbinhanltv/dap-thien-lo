import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  clamp,
  cos,
  dot,
  exp,
  float,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  normalView,
  positionGeometry,
  pow,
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
import { DEFAULT_LONG_UYEN_STYLE, type LongUyenStyleKey } from '../weapons/longUyen/styles';
import { vnoise, type N } from './common';

/**
 * Mặc Nhận Liên Bộc (墨刃連爆) — port nguyên bản `InkBladeFlyingSlashVFX` (2,4 s, KHÔNG nén lớp/hạt/thời lượng) sang TSL WebGPU/WebGL2,
 * thay VFX chiêu `hoanh_kiem_pha_mach` (Hoành Kiếm Phá Mạch) của Kiếm tu:
 *   - Chuẩn bị (0 → 0,168 s): 26 sợi tụ khí mực xoắn vào tâm + vòng mực thu hẹp dưới chân + chớp phóng 4 tia.
 *   - 8 đạo trăng khuyết 3D nối đuôi (mỗi đạo đủ 4 lớp: thân lưỡi phi bạch 256² noise + hào quang loang mực + lớp mực tàu đậm + dải lụa thư pháp).
 *   - Mặt đất: rãnh xé mạch đất + sóng cày mũi lưỡi + đường rãnh phát sáng (polygonOffset chống cắt sàn).
 *   - Hạt đuôi: 64 đá mực bật nảy + 88 tia lửa + 64 tia kim + 112 vệt tốc độ mực vuốt nhọn + 320 hạt mực/kim tuyến (billboard quad chạy chuẩn trên WebGPU).
 *   - Bùng nổ liên hoàn mỗi cú trúng (8 đợt): 8 vết sẹo chém sắc + 5 lưỡi trăng khuyết phụ × 2 lớp (40 lưỡi) + 72 gai đâm + 48 gai mực + 96 đá vỡ + 128 tàn bay.
 *
 * Gộp lossless đúng 11 draw calls khi đang chạy (`<= FX_KIEM_DRAWS`), 0 draw call khi rảnh, 0 cấp phát trong `update()`, đồng bộ đủ 4 phong cách Long Uyên.
 */

export const MN_DURATION = 2.4;
const AUTHORED_SLASHES = 8;
const MAX_BLADES = AUTHORED_SLASHES + AUTHORED_SLASHES * 5; // 8 bay chính + 40 bùng nổ
const MAX_AURA = AUTHORED_SLASHES;
const MAX_RIBBON = AUTHORED_SLASHES;
const MAX_ROCKS = 64 + 96; // 64 đá rãnh + 96 đá vỡ va chạm
const MAX_INK_LINES = 112 + 48; // 112 vệt tốc độ + 48 gai mực va chạm
const MAX_STREAKS = 88 + 64 + 72 + 26; // 88 tia lửa + 64 tia kim + 72 gai đâm + 26 sợi tụ khí
const MAX_FLASH = AUTHORED_SLASHES + 2; // 8 vết sẹo + 1 chớp phóng + 1 vòng đất
const MAX_MOTES = 320 + 128; // 320 hạt đuôi + 128 tàn bay

interface StylePalette {
  ink: string;
  mid: string;
  deep: string;
  mist: string;
  spark: string;
  core: string;
  darkMode: number;
}

const STYLE_PALETTES: Readonly<Record<LongUyenStyleKey, StylePalette>> = {
  // Thủy Mặc: nguyên bản bảng màu Mặc Ngọc của demo (mực tàu + ngọc trầm + vàng kim cổ)
  thuymac: { ink: '#111616', mid: '#4A7C72', deep: '#1D3733', mist: '#566A65', spark: '#E8D49A', core: '#FFFDF5', darkMode: 0 },
  // Ngân Long: mặc lam + thanh quang bạc sáng
  donghua: { ink: '#0A1320', mid: '#38A8C8', deep: '#123A52', mist: '#48687C', spark: '#7CF4FF', core: '#F4FDFF', darkMode: 0.35 },
  // Khắc Kim: nguyên bản bảng màu Chu Sa của demo + hoàng kim cổ
  khackim: { ink: '#161111', mid: '#C83E2B', deep: '#5C1611', mist: '#6B524E', spark: '#F2C97D', core: '#FFF8E8', darkMode: 0.25 },
  // U Minh: mặc u + huyết sát tử quang
  uminh: { ink: '#150C16', mid: '#A83268', deep: '#3E1438', mist: '#5D4864', spark: '#FF7096', core: '#FFF5F8', darkMode: 0.45 },
};

const initPal = STYLE_PALETTES[DEFAULT_LONG_UYEN_STYLE];
const uMn = {
  ink: uniform(new THREE.Color(initPal.ink)),
  mid: uniform(new THREE.Color(initPal.mid)),
  mist: uniform(new THREE.Color(initPal.mist)),
  spark: uniform(new THREE.Color(initPal.spark)),
  core: uniform(new THREE.Color(initPal.core)),
  darkMode: uniform(initPal.darkMode),
  sharp: uniform(1.2),
  time: uniform(0),
  tSec: uniform(0),
  // Trench & ground contact uniforms
  startZ: uniform(0),
  bladeTipZ: uniform(0),
  contactX: uniform(0),
  trenchFade: uniform(0),
  trenchLen: uniform(24),
  trenchCenterZ: uniform(9),
  contactFade: uniform(0),
  maxTrailLen: uniform(13.5),
};

export function setMacNhanStyle(key: LongUyenStyleKey): void {
  const p = STYLE_PALETTES[key];
  uMn.ink.value.set(p.ink);
  uMn.mid.value.set(p.mid);
  uMn.mist.value.set(p.mist);
  uMn.spark.value.set(p.spark);
  uMn.core.value.set(p.core);
  uMn.darkMode.value = p.darkMode;
}

const HDR = vec3(Math.min(FX_MAX_HDR, 2.0));
const safePow = (x: N, p: number | N): N => pow(max(x, 1e-5), p);
/** smoothstep đảo chiều (hi > lo) an toàn trên cả WGSL (WebGPU) và GLSL (WebGL2). */
const invSmooth = (hi: number | N, lo: number | N, x: N): N => float(1).sub(smoothstep(lo, hi, x));
const softCapHDR = (col: N, knee = 1.22, slope = 0.82): N => {
  const pk = max(col.x, max(col.y, col.z)).toVar();
  const ex = max(pk.sub(knee), 0);
  const sc = float(knee).add(ex.div(float(1).add(ex.mul(slope)))).div(max(pk, 1e-5));
  return min(max(col.mul(mix(float(1), sc, step(knee, pk))), vec3(0)), HDR);
};

/** Nhiễu mượt 2D biên độ [-1, 1] tương đương snoise cho TSL WebGPU/WebGL2. */
const snoise2 = (p: N): N => vnoise(p).mul(2).sub(1);

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutQuint = (t: number) => 1 - Math.pow(1 - clamp01(t), 5);
const easeInCubic = (t: number) => {
  const x = clamp01(t);
  return x * x * x;
};

let sharedNoiseTex: THREE.DataTexture | null = null;
function getSharedNoiseTexture(): THREE.DataTexture {
  if (sharedNoiseTex) return sharedNoiseTex;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number, p: number) => {
    const xi = ((x % p) + p) % p;
    const yi = ((y % p) + p) % p;
    let n = Math.imul(xi, 374761393) + Math.imul(yi, 668265263) + Math.imul(p, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const vn = (u: number, v: number, freq: number) => {
    const fx = u * freq;
    const fy = v * freq;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    let tx = fx - x0;
    let ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const a = hash(x0, y0, freq);
    const b = hash(x0 + 1, y0, freq);
    const c = hash(x0, y0 + 1, freq);
    const d = hash(x0 + 1, y0 + 1, freq);
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  };
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const r = vn(u, v, 8) * 0.65 + vn(u, v, 16) * 0.35;
      const g = vn(u, v, 16) * 0.55 + vn(u, v, 32) * 0.45;
      const b = vn(u, v, 4) * 0.55 + vn(u, v, 8) * 0.3 + vn(u, v, 16) * 0.15;
      const a = vn(u, v, 12) * 0.65 + vn(u, v, 24) * 0.35;
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedNoiseTex = tex;
  return tex;
}

function createWatertightRockGeometry(rx = 0.16, ry = 0.14, rz = 0.15): THREE.BufferGeometry {
  const positions = [
    0, ry * 1.15, 0,
    rx * 1.08, ry * 0.25, rz * 0.15,
    rx * 0.32, ry * 0.35, rz * 1.05,
    -rx * 0.92, ry * 0.18, rz * 0.72,
    -rx * 1.02, ry * 0.22, -rz * 0.58,
    rx * 0.28, ry * 0.3, -rz * 1.02,
    rx * 0.75, -ry * 0.45, rz * 0.58,
    -rx * 0.68, -ry * 0.4, rz * 0.64,
    -rx * 0.62, -ry * 0.48, -rz * 0.6,
    rx * 0.66, -ry * 0.42, -rz * 0.66,
    0, -ry * 1.05, 0,
  ];
  const rawFaces: [number, number, number][] = [
    [0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 5, 4], [0, 1, 5],
    [1, 2, 6], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7],
    [4, 5, 9], [4, 9, 8], [5, 1, 6], [5, 6, 9],
    [10, 6, 7], [10, 7, 8], [10, 8, 9], [10, 9, 6],
  ];
  const indices: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();
  const mid = new THREE.Vector3();
  for (const [f0, f1, f2] of rawFaces) {
    a.set(positions[f0 * 3]!, positions[f0 * 3 + 1]!, positions[f0 * 3 + 2]!);
    b.set(positions[f1 * 3]!, positions[f1 * 3 + 1]!, positions[f1 * 3 + 2]!);
    c.set(positions[f2 * 3]!, positions[f2 * 3 + 1]!, positions[f2 * 3 + 2]!);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac);
    mid.addVectors(a, b).add(c).multiplyScalar(1 / 3);
    if (n.dot(mid) >= 0) indices.push(f0, f1, f2);
    else indices.push(f0, f2, f1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createVolumetricCrescentGeometry(
  uSegs: number,
  vSegs: number,
  opts: { trailScale?: number; radiusScale?: number; flareWidth?: number; arcHalf?: number; halfSpanY?: number; zArch?: number; singleShell?: boolean } = {},
): THREE.BufferGeometry {
  const trailScale = opts.trailScale ?? 1;
  const radiusScale = opts.radiusScale ?? 1;
  const flareWidth = opts.flareWidth ?? 0.24;
  const arcHalf = opts.arcHalf ?? 1.15;
  const halfSpanY = opts.halfSpanY ?? 2.45;
  const zArch = opts.zArch ?? 2.65;
  const singleShell = !!opts.singleShell;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sides = singleShell ? [0] : [-1, 1];
  const vertsPerSide = (uSegs + 1) * (vSegs + 1);
  const cosEnd = Math.cos(arcHalf);

  for (let s = 0; s < sides.length; s++) {
    const side = sides[s]!;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = THREE.MathUtils.lerp(-arcHalf, arcHalf, u);
      const sinEnv = Math.sin(u * Math.PI);
      const yBase = (Math.sin(theta) / Math.max(0.35, Math.sin(arcHalf))) * halfSpanY * radiusScale;
      const zBase = ((Math.cos(theta) - cosEnd) / Math.max(0.18, 1 - cosEnd)) * zArch * radiusScale;
      const wakeProfile = 0.22 + 0.78 * Math.pow(sinEnv, 0.75);
      const trailLen = 6.6 * trailScale * wakeProfile;
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        const z = zBase - v * trailLen;
        const y = yBase * (1 - v * 0.14);
        const x = side * Math.pow(v, 0.75) * flareWidth * (0.28 + 0.72 * sinEnv);
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    const baseOffset = s * vertsPerSide;
    for (let iu = 0; iu < uSegs; iu++) {
      for (let iv = 0; iv < vSegs; iv++) {
        const a = baseOffset + iu * (vSegs + 1) + iv;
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

function createRibbonGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 20, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < pos.count; k++) {
    const tx = pos.getX(k) + 0.5;
    const w = pos.getY(k);
    const z = -0.35 - tx * 7.8;
    const y = 2.45 * 0.88 - Math.pow(tx, 1.35) * 0.85 + Math.sin(tx * 4.2) * 0.2 + w * (0.95 - tx * 0.55);
    const x = Math.sin(tx * 3.5) * 0.24 + w * 0.16;
    pos.setXYZ(k, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function mnMat(transparent = true, depthWrite = false, side: THREE.Side = THREE.DoubleSide): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ transparent, depthWrite, side, fog: false });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  if (transparent) m.forceSinglePass = true;
  return m;
}

function wrapInstGeo(src: THREE.BufferGeometry, attrName?: string, attr?: THREE.InstancedBufferAttribute): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  if (src.index) g.setIndex(src.index);
  for (const [k, v] of Object.entries(src.attributes)) g.setAttribute(k, v);
  if (attrName && attr) g.setAttribute(attrName, attr);
  g.instanceCount = 0;
  return g;
}

interface PoseSpec {
  roll: number;
  pitch: number;
  xOff: number;
  yOff: number;
  scaleMul: number;
  arcHalf: number;
  halfSpanY: number;
  zArch: number;
  trailScale: number;
  boomScale: number;
  seed: number;
  safeCenterY: number;
  contact: THREE.Vector3;
  pivotQuat: THREE.Quaternion;
}

interface BurstSlashSpec {
  dir: THREE.Vector3;
  quat: THREE.Quaternion;
  speed: number;
  scaleMul: number;
  delay: number;
  halfSpanY: number;
  sxMul: number;
  syMul: number;
  szMul: number;
}

interface ExplosionUnit {
  hitOffset: THREE.Vector3;
  scarQuat: THREE.Quaternion;
  burstSlashes: BurstSlashSpec[];
}

export class MacNhanFx {
  readonly group = new THREE.Group();
  active = false;
  private age = 0;
  private flightDist = 14;
  private worldScale = 1.0;
  private seed = 202607;

  private laneRoot = new THREE.Group();
  private impactGroup = new THREE.Group();
  private groundContactGroup = new THREE.Group();
  private cam = new THREE.Vector3(0, 10, 12);
  private invLaneQuat = new THREE.Quaternion();
  private camLocal = new THREE.Vector3();

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  // 11 draw calls cố định (0 khi rảnh)
  private bladeMesh!: THREE.InstancedMesh;
  private bladeAttr!: THREE.InstancedBufferAttribute;
  private auraMesh!: THREE.InstancedMesh;
  private auraAttr!: THREE.InstancedBufferAttribute;
  private inkMesh!: THREE.InstancedMesh;
  private inkAttr!: THREE.InstancedBufferAttribute;
  private ribbonMesh!: THREE.InstancedMesh;
  private ribbonAttr!: THREE.InstancedBufferAttribute;
  private trenchMesh!: THREE.Mesh;
  private contactMesh!: THREE.Mesh;
  private rocksMesh!: THREE.InstancedMesh;
  private inkLinesMesh!: THREE.InstancedMesh;
  private streaksMesh!: THREE.InstancedMesh;
  private streaksAttr!: THREE.InstancedBufferAttribute;
  private flashMesh!: THREE.InstancedMesh;
  private flashAttr!: THREE.InstancedBufferAttribute;
  private motesMesh!: THREE.InstancedMesh;
  private motesAttr!: THREE.InstancedBufferAttribute;

  // Dữ liệu hạt & pose tiền cấp phát (0 cấp phát trong update)
  private poses: PoseSpec[] = [];
  private explosions: ExplosionUnit[] = [];
  private activeSlashes: { active: boolean; z: number; fade: number; flyClamped: number; roll: number; xOff: number; yOff: number }[] = [];
  private vortexData: { theta: number; phi: number; startR: number; delay: number; spin: number; len: number }[] = [];
  private rocksData: { slashSlot: number; spawnP: number; x0: number; y0: number; zOffset: number; vx: number; vy: number; vz: number; rx0: number; ry0: number; rz0: number; rvx: number; rvy: number; rvz: number; scale: number; life: number }[] = [];
  private shatterData: { hitSlot: number; vx: number; vy: number; vz: number; scale: number; rotX: number; rotY: number; spinX: number; spinY: number }[] = [];
  private sparksData: { slashSlot: number; spawnP: number; x0: number; y0: number; vx: number; vy: number; vz: number; scale: number; life: number }[] = [];
  private needlesData: { slashSlot: number; phase: number; x: number; y: number; zLag: number; speed: number; lenScale: number; roll: number }[] = [];
  private inkLinesData: { slashSlot: number; phase: number; arcPos: number; sideOff: number; zLag: number; speed: number; lenScale: number; widthScale: number }[] = [];
  private spikeData: { hitSlot: number; dir: THREE.Vector3; len: number; width: number }[] = [];
  private impactInkData: { hitSlot: number; dir: THREE.Vector3; len: number; width: number }[] = [];
  private moteBase: { slashSlot: number; x: number; y: number; zLag: number; drift: number; yDrift: number; size: number; phase: number; kind: number }[] = [];
  private emberBase: { hitSlot: number; x: number; y: number; z: number; rise: number; sway: number; size: number; phase: number; kind: number }[] = [];

  // Biến tạm tiền cấp phát
  private readonly _m = new THREE.Matrix4();
  private readonly _mB = new THREE.Matrix4();
  private readonly _p = new THREE.Vector3();
  private readonly _s = new THREE.Vector3();
  private readonly _sB = new THREE.Vector3();
  private readonly _q = new THREE.Quaternion();
  private readonly _qB = new THREE.Quaternion();
  private readonly _e = new THREE.Euler();
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _dummy = new THREE.Object3D();
  private readonly _zero = new THREE.Vector3(0, 0, 0);

  constructor() {
    this.group.name = 'fx-mac-nhan-lien-boc';
    this.group.visible = false;
    this.group.add(this.laneRoot);
    this.laneRoot.add(this.impactGroup);
    this.laneRoot.add(this.groundContactGroup);
    for (let i = 0; i < AUTHORED_SLASHES; i++) {
      this.activeSlashes.push({ active: false, z: 0, fade: 0, flyClamped: 0, roll: 0, xOff: 0, yOff: 0 });
    }
    this.buildData();
    this.buildMeshes();
    this.hideAll();
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  private buildData(): void {
    // 26 sợi tụ khí xoắn vào tâm (nguyên bản demo)
    for (let i = 0; i < 26; i++) {
      this.vortexData.push({
        theta: (i / 26) * Math.PI * 2 + (this.rand() - 0.5) * 0.25,
        phi: (this.rand() - 0.5) * Math.PI * 0.65,
        startR: 1.8 + this.rand() * 2.0,
        delay: this.rand() * 0.16,
        spin: (i % 2 === 0 ? 1 : -1) * (1.2 + this.rand() * 0.9),
        len: 0.75 + this.rand() * 0.85,
      });
    }

    // 8 dáng lưỡi trăng khuyết nguyên bản từ demo
    const rawPoses = [
      { roll: 0.04, pitch: 0.0, xOff: 0.0, yOff: 0.15, scaleMul: 0.78, arcHalf: 0.92, halfSpanY: 2.05, zArch: 1.95, trailScale: 0.85, boomScale: 0.72, seed: 0.0 },
      { roll: -0.68, pitch: -0.04, xOff: 0.55, yOff: 0.35, scaleMul: 1.04, arcHalf: 1.32, halfSpanY: 2.45, zArch: 3.15, trailScale: 1.06, boomScale: 0.82, seed: 1.7 },
      { roll: 0.56, pitch: 0.04, xOff: -0.55, yOff: 0.45, scaleMul: 0.86, arcHalf: 0.84, halfSpanY: 1.9, zArch: 2.65, trailScale: 0.8, boomScale: 0.76, seed: 3.1 },
      { roll: -1.28, pitch: 0.05, xOff: 0.8, yOff: 0.65, scaleMul: 1.14, arcHalf: 1.42, halfSpanY: 2.65, zArch: 3.45, trailScale: 1.15, boomScale: 0.88, seed: 4.8 },
      { roll: 1.18, pitch: -0.05, xOff: -0.75, yOff: 0.55, scaleMul: 0.94, arcHalf: 1.24, halfSpanY: 2.55, zArch: 2.25, trailScale: 0.96, boomScale: 0.8, seed: 6.2 },
      { roll: -0.36, pitch: 0.03, xOff: 0.3, yOff: 0.25, scaleMul: 0.82, arcHalf: 0.76, halfSpanY: 1.8, zArch: 2.95, trailScale: 0.88, boomScale: 0.78, seed: 7.9 },
      { roll: 0.38, pitch: -0.04, xOff: -0.35, yOff: 0.35, scaleMul: 1.08, arcHalf: 1.28, halfSpanY: 2.5, zArch: 2.85, trailScale: 1.08, boomScale: 0.86, seed: 9.4 },
      { roll: -0.14, pitch: 0.0, xOff: 0.0, yOff: 0.25, scaleMul: 1.24, arcHalf: 1.38, halfSpanY: 2.75, zArch: 3.55, trailScale: 1.22, boomScale: 1.22, seed: 11.2 },
    ];
    for (const p of rawPoses) {
      const verticalReach = p.halfSpanY * 1.05 * Math.abs(Math.cos(p.roll)) + 0.35;
      const safeCenterY = Math.max(1.85, verticalReach + 0.28) + p.yOff;
      const pivotQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch, 0, p.roll));
      const contact = new THREE.Vector3(0, -p.halfSpanY, 0).applyQuaternion(pivotQuat).add(new THREE.Vector3(p.xOff, safeCenterY, 0));
      this.poses.push({ ...p, safeCenterY, contact, pivotQuat });
    }

    // 64 đá rãnh bật nảy
    for (let i = 0; i < 64; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      this.rocksData.push({
        slashSlot: i % AUTHORED_SLASHES,
        spawnP: this.rand() * 0.92,
        x0: side * (0.28 + this.rand() * 0.65),
        y0: 0.1 + this.rand() * 0.18,
        zOffset: (this.rand() - 0.5) * 0.8,
        vx: side * (1.4 + this.rand() * 3.0),
        vy: 3.0 + this.rand() * 4.5,
        vz: -(1.2 + this.rand() * 3.5),
        rx0: this.rand() * 6,
        ry0: this.rand() * 6,
        rz0: this.rand() * 6,
        rvx: (this.rand() - 0.5) * 14,
        rvy: (this.rand() - 0.5) * 14,
        rvz: (this.rand() - 0.5) * 14,
        scale: 0.45 + this.rand() * 1.1,
        life: 0.46 + this.rand() * 0.34,
      });
    }

    // 88 tia lửa
    for (let i = 0; i < 88; i++) {
      this.sparksData.push({
        slashSlot: i % AUTHORED_SLASHES,
        spawnP: this.rand() * 0.95,
        x0: (this.rand() - 0.5) * 0.85,
        y0: 0.1 + this.rand() * 0.55,
        vx: (this.rand() - 0.5) * 4.2,
        vy: 1.6 + this.rand() * 4.4,
        vz: -(7 + this.rand() * 10),
        scale: 0.55 + this.rand() * 1.15,
        life: 0.16 + this.rand() * 0.24,
      });
    }

    // 64 tia kim
    for (let i = 0; i < 64; i++) {
      this.needlesData.push({
        slashSlot: i % AUTHORED_SLASHES,
        phase: this.rand(),
        x: (this.rand() - 0.5) * 2.6,
        y: 0.4 + this.rand() * 4.2,
        zLag: -(0.7 + this.rand() * 7.5),
        speed: 4.5 + this.rand() * 7.5,
        lenScale: 0.55 + this.rand() * 1.35,
        roll: this.rand() * Math.PI,
      });
    }

    // 112 vệt tốc độ mực
    for (let i = 0; i < 112; i++) {
      const slashSlot = i % AUTHORED_SLASHES;
      const localIdx = Math.floor(i / AUTHORED_SLASHES);
      const frac = (localIdx / 13) * 2 - 1;
      this.inkLinesData.push({
        slashSlot,
        phase: this.rand(),
        arcPos: frac * (0.75 + this.rand() * 0.35),
        sideOff: (localIdx % 2 === 0 ? 1 : -1) * (0.28 + this.rand() * 0.62),
        zLag: -(0.8 + this.rand() * 7.2),
        speed: 4.0 + this.rand() * 5.5,
        lenScale: 0.75 + this.rand() * 1.25,
        widthScale: 0.75 + this.rand() * 0.85,
      });
    }

    // 320 hạt mực/kim đuôi
    for (let i = 0; i < 320; i++) {
      this.moteBase.push({
        slashSlot: i % AUTHORED_SLASHES,
        x: (this.rand() - 0.5) * 3.0,
        y: 0.25 + this.rand() * 4.2,
        zLag: -(0.3 + this.rand() * 8.5),
        drift: 0.65 + this.rand() * 1.35,
        yDrift: (this.rand() - 0.4) * 0.85,
        size: i % 3 === 0 ? 0.16 + this.rand() * 0.14 : 0.08 + this.rand() * 0.09,
        phase: this.rand() * Math.PI * 2,
        kind: i % 3 === 0 ? 1 : 0,
      });
    }

    // 8 đợt nổ liên hoàn tại mục tiêu (5 lưỡi phụ mỗi đợt = 40 lưỡi)
    const burstSpecs = [
      { trailScale: 0.72, halfSpanY: 1.55, zArch: 1.35 },
      { trailScale: 0.42, halfSpanY: 1.35, zArch: 1.85 },
      { trailScale: 0.62, halfSpanY: 1.15, zArch: 1.65 },
      { trailScale: 0.88, halfSpanY: 1.75, zArch: 1.1 },
      { trailScale: 0.5, halfSpanY: 0.98, zArch: 1.45 },
    ];
    const fanAngles = [
      { yaw: -1.35, elev: 0.42, roll: 0.85, speed: 9.2, scaleMul: 0.88, delay: 0.0 },
      { yaw: 1.28, elev: 0.56, roll: -0.92, speed: 10.6, scaleMul: 0.78, delay: 0.02 },
      { yaw: 0.12, elev: 0.88, roll: 0.22, speed: 11.4, scaleMul: 1.02, delay: 0.01 },
      { yaw: -0.68, elev: 0.22, roll: -1.38, speed: 8.4, scaleMul: 0.68, delay: 0.04 },
      { yaw: 0.76, elev: 0.26, roll: 1.42, speed: 9.8, scaleMul: 0.94, delay: 0.03 },
    ];
    const tmpObj = new THREE.Object3D();
    const tmpRollQ = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);

    for (let i = 0; i < AUTHORED_SLASHES; i++) {
      const pose = this.poses[i]!;
      const hitOffset = new THREE.Vector3(pose.xOff * 0.35, pose.yOff * 0.3, i % 2 === 0 ? -0.18 : 0.18);
      const scarQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, 0.1, pose.roll + Math.PI * 0.5));
      const burstSlashes: BurstSlashSpec[] = [];
      const hitYawShift = ((i % 4) - 1.5) * 0.32;
      for (let k = 0; k < 5; k++) {
        const spec = burstSpecs[(i + k) % burstSpecs.length]!;
        const tpl = fanAngles[k]!;
        const yaw = tpl.yaw + hitYawShift + (this.rand() - 0.5) * 0.45;
        const elev = Math.max(0.14, Math.min(1.08, tpl.elev + (this.rand() - 0.5) * 0.28));
        const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev)).normalize();
        tmpObj.position.set(0, 0, 0);
        tmpObj.lookAt(dir);
        const rollAngle = tpl.roll + pose.roll * 0.45 + (this.rand() - 0.5) * 0.5;
        tmpRollQ.setFromAxisAngle(zAxis, rollAngle);
        const quat = tmpObj.quaternion.clone().multiply(tmpRollQ);
        burstSlashes.push({
          dir,
          quat,
          speed: tpl.speed * (0.85 + this.rand() * 0.35),
          scaleMul: tpl.scaleMul * (0.82 + this.rand() * 0.36),
          delay: tpl.delay,
          halfSpanY: spec.halfSpanY,
          sxMul: 0.95,
          syMul: spec.halfSpanY / 2.45,
          szMul: spec.trailScale,
        });
      }
      this.explosions.push({ hitOffset, scarQuat, burstSlashes });
    }

    // 72 gai đâm sáng + 48 gai mực va chạm
    for (let i = 0; i < 72; i++) {
      const hitSlot = i % AUTHORED_SLASHES;
      const bursts = this.explosions[hitSlot]!.burstSlashes;
      const dir = bursts[Math.floor(i / 8) % bursts.length]!.dir
        .clone()
        .add(new THREE.Vector3((this.rand() - 0.5) * 0.34, (this.rand() - 0.5) * 0.28, (this.rand() - 0.5) * 0.34))
        .normalize();
      this.spikeData.push({ hitSlot, dir, len: 0.45 + this.rand() * 0.7, width: 0.35 + this.rand() * 0.48 });
    }
    for (let i = 0; i < 48; i++) {
      const hitSlot = i % AUTHORED_SLASHES;
      const bursts = this.explosions[hitSlot]!.burstSlashes;
      const dir = bursts[Math.floor(i / 8) % bursts.length]!.dir
        .clone()
        .add(new THREE.Vector3((this.rand() - 0.5) * 0.28, (this.rand() - 0.5) * 0.24, (this.rand() - 0.5) * 0.28))
        .normalize();
      this.impactInkData.push({ hitSlot, dir, len: 0.45 + this.rand() * 0.65, width: 0.36 + this.rand() * 0.42 });
    }

    // 96 đá vỡ va chạm
    for (let i = 0; i < 96; i++) {
      const yaw = (this.rand() - 0.5) * Math.PI * 1.95;
      const pitch = -0.05 + this.rand() * 1.25;
      const speed = 4.2 + this.rand() * 11.2;
      this.shatterData.push({
        hitSlot: i % AUTHORED_SLASHES,
        vx: Math.sin(yaw) * Math.cos(pitch) * speed,
        vy: Math.sin(pitch) * speed + 2.4,
        vz: Math.cos(yaw) * Math.cos(pitch) * speed * 1.15,
        scale: 0.4 + this.rand() * 0.98,
        rotX: this.rand() * 6.28,
        rotY: this.rand() * 6.28,
        spinX: (this.rand() - 0.5) * 16,
        spinY: (this.rand() - 0.5) * 16,
      });
    }

    // 128 tàn bay sau va chạm
    for (let i = 0; i < 128; i++) {
      const ang = this.rand() * Math.PI * 2;
      const rad = 0.3 + this.rand() * 4.6;
      this.emberBase.push({
        hitSlot: i % AUTHORED_SLASHES,
        x: Math.cos(ang) * rad,
        y: -0.4 + this.rand() * 3.0,
        z: Math.sin(ang) * rad + 0.5,
        rise: 0.8 + this.rand() * 1.8,
        sway: (this.rand() - 0.5) * 1.1,
        size: 0.1 + this.rand() * 0.16,
        phase: this.rand() * 6.28,
        kind: i % 2 === 0 ? 1 : 0,
      });
    }
  }

  private buildMeshes(): void {
    const noiseTex = getSharedNoiseTexture();

    // 1. Thân lưỡi trăng khuyết khối 3D (8 đạo chính + 40 lưỡi bùng nổ)
    const bladeSrc = createVolumetricCrescentGeometry(16, 4, { trailScale: 1, radiusScale: 1, flareWidth: 0.24, arcHalf: 1.15, halfSpanY: 2.45, zArch: 2.65 });
    this.bladeAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLADES * 2), 2);
    const bladeGeo = wrapInstGeo(bladeSrc, 'aBlade', this.bladeAttr);
    this.geos.push(bladeSrc, bladeGeo);
    const bladeMat = this.buildBladeMaterial(noiseTex);
    this.mats.push(bladeMat);
    this.bladeMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, MAX_BLADES);
    this.bladeMesh.frustumCulled = false;
    this.bladeMesh.renderOrder = 3;
    this.laneRoot.add(this.bladeMesh);

    // 2. Lớp hào quang loang mực mềm (8 đạo chính)
    const auraSrc = createVolumetricCrescentGeometry(12, 3, { singleShell: true, trailScale: 1.1, radiusScale: 1.045, flareWidth: 0.54, arcHalf: 1.15, halfSpanY: 2.45, zArch: 2.65 });
    this.auraAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_AURA * 2), 2);
    const auraGeo = wrapInstGeo(auraSrc, 'aAura', this.auraAttr);
    this.geos.push(auraSrc, auraGeo);
    const auraMat = this.buildAuraMaterial(noiseTex);
    this.mats.push(auraMat);
    this.auraMesh = new THREE.InstancedMesh(auraGeo, auraMat, MAX_AURA);
    this.auraMesh.frustumCulled = false;
    this.auraMesh.renderOrder = 4;
    this.laneRoot.add(this.auraMesh);

    // 3. Lớp mực tàu đậm trong thân lưỡi (8 đạo chính + 40 lưỡi bùng nổ)
    const inkSrc = createVolumetricCrescentGeometry(14, 3, { singleShell: true, trailScale: 0.88, radiusScale: 0.96, flareWidth: 0.3, arcHalf: 1.15, halfSpanY: 2.45, zArch: 2.65 });
    this.inkAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLADES * 2), 2);
    const inkGeo = wrapInstGeo(inkSrc, 'aInk', this.inkAttr);
    this.geos.push(inkSrc, inkGeo);
    const inkMat = this.buildInkMaterial(noiseTex);
    this.mats.push(inkMat);
    this.inkMesh = new THREE.InstancedMesh(inkGeo, inkMat, MAX_BLADES);
    this.inkMesh.frustumCulled = false;
    this.inkMesh.renderOrder = 2;
    this.laneRoot.add(this.inkMesh);

    // 4. Dải lụa thư pháp đuôi lưỡi (8 đạo chính)
    const ribSrc = createRibbonGeometry();
    this.ribbonAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RIBBON * 2), 2);
    const ribGeo = wrapInstGeo(ribSrc, 'aRib', this.ribbonAttr);
    this.geos.push(ribSrc, ribGeo);
    const ribMat = this.buildRibbonMaterial();
    this.mats.push(ribMat);
    this.ribbonMesh = new THREE.InstancedMesh(ribGeo, ribMat, MAX_RIBBON);
    this.ribbonMesh.frustumCulled = false;
    this.ribbonMesh.renderOrder = 4;
    this.laneRoot.add(this.ribbonMesh);

    // 5. Rãnh xé mạch đất
    const trenchGeo = new THREE.PlaneGeometry(8.4, 1, 1, 1);
    trenchGeo.rotateX(-Math.PI / 2);
    this.geos.push(trenchGeo);
    const trenchMat = this.buildTrenchMaterial();
    this.mats.push(trenchMat);
    this.trenchMesh = new THREE.Mesh(trenchGeo, trenchMat);
    this.trenchMesh.position.y = 0.03;
    this.trenchMesh.renderOrder = 1;
    this.laneRoot.add(this.trenchMesh);

    // 6. Vết cày mũi lưỡi + đường rãnh phát sáng mặt đất (gộp 2 tấm bám mũi thành 1 draw call không z-fighting)
    const contactGeo = new THREE.PlaneGeometry(4.0, 15.2, 1, 1);
    contactGeo.rotateX(-Math.PI / 2);
    contactGeo.translate(0, 0.065, -5.85);
    this.geos.push(contactGeo);
    const contactMat = this.buildContactMaterial();
    this.mats.push(contactMat);
    this.contactMesh = new THREE.Mesh(contactGeo, contactMat);
    this.contactMesh.renderOrder = 4;
    this.groundContactGroup.add(this.contactMesh);

    // 7. 64 đá mực rãnh + 96 đá vỡ va chạm
    const rockSrc = createWatertightRockGeometry(0.16, 0.14, 0.15);
    const rockGeo = wrapInstGeo(rockSrc);
    this.geos.push(rockSrc, rockGeo);
    const rockMat = this.buildRockMaterial();
    this.mats.push(rockMat);
    this.rocksMesh = new THREE.InstancedMesh(rockGeo, rockMat, MAX_ROCKS);
    this.rocksMesh.frustumCulled = false;
    this.laneRoot.add(this.rocksMesh);

    // 8. 112 vệt tốc độ mực + 48 gai mực va chạm
    const inkLineSrc = new THREE.PlaneGeometry(0.28, 6.2);
    inkLineSrc.rotateX(Math.PI / 2);
    const inkLineGeo = wrapInstGeo(inkLineSrc);
    this.geos.push(inkLineSrc, inkLineGeo);
    const inkLineMat = this.buildInkLineMaterial();
    this.mats.push(inkLineMat);
    this.inkLinesMesh = new THREE.InstancedMesh(inkLineGeo, inkLineMat, MAX_INK_LINES);
    this.inkLinesMesh.frustumCulled = false;
    this.inkLinesMesh.renderOrder = 4;
    this.laneRoot.add(this.inkLinesMesh);

    // 9. 88 tia lửa + 64 tia kim + 72 gai đâm + 26 sợi tụ khí
    const streakSrc = new THREE.PlaneGeometry(1, 1);
    streakSrc.rotateX(Math.PI / 2);
    this.streaksAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS * 2), 2);
    const streakGeo = wrapInstGeo(streakSrc, 'aStreak', this.streaksAttr);
    this.geos.push(streakSrc, streakGeo);
    const streakMat = this.buildStreakMaterial();
    this.mats.push(streakMat);
    this.streaksMesh = new THREE.InstancedMesh(streakGeo, streakMat, MAX_STREAKS);
    this.streaksMesh.frustumCulled = false;
    this.streaksMesh.renderOrder = 5;
    this.laneRoot.add(this.streaksMesh);

    // 10. 8 vết sẹo chém + 1 chớp phóng + 1 vòng mực mặt đất
    const flashSrc = new THREE.PlaneGeometry(1, 1);
    this.flashAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLASH * 3), 3);
    const flashGeo = wrapInstGeo(flashSrc, 'aFlash', this.flashAttr);
    this.geos.push(flashSrc, flashGeo);
    const flashMat = this.buildFlashMaterial();
    this.mats.push(flashMat);
    this.flashMesh = new THREE.InstancedMesh(flashGeo, flashMat, MAX_FLASH);
    this.flashMesh.frustumCulled = false;
    this.flashMesh.renderOrder = 6;
    this.laneRoot.add(this.flashMesh);

    // 11. 320 hạt mực/kim đuôi + 128 tàn bay va chạm (instanced billboard quad, chuẩn WebGPU & WebGL2)
    const moteSrc = new THREE.PlaneGeometry(1, 1);
    this.motesAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MOTES * 3), 3);
    const moteGeo = wrapInstGeo(moteSrc, 'aMote', this.motesAttr);
    this.geos.push(moteSrc, moteGeo);
    const moteMat = this.buildMoteMaterial();
    this.mats.push(moteMat);
    this.motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, MAX_MOTES);
    this.motesMesh.frustumCulled = false;
    this.motesMesh.renderOrder = 6;
    this.laneRoot.add(this.motesMesh);
  }

  private buildBladeMaterial(noiseTex: THREE.DataTexture): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const inst = instancedBufferAttribute(this.bladeAttr) as N; // x fade, y timeOff
    const st = uv();
    const u = st.x;
    const v = st.y;
    const tLoc = uMn.time.add(inst.y);
    const nA = texture(noiseTex, vec2(u.mul(1.75), v.mul(0.36).sub(tLoc.mul(1.15)))).toVar();
    const nB = texture(noiseTex, vec2(u.mul(3.4).add(0.37), v.mul(0.62).sub(tLoc.mul(1.85)))).toVar();
    const bristle1 = nA.r;
    const bristle2 = nB.g;
    const washMist = nA.b;

    const centerWeight = sin(u.mul(Math.PI));
    const edgeThick = mix(float(0.05), float(0.125), centerWeight);
    const edgeDist = v.add(bristle1.sub(0.5).mul(0.022));
    const hotEdge = invSmooth(edgeThick, 0, edgeDist).toVar();
    const razorRim = invSmooth(edgeThick.mul(0.42), 0, edgeDist).toVar();

    const tailFade = invSmooth(1.0, 0.06, v.add(washMist.sub(0.5).mul(0.42)));
    // Khi lưỡi tan (`inst.x` giảm dần 1→0), đẩy ngưỡng phi bạch tăng lên để nét mực xé tưa thành sợi cọ khô thay vì mờ đều
    const dis = clamp(float(1).sub(inst.x), 0, 1);
    const phiBachThreshold = mix(float(0.28), float(0.46), clamp(uMn.sharp.sub(0.4).mul(0.45), 0, 1)).add(dis.mul(0.36));
    const bristleVal = bristle1.mul(0.62).add(bristle2.mul(0.38)).toVar();
    const inkBristle = smoothstep(phiBachThreshold, phiBachThreshold.add(0.22), bristleVal).toVar();
    const tearGlint = inkBristle.mul(invSmooth(phiBachThreshold.add(0.34), phiBachThreshold.add(0.1), bristleVal)).mul(dis);
    const inkBody = tailFade.mul(inkBristle.mul(0.76).add(0.28));
    const tipFeather = smoothstep(0, 0.08, u).mul(invSmooth(1, 0.92, u));

    let bodyCol: N = mix(vec3(uMn.mist), vec3(uMn.mid), smoothstep(0.22, 0.82, washMist).mul(0.84));
    // Vai mực tàu đậm ngay sát sau mép sắc (`v = 0,07..0,42`) giúp lưỡi cắt tách khối rõ rệt trên giấy tuyên sáng (`darkMode = 0`)
    const inkShoulder = smoothstep(0.05, 0.14, v).mul(invSmooth(0.44, 0.16, v)).mul(float(1).sub(uMn.darkMode));
    const heavyInk = smoothstep(0.06, 0.22, v).mul(invSmooth(0.75, 0.16, v)).mul(inkBristle.mul(0.58).add(0.42));
    bodyCol = mix(bodyCol, vec3(uMn.ink), clamp(heavyInk.mul(mix(float(0.95), float(0.72), uMn.darkMode)).add(inkShoulder.mul(0.52)), 0, 1));
    const dryBrushLight = smoothstep(0.68, 0.92, bristle2).mul(invSmooth(0.85, 0.08, v));
    bodyCol = mix(bodyCol, mix(vec3(uMn.core), vec3(uMn.spark), 0.55), clamp(dryBrushLight.mul(mix(float(0.48), float(0.65), uMn.darkMode)).add(tearGlint.mul(0.6)), 0, 1));

    // Thủy Mặc giữ mép vàng kim cổ sắc lẹm (tránh trắng hòa giấy), phong cách tối giữ lõi sáng HDR nguyên bản
    const tipCol = mix(mix(vec3(uMn.spark).mul(1.18), vec3(uMn.core), 0.35), vec3(uMn.core).mul(uMn.darkMode.mul(0.35).add(1.15)), uMn.darkMode);
    const edgeCol = mix(vec3(uMn.spark), tipCol, razorRim);
    const col = mix(bodyCol, edgeCol, clamp(hotEdge.mul(0.95).add(razorRim.mul(0.6)), 0, 1));
    const alpha = clamp(hotEdge.mul(1.15).add(inkBody.mul(0.94)).add(inkShoulder.mul(0.22)).mul(tipFeather), 0, 1).mul(inst.x);

    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha, 0, 1);
    m.name = 'fx-macnhan-blade';
    markBloom(m, 0.32 * VFX_BLOOM_K);
    return m;
  }

  private buildAuraMaterial(noiseTex: THREE.DataTexture): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const inst = instancedBufferAttribute(this.auraAttr) as N;
    const st = uv();
    const u = st.x;
    const v = st.y;
    const tLoc = uMn.time.add(inst.y);
    const n = texture(noiseTex, vec2(u.mul(0.85), v.mul(0.28).sub(tLoc.mul(0.75)))).b;
    const centerW = sin(u.mul(Math.PI));
    const edgeBleed = exp(v.mul(-3.8)).mul(centerW.mul(0.45).add(0.55));
    const softWash = invSmooth(0.96, 0, v.add(n.sub(0.5).mul(0.3))).mul(0.24);
    const tipMask = smoothstep(0, 0.1, u).mul(invSmooth(1, 0.9, u));
    const alpha = edgeBleed.mul(0.38).add(softWash).mul(tipMask).mul(inst.x);
    let col: N = mix(vec3(uMn.mist), vec3(uMn.mid), exp(v.mul(-5)).mul(0.75));
    col = mix(col, vec3(uMn.spark), exp(v.mul(-11)).mul(uMn.darkMode.mul(0.45).add(0.35)));
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha, 0, 1);
    m.name = 'fx-macnhan-aura';
    return m;
  }

  private buildInkMaterial(noiseTex: THREE.DataTexture): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const inst = instancedBufferAttribute(this.inkAttr) as N;
    const st = uv();
    const u = st.x;
    const v = st.y;
    const tLoc = uMn.time.add(inst.y);
    const bandMask = smoothstep(0.08, 0.2, v).mul(invSmooth(0.88, 0.3, v));
    const arcMask = smoothstep(0.06, 0.2, u).mul(invSmooth(0.94, 0.8, u));
    const shape = texture(noiseTex, vec2(u.mul(1.35), v.mul(0.48).sub(tLoc.mul(0.95)))).a;
    // Khi lớp mực tan (`inst.x` < 1), ngưỡng cắt tăng để mực tưa dần thành đốm nét khô thay vì mờ đều
    const cut = float(0.48).add(clamp(float(1).sub(inst.x), 0, 1).mul(0.34));
    const alpha = smoothstep(cut, cut.add(0.14), shape).mul(bandMask).mul(arcMask).mul(0.88).mul(inst.x);
    m.colorNode = vec3(uMn.ink);
    m.opacityNode = clamp(alpha, 0, 1);
    m.name = 'fx-macnhan-ink';
    return m;
  }

  private buildRibbonMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const inst = instancedBufferAttribute(this.ribbonAttr) as N;
    const st = uv();
    const t = st.x;
    const w = abs(st.y.sub(0.5)).mul(2).toVar();
    const tLoc = uMn.time.add(inst.y);
    const n = snoise2(vec2(t.mul(5.2).sub(tLoc.mul(8.5)), st.y.mul(4.5)));
    const alpha = invSmooth(1, 0, w.add(n.mul(0.4))).mul(smoothstep(0, 0.12, t)).mul(invSmooth(1, 0.15, t)).mul(0.56).mul(inst.x);
    const baseCol = mix(vec3(uMn.ink), vec3(uMn.mid), uMn.darkMode.mul(0.35).add(0.45));
    const col = mix(baseCol, vec3(uMn.spark), invSmooth(0.55, 0, w).mul(0.35));
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha, 0, 1);
    m.name = 'fx-macnhan-ribbon';
    return m;
  }

  private buildTrenchMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const lp = positionGeometry as N;
    const lx = lp.x;
    const z = lp.z.mul(uMn.trenchLen).add(uMn.trenchCenterZ).toVar();
    const inSpan = step(z, uMn.bladeTipZ).mul(step(uMn.startZ.sub(0.5), z));
    const distBehind = max(float(0), uMn.bladeTipZ.sub(z)).toVar();
    const x = abs(lx.sub(uMn.contactX.mul(float(1).sub(smoothstep(0, 3.5, distBehind))))).toVar();
    const startCap = smoothstep(uMn.startZ.sub(0.5), uMn.startZ.add(0.7), z);
    const frontCap = invSmooth(uMn.bladeTipZ, uMn.bladeTipZ.sub(0.55), z).toVar();
    const edgeNoise = snoise2(vec2(z.mul(0.75), 1.7)).mul(0.36).add(snoise2(vec2(z.mul(2.1), 4.2)).mul(0.16));
    const width = edgeNoise.add(1.15).mul(frontCap.mul(0.86).add(0.14)).toVar();
    const trenchMask = invSmooth(width, width.mul(0.12), x).mul(startCap).mul(invSmooth(uMn.bladeTipZ, uMn.bladeTipZ.sub(0.18), z)).mul(inSpan).toVar();
    const cracks = invSmooth(0.14, 0.02, abs(snoise2(vec2(lx.mul(2.4), z.mul(1.45)))));
    const recency = exp(distBehind.mul(-0.09)).toVar();
    const thinFissure = invSmooth(0.06, 0, x).mul(recency).mul(frontCap).mul(inSpan).toVar();
    const col = vec3(uMn.ink)
      .add(mix(vec3(uMn.mid), vec3(uMn.spark), 0.45).mul(cracks.mul(recency).mul(1.15)))
      .add(vec3(uMn.spark).mul(thinFissure.mul(0.95)));
    const alpha = clamp(trenchMask.mul(0.86).add(thinFissure.mul(0.35)), 0, 1).mul(uMn.trenchFade);
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha, 0, 1);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    m.name = 'fx-macnhan-trench';
    return m;
  }

  private buildContactMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const lp = positionGeometry as N;
    const lx = lp.x;
    const lz = lp.z;
    // Phần 1: đường rãnh phát sáng (`seamMaterial`, x trong [-0,35..0,35], lz trong [-maxTrailLen..0])
    const distBehind = lz.negate().toVar();
    const inSeam = step(0, distBehind).mul(step(distBehind, uMn.maxTrailLen));
    const tailToHead = clamp(float(1).sub(distBehind.div(max(uMn.maxTrailLen, 0.1))), 0, 1).toVar();
    const frontPinch = smoothstep(0, 0.035, float(1).sub(tailToHead));
    const needleProfile = safePow(tailToHead, 1.85).toVar();
    const curHalfW = max(float(0.015), needleProfile.mul(frontPinch.mul(0.55).add(0.45)));
    const sx = abs(lx.div(0.35));
    const flicker = snoise2(vec2(distBehind.mul(2.2).sub(uMn.time.mul(16)), 2.0)).mul(0.08).mul(needleProfile);
    const nx = max(float(0), sx.sub(abs(flicker).mul(0.2))).div(curHalfW).toVar();
    const coreLine = invSmooth(0.45, 0, nx).toVar();
    const tightHalo = exp(nx.mul(-3.4)).mul(0.55);
    const seamAlpha = clamp(coreLine.add(tightHalo).mul(smoothstep(0, 0.07, tailToHead)), 0, 1)
      .mul(smoothstep(0, 0.33, distBehind))
      .mul(inSeam)
      .toVar();
    const seamCol = mix(vec3(uMn.ink), mix(vec3(uMn.spark), vec3(uMn.core), 0.6), coreLine.mul(0.9));

    // Phần 2: sóng cày mũi lưỡi (`headPlowMat`, ax < 1.9, behindTip < 3.25)
    const ax = abs(lx).toVar();
    const inset = ax.mul(ax).mul(0.27);
    const frontFade = smoothstep(inset, inset.add(0.47), distBehind).toVar();
    const dz = distBehind.add(0.12).toVar();
    const n1 = snoise2(vec2(lx.mul(2.8), dz.mul(2.2).sub(uMn.time.mul(15)))).toVar();
    const n2 = snoise2(vec2(lx.mul(6.2).add(3.1), dz.mul(4.0).sub(uMn.time.mul(22))));
    const noseDist = length(vec2(ax.mul(1.45), distBehind.sub(0.36).mul(0.92))).toVar();
    const nosePool = exp(noseDist.mul(n1.mul(-0.42).add(2.65).negate()));
    const wingActive = smoothstep(-0.32, 0.18, dz).mul(invSmooth(3.15, 0.45, dz));
    const bowCurve = safePow(max(float(0), dz.add(0.12)), 0.74).mul(0.64).add(0.14);
    const bowWing = exp(abs(ax.sub(bowCurve).add(n1.mul(0.11))).mul(-5.2)).mul(wingActive).mul(smoothstep(-0.3, 0.7, n2).mul(0.45).add(0.65)).toVar();
    const plowAlpha = clamp(nosePool.mul(0.75).add(bowWing.mul(0.8)), 0, 1)
      .mul(invSmooth(1.88, 1.15, ax))
      .mul(frontFade)
      .mul(invSmooth(3.25, 1.8, dz))
      .toVar();
    let plowCol: N = mix(vec3(uMn.ink), vec3(uMn.mid), bowWing.mul(0.75));
    plowCol = mix(plowCol, vec3(uMn.spark), exp(noseDist.mul(-4.8)).mul(0.85));

    const totalA = clamp(max(seamAlpha, plowAlpha), 0, 1).mul(uMn.contactFade);
    const mixW = clamp(seamAlpha.div(max(seamAlpha.add(plowAlpha), 1e-4)), 0, 1);
    m.colorNode = softCapHDR(mix(plowCol, seamCol, mixW));
    m.opacityNode = clamp(totalA, 0, 1);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    m.name = 'fx-macnhan-contact';
    markBloom(m, 0.25 * VFX_BLOOM_K);
    return m;
  }

  private buildRockMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(false, true, THREE.FrontSide);
    const nv = normalView;
    const ndl = clamp(dot(nv, vec3(0.45, 0.78, 0.42)).mul(0.5).add(0.5), 0, 1);
    const rim = safePow(float(1).sub(clamp(abs(nv.z), 0, 1)), 2.4).mul(0.34);
    const base = mix(vec3(uMn.ink), vec3(uMn.mist), ndl.mul(0.52).add(0.1)).add(mix(vec3(uMn.mid), vec3(uMn.spark), 0.35).mul(rim));
    m.colorNode = softCapHDR(base);
    m.name = 'fx-macnhan-rock';
    return m;
  }

  private buildInkLineMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const st = uv();
    const taper = mix(float(0.18), float(1.0), smoothstep(0, 0.72, st.y));
    const x = abs(st.x.mul(2).sub(1).div(taper)).toVar();
    const coverage = invSmooth(0.96, 0.74, x).mul(smoothstep(0, 0.14, st.y)).mul(invSmooth(1, 0.84, st.y));
    const rim = smoothstep(0.42, 0.84, x);
    const a = coverage.mul(mix(float(0.94), float(0.65), rim));
    m.colorNode = mix(vec3(uMn.ink), vec3(uMn.mid), rim.mul(0.55));
    m.opacityNode = clamp(a, 0, 1);
    m.name = 'fx-macnhan-inkline';
    return m;
  }

  private buildStreakMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const inst = instancedBufferAttribute(this.streaksAttr) as N; // x alpha, y kind (0 spark, 1 needle, 2 piercingSpike, 3 vortex)
    const st = uv();
    const ax = abs(st.x.sub(0.5)).mul(2).toVar();
    const k = inst.y;
    const is1 = step(0.5, k).mul(step(k, 1.5));
    const is2 = step(1.5, k).mul(step(k, 2.5));
    const is3 = step(2.5, k);
    const is0 = step(k, 0.5);

    // kind 0: spark
    const a0 = invSmooth(1, 0, ax).mul(smoothstep(0, 0.25, st.y)).mul(invSmooth(1, 0.3, st.y)).toVar();
    const c0 = mix(vec3(uMn.spark), vec3(uMn.core), a0.mul(0.72));

    // kind 1: needle
    const w1 = invSmooth(1, 0, ax).toVar();
    const a1 = w1.mul(smoothstep(0, 0.3, st.y)).mul(invSmooth(1, 0.2, st.y)).mul(0.85);
    const c1 = mix(vec3(uMn.mid), vec3(uMn.core), w1.mul(0.65));

    // kind 2: piercing spike
    const w2 = invSmooth(1, 0, ax).toVar();
    const a2 = w2.mul(smoothstep(0, 0.14, st.y)).mul(invSmooth(1, 0.08, st.y)).mul(0.95);
    const c2 = mix(vec3(uMn.mid), vec3(uMn.spark), w2.mul(0.8));

    // kind 3: anticipation vortex strand
    const edge3 = safePow(sin(st.x.mul(Math.PI)), 1.5);
    const len3 = smoothstep(0, 0.18, st.y).mul(invSmooth(1, 0.18, st.y));
    const tip3 = smoothstep(0.55, 0.95, st.y);
    const a3 = edge3.mul(len3);
    const c3 = mix(mix(vec3(uMn.ink), vec3(uMn.mid).mul(1.15), uMn.darkMode.mul(0.65)), vec3(uMn.spark).mul(uMn.darkMode.mul(0.35).add(1)), tip3.mul(0.72));

    const col = c0.mul(is0).add(c1.mul(is1)).add(c2.mul(is2)).add(c3.mul(is3));
    const alpha = a0.mul(is0).add(a1.mul(is1)).add(a2.mul(is2)).add(a3.mul(is3)).mul(inst.x);
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha, 0, 1);
    m.name = 'fx-macnhan-streak';
    markBloom(m, 0.36 * VFX_BLOOM_K);
    return m;
  }

  private buildFlashMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const inst = instancedBufferAttribute(this.flashAttr) as N; // x phase, y alpha, z kind (0 scar, 1 telegraph, 2 groundRing)
    const p = uv().sub(0.5).mul(2).toVar();
    const phase = inst.x;
    const alphaIn = inst.y;
    const k = inst.z;
    const is0 = step(k, 0.5);
    const is1 = step(0.5, k).mul(step(k, 1.5));
    const is2 = step(1.5, k);

    // kind 0: razor slash scar (kẹp mượt cả 2 trục để không lộ cạnh tứ giác)
    const spanMask = invSmooth(1, 0.1, abs(p.x)).mul(invSmooth(1, 0.65, abs(p.y)));
    const n0 = snoise2(vec2(p.x.mul(8), phase.mul(6))).mul(0.05);
    const razorCore = exp(abs(p.y.add(n0)).mul(mix(float(26), float(13), phase).negate())).mul(spanMask).toVar();
    const inkEdge = exp(abs(p.y.add(n0.mul(1.4))).mul(mix(float(8.5), float(4.8), phase).negate())).mul(spanMask).mul(0.72);
    const a0 = clamp(razorCore.add(inkEdge), 0, 1);
    const c0 = mix(vec3(uMn.ink), mix(vec3(uMn.spark), vec3(uMn.core), 0.65), clamp(razorCore.mul(1.15), 0, 1));

    // kind 1: launch flash telegraph (4-ray star + ink halo, kẹp tròn trong r < 0,98 tránh lộ viền vuông)
    const ang1 = phase.mul(0.35).add(0.32);
    const cs1 = cos(ang1);
    const sn1 = sin(ang1);
    const rp = vec2(p.x.mul(cs1).sub(p.y.mul(sn1)), p.x.mul(sn1).add(p.y.mul(cs1))).toVar();
    const d1 = length(rp).toVar();
    const hRay = exp(abs(rp.y).mul(-26)).mul(exp(abs(rp.x).mul(-1.6)));
    const vRay = exp(abs(rp.x).mul(-26)).mul(exp(abs(rp.y).mul(-2.1)));
    const core1 = exp(d1.mul(-7.2)).toVar();
    const inkHalo1 = exp(d1.mul(-3.6)).mul(0.62);
    const a1 = clamp(hRay.mul(1.22).add(vRay.mul(0.92)).add(core1.mul(1.3)).add(inkHalo1), 0, 1).mul(invSmooth(0.96, 0.46, d1));
    let c1: N = mix(mix(vec3(uMn.ink), vec3(uMn.spark).mul(0.85), uMn.darkMode.mul(0.6)), vec3(uMn.spark).mul(1.2), clamp(hRay.add(vRay), 0, 1));
    c1 = mix(c1, mix(vec3(uMn.spark).mul(1.25), vec3(uMn.core), uMn.darkMode.mul(0.65).add(0.35)), clamp(core1.mul(1.1), 0, 1));

    // kind 2: contracting ground calligraphy ring
    const r2 = length(p);
    const ang2 = atan(p.y, p.x);
    const brush2 = snoise2(vec2(ang2.mul(4), r2.mul(6))).mul(0.03);
    const ring1 = invSmooth(0.075, 0, abs(r2.sub(mix(float(0.88), float(0.2), phase)).add(brush2))).toVar();
    const ring2 = invSmooth(0.035, 0, abs(r2.sub(mix(float(0.96), float(0.52), phase)))).mul(sin(ang2.mul(10).add(phase.mul(8))).mul(0.45).add(0.55)).toVar();
    const a2 = clamp(ring1.mul(1.15).add(ring2.mul(0.85)).mul(invSmooth(1, 0.78, r2)), 0, 1);
    const base2 = mix(vec3(uMn.ink), vec3(uMn.mid).mul(1.25), uMn.darkMode.mul(0.65));
    const c2 = mix(base2, vec3(uMn.spark), ring2.mul(0.55).add(ring1.mul(uMn.darkMode).mul(0.35)));

    const col = c0.mul(is0).add(c1.mul(is1)).add(c2.mul(is2));
    const alpha = a0.mul(is0).add(a1.mul(is1)).add(a2.mul(is2)).mul(alphaIn);
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha, 0, 1);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    m.name = 'fx-macnhan-flash';
    markBloom(m, 0.42 * VFX_BLOOM_K);
    return m;
  }

  private buildMoteMaterial(): THREE.MeshStandardNodeMaterial {
    const m = mnMat(true, false);
    const inst = instancedBufferAttribute(this.motesAttr) as N; // x life, y phase, z kind (0 ink, 1 spark)
    const p = uv().sub(0.5).mul(2);
    const d = length(p);
    const drop = invSmooth(1, 0.2, d).mul(step(d, 1));
    const twinkle = sin(uMn.tSec.mul(14).add(inst.y)).mul(0.45).add(0.55).mul(inst.x);
    m.colorNode = softCapHDR(mix(vec3(uMn.ink), vec3(uMn.spark), inst.z));
    m.opacityNode = clamp(drop.mul(twinkle), 0, 1);
    m.name = 'fx-macnhan-mote';
    markBloom(m, 0.3 * VFX_BLOOM_K);
    return m;
  }

  private hideAll(): void {
    const ins = [this.bladeMesh, this.auraMesh, this.inkMesh, this.ribbonMesh, this.rocksMesh, this.inkLinesMesh, this.streaksMesh, this.flashMesh, this.motesMesh];
    for (const m of ins) {
      m.count = 0;
      (m.geometry as THREE.InstancedBufferGeometry).instanceCount = 0;
      m.visible = false;
    }
    this.trenchMesh.visible = false;
    this.contactMesh.visible = false;
    this.group.visible = false;
  }

  private commitInst(m: THREE.InstancedMesh, count: number, attr?: THREE.InstancedBufferAttribute): void {
    m.count = count;
    (m.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
    m.visible = count > 0;
    if (count > 0) {
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, count * 16);
      m.instanceMatrix.needsUpdate = true;
      if (attr) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }

  /** Bắt đầu phát nguyên bản Mặc Nhận Liên Bộc (2,4 s) từ (ox, oy, oz) tới (tx, ty, tz). */
  play(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number): void {
    const dx = tx - ox;
    const dz = tz - oz;
    const dist = Math.hypot(dx, dz);
    this.flightDist = Math.max(5.5, Math.min(20, dist > 0.5 ? dist : 12));
    this.worldScale = 0.86;
    const yaw = Math.atan2(dx || 0, dz || 1);
    const baseY = Math.max(oy, ty);

    this.laneRoot.position.set(ox, baseY, oz);
    this.laneRoot.rotation.set(0, yaw, 0);
    this.invLaneQuat.setFromAxisAngle(this._v1.set(0, 1, 0), -yaw);
    this.impactGroup.position.set(0, 1.55 * this.worldScale, this.flightDist);

    const trenchLen = this.flightDist + 6;
    const trenchCenterZ = this.flightDist * 0.5;
    this.trenchMesh.position.set(0, 0.03, trenchCenterZ);
    this.trenchMesh.scale.set(1, 1, trenchLen);
    uMn.trenchLen.value = trenchLen;
    uMn.trenchCenterZ.value = trenchCenterZ;

    this.age = 0;
    this.active = true;
    this.group.visible = true;
    this.sample(0);
  }

  stop(): void {
    this.active = false;
    this.hideAll();
  }

  update(dt: number, camPos?: THREE.Vector3): void {
    if (camPos) this.cam.copy(camPos);
    if (!this.active) return;
    this.age += dt;
    if (this.age >= MN_DURATION) {
      this.stop();
      return;
    }
    this.sample(this.age / MN_DURATION);
  }

  private sample(progress: number): void {
    const t = clamp01(progress);
    const timeSec = t * MN_DURATION;
    const sc = this.worldScale;
    const shaderTime = timeSec * 1.45;
    uMn.time.value = shaderTime;
    uMn.tSec.value = timeSec;

    // Camera trong hệ tọa độ cục bộ laneRoot để xoay billboard (telegraph, motes)
    this.camLocal.copy(this.cam).sub(this.laneRoot.position).applyQuaternion(this.invLaneQuat);
    const camBillQuat = this._qB;
    this._dummy.position.set(0, 1.9 * sc, this.flightDist * 0.5);
    this._dummy.lookAt(this.camLocal);
    camBillQuat.copy(this._dummy.quaternion);

    const count = AUTHORED_SLASHES;
    const launchStart = 0.07;
    const flyDur = 0.145;
    const stagger = 0.05;
    const finalHitT = launchStart + (count - 1) * stagger + flyDur;

    let bladeN = 0;
    let auraN = 0;
    let inkN = 0;
    let ribN = 0;
    let rockN = 0;
    let inkLineN = 0;
    let streakN = 0;
    let flashN = 0;
    let moteN = 0;

    // --- 1. Chuẩn bị: 26 sợi tụ khí + vòng mực thu hẹp ---
    const antLocal = clamp01(t / launchStart);
    const antVis = (t > 0.001 ? 1 : 0) * (1 - sstep(launchStart - 0.005, launchStart + 0.025, t));
    if (antVis > 0.005) {
      const antY = 1.85 * sc;
      const antZ = 0.2;
      for (let i = 0; i < this.vortexData.length; i++) {
        const d = this.vortexData[i]!;
        const lt = clamp01((antLocal - d.delay) / (1 - d.delay));
        const r = (0.14 + d.startR * (1 - easeInCubic(lt))) * sc;
        const ang = d.theta + lt * d.spin;
        const lx = Math.cos(ang) * Math.cos(d.phi) * r;
        const ly = Math.sin(d.phi) * r;
        const lz = Math.sin(ang) * Math.cos(d.phi) * r;
        this._dummy.position.set(lx, antY + ly, antZ + lz);
        this._dummy.lookAt(0, antY, antZ);
        const s = (0.55 + 0.75 * Math.sin(lt * Math.PI)) * sc;
        this._dummy.scale.set(0.11 * s, 1, 1.65 * s * d.len);
        this._dummy.updateMatrix();
        this.streaksMesh.setMatrixAt(streakN, this._dummy.matrix);
        this.streaksAttr.setXY(streakN, antVis * 0.95, 3);
        streakN++;
      }
      // Vòng mực thu hẹp dưới chân (flash kind 2)
      this._p.set(0, 0.04, 0.3);
      this._q.setFromEuler(this._e.set(-Math.PI / 2, 0, 0));
      this._s.set(5.4 * sc, 5.4 * sc, 1);
      this._m.compose(this._p, this._q, this._s);
      this.flashMesh.setMatrixAt(flashN, this._m);
      this.flashAttr.setXYZ(flashN, antLocal, antVis * 0.88, 2);
      flashN++;
    }

    // --- 2. 8 đạo kiếm khí nối đuôi (mỗi đạo đủ 4 lớp: blade + aura + ink + ribbon) ---
    let maxCutZ = -Infinity;
    let maxCutX = 0;
    let leadBladeZ = -Infinity;
    let leadBladeX = 0;
    let leadFade = 0;
    let launchFlashEnergy = 0;
    let anyActive = false;

    for (let i = 0; i < count; i++) {
      const pose = this.poses[i]!;
      const slot = this.activeSlashes[i]!;
      const lStart = launchStart + i * stagger;
      const flyRaw = (t - lStart) / flyDur;
      const flyClamped = clamp01(flyRaw);
      if (t >= lStart - 0.012 && t <= lStart + 0.045) {
        launchFlashEnergy = Math.max(launchFlashEnergy, clamp01(1 - Math.abs((t - (lStart + 0.006)) / 0.038)));
      }
      const hitT = lStart + flyDur;
      const fade = (t >= lStart ? 1 : 0) * (1 - sstep(hitT, hitT + 0.048, t));
      const z =
        (flyRaw <= 1
          ? (0.86 * flyClamped + 0.14 * easeOutCubic(flyClamped)) * 0.94
          : 0.94 + Math.min(0.1, (Math.min(t - hitT, 0.045) / flyDur) * 0.36)) *
          this.flightDist -
        1.0;

      const uScale = sc * pose.scaleMul;
      const contactZ = z + pose.contact.z * uScale;
      const contactX = pose.contact.x * uScale;
      if (t >= lStart && contactZ > maxCutZ) {
        maxCutZ = contactZ;
        maxCutX = contactX;
      }

      if (fade > 0.005) {
        anyActive = true;
        const sy = uScale * (pose.halfSpanY / 2.45);
        const sz = uScale * pose.trailScale;
        this._p.set(pose.xOff * uScale, pose.safeCenterY * uScale, z);
        this._s.set(uScale, sy, sz);
        this._m.compose(this._p, pose.pivotQuat, this._s);

        // Lớp 1: thân lưỡi
        this.bladeMesh.setMatrixAt(bladeN, this._m);
        this.bladeAttr.setXY(bladeN, fade, pose.seed);
        bladeN++;

        // Lớp 2: hào quang loang mực
        this.auraMesh.setMatrixAt(auraN, this._m);
        this.auraAttr.setXY(auraN, fade, pose.seed);
        auraN++;

        // Lớp 3: mực tàu đậm
        this.inkMesh.setMatrixAt(inkN, this._m);
        this.inkAttr.setXY(inkN, fade, pose.seed);
        inkN++;

        // Lớp 4: dải lụa thư pháp
        this.ribbonMesh.setMatrixAt(ribN, this._m);
        this.ribbonAttr.setXY(ribN, fade, pose.seed);
        ribN++;

        slot.active = true;
        slot.z = z;
        slot.fade = fade;
        slot.flyClamped = flyClamped;
        slot.roll = pose.roll;
        slot.xOff = pose.xOff * uScale;
        slot.yOff = pose.yOff * uScale;
        if (contactZ > leadBladeZ) {
          leadBladeZ = contactZ;
          leadBladeX = contactX;
          leadFade = fade;
        }
      } else {
        slot.active = false;
      }
    }

    // Chớp phóng 4 tia tại miệng xuất chiêu (flash kind 1)
    if (launchFlashEnergy > 0.01) {
      const fSc = (0.65 + 0.65 * launchFlashEnergy) * 5.2 * sc;
      this._p.set(0, 1.9 * sc, 0.8);
      this._s.set(fSc, fSc, 1);
      this._m.compose(this._p, camBillQuat, this._s);
      this.flashMesh.setMatrixAt(flashN, this._m);
      this.flashAttr.setXYZ(flashN, t * 22, launchFlashEnergy, 1);
      flashN++;
    }

    // --- 3. Mặt đất: rãnh xé mạch + sóng cày mũi lưỡi ---
    this.contactMesh.visible = leadFade > 0.005;
    if (this.contactMesh.visible) {
      this.groundContactGroup.position.set(leadBladeX, 0, leadBladeZ);
      uMn.contactFade.value = leadFade;
      uMn.maxTrailLen.value = Math.max(0.45, Math.min(13.5, leadBladeZ + 0.2));
    }
    const trenchFade = (t >= launchStart ? 1 : 0) * (1 - sstep(finalHitT + 0.16, 0.96, t));
    this.trenchMesh.visible = trenchFade > 0.005 && maxCutZ > 0;
    if (this.trenchMesh.visible) {
      uMn.bladeTipZ.value = maxCutZ;
      uMn.contactX.value = maxCutX;
      uMn.trenchFade.value = trenchFade;
    }

    // --- 4. Hạt đuôi: 64 đá bật nảy, 88 tia lửa, 64 tia kim, 112 vệt tốc độ mực, 320 hạt ---
    const g = 22;
    for (let i = 0; i < this.rocksData.length; i++) {
      const r = this.rocksData[i]!;
      const age = timeSec - (launchStart + r.slashSlot * stagger + r.spawnP * flyDur) * MN_DURATION;
      if (age > 0 && age < r.life) {
        const spawnZ = (0.86 * r.spawnP + 0.14 * easeOutCubic(r.spawnP)) * 0.94 * this.flightDist + 1.2 + r.zOffset;
        const groundY = 0.09;
        const vImpact1 = Math.sqrt(r.vy * r.vy + 44 * Math.max(0, r.y0 - groundY));
        const t1 = (r.vy + vImpact1) / g;
        let x: number;
        let y: number;
        let z: number;
        let rotTime: number;
        if (age <= t1) {
          x = r.x0 + r.vx * age;
          y = r.y0 + r.vy * age - 0.5 * g * age * age;
          z = spawnZ + r.vz * age;
          rotTime = age;
        } else {
          const dt1 = age - t1;
          const vy1 = vImpact1 * 0.36;
          const t2Dur = (2 * vy1) / g;
          if (dt1 <= t2Dur) {
            x = r.x0 + r.vx * (t1 + dt1 * 0.54);
            y = groundY + vy1 * dt1 - 0.5 * g * dt1 * dt1;
            z = spawnZ + r.vz * (t1 + dt1 * 0.54);
            rotTime = t1 + dt1 * 0.52;
          } else {
            const dt2 = dt1 - t2Dur;
            x = r.x0 + r.vx * (t1 + t2Dur * 0.54 + dt2 * 0.2);
            y = groundY;
            z = spawnZ + r.vz * (t1 + t2Dur * 0.54 + dt2 * 0.2);
            rotTime = t1 + t2Dur * 0.52 + dt2 * 0.18;
          }
        }
        const lr = age / r.life;
        const shrink = (1 - sstep(0.62, 1, lr)) * sstep(0, 0.08, lr);
        this._p.set(x * sc, y * sc, z);
        this._q.setFromEuler(this._e.set(r.rx0 + r.rvx * rotTime, r.ry0 + r.rvy * rotTime, r.rz0 + r.rvz * rotTime));
        this._s.setScalar(r.scale * shrink * sc);
        this._m.compose(this._p, this._q, this._s);
        this.rocksMesh.setMatrixAt(rockN++, this._m);
      }
    }

    for (let i = 0; i < this.sparksData.length; i++) {
      const sp = this.sparksData[i]!;
      const age = timeSec - (launchStart + sp.slashSlot * stagger + sp.spawnP * flyDur) * MN_DURATION;
      if (age > 0 && age < sp.life) {
        const spawnZ = (0.86 * sp.spawnP + 0.14 * easeOutCubic(sp.spawnP)) * 0.94 * this.flightDist + 1.5;
        const lf = 1 - age / sp.life;
        this._p.set((sp.x0 + sp.vx * age) * sc, Math.max(0.06, (sp.y0 + sp.vy * age - 5.5 * age * age) * sc), spawnZ + sp.vz * age * sc);
        this._q.setFromEuler(this._e.set(0.18, sp.vx * 0.08, 0));
        this._s.set(0.085 * sp.scale * lf * sc, 1, 1.05 * sp.scale * (0.45 + lf * 0.95) * sc);
        this._m.compose(this._p, this._q, this._s);
        this.streaksMesh.setMatrixAt(streakN, this._m);
        this.streaksAttr.setXY(streakN, 1, 0);
        streakN++;
      }
    }

    for (let i = 0; i < this.needlesData.length; i++) {
      const nd = this.needlesData[i]!;
      const slot = this.activeSlashes[nd.slashSlot]!;
      if (slot.active) {
        const cycle = (nd.phase + timeSec * nd.speed * 0.35) % 1;
        const z = slot.z + 1 + (nd.zLag - cycle * 3.8) * sc;
        const fade = Math.sin(cycle * Math.PI) * slot.fade;
        this._p.set(nd.x * sc + slot.xOff, nd.y * sc + slot.yOff * 0.5, z);
        this._q.setFromEuler(this._e.set(0, 0, nd.roll + slot.roll));
        this._s.set(0.07 * fade * 1.1 * sc, 1, 3.6 * nd.lenScale * (0.6 + fade * 0.6) * sc);
        this._m.compose(this._p, this._q, this._s);
        this.streaksMesh.setMatrixAt(streakN, this._m);
        this.streaksAttr.setXY(streakN, fade, 1);
        streakN++;
      }
    }

    for (let i = 0; i < this.inkLinesData.length; i++) {
      const il = this.inkLinesData[i]!;
      const slot = this.activeSlashes[il.slashSlot]!;
      if (slot.active) {
        const pose = this.poses[il.slashSlot]!;
        const uScale = sc * pose.scaleMul;
        const cycle = (il.phase + timeSec * il.speed * 0.34) % 1;
        const span = pose.halfSpanY * il.arcPos;
        const cr = Math.cos(slot.roll);
        const sr = Math.sin(slot.roll);
        const lx = (-span * sr + il.sideOff * cr) * uScale + pose.xOff * uScale;
        const ly = Math.max(0.18, (span * cr + il.sideOff * sr) * uScale + pose.safeCenterY * uScale);
        const lz = slot.z + (il.zLag - cycle * 4.5) * uScale;
        const fade = Math.sin(cycle * Math.PI) * slot.fade;
        this._p.set(lx, ly, lz);
        this._q.setFromEuler(this._e.set(0, 0, slot.roll));
        this._s.set(fade * il.widthScale * uScale, 1, il.lenScale * (0.75 + fade * 0.55) * uScale);
        this._m.compose(this._p, this._q, this._s);
        this.inkLinesMesh.setMatrixAt(inkLineN++, this._m);
      }
    }

    if (anyActive) {
      for (let i = 0; i < this.moteBase.length; i++) {
        const b = this.moteBase[i]!;
        const slot = this.activeSlashes[b.slashSlot]!;
        if (slot.active) {
          const stream = (slot.flyClamped * 2.5 * b.drift + i * 0.031) % 1;
          const life = Math.sin(stream * Math.PI) * (1 - stream * 0.35) * slot.fade;
          if (life > 0.02) {
            this._p.set(b.x * sc + slot.xOff, Math.max(0.08, (b.y + stream * b.yDrift) * sc + slot.yOff * 0.5), slot.z + 0.5 + (b.zLag * 0.4 - stream * 6.5) * sc);
            this._s.set(b.size * sc, b.size * sc, 1);
            this._m.compose(this._p, camBillQuat, this._s);
            this.motesMesh.setMatrixAt(moteN, this._m);
            this.motesAttr.setXYZ(moteN, life, b.phase, b.kind);
            moteN++;
          }
        }
      }
    }

    // --- 5. Bùng nổ liên hoàn tại mục tiêu (8 đợt: sẹo chém + 40 lưỡi phụ × 2 lớp + 72 gai đâm + 48 gai mực + 96 đá vỡ + 128 tàn bay) ---
    const firstHitT = launchStart + flyDur;
    if (t >= firstHitT) {
      const impX = 0;
      const impY = 1.55 * sc;
      const impZ = this.flightDist;
      const burstFloorY = 0.14;

      for (let i = 0; i < count; i++) {
        const ex = this.explosions[i]!;
        const isFinal = i === count - 1;
        const hitT = launchStart + i * stagger + flyDur;
        const burstDur = isFinal ? Math.max(0.36, 1 - hitT) : 0.25;
        const localRaw = (t - hitT) / burstDur;
        if (localRaw < 0 || localRaw > 1) continue;
        const impT = clamp01(localRaw);
        const bScale = (isFinal ? 1.32 : this.poses[i]!.boomScale * 1.04) * sc;

        // Vết sẹo chém sắc (flash kind 0)
        const scarVis = 1 - sstep(0.08, 0.46, impT);
        if (scarVis > 0.005) {
          const stretchX = (0.55 + 0.85 * easeOutQuint(impT)) * bScale * 9.6;
          const pinchY = (1 - 0.55 * impT) * bScale * 1.65;
          this._p.set(impX + ex.hitOffset.x * sc, impY + (ex.hitOffset.y + 0.12) * sc, impZ + (ex.hitOffset.z - 0.25) * sc);
          this._s.set(stretchX, pinchY, 1);
          this._m.compose(this._p, ex.scarQuat, this._s);
          this.flashMesh.setMatrixAt(flashN, this._m);
          this.flashAttr.setXYZ(flashN, impT, scarVis * (isFinal ? 0.95 : 0.82), 0);
          flashN++;
        }

        // 5 lưỡi trăng khuyết phụ tỏa quạt (cả lớp lõi + lớp mực tàu)
        const burstFade = sstep(0, 0.05, impT) * (1 - sstep(0.46, 1, impT));
        if (burstFade > 0.005) {
          const coreFade = burstFade * (isFinal ? 1.0 : 0.94);
          const inkFade = burstFade * (isFinal ? 0.95 : 0.88);
          const timeOff = i * 2.13;
          for (let k = 0; k < ex.burstSlashes.length; k++) {
            const bs = ex.burstSlashes[k]!;
            const bt = clamp01((impT - bs.delay) / Math.max(0.15, 1 - bs.delay));
            if (bt <= 0.001) continue;
            const flyE = easeOutCubic(bt);
            const dist = (0.35 + flyE * bs.speed) * bScale;
            const s = bs.scaleMul * bScale * (0.78 + 0.28 * flyE);
            const px = impX + ex.hitOffset.x * sc + bs.dir.x * dist;
            const pz = impZ + ex.hitOffset.z * sc + bs.dir.z * dist;
            const py = Math.max(burstFloorY + bs.halfSpanY * s * 0.55, impY + ex.hitOffset.y * sc + bs.dir.y * dist);

            this._p.set(px, py, pz);
            this._s.set(s * bs.sxMul, s * bs.syMul, s * bs.szMul * 1.15);
            this._m.compose(this._p, bs.quat, this._s);
            this.bladeMesh.setMatrixAt(bladeN, this._m);
            this.bladeAttr.setXY(bladeN, coreFade, timeOff);
            bladeN++;

            this._sB.set(s * bs.sxMul * 1.07, s * bs.syMul * 1.07, s * bs.szMul * 1.32);
            this._mB.compose(this._p, bs.quat, this._sB);
            this.inkMesh.setMatrixAt(inkN, this._mB);
            this.inkAttr.setXY(inkN, inkFade, timeOff);
            inkN++;
          }
        }
      }

      // 72 gai đâm sáng (streaks kind 2)
      for (let i = 0; i < this.spikeData.length; i++) {
        const d = this.spikeData[i]!;
        const sIdx = d.hitSlot;
        const isFinal = sIdx === count - 1;
        const hitT = launchStart + sIdx * stagger + flyDur;
        const st = (t - hitT) / (isFinal ? 0.24 : 0.14);
        if (st >= 0 && st <= 1) {
          const vis = 1 - sstep(0.28, 1, st);
          const grow = easeOutQuint(st) * (isFinal ? 1.24 : this.poses[sIdx]!.boomScale) * sc;
          const off = this.explosions[sIdx]!.hitOffset;
          const len = 2.2 * d.len * (0.35 + grow * 0.75);
          this._v1.copy(d.dir).multiplyScalar(0.2 + grow * 0.95 + len * 0.5);
          this._dummy.position.set(impX + off.x * sc + this._v1.x, impY + off.y * sc + this._v1.y, impZ + off.z * sc + this._v1.z);
          this._v2.copy(this._dummy.position).add(d.dir);
          this._dummy.lookAt(this._v2);
          this._dummy.scale.set(0.055 * d.width * vis * sc, 1, len);
          this._dummy.updateMatrix();
          this.streaksMesh.setMatrixAt(streakN, this._dummy.matrix);
          this.streaksAttr.setXY(streakN, vis, 2);
          streakN++;
        }
      }

      // 48 gai mực đen va chạm (inkLinesMesh)
      for (let i = 0; i < this.impactInkData.length; i++) {
        const d = this.impactInkData[i]!;
        const sIdx = d.hitSlot;
        const isFinal = sIdx === count - 1;
        const hitT = launchStart + sIdx * stagger + flyDur;
        const st = (t - hitT) / (isFinal ? 0.24 : 0.14);
        if (st >= 0 && st <= 1) {
          const vis = 1 - sstep(0.35, 1, st);
          const grow = easeOutQuint(st) * (isFinal ? 1.3 : 0.95) * sc;
          const off = this.explosions[sIdx]!.hitOffset;
          const len = (2.3 / 6.2) * d.len * (0.35 + grow * 0.75);
          this._v1.copy(d.dir).multiplyScalar(0.25 + grow * 1.05 + len * 3.1);
          this._dummy.position.set(impX + off.x * sc + this._v1.x, impY + off.y * sc + this._v1.y, impZ + off.z * sc + this._v1.z);
          this._v2.copy(this._dummy.position).add(d.dir);
          this._dummy.lookAt(this._v2);
          this._dummy.scale.set(0.5 * d.width * vis * sc, 1, len);
          this._dummy.updateMatrix();
          this.inkLinesMesh.setMatrixAt(inkLineN++, this._dummy.matrix);
        }
      }

      // 96 đá vỡ va chạm
      const grav = 15;
      for (let i = 0; i < this.shatterData.length; i++) {
        const d = this.shatterData[i]!;
        const sIdx = d.hitSlot;
        const isFinal = sIdx === count - 1;
        const hitT = launchStart + sIdx * stagger + flyDur;
        const lifeT = isFinal ? Math.max(0.32, 1 - hitT) : 0.28;
        const impT = (t - hitT) / lifeT;
        if (impT >= 0 && impT <= 1) {
          const dtSec = (t - hitT) * MN_DURATION;
          const fade = 1 - sstep(0.55, 1, impT);
          const bScale = (isFinal ? 1.15 : 0.85) * sc;
          const drag = 1 - Math.min(0.48, dtSec * 0.36);
          const off = this.explosions[sIdx]!.hitOffset;
          const px = impX + off.x * sc + d.vx * bScale * dtSec * drag;
          const pz = impZ + off.z * sc + d.vz * bScale * dtSec * drag;
          let py = impY + off.y * sc + d.vy * bScale * dtSec - 0.5 * grav * dtSec * dtSec;
          if (py < 0.12) py = 0.12 + Math.min(0.32, (0.12 - py) * 0.26 * Math.exp(-dtSec * 2.5));
          this._p.set(px, py, pz);
          this._q.setFromEuler(this._e.set(d.rotX + dtSec * d.spinX, d.rotY + dtSec * d.spinY, d.rotX * 0.5));
          this._s.setScalar(d.scale * fade * sc);
          this._m.compose(this._p, this._q, this._s);
          this.rocksMesh.setMatrixAt(rockN++, this._m);
        }
      }

      // 128 tàn bay sau va chạm
      for (let i = 0; i < this.emberBase.length; i++) {
        const b = this.emberBase[i]!;
        const hitT = launchStart + b.hitSlot * stagger + flyDur;
        const localE = (t - hitT) / Math.max(0.24, 1 - hitT);
        if (localE >= 0 && localE <= 1) {
          const life = sstep(0, 0.08, localE) * (1 - sstep(0.55, 1, localE));
          if (life > 0.02) {
            const sp = easeOutCubic(localE) * sc;
            const px = impX + b.x * (0.35 + sp * 1.15) + Math.sin(localE * 6 + i) * b.sway * 0.35 * sc;
            const py = Math.max(0.1, impY + b.y * sc + localE * b.rise * 1.9 * sc);
            const pz = impZ + b.z * (0.35 + sp * 1.15);
            this._p.set(px, py, pz);
            this._s.set(b.size * sc, b.size * sc, 1);
            this._m.compose(this._p, camBillQuat, this._s);
            this.motesMesh.setMatrixAt(moteN, this._m);
            this.motesAttr.setXYZ(moteN, life * 0.94, b.phase, b.kind);
            moteN++;
          }
        }
      }
    }

    this.commitInst(this.bladeMesh, bladeN, this.bladeAttr);
    this.commitInst(this.auraMesh, auraN, this.auraAttr);
    this.commitInst(this.inkMesh, inkN, this.inkAttr);
    this.commitInst(this.ribbonMesh, ribN, this.ribbonAttr);
    this.commitInst(this.rocksMesh, rockN);
    this.commitInst(this.inkLinesMesh, inkLineN);
    this.commitInst(this.streaksMesh, streakN, this.streaksAttr);
    this.commitInst(this.flashMesh, flashN, this.flashAttr);
    this.commitInst(this.motesMesh, moteN, this.motesAttr);
    void this._zero;
  }

  draws(): number {
    if (!this.active) return 0;
    let n = 0;
    if (this.bladeMesh.visible) n++;
    if (this.auraMesh.visible) n++;
    if (this.inkMesh.visible) n++;
    if (this.ribbonMesh.visible) n++;
    if (this.trenchMesh.visible) n++;
    if (this.contactMesh.visible) n++;
    if (this.rocksMesh.visible) n++;
    if (this.inkLinesMesh.visible) n++;
    if (this.streaksMesh.visible) n++;
    if (this.flashMesh.visible) n++;
    if (this.motesMesh.visible) n++;
    return n;
  }

  dispose(): void {
    this.stop();
    this.group.removeFromParent();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.geos.length = 0;
    this.mats.length = 0;
  }
}
