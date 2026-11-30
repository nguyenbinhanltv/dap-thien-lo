// Thủy Mặc — "thú khói mực" (mặc định của style thuymac): tô quái bằng thang mực thay cho màu tả thực của skin Tripo, không thêm draw call.
//   T1 gradient-map: độ sáng sau chiếu sáng → 4 bậc (mực, xám lục, loang, giấy), mép bậc rung theo nhiễu (nét cọ khô), một sắc nhấn nhạt theo hệ ngũ hành;
//      chân/thân dưới tan thành loang (nhiễu + dither, cắt alpha, không trong suốt thật nên không sắp xếp lại).
//   T2 viền: vỏ viền dày mảnh biến thiên theo nhiễu và đứt quãng (chỉ khi viền màu mực thường; viền trạng thái yếu/vỡ/pha giữ nguyên để đọc).
//   T3 hạng: thường = mực xám; tinh anh = đường kim tuyến mảnh ở rìa; Ải Chủ = bóng mực đậm + loang.
//   T4 vào/chết: xuất hiện = mực loang tụ từ chân lên; chết = tan giấy từ đỉnh xuống, rìa mực đậm + kim tuyến (`paperErode`).
// Tham số theo vật nằm ở `root.userData.tmInk` (`TmInkState`, game/entities đặt mỗi khung); shader đọc ngược cây cha nên vật liệu dùng chung vẫn có giá trị riêng.
import { diffuseColor, float, luminance, mix, normalView, output, positionLocal, positionViewDirection, positionWorld, normalWorld, screenCoordinate, smoothstep, step, time, uniform, uv, vec2, vec3, vec4, normalLocal } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { vnoise } from '../../vfx/common';
import { THUYMAC } from './env';

export type TmRank = 'normal' | 'elite' | 'boss';

/** Trạng thái ink theo vật (đặt ở `root.userData.tmInk`): ngưỡng tan 0..1,1 (0 = nguyên vẹn), cao đáy chân (m thế giới), chiều cao thân (m). */
export interface TmInkState {
  d: number;
  y: number;
  h: number;
  /** Tuổi (s) từ lúc dựng: dùng cho hiệu ứng vào. */
  age: number;
  /** 1 = Ải Chủ: viền hóa khói mực bốc nhẹ (dày mỏng chuyển động, rách). */
  smoke?: number;
}

/** Sắc nhấn nhạt theo hệ ngũ hành: không đỏ/cam (HPL2); hỏa = nâu đất xám. Bảo hòa cuối ≈ TM_INK_SAT. */
export const TM_ELEM_ACCENT: Readonly<Record<string, string>> = {
  kim: '#9A9168',
  moc: '#6E8266',
  thuy: '#5F7C86',
  hoa: '#8C7660',
  tho: '#8F8468',
};
export const TM_ACCENT_DEFAULT = THUYMAC.verdigris;
/** Tỉ lệ giữ sắc nhấn trên thang xám (0 = xám thuần). */
export const TM_INK_SAT = 0.38;
/** Biên bậc trên thang 0..1 (mực | xám lục | loang | giấy) và độ mềm. */
export const TM_INK_EDGES = [0.3, 0.5, 0.66] as const;
/** Ánh xạ độ sáng (sau gamma ≈ 0,45) → thang mực: [LO, HI] kéo giãn, rồi nhân GAIN (<1) để thân trên giấy sáng luôn tối hơn nền; giấy chỉ ở điểm sáng nhất. */
export const TM_INK_LO = 0.16;
export const TM_INK_HI = 1.0;
export const TM_INK_GAIN = 0.98;
export const TM_INK_SOFT = 0.05;
/**
 * Hình khối theo ÁNH SÁNG (không theo màu lông): tỉ lệ sáng/màu gốc trong [LO, HI] → 0..1, rồi kéo độ sáng về phía giấy tối đa GAIN lần phần còn thiếu.
 * Không có nó thì quái lông tối (sói, quạ) rơi hết vào bậc mực thành một mảng đen đặc; có nó thì mặt đón sáng lên bậc xám lục/loang, mặt khuất vẫn là mực.
 */
export const TM_FORM_LO = 0.7;
export const TM_FORM_HI = 1.25;
export const TM_FORM_GAIN = 0.52;
/** Hình khối theo hướng mặt: pháp tuyến thế giới y trong [0], [1] → 0..1, nhân [2] (trần, thấp hơn 1 để mặt trên không sáng bằng mặt đón nắng thật). */
export const TM_FORM_TOP = [0.25, 0.85, 0.8] as const;
/** Mực đậm hơn cho Ải Chủ (trừ vào thang sáng). */
export const TM_RANK_SHIFT: Readonly<Record<TmRank, number>> = { normal: 0, elite: 0.02, boss: 0.12 };

