// Toán hiển thị hồi chiêu của thanh kỹ năng chơi tay (thuần, có test): phần vòng còn tối (0..1) cho biến CSS `--cd`, số giây hiện trên ô.
// Chỉ đọc `ActionSim.cooldowns()` (qua `actionStore`), không quyết định gì.
import type { ActionCooldown } from '@dtl/shared';

/** Phần hồi chiêu còn lại 0..1 (1 = vừa tung, 0 = sẵn sàng); ô trống hoặc không có hồi chiêu = 0. */
export function cdFrac(c: Pick<ActionCooldown, 'left' | 'total'>): number {
  if (!(c.total > 0) || !(c.left > 0)) return 0;
  return Math.min(1, c.left / c.total);
}

/** Số giây hiện trên ô: ≥ 10 s làm tròn lên số nguyên, < 10 s một chữ số thập phân (làm tròn lên), sẵn sàng = rỗng. */
export function cdText(left: number): string {
  if (!(left > 0.05)) return '';
  if (left >= 9.95) return String(Math.ceil(left));
  return (Math.ceil(left * 10) / 10).toFixed(1);
}

export type SlotState = 'empty' | 'cd' | 'mp' | 'ready';

/** Trạng thái ô: trống, đang hồi, thiếu linh lực/tư thế, sẵn sàng. */
export function slotState(c: ActionCooldown | undefined): SlotState {
  if (!c || !c.id) return 'empty';
  if (cdFrac(c) > 0) return 'cd';
  return c.usable ? 'ready' : 'mp';
}

/** Nhãn phím của ô: 1–4 cho Pháp Lệnh, 5 cho tuyệt chiêu. */
export const slotKey = (i: number): string => String(i + 1);
