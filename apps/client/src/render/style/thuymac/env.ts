/**
 * Phong cách C "Thủy Mặc Kim Tuyến" cho Sandbox (phòng tập Diễn Võ Trường), phần MÔI TRƯỜNG (-317). Cờ: `?style=thuymac` (chỉ chọn được, mặc định sandbox vẫn là Dạ Họa).
 * Bảng màu và preset StyleLab ở đây là nguồn duy nhất; nhân vật/VFX (-318) đọc `THUYMAC` để khỏi sao chép mã màu.
 * Không dùng đỏ/cam (HPL2: dành cho vạch báo quái, #FF1F3D).
 */

export const THUYMAC = {
  /** Mã nền (cùng khóa với `DIEN_VO_FLOORS`, `DIEN_VO_ART.id`), chọn ở F3 → Cảnh và HUD → Nền và màu. */
  id: 'thuymac',
  /** Giấy xuyến. */
  paper: '#F0EADF',
  /** Loang xám. */
  wash: '#A5AAA1',
  /** Mực. */
  ink: '#262A29',
  /** Xám lục oxy hóa. */
  verdigris: '#647470',
  /** Kim tuyến (lá vàng, nhấn nhỏ; vàng chanh, không cam). */
  gold: '#B6A15A',
  /** Vàng cổ sáng của lõi cộng VFX (chỉ dùng ở lớp cộng: đầu dải, tia lửa; vẫn vàng, không cam). */
  goldHot: '#DCC47E',
  /** Ngọc sáng của lõi cộng VFX bộ chiêu Lâm Thồn (nét triện, bụi ngọc; lục ngọc nhạt, không đỏ / cam). */
  jadeHot: '#9CCFB4',
  /** Tự sáng của sàn (sàn sáng cần cao để ánh đêm của đường ống Dạ Họa không kéo giấy về xám). */
  glow: 0.85,
} as const;

/** Bảng màu sàn phẳng xám giấy (cùng dạng với `DIEN_VO_FLOORS`): nền phẳng để VFX nổi, ranh khu bằng mực. */
export const THUYMAC_FLOOR = { base: '#BDBAAD', tile: '#BDBAAD', line: THUYMAC.ink, text: THUYMAC.ink, glow: THUYMAC.glow } as const;

/**
 * Preset StyleLab (khóa của `LAB_STYLE`): bloom tắt, bão hòa thấp, AO thấp giữ bóng tiếp xúc, không tối viền, hạt giấy rất nhẹ,
 * viền mực mảnh, 2 bậc, đêm trung tính, sương thấp (giấy loang bằng texture, không bằng sương).
 */
export const THUYMAC_STYLE: Readonly<Record<string, number>> = {
  exposure: 1.1,
  contrast: 1.12,
  saturation: 0.45,
  bloom: 0,
  vignette: 0,
  ao: 0.3,
  grain: 0,
  ink: 1,
  cel: 0.6,
  fog: 0.25,
  monrim: 0.4,
  maskkeep: 1,
};
