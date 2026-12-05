// Phép đo FX theo thời gian của Diễn Võ Trường (DV2-3c, mô-đun Chiêu): phần THUẦN (không three, không DOM) để UI/Kiểm toàn bộ/test import được.
// Bộ đọc điểm ảnh ở fxMeter.ts; bàn thử dùng ở fxbench.ts.
//   - Độ chói: % điểm ảnh của vùng đo có luma ≥ 235 và ≥ 250 (luma Rec.709 trên giá trị sRGB 8 bit của khung đã vẽ: 0,2126 R + 0,7152 G + 0,0722 B,
//     đúng định nghĩa harness polish #C79/#C80 `loidinh.mjs`, chỉ khác nguồn: canvas thay ảnh chụp trang).
//   - Pool `KF` (render/vfx/kiemFx.ts): ô `KF.planes` bận, job bận, số lần xin chỗ bị từ chối (`drops` planes + jobs + hẹn giờ).
//   - Draw call + tam giác của khung (cảnh + FX), đỉnh trong lúc chiêu chạy, kèm mốc trước khi phát để thấy phần của FX.
//   - Cấp phát mỗi khung: KHÔNG đo (xem handbook: `performance.memory` chỉ có ở Chromium, lượng tử hóa thô và lẫn GC, không tin cậy cho số "mỗi khung").
import { stats, type Stats } from './probe';

/** Ngưỡng luma (0–255) của điểm "nóng" và điểm "cháy trắng" (như #C80). */
export const LUMA_HOT = 235;
export const LUMA_WHITE = 250;

/**
 * Ngưỡng cờ (% điểm ảnh của vùng đo, đỉnh trong lần phát). ≥ 250: mức 0,5 % mà #C80 nhắm (Lôi Đình Kiếm Ý 5 phong cách sáng 5,4 % → 0,44 %, "còn biên ~0,06
 * điểm % tới mức 0,5 %"): trên mức này là cháy trắng trên nền giấy (chuẩn HPL2 "đọc được trên nền sáng"). ≥ 235: chỉ cảnh báo khi trên 6 % (Ngân Long sau #C80
 * đỉnh 5,5 %, Thủy Mặc ~1 %), vượt nghĩa là mảng sáng rộng hơn mọi chiêu đã duyệt.
 */
export const GLARE_LIMIT = { white: 0.5, hot: 6 } as const;
/** Ngân sách draw call desktop (= `DV_BUDGET.drawCalls` của meters.ts, CLAUDE.md). */
export const FX_DRAW_BUDGET = 300;

export interface LumaCount {
  /** Số điểm ảnh đã đếm. */
  n: number;
  /** Số điểm luma ≥ 235 / ≥ 250. */
  hot: number;
  white: number;
  /** Tổng luma (để ra trung bình). */
  sum: number;
}

export const emptyCount = (): LumaCount => ({ n: 0, hot: 0, white: 0, sum: 0 });

/**
 * Đếm điểm chói trong một dãy RGBA 8 bit (ImageData.data). Ghi vào `out` (không cấp phát). Alpha bỏ qua (canvas game luôn đục).
 * `step` = bước theo điểm ảnh (1 = mọi điểm).
 */
export function lumaCount(data: ArrayLike<number>, out: LumaCount = emptyCount(), step = 1): LumaCount {
  let n = 0;
  let hot = 0;
  let white = 0;
  let sum = 0;
  const inc = Math.max(1, step | 0) * 4;
  for (let i = 0; i + 2 < data.length; i += inc) {
    const l = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    sum += l;
    if (l >= LUMA_HOT) {
      hot++;
      if (l >= LUMA_WHITE) white++;
    }
    n++;
  }
  out.n = n;
  out.hot = hot;
  out.white = white;
  out.sum = sum;
  return out;
}

/** Phần trăm (0–100) của `k` trên `n`; `n` = 0 → 0. */
export const pct = (k: number, n: number): number => (n > 0 ? (k * 100) / n : 0);

