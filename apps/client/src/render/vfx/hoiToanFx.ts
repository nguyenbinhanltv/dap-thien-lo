import * as THREE from 'three/webgpu';
import {
  abs,
  clamp,
  cos,
  exp,
  float,
  fwidth,
  instancedBufferAttribute,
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
import { type N, vnoise } from './common';

/**
 * Hồi Toàn Trảm — port nguyên bản không nén `azure-sweep.js` (`蒼刃迴斬`, `0,85 s`, quét tròn `300°`, bán kính `3,0 m`)
 * sang TSL WebGPU/WebGL2, thay VFX chiêu `nghich_kiem_chuyen_phong` (Nghịch Kiếm Chuyển Phong) của Kiếm tu:
 *   - Đầu lưỡi quét nhanh `0,08 → 0,32 s` tạo cung gần trọn vòng `300°` (`-2,35 rad` → `+2,886 rad`), dừng giữ dáng rồi đuôi đuổi kịp đầu `0,42 → 0,85 s`.
 *   - Đủ 4 lớp nguyên bản trên lưới 192 đoạn (biến dạng hoàn toàn trên GPU qua `positionNode`, 0 vòng lặp đỉnh CPU):
 *     1. `blade`: thân lưỡi rộng `0,9 m`, vân dòng chảy `flow` khử răng cưa `fwidth`, sóng gợn nhẹ theo `y`.
 *     2. `halo`: vầng sáng ngoài Gauss rộng `0,48 m`.
 *     3. `edge`: mép cắt rực sáng sắc lẹm rộng `0,056 m`.
 *     4. `streaks`: 12 dải tia dòng chảy instanced (hạt giống LCG `829641` nguyên bản) uốn gợn sóng sin bám trong thân lưỡi.
 *
 * Đúng 4 draw calls cố định khi đang phát (`<= FX_KIEM_DRAWS`), 0 draw call khi rảnh, 0 cấp phát trong `update()`, đồng bộ đủ 4 phong cách Long Uyên.
 */

export const HT_DURATION = 0.85;
const STREAK_CAP = 12;
const SWEEP_SEGS = 192;
const SWEEP_SEED = 829641;
const SWEEP_RADIUS = 3.0;
const SWEEP_SPAN = 5.235987756; // 300°
const SWEEP_START_ANG = -2.35;

interface HtPalette {
  /** Sắc chủ đạo của thân lưỡi & tia (trong JS gốc là `#2878ff`). */
  main: string;
  /** Sắc tối phía lưng lưỡi (tạo khối & độ tương phản trên nền giấy). */
  dark: string;
  /** Sắc pha hào quang & dải tia (`halo` / `streaks`). */
  halo: string;
  /** Sắc lõi mép cắt sắc lẹm (`edge`). */
  core: string;
  /** 0 = nền sáng giấy tuyên (Thủy Mặc), >0 = phong cách đậm rực HDR. */
  darkMode: number;
}

const STYLE_PALETTES: Readonly<Record<LongUyenStyleKey, HtPalette>> = {
  // Thủy Mặc: mực tàu lưng lưỡi → thanh ngọc trầm + ánh vàng kim cổ sắc lẹm trên giấy xuyến
  thuymac: { main: '#266158', dark: '#101616', halo: '#D8B862', core: '#FFFDF4', darkMode: 0 },
  // Ngân Long: nguyên bản sắc 蒼刃迴斬 (`#2878ff`, halo `#47d9ff`, lõi `#d9ffff`) của `azure-sweep.js`
  donghua: { main: '#2878FF', dark: '#1544B0', halo: '#47D9FF', core: '#D9FFFF', darkMode: 0.82 },
  // Khắc Kim: hoàng kim cổ rực rỡ + lưng chu sa trầm + lõi kim bạch
  khackim: { main: '#E8B02E', dark: '#7A2014', halo: '#F57A38', core: '#FFF6D0', darkMode: 0.7 },
  // U Minh: huyết sát rực đỏ + lưng mặc u tím thẫm + lõi hồng bạch
  uminh: { main: '#E82050', dark: '#2E0A1C', halo: '#B63890', core: '#FFDCE6', darkMode: 0.84 },
};

const initPal = STYLE_PALETTES[DEFAULT_LONG_UYEN_STYLE];
const uHt = {
  main: uniform(new THREE.Color(initPal.main)),
  dark: uniform(new THREE.Color(initPal.dark)),
  halo: uniform(new THREE.Color(initPal.halo)),
  core: uniform(new THREE.Color(initPal.core)),
  darkMode: uniform(initPal.darkMode),
  time: uniform(0),
  size: uniform(1),
  detail: uniform(1),
};

export function setHoiToanStyle(key: LongUyenStyleKey): void {
  const p = STYLE_PALETTES[key];
  uHt.main.value.set(p.main);
  uHt.dark.value.set(p.dark);
  uHt.halo.value.set(p.halo);
  uHt.core.value.set(p.core);
  uHt.darkMode.value = p.darkMode;
}

const HDR = vec3(Math.min(FX_MAX_HDR, 2.0));
const safePow = (x: N, p: number | N): N => pow(max(x, 1e-5), p);
/** smoothstep đảo chiều (hi > lo) an toàn trên cả WGSL (WebGPU) và GLSL (WebGL2). */
const invSmooth = (hi: number | N, lo: number | N, x: N): N => float(1).sub(smoothstep(lo, hi, x));
const softCapHDR = (col: N, knee = 1.24, slope = 0.8): N => {
  const pk = max(col.x, max(col.y, col.z)).toVar();
  const ex = max(pk.sub(knee), 0);
  const sc = float(knee).add(ex.div(float(1).add(ex.mul(slope)))).div(max(pk, 1e-5));
  return min(max(col.mul(mix(float(1), sc, step(knee, pk))), vec3(0)), HDR);
};

/** Tạo thuộc tính `seed` (vec4) cho 12 dải tia theo đúng bộ sinh LCG của `azure-sweep.js`. */
function createStreakSeeds(): THREE.InstancedBufferAttribute {
  const seeds = new Float32Array(STREAK_CAP * 4);
  let state = SWEEP_SEED >>> 0;
  for (let i = 0; i < seeds.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    seeds[i] = state / 4294967296;
  }
  return new THREE.InstancedBufferAttribute(seeds, 4);
}

/** Dựng nút vị trí đỉnh GPU cho từng lớp (0 = blade, 1 = halo, 2 = edge, 3 = streaks) khớp nguyên bản `azure-sweep.js`. */
function buildSweepPositionNode(layer: 0 | 1 | 2 | 3, seedAttr?: THREE.InstancedBufferAttribute): N {
  const uv0 = uv();
  const x = uv0.x;
  const y = uv0.y;
  const t = uHt.time;
  const head = mix(float(0.012), float(1), smoothstep(0.08, 0.32, t));
  const tail = smoothstep(0.42, 0.85, t);
  const along = mix(tail, head, x);
  const taper = safePow(max(float(0), sin(x.mul(Math.PI))), 0.45);
  const angle = float(SWEEP_START_ANG).add(along.mul(SWEEP_SPAN));

  let radius: N;
  let py: N = float(1.0);
  if (layer === 0) {
    radius = float(SWEEP_RADIUS).sub(float(1).sub(y).mul(0.9).mul(taper));
    py = float(1.0).add(sin(x.mul(Math.PI)).mul(float(1).sub(y)).mul(0.045));
  } else if (layer === 1) {
    radius = float(SWEEP_RADIUS).add(y.sub(0.5).mul(0.48).mul(taper));
  } else if (layer === 2) {
    radius = float(SWEEP_RADIUS).add(y.sub(0.5).mul(0.056).mul(taper));
  } else {
    const s = instancedBufferAttribute(seedAttr!);
    const baseOff = float(0.09).add(s.x.mul(0.68)).mul(taper);
    const widthOff = y.sub(0.5).mul(float(0.012).add(s.y.mul(0.018))).mul(taper);
    const waveOff = sin(along.mul(19).add(s.z.mul(6.283185)).sub(t.mul(4))).mul(0.012).mul(taper);
    radius = float(SWEEP_RADIUS).sub(baseOff).add(widthOff).add(waveOff);
    py = float(1.025);
  }
  return vec3(cos(angle).mul(radius), py, sin(angle).mul(radius)).mul(uHt.size);
}

function makeSweepMat(
  layer: 0 | 1 | 2 | 3,
  seedAttr?: THREE.InstancedBufferAttribute,
): THREE.MeshStandardNodeMaterial {
  const uv0 = uv();
  const x = uv0.x;
  const y = uv0.y;
  const t = uHt.time;
  const fade = smoothstep(0, 0.04, t).mul(invSmooth(0.85, 0.58, t));
  const ends = smoothstep(0, 0.035, x).mul(invSmooth(1, 0.985, x));

  let colNode: N;
  let alphaNode: N;
  let bloom = 0;

  if (layer === 0) {
    // Blade: vân dòng chảy khử răng cưa fwidth + gradient lưng tối -> mép sáng + xé nét cọ khô phi bạch cuối đuôi khi tan (vòng #58)
    const flow = y.mul(49).add(x.mul(8)).sub(t.mul(5)).add(sin(x.mul(14)).mul(0.45));
    const grain = safePow(float(0.5).add(sin(flow).mul(0.5)), 10).mul(invSmooth(2, 0.6, fwidth(flow)));
    const edge = smoothstep(0, 0.9, y);
    const dis = smoothstep(0.46, 0.84, t);
    const tailBias = float(1).sub(x).mul(0.48);
    const brushNz = vnoise(vec2(x.mul(18).sub(t.mul(6.5)), y.mul(6.5)))
      .mul(0.68)
      .add(vnoise(vec2(x.mul(36), y.mul(12).add(t.mul(3.2)))).mul(0.32))
      .toVar();
    const tearCut = dis.mul(float(0.58).add(tailBias));
    const phiBach = smoothstep(tearCut.sub(0.08), tearCut.add(0.16), brushNz).toVar();
    const tearRim = phiBach.mul(invSmooth(tearCut.add(0.3), tearCut.add(0.08), brushNz)).mul(dis);
    const baseAlpha = float(0.08).add(edge.mul(0.35)).add(grain.mul(0.12).mul(uHt.detail)).mul(smoothstep(0, 0.22, y));
    // Viền mực đậm dọc sống ngoài (chỉ mạnh trên giấy sáng Thủy Mặc `darkMode = 0`) để lưỡi cắt tách khối rõ trên nền giấy xuyến
    const inkSpine = smoothstep(0.68, 0.9, y).mul(invSmooth(1.0, 0.94, y)).mul(float(1).sub(uHt.darkMode));
    alphaNode = clamp(baseAlpha.mul(mix(float(1.85), float(1.15), uHt.darkMode)).add(inkSpine.mul(0.32)), 0, 0.95).mul(phiBach).mul(fade).mul(ends);
    const bodyCol = mix(uHt.dark, uHt.main.mul(1.18), edge)
      .mul(float(1).sub(inkSpine.mul(0.38)))
      .add(uHt.halo.mul(grain.mul(0.45).add(tearRim.mul(0.7))));
    colNode = softCapHDR(bodyCol);
  } else if (layer === 1) {
    // Halo: vầng sáng ngoài Gauss
    const d = abs(y.sub(0.5)).mul(2);
    alphaNode = exp(d.mul(d).mul(-6)).mul(invSmooth(1, 0.72, d)).mul(0.42).mul(uHt.detail).mul(fade).mul(ends);
    colNode = softCapHDR(mix(uHt.main, uHt.halo, 0.32).mul(1.25));
    bloom = VFX_BLOOM_K * 0.85;
  } else if (layer === 2) {
    // Edge: lưỡi cắt sắc lẹm rực sáng (Thủy Mặc pha vàng kim cổ `uHt.halo` để không chìm trắng trên nền giấy)
    const d = abs(y.sub(0.5)).mul(2);
    alphaNode = invSmooth(1, 0.12, d).mul(0.98).mul(fade).mul(ends);
    const edgeTip = mix(uHt.halo.mul(1.18), uHt.core.mul(1.45), uHt.darkMode);
    colNode = softCapHDR(mix(uHt.main, edgeTip, 0.82));
    bloom = VFX_BLOOM_K;
  } else {
    // Streaks: 12 dải tia dòng chảy bên trong thân lưỡi
    const s = instancedBufferAttribute(seedAttr!);
    const ribbon = invSmooth(1, 0.1, abs(y.sub(0.5)).mul(2));
    const stream = smoothstep(float(0.02).add(s.x.mul(0.12)), float(0.25).add(s.x.mul(0.12)), x).mul(
      invSmooth(1, float(0.72).add(s.x.mul(0.15)), x),
    );
    alphaNode = ribbon.mul(stream).mul(float(0.26).add(uHt.detail.mul(0.16))).mul(fade).mul(ends);
    colNode = softCapHDR(mix(uHt.main, uHt.halo.mul(1.25), 0.42));
    bloom = VFX_BLOOM_K * 0.8;
  }

  const m = new THREE.MeshStandardNodeMaterial();
  m.lights = false;
  m.roughness = 1;
  m.metalness = 0;
  m.emissiveNode = vec3(0, 0, 0);
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.positionNode = buildSweepPositionNode(layer, seedAttr);

  if (layer === 0) {
    m.blending = THREE.NormalBlending;
    m.colorNode = colNode;
    m.opacityNode = alphaNode;
  } else {
    // Premultiplied: nền giấy sáng (Thủy Mặc) giữ độ phủ để tia/viền không chìm trắng; phong cách tối phát sáng cộng HDR
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendEquation = THREE.AddEquation;
    m.colorNode = colNode.mul(alphaNode);
    m.opacityNode = alphaNode.mul(mix(float(0.78), float(0.12), uHt.darkMode));
  }
  if (bloom > 0) markBloom(m, bloom);
  return m;
}

export class HoiToanFx {
  readonly group = new THREE.Group();
  private active = false;
  private elapsed = 0;
  private follow: { x: number; y: number; z: number } | null = null;

  private readonly bladeMesh: THREE.Mesh;
  private readonly haloMesh: THREE.Mesh;
  private readonly edgeMesh: THREE.Mesh;
  private readonly streaksMesh: THREE.InstancedMesh;

  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  constructor() {
    this.group.name = 'HoiToanFx';
    this.group.visible = false;

    const bladeGeo = new THREE.PlaneGeometry(1, 1, SWEEP_SEGS, 1);
    const haloGeo = new THREE.PlaneGeometry(1, 1, SWEEP_SEGS, 1);
    const edgeGeo = new THREE.PlaneGeometry(1, 1, SWEEP_SEGS, 1);
    const streakGeo = new THREE.PlaneGeometry(1, 1, SWEEP_SEGS, 1);
    const seedAttr = createStreakSeeds();
    streakGeo.setAttribute('seed', seedAttr);

    const bladeMat = makeSweepMat(0);
    const haloMat = makeSweepMat(1);
    const edgeMat = makeSweepMat(2);
    const streakMat = makeSweepMat(3, seedAttr);

    this.geos.push(bladeGeo, haloGeo, edgeGeo, streakGeo);
    this.mats.push(bladeMat, haloMat, edgeMat, streakMat);

    this.bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
    this.bladeMesh.frustumCulled = false;
    this.bladeMesh.renderOrder = 1;
    this.group.add(this.bladeMesh);

    this.haloMesh = new THREE.Mesh(haloGeo, haloMat);
    this.haloMesh.frustumCulled = false;
    this.haloMesh.renderOrder = 2;
    this.group.add(this.haloMesh);

    this.streaksMesh = new THREE.InstancedMesh(streakGeo, streakMat, STREAK_CAP);
    this.streaksMesh.frustumCulled = false;
    this.streaksMesh.renderOrder = 3;
    const idMat = new THREE.Matrix4();
    for (let i = 0; i < STREAK_CAP; i++) this.streaksMesh.setMatrixAt(i, idMat);
    this.streaksMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.streaksMesh);

    this.edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
    this.edgeMesh.frustumCulled = false;
    this.edgeMesh.renderOrder = 4;
    this.group.add(this.edgeMesh);
  }

  /** Kích hoạt Hồi Toàn Trảm `300°` bám theo vị trí nhân vật đang lướt/xoay người. */
  play(actor: { x: number; y: number; z: number }, yawRadians: number, size = 1): void {
    this.follow = actor;
    this.group.position.set(actor.x, actor.y, actor.z);
    this.group.rotation.set(0, yawRadians, 0);
    uHt.size.value = size;
    uHt.time.value = 0;
    this.elapsed = 0;
    this.active = true;
    this.group.visible = true;
  }

  clear(): void {
    this.active = false;
    this.elapsed = 0;
    this.follow = null;
    this.group.visible = false;
  }

  get isActive(): boolean {
    return this.active;
  }

  draws(): number {
    return this.active && this.group.visible ? 4 : 0;
  }

  update(dt: number): void {
    if (!this.active) return;
    this.elapsed += Math.min(Math.max(dt, 0), 0.1);
    if (this.elapsed >= HT_DURATION) {
      this.clear();
      return;
    }
    if (this.follow) {
      this.group.position.set(this.follow.x, this.follow.y, this.follow.z);
    }
    uHt.time.value = this.elapsed;
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.streaksMesh.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
