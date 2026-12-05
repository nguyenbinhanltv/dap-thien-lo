import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  clamp,
  cos,
  exp,
  float,
  floor,
  fract,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  normalView,
  positionGeometry,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
  attribute,
} from 'three/tsl';
import { groundAt } from '../../base/levelCtx';
import { logger } from '../../base/log';
import { tunables } from '../../base/tune';
import { markBloom } from '../post';
import { FX_MAX_HDR, VFX_BLOOM_K } from '../materials/vfx';
import { longUyenTexture } from '../weapons/longUyen/materials';
import { markUpload, vnoise, type N } from './common';
import { knobNode } from './tuneNode';
import { MacNhanFx, setMacNhanStyle } from './macNhanFx';
import { ThienTramFx, setThienTramStyle } from './thienTramFx';
import { KiemQuatFx, setKiemQuatStyle } from './kiemQuatFx';
import { HoiToanFx, setHoiToanStyle } from './hoiToanFx';
import { LietKhongFx, setLietKhongStyle } from './lietKhongFx';
import { ThienKiemFx, setThienKiemStyle } from './thienKiemFx';
import { VanKiemFx, VK_JIAN_K, inkSwordColor, setVanKiemStyle, tasselSway, vanKiemJianGeometry, vkJianAxes } from './vanKiemFx';
import type { LongUyenStyleKey } from '../weapons/longUyen/styles';

/**
 * Bộ VFX Kiếm tu (Lạc Kiếm Quyết) port từ demo Gemini "Dark Xianxia" (`lac-kiem-quyet-gemini.html`): dải lụa khí (ribbon), phi kiếm instanced bay Bezier / xoắn
 * rồng, trăng khuyết chém, vòng xung kích, tia lửa, trận đồ ba tầng, cự kiếm. Bốn theme của source.
 *
 * Port trung thành `lac-kiem-quyet-v4.html`: theme là DỮ LIỆU (`KIEM_THEMES`, chọn bằng `setKiemTheme`), mặc định Thủy Mặc (`isInk` → NormalBlending + nhánh mực của shader); theme cộng sáng dùng `sky`/`darken`.
 *
 * 11 draw call cố định, mọi lưới/material dựng MỘT lần (lười, khi chiêu đầu tiên được phát) và sống suốt phiên; phát chiêu chỉ ghi vào mảng phẳng/ma trận
 * dùng lại. Dải lụa gộp CẢ 44 dải vào một lưới động. Kịch bản từng chiêu ở `game/fx/kiemSkills.ts`.
 */

// ---------- THEMES của source (`lac-kiem-quyet-v4.html`, dữ liệu nguyên văn) ----------
export interface KiemTheme {
  name: string;
  /** Mực: pha trộn thường (NormalBlending) + nhánh `uIsInk` của shader; ngược lại cộng sáng. */
  isInk: boolean;
  primary: number;
  secondary: number;
  core: number;
  bloomStrength: number;
  bloomThreshold: number;
}
export const KIEM_THEMES = {
  tiendao: { name: 'Tiên Đạo', isInk: false, primary: 0x00e5ff, secondary: 0xffd166, core: 0xffffff, bloomStrength: 1.05, bloomThreshold: 0.24 },
  thaico: { name: 'Thái Cổ', isInk: false, primary: 0xf59e0b, secondary: 0xfef08a, core: 0xffffff, bloomStrength: 1.1, bloomThreshold: 0.24 },
  madao: { name: 'Ma Đạo', isInk: false, primary: 0xff1e42, secondary: 0xa855f7, core: 0xffd6e0, bloomStrength: 1.15, bloomThreshold: 0.24 },
  // 4 phong cách đồng bộ Âm Dương Long Uyên Kiếm (vòng #23): Thủy Mặc, Ngân Long (donghua), Khắc Kim, U Minh
  thuymac: { name: 'Thủy Mặc', isInk: true, primary: 0x262a29, secondary: 0xccb368, core: 0xf4f0e4, bloomStrength: 0.28, bloomThreshold: 0.92 },
  donghua: { name: 'Ngân Long', isInk: false, primary: 0x6ef2ff, secondary: 0xdce7f4, core: 0xeefcff, bloomStrength: 0.95, bloomThreshold: 0.32 },
  khackim: { name: 'Khắc Kim', isInk: false, primary: 0xe2bc52, secondary: 0xd93829, core: 0xfff1bd, bloomStrength: 1.0, bloomThreshold: 0.3 },
  uminh: { name: 'U Minh', isInk: false, primary: 0xff284b, secondary: 0xf6edf0, core: 0xffccd5, bloomStrength: 1.05, bloomThreshold: 0.28 },
} as const satisfies Record<string, KiemTheme>;
export type KiemThemeId = keyof typeof KIEM_THEMES;
/** Theme mặc định (người dùng chốt 02/12): Thủy Mặc của source. Đổi bằng `setKiemTheme` / `setKiemSwordStyle`. */
export const KIEM_DEFAULT_THEME: KiemThemeId = 'thuymac';
let activeTheme: KiemTheme = KIEM_THEMES[KIEM_DEFAULT_THEME];
export const KIEM_PRIMARY = activeTheme.primary;
export const KIEM_SECONDARY = activeTheme.secondary;
export const KIEM_CORE = activeTheme.core;
const uP = uniform(new THREE.Color(activeTheme.primary));
const uS = uniform(new THREE.Color(activeTheme.secondary));
const uCore = uniform(new THREE.Color(activeTheme.core));
const uInk = uniform(activeTheme.isInk ? 1 : 0);
const blendMats: THREE.Material[] = [];
const vfxBlend = (): THREE.Blending => (activeTheme.isInk ? THREE.NormalBlending : THREE.AdditiveBlending);
/** Đổi theme: cập nhật màu, cờ mực và kiểu pha trộn của mọi material đã dựng. */
export function setKiemTheme(id: KiemThemeId): void {
  activeTheme = KIEM_THEMES[id];
  uP.value.setHex(activeTheme.primary);
  uS.value.setHex(activeTheme.secondary);
  uCore.value.setHex(activeTheme.core);
  uInk.value = activeTheme.isInk ? 1 : 0;
  for (const m of blendMats) {
    m.blending = vfxBlend();
    m.needsUpdate = true;
  }
}
/** Đồng bộ toàn bộ bộ VFX Kiếm tu (`kiemFx` + `vanKiemFx` + `macNhanFx` + `thienTramFx` + `kiemQuatFx` + `hoiToanFx` + `lietKhongFx` + `thienKiemFx`) theo 4 phong cách Âm Dương Long Uyên Kiếm. */
export function setKiemSwordStyle(key: LongUyenStyleKey): void {
  setVanKiemStyle(key);
  setMacNhanStyle(key);
  setThienTramStyle(key);
  setKiemQuatStyle(key);
  setHoiToanStyle(key);
  setLietKhongStyle(key);
  setThienKiemStyle(key);
  setKiemTheme(key);
}
export const kiemTheme = (): KiemTheme => activeTheme;
const HDR = float(Math.min(FX_MAX_HDR, 2));

// ---------- sức chứa ----------
export const KF = {
  swords: 340,
  /** Chỗ dành riêng cho vật trang trí bền (Kiếm Ý, Ngự Kiếm Trận, Kiếm Đan...). */
  deco: 24,
  ribbons: 44,
  segs: 28,
  rings: 160,
  sparks: 650,
  arrays: 24,
  slashes: 16,
  /**
   * Tấm phẳng (vệt, chớp, hố, rạn, tia sét...). #C79: 32 → 96. Đỉnh ô bận (`kiemPlanes.test.ts`): Lôi Đình Nhất Kiếm 44 (Kiếm Ý 0) / 49 (Kiếm Ý 5),
   * Kiếm Ảnh Bộ 34, Ngự Kiếm Trận 27; hai chiêu nặng chồng nhau (Luận Đạo) tới ~81. Vẫn 1 draw instanced; chi phí mỗi khung theo ô cao nhất đang dùng, không theo sức chứa.
   */
  planes: 96,
  giants: 8,
  dark: 4,
} as const;
const SW_TOTAL = KF.swords + KF.deco;
/** Pool job chung (tấm, trận đồ, vết chém, cự kiếm, vết tối, dải bám người): chỉ là object JS, không tốn GPU. */
const JOBS = 160;
const log = logger('kiemFx');
/** Hệ số cỡ phi kiếm/dải lụa so với demo: camera game xa hơn nên phóng ~1,35 để đọc được hình jian ở thumbnail. */
const KIEM_SIZE = 1.5;
/** Lưỡi dày hơn demo (mực đậm trên nền giấy sáng, camera xa: kiếm mảnh thành vạch): nhân bề ngang/dày. */
const KIEM_WIDTH = 1;

const instAttr = (cap: number, n = 4) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
const SW_A = instAttr(SW_TOTAL); // w = ngưỡng materialize (0 ẩn … ≥1,2 hiện đủ); x/y/z dành riêng
const TR_A = instAttr(KF.swords); // x = độ trong
const RG_A = instAttr(KF.rings); // x = tiến độ, y = seed
const AR_A = instAttr(KF.arrays); // x = độ trong, y = seed, z = màu phụ
const SL_A = instAttr(KF.slashes); // x = tiến độ 0..1 (uProgress), y = cung (rad), z = tỉ lệ trong, w = màu phụ
const PL_A = instAttr(KF.planes); // x = độ trong, y = kiểu (0 tấm, 1 vành, 2 quả cầu), z = màu phụ
const GI_A = instAttr(KF.giants); // x = độ trong, y = màu phụ
const DK_A = instAttr(KF.dark); // x = độ đậm

// ---------- hình học ----------
/**
 * Phi kiếm/cự kiếm 3D: thanh cổ kiếm của Vạn Kiếm Quy Tông (`vanKiemJianGeometry`, hộ thủ cánh phượng, chuôi đốt, tua lụa) đặt theo hệ +Z của `jian.ts`
 * (mũi z 1,42, đốc -0,82) nên cỡ/ngưỡng materialize của mọi kịch bản giữ nguyên. `jian.ts` vẫn là kiếm cầm tay.
 */
export const kiemJianGeometry = vanKiemJianGeometry;

function instGeo(src: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  if (src.index) g.setIndex(src.index);
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.getAttribute(k));
  g.instanceCount = 0;
  return g;
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

class Inst {
  readonly mesh: THREE.InstancedMesh;
  n = 0;
  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    readonly cap: number,
    readonly attr: THREE.InstancedBufferAttribute | null,
    order = 0,
  ) {
    this.mesh = new THREE.InstancedMesh(instGeo(geo), mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, ZERO);
  }
  /** Sàn số instance vẽ khi đang ấm shader (1 instance ma trận ZERO: không thấy gì nhưng lưới vẫn `visible` để biên dịch pipeline trước lần dùng đầu). */
  warmMin = 0;
  sync(n: number): void {
    this.n = n;
    const m = Math.max(n, this.warmMin);
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = m;
    this.mesh.visible = m > 0;
    if (m <= 0) return;
    markUpload(this.mesh.instanceMatrix, n * 16);
    if (this.attr) markUpload(this.attr, n * this.attr.itemSize);
  }
}

