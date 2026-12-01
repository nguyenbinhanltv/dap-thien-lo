import palette from '../../../../assets/palette.json';

/**
 * Thông số ánh sáng, sương và chỉnh màu: đọc thẳng từ khối `grading` của assets/palette.json
 * (art bible v3, docs/art-bible.md mục 5). Chỉnh số ở JSON, không chép sang đây.
 */
export interface GradingPreset {
  sunColor: number;
  sunIntensity: number;
  sunElevationDeg: number;
  skyColor: number;
  skyIntensity: number;
  fogColor: number;
  fogDensity: number;
  /** Bề dày lớp sương dày (m, tính từ đáy thung lũng/mặt hồ) và hệ số nhân mật độ ở đáy lớp. */
  heightFogTop: number;
  heightFogBoost: number;
  shadowTint: number;
  highlightTint: number;
  splitBalance: number;
  blackLift: number;
  contrast: number;
  saturation: number;
  exposure: number;
  /** Mức nhuộm sắc ở vùng tối / vùng sáng (0..1) và độ ấm của sương hướng mặt trời. */
  shadowAmount?: number;
  highlightAmount?: number;
  fogScatter?: number;
  /**
   * Lớp sương xa kiểu thủy mặc (phối cảnh không khí): mật độ hàm mũ bậc một tính từ `fogHazeStart` mét trở ra.
   * Tầm gần (chiến đấu, chọn mục tiêu 40–60 m) không đổi; núi và rừng ở 200–600 m nhạt dần thành từng lớp.
   */
  fogHaze?: number;
  fogHazeStart?: number;
  /** Cường độ viền sáng (rim) của nhân vật: sắc nắng, yếu (art bible 5.3). 0 = tắt. */
  rim?: number;
}

export type GradingName =
  | 'dawn'
  | 'day'
  | 'ochre_dawn'
  | 'ochre'
  | 'cloud_dawn'
  | 'cloud'
  | 'tk_dawn'
  | 'tk'
  | 'tk_dusk'
  | 'kt'
  | 'pm'
  | 'kn'
  | 'tt'
  | 'xk'
  | 'dk'
  | 'kd'
  | 'lk_dawn'
  | 'lk_day'
  | 'lk_dusk'
  | 'dm_dawn'
  | 'dm_day'
  | 'dm_dusk'
  | 'vh_dawn'
  | 'vh_day'
  | 'vh_dusk'
  | 'ck_dawn'
  | 'ckr_dawn'
  | 'ck_day'
  | 'ckr_day'
  | 'ck_dusk'
  | 'ckr_dusk'
  | 'ash_dawn'
  | 'rift'
  | 'rift_pit'
  | 'bh_dawn'
  | 'bh_day'
  | 'bh_dusk'
  | 'bhr_dawn'
  | 'bhr_day'
  | 'bhr_dusk'
  | 'vda_dawn'
  | 'vda_day'
  | 'vda_dusk'
  | 'vdd_dawn'
  | 'vdd_day'
  | 'vdd_dusk';
type RawPreset = Record<keyof GradingPreset, string | number>;
const raw = palette.grading as unknown as {
  default: GradingName;
  presets: Record<GradingName, RawPreset>;
  bloom: { strength: number; radius: number; maxHdr: number };
  vignette: { amount: number; inner: number; outer: number };
  grain: { amount: number; dither: boolean };
  depthDesaturate: { start: number; end: number; amount: number };
};

function parse(p: RawPreset): GradingPreset {
  const out = {} as Record<string, number>;
  for (const [k, v] of Object.entries(p)) {
    if (k === 'label') continue;
    out[k] = typeof v === 'string' && v.startsWith('#') ? parseInt(v.slice(1), 16) : Number(v);
  }
  return out as unknown as GradingPreset;
}

export const GRADING: Record<GradingName, GradingPreset> = {
  dawn: parse(raw.presets.dawn),
  day: parse(raw.presets.day),
  ochre_dawn: parse(raw.presets.ochre_dawn),
  ochre: parse(raw.presets.ochre),
  cloud_dawn: parse(raw.presets.cloud_dawn),
  cloud: parse(raw.presets.cloud),
  tk_dawn: parse(raw.presets.tk_dawn),
  tk: parse(raw.presets.tk),
  tk_dusk: parse(raw.presets.tk_dusk),
  kt: parse(raw.presets.kt),
  pm: parse(raw.presets.pm),
  kn: parse(raw.presets.kn),
  tt: parse(raw.presets.tt),
  xk: parse(raw.presets.xk),
  dk: parse(raw.presets.dk),
  kd: parse(raw.presets.kd),
  lk_dawn: parse(raw.presets.lk_dawn),
  lk_day: parse(raw.presets.lk_day),
  lk_dusk: parse(raw.presets.lk_dusk),
  dm_dawn: parse(raw.presets.dm_dawn),
  dm_day: parse(raw.presets.dm_day),
  dm_dusk: parse(raw.presets.dm_dusk),
  vh_dawn: parse(raw.presets.vh_dawn),
  vh_day: parse(raw.presets.vh_day),
  vh_dusk: parse(raw.presets.vh_dusk),
  ck_dawn: parse(raw.presets.ck_dawn),
  ckr_dawn: parse(raw.presets.ckr_dawn),
  ck_day: parse(raw.presets.ck_day),
  ckr_day: parse(raw.presets.ckr_day),
  ck_dusk: parse(raw.presets.ck_dusk),
  ckr_dusk: parse(raw.presets.ckr_dusk),
  ash_dawn: parse(raw.presets.ash_dawn),
  rift: parse(raw.presets.rift),
  rift_pit: parse(raw.presets.rift_pit),
  bh_dawn: parse(raw.presets.bh_dawn),
  bh_day: parse(raw.presets.bh_day),
  bh_dusk: parse(raw.presets.bh_dusk),
  bhr_dawn: parse(raw.presets.bhr_dawn),
  bhr_day: parse(raw.presets.bhr_day),
  bhr_dusk: parse(raw.presets.bhr_dusk),
  vda_dawn: parse(raw.presets.vda_dawn),
  vda_day: parse(raw.presets.vda_day),
  vda_dusk: parse(raw.presets.vda_dusk),
  vdd_dawn: parse(raw.presets.vdd_dawn),
  vdd_day: parse(raw.presets.vdd_day),
  vdd_dusk: parse(raw.presets.vdd_dusk),
};

export const GRADING_DEFAULT: GradingName = raw.default;
export const BLOOM = raw.bloom;
export const VIGNETTE = raw.vignette;
export const GRAIN = raw.grain;
export const DEPTH_DESATURATE = raw.depthDesaturate;

export const mixHex = (a: number, b: number, t: number): number => {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Trộn hai preset theo `t` 0..1 (số: nội suy tuyến tính; màu: nội suy từng kênh). Mood Bắc Hoang đổi dần quanh Khích Giai (DV-3I). */
export function mixPreset(a: GradingPreset, b: GradingPreset, t: number): GradingPreset {
  const out: Record<string, number> = {};
  const A = a as unknown as Record<string, number>;
  const B = b as unknown as Record<string, number>;
  for (const k of Object.keys(A)) {
    const va = A[k]!;
    const vb = B[k] ?? va;
    // Giá trị >= 0x100 và là màu (khóa kết thúc bằng Color/Tint/Lift hoặc sunColor/skyColor/fogColor) nội suy theo kênh.
    const isColor = /Color$|Tint$|Lift$/.test(k);
    out[k] = isColor ? mixHex(va, vb, t) : va + (vb - va) * t;
  }
  return out as unknown as GradingPreset;
}
