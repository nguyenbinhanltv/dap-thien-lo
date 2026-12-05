// Phép tính thuần của điều khiển số (DV2-1b): bước mặc định, kẹp, làm tròn theo bước, kéo chuột trên nhãn, định dạng, đọc ô số,
// tìm núm không dấu, bảng màu dự án. Test ở inspect.test.tsx.
import palette from '../../../../../../assets/palette.json';
import { matchAll, norm, terms } from '../../../game/dienvo/palette';
import type { KnobSpec } from './source';

/** Bước của núm: `step` nếu có; không thì 1/100 khoảng min–max làm tròn về lũy thừa 10; không có khoảng thì 0,01. */
export function stepOf(s: Pick<KnobSpec, 'min' | 'max' | 'step'>): number {
  if (s.step && s.step > 0) return s.step;
  if (s.min !== undefined && s.max !== undefined && s.max > s.min) return 10 ** Math.floor(Math.log10((s.max - s.min) / 100));
  return 0.01;
}

/** Số chữ số thập phân của một bước (0,05 → 2). */
export const decimalsOf = (step: number): number => {
  if (!(step > 0) || step >= 1) return 0;
  return Math.min(6, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
};

export const clampNum = (s: Pick<KnobSpec, 'min' | 'max'>, v: number): number => Math.min(s.max ?? Infinity, Math.max(s.min ?? -Infinity, v));

/** Làm tròn về bội của `step` (tính từ min nếu có) rồi kẹp; khử sai số dấu phẩy động theo số chữ số của bước. */
export function snap(s: Pick<KnobSpec, 'min' | 'max' | 'step'>, v: number, step = stepOf(s)): number {
  const base = s.min ?? 0;
  const r = base + Math.round((v - base) / step) * step;
  return clampNum(s, Number(r.toFixed(decimalsOf(step) + 1)));
}

/** Hệ số tinh khi giữ Shift (kéo nhãn, phím mũi tên). */
export const FINE = 0.1;
/** Số px kéo chuột cho mỗi bước. */
export const PX_PER_STEP = 4;

/** Giá trị khi kéo chuột trên nhãn: mỗi `PX_PER_STEP` px một bước, Shift = 1/10 bước. */
export function scrubValue(s: Pick<KnobSpec, 'min' | 'max' | 'step'>, start: number, dx: number, fine: boolean): number {
  const st = stepOf(s) * (fine ? FINE : 1);
  return snap(s, start + Math.trunc(dx / PX_PER_STEP) * st, st);
}

/** Định dạng theo bước (bước 0,05 → 2 chữ số). */
export const fmtVal = (s: Pick<KnobSpec, 'min' | 'max' | 'step'>, v: number): string => v.toFixed(decimalsOf(stepOf(s)));

/** Đọc ô số (chấp nhận dấu phẩy thập phân kiểu Việt). NaN/rỗng → null. */
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** Tìm núm không dấu (dùng chung `norm`/`terms`/`matchAll` của palette.ts): mọi từ của truy vấn có trong nhãn, khóa hoặc id nhóm. */
export function knobMatch(q: string, label: string, key: string, group: string): boolean {
  const ts = terms(q);
  return !ts.length || matchAll(ts, `${norm(label)} ${norm(key)} ${norm(group)}`);
}

/** Màu chọn được cho núm màu: CHỈ bảng màu dự án (assets/palette.json), không bảng màu tự do. */
export interface PalColor {
  id: string;
  hex: string;
  value: number;
  group: string;
}
export const PALETTE: readonly PalColor[] = (palette.colors as { id: string; hex: string; group: string }[]).map((c) => ({
  id: c.id,
  hex: c.hex,
  value: parseInt(c.hex.slice(1), 16),
  group: c.group,
}));

export const hexOf = (v: number): string => `#${(v >>> 0).toString(16).padStart(6, '0').slice(-6).toUpperCase()}`;
/** Ô màu của bảng trùng giá trị (null nếu giá trị gốc nằm ngoài bảng). */
export const palOf = (v: number): PalColor | null => PALETTE.find((c) => c.value === v) ?? null;
