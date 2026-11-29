// Khống chế (choáng) trong trận idle: giảm dần hiệu lực + hệ số theo loại mục tiêu. Quy đổi từ ý tưởng `skillv2` (PR #965)
// sang đơn vị TICK (0,1 s), không phụ thuộc đồng hồ thật.
import { TICKS_PER_SEC } from './simtypes';

/** Sau chừng này tick kể từ lần choáng cứng gần nhất, bộ đếm giảm dần về 0. */
export const CC_DR_RESET_TICKS = 8 * TICKS_PER_SEC;
/** Hệ số theo số lần đã bị choáng trong cửa sổ: lần 1 đủ, lần 2 một nửa, lần 3 trở đi miễn. */
export const CC_DR_FACTORS: readonly number[] = [1, 0.5, 0];
/** Hệ số theo loại mục tiêu: quái thường đủ, tinh anh một nửa, thủ lĩnh (Ải Chủ) miễn. */
export const CC_KIND_FACTOR = { mon: 1, elite: 0.5, boss: 0 } as const;

export interface IdleDrState {
  n: number;
  last: number;
}

/** Số tick choáng thực sự áp lên mục tiêu và trạng thái giảm dần mới. `sec` ≤ 0 hoặc miễn nhiễm → 0 tick, giữ nguyên trạng thái. */
export function ccStunTicks(
  sec: number,
  target: { elite?: boolean; boss?: boolean },
  dr: IdleDrState,
  now: number,
): { ticks: number; dr: IdleDrState } {
  const kind = target.boss ? 'boss' : target.elite ? 'elite' : 'mon';
  const n = now - dr.last > CC_DR_RESET_TICKS ? 0 : dr.n;
  const f = (CC_DR_FACTORS[Math.min(n, CC_DR_FACTORS.length - 1)] ?? 0) * CC_KIND_FACTOR[kind];
  const ticks = Math.floor(sec * TICKS_PER_SEC * f);
  if (sec <= 0 || ticks <= 0) return { ticks: 0, dr };
  return { ticks, dr: { n: n + 1, last: now } };
}
