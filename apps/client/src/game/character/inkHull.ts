// Tham số nét mực dùng chung cho NỀN Sandbox (viền mực của vật trong phòng, `game/world/sandboxRoom.ts`) và phòng thử (`INK_TUNE`).
// Nhân vật người chơi, quái và boss KHÔNG còn viền/tô mực (gỡ 01/12: hiển thị chất liệu gốc), nên lớp `InkHulls` (vỏ viền theo thân có xương) đã xóa.
import { FLAGS } from '../../base/flags';
import { TM_INK_COLOR, tmInkScale } from '../../render/style/thuymac/actor';

/** Bề dày viền (m, không gian thế giới) và màu mực mặc định. */
export const INK_WIDTH = 0.03;
export const INK_COLOR = FLAGS.thuymac ? TM_INK_COLOR : 0x05040a;
/** Hệ số bề dày theo cỡ màn hình: chỉ Thủy Mặc (nét mực co dãn theo độ phân giải); style khác = 1. */
export function inkScreenK(): number {
  return FLAGS.thuymac && typeof window !== 'undefined' ? tmInkScale(window.innerHeight) : 1;
}
/** Phòng thử (khu Phong cách): hệ số nhân bề dày viền, chỉnh lúc chạy; 1 = như thiết kế. Không lưu, không đổi mặc định của game. */
export const INK_TUNE = { width: 1 };