/** Một mẫu theo thời gian của lần đo. */
export interface FxSample {
  /** Giây kể từ lúc phát (đồng hồ phòng tập). */
  t: number;
  /** % điểm ≥ 235 / ≥ 250, luma trung bình (0–255). */
  l235: number;
  l250: number;
  mean: number;
  draw: number;
  tris: number;
  /** Ô `KF.planes` bận, job bận, số lần bỏ (cộng dồn từ đầu lần đo). */
  busy: number;
  jobs: number;
  drops: number;
}

/** Đỉnh của một lần đo. `draw0`/`tris0` = khung ngay trước khi phát (phần của FX = đỉnh − mốc). */
export interface FxPeak {
  l235: number;
  l250: number;
  /** Giây của mẫu chói nhất (theo ≥ 250, hòa thì ≥ 235). */
  at: number;
  mean: number;
  draw: number;
  tris: number;
  busy: number;
  jobs: number;
  drops: number;
  draw0: number;
  tris0: number;
  /**
   * Nền: % ≥ 235 / ≥ 250 của mẫu ĐẦU (khung lúc vừa phát, FX chưa ra: phần sáng sẵn của cảnh/khung). Sân Soi màu giấy sáng và khung tự canh của Lâm Thồn
   * đặt sẵn hàng chục % điểm ≥ 235 (FX của Lâm Thồn còn làm tối khung, nên "thấp nhất" không phải nền): cờ chói/nóng xét PHẦN FX THÊM = đỉnh − nền.
   */
  b235: number;
  b250: number;
}

/** Đường đọc điểm ảnh: `sync` = drawImage ngay sau khi vẽ (cùng tác vụ, WebGPU + WebGL2); `bitmap` = createImageBitmap bất đồng bộ (dự phòng); `none` = chưa đọc được. */
export type ReadPath = 'sync' | 'bitmap' | 'none';

export interface FxMeasure {
  samples: FxSample[];
  peak: FxPeak;
  path: ReadPath;
  /** ms trung bình mỗi lần đọc điểm ảnh (chép + đếm). */
  readMs: number;
  /** Vùng đo: ô sân (phần người dùng thấy) hay cả canvas; cỡ ảnh mẫu (điểm). */
  region: MeterRegion;
  w: number;
  h: number;
  /** Ảnh thu nhỏ (data URL JPEG) ở mẫu chói nhất; rỗng nếu không chụp. */
  thumb: string;
}

export type MeterRegion = 'cell' | 'full';

/** Đỉnh của dãy mẫu (thuần, test được). Không có mẫu → mọi số 0 (trừ mốc). */
export function peakOf(samples: readonly FxSample[], draw0 = 0, tris0 = 0): FxPeak {
  const p: FxPeak = { l235: 0, l250: 0, at: 0, mean: 0, draw: 0, tris: 0, busy: 0, jobs: 0, drops: 0, draw0, tris0, b235: samples[0]?.l235 ?? 0, b250: samples[0]?.l250 ?? 0 };
  let best = -1;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (best < 0 || s.l250 > samples[best]!.l250 || (s.l250 === samples[best]!.l250 && s.l235 > samples[best]!.l235)) best = i;
    p.l235 = Math.max(p.l235, s.l235);
    p.l250 = Math.max(p.l250, s.l250);
    p.draw = Math.max(p.draw, s.draw);
    p.tris = Math.max(p.tris, s.tris);
    p.busy = Math.max(p.busy, s.busy);
    p.jobs = Math.max(p.jobs, s.jobs);
    p.drops = Math.max(p.drops, s.drops);
  }
  if (best >= 0) {
    p.at = samples[best]!.t;
    p.mean = samples[best]!.mean;
  }
  return p;
}

/** Cờ của một lần đo: chói (≥ 250 FX thêm quá mức), nóng (≥ 235 FX thêm quá mức; "thêm" = đỉnh − nền), pool bị bỏ, draw vượt ngân sách, không đọc được điểm ảnh. */
export type FxFlag = 'glare' | 'hot' | 'drop' | 'draw' | 'noread';
export const FX_FLAGS: readonly FxFlag[] = ['glare', 'hot', 'drop', 'draw', 'noread'];

