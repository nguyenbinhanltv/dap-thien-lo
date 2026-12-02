// Vật liệu TSL của "Âm Dương Long Uyên Kiếm" (PR4). Năm vật liệu DÙNG CHUNG cho mọi thanh (một bộ cho cả game); màu theo phong cách là uniform cập nhật
// theo từng lưới (`luOwn`: kiếm của mình theo Cài đặt, kiếm người khác luôn `thuymac`; đổi tức thì, không biên dịch lại). Tham số riêng từng thanh đọc từ `mesh.userData` bằng `onObjectUpdate` (giống `render/materials/vfx.ts`):
//   luCharge 0..1  tụ lực (PR9 điều khiển: phù văn sáng, thái cực hộ thủ quay nhanh, hào quang/hạt đậm, viền lưỡi sáng)
//   luSpin   rad   pha xoay thêm của thái cực hộ thủ (tích phân trên CPU theo charge, để tăng tốc không giật)
//   luFade   0..1  độ hiện của hào quang + hạt (0 khi kiếm tra trên lưng)
//   luOwn    0|1   1 = kiếm của nhân vật mình (dùng phong cách Cài đặt)
//
// KHÔNG dùng `MeshBasicNodeMaterial`: trong cảnh có pass MRT (bloom/mặt nạ Họa Cảnh) Basic ném `TypeError ... reading 'r'` mỗi khung trên WebGL2 (ghi ở
// `game/character/swordProc.ts`). Dùng `MeshStandardNodeMaterial` tắt đèn; độ khối giả bằng một hướng sáng cố định trong view space + fresnel.
// Không texture ngoài: một `DataTexture` 256² sinh thủ tục một lần (R = dải phù văn sống lưỡi, G = mặt nạ âm của thái cực, B = viền kim thái cực);
// nhiễu chảy bằng `vnoise` (render/vfx/common.ts). HDR chặn ≤ `FX_MAX_HDR` (2,4).
import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  cameraProjectionMatrix,
  clamp,
  cos,
  dot,
  float,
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
//
// Phong cách chọn ở Cài đặt (`setLongUyenStyle`) CHỈ áp cho kiếm của nhân vật mình (`userData.luOwn = 1`, do `LongUyenSword.setOwn` ghi); kiếm của đối thủ
// Luận Đạo / người khác luôn ở phong cách mặc định `thuymac` (đỏ của khackim/uminh không bao giờ hiện trên địch: đỏ dành cho vạch cảnh báo của địch, HPL2).
// Màu là uniform cập nhật theo từng lưới (`onObjectUpdate`, cùng cách `luCharge`), trả về bảng màu dựng sẵn: đổi phong cách không biên dịch lại.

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

/** Phong cách người chơi chọn (chỉ cho kiếm của mình). */
let current: LongUyenStyleKey = DEFAULT_LONG_UYEN_STYLE;

/** Phong cách thực của một thanh theo cờ `luOwn` trên lưới (kiếm của mình theo Cài đặt, còn lại mặc định). */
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
  /** 1 = phong cách sáng (Thủy Mặc). */
  light: uniform(1).onObjectUpdate(({ object }) => palOf(object).light),
  /** 1 = hào quang/hạt dương cộng sáng. */
  add: uniform(0).onObjectUpdate(({ object }) => palOf(object).add),
};

/** Đổi phong cách kiếm của NHÂN VẬT MÌNH (Cài đặt / `?swordStyle=`); kiếm người khác không đổi. */
export function setLongUyenStyle(key: LongUyenStyleKey): void {
  current = key;
}

/** Phong cách người chơi đang chọn (kiếm của mình). */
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

// ---------- texture thủ tục ----------

const TEX = 256;
/** Chu kỳ dải phù văn dọc lưỡi (số ô texture trên cả chiều dài lưỡi; mỗi ô 3 ký hiệu). */
const RUNE_REPEAT = 7;

