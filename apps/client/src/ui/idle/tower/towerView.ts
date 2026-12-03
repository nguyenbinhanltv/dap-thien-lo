// Phần thuần của tab Đạp Thiên Tháp (vòng tinh chỉnh #C2): cửa sổ "tháp mực" quanh tầng sắp đánh. Chỉ đọc số server gửi, không tính kết quả.
import { TOWER_MAX_FLOOR, towerFloorKind, type TowerFloorKind } from '@dtl/shared';

/** Số tầng hiện trên tháp mực (dưới → trên). */
export const TOWER_RUNGS = 5;

export interface TowerRung {
  floor: number;
  kind: TowerFloorKind;
  /** done = đã qua (trong lượt đang leo; không có lượt thì tới kỷ lục mùa); next = tầng sắp đánh; ahead = phía trên, còn trong sương. */
  state: 'done' | 'next' | 'ahead';
  /** Tầng kỷ lục mùa (dấu kim nhỏ bên cạnh). */
  best: boolean;
}

/** Tầng sắp đánh: tầng kế của lượt đang chạy, không có lượt thì tầng ngay trên kỷ lục mùa (kẹp trần). */
export function towerFocus(seasonBest: number, runNext: number): number {
  const f = runNext > 0 ? runNext : seasonBest + 1;
  return Math.min(TOWER_MAX_FLOOR, Math.max(1, Math.floor(f)));
}

/**
 * Các tầng của tháp mực, thứ tự DƯỚI → TRÊN: tầng sắp đánh đứng ở bậc thứ hai từ dưới (thấy một tầng vừa qua bên dưới, ba tầng trong sương bên trên),
 * kẹp ở chân tháp (tầng 1) và đỉnh tháp (trần `TOWER_MAX_FLOOR`).
 */
export function towerRungs(seasonBest: number, runNext: number, n: number = TOWER_RUNGS): TowerRung[] {
  const focus = towerFocus(seasonBest, runNext);
  const cleared = runNext > 0 ? runNext - 1 : seasonBest;
  const count = Math.max(1, Math.min(n, TOWER_MAX_FLOOR));
  const start = Math.min(Math.max(1, focus - 1), TOWER_MAX_FLOOR - count + 1);
  return Array.from({ length: count }, (_, i) => {
    const floor = start + i;
    return {
      floor,
      kind: towerFloorKind(floor),
      state: floor === focus ? 'next' : floor <= cleared ? 'done' : 'ahead',
      best: seasonBest > 0 && floor === seasonBest,
    };
  });
}
