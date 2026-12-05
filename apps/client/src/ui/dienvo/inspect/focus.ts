// Lọc mục Núm theo một lớp xử lý (DV2-2b): bấm hàng của lớp ở mục "Lớp xử lý" → mục Núm chỉ hiện nhóm (và khóa) của lớp đó, có chip bỏ lọc.
import type { KnobFocus } from '../../../game/dienvo/layerCtl';

export interface KnobFocusState {
  /** Id lớp (`anim.layers`) đang lọc. */
  layer: string;
  items: readonly KnobFocus[];
}

let cur: KnobFocusState | null = null;
const subs = new Set<() => void>();

export const knobFocus = {
  get: (): KnobFocusState | null => cur,
  set(f: KnobFocusState | null): void {
    cur = f;
    for (const fn of subs) fn();
  },
  on(fn: () => void): () => void {
    subs.add(fn);
    return () => void subs.delete(fn);
  },
};

/** Nhóm/khóa có nằm trong lọc không (không lọc: mọi thứ). */
export function inFocus(f: KnobFocusState | null, group: string, key?: string): boolean {
  if (!f) return true;
  const it = f.items.find((x) => x.group === group);
  if (!it) return false;
  return key === undefined || !it.keys || it.keys.includes(key);
}
