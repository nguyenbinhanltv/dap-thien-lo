// Truyền Tống Trận và điểm đánh dấu (M-4). Hằng số, bảng trận, kiểu tin nhắn dùng chung server và client.

export type { TelePad } from './teleport.types';
import type { TelePad } from './teleport.types';

/** Bảng Truyền Tống Trận: rỗng từ X5b (các trận Vân Lam đã gỡ cùng bản đồ). Id dùng làm khóa lưu DB: đừng đổi tên khi thêm trận mới. */
export const TELE_PADS: readonly TelePad[] = [];

export const TELE_PAD = new Map(TELE_PADS.map((p) => [p.id, p]));
/** Trận mở sẵn cho mọi nhân vật. Đoạn Mạch Cổ Cốc không mở sẵn: vào lần đầu cần mở khóa dm_tp_tram (nhiệm vụ chương 2 của E2-H; thử bằng `/gm tele dm_tp_tram`), tới nơi thì trận tự mở. */
export const TELE_FREE: readonly string[] = [];



// ---- Điểm đánh dấu ----

/** Giãn tối thiểu giữa hai lệnh đặt/xóa (ms). */
export const MARK_GAP_MS = 1000;
/** Điểm đánh dấu tự hết hạn sau chừng này (ms). */
export const MARK_TTL_MS = 10 * 60_000;

export interface MarkCmd {
  /** Xóa điểm đánh dấu của mình. */
  clear?: boolean;
  x?: number;
  z?: number;
}

export interface MarkInfo {
  /** Id nhân vật người đặt. */
  id: number;
  name: string;
  x: number;
  z: number;
  own: boolean;
}

/** Server → client (S.MARK): toàn bộ điểm đánh dấu mình đang thấy (của mình và đồng đội cùng room). */
export interface MarkMsg {
  marks: MarkInfo[];
}

/** Điểm (x, z) hợp lệ để đánh dấu: số hữu hạn nằm trong vùng chơi. */
export function validMark(x: unknown, z: unknown, b: { x0: number; z0: number; x1: number; z1: number }): x is number {
  return (
    typeof x === 'number' &&
    typeof z === 'number' &&
    Number.isFinite(x) &&
    Number.isFinite(z) &&
    x >= b.x0 &&
    x <= b.x1 &&
    z >= b.z0 &&
    z <= b.z1
  );
}

/** Trận đứng trên bản đồ của `level` (vẽ mô hình, vẽ lên bản đồ lớn). Trận ở level khác có tọa độ của level đó nên không được vẽ ở đây. */
export function padsOfLevel(level: string): TelePad[] {
  return TELE_PADS.filter((p) => p.level === level);
}