export function tmAccentOf(elem: string | undefined): string {
  return (elem && TM_ELEM_ACCENT[elem]) || TM_ACCENT_DEFAULT;
}

/** Hạng quái từ định nghĩa. */
export function tmRankOf(def: { boss?: boolean; elite?: boolean }): TmRank {
  return def.boss ? 'boss' : def.elite ? 'elite' : 'normal';
}

/** Ngưỡng tan đầy đủ (lớn hơn mọi giá trị nhiễu hợp lệ). */
export const TM_DISSOLVE_MAX = 1.1;
/** Vào: mực tụ trong ngần này giây. Chết: chờ rồi tan trong ngần này giây (thân nằm tối đa `CORPSE_SEC` = 1,3 s ở sân khấu idle). */
export const TM_SPAWN_SEC = 0.9;
export const TM_DEATH_WAIT = 0.12;
export const TM_DEATH_SEC = 1.0;

const sat01 = (x: number): number => Math.min(1, Math.max(0, x));

/** Ngưỡng tan của một quái: sống = giảm từ MAX về 0 trong `TM_SPAWN_SEC` đầu; chết = tăng 0 → MAX. `deadFor` undefined khi mô hình dựng sẵn ở trạng thái chết. */
export function tmDissolveOf(age: number, dead: boolean, deadFor: number | undefined): number {
  if (dead) return TM_DISSOLVE_MAX * sat01(((deadFor ?? 99) - TM_DEATH_WAIT) / TM_DEATH_SEC);
  return TM_DISSOLVE_MAX * (1 - sat01(age / TM_SPAWN_SEC));
}

/** Bậc mực 0..3 của độ sáng `t` (sau nhiễu), cùng công thức shader. */
export function tmInkBand(t: number): number {
  const s = (e: number): number => {
    const x = sat01((t - (e - TM_INK_SOFT)) / (2 * TM_INK_SOFT));
    return x * x * (3 - 2 * x);
  };
  return s(TM_INK_EDGES[0]) + s(TM_INK_EDGES[1]) + s(TM_INK_EDGES[2]);
}

/** Độ sáng trên thang mực (0..1, trước nhiễu và dịch hạng) từ độ sáng texture `tex` và hình khối theo ánh sáng `form` (0..1): cùng công thức shader. */
export function tmInkTone(tex: number, form: number): number {
  const t0 = tex + (1 - tex) * sat01(form) * TM_FORM_GAIN;
  const x = sat01((t0 - 0.12) / 0.76);
  return x * x * (3 - 2 * x);
}

// ---------- shader ----------
type N = any;
const col = (hex: string): THREE.Color => new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
const v3 = (c: THREE.Color): N => vec3(c.r, c.g, c.b);
const INK_C = v3(col(THUYMAC.ink));
const MID_C = v3(col(THUYMAC.verdigris));
const WASH_C = v3(col(THUYMAC.wash));
// Giấy hơi tối hơn nền (0,94) để mảng sáng nhất của thân vẫn tách khỏi giấy.
const PAPER_C = v3(col(THUYMAC.paper).multiplyScalar(0.94));
const GOLD_C = v3(col(THUYMAC.gold));

function findInk(o: THREE.Object3D | null | undefined): TmInkState | undefined {
  for (let i = 0; o && i < 10; i++, o = o.parent) {
    const s = o.userData.tmInk as TmInkState | undefined;
    if (s) return s;
  }
  return undefined;
}

/** Tham số theo vật cho shader. Mặc định (không tìm thấy) = nguyên vẹn, đáy 0, cao 1,5 m. */
export const tmInkU = {
  d: uniform(0).onObjectUpdate(({ object }) => findInk(object)?.d ?? 0),
  y: uniform(0).onObjectUpdate(({ object }) => findInk(object)?.y ?? 0),
  h: uniform(1.5).onObjectUpdate(({ object }) => findInk(object)?.h ?? 1.5),
  smoke: uniform(0).onObjectUpdate(({ object }) => findInk(object)?.smoke ?? 0),
};

