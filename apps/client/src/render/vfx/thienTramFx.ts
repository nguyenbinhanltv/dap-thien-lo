import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  clamp,
  exp,
  float,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  pow,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { DEFAULT_LONG_UYEN_STYLE, type LongUyenStyleKey } from '../weapons/longUyen/styles';
import { seededRandom, vnoise, type N } from './common';

/**
 * Nhất Thuấn Thiên Trảm (一瞬千斬) — port nguyên bản `InkThousandSlashesVFX` (2,5 s, KHÔNG nén lớp/hạt/thời lượng) sang TSL WebGPU/WebGL2,
 * thay VFX chiêu `kiem_vu_tam_diep` (Kiếm Vũ Tam Điệp) của Kiếm tu:
 *   - 3 cung trăng khuyết Hero cỡ lớn + 3 cung Echo mờ đuổi sau (trùng khớp toàn bộ thông số rx/rz/w/span/camber/helix/period/dur của demo).
 *   - 40 nhát loạn trảm instanced quét đa hướng 360° (dùng đúng chuỗi `mulberry32(202611)`).
 *   - 12 vệt cung mực tàu đậm chuyên dụng (`TS_INK_FRAG`).
 *   - 6 nhát chữ thập kim cương 3D (`createDiamondStreakGeometry`, gồm 2 nhát Finale X-Slash).
 *   - Lõi xoáy mực billboard + vũng mực lan mặt đất (`TS_RADIAL_FRAG`).
 *   - 32 vết chém khắc mặt đất (`TS_GROUND_MARK_FRAG`) + 20 khe nứt tỏa tia (`TS_FISSURE_FRAG`).
 *
 * Đúng 9 draw calls cố định khi đang chạy (`<= FX_KIEM_DRAWS = 11`), 0 draw call khi rảnh, 0 cấp phát trong `update()`,
 * dùng `invSmooth` an toàn trên WGSL (WebGPU) & GLSL (WebGL2), đồng bộ đủ 4 phong cách Âm Dương Long Uyên Kiếm.
 */

export const TT_DURATION = 2.5;
const MAX_FLURRY = 40;
const MAX_FLURRY_AND_ECHO = MAX_FLURRY + 3; // 40 loạn trảm + 3 cung Echo
const MAX_INK = 12;
const MAX_XSLASH = 6;
const MAX_MARKS = 32;
const MAX_FISSURES = 20;

interface TtPalette {
  core: string;
  mid: string;
  deep: string;
  ink: string;
  spark: string;
  darkMode: number;
}

const STYLE_PALETTES: Readonly<Record<LongUyenStyleKey, TtPalette>> = {
  // Thủy Mặc: nguyên bản bảng màu Mặc Ngọc của demo
  thuymac: { core: '#FFFDF5', mid: '#4A7C72', deep: '#1D3733', ink: '#111616', spark: '#E8D49A', darkMode: 0 },
  // Ngân Long: thanh quang bạc sáng + mặc lam
  donghua: { core: '#F4FDFF', mid: '#38A8C8', deep: '#123A52', ink: '#0A1320', spark: '#7CF4FF', darkMode: 0.35 },
  // Khắc Kim: nguyên bản bảng màu Chu Sa của demo + hoàng kim cổ
  khackim: { core: '#FFF8E8', mid: '#C83E2B', deep: '#5C1611', ink: '#161111', spark: '#F2C97D', darkMode: 0.25 },
  // U Minh: mặc u + huyết sát tử quang
  uminh: { core: '#FFF5F8', mid: '#A83268', deep: '#3E1438', ink: '#150C16', spark: '#FF7096', darkMode: 0.45 },
};

const initPal = STYLE_PALETTES[DEFAULT_LONG_UYEN_STYLE];
const uTt = {
  core: uniform(new THREE.Color(initPal.core)),
  mid: uniform(new THREE.Color(initPal.mid)),
  deep: uniform(new THREE.Color(initPal.deep)),
  ink: uniform(new THREE.Color(initPal.ink)),
  spark: uniform(new THREE.Color(initPal.spark)),
  darkMode: uniform(initPal.darkMode),
  time: uniform(0),
  erodeExtra: uniform(0),
  thickness: uniform(1.74), // detail 1.2 * 1.45 như demo
  inkOpacity: uniform(0.98),
};

