// Vùng quan tâm (AOI) của quái/người chơi. (Luật bãi quái/camps đã gỡ ở X4.)
// Hàm thuần dùng chung server (phán định) và công cụ/test.

// ---- Vùng quan tâm (AOI) ----

/**
 * Quái thường và người chơi: vào tầm nhìn khi cách ≤ AOI_IN, rời khi > AOI_OUT (trễ để không nhấp nháy ở mép).
 * Camera chéo khóa góc (Thiên Nhãn) chỉ thấy ~±30 m ngang, ~45 m sâu (phòng boss khổng lồ ×1,4), nên 120/140 m còn dư nhiều lần cho vạch báo,
 * chiêu tầm xa và chấm minimap gần; trước là 160/190 cho camera xoay tự do (Chân Cảnh O5).
 */
export const AOI_IN = 120;
export const AOI_OUT = 140;
/** Boss (vạch báo/chiêu rộng, thấy từ xa hơn quái thường): tầm rộng hơn. */
export const AOI_BOSS_IN = 200;
export const AOI_BOSS_OUT = 230;
/** Chu kỳ cập nhật AOI (ms). */
export const AOI_PERIOD_MS = 200;

/** Đã/đang trong tầm: `inView` là trạng thái hiện tại (để áp độ trễ). */
export function aoiVisible(d2: number, inView: boolean, boss: boolean): boolean {
  const r = inView ? (boss ? AOI_BOSS_OUT : AOI_OUT) : boss ? AOI_BOSS_IN : AOI_IN;
  return d2 <= r * r;
}

// Client: bản ghi của thực thể ngoài tầm AOI là bản ghi rỗng (mọi trường `@view()` chưa tới). Lọc bằng hai hàm này.
/** Quái có dữ liệu thật (trong tầm AOI)? Bản ghi ngoài tầm có `t` rỗng/undefined. */
export function visibleMon(m: { t?: string } | undefined): boolean {
  return !!m && !!m.t;
}
/** Người chơi có dữ liệu thật (trong tầm AOI hoặc chính mình)? Bản ghi ngoài tầm có `name` rỗng/undefined. */
export function visiblePlayer(p: { name?: string } | undefined): boolean {
  return !!p && !!p.name;
}