// ---------- material (theo `vfxBlend()` của source) ----------
function basic(blend: THREE.Blending = vfxBlend(), side: THREE.Side = THREE.DoubleSide, transparent = true): THREE.MeshStandardNodeMaterial {
  // MeshStandardNodeMaterial tắt đèn: MeshBasicNodeMaterial hỏng trên pass MRT (WebGL2, #1245)
  const m = new THREE.MeshStandardNodeMaterial({ transparent, depthWrite: false, blending: blend, side, fog: false });
  m.lights = false;
  m.forceSinglePass = true;
  blendMats.push(m);
  return m;
}
/** Trộn nhân alpha sẵn (vòng #26): một draw call vẽ đồng thời lớp mực nền (alpha > 0) + lõi sáng cộng HDR (alpha = 0), sắc nét trên sân sáng ở cả 4 phong cách. */
function premul(side: THREE.Side = THREE.DoubleSide): THREE.MeshStandardNodeMaterial {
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
const INK_DARK = vec3(0.03, 0.035, 0.04);
const uFloorY = uniform(0);
const flagCol = (f: N) => mix(vec3(uP), vec3(uS), f);
/** Chống NaN cho lũy thừa trên WGSL/WebGL2 (từ VFXPlaygroundGen2ThreeJS `safe.js`). */
const safePow = (x: N, p: number | N): N => pow(max(x, 1e-5), p);
/** `smoothstep` đảo chiều an toàn WGSL (luôn giữ `lo < hi` tránh UB trên WebGPU). */
const invSmooth = (hi: number | N, lo: number | N, x: N): N => float(1).sub(smoothstep(lo, hi, x));
/**
 * #C80: hệ số thân (ngoài lõi nóng) nhánh không-mực của vết chém, tấm phẳng và vòng xung kích. `softCapHDR` chỉ chặn từng tấm, nên ở phong cách sáng
 * (Ngân Long/Khắc Kim/U Minh, cộng sáng trên sân giấy) nhiều lớp chồng nhau lúc trúng (Lôi Đình Kiếm Ý 5: vết chém 4,8 m + chớp + vệt + tia sét)
 * cháy trắng ~5 % khung. Thân hạ về 0,55 so với lõi (`coreLine`/`cutCore`/`starCore` vẫn ×1,45–1,6, trên ngưỡng bloom); Thủy Mặc (nhánh mực) không đổi.
 * DV2-3b: các hằng này là núm nhóm `vfx.kiem` (mô-đun Chiêu của Diễn Võ Trường). Ngoài phòng tập (và bản build) `knobNode` trả CHÍNH con số nên đồ thị
 * node y hệt hằng cũ; trong phòng tập mỗi núm là một uniform dùng chung, kéo núm thấy ngay không dựng lại vật liệu.
 */
export const KIEM_TUNE = tunables('vfx.kiem', {
  litBody: { v: 0.55, min: 0, max: 1.5, step: 0.01, label: 'dienvo.knob.kiem.litBody' },
  ringCore: { v: 1.6, min: 0, max: 3, step: 0.05, label: 'dienvo.knob.kiem.ringCore' },
  slashCore: { v: 1.55, min: 0, max: 3, step: 0.05, label: 'dienvo.knob.kiem.slashCore' },
  planeCore: { v: 1.45, min: 0, max: 3, step: 0.05, label: 'dienvo.knob.kiem.planeCore' },
  capKnee: { v: 1.18, min: 0.5, max: 2.4, step: 0.01, label: 'dienvo.knob.kiem.capKnee' },
  capSlope: { v: 0.85, min: 0, max: 3, step: 0.05, label: 'dienvo.knob.kiem.capSlope' },
});
/** Hằng (hoặc uniform ở phòng tập) của núm `vfx.kiem`. Gọi lúc dựng vật liệu. */
const kn = (k: keyof typeof KIEM_TUNE): number | N => knobNode('vfx.kiem', KIEM_TUNE, k) as number | N;
/** Nén đỉnh HDR mềm theo đường cong tiệm cận (từ VFXPlayground2Gen2ThreeJS `common.js`), giữ sắc vàng kim/lam/huyết ở lõi nóng thay vì cháy trắng. */
const softCapHDR = (col: N, knee: number | N = kn('capKnee'), slope: number | N = kn('capSlope')): N => {
  const pk = max(col.x, max(col.y, col.z)).toVar();
  const ex = max(pk.sub(knee), 0);
  const sc = float(knee).add(ex.div(float(1).add(ex.mul(slope)))).div(max(pk, 1e-5));
  return min(max(col.mul(mix(float(1), sc, step(knee, pk))), vec3(0)), HDR);
};

function swordMaterial(): THREE.MeshStandardNodeMaterial {
  // Toàn bộ phi kiếm / kiếm trang trí Kiếm tu dùng hình dáng & shader Âm Dương Long Uyên (`inkSwordColor`, đủ 4 phong cách);
  // vòng #37: đường materialize/tan biến dùng nhiễu mực 2 tầng chảy dọc lưỡi + viền cháy 4 phong cách thay cho vết cắt ngang cứng `step(vz, f.w)`.
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, fog: false, transparent: false });
  m.lights = false;
  const f = instancedBufferAttribute(SW_A) as N; // x màu phụ, w ngưỡng materialize
  const lp = positionGeometry as N;
  const ax = vkJianAxes(lp);
  m.positionNode = tasselSway(lp, ax.along, VK_JIAN_K, true);
  // tua lụa thõng dưới đốc (z < -0,82): coi như đốc để không hiện trước lưỡi
  const vz = max(lp.z.add(0.85).div(2.3), 0.013).toVar();
  const active = invSmooth(1.08, 0.92, f.w).mul(smoothstep(0.01, 0.09, f.w)).toVar();
  const n1 = vnoise(vec2(ax.along.mul(2.3).sub(time.mul(2.1)), ax.across.mul(6.5).add(lp.y.mul(5.5))));
  const n2 = vnoise(vec2(ax.along.mul(6.4).sub(time.mul(3.8)), ax.across.mul(13.0).sub(lp.y.mul(8.5))));
  const nz = n1.mul(0.65).add(n2.mul(0.35)).toVar();
  const cut = vz.add(nz.sub(0.5).mul(0.24).mul(active)).toVar();
  const fres = safePow(float(1).sub(abs(normalView.z)), 2);
  const lu = inkSwordColor(ax.along, ax.across);
  const tint = mix(lu, mix(lu, flagCol(f.x), 0.25).add(vec3(uCore).mul(fres.mul(0.32))), float(1).sub(uInk));
  const base = mix(tint, vec3(uS), f.x.mul(0.14));
  const dist = f.w.sub(cut).toVar();
  const edge = invSmooth(0.16, 0, dist).mul(active).toVar();
  const burnCol = mix(mix(vec3(uS), vec3(uCore), 0.45).mul(2.0), vec3(uS).mul(1.25), uInk);
  const inkRim = mix(INK_DARK, burnCol, smoothstep(0.02, 0.14, dist));
  m.colorNode = softCapHDR(mix(base, inkRim, edge.mul(0.92)).add(burnCol.mul(edge.mul(edge).mul(0.65))));
  m.opacityNode = step(cut, f.w);
  m.alphaTest = 0.5;
  m.name = 'fx-kiem-sword';
  markBloom(m, 0.6 * VFX_BLOOM_K);
  return m;
}

function trailGeometry(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.055, 2.6, 6, 1, true);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -1.5);
  return g;
}
function trailMaterial(): THREE.MeshStandardNodeMaterial {
  // Vệt phi kiếm 2 lớp (vòng #26 + #56): lõi sáng cộng HDR + viền nền mực đậm để đọc sắc nét trên nền giấy ở cả 4 phong cách.
  const m = premul();
  const f = instancedBufferAttribute(TR_A) as N;
  const along = max(min(positionGeometry.z.negate().sub(0.2).div(2.6), 1), 0).toVar();
  const head = safePow(float(1).sub(along), 1.5).toVar();
  const a = f.x.mul(head).mul(0.85).toVar();
  const inkC = mix(vec3(uP), vec3(uS), head.mul(0.55));
  const inkA = a;
  const darkA = a.mul(0.45);
  const glow = mix(vec3(uP), vec3(uCore), head.mul(0.65)).mul(a.mul(1.25));
  const cInk = inkC.mul(inkA).add(vec3(uCore).mul(safePow(head, 3).mul(a).mul(0.55)));
  const cLit = INK_DARK.mul(darkA).add(min(glow, vec3(1.2)));
  m.colorNode = softCapHDR(mix(cLit, cInk, uInk));
  m.opacityNode = clamp(mix(darkA, inkA, uInk), 0, 1);
  m.name = 'fx-kiem-trail';
  markBloom(m, 0.35 * VFX_BLOOM_K);
  return m;
}

function flatGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(2, 2);
  g.rotateX(-Math.PI / 2);
  return g;
}

function ringMaterial(): THREE.MeshStandardNodeMaterial {
  // Vòng xung kích 12 thùy vỏ sò 2 tầng (vòng #26 + #38 + #56, pattern ScallopedShockwave): vành vỏ sò 12 cánh + vệt gợn mực bên trong + xói mòn nhiễu, nén HDR mềm.
  const m = premul();
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -2;
  const f = instancedBufferAttribute(RG_A) as N;
  const p = uv().sub(0.5).mul(2);
  const r = length(p).toVar();
  const a = atan(p.y, p.x);
  const nz = vnoise(vec2(a.mul(3.5).add(f.y), f.x.mul(2.5))).toVar();
  const scallop = sin(a.mul(12).add(f.y.mul(2))).mul(0.032).mul(float(1).sub(f.x));
  const rr = r.add(nz.sub(0.5).mul(0.065)).add(scallop).toVar();
  const band = smoothstep(0.71, 0.83, rr).mul(float(1).sub(smoothstep(0.94, 1, rr))).toVar();
  const wake = smoothstep(0.48, 0.71, rr).mul(float(1).sub(smoothstep(0.74, 0.86, rr))).mul(0.48);
  const erode = smoothstep(f.x.mul(0.85), f.x.mul(0.85).add(0.22), nz.mul(0.65).add(0.35));
  const fade = safePow(float(1).sub(f.x), 0.65).mul(erode).toVar();
  const crest = band.mul(fade).toVar();
  const body = clamp(band.add(wake), 0, 1).mul(fade).toVar();
  // Thủy Mặc: vòng mực + sợi kim tuyến đỉnh sóng; phong cách tối: bóng mực nền + vòng năng lượng cộng HDR nén mềm
  const lA = body.mul(0.9);
  const lC = vec3(uP).mul(wake.mul(fade).mul(0.85)).add(vec3(uS).mul(crest.mul(0.98))).add(vec3(uCore).mul(safePow(crest, 2.2).mul(0.68)));
  const dA = body.mul(0.42);
  // #C80: chỉ đỉnh sóng tươi (crest^2,2) giữ ×1,6; thân vòng + vệt gợn hạ `litBody` (vòng quét lớn 4,6/5,8 m cháy trắng trên sân giấy)
  const dC = INK_DARK.mul(dA).add(min(mix(vec3(uS), vec3(uCore), band.mul(0.55)).mul(body.mul(kn('ringCore')).mul(mix(float(kn('litBody')), float(1), safePow(crest, 2.2)))), vec3(1.2)));
  m.colorNode = softCapHDR(mix(dC, lC, uInk));
  m.opacityNode = clamp(mix(dA, lA, uInk), 0, 1);
  m.name = 'fx-kiem-ring';
  markBloom(m, 0.38 * VFX_BLOOM_K);
  return m;
}

function sparkMaterial(): THREE.MeshStandardNodeMaterial {
  // Tia lửa 2 lớp (vòng #29): nền mực mảnh ở viền + lõi tia sáng HDR nên đọc sắc nét trên sân giấy ban ngày ở cả 4 phong cách.
  const m = premul(THREE.FrontSide);
  const cInk = mix(vec3(uP), vec3(uCore), 0.45).mul(0.92).add(vec3(uCore).mul(0.35));
  const dA = float(0.32);
  const cLit = INK_DARK.mul(dA).add(min(mix(vec3(uP), vec3(uCore), 0.45).mul(1.35), vec3(1.2)));
  m.colorNode = softCapHDR(mix(cLit, cInk, uInk));
  m.opacityNode = mix(dA, float(0.92), uInk);
  m.name = 'fx-kiem-spark';
  markBloom(m, 0.5 * VFX_BLOOM_K);
  return m;
}

/** Trận đồ bát quái (5 vòng, sao 8 cánh, 8 quẻ, vạch) + ấn Thái Cực xoay ở tâm, trộn 2 lớp mực nền + lõi HDR (vòng #25 + #29 + #56). */
function arrayMaterial(): THREE.MeshStandardNodeMaterial {
  const m = premul();
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -2;
  const atlas = longUyenTexture();
  const f = instancedBufferAttribute(AR_A) as N;
  const p = uv().sub(0.5).mul(2).toVar();
  const r = length(p).toVar();
  const a = atan(p.y, p.x);
  const TAU = Math.PI * 2;
  const line = (d: N, w: number) => float(1).sub(smoothstep(w, w * 2.2, abs(d)));
  let g: N = line(r.sub(0.898), 0.012).add(line(r.sub(0.863), 0.005));
  g = g.add(line(r.sub(0.703), 0.005)).add(line(r.sub(0.469), 0.008)).add(line(r.sub(0.234), 0.005));
  const sq1 = line(max(abs(p.x), abs(p.y)).sub(0.494), 0.006).mul(step(r, 0.71));
  const u = p.x.add(p.y).mul(0.7071);
  const v = p.x.sub(p.y).mul(0.7071);
  const sq2 = line(max(abs(u), abs(v)).sub(0.494), 0.006).mul(step(r, 0.71));
  g = g.add(sq1).add(sq2);
  const sec = floor(a.div(TAU / 8).add(0.5));
  const idx = floor(fract(sec.div(8)).mul(8).add(0.5));
  const tang = r.mul(sin(a.sub(idx.mul(TAU / 8))));
  let tri: N = float(0);
  for (let row = 0; row < 3; row++) {
    const rowR = 0.742 + row * 0.035;
    const bit = float(1).sub(fract(floor(idx.div(2 ** row)).div(2)).mul(2));
    const inBar = step(abs(r.sub(rowR)), 0.009).mul(step(abs(tang), 0.07));
    const gap = float(1).sub(step(abs(tang), 0.012)).max(bit);
    tri = tri.add(inBar.mul(gap));
  }
  const ticks = step(fract(a.mul(32 / TAU)), 0.07).mul(step(abs(r.sub(0.51)), 0.025));
  // Ấn Thái Cực xoay ở tâm trận đồ (r < 0,215), lấy mẫu từ atlas 512² của Long Uyên
  const tjP = p.div(0.215).toVar();
  const tjAng = time.mul(1.25).add(f.y).toVar();
  const cT = cos(tjAng);
  const sT = sin(tjAng);
  const rotP = vec2(tjP.x.mul(cT).sub(tjP.y.mul(sT)), tjP.x.mul(sT).add(tjP.y.mul(cT)));
  const tjTex = texture(atlas, clamp(rotP.mul(0.5).add(0.5), 0.01, 0.99)).toVar();
  const inDisc = float(1).sub(smoothstep(0.9, 1.0, length(tjP))).toVar();
  const tjMask = inDisc.mul(max(tjTex.g.mul(0.85), tjTex.b));
  g = min(g.add(tri).add(ticks.mul(0.7)).add(tjMask), 1);
  const alpha = g.mul(f.x).mul(step(r, 1)).toVar();
  const baseCol = mix(vec3(uP), vec3(uS), f.z).mul(0.95);
  const tjCol = mix(vec3(uP), vec3(uCore), tjTex.b.mul(0.85));
  const col = mix(baseCol, tjCol, inDisc).toVar();
  const cInk = col.mul(alpha).add(vec3(uCore).mul(tjTex.b.mul(inDisc).mul(f.x).mul(0.65)));
  const dA = alpha.mul(0.42);
  const cLit = INK_DARK.mul(dA).add(min(col.mul(alpha.mul(1.32)), vec3(1.2)));
  m.colorNode = softCapHDR(mix(cLit, cInk, uInk));
  m.opacityNode = clamp(mix(dA, alpha, uInk), 0, 1);
  m.name = 'fx-kiem-array';
  markBloom(m, 0.34 * VFX_BLOOM_K);
  return m;
}

/**
 * Erosion Slash Shader 2 lớp (vòng #26 + #56): xói mòn theo `uProgress` + trộn nhân alpha sẵn:
 *   - Thủy Mặc: thân cọ khô Phi Bạch + đốm vàng + sợi lõi kim tuyến cộng sáng dọc mép chém;
 *   - Ngân Long / Khắc Kim / U Minh: lớp bóng mực nền dưới vệt chém + thân năng lượng cộng HDR có sợi tia sắc, đọc rõ trên nền giấy sáng.
 */
