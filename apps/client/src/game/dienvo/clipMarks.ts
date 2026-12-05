// Mốc của clip cho trình phát clip nhiều model (DV2-2a): khung TRÚNG lấy từ dữ liệu thật (`hitAt` của tripoV4Clips.json, sinh bởi
// tools/asset-pipeline/src/chr-v4.ts), khung CHẠM ĐẤT SUY từ chuyển động xương bàn chân (độ cao hạ về sát mức thấp nhất và vận tốc dọc về ~0),
// vì dữ liệu clip chỉ có số bước (`steps`), không có mốc. Kèm phép tính thời gian hòa hai clip. Logic thuần, test được không cần GPU.

export type MarkKind = 'hit' | 'foot';
/** Nguồn mốc: `data` = dữ liệu clip; `infer` = suy từ xương (ghi rõ trên UI). */
export type MarkSrc = 'data' | 'infer';
export interface ClipMark {
  kind: MarkKind;
  /** Giây tính từ đầu clip. */
  t: number;
  src: MarkSrc;
  /** Chân của mốc chạm đất. */
  side?: 'L' | 'R';
}

/** Nhịp lấy mẫu khi suy mốc chạm đất (khung/giây). */
export const FOOT_FPS = 30;
/** Biên độ nhấc chân tối thiểu (tỉ lệ độ cao hông lúc đầu clip) để coi clip có bước chân; nhỏ hơn là đứng/vung tay, không có mốc. */
export const FOOT_LIFT_MIN = 0.06;
/** Ngưỡng vùng chạm đất / vùng nhấc (tỉ lệ biên độ, có trễ để không đếm rung nhỏ hai lần). */
export const FOOT_LO = 0.22;
export const FOOT_HI = 0.45;
/** Vận tốc dọc coi là ~0 (tỉ lệ biên độ mỗi khung): mốc chạm đất là khung đầu tiên chân thôi hạ xuống. */
export const FOOT_STILL = 0.03;

/**
 * Mốc từ dữ liệu clip (`hitAt` trong khoảng độ dài clip): một số (clip nhân vật v4) hoặc nhiều số (quái: mỗi đòn lớn dùng clip này một mốc chạm,
 * DV2-4a); trùng thì gộp, xếp theo thời gian.
 */
export function dataMarks(meta: { hitAt?: number | readonly number[] } | undefined, dur: number): ClipMark[] {
  const h = meta?.hitAt;
  const ts = h === undefined ? [] : typeof h === 'number' ? [h] : [...h];
  return [...new Set(ts)]
    .filter((x) => x >= 0 && x <= dur + 1e-6)
    .sort((a, b) => a - b)
    .map((t) => ({ kind: 'hit', t, src: 'data' }));
}

/**
 * Mốc chạm đất của MỘT bàn chân từ chuỗi độ cao `ys` lấy mẫu đều `dt` giây (hệ của rig, đơn vị bất kỳ), `scale` = độ cao hông cùng đơn vị.
 * Chân vào vùng thấp (≤ min + FOOT_LO·biên độ) sau khi đã nhấc (> FOOT_HI) là một lần chạm; mốc dời tới khung đầu tiên vận tốc dọc về ~0.
 * Clip lặp: trạng thái đầu lấy theo cuối clip (vòng kín), nên lần chạm ngay đầu vòng cũng được đếm.
 */
export function footContacts(ys: readonly number[], dt: number, o: { loop: boolean; scale: number }): number[] {
  const n = ys.length;
  if (n < 3 || !(dt > 0)) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const y of ys) {
    if (y < min) min = y;
    if (y > max) max = y;
  }
  const range = max - min;
  if (!(range >= FOOT_LIFT_MIN * Math.abs(o.scale)) || range <= 0) return [];
  const lo = min + FOOT_LO * range;
  const hi = min + FOOT_HI * range;
  let ground = ys[0]! <= hi;
  if (o.loop) {
    for (let i = n - 1; i >= 0; i--) {
      const y = ys[i]!;
      if (y > hi) {
        ground = false;
        break;
      }
      if (y < lo) {
        ground = true;
        break;
      }
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const y = ys[i]!;
    if (!ground && y < lo) {
      ground = true;
      let j = i;
      while (j + 1 < n && ys[j]! - ys[j + 1]! > FOOT_STILL * range) j++;
      out.push(Math.round(j * dt * 1e4) / 1e4);
    } else if (ground && y > hi) ground = false;
  }
  return out;
}

/** Thời gian trong clip của mốc trục `t`: clip lặp quấn vòng, clip một lần kẹp [0, dur]. */
export function clipTime(t: number, dur: number, loop: boolean): number {
  if (!(dur > 0)) return 0;
  if (!loop) return Math.max(0, Math.min(dur, t));
  const m = t % dur;
  return m < 0 ? m + dur : m;
}

/** Quấn/kẹp playhead vào [0, total]: Lặp bật thì quấn (kể cả phát ngược), tắt thì dừng ở mép. */
export function wrapHead(t: number, total: number, loop: boolean): number {
  if (!(total > 0)) return 0;
  if (!loop) return Math.max(0, Math.min(total, t));
  if (t >= 0 && t <= total) return t;
  const m = t % total;
  return m < 0 ? m + total : m;
}

export interface BlendSpec {
  /** Mốc trên clip A bắt đầu hòa (giây). */
  at: number;
  /** Thời gian hòa (giây; 0 = cắt thẳng). */
  dur: number;
}

/** Trọng số của clip B ở mốc trục `t` (0 trước khi hòa, 1 sau khi hòa xong, tuyến tính ở giữa). */
export function blendW(t: number, b: BlendSpec): number {
  if (t < b.at) return 0;
  if (!(b.dur > 0)) return 1;
  return Math.max(0, Math.min(1, (t - b.at) / b.dur));
}

/** Độ dài trục: không hòa = clip A dài nhất; có hòa = từ đầu A tới hết B (B bắt đầu ở mốc hòa). */
export function headDur(durA: number, blend: (BlendSpec & { durB: number }) | null): number {
  return Math.max(0.05, blend ? blend.at + blend.durB : durA);
}

/** Thời gian hòa dài nhất (giây). */
export const BLEND_MAX = 2;
/** Kẹp thông số hòa: mốc bắt đầu trong [0, độ dài A], thời gian hòa trong [0, BLEND_MAX]. */
export function clampBlend(b: BlendSpec, durA: number): BlendSpec {
  return { at: Math.max(0, Math.min(durA, b.at)), dur: Math.max(0, Math.min(BLEND_MAX, b.dur)) };
}

/** Vị trí ngang (dọc theo trục "phải") của model thứ `i` trong hàng `n` model cách nhau `gap` mét, căn giữa. */
export const lineupOffset = (i: number, n: number, gap: number): number => (i - (n - 1) / 2) * gap;
