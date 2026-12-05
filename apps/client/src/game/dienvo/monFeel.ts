// Thử cảm giác trúng đòn ở mô-đun Quái (DV2-4b): bấm từng phần (khựng / rung / đẩy lùi / tan mực) hoặc cả bộ lên quái đang soi hoặc hình nộm gỗ.
// Đi đúng lớp `HitReact` của game (combat/hitreact.ts) nên núm `mon.hitReact` (biên độ đẩy/rung, thời gian chớp…) áp ngay; thời gian khựng THẬT của trận
// đến từ `HIT_TIER` của packages/shared (không đưa lên núm) — ô "khựng" ở đây chỉ là giá trị thử. Thuần (test được không cần GPU).
import type { HitReact } from '../combat/hitreact';

export const FEEL_PARTS = ['stop', 'shake', 'knock', 'ink', 'all'] as const;
export type FeelPart = (typeof FEEL_PARTS)[number];
export type FeelTarget = 'mon' | 'dummy';

export interface FeelOpts {
  /** Khựng thử (giây, trước hệ số hạng thân). */
  stop: number;
  crit: boolean;
  heavy: boolean;
  /** Hệ số giật lùi (0,15–1 như `HitOpts.mass`). */
  mass: number;
}

export const FEEL_DEFAULT: FeelOpts = { stop: 0.08, crit: false, heavy: false, mass: 1 };

/** Áp phần `part` lên `h`, hướng đẩy (dx, dz) trong hệ thế giới. Trả có cần phát clip trúng đòn không (cả bộ). */
export function applyFeel(h: HitReact, part: FeelPart, dir: { x: number; z: number }, o: FeelOpts = FEEL_DEFAULT): boolean {
  const base = { crit: o.crit, heavy: o.heavy };
  switch (part) {
    case 'stop':
      h.hitStop(o.stop);
      return false;
    case 'shake':
      h.react({ ...base, noStop: true, noFlash: true });
      return false;
    case 'knock':
      h.react({ ...base, noStop: true, noFlash: true, dirX: dir.x, dirZ: dir.z, mass: o.mass });
      return false;
    case 'ink':
      h.react({ ...base, noStop: true });
      return false;
    case 'all':
      h.react({ ...base, stop: o.stop, dirX: dir.x, dirZ: dir.z, mass: o.mass });
      return true;
  }
}
