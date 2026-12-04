// Vật liệu TSL của "Âm Dương Long Uyên Kiếm" (PR4 + nâng cấp chi tiết cao vòng #22). Năm vật liệu DÙNG CHUNG cho mọi thanh (một bộ cho cả game);
// màu theo phong cách là uniform cập nhật theo từng lưới (`luOwn`: kiếm của mình theo Cài đặt, kiếm người khác luôn `thuymac`; đổi tức thì, không biên dịch lại).
// Tham số riêng từng thanh đọc từ `mesh.userData` bằng `onObjectUpdate`:
//   luCharge 0..1  tụ lực (phù văn sáng, thái cực hộ thủ quay nhanh, hào quang/hạt đậm, viền lưỡi sáng)
//   luSpin   rad   pha xoay thêm của thái cực hộ thủ (tích phân trên CPU theo charge)
//   luFade   0..1  độ hiện của hào quang + hạt (0 khi kiếm tra trên lưng)
//   luOwn    0|1   1 = kiếm của nhân vật mình (dùng phong cách Cài đặt)
//
// KHÔNG dùng `MeshBasicNodeMaterial`: trong cảnh có pass MRT (bloom/mặt nạ Họa Cảnh) Basic ném `TypeError ... reading 'r'` mỗi khung trên WebGL2.
// Dùng `MeshStandardNodeMaterial` tắt đèn; độ khối 2 nguồn sáng (chính + rim) + specular kim loại rèn + fresnel + vảy rồng thủ tục.
// Atlas thủ tục `DataTexture` 512² siêu mẫu 2×2 (R = dải phù văn cổ dày nét, G = mặt nạ âm thái cực, B = vành kim kép thái cực). HDR ≤ `FX_MAX_HDR` (2,4).
import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  cameraProjectionMatrix,
  clamp,
  cos,
  dot,
  exp,
  float,
  fract,
  max,
  min,
  mix,
  modelViewMatrix,
  normalView,
  positionGeometry,
  positionViewDirection,
  pow,
  reflect,
  sin,
  smoothstep,
  step,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { markBloom } from '../../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../../materials/vfx';
import { type N, vnoise } from '../../vfx/common';
import { K, LONG_UYEN_INFO } from './geometry';
import { DEFAULT_LONG_UYEN_STYLE, LONG_UYEN_STYLE_KEYS, LONG_UYEN_STYLES, type LongUyenStyleKey } from './styles';

// ---------- uniform phong cách (theo từng thanh) ----------

interface StyleCols {
  metal: THREE.Color;
  metalEm: THREE.Color;
  accent: THREE.Color;
  hilt: THREE.Color;
  tassel: THREE.Color;
  yang: THREE.Color;
  yin: THREE.Color;
  rune: THREE.Color;
  edge: THREE.Color;
  auraYang: THREE.Color;
  auraYin: THREE.Color;
  partYang: THREE.Color;
  partYin: THREE.Color;
  light: number;
  add: number;
}
const C = (hex: string) => new THREE.Color(hex);
const PAL = Object.fromEntries(
  LONG_UYEN_STYLE_KEYS.map((k) => {
    const s = LONG_UYEN_STYLES[k];
    const cols: StyleCols = {
      metal: C(s.metal),
      metalEm: C(s.metalEmissive),
      accent: C(s.accent),
      hilt: C(s.hilt),
      tassel: C(s.tassel),
      yang: C(s.bladeYang),
      yin: C(s.bladeYin),
      rune: C(s.bladeRune),
      edge: C(s.bladeEdge),
      auraYang: C(s.auraYang),
      auraYin: C(s.auraYin),
      partYang: C(s.particleYang),
      partYin: C(s.particleYin),
      light: s.light ? 1 : 0,
      add: s.additive ? 1 : 0,
    };
    return [k, cols];
  }),
) as Record<LongUyenStyleKey, StyleCols>;