const sat = (x: number): number => Math.min(1, Math.max(0, x));
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = sat(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

/** Dải phù văn (kênh R): đường sống giữa + 3 ký hiệu mỗi ô (hai gạch ngang + gạch chéo | vòng | chữ thập; hình từ hash, không phải chữ đọc được). */
function runeAt(x: number, y: number): number {
  const cx = TEX / 2;
  let d = Math.abs(x - cx) - 2.5; // đường sống
  const cell = TEX / 3;
  for (let i = 0; i < 3; i++) {
    const cy = cell * (i + 0.5);
    const sx = 3.6;
    const sy = 2.4;
    const segs: [number, number, number, number][] = [
      [-18, -6, 18, -6],
      [-12, 6, 12, 6],
    ];
    if (i === 0) segs.push([-14, -14, 14, 14]);
    if (i === 2) segs.push([0, -15, 0, 15], [-16, 0, 16, 0]);
    for (const [ax, ay, bx, by] of segs) d = Math.min(d, segDist(x, y, cx + ax * sx, cy + ay * sy, cx + bx * sx, cy + by * sy) - 4.5);
    if (i === 1) d = Math.min(d, Math.abs(Math.hypot((x - cx) / sx, (y - cy) / sy) - 10) * 2.6 - 4.5);
  }
  return sat(0.5 - d / 2);
}

/** Thái cực (kênh G = âm, B = viền kim) trong đĩa [-1,1]²: bán kính hình 0,86, viền 0,86..1. */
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
  if (dLo < 0.15) yin = 0;
  if (dHi < 0.15) yin = 1;
  const ring = r >= R && r <= 1.02 ? 1 : 0;
  return [r < R ? yin : 0, ring];
}

let tex: THREE.DataTexture | null = null;
/** Atlas thủ tục dùng chung (sinh một lần, siêu mẫu 2×2). */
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

// ---------- khối chung ----------

/** Vật liệu Standard tắt đèn (xem đầu file). */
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

