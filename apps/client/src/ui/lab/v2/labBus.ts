import { useSyncExternalStore } from 'react';
import { type LabEvent, pushEvent, dpsWindow } from './model';

/**
 * Kho sự kiện của HUD thử (labui v2, S4/S7): engine đẩy sát thương của MÌNH vào đây (một dòng ở `onDmg`), giao diện tự thêm dòng chiêu/hồi chung.
 * Chỉ giữ vài chục dòng trong bộ nhớ, không gửi gì lên server. `combo` là chỗ chừa cho cửa nối (cơ chế M4 của -326): khi có API thì gán hàm đọc
 * `{ left, total }` (giây) vào `labBus.combo`, HUD thử sẽ hiện thanh Cửa nối; chưa gán thì thanh hiện "chưa có".
 */
export const labBus = {
  events: [] as LabEvent[],
  hits: [] as { at: number; n: number }[],
  /** Đọc cửa nối do server giữ (M4); null = cơ chế chưa có. */
  combo: null as null | (() => { left: number; total: number } | null),
  ver: 0,
};
const subs = new Set<() => void>();
const emit = () => {
  labBus.ver++;
  for (const f of subs) f();
};

/** Ghi một sự kiện (id i18n `lab2.ev.*` + chú thích). */
export function labEvent(kind: LabEvent['kind'], note = '', at = performance.now()): void {
  labBus.events = pushEvent(labBus.events, { at, kind, note });
  emit();
}

/** Engine gọi khi mình gây `n` sát thương (không tính hồi máu). */
export function labDmg(n: number, sk = '', at = performance.now()): void {
  labBus.hits.push({ at, n });
  if (labBus.hits.length > 400) labBus.hits.splice(0, labBus.hits.length - 400);
  labBus.events = pushEvent(labBus.events, { at, kind: 'hit', note: sk ? `${sk} · ${Math.round(n)}` : String(Math.round(n)) });
  emit();
}

export function labBusClear(): void {
  labBus.events = [];
  labBus.hits = [];
  emit();
}

/** DPS trượt trong `winMs` gần nhất và dãy cột (mỗi cột `binMs`). */
export const labDps = (now = performance.now(), winMs = 5000) => dpsWindow(labBus.hits, now, winMs, 10);

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const useLabBus = (): number => useSyncExternalStore(subscribe, () => labBus.ver);