export function fxFlags(p: FxPeak, n: number): FxFlag[] {
  const out: FxFlag[] = [];
  if (!n) out.push('noread');
  if (p.l250 - p.b250 > GLARE_LIMIT.white) out.push('glare');
  if (p.l235 - p.b235 > GLARE_LIMIT.hot) out.push('hot');
  if (p.drops > 0) out.push('drop');
  if (p.draw > FX_DRAW_BUDGET) out.push('draw');
  return out;
}

/** Cờ nặng (bảng tô "hỏng"): chói, pool bị bỏ, vượt ngân sách draw, không đọc được. `hot` chỉ là cảnh báo. */
export const flagSevere = (f: FxFlag): boolean => f !== 'hot';

/** tb/p95/max của một trường theo dãy mẫu (chip của đồ thị). */
export function sampleStats(samples: readonly FxSample[], k: 'l235' | 'l250' | 'draw' | 'tris' | 'busy'): Stats {
  return stats(samples.map((s) => s[k]));
}

/** Số gọn cho %: 2 chữ số lẻ, dấu phẩy thập phân (bảng tiếng Việt). */
export const fmtPct = (v: number): string => `${v.toFixed(2).replace('.', ',')} %`;

/** Thu dãy mẫu về tối đa `n` điểm cho đồ thị: lấy max theo ô (giữ đỉnh), trả [t, giá trị]. */
export function curve(samples: readonly FxSample[], k: 'l235' | 'l250', n = 90): [number, number][] {
  const len = samples.length;
  if (len <= n) return samples.map((s) => [s.t, s[k]]);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * len) / n);
    const b = Math.max(a + 1, Math.floor(((i + 1) * len) / n));
    let m = -Infinity;
    let t = samples[a]!.t;
    for (let j = a; j < b; j++)
      if (samples[j]![k] > m) {
        m = samples[j]![k];
        t = samples[j]!.t;
      }
    out.push([t, m]);
  }
  return out;
}

// ---- kiểm khớp #C80 ----

/**
 * Kết quả polish #C80 (POLISH_LOG.md, commit b23bc9de, harness `polish/c80/tool/loidinh.mjs`, bản SAU): Lôi Đình Nhất Kiếm (`loi_dinh_nhat_kiem`) Kiếm Ý 5,
 * phong cách Ngân Long (`swordStyle=donghua`), chơi tay `?idle=mock&play=action&path=kiem_tu&level=60&stage=ai_nk_1&tier=1&style=thuymac&seed=7`, 1280×720,
 * bước tay 60 Hz, chụp các mốc 0,2 / 0,3 / 0,36 / 0,44 / 0,52 / 0,6 / 0,7 s sau khi phát; số là ĐỈNH qua các mốc (cả hai đỉnh ở 0,36 s).
 */
export const C80_REF = {
  skill: 'loi_dinh_nhat_kiem',
  kiemY: 5,
  style: 'donghua',
  offs: [0.2, 0.3, 0.36, 0.44, 0.52, 0.6, 0.7],
  webgpu: { l250: 0.439, l235: 5.54 },
  webgl2: { l250: 0.412, l235: 5.7 },
} as const;

/**
 * Sai số đo cho phép khi so với #C80 (điểm %): ≥ 250 ±0,1 và ≥ 235 ±0,8. Lần chạy lại cùng bản của #C80 lệch ~0,03 điểm (≥ 250) / ~0,2 (≥ 235) giữa các
 * lần chạy; chênh WebGPU/WebGL2 0,03 / 0,16; nguồn khác (canvas thay ảnh chụp trang có HUD DOM) thêm một ít.
 */
export const C80_TOL = { l250: 0.1, l235: 0.8 } as const;

export interface C80Check {
  renderer: 'webgpu' | 'webgl2';
  ref: { l250: number; l235: number };
  got: { l250: number; l235: number };
  d250: number;
  d235: number;
  ok: boolean;
}

export function c80Check(renderer: 'webgpu' | 'webgl2', got: { l250: number; l235: number }): C80Check {
  const ref = C80_REF[renderer];
  const d250 = got.l250 - ref.l250;
  const d235 = got.l235 - ref.l235;
  return { renderer, ref, got, d250, d235, ok: Math.abs(d250) <= C80_TOL.l250 && Math.abs(d235) <= C80_TOL.l235 };
}
