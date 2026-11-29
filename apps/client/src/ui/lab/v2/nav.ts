import { useSyncExternalStore } from 'react';

/** Màn đang mở của labui v2 (S0–S7; S4 là lớp phủ riêng nên không nằm ở đây). Nhớ ở localStorage, chỉ là trạng thái giao diện. */
export const SCREENS = ['hub', 'auto', 'build', 'set', 'spawn', 'time', 'room', 'log', 'kit'] as const;
export type Screen = (typeof SCREENS)[number];
const KEY = 'dtl.lab2.screen';
const HUD_KEY = 'dtl.lab2.hud';
const rd = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const wr = (k: string, v: string): void => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* chỉ áp cho phiên này */
  }
};
let cur: Screen = SCREENS.find((s) => s === rd(KEY)) ?? 'hub';
let hud = rd(HUD_KEY) !== '0';
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
const emit = () => subs.forEach((f) => f());
export const lab2Screen = (s: Screen): void => {
  cur = s;
  wr(KEY, s);
  emit();
};
export const lab2Hud = (on: boolean): void => {
  hud = on;
  wr(HUD_KEY, on ? '1' : '0');
  emit();
};
export const useScreen = (): Screen => useSyncExternalStore(sub, () => cur);
export const useHudOn = (): boolean => useSyncExternalStore(sub, () => hud);