let current: LongUyenStyleKey = DEFAULT_LONG_UYEN_STYLE;

export function longUyenStyleFor(own: boolean): LongUyenStyleKey {
  return own ? current : DEFAULT_LONG_UYEN_STYLE;
}
const palOf = (o: THREE.Object3D | null | undefined): StyleCols => PAL[longUyenStyleFor(o?.userData.luOwn === 1)];
const col = (k: Exclude<keyof StyleCols, 'light' | 'add'>) => uniform(new THREE.Color()).onObjectUpdate(({ object }) => palOf(object)[k]);
const U = {
  metal: col('metal'),
  metalEm: col('metalEm'),
  accent: col('accent'),
  hilt: col('hilt'),
  tassel: col('tassel'),
  yang: col('yang'),
  yin: col('yin'),
  rune: col('rune'),
  edge: col('edge'),
  auraYang: col('auraYang'),
  auraYin: col('auraYin'),
  partYang: col('partYang'),
  partYin: col('partYin'),
  light: uniform(1).onObjectUpdate(({ object }) => palOf(object).light),
  add: uniform(0).onObjectUpdate(({ object }) => palOf(object).add),
};

export function setLongUyenStyle(key: LongUyenStyleKey): void {
  current = key;
}

export function getLongUyenStyle(): LongUyenStyleKey {
  return current;
}

// ---------- uniform theo từng lưới ----------

const ud = (o: THREE.Object3D | null | undefined, k: string, def: number): number => {
  const v = o?.userData[k];
  return typeof v === 'number' ? v : def;
};
const uCharge = uniform(0).onObjectUpdate(({ object }) => ud(object, 'luCharge', 0));
const uSpin = uniform(0).onObjectUpdate(({ object }) => ud(object, 'luSpin', 0));
const uFade = uniform(1).onObjectUpdate(({ object }) => ud(object, 'luFade', 1));

// ---------- texture thủ tục 512² ----------

const TEX = 512;
/** Chu kỳ dải phù văn dọc lưỡi (dày nét cổ triện, không phải chữ đọc được). */
const RUNE_REPEAT = 9;