export function setThienTramStyle(key: LongUyenStyleKey): void {
  const p = STYLE_PALETTES[key];
  uTt.core.value.set(p.core);
  uTt.mid.value.set(p.mid);
  uTt.deep.value.set(p.deep);
  uTt.ink.value.set(p.ink);
  uTt.spark.value.set(p.spark);
  uTt.darkMode.value = p.darkMode;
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

/** fBM 4 tầng dùng `vnoise` (khớp `fbmV` của demo, chạy đồng nhất WebGPU & WebGL2). */
const fbmV = (p: N): N => {
  const n0 = vnoise(p).mul(0.5);
  const p1 = p.mul(2.04);
  const n1 = vnoise(p1).mul(0.25);
  const p2 = p1.mul(2.04);
  const n2 = vnoise(p2).mul(0.125);
  const p3 = p2.mul(2.04);
  const n3 = vnoise(p3).mul(0.0625);
  return n0.add(n1).add(n2).add(n3);
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function createCrescentArcGeometry(opts: {
  radiusX?: number;
  radiusZ?: number;
  width?: number;
  arcSpan?: number;
  startAngle?: number;
  camber?: number;
  helix?: number;
  segU?: number;
  segV?: number;
}): THREE.BufferGeometry {
  const radiusX = opts.radiusX ?? 4.8;
  const radiusZ = opts.radiusZ ?? 2.5;
  const widthMax = opts.width ?? 1.85;
  const arcSpan = opts.arcSpan ?? Math.PI * 1.08;
  const startAngle = opts.startAngle ?? -arcSpan * 0.5;
  const camber = opts.camber ?? 0.3;
  const segU = opts.segU ?? 60;
  const segV = opts.segV ?? 10;
  const vertCount = (segU + 1) * (segV + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];
  let pIdx = 0;
  let uvIdx = 0;

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const theta = startAngle + u * arcSpan;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const tipLead = Math.pow(Math.sin(Math.min(1, u * 1.35) * Math.PI * 0.5), 0.48);
    const tipTail = Math.pow(clamp01(1 - Math.max(0, (u - 0.14) / 0.86)), 0.82);
    const localW = widthMax * tipLead * (0.1 + 0.9 * tipTail);
    const helixY = (u - 0.5) * (opts.helix ?? 0.34);
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const rScale = 1 - v * (localW / Math.max(radiusX, radiusZ));
      const rx = radiusX * rScale;
      const rz = radiusZ * rScale;
      const yBowl = Math.sin(v * Math.PI) * camber * (0.3 + 0.7 * tipLead) + helixY;
      positions[pIdx] = cosT * rx;
      positions[pIdx + 1] = yBowl;
      positions[pIdx + 2] = sinT * rz;
      normals[pIdx] = cosT * 0.16;
      normals[pIdx + 1] = 0.97;
      normals[pIdx + 2] = sinT * 0.16;
      pIdx += 3;
      uvs[uvIdx] = u;
      uvs[uvIdx + 1] = v;
      uvIdx += 2;
    }
  }
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * (segV + 1) + iv;
      const b = (iu + 1) * (segV + 1) + iv;
      const c = (iu + 1) * (segV + 1) + (iv + 1);
      const d = iu * (segV + 1) + (iv + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createDiamondStreakGeometry(len: number, width: number): THREE.BufferGeometry {
  const hl = len * 0.5;
  const hw = width * 0.5;
  const positions = new Float32Array([-hl, 0, 0, 0, hw, 0, 0, -hw, 0, 0, 0, hw, 0, 0, -hw, hl, 0, 0]);
  const uvs = new Float32Array([0, 0.5, 0.5, 0, 0.5, 1, 0.5, 0, 0.5, 1, 1, 0.5]);
  const indices = [0, 1, 5, 0, 5, 2, 0, 3, 5, 0, 5, 4];
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function ttMat(transparent = true, depthWrite = false): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ transparent, depthWrite, side: THREE.DoubleSide, fog: false });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  if (transparent) m.forceSinglePass = true;
  return m;
}

function wrapInstGeo(src: THREE.BufferGeometry, attrName: string, attr: THREE.InstancedBufferAttribute): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  if (src.index) g.setIndex(src.index);
  for (const [k, v] of Object.entries(src.attributes)) g.setAttribute(k, v);
  g.setAttribute(attrName, attr);
  g.instanceCount = 0;
  return g;
}

interface HeroCfg {
  rx: number;
  rz: number;
  w: number;
  span: number;
  camber: number;
  helix: number;
  pos: [number, number, number];
  rot: [number, number, number];
  seed: number;
  offset: number;
  period: number;
  dur: number;
}

interface HeroSlot {
  mesh: THREE.Mesh;
  uPhase: { value: number };
  uOpacity: { value: number };
  cfg: HeroCfg;
}

export class ThienTramFx {
  readonly group = new THREE.Group();
  active = false;
  private age = 0;
  private worldScale = 0.72;
  private cam = new THREE.Vector3(0, 10, 12);
  private camLocal = new THREE.Vector3();

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  // 9 draw calls cố định (0 khi rảnh)
  private heroes: HeroSlot[] = [];
  private flurryMesh!: THREE.InstancedMesh;
  private flurryAttr!: THREE.InstancedBufferAttribute;
  private inkMesh!: THREE.InstancedMesh;
  private inkAttr!: THREE.InstancedBufferAttribute;
  private xSlashMesh!: THREE.InstancedMesh;
  private xSlashAttr!: THREE.InstancedBufferAttribute;
  private radialMesh!: THREE.InstancedMesh;
  private radialAttr!: THREE.InstancedBufferAttribute;
  private markMesh!: THREE.InstancedMesh;
  private markAttr!: THREE.InstancedBufferAttribute;
  private fissureMesh!: THREE.InstancedMesh;
  private fissureAttr!: THREE.InstancedBufferAttribute;

  // Dữ liệu tiền cấp phát (khớp 100% chuỗi mulberry32(202611) của demo)
  private flurryData: { startT: number; life: number; repeatPeriod: number; px: number; py: number; pz: number; rx: number; ry: number; rz: number; sweepAngle: number; randScale: number; randY: number; randZ: number; seed: number }[] = [];
  private inkData: { offset: number; px: number; py: number; pz: number; rx: number; ry: number; rz: number; sweepAngle: number; randScale: number; seed: number }[] = [];
  private xSlashData: { startT: number; period: number; life: number; rx: number; ry: number; rz: number; len: number; isFinale?: boolean }[] = [];
  private markData: { appearFrac: number; x: number; z: number; rotY: number; len: number; wid: number }[] = [];
  private fissureData: { triggerT: number; period: number; life: number; ang: number; maxLen: number; wid: number }[] = [];

  // Biến tạm tiền cấp phát (0 cấp phát trong update)
  private readonly _m = new THREE.Matrix4();
  private readonly _p = new THREE.Vector3();
  private readonly _q = new THREE.Quaternion();
  private readonly _s = new THREE.Vector3();
  private readonly _e = new THREE.Euler();
  private readonly _dummy = new THREE.Object3D();

  constructor() {
    this.group.name = 'fx-nhat-thuan-thien-tram';
    this.group.visible = false;
    this.buildAll();
    this.hideAll();
  }

