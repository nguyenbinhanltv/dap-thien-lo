// Khung camera sân khấu khi có trang UI phủ lên (U3). Hàm thuần: từ kích thước cửa sổ + vùng bị cột trang che → tham số khung cho `Director.setFrame`.
// Desktop: trang là cột dọc ~560 px đặt giữa, sân khấu thấy ở hai dải bên → camera dãn khung sao cho phe ta rơi vào dải trái, địch vào dải phải.
// Chỉ còn một dải đủ rộng (≥ 280 px) → khung trận thu vào dải đó; cả hai < 280 px → không dời (chỉ lớp phủ tối của UI).
// `setPageColumn` (không qua inset) ở ≤ 700 px: trang toàn màn → đẩy trận lên phần trên của màn hình.

/** Bề rộng cột trang desktop (px) và ngưỡng cửa sổ coi là "hẹp" (trang toàn màn). */
export const PAGE_COLUMN_PX = 560;
export const NARROW_PX = 700;
/** Dải sân khấu thấy được tối thiểu (px) để còn đáng dời khung vào đó. */
export const MIN_STRIP_PX = 280;
/** Phần màn hình phía dưới bị trang/thanh tab phủ ở chế độ hẹp (0..1 chiều cao): trận nằm ở phần trên còn lại. */
export const NARROW_COVER_BOTTOM = 0.55;
/** Khung trận chiếm bao nhiêu phần dải đơn (chừa lề). */
const SINGLE_FILL = 0.85;

export interface StageFrame {
  /** Nửa bề rộng (NDC, 0..1) vùng cần lấp đầy bằng khung trận: 0 = tắt (khung toàn cảnh cũ). */
  half: number;
  /** Tâm vùng đó theo trục ngang (NDC, −1..1; 0 = giữa màn). */
  cx: number;
  /** Dịch tâm khung lên trên màn hình (NDC, 0..1): 0 = giữa. */
  up: number;
}

export const FRAME_FULL: StageFrame = { half: 0, cx: 0, up: 0 };

/** Vùng bị cột trang che (px màn hình), cùng kiểu `StageInset` của `ui/idle/stageProbe`. */
export interface InsetPx {
  left: number;
  right: number;
}

/** Khung cho cửa sổ `w×h` px khi cột trang che đoạn `[inset.left, inset.right]` theo trục x (null/không hợp lệ → khung toàn cảnh). */
export function frameForInset(w: number, h: number, inset: InsetPx | null): StageFrame {
  if (!inset || !(w > 0) || !(h > 0)) return FRAME_FULL;
  const L = Math.max(0, inset.left);
  const R = Math.max(0, w - inset.right);
  const okL = L >= MIN_STRIP_PX;
  const okR = R >= MIN_STRIP_PX;
  if (okL && okR) {
    // mép ngoài khung trận ở tâm hai dải
    const e1 = L / w - 1;
    const e2 = 1 - R / w;
    return { half: (e2 - e1) / 2, cx: (e1 + e2) / 2, up: 0 };
  }
  if (!okL && !okR) return FRAME_FULL;
  const lo = okL ? -1 : 1 - (2 * R) / w;
  const hi = okL ? (2 * L) / w - 1 : 1;
  return { half: ((hi - lo) / 2) * SINGLE_FILL, cx: (lo + hi) / 2, up: 0 };
}

/** Khung cho cột giữa bề rộng `columnPx` (0 hoặc âm = không có trang). ≤ 700 px: trang toàn màn → đẩy trận lên trên. */
export function frameFor(w: number, h: number, columnPx: number = PAGE_COLUMN_PX): StageFrame {
  if (!(columnPx > 0) || !(w > 0) || !(h > 0)) return FRAME_FULL;
  if (w <= NARROW_PX || columnPx >= w * 0.92) return { half: 0, cx: 0, up: NARROW_COVER_BOTTOM };
  const col = Math.min(columnPx, w * 0.8);
  return frameForInset(w, h, { left: (w - col) / 2, right: (w + col) / 2 });
}

/**
 * Phần màn hình còn thấy khi trang UI phủ lên (cùng luật với `frameFor`/`frameForInset`), cho camera toàn cảnh cố định: khổ hẹp (trang toàn màn) → dải dưới `NARROW_COVER_BOTTOM`
 * bị che; desktop → chỉ còn dải bên rộng hơn (≥ `MIN_STRIP_PX`) và lề ngang theo dải đó (NDC). Không có trang hoặc cả hai dải hẹp → null (không dời).
 */
export function coveredSafe(w: number, h: number, columnPx: number, inset: InsetPx | null): { bottom?: number; xLo?: number; xHi?: number } | null {
  if (!(w > 0) || !(h > 0)) return null;
  let L: number;
  let R: number;
  if (inset) {
    L = Math.max(0, inset.left);
    R = Math.max(0, w - inset.right);
  } else {
    if (!(columnPx > 0)) return null;
    if (w <= NARROW_PX || columnPx >= w * 0.92) return { bottom: NARROW_COVER_BOTTOM };
    const col = Math.min(columnPx, w * 0.8);
    L = (w - col) / 2;
    R = L;
  }
  const okL = L >= MIN_STRIP_PX;
  const okR = R >= MIN_STRIP_PX;
  if (!okL && !okR) return null;
  const m = 0.04; // lề trong dải
  if (okL && (!okR || L >= R)) return { xLo: -0.97, xHi: (2 * L) / w - 1 - m };
  return { xLo: 1 - (2 * R) / w + m, xHi: 0.97 };
}