const sat = (x: number): number => Math.min(1, Math.max(0, x));
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = sat(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

/** Dải phù văn cổ triện (kênh R): hai đường chỉ mảnh + 5 ký hiệu hình học sắc nét mỗi ô (không phải chữ đọc được). */
function runeAt(x: number, y: number): number {
  const cx = TEX / 2;
  // Hai đường chỉ mảnh song song bao lấy cột phù văn
  let d = Math.min(Math.abs(x - (cx - 72)), Math.abs(x - (cx + 72))) - 2.6;
  d = Math.min(d, Math.abs(x - cx) - 2.2);
  const cells = 5;
  const cell = TEX / cells;
  const idx = Math.floor(y / cell) % cells;
  const cy = cell * (idx + 0.5);
  const sx = 2.6;
  const sy = 2.1;
  const segs: [number, number, number, number][] = [
    [-20, -10, 20, -10],
    [-14, 10, 14, 10],
  ];
  if (idx === 0) segs.push([-16, -16, 16, 16], [16, -16, -16, 16]);
  else if (idx === 1) segs.push([0, -18, 0, 18], [-18, 0, 18, 0]);
  else if (idx === 2) segs.push([-16, -16, 0, 18], [16, -16, 0, 18]);
  else if (idx === 3) segs.push([-18, -14, -18, 14], [18, -14, 18, 14], [-18, 0, 18, 0]);
  else segs.push([-16, -16, 16, 0], [16, 0, -16, 16]);
  for (const [ax, ay, bx, by] of segs) d = Math.min(d, segDist(x, y, cx + ax * sx, cy + ay * sy, cx + bx * sx, cy + by * sy) - 4.4);
  if (idx === 1 || idx === 4) d = Math.min(d, Math.abs(Math.hypot((x - cx) / sx, (y - cy) / sy) - 11) * 2.2 - 3.6);
  return sat(0.5 - d / 2.2);
}

/** Thái cực (kênh G = âm, B = vành kim kép) trong đĩa [-1,1]²: bán kính hình 0,86, vành ngoài + chỉ trong. */
function taijiAt(px: number, py: number): [number, number] {
  const R = 0.86;
  const r = Math.hypot(px, py);
  const qx = px / R;
  const qy = py / R;
  const dLo = Math.hypot(qx, qy + 0.5);
  const dHi = Math.hypot(qx, qy - 0.5);
  let yin = qx > 0 ? 1 : 0;
  if (dLo < 0.5) yin = 1;
  else if (dHi < 0.5) yin = 0;
  if (dLo < 0.16) yin = 0;
  if (dHi < 0.16) yin = 1;
  // Vành kim ngoài (0,85..1,02) + chỉ kim mảnh sát mép (0,82..0,84)
  const ring = (r >= 0.85 && r <= 1.02) || (r >= 0.81 && r <= 0.835) ? 1 : 0;
  return [r < R ? yin : 0, ring];
}

let tex: THREE.DataTexture | null = null;
/** Atlas thủ tục 512² dùng chung (sinh một lần, siêu mẫu 2×2). */
export function longUyenTexture(): THREE.DataTexture {
  if (tex) return tex;
  const data = new Uint8Array(TEX * TEX * 4);
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let s = 0; s < 4; s++) {
        const fx = x + 0.25 + (s & 1) * 0.5;
        const fy = y + 0.25 + (s >> 1) * 0.5;
        r += runeAt(fx, fy);
        const [yin, ring] = taijiAt((fx / TEX) * 2 - 1, (fy / TEX) * 2 - 1);
        g += yin;
        b += ring;
      }
      const i = (y * TEX + x) * 4;
      data[i] = Math.round((r / 4) * 255);
      data[i + 1] = Math.round((g / 4) * 255);
      data[i + 2] = Math.round((b / 4) * 255);
      data[i + 3] = 255;
    }
  }
  tex = new THREE.DataTexture(data, TEX, TEX, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.name = 'long-uyen-atlas';
  tex.needsUpdate = true;
  return tex;
}

// ---------- khối chiếu sáng giả 2 nguồn sáng ----------

function flat(name: string, transparent = false): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, fog: false, transparent, depthWrite: !transparent });
  m.lights = false;
  m.emissiveNode = vec3(0, 0, 0);
  m.name = name;
  if (transparent) {
    // Màu đã nhân alpha trong shader; alpha = 0 ở phần cộng sáng ⇒ một lưới vừa trộn thường (âm, mực) vừa cộng sáng (dương, phong cách tối).
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor;
    m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    m.forceSinglePass = true;
  }
  return m;
}

/** Đèn chính trên-phải-trước + đèn viền ngược trái-sau để chạm khắc bạc/vàng nổi khối rõ rệt. */
const LIGHT = vec3(0.42, 0.78, 0.46).normalize();
const RIM_LIGHT = vec3(-0.65, 0.35, -0.68).normalize();
const safePow = (x: N, p: N | number): N => pow(max(x, float(1e-5)), p);
const lambert = (): N => max(dot(normalView, LIGHT), 0);
const rimDot = (): N => max(dot(normalView, RIM_LIGHT), 0);
const specPow = (p: number): N => safePow(max(dot(reflect(positionViewDirection.negate(), normalView), LIGHT), 0), p);
const fresnel = (p: number): N => safePow(float(1).sub(abs(dot(normalView, positionViewDirection)).clamp(0, 1)), p);
/** Nén tiệm cận đỉnh sáng HDR giữ bão hòa sắc độ 4 phong cách thay vì cắt bệt trắng cứng ở trần `FX_MAX_HDR`. */
const hdr = (c: N, knee = 1.55, slope = 0.34): N => {
  const k = float(knee);
  const peak = max(max(c.x, c.y), c.z);
  const excess = max(peak.sub(k), float(0));
  const softPeak = min(peak, k).add(excess.div(float(1).add(excess.mul(slope))));
  const scale = softPeak.div(max(peak, float(1e-5)));
  return min(c.mul(scale), vec3(FX_MAX_HDR));
};

