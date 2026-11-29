// Mùa 14 ngày và ngày UTC của Luận Đạo Đài (cùng mùa với Đạp Thiên Tháp, Q6).
export const DAY_MS = 86_400_000;
export const PVP_SEASON_MS = 14 * DAY_MS;
/** Mốc mùa 0: 2026-12-01T00:00:00Z. */
export const PVP_EPOCH = Date.UTC(2026, 11, 1);
export const PVP_DAILY_ATTEMPTS = 5;
/** Phòng thủ khóa sửa 10 phút. */
export const PVP_DEFENSE_LOCK_MS = 10 * 60_000;
/** Làm mới gợi ý miễn phí: 1 lần/giờ. */
export const PVP_REFRESH_MS = 3_600_000;
/** Giãn cách giữa hai trận của một nhân vật. */
export const PVP_ATTACK_GAP_MS = 3000;
export const PVP_LIST_SIZE = 5;
export const PVP_BOARD_SIZE = 20;
/** Cấp tối thiểu (Trúc Cơ). */
export const PVP_MIN_LEVEL = 16;
/** Số trận tối thiểu trong mùa để nhận thưởng mùa. */
export const PVP_CLAIM_MIN_MATCHES = 3;

export const pvpSeasonOf = (now: number): number => Math.max(0, Math.floor((now - PVP_EPOCH) / PVP_SEASON_MS));
export const pvpSeasonEnd = (season: number): number => PVP_EPOCH + (season + 1) * PVP_SEASON_MS;
export const pvpDayOf = (now: number): number => Math.floor(now / DAY_MS);
