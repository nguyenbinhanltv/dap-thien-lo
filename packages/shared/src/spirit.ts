// Thần thức (E2-E): mở ở Kết Đan sơ kỳ (cấp 20). Giữ phím V quét một vùng quanh người, lộ tinh anh, boss, quái, điểm hái,
// người chơi và điểm đáng chú ý trong vài giây (cờ trên minimap + cột sáng). Hàm thuần dùng chung client (hiển thị) và server (tính thật).
// Server quyết định kết quả quét; client chỉ vẽ `SpiritScanMsg`.

/** Cấp tối thiểu để dùng thần thức (Kết Đan sơ kỳ). */
export const SPIRIT_UNLOCK_LEVEL = 20;

/** Phạm vi quét (m) theo cấp: Kết Đan sơ kỳ 60, trung kỳ 80, Hóa Thần sơ kỳ 120; `bonus` là ngọc thần thức (+3 m mỗi ngọc). */
export function spiritRadius(level: number, bonus = 0): number {
  const base = level >= 28 ? 120 : level >= 21 ? 80 : 60;
  return base + Math.max(0, bonus);
}


/** Loại điểm lộ ra: boss, tinh anh, quái thường, điểm hái, người chơi khác, điểm đáng chú ý. */
export type SpiritKind = 'boss' | 'elite' | 'mon' | 'node' | 'player' | 'poi';

export interface SpiritHit {
  k: SpiritKind;
  x: number;
  z: number;
  /** boss/elite/mon: id quái; node: id vật phẩm; player: tên; poi: id điểm. */
  n: string;
  /** Cấp quái (chỉ quái). */
  lv?: number;
}



/** Server → client: kết quả một lần quét. */
export interface SpiritScanMsg {
  x: number;
  z: number;
  r: number;
  /** Hiện bao lâu (ms) kể từ lúc nhận. */
  ttl: number;
  hits: SpiritHit[];
}