let mats: LongUyenMaterials | null = null;

export interface LongUyenMaterials {
  blade: THREE.MeshStandardNodeMaterial;
  body: THREE.MeshStandardNodeMaterial;
  emblem: THREE.MeshStandardNodeMaterial;
  aura: THREE.MeshStandardNodeMaterial;
  motes: THREE.MeshStandardNodeMaterial;
}

/** Năm vật liệu dùng chung (tạo lười). */
export function longUyenMaterials(): LongUyenMaterials {
  if (mats) return mats;
  const atlas = longUyenTexture();
  const light = float(U.light);
  const charge = float(uCharge);

  // 1. LƯỠI KIẾM: chia Âm/Dương sắc nét có mạch khí uốn lượn, ấn Thái Cực nổi giữa lưỡi, phù văn cổ triện dọc sống & mặt âm, ánh kim vát cạnh.
  const blade = flat('long-uyen-blade');
  {
    const side = attribute('aSide', 'float');
    const v = uv();
    // Nhiễu uốn 2 tầng (domain-warped) tạo mạch khí chảy mềm từ gốc ra mũi thay vì mảng bệt
    const w1 = vnoise(vec2(v.x.mul(7), v.y.mul(14).sub(time.mul(2.1)))).toVar();
    const w2 = vnoise(vec2(v.x.mul(16).add(w1.mul(1.4)), v.y.mul(30).sub(time.mul(3.8)))).toVar();
    const wisp = smoothstep(0.32, 0.78, w2).toVar();
    const fres = fresnel(2.4).toVar();
    // Đường phân tách Âm/Dương uốn nhẹ như sóng khí ở sống giữa
    const seam = side.add(w1.sub(0.5).mul(0.08)).toVar();
    const yinSide = smoothstep(-0.06, 0.06, seam).toVar();
    const yang = mix(vec3(U.yang).mul(0.86), vec3(U.yang).mul(mix(1.38, 1.08, light)), wisp.mul(0.45).add(fres.mul(0.42)));
    const yin = mix(vec3(U.yin), vec3(U.yin).add(vec3(0.16, 0.17, 0.19)), wisp.mul(0.32).add(fres.mul(0.4)));
    const baseBlade = mix(yang, yin, yinSide).toVar();

    // Dải phù văn khắc sắc dọc sống giữa + hơi lệch sang mặt âm (như bản concept)
    const runeBand = float(1).sub(smoothstep(0.0, 0.44, abs(side.sub(0.14)))).toVar();
    const rune = texture(atlas, vec2(clamp(side.sub(0.14).mul(1.85).add(0.5), 0, 1), v.y.mul(RUNE_REPEAT))).r;
    const pulse = sin(time.mul(2.8).sub(v.y.mul(9))).mul(0.22).add(0.82).add(charge.mul(1.25)).toVar();
    const runeCol = vec3(U.rune).mul(mix(1.6, 1.15, light)).mul(pulse);
    const withRune = mix(baseBlade, runeCol, rune.mul(runeBand).mul(0.92)).toVar();

    // Ấn Thái Cực khắc nổi tròn tuyệt đối ngay giữa lưỡi (tỉ lệ dài/nửa-rộng = 6,15 / 0,24 = 25,625 ⇒ 1,65 × 25,625 ≈ 42,3)
    const emX = side.mul(1.65).toVar();
    const emY = v.y.sub(0.52).mul(42.3).toVar();
    const emR = vec2(emX, emY).length().toVar();
    const emMask = float(1).sub(smoothstep(0.86, 1.0, emR)).toVar();
    const emAng = time.mul(0.45).add(float(uSpin).mul(0.25)).toVar();
    const ec = cos(emAng);
    const es = sin(emAng);
    const emP = vec2(emX.mul(ec).sub(emY.mul(es)), emX.mul(es).add(emY.mul(ec)));
    const emTex = texture(atlas, clamp(emP.mul(0.5).add(0.5), 0.01, 0.99)).toVar();
    const emCol = mix(mix(vec3(U.yang), vec3(U.yin), emTex.g), vec3(U.rune).mul(mix(1.4, 1.05, light)), emTex.b);
    const withEmblem = mix(withRune, emCol, emMask.mul(0.92)).toVar();

    // Ánh kim vát cạnh + ánh sống kiếm giữa + sóng linh khí quét từ chuôi lên mũi + viền mực mảnh ở Thủy Mặc
    const spec = specPow(28).mul(mix(0.78, 0.48, yinSide)).toVar();
    const spine = float(1).sub(smoothstep(0.0, 0.09, abs(seam))).toVar();
    const wavePos = fract(v.y.sub(time.mul(0.55).add(charge.mul(0.65))));
    const qiWave = exp(abs(wavePos.sub(0.5)).mul(-16)).mul(charge.mul(0.85).add(0.22)).toVar();
    const edge = smoothstep(0.66, 0.96, abs(side)).mul(float(1).sub(yinSide.mul(0.5)));
    const shade = lambert().mul(0.28).add(rimDot().mul(0.14)).add(0.8);
    const lit = withEmblem
      .mul(shade)
      .add(vec3(U.edge).mul(spec).mul(mix(0.8, 0.5, light)))
      .add(vec3(U.rune).mul(spine.mul(0.28).add(qiWave.mul(0.55))).mul(mix(1.15, 0.78, light)))
      .add(vec3(U.edge).mul(edge).mul(mix(charge.mul(0.95).add(0.52), 0.22, light)));
    const inkLine = smoothstep(0.87, 0.99, abs(side)).mul(light).mul(0.78);
    blade.colorNode = hdr(mix(lit, vec3(U.yin), inkLine));
    markBloom(blade, 0.65 * VFX_BLOOM_K);
  }

  // 2. THÂN KIẾM (rồng cuộn, hộ thủ mây lửa, chuôi quấn nổi, đốc, tua): khối 2 đèn + vảy rồng 2 tầng + ánh kim bạc/vàng cổ + tua đung đưa.
  const body = flat('long-uyen-body');
  {
    const m = attribute('aMat', 'float');
    const sway = attribute('aSway', 'float');
    body.positionNode = positionGeometry.add(vec3(sin(time.mul(2.1)).mul(0.015), 0, cos(time.mul(1.6)).mul(0.011)).mul(sway));
    const isAccent = step(0.5, m).mul(float(1).sub(step(1.5, m))).toVar();
    const isMetal = float(1).sub(step(0.5, m)).toVar();
    const isShiny = float(1).sub(step(1.5, m)).toVar();
    const base = mix(mix(vec3(U.metal), vec3(U.accent), step(0.5, m)), mix(vec3(U.hilt), vec3(U.tassel), step(2.5, m)), step(1.5, m)).toVar();
    // Hoa văn vảy rồng 2 tầng + khe chạm tối (cavity) + gờ phản xạ kim loại sắc nét trên phần kim loại rồng
    const scale1 = vnoise(vec2(positionGeometry.x.mul(115).add(positionGeometry.z.mul(115)), positionGeometry.y.mul(170))).toVar();
    const scale2 = vnoise(vec2(positionGeometry.x.mul(240).sub(positionGeometry.z.mul(210)), positionGeometry.y.mul(320))).toVar();
    const scaleRidge = smoothstep(0.32, 0.78, scale1.mul(0.68).add(scale2.mul(0.32))).toVar();
    const relief = mix(float(1), scaleRidge.mul(0.66).add(0.54), isMetal).toVar();
    const diff = lambert().toVar();
    const rim = rimDot().toVar();
    const spec = specPow(34).mul(isShiny).mul(mix(float(1), scaleRidge.mul(0.65).add(0.65), isMetal)).toVar();
    const fres = fresnel(2.5).toVar();
    const lit = base
      .mul(relief)
      .mul(diff.mul(0.86).add(rim.mul(0.36)).add(0.28))
      .add(mix(base.add(0.22), vec3(U.edge), 0.48).mul(spec).mul(mix(1.48, 0.98, light)));
    const em = vec3(U.metalEm)
      .mul(isMetal)
      .add(vec3(U.accent).mul(isAccent).mul(mix(0.48, 0.24, light).add(charge.mul(0.65))));
    body.colorNode = hdr(lit.add(em).add(mix(vec3(U.accent), vec3(U.edge), isMetal.mul(0.5)).mul(fres).mul(mix(0.44, 0.24, light))));
    markBloom(body, 0.25 * VFX_BLOOM_K);
  }

  // 3. ĐĨA THÁI CỰC (hộ thủ, đốc, mặt dây tua): mặt cầu lồi bóng sơn mài + xoay theo tụ lực + đồng bộ đung đưa `aSway`.
  const emblem = flat('long-uyen-emblem');
  {
    const disc = attribute('aDisc', 'vec2');
    const spin = attribute('aSpin', 'float');
    const sway = attribute('aSway', 'float');
    emblem.positionNode = positionGeometry.add(vec3(sin(time.mul(2.1)).mul(0.015), 0, cos(time.mul(1.6)).mul(0.011)).mul(sway));
    const ang = time.mul(spin).add(float(uSpin).mul(step(0, spin))).toVar();
    const c = cos(ang);
    const s = sin(ang);
    const p = vec2(disc.x.mul(c).sub(disc.y.mul(s)), disc.x.mul(s).add(disc.y.mul(c)));
    const t = texture(atlas, p.mul(0.5).add(0.5)).toVar();
    const base = mix(mix(vec3(0.96, 0.94, 0.89), vec3(0.025, 0.03, 0.035), t.g), vec3(U.rune), t.b).toVar();
    const spec = specPow(36).mul(0.48).toVar();
    const glow = mix(0.42, 0.14, light).mul(charge.mul(0.55).add(1));
    emblem.colorNode = hdr(base.mul(lambert().mul(0.42).add(0.72)).add(base.mul(glow)).add(vec3(1, 0.98, 0.94).mul(spec)));
    markBloom(emblem, 0.42 * VFX_BLOOM_K);
  }

  // 4. HÀO QUANG: 4 dải lụa khí cuộn domain-warped tạo sợi khói/mực thanh mảnh ôm sát lưỡi (không còn mảng vàng bệt).
  const aura = flat('long-uyen-aura', true);
  {
    const v = uv();
    const yinA = attribute('aYin', 'float');
    const nrm = attribute('normal', 'vec3');
    const tan = attribute('tangent', 'vec4').xyz;
    const wz = sin(time.mul(2.4).add(v.y.mul(5.8)).add(v.x.mul(3.4))).mul(0.16 * K).mul(v.y);
    const wx = cos(time.mul(1.9).add(v.y.mul(4.5))).mul(0.09 * K).mul(v.y);
    aura.positionNode = positionGeometry.add(nrm.mul(wz)).add(tan.mul(wx));
    // Domain-warp tạo sợi mây/mực cuộn sắc nét thay vì khối nhiễu tròn
    const warp = vnoise(vec2(v.x.mul(4.5), v.y.mul(7.0).sub(time.mul(1.8)))).toVar();
    const n1 = vnoise(vec2(v.x.mul(7.5).add(warp.mul(1.6)), v.y.mul(11.5).sub(time.mul(2.8)))).toVar();
    const n2 = vnoise(vec2(v.x.mul(14.0).sub(warp.mul(1.2)), v.y.mul(18.0).sub(time.mul(4.4)))).toVar();
    // Ridge wispy: làm nổi các sợi khí uốn lượn, phần nền giữa các sợi trong suốt hẳn
    const ridge = safePow(float(1).sub(abs(n1.mul(2).sub(1))), 2.2).mul(n2.mul(1.35)).toVar();
    const edgeX = smoothstep(0.04, 0.36, v.x).mul(float(1).sub(smoothstep(0.68, 0.96, v.x)));
    const edgeY = smoothstep(0.03, 0.16, v.y).mul(float(1).sub(smoothstep(0.72, 0.98, v.y)));
    const opacity = mix(mix(0.88, 0.56, light), mix(0.86, 0.72, light), yinA);
    const a = smoothstep(0.16, 0.7, ridge).mul(edgeX).mul(edgeY).mul(opacity).mul(uFade).toVar();
    const yangCol = mix(vec3(U.auraYang), vec3(U.edge), smoothstep(0.45, 0.85, ridge).mul(0.45));
    const c = mix(min(yangCol.mul(charge.mul(0.85).add(1)), vec3(FX_MAX_HDR * 0.5)), vec3(U.auraYin), yinA);
    const addK = float(U.add).mul(float(1).sub(yinA));
    aura.colorNode = hdr(c).mul(a);
    aura.opacityNode = a.mul(float(1).sub(addK));
    markBloom(aura, 0.55 * VFX_BLOOM_K);
  }

  // 5. HẠT LINH KHÍ: tia sáng/giọt mực thon sắc (hình thoi thon dọc hướng bay) bay xoắn quanh lưỡi, phân lớp Dương cộng sáng / Âm giọt mực đậm.
  const motes = flat('long-uyen-motes', true);
  {
    const seed = attribute('aSeed', 'vec4');
    const corner = attribute('aCorner', 'vec2');
    const yinA = attribute('aYin', 'float');
    const h = time.mul(0.15).mul(seed.w).add(seed.z).fract().toVar();
    const ang = seed.x.add(time.mul(1.35).mul(seed.w)).add(h.mul(3.6));
    const y0 = LONG_UYEN_INFO.bladeStart;
    const y = h.mul((LONG_UYEN_INFO.len - y0) * 1.04).add(y0);
    const center = vec3(cos(ang).mul(seed.y), y, sin(ang).mul(seed.y));
    const mv = modelViewMatrix.mul(vec4(center, 1)).xyz;
    const baseSize = charge.mul(0.55).add(1).mul(0.014);
    // Tia sao 4 cánh / hạt mực hình thoi cân đối: đẹp ở mọi góc xoay kiếm (ngang, dọc, vung chém)
    motes.vertexNode = cameraProjectionMatrix.mul(vec4(mv.add(vec3(corner.mul(baseSize), 0)), 1));
    const life = smoothstep(0, 0.14, h).mul(float(1).sub(smoothstep(0.74, 1, h)));
    const star = abs(corner.x).add(abs(corner.y)).mul(0.82).toVar();
    const rad = corner.length().toVar();
    const d = mix(star, rad, 0.35).toVar();
    const core = safePow(float(1).sub(smoothstep(0, 1, d)), 2.3).toVar();
    const a = core.mul(life).mul(mix(float(0.95), float(0.98), yinA)).mul(uFade).toVar();
    const hotYang = mix(vec3(U.partYang), vec3(U.edge), core.mul(0.35)).mul(mix(1.48, 1.12, light));
    const c = mix(min(hotYang, vec3(FX_MAX_HDR * 0.5)), vec3(U.partYin), yinA);
    const addK = float(U.add).mul(float(1).sub(yinA));
    motes.colorNode = hdr(c).mul(a);
    motes.opacityNode = a.mul(float(1).sub(addK));
    markBloom(motes, 0.85 * VFX_BLOOM_K);
  }

  mats = { blade, body, emblem, aura, motes };
  return mats;
}