function slashMaterial(): THREE.MeshStandardNodeMaterial {
  const m = premul();
  const f = instancedBufferAttribute(SL_A) as N; // x tiến độ, y cung, z tỉ lệ trong, w màu phụ
  const p = uv().sub(0.5).mul(2);
  const r = length(p);
  const ang = atan(p.x, p.y);
  const arcU = ang.div(f.y).add(0.5);
  const inRange = step(0, arcU).mul(step(arcU, 1)).mul(step(f.z, r)).mul(step(r, 1));
  const vx = uv().y;
  const vy = uv().x;
  const hash = (q: N): N => fract(sin(q.x.mul(41.1).add(q.y.mul(289.7))).mul(43758.54)) as N;
  const prog = f.x;
  const warp = vnoise(vec2(vx.mul(5), vy.mul(4))).toVar();
  const n = vnoise(vec2(vx.mul(10).add(warp.mul(0.9)), vy.mul(5.5))).toVar();
  const radial = smoothstep(0, 0.32, vy).mul(invSmooth(1, 0.72, vy));
  const sweep = smoothstep(prog.mul(1.15).sub(0.55), prog.mul(1.15), vx).mul(invSmooth(1, 0.85, vx));
  const erode = smoothstep(prog.mul(0.92), prog.mul(0.92).add(0.25), n.mul(0.55).add(float(1).sub(vx).mul(0.55)));
  const alpha = radial.mul(sweep).mul(erode).mul(float(1).sub(prog.mul(0.72))).mul(inRange).mul(step(0.02, radial.mul(sweep))).toVar();
  const cMain = mix(vec3(uP), vec3(uS), f.w);
  const dryBrush = smoothstep(0.26, 0.82, vnoise(vec2(vx.mul(6.5).add(warp.mul(0.7)), vy.mul(28)))).toVar();
  const goldFleck = step(0.9, hash(floor(vec2(vx.mul(48), vy.mul(18)))));
  const coreLine = smoothstep(0.58, 0.92, vy).toVar();
  const inkA = alpha.mul(mix(float(0.45), float(1), dryBrush)).mul(0.94).toVar();
  let inkCol: N = mix(vec3(uS), cMain, smoothstep(0.32, 0.88, vy));
  inkCol = mix(inkCol, vec3(uCore), goldFleck.mul(0.88));
  const cInk = inkCol.mul(inkA).add(min(vec3(uCore).mul(coreLine.mul(inkA).mul(0.95)), vec3(1.1)));
  // 3 phong cách tối: lớp bóng mực nền (dA) + lõi năng lượng cộng HDR (litGlow)
  const dA = alpha.mul(mix(float(0.55), float(0.28), coreLine)).mul(mix(float(0.6), float(1), dryBrush)).toVar();
  // #C80: chỉ mép lõi (coreLine³) giữ ×1,55; thân cung hạ `litBody` để vết chém lớn chồng lớp không cháy trắng
  const litGlow = mix(cMain, vec3(uCore), coreLine.mul(0.85)).mul(alpha.mul(mix(float(kn('litBody')), float(kn('slashCore')), coreLine.mul(coreLine).mul(coreLine))));
  const cLit = INK_DARK.mul(dA).add(min(litGlow, vec3(1.25)));
  m.colorNode = softCapHDR(mix(cLit, cInk, uInk));
  m.opacityNode = clamp(mix(dA, inkA, uInk), 0, 1);
  m.name = 'fx-kiem-slash';
  markBloom(m, 0.42 * VFX_BLOOM_K);
  return m;
}

/** Tấm phẳng đa dụng 2 lớp (vòng #29 + #38 + #39 + #46): 0 vệt cắt nhọn hai đầu viền mực, 1 vành, 2 chớp sao 8 cánh (ImpactStar), 3 vệt màu, 4 rạn đất, 5 miệng hố giọt mực (puddleBlob), 6 trời xoáy, 7 khe nứt không gian mắt tối viền sáng (AetherRing), 8 ấn khóa mục tiêu Truy Hồn (LockOnReticle). */
function planeMaterial(): THREE.MeshStandardNodeMaterial {
  const m = premul();
  const f = instancedBufferAttribute(PL_A) as N; // x độ trong, y kiểu, z màu phụ, w tiến độ vòng đời (0..1)
  const p = uv().sub(0.5).mul(2);
  const r = length(p).toVar();
  const soft = float(1).sub(smoothstep(0.55, 1, max(abs(p.x), abs(p.y))));
  const slab = soft.mul(float(1).sub(smoothstep(0.2, 1, abs(p.y))));
  // Vệt cắt không khí / lằn kiếm sắc nhọn 2 đầu kèm viền mực mảnh (kind 0): đầu/đuôi vuốt kim, không còn dạng thanh chữ nhật cùn
  const cutTaper = max(float(0.06), float(1).sub(p.x.mul(p.x)));
  const cutY = abs(p.y).div(cutTaper).toVar();
  const cutEdge = float(1).sub(smoothstep(0.42, 0.96, cutY)).mul(float(1).sub(smoothstep(0.86, 1.0, abs(p.x)))).toVar();
  const cutCore = float(1).sub(smoothstep(0.08, 0.44, cutY)).mul(float(1).sub(smoothstep(0.82, 1.0, abs(p.x)))).toVar();
  const ringM = smoothstep(0.7, 0.82, r).mul(float(1).sub(smoothstep(0.9, 1, r)));
  // Sao 8 cánh va chạm sắc lẹm (BladesMaterials ImpactStar): 4 tia chữ thập + 4 tia chéo + lõi sáng chặt
  const ax = abs(p.x);
  const ay = abs(p.y);
  const d1 = abs(p.x.add(p.y)).mul(0.7071);
  const d2 = abs(p.x.sub(p.y)).mul(0.7071);
  const crossSpikes = max(
    float(1).sub(smoothstep(0.02, 0.14, ay)).mul(float(1).sub(smoothstep(0.15, 0.98, ax))),
    float(1).sub(smoothstep(0.02, 0.14, ax)).mul(float(1).sub(smoothstep(0.15, 0.98, ay))),
  );
  const diagSpikes = max(
    float(1).sub(smoothstep(0.02, 0.11, d1)).mul(float(1).sub(smoothstep(0.12, 0.68, d2))),
    float(1).sub(smoothstep(0.02, 0.11, d2)).mul(float(1).sub(smoothstep(0.12, 0.68, d1))),
  ).mul(0.78);
  const starCore = exp(r.mul(r).mul(-7.5)).toVar();
  const orb = max(starCore, max(crossSpikes, diagSpikes)).mul(float(1).sub(smoothstep(0.88, 1.0, r))).toVar();
  const kind = f.y;
  const k0 = step(kind, 0.5);
  const k4 = step(3.5, kind);
  const k5 = step(4.5, kind);
  // Miệng hố mực kèm giọt bắn vệ tinh (InkMaterials puddleBlob) — kẹp chặt trong r < 0,96 để không bao giờ lộ cạnh tứ giác
  const blotClip = float(1).sub(smoothstep(0.74, 0.96, r)).toVar();
  const mainBlot = float(1).sub(smoothstep(0.32, 0.78, r.add(vnoise(p.mul(3.2)).sub(0.5).mul(0.42)))).mul(blotClip);
  const dropN = vnoise(p.mul(8.5).add(vec2(2.7, 5.1)));
  const drops = smoothstep(0.76, 0.84, dropN).mul(invSmooth(0.95, 0.58, r)).mul(smoothstep(0.34, 0.52, r)).mul(0.88).mul(blotClip);
  const blot = max(mainBlot, drops);
  const base0 = mix(mix(mix(cutEdge, ringM, step(0.5, kind)), orb, step(1.5, kind)), slab, step(2.5, kind));
  const k6 = step(5.5, kind);
  const k7 = step(6.5, kind);
  const ang = atan(p.y, p.x);
  const arms = smoothstep(0.15, 0.9, sin(ang.mul(3).sub(r.mul(9)).add(time.mul(1.6))).mul(0.5).add(0.5));
  const vortex = arms.mul(0.7).add(0.12).mul(float(1).sub(smoothstep(0.65, 1, r))).mul(step(r, 1));
  const shape = mix(mix(base0, mix(slab, blot, k5), k4), vortex, k6).toVar();
  const colored = max(step(0.5, kind).mul(step(kind, 1.5)), step(2.5, kind));
  const isStar = step(1.5, kind).mul(step(kind, 2.5));
  const col = mix(vec3(uCore), flagCol(f.z), max(max(colored, k4), k6).mul(0.9)).toVar();
  const cutCol = mix(INK_DARK, mix(flagCol(f.z), vec3(uCore), cutCore.mul(0.82)), smoothstep(0.12, 0.55, cutCore));
  const starTint = mix(vec3(uS), vec3(uCore), starCore.mul(0.85));
  const useCol = mix(mix(col, cutCol, k0), starTint, isStar).toVar();
  const lA = shape.mul(f.x).mul(mix(float(1), float(0.55), k6)).toVar();
  const cInk = useCol.mul(lA).add(vec3(uCore).mul(max(starCore.mul(isStar).mul(0.95), cutCore.mul(k0).mul(0.62)).mul(f.x)));
  const dA = shape.mul(f.x).mul(mix(float(0.36), float(0.52), max(k4, k6))).toVar();
  // #C80: lõi sao chớp + sống vệt cắt giữ ×1,45 (vẫn nóng, bloom); thân tấm hạ `litBody` để nhiều tấm chồng nhau không cháy trắng
  const litHot = max(starCore.mul(isStar), cutCore.mul(cutCore).mul(k0));
  const cLit = INK_DARK.mul(dA).add(min(useCol.mul(shape.mul(f.x).mul(mix(float(kn('litBody')), float(kn('planeCore')), litHot))), vec3(1.25)));
  // Khe nứt không gian mắt tối viền sáng (kind 7, AetherRing pattern): lõi hư không mực đen hút sâu + viền sáng xé không gian tan bằng noise erosion
  const ey = abs(p.y).toVar();
  const riftN1 = vnoise(vec2(p.y.mul(4.5).sub(time.mul(3.6)), p.x.mul(3.2)));
  const riftN2 = vnoise(vec2(p.y.mul(9.2).add(time.mul(2.4)), p.x.mul(5.4).add(riftN1.mul(1.2))));
  const riftN = mix(riftN1, riftN2, 0.42).toVar();
  const riftTaper = max(float(0.03), float(1).sub(ey.mul(ey)));
  const rx = abs(p.x.add(riftN.sub(0.5).mul(0.28))).div(riftTaper.mul(0.76).add(0.04)).toVar();
  const riftYMask = float(1).sub(smoothstep(0.68, 0.96, ey));
  const erodeCut = f.w.sub(0.42).mul(1.55);
  const riftErode = smoothstep(erodeCut, erodeCut.add(0.28), riftN.mul(0.72).add(float(1).sub(ey).mul(0.32))).toVar();
  const riftEye = float(1).sub(smoothstep(0.16, 0.52, rx)).mul(riftYMask).mul(riftErode).toVar();
  const riftRim = smoothstep(0.28, 0.56, rx).mul(float(1).sub(smoothstep(0.64, 1.02, rx))).mul(riftYMask).mul(riftErode).toVar();
  const riftHalo = smoothstep(0.52, 0.74, rx).mul(float(1).sub(smoothstep(0.82, 1.18, rx))).mul(riftYMask).mul(riftErode).mul(0.45);
  const riftA = clamp(riftEye.mul(0.96).add(riftRim.mul(0.82)).add(riftHalo), 0, 1).mul(f.x).toVar();
  const rimHot = smoothstep(0.35, 0.88, riftN);
  const riftCol = INK_DARK.mul(riftEye.mul(0.96).mul(f.x)).add(
    mix(vec3(uS), vec3(uCore), rimHot.mul(0.75)).mul(riftRim.mul(1.55).add(riftHalo.mul(0.9))).mul(f.x),
  );
  // Ấn khóa mục tiêu Truy Hồn (kind 8, LockOnReticle — vòng #46): 4 góc kiếm khóa co vào + vòng phù văn xoay ngược + tâm thoi khóa + tan nhiễu
  const k8 = step(7.5, kind);
  const lkRot = time.mul(1.65);
  const cL = cos(lkRot);
  const sL = sin(lkRot);
  const rp = vec2(p.x.mul(cL).sub(p.y.mul(sL)), p.x.mul(sL).add(p.y.mul(cL))).toVar();
  const rAx = abs(rp.x);
  const rAy = abs(rp.y);
  const outerRingL = float(1).sub(smoothstep(0.018, 0.045, abs(r.sub(0.84))));
  const innerRingL = float(1).sub(smoothstep(0.014, 0.036, abs(r.sub(0.44))));
  // 4 cặp góc khóa vuông tại 4 góc (±0.66..±0.94)
  const inBox = step(0.46, max(rAx, rAy)).mul(step(max(rAx, rAy), 0.94)).mul(step(0.42, min(rAx, rAy)));
  const cornerStroke = max(
    float(1).sub(smoothstep(0.02, 0.048, abs(rAx.sub(0.88)))).mul(step(0.46, rAy)).mul(step(rAy, 0.92)),
    float(1).sub(smoothstep(0.02, 0.048, abs(rAy.sub(0.88)))).mul(step(0.46, rAx)).mul(step(rAx, 0.92)),
  ).mul(inBox);
  // 4 kim chữ thập chỉ vào tâm + thoi khóa trung tâm
  const crossHair = max(
    float(1).sub(smoothstep(0.012, 0.032, rAy)).mul(step(0.24, rAx)).mul(step(rAx, 0.82)),
    float(1).sub(smoothstep(0.012, 0.032, rAx)).mul(step(0.24, rAy)).mul(step(rAy, 0.82)),
  );
  const diamondL = float(1).sub(smoothstep(0.016, 0.04, abs(rAx.add(rAy).sub(0.18))));
  const lkNoise = vnoise(p.mul(5.2).add(vec2(time.mul(1.8), time.mul(-1.4))));
  const lkErode = smoothstep(f.w.sub(0.58).mul(2.1), f.w.sub(0.58).mul(2.1).add(0.25), lkNoise.mul(0.75).add(0.28));
  const lkMask = clamp(max(max(outerRingL.mul(0.72), innerRingL.mul(0.85)), max(cornerStroke, max(crossHair.mul(0.9), diamondL))), 0, 1).mul(lkErode).mul(step(r, 0.98)).toVar();
  const lkA = lkMask.mul(f.x).mul(mix(float(0.52), float(0.88), uInk)).toVar();
  const lkTint = mix(vec3(uS), vec3(uCore), clamp(diamondL.add(cornerStroke.mul(0.65)), 0, 1));
  const lkCol = INK_DARK.mul(lkA.mul(mix(float(0.52), float(0.62), uInk))).add(lkTint.mul(lkMask.mul(f.x).mul(mix(float(1.55), float(1.15), uInk))));

  const baseColAll = mix(mix(cLit, cInk, uInk), riftCol, k7);
  const baseAAll = mix(mix(dA, lA, uInk), riftA, k7);
  m.colorNode = softCapHDR(mix(baseColAll, lkCol, k8));
  m.opacityNode = clamp(mix(baseAAll, lkA, k8), 0, 1);
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  m.name = 'fx-kiem-plane';
  markBloom(m, 0.44 * VFX_BLOOM_K);
  return m;
}

