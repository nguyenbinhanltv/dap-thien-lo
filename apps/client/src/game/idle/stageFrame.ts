// Khung camera sân khấu khi có trang UI phủ lên (U3). Hàm thuần: từ kích thước cửa sổ + bề rộng cột trang → tham số khung cho `Director.setFrame`.
// Desktop: trang là cột dọc ~560 px đặt giữa, sân khấu thấy ở hai dải bên → camera dãn khung sao cho phe ta rơi vào dải trái, địch vào dải phải.
// ≤ 700 px: trang toàn màn (kiểu di động) → đẩy trận lên phần trên của màn hình.

/** Bề rộng cột trang desktop (px) và ngưỡng cửa sổ coi là "hẹp" (trang toàn màn). */
export const PAGE_COLUMN_PX = 560;
export const NARROW_PX = 700;
/** Phần màn hình phía dưới bị trang/thanh tab phủ ở chế độ hẹp (0..1 chiều cao): trận nằm ở phần trên còn lại. */
export const NARROW_COVER_BOTTOM = 0.55;

export interface StageFrame {
  /** Vị trí mong muốn (|NDC ngang|, 0..1) của mép ngoài khung trận: 0 = tắt dãn hai bên (khung toàn cảnh cũ). */
  sides: number;
  /** Dịch tâm khung lên trên màn hình (NDC, 0..1): 0 = giữa. */
  up: number;
}

export const FRAME_FULL: StageFrame = { sides: 0, up: 0 };

/**
 * Khung cho cửa sổ `w×h` px khi trang UI chiếm cột giữa `columnPx` (0 hoặc âm = không có trang → khung toàn cảnh).
 * Chế độ hai bên: tâm dải trái/phải nằm ở |NDC| = (w + col) / (2w); chế độ hẹp: tâm phần trên còn trống ở NDC = cover (bề dày phủ phía dưới).
 */
export function frameFor(w: number, h: number, columnPx: number = PAGE_COLUMN_PX): StageFrame {
  if (!(columnPx > 0) || !(w > 0) || !(h > 0)) return FRAME_FULL;
  if (w <= NARROW_PX || columnPx >= w * 0.92) return { sides: 0, up: NARROW_COVER_BOTTOM };
  const col = Math.min(columnPx, w * 0.8);
  return { sides: (w + col) / (2 * w), up: 0 };
}
