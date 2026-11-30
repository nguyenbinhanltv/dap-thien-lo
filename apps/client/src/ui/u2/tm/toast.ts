/**
 * Hàng đợi toast của UI idle (kit `tm`). Thuần, không phụ thuộc React: màn đẩy `pushToast`, hook gỡ theo hạn.
 * Quy tắc (đề xuất UI/UX 30/11): xếp hàng theo ưu tiên, trùng `key` thì làm mới thay vì chồng, tối đa `MAX_TOASTS`
 * toast cùng hiện (cái ưu tiên thấp nhất rớt trước), tự tắt sau `ttlMs` (mặc định 3 s), bấm để đi.
 */
export const MAX_TOASTS = 3;
export const TOAST_TTL_MS = 3000;

export interface TmToast {
  /** Khóa chống trùng (cùng nguồn báo thì chỉ một toast). */
  key: string;
  text: string;
  /** Ưu tiên: số lớn hơn hiện trước và rớt sau. */
  prio: number;
  /** Mốc hết hạn (ms, cùng đồng hồ `now` truyền vào). */
  until: number;
}

export interface ToastIn {
  key: string;
  text: string;
  prio?: number;
  ttlMs?: number;
}

/** Thêm/làm mới toast; trả danh sách mới (sắp theo ưu tiên giảm dần, cùng ưu tiên thì mới hơn trước). */
export function pushToast(list: readonly TmToast[], t: ToastIn, now: number): TmToast[] {
  const next: TmToast = { key: t.key, text: t.text, prio: t.prio ?? 0, until: now + (t.ttlMs ?? TOAST_TTL_MS) };
  const rest = list.filter((x) => x.key !== t.key);
  return [next, ...rest].sort((a, b) => b.prio - a.prio || b.until - a.until).slice(0, MAX_TOASTS);
}

/** Gỡ toast đã hết hạn. */
export function expireToasts(list: readonly TmToast[], now: number): TmToast[] {
  return list.filter((x) => x.until > now);
}

/** Gỡ một toast (người chơi bấm). */
export function dismissToast(list: readonly TmToast[], key: string): TmToast[] {
  return list.filter((x) => x.key !== key);
}