/** Tối nền cục bộ (demo có `domainShift`/trời tối): đĩa đen mờ dần ra mép, pha trộn thường; glow cộng sáng nổi hơn trên nền giấy sáng. */
function darkMaterial(): THREE.MeshStandardNodeMaterial {
  const m = basic(THREE.NormalBlending);
  blendMats.pop();
  const f = instancedBufferAttribute(DK_A) as N;
  const r = length(uv().sub(0.5).mul(2));
  m.colorNode = vec3(0.02, 0.04, 0.07);
  m.opacityNode = f.x.mul(float(1).sub(smoothstep(0.35, 1, r))).mul(step(r, 1));
  m.name = 'fx-kiem-dark';
  return m;
}

function giantMaterial(): THREE.MeshStandardNodeMaterial {
  // Cự kiếm toàn bộ chiêu Kiếm tu dùng hình dáng & shader Âm Dương Long Uyên (`inkSwordColor`, NormalBlending) đủ 4 phong cách;
  // vòng #37: tan biến tự nhiên bằng nhiễu mực 2 tầng chảy dọc lưỡi + viền cháy theo 4 phong cách thay cho mờ đều `f.x`.
  const m = basic(THREE.NormalBlending);
  blendMats.pop();
  const f = instancedBufferAttribute(GI_A) as N;
  const lp = positionGeometry as N;
  const ax = vkJianAxes(lp);
  m.positionNode = tasselSway(lp, ax.along, VK_JIAN_K, true);
  const op = f.x.clamp(0, 1).toVar();
  const along01 = ax.along.add(1.55).div(4.73).clamp(0, 1);
  const n1 = vnoise(vec2(ax.along.mul(2.1).sub(time.mul(1.8)), ax.across.mul(5.5).add(lp.y.mul(4.5))));
  const n2 = vnoise(vec2(ax.along.mul(6.0).sub(time.mul(3.4)), ax.across.mul(11.0).sub(lp.y.mul(8.0))));
  const field = n1.mul(0.55).add(n2.mul(0.25)).add(float(1).sub(along01).mul(0.2)).toVar();
  const th = float(1).sub(op).mul(1.12).toVar();
  const active = invSmooth(0.99, 0.78, op).mul(smoothstep(0.01, 0.14, op)).toVar();
  const alive = smoothstep(th.sub(0.08), th.add(0.08), field).toVar();
  const burn = invSmooth(0.18, 0.0, abs(field.sub(th))).mul(active).toVar();
  const rim = safePow(float(1).sub(abs(normalView.z)), 2).toVar();
  const lu = inkSwordColor(ax.along, ax.across);
  const rimCol = mix(flagCol(f.y), vec3(uCore), 0.55);
  const baseCol = lu.add(rimCol.mul(rim).mul(mix(float(0.62), float(0.28), uInk)));
  const burnCol = mix(vec3(uS).mul(1.9), vec3(uCore).mul(1.25), uInk);
  const inkEdge = mix(INK_DARK, burnCol, smoothstep(0.06, 0.2, field.sub(th).add(0.12)));
  m.colorNode = softCapHDR(mix(baseCol, inkEdge, burn.mul(0.9)).add(burnCol.mul(burn.mul(burn).mul(0.65))));
  m.opacityNode = mix(alive, float(1), smoothstep(0.94, 1.0, op)).mul(smoothstep(0, 0.06, op)).clamp(0, 1);
  m.name = 'fx-kiem-giant';
  markBloom(m, 0.52 * VFX_BLOOM_K);
  return m;
}

function beamMaterial(): THREE.MeshStandardNodeMaterial {
  // Cột kiếm khí 2 lớp làm mềm chân tiếp xúc mặt đất (vòng #26 + #38): vỏ xoáy khí + lõi cột HDR nén mềm + groundSoft tránh cắt cứng sàn.
  const m = premul();
  const f = instancedBufferAttribute(GI_A) as N;
  const ang = atan(positionGeometry.z, positionGeometry.x);
  const n1 = vnoise(vec2(ang.mul(5), positionGeometry.y.mul(0.32).sub(time.mul(2.4)))).toVar();
  const n2 = vnoise(vec2(ang.mul(10).add(n1), positionGeometry.y.mul(0.6).sub(time.mul(4.2)))).toVar();
  const streak = smoothstep(0.18, 0.72, n1.mul(0.65).add(n2.mul(0.35))).mul(0.55).add(0.45).toVar();
  const core = safePow(abs(normalView.z).clamp(0, 1), 1.8).toVar();
  const groundSoft = smoothstep(-0.08, 0.48, positionWorld.y.sub(uFloorY));
  const a = f.x.mul(streak).mul(groundSoft).mul(0.84).toVar();
  const cInk = mix(vec3(uP), vec3(uS), core.mul(0.7)).mul(a).add(vec3(uCore).mul(core.mul(core).mul(a).mul(0.75)));
  const dA = a.mul(0.38);
  const cLit = INK_DARK.mul(dA).add(min(mix(vec3(uP), vec3(uCore), core.mul(0.65)).mul(a.mul(1.3)), vec3(1.2)));
  m.colorNode = softCapHDR(mix(cLit, cInk, uInk));
  m.opacityNode = clamp(mix(dA, a, uInk), 0, 1);
  m.name = 'fx-kiem-beam';
  markBloom(m, 0.35 * VFX_BLOOM_K);
  return m;
}

/** Dải lụa khí 2 lớp (vòng #25 + #29): một lưới động chứa mọi dải (44 × 28 đoạn), trộn nhân alpha sẵn cho mực nền + sợi sống sáng HDR. */
function ribbonMaterial(): THREE.MeshStandardNodeMaterial {
  const m = premul();
  const rib = attribute('aRib', 'vec4') as N;
  const st = uv();
  const dC = abs(st.y.sub(0.5)).mul(2).toVar();
  const n1 = vnoise(vec2(st.x.mul(5).sub(time.mul(4.5)), st.y.mul(3).add(sin(st.x.mul(8)).mul(0.4))));
  const n2 = vnoise(vec2(st.x.mul(11).sub(time.mul(7.5)), st.y.mul(5).sub(time.mul(1.5))));
  const silk = mix(n1, n2, 0.45).toVar();
  const headFade = smoothstep(0, 0.08, st.x);
  const tailFade = safePow(float(1).sub(st.x), 1.45);
  const edgeMask = invSmooth(1, silk.mul(0.45).add(0.12), dC);
  const core = invSmooth(0.42, 0, dC).mul(silk.mul(0.25).add(0.75));
  const spine = safePow(float(1).sub(dC).clamp(0, 1), 4.0).mul(silk.mul(0.5).add(0.65)).toVar();
  const swap = rib.y;
  const cA = mix(vec3(uP), vec3(uS), swap);
  const cB = mix(vec3(uS), vec3(uP), swap);
  let col: N = mix(cA, cB, smoothstep(0.15, 0.85, st.x.add(silk.mul(0.2))));
  col = mix(col, vec3(uCore), core.mul(0.8)).toVar();
  const alpha = headFade.mul(tailFade).mul(edgeMask).mul(rib.x).mul(silk.mul(0.55).add(0.68)).clamp(0, 1).toVar();
  const cInk = col.mul(alpha).add(min(vec3(uCore).mul(spine.mul(alpha).mul(0.75)), vec3(1.1)));
  const dA = alpha.mul(0.42);
  const cLit = INK_DARK.mul(dA).add(min(col.mul(alpha.mul(1.22)).add(vec3(uCore).mul(spine.mul(alpha).mul(0.65))), vec3(1.25)));
  m.colorNode = softCapHDR(mix(cLit, cInk, uInk));
  m.opacityNode = clamp(mix(dA, alpha, uInk), 0, 1);
  m.name = 'fx-kiem-ribbon';
  markBloom(m, 0.4 * VFX_BLOOM_K);
  return m;
}

// ---------- kiểu dữ liệu & tiện ích ----------
export interface SwordOpts {
  appearTime?: number;
  delay?: number;
  flightDur?: number;
  holdDur?: number;
  scale?: number;
  secondary?: boolean;
  dragon?: { ox: number; oy: number; oz: number; angle: number; rad: number };
  ribbon?: number;
  /** Khi chạm: vòng xung kích (tỉ lệ) với xác suất `ringP`; tia lửa `sparks` hạt. */
  ring?: number;
  ringP?: number;
  sparks?: number;
  /** Kiếm bóng mờ đứng yên (Kiếm Ảnh Bộ): hướng cho trước thay vì theo quỹ đạo. */
  ghost?: { yaw: number; pitch: number; roll: number };
  /** Kiếm CẮM đất (mưa kiếm): nâng điểm cắm để lưỡi còn nhô khỏi đất; vòng chấn/tia lửa vẫn nổ ở mặt đất (`groundY`). Không bật cho kiếm bay vào người/lơ lửng. */
  plant?: boolean;
}

class Sword {
  active = false;
  age = 0;
  maxAge = 1;
  p = new Float32Array(12); // p0..p3
  appear = 0;
  delay = 0;
  fly = 0.4;
  hold = 0.8;
  scale = 0.9;
  impacted = false;
  q = new THREE.Quaternion();
  phase = 0;
  sec = false;
  dragon = false;
  h = new Float32Array(5); // ox oy oz angle rad
  ribbon = -1;
  ribW = 0.24;
  prev = new THREE.Vector3();
  ring = 0;
  ringP = 0;
  sparks = 0;
  ghost = false;
  /** Cao độ mặt đất của điểm chạm (trước khi nâng điểm cắm). */
  groundY = 0;
}

interface Spiral {
  active: boolean;
  age: number;
  dur: number;
  rib: number;
  s: THREE.Vector3;
  dir: THREE.Vector3;
  u: THREE.Vector3;
  v: THREE.Vector3;
  len: number;
  radius: number;
  turns: number;
  off: number;
}

interface Job {
  active: boolean;
  kind: number; // 0 slash, 1 array layer, 2 plane, 3 giant, 4 later
  age: number;
  dur: number;
  slot: number;
  a: number[];
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _d = new THREE.Vector3();
const _c = new THREE.Vector3();
const _side = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _pt = new THREE.Vector3();
const FWD = new THREE.Vector3(0, 0, 1);
const UPV = new THREE.Vector3(0, 1, 0);
const easeOut3 = (x: number) => 1 - Math.pow(1 - x, 3);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Bézier bậc ba (công thức của demo). */
export function cubic(out: THREE.Vector3, p: ArrayLike<number>, t: number): THREE.Vector3 {
  const i = 1 - t;
  const a = i * i * i;
  const b = 3 * i * i * t;
  const c = 3 * i * t * t;
  const d = t * t * t;
  return out.set(
    a * p[0]! + b * p[3]! + c * p[6]! + d * p[9]!,
    a * p[1]! + b * p[4]! + c * p[7]! + d * p[10]!,
    a * p[2]! + b * p[5]! + c * p[8]! + d * p[11]!,
  );
}

type Later = { t: number; fn: (() => void) | null };

export class KiemFx {
  readonly group = new THREE.Group();
  private swordInst: Inst;
  private trailInst: Inst;
  private ribbonMesh: THREE.Mesh;
  private ringInst: Inst;
  private sparkInst: Inst;
  private arrayInst: Inst;
  private slashInst: Inst;
  private planeInst: Inst;
  private giantInst: Inst;
  private beamInst: Inst;
  private darkInst: Inst;

  // kiếm
  private sw: Sword[] = Array.from({ length: KF.swords }, () => new Sword());
  private swCursor = 0;
  // dải lụa
  private ribPts = new Float32Array(KF.ribbons * KF.segs * 3);
  private ribActive = new Uint8Array(KF.ribbons);
  private ribWidth = new Float32Array(KF.ribbons);
  private ribOpacity = new Float32Array(KF.ribbons);
  private ribSwap = new Float32Array(KF.ribbons);
  private ribPos!: THREE.BufferAttribute;
  private ribAttr!: THREE.BufferAttribute;
  private ribCursor = 0;
  // vòng, tia
  private rgAge = new Float32Array(KF.rings);
  private rgMax = new Float32Array(KF.rings);
  private rgLive = new Uint8Array(KF.rings);
  private rgPos = new Float32Array(KF.rings * 3);
  private rgScale = new Float32Array(KF.rings);
  private rgSeed = new Float32Array(KF.rings);
  private rgCursor = 0;
  private rgHi = 0;
  private sp = new Float32Array(KF.sparks * 10); // pos3 vel3 age max grav scale
  private spLive = new Uint8Array(KF.sparks);
  private spCursor = 0;
  private spHi = 0;
  // việc tạm
  private spirals: Spiral[] = Array.from({ length: 24 }, () => ({ active: false, age: 0, dur: 1, rib: -1, s: new THREE.Vector3(), dir: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), len: 1, radius: 1, turns: 1, off: 0 }));
  private jobs: Job[] = Array.from({ length: JOBS }, () => ({ active: false, kind: 0, age: 0, dur: 1, slot: 0, a: new Array<number>(18).fill(0) }));
  private later: Later[] = Array.from({ length: 128 }, () => ({ t: 0, fn: null }));
  private slotUsed = { array: new Uint8Array(KF.arrays), slash: new Uint8Array(KF.slashes), plane: new Uint8Array(KF.planes), giant: new Uint8Array(KF.giants), dark: new Uint8Array(KF.dark) };
  private rnd = Math.random;
  private clock = 0;
  private warm = 0;
  /** Vạn Kiếm Quy Tông (bộ lưới riêng, dựng lười ở lần gọi đầu). */
  private vk: VanKiemFx | null = null;
  /** Mặc Nhận Liên Bộc (bộ lưới riêng cho Hoành Kiếm Phá Mạch, dựng lười ở lần gọi đầu). */
  private mn: MacNhanFx | null = null;
  /** Nhất Thuấn Thiên Trảm (bộ lưới riêng cho Kiếm Vũ Tam Điệp, dựng lười ở lần gọi đầu). */
  private tt: ThienTramFx | null = null;
  /** Kiếm Khí Quạt (bộ lưới riêng cho Trận Kiếm Trảm, dựng lười ở lần gọi đầu). */
  private kq: KiemQuatFx | null = null;
  /** Hồi Toàn Trảm (bộ lưới riêng cho Nghịch Kiếm Chuyển Phong, dựng lười ở lần gọi đầu). */
  private ht: HoiToanFx | null = null;
  /** Liệt Không Toái Trảm (bộ lưới riêng cho Thuấn Di Trảm, dựng lười ở lần gọi đầu). */
  private lk: LietKhongFx | null = null;
  /** Thiên Kiếm Hóa Hình / Hỏa Thần Kiếm Giáng Lâm (bộ lưới riêng cho Thiên Kiếm Hóa Hình, dựng lười ở lần gọi đầu). */
  private tk: ThienKiemFx | null = null;
  /** Camera để lật mặt dải lụa; đặt mỗi khung bởi `update`. */
  private cam = new THREE.Vector3(0, 10, 10);

