import { useSyncExternalStore } from 'react';

/**
 * Mục đang mở và trạng thái thu gọn của khung F3, giữ ở một chỗ để cả phím tắt (F4 → mục Bố cục phòng) lẫn bảng F3 cùng đọc/ghi.
 * Nhớ ở localStorage; chỉ là trạng thái giao diện của người thử.
 */
export type DebugSec = 'combat' | 'view' | 'layout' | 'tech';
export const DEBUG_SECS: readonly DebugSec[] = ['combat', 'view', 'layout', 'tech'];

const SEC_KEY = 'dtl.debugSec';
const FOLD_KEY = 'dtl.debugFold';

function stored(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function store(k: string, v: string): void {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* không lưu được: chỉ áp cho phiên này */
  }
}

let sec: DebugSec = DEBUG_SECS.find((k) => k === stored(SEC_KEY)) ?? 'combat';
let fold = stored(FOLD_KEY) === '1';
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
const emit = () => {
  for (const f of subs) f();
};

export const labSecGet = (): DebugSec => sec;
export function labSecSet(k: DebugSec): void {
  sec = k;
  store(SEC_KEY, k);
  emit();
}
export const labFoldGet = (): boolean => fold;
export function labFoldSet(v: boolean): void {
  fold = v;
  store(FOLD_KEY, v ? '1' : '0');
  emit();
}

export const useLabSec = (): DebugSec => useSyncExternalStore(subscribe, labSecGet);
export const useLabFold = (): boolean => useSyncExternalStore(subscribe, labFoldGet);