/** Hướng sáng giả trong view space (trên-phải-trước) + độ rọi. */
const LIGHT = vec3(0.38, 0.78, 0.5).normalize();
const lambert = (): N => max(dot(normalView, LIGHT), 0);
const fresnel = (p: number): N => pow(float(1).sub(abs(dot(normalView, positionViewDirection)).clamp(0, 1)), p);
const hdr = (c: N): N => min(c, vec3(FX_MAX_HDR));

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

  // Lưỡi: nửa dương / nửa âm theo `aSide`, nhiễu chảy dọc lưỡi, fresnel, phù văn sống lưỡi nhịp, viền sáng.
  const blade = flat('long-uyen-blade');
  {
    const side = attribute('aSide', 'float');
    const v = uv();
    const flow = vnoise(vec2(v.x.mul(12), v.y.mul(21).sub(time.mul(3.3))))
      .mul(0.65)
      .add(vnoise(vec2(v.x.mul(24).add(3.1), v.y.mul(42).sub(time.mul(5))).mul(0.35)))
      .toVar();
    const fres = fresnel(2.2).toVar();
    const yinSide = smoothstep(-0.1, 0.1, side);
    const yang = mix(vec3(U.yang).mul(0.85), vec3(U.yang).mul(mix(1.35, 1.05, light)), flow.mul(0.55).add(fres.mul(0.45)));
    const yin = mix(vec3(U.yin), vec3(U.yin).add(0.14), flow.mul(0.35).add(fres.mul(0.45)));
    const ridge = float(1).sub(smoothstep(0, 0.3, abs(side)));
    const rune = texture(atlas, vec2(clamp(side.mul(1.6).add(0.5), 0, 1), v.y.mul(RUNE_REPEAT))).r;
    const pulse = sin(time.mul(3).sub(v.y.mul(8))).mul(0.2).add(0.8).add(charge.mul(1.3));
    const withRune = mix(mix(yang, yin, yinSide), vec3(U.rune).mul(mix(1.55, 1.1, light)).mul(pulse), rune.mul(ridge));
    const edge = smoothstep(0.62, 0.95, abs(side)).mul(float(1).sub(yinSide.mul(0.55)));
    const shade = lambert().mul(0.25).add(0.85);
    const lit = withRune.mul(shade).add(vec3(U.edge).mul(edge).mul(mix(charge.mul(0.9).add(0.48), 0.18, light)));
    // Phong cách sáng: viền mực mảnh ở hai mép để nửa dương (giấy) không tan vào nền giấy.
    const inkLine = smoothstep(0.86, 0.98, abs(side)).mul(light).mul(0.75);
    blade.colorNode = hdr(mix(lit, vec3(U.yin), inkLine));
    markBloom(blade, 0.6 * VFX_BLOOM_K);
  }

  // Thân: màu theo `aMat`, khối giả (lambert + bóng phản chiếu cho kim loại/điểm nhấn + viền fresnel), tua đung đưa theo `aSway`.
  const body = flat('long-uyen-body');
  {
    const m = attribute('aMat', 'float');
    const sway = attribute('aSway', 'float');
    body.positionNode = positionGeometry.add(vec3(sin(time.mul(2)).mul(0.016), 0, cos(time.mul(1.5)).mul(0.012)).mul(sway));
    const isAccent = step(0.5, m).mul(float(1).sub(step(1.5, m)));
    const isShiny = float(1).sub(step(1.5, m));
    const base = mix(mix(vec3(U.metal), vec3(U.accent), step(0.5, m)), mix(vec3(U.hilt), vec3(U.tassel), step(2.5, m)), step(1.5, m)).toVar();
    const spec = pow(max(dot(reflect(positionViewDirection.negate(), normalView), LIGHT), 0), 18).mul(isShiny);
    const lit = base.mul(lambert().mul(0.75).add(0.45)).add(base.add(0.08).mul(spec).mul(mix(1.1, 0.55, light)));
    const em = vec3(U.metalEm).mul(float(1).sub(isAccent).mul(isShiny)).add(vec3(U.accent).mul(isAccent).mul(mix(0.45, 0.25, light).add(charge.mul(0.6))));
    body.colorNode = hdr(lit.add(em).add(vec3(U.accent).mul(fresnel(3)).mul(mix(0.3, 0.12, light))));
    markBloom(body, 0.2 * VFX_BLOOM_K);
  }

  // Đĩa thái cực: xoay hình theo `aSpin` (+ pha tụ lực `luSpin` cho đĩa hộ thủ), âm/dương + viền kim theo màu phù văn.
  const emblem = flat('long-uyen-emblem');
  {
    const disc = attribute('aDisc', 'vec2');
    const spin = attribute('aSpin', 'float');
    const ang = time.mul(spin).add(float(uSpin).mul(step(0, spin))).toVar();
    const c = cos(ang);
    const s = sin(ang);
    const p = vec2(disc.x.mul(c).sub(disc.y.mul(s)), disc.x.mul(s).add(disc.y.mul(c)));
    const t = texture(atlas, p.mul(0.5).add(0.5)).toVar();
    const base = mix(mix(vec3(0.94, 0.92, 0.86), vec3(0.03, 0.035, 0.04), t.g), vec3(U.rune), t.b);
    const glow = mix(0.45, 0.15, light).mul(charge.mul(0.5).add(1));
    emblem.colorNode = hdr(base.mul(lambert().mul(0.4).add(0.7)).add(base.mul(glow)));
    markBloom(emblem, 0.4 * VFX_BLOOM_K);
  }

  // Hào quang: bốn tấm vẫy trong vertex shader, alpha = nhiễu chảy × mép mềm; âm trộn thường, dương cộng sáng ở phong cách tối.
  const aura = flat('long-uyen-aura', true);
  {
    const v = uv();
    const yinA = attribute('aYin', 'float');
    const nrm = attribute('normal', 'vec3');
    const tan = attribute('tangent', 'vec4').xyz;
    const wz = sin(time.mul(2.2).add(v.y.mul(5.2)).add(v.x.mul(3))).mul(0.22 * K).mul(v.y);
    const wx = cos(time.mul(1.8).add(v.y.mul(4.2))).mul(0.12 * K).mul(v.y);
    aura.positionNode = positionGeometry.add(nrm.mul(wz)).add(tan.mul(wx));
    const n1 = vnoise(vec2(v.x.mul(8.4), v.y.mul(9.6).sub(time.mul(2.6))));
    const n2 = vnoise(vec2(v.x.mul(13.2).add(1.8), v.y.mul(14.4).sub(time.mul(4.1))));
    const n = n1.mul(n2).mul(2.6);
    const edgeX = smoothstep(0, 0.32, v.x).mul(float(1).sub(smoothstep(0.78, 1, v.x)));
    const edgeY = smoothstep(0, 0.14, v.y).mul(float(1).sub(smoothstep(0.62, 1, v.y)));
    const opacity = mix(mix(0.85, 0.5, light), mix(0.88, 0.75, light), yinA);
    const a = smoothstep(0.18, 0.72, n).mul(edgeX).mul(edgeY).mul(opacity).mul(uFade).toVar();
    // Mỗi lớp dương ≤ nửa trần HDR: hai tấm chéo nhau + hạt cộng dồn vẫn ≤ 2,4 khi tụ lực đầy.
    const c = mix(min(vec3(U.auraYang).mul(charge.mul(0.85).add(1)), vec3(FX_MAX_HDR * 0.5)), vec3(U.auraYin), yinA);
    const addK = float(U.add).mul(float(1).sub(yinA));
    aura.colorNode = hdr(c).mul(a);
    aura.opacityNode = a.mul(float(1).sub(addK));
    markBloom(aura, 0.5 * VFX_BLOOM_K);
  }

  // Hạt linh khí (trộn thường, không cần nhánh cộng sáng): quad billboard bay xoắn dọc lưỡi (quỹ đạo theo `aSeed` + thời gian), mờ ở hai đầu hành trình.
  const motes = flat('long-uyen-motes', true);
  {
    const seed = attribute('aSeed', 'vec4');
    const corner = attribute('aCorner', 'vec2');
    const yinA = attribute('aYin', 'float');
    const h = time.mul(0.14).mul(seed.w).add(seed.z).fract().toVar();
    const ang = seed.x.add(time.mul(1.2).mul(seed.w)).add(h.mul(3.2));
    const y0 = LONG_UYEN_INFO.bladeStart;
    const y = h.mul((LONG_UYEN_INFO.len - y0) * 1.05).add(y0);
    const center = vec3(cos(ang).mul(seed.y), y, sin(ang).mul(seed.y));
    const mv = modelViewMatrix.mul(vec4(center, 1)).xyz;
    const size = charge.mul(0.6).add(1).mul(0.014);
    motes.vertexNode = cameraProjectionMatrix.mul(vec4(mv.add(vec3(corner.mul(size), 0)), 1));
    const life = smoothstep(0, 0.15, h).mul(float(1).sub(smoothstep(0.72, 1, h)));
    const d = corner.length();
    const a = pow(float(1).sub(smoothstep(0, 1, d)), 1.5).mul(life).mul(0.85).mul(uFade).toVar();
    // Hạt luôn trộn thường (alpha = độ phủ): vẫn vào mặt nạ Họa Cảnh nên bút Kuwahara không nhòe hạt; ở phong cách tối hạt dương sáng hơn bù cho việc không cộng sáng.
    const c = mix(min(vec3(U.partYang).mul(mix(1.4, 1, light)), vec3(FX_MAX_HDR * 0.5)), vec3(U.partYin), yinA);
    motes.colorNode = c.mul(a);
    motes.opacityNode = a;
    markBloom(motes, 0.8 * VFX_BLOOM_K);
  }

  mats = { blade, body, emblem, aura, motes };
  return mats;
}