  constructor() {
    const jian = kiemJianGeometry();
    this.swordInst = new Inst(jian, swordMaterial(), SW_TOTAL, SW_A, 0);
    this.trailInst = new Inst(trailGeometry(), trailMaterial(), KF.swords, TR_A, 1);
    this.ringInst = new Inst(flatGeometry(), ringMaterial(), KF.rings, RG_A, 2);
    this.sparkInst = new Inst(new THREE.OctahedronGeometry(0.072, 0), sparkMaterial(), KF.sparks, null, 3);
    this.arrayInst = new Inst(flatGeometry(), arrayMaterial(), KF.arrays, AR_A, -2);
    this.slashInst = new Inst(flatGeometry(), slashMaterial(), KF.slashes, SL_A, 2);
    this.planeInst = new Inst(new THREE.PlaneGeometry(1, 1), planeMaterial(), KF.planes, PL_A, 2);
    this.giantInst = new Inst(jian, giantMaterial(), KF.giants, GI_A, 1);
    const beam = new THREE.CylinderGeometry(0.28, 1.25, 22, 16, 1, true);
    beam.translate(0, 11, 0);
    this.beamInst = new Inst(beam, beamMaterial(), KF.giants, GI_A, 1);

    // dải lụa gộp
    const verts = KF.ribbons * KF.segs * 2;
    const geo = new THREE.BufferGeometry();
    this.ribPos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3);
    this.ribAttr = new THREE.BufferAttribute(new Float32Array(verts * 4), 4);
    const uvs = new Float32Array(verts * 2);
    const idx: number[] = [];
    for (let r = 0; r < KF.ribbons; r++) {
      for (let i = 0; i < KF.segs; i++) {
        const v = (r * KF.segs + i) * 2;
        const u = i / (KF.segs - 1);
        uvs[v * 2] = u;
        uvs[v * 2 + 1] = 0;
        uvs[v * 2 + 2] = u;
        uvs[v * 2 + 3] = 1;
        if (i < KF.segs - 1) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    geo.setAttribute('position', this.ribPos);
    geo.setAttribute('aRib', this.ribAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    this.ribbonMesh = new THREE.Mesh(geo, ribbonMaterial());
    this.ribbonMesh.frustumCulled = false;
    this.darkInst = new Inst(new THREE.PlaneGeometry(1, 1), darkMaterial(), KF.dark, DK_A, -3);

    this.ribbonMesh.visible = false;
    this.ribbonMesh.renderOrder = 2;

    this.group.add(
      this.darkInst.mesh,
      this.arrayInst.mesh,
      this.beamInst.mesh,
      this.giantInst.mesh,
      this.swordInst.mesh,
      this.trailInst.mesh,
      this.ribbonMesh,
      this.slashInst.mesh,
      this.planeInst.mesh,
      this.ringInst.mesh,
      this.sparkInst.mesh,
    );
    this.group.name = 'kiemfx';
  }

  /** Vẽ ấm mọi lưới vài khung (không thấy gì) để biên dịch shader trước lần dùng đầu. */
  prewarm(): void {
    for (const s of this.insts()) {
      s.warmMin = 1;
      (s.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 1;
      s.mesh.visible = true;
    }
    this.ribbonMesh.visible = true;
    this.warm = 3;
  }

  /** Bộ Vạn Kiếm Quy Tông (`vanKiemFx.ts`): dựng lười và gắn vào nhóm ở lần gọi đầu. */
  vanKiem(): VanKiemFx {
    if (!this.vk) {
      this.vk = new VanKiemFx();
      this.group.add(this.vk.group);
    }
    return this.vk;
  }

  /** Bộ Mặc Nhận Liên Bộc (`macNhanFx.ts`, thay VFX Hoành Kiếm Phá Mạch): dựng lười và gắn vào nhóm ở lần gọi đầu. */
  macNhan(): MacNhanFx {
    if (!this.mn) {
      this.mn = new MacNhanFx();
      this.group.add(this.mn.group);
    }
    return this.mn;
  }

  /** Bộ Nhất Thuấn Thiên Trảm (`thienTramFx.ts`, thay VFX Kiếm Vũ Tam Điệp): dựng lười và gắn vào nhóm ở lần gọi đầu. */
  thienTram(): ThienTramFx {
    if (!this.tt) {
      this.tt = new ThienTramFx();
      this.group.add(this.tt.group);
    }
    return this.tt;
  }

  /** Bộ Kiếm Khí Quạt (`kiemQuatFx.ts`, 5 đạo quạt 60° thay VFX Trận Kiếm Trảm): dựng lười và gắn vào nhóm ở lần gọi đầu. */
  kiemQuat(): KiemQuatFx {
    if (!this.kq) {
      this.kq = new KiemQuatFx();
      this.group.add(this.kq.group);
    }
    return this.kq;
  }

  /** Bộ Hồi Toàn Trảm (`hoiToanFx.ts`, quét tròn 300° thay VFX Nghịch Kiếm Chuyển Phong): dựng lười và gắn vào nhóm ở lần gọi đầu. */
  hoiToan(): HoiToanFx {
    if (!this.ht) {
      this.ht = new HoiToanFx();
      this.group.add(this.ht.group);
    }
    return this.ht;
  }

  /** Bộ Liệt Không Toái Trảm (`lietKhongFx.ts`, 18 vết chém + 9 cửa sổ bẻ cong không gian + 38 mảnh kính vỡ thay VFX Thuấn Di Trảm): dựng lười ở lần gọi đầu. */
  lietKhong(): LietKhongFx {
    if (!this.lk) {
      this.lk = new LietKhongFx();
      this.group.add(this.lk.group);
    }
    return this.lk;
  }

  /** Bộ Thiên Kiếm Hóa Hình (`thienKiemFx.ts`, 17 lớp cự kiếm giáng lâm + khe nứt Voronoi + siêu trụ năng lượng 3 lớp gió): dựng lười ở lần gọi đầu. */
  thienKiem(): ThienKiemFx {
    if (!this.tk) {
      this.tk = new ThienKiemFx();
      this.group.add(this.tk.group);
    }
    return this.tk;
  }

  // ======== API cho kịch bản chiêu ========
  /** Hẹn giờ (giây trình diễn). Hàng 128 chỗ, quá thì bỏ. */
  after(sec: number, fn: () => void): void {
    const later = this.later;
    for (let i = 0; i < later.length; i++) {
      const l = later[i]!;
      if (l.fn) continue;
      l.t = this.clock + sec;
      l.fn = fn;
      return;
    }
    this.overflow('later');
  }

  /**
   * Hiệu ứng kéo dài `dur` giây (Kiếm Đan 10 s, Phân Anh, Ngự Kiếm Trận...): `fn(dt, age, p)` gọi mỗi khung tới hết giờ hoặc tới khi trả `false`.
   * Tối đa 16 cái cùng lúc; `key` trùng thì thay cái cũ (bật lại chiêu = làm mới, không chồng).
   */
  ticker(key: string, dur: number, fn: (dt: number, age: number, p: number) => boolean | void, onEnd?: () => void): void {
    let t = this.tickers.find((x) => x.key === key);
    if (t) t.onEnd?.();
    else t = this.tickers.find((x) => !x.fn);
    if (!t) {
      onEnd?.();
      return;
    }
    t.key = key;
    t.dur = dur;
    t.age = 0;
    t.fn = fn;
    t.onEnd = onEnd ?? null;
  }
  /** Dừng MỌI ticker đang chạy (hết trận / sang lượt mới): gọi `onEnd` nên thả dải lụa + khe trang trí của Kiếm Đan, Phân Anh... */
  tickerStopAll(): void {
    for (const t of this.tickers) {
      if (!t.fn) continue;
      t.fn = null;
      t.onEnd?.();
      t.onEnd = null;
    }
  }
  /** Dừng một ticker theo khóa (tắt thế trận). */
  tickerStop(key: string): void {
    const t = this.tickers.find((x) => x.key === key);
    if (!t || !t.fn) return;
    t.fn = null;
    t.onEnd?.();
    t.onEnd = null;
  }
  tickerActive(key: string): boolean {
    return this.tickers.some((x) => x.key === key && x.fn);
  }
  private tickers: { key: string; dur: number; age: number; fn: ((dt: number, age: number, p: number) => boolean | void) | null; onEnd: (() => void) | null }[] = Array.from({ length: 16 }, () => ({ key: '', dur: 0, age: 0, fn: null, onEnd: null }));

  rand(): number {
    return this.rnd();
  }
  setRand(r: () => number): void {
    this.rnd = r;
  }
  setCam(p: { x: number; y: number; z: number }): void {
    this.cam.set(p.x, p.y, p.z);
  }

  private acquireRibbon(p: THREE.Vector3, width: number, swap: boolean): number {
    // dò từ con trỏ tới khe còn trống; HẾT KHE thì không cấp (-1: người gọi bỏ dải, kiếm lùi về vệt nón) thay vì đè dải đang sống (Kiếm Đan 10 s khi PvP)
    let i = -1;
    for (let k = 0; k < KF.ribbons; k++) {
      const j = (this.ribCursor + k) % KF.ribbons;
      if (!this.ribActive[j]) {
        i = j;
        break;
      }
    }
    if (i < 0) return -1;
    this.ribCursor = (i + 1) % KF.ribbons;
    this.ribActive[i] = 1;
    this.ribWidth[i] = width;
    this.ribOpacity[i] = 1;
    this.ribSwap[i] = swap ? 1 : 0;
    const o = i * KF.segs * 3;
    for (let k = 0; k < KF.segs; k++) {
      this.ribPts[o + k * 3] = p.x;
      this.ribPts[o + k * 3 + 1] = p.y;
      this.ribPts[o + k * 3 + 2] = p.z;
    }
    return i;
  }
  private pushRibbon(i: number, p: THREE.Vector3): void {
    if (i < 0) return;
    const o = i * KF.segs * 3;
    this.ribPts.copyWithin(o + 3, o, o + (KF.segs - 1) * 3);
    this.ribPts[o] = p.x;
    this.ribPts[o + 1] = p.y;
    this.ribPts[o + 2] = p.z;
  }
  private releaseRibbon(i: number): void {
    if (i >= 0) this.ribActive[i] = 0;
  }
  /** Dải lụa tự do (vd. Kiếm Ảnh Bộ, Kiếm Đan): trả chỉ số; đẩy điểm bằng `ribbonPush`, thả bằng `ribbonFree`. */
  ribbonNew(p: THREE.Vector3, width: number, swap = false): number {
    return this.acquireRibbon(p, width, swap);
  }
  ribbonPush(i: number, p: THREE.Vector3, opacity = 1): void {
    this.pushRibbon(i, p);
    if (i >= 0) this.ribOpacity[i] = opacity;
  }
  ribbonFree(i: number): void {
    this.releaseRibbon(i);
  }

  /** Phi kiếm theo Bézier bậc ba p0→p3 (hoặc xoắn rồng lên rồi bổ xuống). Trả khe để chỉnh thêm nếu cần. */
  sword(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, o: SwordOpts = {}): void {
    const i = this.swCursor;
    this.swCursor = (i + 1) % KF.swords;
    const s = this.sw[i]!;
    if (s.ribbon >= 0) this.releaseRibbon(s.ribbon);
    s.ribbon = -1;
    s.active = true;
    s.age = 0;
    p0.toArray(s.p, 0);
    p1.toArray(s.p, 3);
    p2.toArray(s.p, 6);
    p3.toArray(s.p, 9);
    s.appear = o.appearTime ?? 0;
    s.delay = o.delay ?? 0;
    s.fly = o.flightDur ?? 0.42;
    s.hold = o.holdDur ?? 0.75;
    s.maxAge = s.delay + s.fly + s.hold + 0.5;
    s.scale = (o.scale ?? 0.9) * KIEM_SIZE;
    s.impacted = false;
    s.sec = o.secondary ?? this.rnd() < 0.28;
    s.phase = this.rnd() * Math.PI * 2;
    s.ring = o.ring ?? 0;
    s.ringP = o.ringP ?? 1;
    s.sparks = o.sparks ?? 0;
    s.ghost = !!o.ghost;
    s.dragon = !!o.dragon;
    if (o.dragon) {
      s.h[0] = o.dragon.ox;
      s.h[1] = o.dragon.oy;
      s.h[2] = o.dragon.oz;
      s.h[3] = o.dragon.angle;
      s.h[4] = o.dragon.rad;
    }
    // kiếm cắm xuống (rơi dốc ≥ 1 m): nâng điểm cắm để lưỡi còn nhô khỏi đất, không chỉ chuôi/hộ thủ (kiếm demo tâm ở gốc lưỡi, mũi chúc xuống bị chôn)
    s.groundY = p3.y;
    if (o.plant) s.p[10] = s.p[10]! + 0.75 * s.scale;
    s.prev.copy(p0);
    if (o.ghost) {
      _q.setFromEuler(_e.set(o.ghost.pitch, o.ghost.yaw, o.ghost.roll, 'YXZ'));
      s.q.copy(_q);
    }
    if (o.ribbon) {
      s.ribW = o.ribbon * KIEM_SIZE;
      s.ribbon = this.acquireRibbon(p0, s.ribW, !s.sec);
    }
    SW_A.setXYZW(i, s.sec ? 1 : 0, 1, s.ghost ? 1 : 0, 0);
  }

  ring(x: number, y: number, z: number, scale: number, life: number): void {
    const i = this.rgCursor;
    this.rgCursor = (i + 1) % KF.rings;
    this.rgLive[i] = 1;
    this.rgAge[i] = 0;
    this.rgMax[i] = life;
    this.rgScale[i] = scale;
    this.rgPos[i * 3] = x;
    this.rgPos[i * 3 + 1] = y + 0.06;
    this.rgPos[i * 3 + 2] = z;
    this.rgSeed[i] = this.rnd() * 50;
    if (i + 1 > this.rgHi) this.rgHi = i + 1;
  }

  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life = 0.65, grav = -15, scale = 1): void {
    const i = this.spCursor;
    this.spCursor = (i + 1) % KF.sparks;
    const o = i * 10;
    const S = this.sp;
    S[o] = x;
    S[o + 1] = y;
    S[o + 2] = z;
    S[o + 3] = vx;
    S[o + 4] = vy;
    S[o + 5] = vz;
    S[o + 6] = 0;
    S[o + 7] = life;
    S[o + 8] = grav;
    S[o + 9] = scale;
    this.spLive[i] = 1;
    if (i + 1 > this.spHi) this.spHi = i + 1;
  }

  burst(x: number, y: number, z: number, count = 18, speed = 6, scale = 1): void {
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2;
      const spd = (0.35 + this.rnd() * 0.65) * speed;
      this.spark(x, Math.max(y, 0.15), z, Math.cos(a) * spd, 2.5 + this.rnd() * speed * 0.9, Math.sin(a) * spd, 0.5 + this.rnd() * 0.35, -15, scale);
    }
  }

  /** Tối nền cục bộ (đĩa đen mờ dần ra mép) quanh vùng chiêu lớn: glow cộng sáng nổi trên nền giấy sáng. `alpha` ≤ 0,6; vào nhanh, ra từ 60%. */
  darken(x: number, z: number, radius: number, dur: number, alpha = 0.5): void {
    if (activeTheme.isInk) return; // nhánh mực của source dùng nền giấy sáng sẵn, không tối nền
    const slot = this.slot(this.slotUsed.dark);
    const j = slot >= 0 ? this.job(7, dur) : null;
    if (!j) {
      if (slot >= 0) this.slotUsed.dark[slot] = 0;
      return;
    }
    j.slot = slot;
    j.a[0] = x;
    j.a[1] = z;
    j.a[2] = radius;
    j.a[3] = alpha;
  }
  /** Trời xoáy (uVortex): đĩa nằm ngang trên cao quay chậm, hiện/tắt mềm. */
  sky(x: number, y: number, z: number, radius: number, dur: number, secondary = false): void {
    this.plane(6, x, y, z, radius * 2, radius * 2, dur, { flat: true, secondary, mode: 4 });
  }
  /** Cột sáng dựng đứng (billboard) cao `h` rộng `w`: nở rồi thu lại. */
  pillar(x: number, y: number, z: number, w: number, h: number, dur: number, secondary = false): void {
    this.plane(3, x, y + h / 2, z, w, h, dur, { billboard: true, secondary, mode: 3 });
  }
  /** Đá bay: vài khối lớn bật lên rồi rơi (dùng lưới tia lửa phóng to). */
  rocks(x: number, y: number, z: number, n: number, spread: number): void {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2;
      const sp = spread * (0.3 + this.rnd() * 0.7);
      this.spark(x + Math.cos(a) * sp * 0.4, y, z + Math.sin(a) * sp * 0.4, Math.cos(a) * sp * 0.5, 4 + this.rnd() * 4, Math.sin(a) * sp * 0.5, 1.2 + this.rnd() * 0.6, -9, 6 + this.rnd() * 5);
    }
  }