/** Nhiễu sợi 0..~0,95 theo UV (ổn định trên thân, không bơi khi quái đi). */
const fibre = (u: N): N => vnoise(u.mul(9)).mul(0.55).add(vnoise(u.mul(37)).mul(0.4));

/**
 * Còn "mực" hay đã tan: gộp (a) chân tan thành loang (20% dưới thân, theo nhiễu) và (b) ngưỡng tan của vào/chết (từ đỉnh xuống).
 * Trả `{ alive 0|1, edge 0..1 (rìa tan, 1 sát ngưỡng), gold 0..1, foot 0..1 (1 = nguyên màu, 0 = loang chân) }`.
 */
function inkAlive(u: N): { alive: N; edge: N; gold: N; foot: N; dis: N; footAlive: N } {
  const hgt = tmInkU.h.max(0.2);
  const hf = positionWorld.y.sub(tmInkU.y).div(hgt);
  // Thân dưới/đuôi tan thành khói: vùng tan cao 60% thân, ngưỡng theo nhiễu kéo dọc (vệt cọ khô), càng thấp càng thưa.
  const foot = hf.div(0.6).clamp(0, 1);
  const streak = vnoise(vec2(u.x.mul(26), u.y.mul(3.5)).add(vnoise(u.mul(4)).mul(2)));
  const footAlive = step(streak.mul(0.95), foot.pow(0.85));
  const n = fibre(u).mul(0.55).add(float(1).sub(hf.clamp(0, 1)).mul(0.45));
  const d = tmInkU.d;
  const alive = smoothstep(d.sub(0.06), d, n);
  const gold = alive.mul(float(1).sub(smoothstep(d, d.add(0.06), n))).mul(step(0.001, d));
  const edge = float(1).sub(smoothstep(d, d.add(0.14), n)).mul(step(0.001, d));
  return { alive: step(0.5, alive).mul(footAlive), edge, gold, foot, dis: step(0.5, alive), footAlive };
}

/**
 * Gắn thang mực lên vật liệu quái đã có (thay `toonBandsThuymac`). Giữ texture/ánh sáng PBR của skin làm ĐỘ SÁNG, bỏ màu.
 * Cần cắt alpha: đặt `alphaTest`.
 */
export function toonBandsInk(m: THREE.MeshStandardNodeMaterial, opts: { elem?: string; rank?: TmRank } = {}): THREE.MeshStandardNodeMaterial {
  const rank = opts.rank ?? 'normal';
  const accent = col(tmAccentOf(opts.elem));
  const accLum = Math.max(0.05, accent.r * 0.2126 + accent.g * 0.7152 + accent.b * 0.0722);
  const accNorm = vec3(Math.min(1.4, accent.r / accLum), Math.min(1.4, accent.g / accLum), Math.min(1.4, accent.b / accLum));
  const u = uv();
  const lit = output.rgb;
  // sRGB gần đúng, kéo dải: texture sói tối nên đẩy sáng nhẹ để có đủ bậc giữa.
  const tex = luminance(lit).max(0).pow(0.45).sub(TM_INK_LO).div(TM_INK_HI - TM_INK_LO).clamp(0, 1).mul(TM_INK_GAIN);
  const ratio = smoothstep(TM_FORM_LO, TM_FORM_HI, luminance(lit).div(luminance(diffuseColor.rgb).max(0.02)));
  // Vật liệu ít phản ứng sáng (kim loại/nhám thấp) cho tỉ lệ thấp ở mọi mặt: thêm thành phần "mặt hướng lên" (ánh sáng tranh mực quy ước từ trên xuống), độc lập vật liệu.
  const top = smoothstep(TM_FORM_TOP[0], TM_FORM_TOP[1], normalWorld.y).mul(TM_FORM_TOP[2]);
  const form = ratio.max(top);
  const t0 = tex.add(float(1).sub(tex).mul(form).mul(TM_FORM_GAIN));
  const brush = vnoise(u.mul(18)).mul(0.6).add(vnoise(u.mul(53)).mul(0.4));
  const grain = vnoise(screenCoordinate.xy.mul(0.9));
  const t1 = smoothstep(0.12, 0.88, t0); // đường cong S: đẩy tối về mực, sáng về giấy, ít trung gian
  const t = t1.add(brush.sub(0.5).mul(0.2)).add(grain.sub(0.5).mul(0.05)).sub(TM_RANK_SHIFT[rank]);
  const s1 = smoothstep(TM_INK_EDGES[0] - TM_INK_SOFT, TM_INK_EDGES[0] + TM_INK_SOFT, t);
  const s2 = smoothstep(TM_INK_EDGES[1] - TM_INK_SOFT, TM_INK_EDGES[1] + TM_INK_SOFT, t);
  const s3 = smoothstep(TM_INK_EDGES[2] - TM_INK_SOFT, TM_INK_EDGES[2] + TM_INK_SOFT, t);
  let c: N = mix(mix(mix(INK_C, mix(INK_C, MID_C, 0.4), s1), WASH_C, s2), PAPER_C, s3);
  const gray = luminance(c);
  c = mix(c, gray.mul(accNorm), TM_INK_SAT);
  if (rank === 'boss') {
    // Loang đậm: nhiễu thấp tần phủ mực lên các bậc tối/giữa.
    const low = smoothstep(0.35, 0.8, vnoise(u.mul(3.5)));
    c = mix(c, INK_C, low.mul(float(1).sub(s3)).mul(0.45));
  }
  if (rank === 'boss') {
    // Điểm nhấn kim tuyến lấp lánh trên chỗ sáng (không đỏ): hạt thưa theo nhiễu mịn.
    const fleck = step(0.9, vnoise(u.mul(46))).mul(smoothstep(0.45, 0.7, t));
    c = mix(c, GOLD_C, fleck.mul(0.85));
  }
  if (rank === 'elite') {
    // Đường kim tuyến mảnh sát rìa hình bóng.
    const fres = float(1).sub(normalView.dot(positionViewDirection).clamp(0, 1));
    const line = smoothstep(0.6, 0.7, fres).mul(float(1).sub(smoothstep(0.78, 0.9, fres)));
    c = mix(c, GOLD_C, line.mul(0.85));
  }
  const a = inkAlive(u);
  // Chân tan thành loang; rìa đang tan sẫm mực + đường kim tuyến mảnh.
  c = mix(mix(WASH_C, INK_C, 0.25), c, smoothstep(0.0, 0.75, a.foot));
  c = mix(c, INK_C, a.edge.mul(0.85));
  c = mix(c, GOLD_C, a.gold.mul(0.6));
  m.outputNode = vec4(c, output.a);
  m.opacityNode = a.alive;
  m.alphaTest = 0.5;
  return m;
}

