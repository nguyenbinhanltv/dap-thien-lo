// Cơ chế Nguyên Anh (E3-K), mở ở Nguyên Anh sơ kỳ (cấp 24): nguyên anh xuất khiếu, ngự không, thuấn di.
// Hàm thuần và hằng số dùng chung client (dự đoán, hiển thị) và server (tính thật).
import { NGUYEN_ANH_LEVEL } from './formulas';

/** Cấp tối thiểu của cả ba cơ chế. */
export const SOUL_UNLOCK_LEVEL = NGUYEN_ANH_LEVEL;


/** Bán kính tối đa quanh thân xác (m); ra xa hơn bị kéo lại. */
export const SOUL_RANGE = 60;
/** Nguyên anh bay cao tối đa so với mặt đất (m). */
export const SOUL_ALT = 30;

// --- Ngự không ---
/** Ngự không (không cần kiếm): bay trong phạm vi này so với mặt đất, miễn linh lực. */
export const SKY_ALT = 30;
/** Ngự không chậm hơn ngự kiếm 15%. */
export const SKY_SPEED_MUL = 0.85;

// --- Thuấn di (thay Lướt cơ bản của cả ba công pháp) ---
export const BLINK_DIST = 12;
/** Hồi chiêu (giây). */
export const BLINK_CD = 14;


/** Ngự không: Nguyên Anh trở lên. */
export function skyFlightUnlocked(level: number): boolean {
  return level >= SOUL_UNLOCK_LEVEL;
}

/** Đang bay trong tầm ngự không (không kiếm) so với mặt đất `ground`. */
export function inSkyBand(level: number, y: number, ground: number): boolean {
  return skyFlightUnlocked(level) && y - ground <= SKY_ALT + 0.5;
}

/** Lướt cơ bản có được thay bằng thuấn di không: đủ cấp và chiêu thuần di chuyển (không xuyên, không đẩy). */
export function blinkReplaces(level: number, dash: { pierce?: unknown; push?: unknown } | undefined): boolean {
  return level >= SOUL_UNLOCK_LEVEL && !!dash && !dash.pierce && !dash.push;
}

/** Trạng thái nguyên anh: 0 không, 1 thám thính (phím X), 2 vừa thoát ra khi tử vong. */
export type SoulKind = 0 | 1 | 2;