  private job(kind: number, dur: number): Job | null {
    const jobs = this.jobs;
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i]!;
      if (j.active) continue;
      j.active = true;
      j.kind = kind;
      j.age = 0;
      j.dur = dur;
      return j;
    }
    this.overflow('jobs');
    return null;
  }
  private slot(arr: Uint8Array): number {
    const i = arr.indexOf(0);
    if (i >= 0) arr[i] = 1;
    return i;
  }

  /** Số lần xin chỗ bị từ chối vì pool đầy (đo đạc/kiểm thử; `clear()` không xóa để probe đọc được sau trận). */
  readonly drops = { planes: 0, jobs: 0, later: 0 };
  private warned = { planes: false, jobs: false, later: false };
  /** #C79: hết chỗ không còn lặng lẽ — đếm, và ở dev cảnh báo MỘT lần mỗi pool (sau đó chỉ đếm: không chuỗi, không spam console trong vòng lặp vẽ). */
  private overflow(pool: 'planes' | 'jobs' | 'later'): void {
    this.drops[pool]++;
    if (!import.meta.env.DEV || this.warned[pool]) return;
    this.warned[pool] = true;
    const cap = pool === 'planes' ? `KF.planes (${KF.planes})` : pool === 'jobs' ? `jobs (${JOBS})` : `hẹn giờ after() (${this.later.length})`;
    log.warn(`hết chỗ ${cap}: bỏ bớt hình; tăng sức chứa hoặc giảm số tấm của chiêu`);
  }
  /** Số ô `KF.planes` đang bận (khác `stats().planes` = ô cao nhất + 1). */
  planeBusy(): number {
    const u = this.slotUsed.plane;
    let n = 0;
    for (let i = 0; i < u.length; i++) n += u[i]!;
    return n;
  }
  /** Số job đang chạy (pool chung `JOBS`: tấm, trận đồ, vết chém, cự kiếm, vết tối, dải bám người). */
  jobBusy(): number {
    const jobs = this.jobs;
    let n = 0;
    for (let i = 0; i < jobs.length; i++) if (jobs[i]!.active) n++;
    return n;
  }

  /** Trận đồ ba tầng quay ngược chiều nhau (`spawnCelestialArray`). */
  array(x: number, y: number, z: number, radius: number, dur = 2.6, secondary = false): void {
    const layers = [
      { r: radius, y: 0, spd: 0.75, op: 0.92, sw: secondary },
      { r: radius * 0.72, y: 0.45, spd: -1.15, op: 0.78, sw: !secondary },
      { r: radius * 0.44, y: 0.95, spd: 1.6, op: 0.65, sw: secondary },
    ];
    for (const l of layers) {
      const slot = this.slot(this.slotUsed.array);
      const j = slot >= 0 ? this.job(1, dur) : null;
      if (!j) {
        if (slot >= 0) this.slotUsed.array[slot] = 0;
        continue;
      }
      j.slot = slot;
      const a = j.a;
      a[0] = x;
      a[1] = y + 0.05 + l.y;
      a[2] = z;
      a[3] = l.r;
      a[4] = l.spd;
      a[5] = l.op;
      a[6] = l.sw ? 1 : 0;
      a[7] = this.rnd() * Math.PI * 2; // góc đầu
      a[8] = this.rnd() * 50;
      a[9] = 0; // 0 = nằm ngang mặt đất, 1 = cổng đứng vuông góc trục bay
    }
  }

  /** Cổng ấn Bát Quái 3D dựng đứng vuông góc vector `dir` trên quỹ đạo bay (vòng #46, 0 draw call thêm — dùng chung `arrayInst`). */
  portal(x: number, y: number, z: number, dir: THREE.Vector3, radius: number, dur = 0.72, secondary = false): void {
    const len = dir.length();
    const dx = len > 1e-4 ? dir.x / len : 0;
    const dy = len > 1e-4 ? dir.y / len : 0;
    const dz = len > 1e-4 ? dir.z / len : 1;
    const layers = [
      { r: radius, off: -0.14, spd: 1.45, op: 0.94, sw: secondary },
      { r: radius * 0.72, off: 0.14, spd: -2.05, op: 0.82, sw: !secondary },
    ];
    for (const l of layers) {
      const slot = this.slot(this.slotUsed.array);
      const j = slot >= 0 ? this.job(1, dur) : null;
      if (!j) {
        if (slot >= 0) this.slotUsed.array[slot] = 0;
        continue;
      }
      j.slot = slot;
      const a = j.a;
      a[0] = x + dx * l.off;
      a[1] = y + dy * l.off;
      a[2] = z + dz * l.off;
      a[3] = l.r;
      a[4] = l.spd;
      a[5] = l.op;
      a[6] = l.sw ? 1 : 0;
      a[7] = this.rnd() * Math.PI * 2;
      a[8] = this.rnd() * 50;
      a[9] = 1;
      a[10] = dx;
      a[11] = dy;
      a[12] = dz;
    }
  }

  /** Dải lụa xoắn dọc trục start→end (`spawnSpiralRibbon`). */
  spiral(start: THREE.Vector3, end: THREE.Vector3, radius: number, turns: number, dur: number, width = 0.26, swap = false, angleOffset = 0): void {
    const sp = this.spirals.find((s) => !s.active);
    if (!sp) return;
    sp.active = true;
    sp.age = 0;
    sp.dur = dur;
    sp.s.copy(start);
    sp.dir.copy(end).sub(start);
    sp.len = sp.dir.length();
    sp.dir.normalize();
    const ref = Math.abs(sp.dir.y) > 0.9 ? _c.set(1, 0, 0) : _c.set(0, 1, 0);
    sp.u.crossVectors(sp.dir, ref).normalize();
    sp.v.crossVectors(sp.dir, sp.u).normalize();
    sp.radius = radius;
    sp.turns = turns;
    sp.off = angleOffset;
    sp.rib = this.acquireRibbon(start, width, swap);
  }

  /** Trăng khuyết chém quét quanh +Z hướng `yaw` (`spawnFluidSlash`). */
  slash(x: number, y: number, z: number, yaw: number, radius: number, arc: number, o: { tiltX?: number; tiltZ?: number; inner?: number; dur?: number; secondary?: boolean; sweep?: number } = {}): void {
    const slot = this.slot(this.slotUsed.slash);
    const j = slot >= 0 ? this.job(0, o.dur ?? 0.36) : null;
    if (!j) {
      if (slot >= 0) this.slotUsed.slash[slot] = 0;
      return;
    }
    j.slot = slot;
    const a = j.a;
    a[0] = x;
    a[1] = y;
    a[2] = z;
    a[3] = yaw;
    a[4] = radius;
    a[5] = arc;
    a[6] = o.tiltX ?? 0;
    a[7] = o.tiltZ ?? 0;
    a[8] = o.inner ?? 0.48;
    a[9] = o.secondary ? 1 : 0;
    a[10] = o.sweep ?? 1.15;
  }

  /**
   * Tấm phẳng tạm: kind 0 vệt cắt, 1 vành, 2 quả cầu. `mode`: 0 giữ cỡ rồi mờ, 1 cắt chéo co lại (Kiếm Ảnh Bộ), 2 khe nứt đất mờ dần, 3 vết rạn dọc nở/thu (thuấn di).
   */
  plane(kind: number, x: number, y: number, z: number, w: number, h: number, dur: number, o: { yaw?: number; rotZ?: number; flat?: boolean; secondary?: boolean; mode?: number; billboard?: boolean; dir?: THREE.Vector3 } = {}): void {
    const slot = this.slot(this.slotUsed.plane);
    const j = slot >= 0 ? this.job(2, dur) : null;
    if (!j) {
      if (slot >= 0) this.slotUsed.plane[slot] = 0;
      else this.overflow('planes');
      return;
    }
    j.slot = slot;
    const a = j.a;
    a[0] = x;
    a[1] = y;
    a[2] = z;
    a[3] = w;
    a[4] = h;
    a[5] = o.yaw ?? 0;
    a[6] = o.rotZ ?? 0;
    a[7] = o.flat ? 1 : 0;
    a[8] = o.secondary ? 1 : 0;
    a[9] = kind;
    a[10] = o.mode ?? 0;
    a[11] = o.billboard ? 1 : 0;
    // hướng tùy ý (đường thẳng giữa hai điểm): a[12] cờ, a[13..15] vector đơn vị
    a[12] = o.dir ? 1 : 0;
    if (o.dir) {
      a[13] = o.dir.x;
      a[14] = o.dir.y;
      a[15] = o.dir.z;
    }
  }

  /** Đường thẳng mảnh từ A tới B (sợi kim tuyến, tia sét, lằn kiếm): tấm dài `|AB|`, rộng `w`, mờ dần trong `dur`. */
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, dur: number, secondary = false): void {
    _d.set(bx - ax, by - ay, bz - az);
    const len = _d.length();
    if (len < 1e-4) return;
    _d.multiplyScalar(1 / len);
    this.plane(0, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, len, w, dur, { dir: _d, secondary, mode: 2 });
  }

  /** Vệt cắt không khí (lõi kim tuyến) quanh điểm, nghiêng `rotZ`, hướng về camera. */
  airCut(x: number, y: number, z: number, rotZ: number, len: number, dur: number, secondary = false): void {
    this.plane(0, x, y, z, len, 0.42, dur, { rotZ, billboard: true, mode: 1, secondary });
  }

  /** Chớp va chạm: quả cầu phát sáng nhỏ + vành, hướng về camera. */
  hitFlare(x: number, y: number, z: number, scale = 1.6, dur = 0.35): void {
    this.plane(2, x, y, z, scale * 1.6, scale * 1.6, dur, { billboard: true, mode: 2 });
    this.plane(1, x, y, z, scale * 2.2, scale * 2.2, dur * 0.8, { billboard: true, mode: 2, secondary: true });
  }

  /** Vết rạn đất (vệt mực đen dài `len` theo góc `angle` quanh trục Y), mờ chậm trong `dur`. */
  crack(x: number, y: number, z: number, len: number, angle: number, dur = 1.6): void {
    this.plane(4, x, y + 0.06, z, len, 0.28, dur, { yaw: -angle, flat: true, mode: 2 });
  }

  /** Miệng hố / đốm mực loang dưới chân (radius m), mờ chậm trong `dur`. */
  crater(x: number, y: number, z: number, radius: number, dur = 3.2): void {
    this.plane(5, x, y + 0.08, z, radius * 2, radius * 2, dur, { flat: true, mode: 2 });
  }

  /** Khe nứt không gian mắt tối viền sáng (vòng #39, pattern AetherRing): lõi hư không mực đen + viền sáng xé không gian tan bằng noise erosion. */
  rift(x: number, y: number, z: number, width = 1.75, height = 4.2, dur = 0.86, rotZ = 0.08): void {
    this.plane(7, x, y, z, width, height, dur, { billboard: true, rotZ, mode: 3 });
  }

  /** Ấn khóa mục tiêu Truy Hồn (vòng #46, LockOnReticle): 4 góc kiếm khóa co chặt về tâm mục tiêu rồi tan nhiễu. */
  lockOn(x: number, y: number, z: number, radius = 1.5, dur = 0.72, secondary = true): void {
    this.plane(8, x, y, z, radius * 2, radius * 2, dur, { billboard: true, mode: 5, secondary });
  }

  /** Cự kiếm rơi từ trên cao xuống (có trụ sáng). `style`: 0 rơi rồi mờ (Vạn Kiếm), 1 rơi nhanh (Hóa Hình). Trả sau `impactAt` giây gọi `onHit` một lần. */
  giant(x: number, y: number, z: number, o: { scale: number; fromY: number; toY: number; dur: number; fallFrac: number; beam?: boolean; secondary?: boolean; onHit?: () => void }): void {
    const slot = this.slot(this.slotUsed.giant);
    const j = slot >= 0 ? this.job(3, o.dur) : null;
    if (!j) {
      if (slot >= 0) this.slotUsed.giant[slot] = 0;
      return;
    }
    j.slot = slot;
    const a = j.a;
    a[0] = x;
    a[1] = y;
    a[2] = z;
    a[3] = o.scale;
    a[4] = o.fromY;
    a[5] = o.toY;
    a[6] = o.fallFrac;
    a[7] = o.beam ? 1 : 0;
    a[8] = o.secondary ? 1 : 0;
    a[9] = 0; // đã chạm
    this.giantHit[slot] = o.onHit ?? null;
  }
  private giantHit: (null | (() => void))[] = Array.from({ length: KF.giants }, () => null);
  private followActor: ({ x: number; y: number; z: number } | null)[] = Array.from({ length: JOBS }, () => null);

  /** Dải lụa bám theo `actor` (cao `yOff`) trong `dur` giây, mờ dần sau `fadeFrom` (0..1) của thời lượng. */
  follow(actor: { x: number; y: number; z: number }, yOff: number, dur: number, width: number, swap = false, fadeFrom = 0.55): void {
    const rib = this.acquireRibbon(_pt.set(actor.x, actor.y + yOff, actor.z), width, swap);
    if (rib < 0) return;
    const j = this.job(5, dur);
    if (!j) {
      this.releaseRibbon(rib);
      return;
    }
    j.slot = this.jobs.indexOf(j);
    this.followActor[j.slot] = actor;
    j.a[0] = yOff;
    j.a[1] = rib;
    j.a[2] = fadeFrom;
  }

  // ======== cập nhật ========
  update(dt: number, camPos?: THREE.Vector3): void {
    if (camPos) this.cam.copy(camPos);
    uFloorY.value = this.floorY;
    if (this.warm > 0) {
      this.warm--;
      if (this.warm === 0) {
        for (const s of this.insts()) s.warmMin = 0;
        this.syncAll(0);
      }
    }
    this.clock += dt;
    this.vk?.update(dt);
    this.mn?.update(dt, this.cam);
    this.tt?.update(dt, this.cam);
    this.kq?.update(dt, this.cam);
    this.ht?.update(dt);
    this.lk?.update(dt, this.cam);
    this.tk?.update(dt, this.cam);
    // việc hẹn giờ (vòng chỉ số, không `for…of`: tầng JIT thấp vẫn cấp phát đối tượng kết quả iterator mỗi bước)
    const later = this.later;
    for (let i = 0; i < later.length; i++) {
      const l = later[i]!;
      if (l.fn && l.t <= this.clock) {
        const fn = l.fn;
        l.fn = null;
        fn();
      }
    }
    const tickers = this.tickers;
    for (let i = 0; i < tickers.length; i++) {
      const t = tickers[i]!;
      if (!t.fn) continue;
      t.age += dt;
      const keep = t.fn(dt, t.age, Math.min(1, t.age / t.dur));
      if (keep === false || t.age >= t.dur) {
        t.fn = null;
        t.onEnd?.();
        t.onEnd = null;
      }
    }
    this.stepSwords(dt);
    this.stepJobs(dt);
    this.stepSpirals(dt);
    this.stepRibbons();
    this.stepRings(dt);
    this.stepSparks(dt);
  }

  private insts(): Inst[] {
    return [this.swordInst, this.trailInst, this.ringInst, this.sparkInst, this.arrayInst, this.slashInst, this.planeInst, this.giantInst, this.beamInst, this.darkInst];
  }

  private syncAll(n: number): void {
    for (const s of [this.swordInst, this.trailInst, this.ringInst, this.sparkInst, this.arrayInst, this.slashInst, this.planeInst, this.giantInst, this.beamInst, this.darkInst]) s.sync(n);
    this.ribbonMesh.visible = n > 0;
  }

  private stepSwords(dt: number): void {
    let hi = 0;
    let thi = 0;
    for (let i = 0; i < KF.swords; i++) {
      const s = this.sw[i]!;
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        if (s.ribbon >= 0) this.releaseRibbon(s.ribbon);
        s.ribbon = -1;
        this.swordInst.mesh.setMatrixAt(i, ZERO);
        this.trailInst.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      hi = i + 1;
      if (s.age < s.appear) {
        this.swordInst.mesh.setMatrixAt(i, ZERO);
        this.trailInst.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const p = s.p;
      if (s.age < s.delay) {
        const prep = Math.max(0.1, s.delay - s.appear);
        const u = Math.min(1, (s.age - s.appear) / prep);
        if (s.dragon) {
          const uE = easeOut3(u);
          const twist = s.h[3]! + (1 - uE) * Math.PI * 3;
          const rad = s.h[4]! * (1 - uE);
          _p.set(s.h[0]! + (p[0]! - s.h[0]!) * uE + Math.cos(twist) * rad, s.h[1]! + (p[1]! - s.h[1]!) * uE, s.h[2]! + (p[2]! - s.h[2]!) * uE + Math.sin(twist) * rad);
          if (u < 0.8) _d.subVectors(_p, s.prev).normalize();
          else _d.set(p[9]! - _p.x, p[10]! - _p.y, p[11]! - _p.z).normalize();
        } else {
          _p.set(p[0]!, p[1]! + Math.sin(this.clock * 9 + s.phase) * 0.12, p[2]!);
          _d.set(p[9]! - _p.x, p[10]! - _p.y, p[11]! - _p.z).normalize();
        }
        if (!s.ghost && _d.lengthSq() > 1e-5) s.q.setFromUnitVectors(FWD, _d);
        _m.compose(_p, s.q, _s.set(s.scale * KIEM_WIDTH, s.scale * KIEM_WIDTH, s.scale));
        SW_A.array[i * 4 + 3] = Math.min(2, u * 1.6);
        this.swordInst.mesh.setMatrixAt(i, _m);
        this.trailInst.mesh.setMatrixAt(i, ZERO);
        SW_A.array[i * 4 + 1] = 1;
        if (s.ribbon >= 0) this.pushRibbon(s.ribbon, _p);
        s.prev.copy(_p);
        continue;
      }
      const tF = s.age - s.delay;
      if (tF < s.fly) {
        const u = tF / s.fly;
        const uE = u * u * (1.15 - 0.15 * u);
        cubic(_p, p, uE);
        _d.subVectors(_p, s.prev);
        if (_d.lengthSq() > 1e-6) {
          _d.normalize();
          if (!s.ghost) s.q.setFromUnitVectors(FWD, _d);
        }
        _m.compose(_p, s.q, _s.set(s.scale * KIEM_WIDTH, s.scale * KIEM_WIDTH, s.scale * 1.15));
        this.swordInst.mesh.setMatrixAt(i, _m);
        SW_A.array[i * 4 + 1] = 1.1;
        SW_A.array[i * 4 + 3] = 2;
        if (s.ribbon < 0) {
          _m.compose(_p, s.q, _s.set(s.scale, s.scale, s.scale * (0.85 + uE * 0.95)));
          this.trailInst.mesh.setMatrixAt(i, _m);
          TR_A.array[i * 4] = 1;
          thi = i + 1;
        } else {
          this.trailInst.mesh.setMatrixAt(i, ZERO);
          this.pushRibbon(s.ribbon, _p);
        }
        s.prev.copy(_p);
      } else {
        if (!s.impacted) {
          s.impacted = true;
          if (s.ring > 0 && this.rnd() < s.ringP) this.ring(p[9]!, s.groundY, p[11]!, s.ring, 0.42);
          if (s.sparks > 0) this.burst(p[9]!, s.groundY, p[11]!, s.sparks, 6.5, 1.0);
        }
        const hold = tF - s.fly;
        const fade = hold > s.hold ? Math.max(0, 1 - (hold - s.hold) / 0.5) : 1;
        _m.compose(_p.set(p[9]!, p[10]!, p[11]!), s.q, _s.set(s.scale * KIEM_WIDTH, s.scale * KIEM_WIDTH, s.scale));
        SW_A.array[i * 4 + 3] = fade >= 1 ? 2 : 1.15 * fade;
        this.swordInst.mesh.setMatrixAt(i, _m);
        this.trailInst.mesh.setMatrixAt(i, ZERO);
        SW_A.array[i * 4 + 1] = 1;
        if (s.ribbon >= 0) {
          this.pushRibbon(s.ribbon, _p);
          this.ribOpacity[s.ribbon] = Math.max(0, 1 - hold * 2.5);
        }
      }
    }
    // vật trang trí bền (chỗ từ KF.swords) giữ ma trận do `deco*` đặt; số vẽ = hết khe deco đang dùng
    const decoHi = this.decoHi;
    this.swordInst.sync(Math.max(hi, decoHi > 0 ? KF.swords + decoHi : 0));
    this.trailInst.sync(thi);
  }

  /** Số khe deco đang dùng (kể từ KF.swords). */
  private decoHi = 0;
  private decoUsed = new Uint8Array(KF.deco);

  private stepJobs(dt: number): void {
    let aHi = 0;
    let sHi = 0;
    let pHi = 0;
    let gHi = 0;
    let dHi = 0;
    const jobs = this.jobs;
    for (let ji = 0; ji < jobs.length; ji++) {
      const j = jobs[ji]!;
      if (!j.active) continue;
      j.age += dt;
      const p = clamp01(j.age / j.dur);
      const a = j.a;
      const done = j.age >= j.dur;
      if (j.kind === 0) {
        // trăng khuyết
        if (done) {
          this.slashInst.mesh.setMatrixAt(j.slot, ZERO);
          this.slotUsed.slash[j.slot] = 0;
          j.active = false;
          continue;
        }
        const startYaw = a[3]! - 0.55 * (a[10]! / 1.15);
        const yaw = startYaw + p * a[10]!;
        _q.setFromEuler(_e.set(a[6]!, yaw, a[7]!, 'YXZ'));
        const rad = a[4]! * (0.82 + p * 0.32);
        _m.compose(_p.set(a[0]!, a[1]!, a[2]!), _q, _s.set(rad, 1, rad));
        this.slashInst.mesh.setMatrixAt(j.slot, _m);
        SL_A.setXYZW(j.slot, p, a[5]!, a[8]!, a[9]!);
        sHi = Math.max(sHi, j.slot + 1);
      } else if (j.kind === 1) {
        // lớp trận đồ
        if (done) {
          this.arrayInst.mesh.setMatrixAt(j.slot, ZERO);
          this.slotUsed.array[j.slot] = 0;
          j.active = false;
          continue;
        }
        const easeIn = Math.min(1, p * 4.2);
        const fadeOut = p > 0.74 ? Math.max(0, 1 - (p - 0.74) / 0.26) : 1;
        const sc = (0.12 + 0.88 * (1 - Math.pow(1 - easeIn, 3))) * a[3]!;
        a[7]! += 0; // góc đầu cố định
        const rot = a[7]! + j.age * a[4]!;
        if (a[9]) {
          _d.set(a[10]!, a[11]!, a[12]!);
          _q.setFromUnitVectors(UPV, _d);
          _q2.setFromAxisAngle(UPV, rot);
          _q.multiply(_q2);
        } else {
          _q.setFromAxisAngle(UPV, rot);
        }
        _m.compose(_p.set(a[0]!, a[1]!, a[2]!), _q, _s.set(sc, 1, sc));
        this.arrayInst.mesh.setMatrixAt(j.slot, _m);
        AR_A.setXYZW(j.slot, easeIn * fadeOut * a[5]!, a[8]!, a[6]!, 0);
        aHi = Math.max(aHi, j.slot + 1);
      } else if (j.kind === 2) {
        // tấm phẳng
        if (done) {
          this.planeInst.mesh.setMatrixAt(j.slot, ZERO);
          this.slotUsed.plane[j.slot] = 0;
          j.active = false;
          continue;
        }
        let w = a[3]!;
        let h = a[4]!;
        let alpha = 1 - p;
        const mode = a[10]!;
        if (mode === 1) {
          w *= 1 + p * 0.48;
          h *= 1 - p * 0.75;
        } else if (mode === 2) alpha = 0.95 * (1 - p);
        else if (mode === 4) alpha = Math.min(1, p * 5, (1 - p) * 4) * 0.85;
        else if (mode === 3) {
          const k = p < 0.2 ? p / 0.2 : p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
          w *= Math.max(0.04, k);
          h *= 1 + p * 0.18;
          alpha = p < 0.1 ? p / 0.1 : p > 0.78 ? (1 - p) / 0.22 : 1;
        } else if (mode === 5) {
          const lockScale = p < 0.28 ? 1.6 - 0.66 * easeOut3(p / 0.28) : 0.94 + Math.sin((p - 0.28) * 18) * 0.045;
          w *= lockScale;
          h *= lockScale;
          alpha = p < 0.12 ? p / 0.12 : p > 0.76 ? (1 - p) / 0.24 : 1;
        }
        if (a[11]) {
          _d.set(this.cam.x - a[0]!, 0, this.cam.z - a[2]!);
          _q.setFromEuler(_e.set(0, Math.atan2(_d.x, _d.z), a[6]!, 'YXZ'));
        } else if (a[12]) _q.setFromUnitVectors(_c.set(1, 0, 0), _d.set(a[13]!, a[14]!, a[15]!));
        else if (a[7]) _q.setFromEuler(_e.set(-Math.PI / 2, a[5]!, 0, 'YXZ'));
        else _q.setFromEuler(_e.set(0, a[5]!, a[6]!, 'YXZ'));
        _m.compose(_p.set(a[0]!, a[1]!, a[2]!), _q, _s.set(w, h, 1));
        this.planeInst.mesh.setMatrixAt(j.slot, _m);
        PL_A.setXYZW(j.slot, alpha, a[9]!, a[8]!, p);
        pHi = Math.max(pHi, j.slot + 1);
      } else if (j.kind === 7) {
        if (done) {
          this.darkInst.mesh.setMatrixAt(j.slot, ZERO);
          this.slotUsed.dark[j.slot] = 0;
          j.active = false;
          continue;
        }
        const k = p < 0.12 ? p / 0.12 : p > 0.6 ? Math.max(0, 1 - (p - 0.6) / 0.4) : 1;
        _q.setFromEuler(_e.set(-Math.PI / 2, 0, 0));
        _m.compose(_p.set(a[0]!, 0.03, a[1]!), _q, _s.set(a[2]! * 2, a[2]! * 2, 1));
        this.darkInst.mesh.setMatrixAt(j.slot, _m);
        DK_A.setXYZW(j.slot, a[3]! * k, 0, 0, 0);
        dHi = Math.max(dHi, j.slot + 1);
      } else if (j.kind === 5) {
        // dải lụa bám người ra chiêu (Kiếm Ảnh Bộ, Nghịch Kiếm)
        const ac = this.followActor[j.slot];
        if (ac) {
          _pt.set(ac.x, ac.y + a[0]!, ac.z);
          this.pushRibbon(a[1]!, _pt);
          this.ribOpacity[a[1]!] = p > a[2]! ? (1 - p) / (1 - a[2]!) : 1;
        }
        if (done) {
          this.releaseRibbon(a[1]!);
          this.followActor[j.slot] = null;
          j.active = false;
        }
        continue;
      } else if (j.kind === 3) {
        // cự kiếm
        if (done) {
          this.giantInst.mesh.setMatrixAt(j.slot, ZERO);
          this.beamInst.mesh.setMatrixAt(j.slot, ZERO);
          this.slotUsed.giant[j.slot] = 0;
          this.giantHit[j.slot] = null;
          j.active = false;
          continue;
        }
        const fall = a[6]!;
        let y: number;
        let alpha: number;
        if (p < fall) {
          const u = p / fall;
          y = a[4]! + (a[5]! - a[4]!) * u * u;
          alpha = 0.95;
        } else {
          y = a[5]!;
          if (!a[9]) {
            a[9] = 1;
            const cb = this.giantHit[j.slot];
            if (cb) cb();
          }
          alpha = 0.95 * (1 - (p - fall) / (1 - fall));
        }
        _q.setFromEuler(_e.set(Math.PI / 2, 0, 0));
        _m.compose(_p.set(a[0]!, y, a[2]!), _q, _s.setScalar(a[3]!));
        this.giantInst.mesh.setMatrixAt(j.slot, _m);
        this.beamInst.mesh.setMatrixAt(j.slot, a[7] ? _m.compose(_p.set(a[0]!, y, a[2]!), _q.identity(), _s.set(1, 1, 1)) : ZERO);
        GI_A.setXYZW(j.slot, Math.max(0, alpha), a[8]!, 0, 0);
        gHi = Math.max(gHi, j.slot + 1);
      }
    }
    this.arrayInst.sync(aHi);
    this.slashInst.sync(sHi);
    this.planeInst.sync(pHi);
    this.giantInst.sync(gHi);
    this.beamInst.sync(gHi);
    this.darkInst.sync(dHi);
  }

  private stepSpirals(dt: number): void {
    const spirals = this.spirals;
    for (let i = 0; i < spirals.length; i++) {
      const sp = spirals[i]!;
      if (!sp.active) continue;
      sp.age += dt;
      const p = clamp01(sp.age / sp.dur);
      const ang = sp.off + p * Math.PI * 2 * sp.turns;
      const rad = sp.radius * Math.sin(p * Math.PI * 0.9 + 0.1);
      _pt.copy(sp.s).addScaledVector(sp.dir, p * sp.len).addScaledVector(sp.u, Math.cos(ang) * rad).addScaledVector(sp.v, Math.sin(ang) * rad);
      this.pushRibbon(sp.rib, _pt);
      if (sp.rib >= 0) this.ribOpacity[sp.rib] = p > 0.75 ? (1 - p) / 0.25 : 1;
      if (sp.age >= sp.dur) {
        this.releaseRibbon(sp.rib);
        sp.active = false;
      }
    }
  }

  private stepRibbons(): void {
    let any = false;
    const W = KF.segs;
    const P = this.ribPos.array as Float32Array;
    const A = this.ribAttr.array as Float32Array;
    for (let r = 0; r < KF.ribbons; r++) {
      const v0 = r * W * 2;
      if (!this.ribActive[r]) {
        // thu về suy biến (một lần: kiểm bằng cờ opacity đã 0)
        if (this.ribOpacity[r] !== -1) {
          for (let k = 0; k < W * 2; k++) {
            P[(v0 + k) * 3] = 0;
            P[(v0 + k) * 3 + 1] = -1000;
            P[(v0 + k) * 3 + 2] = 0;
            A[(v0 + k) * 4] = 0;
          }
          this.ribOpacity[r] = -1;
          this.ribPos.needsUpdate = true;
          this.ribAttr.needsUpdate = true;
        }
        continue;
      }
      any = true;
      const o = r * W * 3;
      const pts = this.ribPts;
      for (let i = 0; i < W; i++) {
        const ax = pts[o + i * 3]!;
        const ay = pts[o + i * 3 + 1]!;
        const az = pts[o + i * 3 + 2]!;
        if (i === 0) _d.set(ax - pts[o + 3]!, ay - pts[o + 4]!, az - pts[o + 5]!);
        else if (i === W - 1) _d.set(pts[o + (i - 1) * 3]! - ax, pts[o + (i - 1) * 3 + 1]! - ay, pts[o + (i - 1) * 3 + 2]! - az);
        else _d.set(pts[o + (i - 1) * 3]! - pts[o + (i + 1) * 3]!, pts[o + (i - 1) * 3 + 1]! - pts[o + (i + 1) * 3 + 1]!, pts[o + (i - 1) * 3 + 2]! - pts[o + (i + 1) * 3 + 2]!);
        if (_d.lengthSq() < 1e-6) _d.set(0, 1, 0);
        else _d.normalize();
        _toCam.set(this.cam.x - ax, this.cam.y - ay, this.cam.z - az).normalize();
        _side.crossVectors(_d, _toCam);
        if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0);
        else _side.normalize();
        const t = i / (W - 1);
        const w = this.ribWidth[r]! * Math.sin(Math.pow(1 - t, 0.7) * Math.PI * 0.85 + 0.15) * (1 - t * 0.65);
        const v = (v0 + i * 2) * 3;
        P[v] = ax + _side.x * w;
        P[v + 1] = ay + _side.y * w;
        P[v + 2] = az + _side.z * w;
        P[v + 3] = ax - _side.x * w;
        P[v + 4] = ay - _side.y * w;
        P[v + 5] = az - _side.z * w;
        const a = (v0 + i * 2) * 4;
        const op = this.ribOpacity[r]!;
        A[a] = op;
        A[a + 1] = this.ribSwap[r]!;
        A[a + 4] = op;
        A[a + 5] = this.ribSwap[r]!;
      }
    }
    if (any) {
      this.ribPos.needsUpdate = true;
      this.ribAttr.needsUpdate = true;
    }
    this.ribbonMesh.visible = any || this.warm > 0;
  }

  private stepRings(dt: number): void {
    if (this.rgHi === 0) {
      if (this.ringInst.n) this.ringInst.sync(0);
      return;
    }
    let hi = 0;
    for (let i = 0; i < this.rgHi; i++) {
      if (!this.rgLive[i]) {
        this.ringInst.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const age = this.rgAge[i]! + dt;
      this.rgAge[i] = age;
      if (age >= this.rgMax[i]!) {
        this.rgLive[i] = 0;
        this.ringInst.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const p = age / this.rgMax[i]!;
      const sc = easeOut3(p) * this.rgScale[i]!;
      _m.compose(_p.set(this.rgPos[i * 3]!, this.rgPos[i * 3 + 1]!, this.rgPos[i * 3 + 2]!), _q.identity(), _s.set(sc, 1, sc));
      this.ringInst.mesh.setMatrixAt(i, _m);
      RG_A.setXYZW(i, p, this.rgSeed[i]!, 0, 0);
      hi = i + 1;
    }
    this.rgHi = hi;
    this.ringInst.sync(hi);
  }

  private stepSparks(dt: number): void {
    if (this.spHi === 0) {
      if (this.sparkInst.n) this.sparkInst.sync(0);
      return;
    }
    const S = this.sp;
    let hi = 0;
    for (let i = 0; i < this.spHi; i++) {
      if (!this.spLive[i]) {
        this.sparkInst.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const o = i * 10;
      const age = S[o + 6]! + dt;
      S[o + 6] = age;
      const life = S[o + 7]!;
      if (age >= life) {
        this.spLive[i] = 0;
        this.sparkInst.mesh.setMatrixAt(i, ZERO);
        continue;
      }
      const vy = S[o + 4]! + S[o + 8]! * dt;
      const x = S[o]! + S[o + 3]! * dt;
      let y = S[o + 1]! + vy * dt;
      const z = S[o + 2]! + S[o + 5]! * dt;
      const gy = this.floorY;
      S[o + 4] = y < gy ? vy * -0.35 : vy;
      if (y < gy) y = gy;
      S[o] = x;
      S[o + 1] = y;
      S[o + 2] = z;
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(age * 5, age * 3, 0)), _s.setScalar(Math.max(0.001, S[o + 9]! * (1 - age / life))));
      this.sparkInst.mesh.setMatrixAt(i, _m);
      hi = i + 1;
    }
    this.spHi = hi;
    this.sparkInst.sync(hi);
  }

  /** Mặt đất cho tia lửa nảy (đặt theo vùng chiêu). */
  floorY = 0;
  /** Nhịp đánh thường (đếm phía hiển thị khi không biết nhịp thật): 0,1,2 lặp. */
  comboStep = 0;

  // ======== vật trang trí bền (khe deco của kiếm) ========
  /** Đặt một thanh kiếm trang trí (Kiếm Ý, Ngự Kiếm Trận, Kiếm Đan...) ở khe `slot` (0..deco-1): vị trí, hướng nhìn, cỡ, màu phụ, độ sáng. */
  decoSword(slot: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, scale: number, secondary: boolean, glow: number, reveal = 2): void {
    const i = KF.swords + slot;
    _m.compose(_p.set(x, y, z), _q.set(qx, qy, qz, qw), _s.setScalar(scale));
    this.swordInst.mesh.setMatrixAt(i, _m);
    SW_A.setXYZW(i, secondary ? 1 : 0, glow, 0, reveal);
    this.decoUsed[slot] = 1;
    if (slot + 1 > this.decoHi) this.decoHi = slot + 1;
  }
  /** Cấp một khe kiếm trang trí còn trống (đánh dấu đã dùng); -1 nếu hết. Mỗi người ra chiêu giữ khe riêng (Luận Đạo: hai Kiếm tu cùng lúc). */
  decoAcquire(): number {
    const i = this.decoUsed.indexOf(0);
    if (i < 0) return -1;
    this.decoUsed[i] = 1;
    if (i + 1 > this.decoHi) this.decoHi = i + 1;
    return i;
  }
  /** Xóa một khe kiếm trang trí. */
  decoSlotClear(slot: number): void {
    this.swordInst.mesh.setMatrixAt(KF.swords + slot, ZERO);
    this.decoUsed[slot] = 0;
    let hi = 0;
    for (let i = 0; i < KF.deco; i++) if (this.decoUsed[i]) hi = i + 1;
    this.decoHi = hi;
  }
  decoClear(): void {
    for (let s = 0; s < this.decoHi; s++) this.swordInst.mesh.setMatrixAt(KF.swords + s, ZERO);
    this.decoHi = 0;
    this.decoUsed.fill(0);
  }

  /** Bỏ mọi hiệu ứng đang chạy (đổi room). */
  clear(): void {
    for (const s of this.sw) {
      s.active = false;
      s.ribbon = -1;
    }
    this.ribActive.fill(0);
    this.rgLive.fill(0);
    this.spLive.fill(0);
    for (const sp of this.spirals) sp.active = false;
    for (const j of this.jobs) j.active = false;
    this.followActor.fill(null);
    for (const l of this.later) l.fn = null;
    for (const t of this.tickers) {
      t.fn = null;
      t.onEnd = null;
    }
    this.slotUsed.array.fill(0);
    this.slotUsed.slash.fill(0);
    this.slotUsed.plane.fill(0);
    this.slotUsed.giant.fill(0);
    this.giantHit.fill(null);
    for (let i = 0; i < KF.swords; i++) {
      this.swordInst.mesh.setMatrixAt(i, ZERO);
      this.trailInst.mesh.setMatrixAt(i, ZERO);
    }
    this.decoClear();
    this.rgHi = 0;
    this.spHi = 0;
    this.stepRibbons();
    this.syncAll(0);
    this.ribbonMesh.visible = false;
    this.vk?.stop();
    this.mn?.stop();
    this.tt?.stop();
    this.kq?.clear();
    this.ht?.clear();
    this.lk?.clear();
    this.tk?.clear();
  }

  /** Số instance đang vẽ (đo đạc/kiểm thử). */
  stats(): { swords: number; trails: number; ribbons: number; rings: number; sparks: number; arrays: number; slashes: number; planes: number; giants: number; draws: number } {
    const ins = [this.swordInst, this.trailInst, this.ringInst, this.sparkInst, this.arrayInst, this.slashInst, this.planeInst, this.giantInst, this.beamInst, this.darkInst];
    const ribbons = this.ribActive.reduce((a, b) => a + b, 0);
    return {
      swords: this.swordInst.n,
      trails: this.trailInst.n,
      ribbons,
      rings: this.ringInst.n,
      sparks: this.sparkInst.n,
      arrays: this.arrayInst.n,
      slashes: this.slashInst.n,
      planes: this.planeInst.n,
      giants: this.giantInst.n,
      draws: ins.filter((s) => s.mesh.visible).length + (this.ribbonMesh.visible ? 1 : 0) + (this.vk?.draws() ?? 0) + (this.mn?.draws() ?? 0) + (this.tt?.draws() ?? 0) + (this.kq?.draws() ?? 0) + (this.ht?.draws() ?? 0) + (this.lk?.draws() ?? 0) + (this.tk?.draws() ?? 0),
    };
  }
}

let inst: KiemFx | null = null;
/** Singleton lười: chỉ dựng khi bản VFX Kiếm tu bật và chiêu được gọi/ấm lần đầu. */
export function kiemFx(): KiemFx {
  return (inst ??= new KiemFx());
}
export function kiemFxIfAny(): KiemFx | null {
  return inst;
}
export { groundAt };