/**
 * Vỏ viền mực của pilot: bề dày biến thiên (nét cọ), đứt quãng ở viền mực thường, cùng tan/chân tan với thân. Cùng quy ước vật liệu với `createInkHullMaterial`
 * (mặt sau, không đèn, tham số theo vật ở `userData.ink`).
 */
export function createInkHullMaterialTm(inkW: N, inkColor: N): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.BackSide, fog: false });
  m.lights = false;
  const u = uv();
  const wv = mix(float(0.2), float(2.2), smoothstep(0.25, 0.75, vnoise(u.mul(5))));
  // Ải Chủ: khói mực — viền phồng dày mỏng theo nhiễu trôi theo thời gian, rách thành sợi (cùng một draw call).
  const drift = vnoise(u.mul(5).add(vec2(time.mul(0.15), time.mul(-0.45))));
  const puff = float(1).add(tmInkU.smoke.mul(drift).mul(5.5));
  m.positionNode = positionLocal.add(normalLocal.mul(inkW.mul(wv).mul(puff)));
  m.colorNode = inkColor;
  m.emissiveNode = vec3(0, 0, 0);
  // Chỉ viền mực thường (tối) mới đứt; viền trạng thái (vàng/lam/đỏ thẫm) và Phân Ảnh (xám sáng) giữ liền để đọc.
  const normalInk = step(luminance(inkColor), 0.06);
  const keep = float(1).sub(normalInk.mul(step(vnoise(u.mul(17).add(vec2(3.7, 1.3))), 0.27)));
  const wisp = float(1).sub(tmInkU.smoke.mul(step(vnoise(u.mul(13).add(vec2(time.mul(0.3), 0))), 0.38)));
  // Phần thân dưới đã tan: viền còn lại vài sợi khói mực treo lơ lửng, trôi chậm (sợi dọc theo nhiễu kéo dài).
  const a = inkAlive(u);
  const strands = step(0.62, vnoise(vec2(u.x.mul(40), u.y.mul(2.5).sub(time.mul(0.3))))).mul(float(1).sub(a.foot));
  m.opacityNode = keep.mul(wisp).mul(a.dis).mul(a.footAlive.max(strands));
  m.alphaTest = 0.5;
  return m;
}