  private buildSlashNode(phaseNode: N, seedNode: N, opacityNode: N, inkAmountNode: N, name: string): THREE.MeshStandardNodeMaterial {
    const m = ttMat(true, false);
    const st = uv();
    const u = st.x;
    const v = st.y.div(max(float(0.35), uTt.thickness)).toVar();
    const alivePhase = step(0.001, phaseNode).mul(step(phaseNode, 0.999)).mul(step(v, 1));

    const headPos = smoothstep(0, 0.2, phaseNode).mul(1.12).toVar();
    const tailPos = smoothstep(0.32, 1, phaseNode).mul(1.12).toVar();
    const headMask = invSmooth(headPos.add(0.02), headPos.sub(0.1), u);
    const tailMask = smoothstep(tailPos.sub(0.04), tailPos.add(0.26), u);
    const arcAlive = headMask.mul(tailMask).mul(alivePhase).toVar();

    const flow = u.mul(4.4).sub(uTt.time.mul(2.3)).add(seedNode.mul(17.3));
    const streakA = fbmV(vec2(flow, v.mul(12).add(seedNode.mul(5.1)))).toVar();
    const streakB = fbmV(vec2(u.mul(9.5).sub(uTt.time.mul(3.5)).add(seedNode.mul(9.7)), v.mul(24))).toVar();
    const brush = mix(streakA, streakB, 0.48);

    const edgeCore = exp(v.mul(-24)).mul(streakB.mul(0.32).add(0.88)).toVar();
    const rimLine = invSmooth(0.055, 0, v).mul(invSmooth(1, 0.9, u)).toVar();
    const midBand = invSmooth(0.45, 0.04, v).mul(streakA.mul(0.6).add(0.5));
    const bodyVeil = invSmooth(1, 0.05, v).mul(brush.mul(0.7).add(0.3));

    const fadeOut = invSmooth(1, 0.54, phaseNode);
    const erodeThresh = clamp(mix(float(0.14), float(0.8), float(1).sub(fadeOut.mul(arcAlive))).add(uTt.erodeExtra), 0, 0.96).toVar();
    const erodeVal = bodyVeil.add(edgeCore.mul(0.95)).toVar();
    const shapeMask = smoothstep(erodeThresh, erodeThresh.add(0.21), erodeVal).toVar();
    // Vệt nhũ vàng kim cổ mảnh bám sát mép xé phi bạch khi cung kiếm tan (vòng #60)
    const erodeRim = shapeMask.mul(invSmooth(erodeThresh.add(0.32), erodeThresh.add(0.1), erodeVal)).mul(float(1).sub(fadeOut));

    const veilAlpha = mix(float(0.95), float(0.36), smoothstep(0.06, 0.78, v));
    const tipMask = smoothstep(0, 0.04, u).mul(invSmooth(1, 0.78, u)).toVar();
    let alpha: N = clamp(shapeMask.mul(veilAlpha).add(rimLine.mul(0.98)).mul(tipMask).mul(arcAlive).mul(opacityNode), 0, 1);

    const inkNoise = fbmV(vec2(u.mul(6.4).sub(uTt.time.mul(1.5)).add(seedNode.mul(13)), v.mul(16.5)));
    const inkSlashA = smoothstep(0.42, 0.6, inkNoise).mul(smoothstep(0.05, 0.16, v)).mul(invSmooth(0.94, 0.28, v));
    const inkSlashB = smoothstep(0.54, 0.7, streakB).mul(smoothstep(0.07, 0.2, v)).mul(invSmooth(0.9, 0.25, v));
    const inkMask = clamp(inkSlashA.mul(0.96).add(inkSlashB.mul(0.95)).mul(inkAmountNode), 0, 0.96).toVar();

    let col: N = mix(vec3(uTt.deep), vec3(uTt.mid), clamp(midBand.mul(0.95), 0, 1));
    col = mix(col, vec3(uTt.ink), inkMask.mul(float(1).sub(rimLine)).mul(mix(float(0.95), float(0.78), uTt.darkMode)));
    col = mix(col, vec3(uTt.spark).mul(1.15), clamp(erodeRim.mul(0.68), 0, 1));
    alpha = clamp(alpha.add(inkMask.mul(shapeMask).mul(0.35).mul(tipMask).mul(arcAlive).mul(opacityNode)), 0, 1);

    // Thủy Mặc giữ mép cắt ánh vàng kim cổ sắc lẹm (không chìm trắng trên giấy tuyên), phong cách tối giữ lõi HDR nguyên bản
    const tipCol = mix(mix(vec3(uTt.spark).mul(1.15), vec3(uTt.core), 0.42), vec3(uTt.core).mul(uTt.darkMode.mul(0.35).add(1.1)), uTt.darkMode);
    const edgeCol = mix(vec3(uTt.spark), tipCol, rimLine);
    col = mix(col, edgeCol, clamp(edgeCore.mul(1.1).add(rimLine.mul(0.95)), 0, 1));

    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha, 0, 1);
    m.name = name;
    markBloom(m, 0.34 * VFX_BLOOM_K);
    return m;
  }

  private buildAll(): void {
    const rand = seededRandom(202611);

    // 1–3. 3 Cung Hero nguyên bản
    const heroConfigs: HeroCfg[] = [
      { rx: 9.6, rz: 3.75, w: 3.65, span: Math.PI * 1.16, camber: 0.56, helix: 0.62, pos: [-0.3, 2.05, 0.08], rot: [0.24, -0.4, 0.28], seed: 1.1, offset: 0.0, period: 0.21, dur: 0.195 },
      { rx: 4.65, rz: 1.95, w: 2.35, span: Math.PI * 1.05, camber: 0.42, helix: -0.32, pos: [0.82, 2.55, 0.62], rot: [1.38, 0.2, -1.52], seed: 3.7, offset: 0.025, period: 0.225, dur: 0.205 },
      { rx: 5.02, rz: 2.85, w: 2.45, span: Math.PI * 1.08, camber: 0.45, helix: 0.38, pos: [0.22, 2.95, -0.48], rot: [-0.74, 0.48, -0.34], seed: 6.4, offset: 0.05, period: 0.24, dur: 0.215 },
    ];
    heroConfigs.forEach((cfg, idx) => {
      const g = createCrescentArcGeometry({ radiusX: cfg.rx, radiusZ: cfg.rz, width: cfg.w, arcSpan: cfg.span, camber: cfg.camber, helix: cfg.helix, segU: 64, segV: 12 });
      const uPhase = uniform(0);
      const uOpacity = uniform(1);
      const m = this.buildSlashNode(uPhase, float(cfg.seed), uOpacity, float(0.96), `fx-thientram-hero-${idx}`);
      this.geos.push(g);
      this.mats.push(m);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      mesh.renderOrder = 13 + idx;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.heroes.push({ mesh, uPhase, uOpacity, cfg });
    });

    // 4. 40 nhát loạn trảm + 3 cung Echo (gộp chung 1 InstancedMesh chuẩn shader TS_SLASH_FRAG)
    const flurrySrc = createCrescentArcGeometry({ radiusX: 6.15, radiusZ: 3.38, width: 2.25, arcSpan: Math.PI * 0.98, camber: 0.36, helix: 0.33, segU: 36, segV: 8 });
    this.flurryAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLURRY_AND_ECHO * 4), 4); // phase, seed, opacity, inkAmount
    const flurryGeo = wrapInstGeo(flurrySrc, 'aSlash', this.flurryAttr);
    this.geos.push(flurrySrc, flurryGeo);
    for (let i = 0; i < MAX_FLURRY; i++) {
      const seed = rand() * 50;
      const startT = i < 4 ? 0.005 + i * 0.01 : 0.04 + ((i - 4) / 36) * 0.68;
      this.flurryData.push({
        startT,
        life: (0.46 + rand() * 0.26) / 6,
        repeatPeriod: (1.55 + rand() * 0.65) / 6,
        px: (rand() - 0.5) * 2.7,
        py: 1.35 + rand() * 2.25,
        pz: (rand() - 0.5) * 2.4,
        rx: (rand() - 0.5) * Math.PI * 1.45,
        ry: (rand() - 0.5) * Math.PI * 2,
        rz: (rand() - 0.5) * Math.PI * 1.45,
        sweepAngle: (rand() > 0.5 ? 1 : -1) * (0.45 + rand() * 0.45),
        randScale: Math.pow(rand(), 1.15),
        randY: rand(),
        randZ: rand(),
        seed,
      });
    }
    const aSlash = instancedBufferAttribute(this.flurryAttr) as N;
    const flurryMat = this.buildSlashNode(aSlash.x, aSlash.y, aSlash.z, aSlash.w, 'fx-thientram-flurry');
    this.mats.push(flurryMat);
    this.flurryMesh = new THREE.InstancedMesh(flurryGeo, flurryMat, MAX_FLURRY_AND_ECHO);
    this.flurryMesh.renderOrder = 12;
    this.flurryMesh.frustumCulled = false;
    this.group.add(this.flurryMesh);

    // 5. 12 vệt cung mực tàu đậm chuyên dụng (`TS_INK_FRAG`)
    const inkSrc = createCrescentArcGeometry({ radiusX: 8.25, radiusZ: 3.45, width: 1.45, arcSpan: Math.PI * 1.06, camber: 0.39, helix: 0.45, segU: 44, segV: 6 });
    this.inkAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INK * 2), 2); // phase, seed
    const inkGeo = wrapInstGeo(inkSrc, 'aInk', this.inkAttr);
    this.geos.push(inkSrc, inkGeo);
    for (let i = 0; i < MAX_INK; i++) {
      this.inkData.push({
        offset: i * 0.2,
        px: (rand() - 0.5) * 1.2,
        py: 1.75 + (i % 3) * 0.52,
        pz: (rand() - 0.5) * 1.05,
        rx: i === 0 ? 0.24 : 0.22 + (i - 3.5) * 0.4,
        ry: i === 0 ? -0.4 : -0.35 + i * 0.56,
        rz: i === 0 ? 0.28 : 0.2 + (i % 2 === 0 ? 0.36 : -0.84),
        sweepAngle: (i % 2 === 0 ? 1 : -1) * 0.38,
        randScale: (i % 4) / 3,
        seed: 12 + i * 6.7,
      });
    }
    const inkMat = this.buildInkArcMaterial();
    this.mats.push(inkMat);
    this.inkMesh = new THREE.InstancedMesh(inkGeo, inkMat, MAX_INK);
    this.inkMesh.renderOrder = 19;
    this.inkMesh.frustumCulled = false;
    this.group.add(this.inkMesh);

    // 6. 6 nhát chữ thập kim cương 3D (gồm 2 Finale X-Slashes)
    const xSrc = createDiamondStreakGeometry(1, 0.42);
    this.xSlashAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_XSLASH), 1);
    const xGeo = wrapInstGeo(xSrc, 'aAlpha', this.xSlashAttr);
    this.geos.push(xSrc, xGeo);
    this.xSlashData = [
      { startT: 0.0, period: 0.21, life: 0.055, rx: 0.12, ry: -0.35, rz: 0.62, len: 9.2 },
      { startT: 0.01, period: 0.21, life: 0.055, rx: -0.18, ry: 0.25, rz: -0.68, len: 7.2 },
      { startT: 0.09, period: 0.235, life: 0.06, rx: 0.25, ry: 0.72, rz: 1.15, len: 10.6 },
      { startT: 0.105, period: 0.235, life: 0.06, rx: -0.22, ry: -0.65, rz: -1.1, len: 6.4 },
      { startT: -0.5, period: 99, life: 0.15, rx: 0.15, ry: -0.32, rz: 0.48, len: 12.2, isFinale: true },
      { startT: -0.48, period: 99, life: 0.15, rx: -0.15, ry: 0.38, rz: -0.58, len: 11.4, isFinale: true },
    ];
    const xMat = this.buildNeedleMaterial();
    this.mats.push(xMat);
    this.xSlashMesh = new THREE.InstancedMesh(xGeo, xMat, MAX_XSLASH);
    this.xSlashMesh.renderOrder = 17;
    this.xSlashMesh.frustumCulled = false;
    this.group.add(this.xSlashMesh);

    // 7. Lõi xoáy mực billboard + Vũng mực nền (`TS_RADIAL_FRAG`)
    const quadSrc = new THREE.PlaneGeometry(1, 1);
    this.radialAttr = new THREE.InstancedBufferAttribute(new Float32Array(2 * 2), 2); // intensity, mode (0 core, 1 groundPool)
    const radGeo = wrapInstGeo(quadSrc, 'aRadial', this.radialAttr);
    this.geos.push(quadSrc, radGeo);
    const radMat = this.buildRadialMaterial();
    this.mats.push(radMat);
    this.radialMesh = new THREE.InstancedMesh(radGeo, radMat, 2);
    this.radialMesh.renderOrder = 2;
    this.radialMesh.frustumCulled = false;
    this.group.add(this.radialMesh);

    // 8. 32 vết chém khắc mặt đất (`TS_GROUND_MARK_FRAG`)
    const markSrc = new THREE.PlaneGeometry(1, 1);
    this.markAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MARKS), 1);
    const markGeo = wrapInstGeo(markSrc, 'aAlpha', this.markAttr);
    this.geos.push(markSrc, markGeo);
    for (let i = 0; i < MAX_MARKS; i++) {
      const ang = (i / MAX_MARKS) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const dist = (0.6 + rand() * 3.8) * 1.5;
      this.markData.push({
        appearFrac: 0.005 + (i / MAX_MARKS) * 0.44,
        x: Math.cos(ang) * dist * 1.25,
        z: Math.sin(ang) * dist * 0.85,
        rotY: rand() * Math.PI * 2,
        len: (2.6 + rand() * 3.8) * 1.5,
        wid: ((0.22 + rand() * 0.42) * 3) / 5,
      });
    }
    const markMat = this.buildGroundMarkMaterial();
    this.mats.push(markMat);
    this.markMesh = new THREE.InstancedMesh(markGeo, markMat, MAX_MARKS);
    this.markMesh.renderOrder = 3;
    this.markMesh.frustumCulled = false;
    this.group.add(this.markMesh);

    // 9. 20 khe nứt tỏa tia mặt đất (`TS_FISSURE_FRAG`)
    const fisSrc = new THREE.PlaneGeometry(1, 1);
    this.fissureAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FISSURES), 1);
    const fisGeo = wrapInstGeo(fisSrc, 'aAlpha', this.fissureAttr);
    this.geos.push(fisSrc, fisGeo);
    for (let i = 0; i < MAX_FISSURES; i++) {
      this.fissureData.push({
        triggerT: (i / MAX_FISSURES) * 0.3,
        period: 0.31 + (i % 3) * 0.07,
        life: 0.12,
        ang: (i / MAX_FISSURES) * Math.PI * 2 + (rand() - 0.5) * 0.35,
        maxLen: (5.8 + rand() * 3.4) * 1.5,
        wid: (0.75 + rand() * 0.55) / 5,
      });
    }
    const fisMat = this.buildFissureMaterial();
    this.mats.push(fisMat);
    this.fissureMesh = new THREE.InstancedMesh(fisGeo, fisMat, MAX_FISSURES);
    this.fissureMesh.renderOrder = 4;
    this.fissureMesh.frustumCulled = false;
    this.group.add(this.fissureMesh);
  }

  private buildInkArcMaterial(): THREE.MeshStandardNodeMaterial {
    const m = ttMat(true, false);
    const inst = instancedBufferAttribute(this.inkAttr) as N; // x phase, y seed
    const st = uv();
    const u = st.x;
    const v = st.y.div(max(float(0.35), uTt.thickness)).toVar();
    const alive = step(0.001, inst.x).mul(step(inst.x, 0.999)).mul(step(v, 1));
    const headP = smoothstep(0, 0.2, inst.x).toVar();
    const tailP = smoothstep(0.3, 1, inst.x).toVar();
    const head = invSmooth(headP.add(0.02), headP.sub(0.08), u);
    const tail = smoothstep(tailP.sub(0.04), tailP.add(0.24), u);
    const n = fbmV(vec2(u.mul(8.2).sub(uTt.time.mul(2.0)).add(inst.y.mul(11)), v.mul(14))).toVar();
    const coreRibbon = smoothstep(0.24, 0.48, n.mul(float(1).sub(abs(v.sub(0.34)).mul(2))));
    const fade = invSmooth(1, 0.58, inst.x);
    const alpha = coreRibbon.mul(head).mul(tail).mul(fade).mul(smoothstep(0, 0.05, u)).mul(invSmooth(1, 0.78, u)).mul(uTt.inkOpacity).mul(alive);
    const rim = invSmooth(0.06, 0, v).mul(0.45);
    let col: N = mix(vec3(uTt.ink).mul(0.85), vec3(uTt.deep).mul(0.65), smoothstep(0.52, 0.86, n).mul(0.42));
    col = mix(col, vec3(uTt.mid).mul(0.95), rim);
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(alpha.mul(1.18), 0, 0.97);
    m.name = 'fx-thientram-ink';
    return m;
  }

  private buildNeedleMaterial(): THREE.MeshStandardNodeMaterial {
    const m = ttMat(true, false);
    const aAlpha = instancedBufferAttribute(this.xSlashAttr) as N;
    const st = uv();
    const along = safePow(sin(st.x.mul(Math.PI)), 0.72).toVar();
    const across = float(1).sub(abs(st.y.sub(0.5)).mul(2)).toVar();
    const n = fbmV(vec2(st.x.mul(8), st.y.mul(6)));
    const body = smoothstep(0.1, 0.85, across.mul(along).mul(n.mul(0.45).add(0.72)));
    const core = safePow(clamp(across, 0, 1), 2.4).mul(along).toVar();
    // Viền mực tàu mảnh bọc ngoài lõi kim bạch (đặc biệt sắc trên Thủy Mặc) để nhát chữ thập X-Slash bật nổi rõ giữa sân sáng
    const inkFrame = smoothstep(0.08, 0.26, across).mul(invSmooth(0.58, 0.28, across)).mul(along);
    let col: N = mix(vec3(uTt.ink), vec3(uTt.spark).mul(1.12), smoothstep(0.32, 0.72, across));
    col = mix(col, mix(vec3(uTt.spark).mul(1.2), vec3(uTt.core), uTt.darkMode.mul(0.55).add(0.45)), clamp(core.mul(1.15), 0, 1));
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(body.mul(0.86).add(inkFrame.mul(0.42)).add(core).mul(aAlpha), 0, 1);
    m.name = 'fx-thientram-xslash';
    markBloom(m, 0.44 * VFX_BLOOM_K);
    return m;
  }

  private buildRadialMaterial(): THREE.MeshStandardNodeMaterial {
    const m = ttMat(true, false);
    const inst = instancedBufferAttribute(this.radialAttr) as N; // x intensity, y mode (0 coreGlow, 1 groundPool)
    const p = uv().sub(0.5).mul(2);
    const r = length(p).toVar();
    const inCirc = step(r, 1).mul(invSmooth(1, 0.82, r));
    const ang = atan(p.y, p.x);
    const isPool = step(0.5, inst.y);

    // mode 0: core ink vortex glow
    const turb = fbmV(vec2(ang.mul(2.2).add(uTt.time.mul(0.4)), r.mul(4).sub(uTt.time.mul(0.45))));
    const g0 = exp(r.mul(r).mul(-3.8)).mul(turb.mul(0.35).add(0.68));
    let c0: N = mix(vec3(uTt.ink), vec3(uTt.mid), invSmooth(0.85, 0.25, r));
    c0 = mix(c0, vec3(uTt.spark), exp(r.mul(r).mul(-12)).mul(uTt.darkMode.mul(0.35).add(0.45)));
    const a0 = g0.mul(inst.x).mul(0.65);

    // mode 1: ground ink pool
    const scorch = fbmV(vec2(ang.mul(3), r.mul(4.5)));
    const pool = safePow(max(float(0), float(1).sub(r)), 1.85).mul(scorch.mul(0.35).add(0.75));
    let c1: N = mix(vec3(uTt.mid), vec3(uTt.ink), smoothstep(0.2, 0.85, float(1).sub(r)));
    c1 = mix(c1, vec3(uTt.spark), safePow(max(float(0), float(1).sub(r)), 4.2).mul(0.35));
    const a1 = pool.mul(inst.x).mul(0.72);

    m.colorNode = softCapHDR(mix(c0, c1, isPool));
    m.opacityNode = clamp(mix(a0, a1, isPool).mul(inCirc), 0, 1);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    m.name = 'fx-thientram-radial';
    return m;
  }

  private buildGroundMarkMaterial(): THREE.MeshStandardNodeMaterial {
    const m = ttMat(true, false);
    const aAlpha = instancedBufferAttribute(this.markAttr) as N;
    const st = uv();
    const along = safePow(sin(st.x.mul(Math.PI)), 0.58).toVar();
    const n1 = fbmV(vec2(st.x.mul(7.5), st.y.mul(4.2))).toVar();
    const n2 = fbmV(vec2(st.x.mul(16), st.y.mul(9)));
    const across = float(1).sub(abs(st.y.sub(0.5)).mul(2)).toVar();
    const gouge = smoothstep(0.18, 0.6, across.mul(along).mul(n1.mul(0.78).add(0.62)));
    const seam = safePow(clamp(across.mul(along).mul(n2.mul(0.45).add(0.75)), 0, 1), 3.2);
    let col: N = mix(vec3(uTt.ink), vec3(uTt.deep), smoothstep(0.25, 0.75, n1).mul(0.65));
    col = mix(col, vec3(uTt.spark), seam.mul(0.65));
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(gouge.mul(aAlpha).mul(0.94), 0, 1);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    m.name = 'fx-thientram-mark';
    return m;
  }

  private buildFissureMaterial(): THREE.MeshStandardNodeMaterial {
    const m = ttMat(true, false);
    const aAlpha = instancedBufferAttribute(this.fissureAttr) as N;
    const st = uv();
    const along = smoothstep(0, 0.14, st.x).mul(invSmooth(1, 0.25, st.x)).toVar();
    const across = float(1).sub(abs(st.y.sub(0.5)).mul(2)).toVar();
    const n = fbmV(vec2(st.x.mul(10), st.y.mul(7)));
    const crack = smoothstep(0.2, 0.7, across.mul(along).mul(n.mul(0.8).add(0.62))).toVar();
    const hot = safePow(clamp(across.mul(along), 0, 1), 2.6);
    let col: N = mix(vec3(uTt.ink), vec3(uTt.deep), crack.mul(0.65));
    col = mix(col, vec3(uTt.spark).mul(1.15), hot.mul(0.92));
    m.colorNode = softCapHDR(col);
    m.opacityNode = clamp(crack.mul(1.08).mul(aAlpha), 0, 1);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    m.name = 'fx-thientram-fissure';
    markBloom(m, 0.3 * VFX_BLOOM_K);
    return m;
  }

  private hideAll(): void {
    for (const h of this.heroes) h.mesh.visible = false;
    const ins = [this.flurryMesh, this.inkMesh, this.xSlashMesh, this.radialMesh, this.markMesh, this.fissureMesh];
    for (const m of ins) {
      m.count = 0;
      (m.geometry as THREE.InstancedBufferGeometry).instanceCount = 0;
      m.visible = false;
    }
    this.group.visible = false;
  }

  private commitInst(m: THREE.InstancedMesh, count: number, attr: THREE.InstancedBufferAttribute): void {
    m.count = count;
    (m.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
    m.visible = count > 0;
    if (count > 0) {
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, count * 16);
      m.instanceMatrix.needsUpdate = true;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  /** Bắt đầu phát nguyên bản Nhất Thuấn Thiên Trảm (2,5 s) tại tâm (tx, ty, tz). */
  play(tx: number, ty: number, tz: number): void {
    this.group.position.set(tx, ty, tz);
    this.group.scale.setScalar(this.worldScale);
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
    if (this.age >= TT_DURATION) {
      this.stop();
      return;
    }
    this.sample(this.age);
  }

  private sample(tRaw: number): void {
    const D = TT_DURATION;
    const t = Math.max(0, Math.min(D, tRaw));
    const tAnim = t * 6;
    const thick = 1.74;
    const stopT = D - 0.36;

    const envIn = sstep(0, 0.05, t);
    const envStorm = 1 - sstep(stopT, stopT + 0.22, t);
    const envTail = 1 - sstep(stopT + 0.1, D - 0.04, t);
    const finalePulse = Math.exp(-Math.pow((t - (stopT - 0.08)) / 0.1, 2)) * 0.35;
    const stormEnergy = clamp01(envIn * envStorm + finalePulse * envTail);

    const dissolveErode = sstep(stopT + 0.04, stopT + 0.28, t) * 0.88;
    uTt.time.value = tAnim;
    uTt.erodeExtra.value = dissolveErode;

    let flurryN = 0;

    // 1–3. 3 Cung Hero + 3 Cung Echo (Echo nằm trong flurryMesh slots 40..42 để giữ tổng 9 draw calls)
    for (let i = 0; i < this.heroes.length; i++) {
      const h = this.heroes[i]!;
      const cfg = h.cfg;
      const dt = t - cfg.offset;
      let bestPhase = 0;
      let activeCycleIdx = 0;
      if (dt >= 0 && t < stopT + 0.26) {
        activeCycleIdx = Math.floor(dt / cfg.period);
        if (cfg.offset + activeCycleIdx * cfg.period <= stopT + 0.02) {
          const lt = dt % cfg.period;
          if (lt <= cfg.dur) bestPhase = clamp01(lt / cfg.dur);
        }
      }
      const heroAlpha = 1 - sstep(stopT + 0.06, stopT + 0.26, t);
      const heroScalePulse = 1 + (((activeCycleIdx * 37 + i * 19) % 10) / 9 - 0.45) * 0.52;
      const whip = (sstep(0, 0.35, bestPhase) - 0.35) * 0.38;
      const altTilt = (activeCycleIdx % 2 === 0 ? 1 : -1) * 0.18;

      h.uPhase.value = bestPhase;
      h.uOpacity.value = heroAlpha;
      h.mesh.rotation.set(cfg.rot[0] + altTilt * 0.5, cfg.rot[1] + whip, cfg.rot[2] + altTilt);
      h.mesh.scale.setScalar(heroScalePulse);
      h.mesh.visible = bestPhase > 0.001 && bestPhase < 0.999 && heroAlpha > 0.01;

      // Cung Echo tương ứng (lùi 0,1 pha, opacity 0,42)
      const echoPhase = clamp01(bestPhase - 0.1);
      if (bestPhase > 0.1 && echoPhase > 0.001 && heroAlpha > 0.01) {
        this._p.set(cfg.pos[0], cfg.pos[1] - 0.04, cfg.pos[2]);
        this._q.setFromEuler(this._e.set(cfg.rot[0] + altTilt * 0.5, cfg.rot[1] + whip - 0.1, cfg.rot[2] + altTilt));
        this._s.set(((cfg.rx * 1.05) / 6.15) * heroScalePulse, ((cfg.camber * 0.78) / 0.36) * heroScalePulse, ((cfg.rz * 1.05) / 3.38) * heroScalePulse);
        this._m.compose(this._p, this._q, this._s);
        this.flurryMesh.setMatrixAt(flurryN, this._m);
        this.flurryAttr.setXYZW(flurryN, echoPhase, cfg.seed + 20, 0.42 * heroAlpha, 0.72);
        flurryN++;
      }
    }

    // 4. 40 nhát loạn trảm instanced
    const flurryFade = 1 - sstep(stopT, stopT + 0.22, t);
    if (flurryFade > 0.02) {
      for (let i = 0; i < this.flurryData.length; i++) {
        const d = this.flurryData[i]!;
        if (t >= d.startT && d.startT + Math.floor((t - d.startT) / d.repeatPeriod) * d.repeatPeriod <= stopT) {
          const localT = (t - d.startT) % d.repeatPeriod;
          if (localT < d.life) {
            const phase = localT / d.life;
            const cycleNum = Math.floor((t - d.startT) / d.repeatPeriod);
            this._p.set(d.px, d.py, d.pz);
            const whip = sstep(0, 0.45, phase) * d.sweepAngle;
            this._q.setFromEuler(this._e.set(d.rx + cycleNum * 0.85, d.ry + whip + cycleNum * 1.25, d.rz));
            const baseAmp = 1 + (d.randScale * 1.52 - 0.42);
            const sc = (0.78 + 0.34 * sstep(0, 0.3, phase)) * (0.65 + 0.35 * flurryFade);
            const sy = 1 + (d.randY * 1.1 - 0.28);
            this._s.set(baseAmp * sc, sy * sc, baseAmp * (0.85 + d.randZ * 0.3) * sc);
            this._m.compose(this._p, this._q, this._s);
            this.flurryMesh.setMatrixAt(flurryN, this._m);
            this.flurryAttr.setXYZW(flurryN, phase, d.seed, 0.94, 0.92);
            flurryN++;
          }
        }
      }
    }
    this.commitInst(this.flurryMesh, flurryN, this.flurryAttr);

    // 5. 12 vệt cung mực tàu đậm
    const inkOp = 0.98 * (1 - sstep(stopT + 0.06, stopT + 0.28, t));
    uTt.inkOpacity.value = inkOp;
    let inkN = 0;
    if (inkOp > 0.01 && t < stopT + 0.28) {
      for (let i = 0; i < this.inkData.length; i++) {
        const d = this.inkData[i]!;
        const off = d.offset / 6;
        const per = 0.245;
        const dur = 0.195;
        const dt = t - off;
        if (dt >= 0) {
          const cyc = Math.floor(dt / per);
          if (off + cyc * per <= stopT + 0.02) {
            const phase = clamp01((dt % per) / dur);
            if (phase > 0.001 && phase < 0.999) {
              this._p.set(d.px, d.py, d.pz);
              const whip = sstep(0, 0.4, phase) * d.sweepAngle;
              this._q.setFromEuler(this._e.set(d.rx + cyc * 0.3, d.ry + whip + cyc * 0.6, d.rz));
              this._s.setScalar(1 + (d.randScale * 1.14 - 0.38));
              this._m.compose(this._p, this._q, this._s);
              this.inkMesh.setMatrixAt(inkN, this._m);
              this.inkAttr.setXY(inkN, phase, d.seed);
              inkN++;
            }
          }
        }
      }
    }
    this.commitInst(this.inkMesh, inkN, this.inkAttr);

    // 6. 6 nhát chữ thập kim cương 3D
    const xFade = 1 - sstep(stopT + 0.02, stopT + 0.22, t);
    let xN = 0;
    if (xFade > 0.02) {
      for (let i = 0; i < this.xSlashData.length; i++) {
        const d = this.xSlashData[i]!;
        const st = d.isFinale ? Math.max(0.1, stopT - 0.12 + (i - 4) * 0.02) : d.startT;
        if (t >= st) {
          const cycleStart = st + Math.floor((t - st) / d.period) * d.period;
          const lt = (t - st) % d.period;
          if ((d.isFinale || cycleStart <= stopT) && lt < d.life) {
            const p = lt / d.life;
            const alpha = Math.sin(p * Math.PI) * xFade;
            if (alpha > 0.01) {
              this._p.set(0.12, 2.2, 0.08);
              this._q.setFromEuler(this._e.set(d.rx, d.ry, d.rz));
              this._s.set(d.len * (0.45 + 0.85 * sstep(0, 0.35, p)), (1.25 - 0.55 * p) * thick * 0.65, thick * 0.65);
              this._m.compose(this._p, this._q, this._s);
              this.xSlashMesh.setMatrixAt(xN, this._m);
              this.xSlashAttr.setX(xN, alpha);
              xN++;
            }
          }
        }
      }
    }
    this.commitInst(this.xSlashMesh, xN, this.xSlashAttr);

    // 7. Lõi xoáy mực billboard + Vũng mực nền
    let radN = 0;
    if (stormEnergy > 0.005) {
      this.camLocal.copy(this.cam).sub(this.group.position).multiplyScalar(1 / this.worldScale);
      this._dummy.position.set(0.12, 2.2, 0);
      this._dummy.lookAt(this.camLocal);
      this._dummy.scale.set(8.5, 8.5, 1);
      this._dummy.updateMatrix();
      this.radialMesh.setMatrixAt(radN, this._dummy.matrix);
      this.radialAttr.setXY(radN, stormEnergy * (0.62 + 0.08 * Math.sin(t * 12)), 0);
      radN++;

      this._p.set(0, 0.04, 0);
      this._q.setFromEuler(this._e.set(-Math.PI * 0.5, 0, 0));
      this._s.set(20.2, 15.3, 1);
      this._m.compose(this._p, this._q, this._s);
      this.radialMesh.setMatrixAt(radN, this._m);
      this.radialAttr.setXY(radN, stormEnergy * 0.88, 1);
      radN++;
    }
    this.commitInst(this.radialMesh, radN, this.radialAttr);

    // 8. 32 vết chém khắc mặt đất
    let markN = 0;
    for (let i = 0; i < this.markData.length; i++) {
      const d = this.markData[i]!;
      const appearT = d.appearFrac * Math.min(D, 5);
      const alpha = sstep(appearT, appearT + 0.06, t) * (1 - sstep(stopT + 0.1, D - 0.04, t));
      if (alpha > 0.01) {
        this._p.set(d.x, 0.05 + (i % 5) * 0.003, d.z);
        this._q.setFromEuler(this._e.set(-Math.PI * 0.5, 0, d.rotY));
        this._s.set(d.len, d.wid, 1);
        this._m.compose(this._p, this._q, this._s);
        this.markMesh.setMatrixAt(markN, this._m);
        this.markAttr.setX(markN, alpha);
        markN++;
      }
    }
    this.commitInst(this.markMesh, markN, this.markAttr);

    // 9. 20 khe nứt tỏa tia mặt đất
    const fisFade = 1 - sstep(stopT, stopT + 0.24, t);
    let fisN = 0;
    if (fisFade > 0.02) {
      for (let i = 0; i < this.fissureData.length; i++) {
        const d = this.fissureData[i]!;
        const dt = t - d.triggerT;
        if (dt >= 0) {
          const cyc = Math.floor(dt / d.period);
          const cycleStart = d.triggerT + cyc * d.period;
          const lt = dt % d.period;
          if (cycleStart <= stopT + 0.02 && lt <= d.life) {
            const p = lt / d.life;
            const ang = d.ang + cyc * 0.65;
            const curLen = 1.2 + (1 - Math.pow(1 - p, 2.8)) * d.maxLen;
            const alpha = (1 - sstep(0.28, 1, p)) * 0.92 * fisFade;
            if (alpha > 0.01) {
              const dist = curLen * 0.45;
              this._p.set(Math.cos(ang) * dist, 0.065 + (i % 3) * 0.004, Math.sin(ang) * dist);
              this._q.setFromEuler(this._e.set(-Math.PI * 0.5, 0, -ang));
              this._s.set(curLen, d.wid * (1.15 - 0.35 * p), 1);
              this._m.compose(this._p, this._q, this._s);
              this.fissureMesh.setMatrixAt(fisN, this._m);
              this.fissureAttr.setX(fisN, alpha);
              fisN++;
            }
          }
        }
      }
    }
    this.commitInst(this.fissureMesh, fisN, this.fissureAttr);
  }

  draws(): number {
    if (!this.active) return 0;
    let n = 0;
    for (const h of this.heroes) if (h.mesh.visible) n++;
    if (this.flurryMesh.visible) n++;
    if (this.inkMesh.visible) n++;
    if (this.xSlashMesh.visible) n++;
    if (this.radialMesh.visible) n++;
    if (this.markMesh.visible) n++;
    if (this.fissureMesh.visible) n++;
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
