// Thân Pháp theo hướng tu (TP-3): MỘT bảng dữ liệu quyết định hướng nào chạy lớp riêng nào. Thay `isKiemTu` (TP-1 chỉ Kiếm tu): thêm hướng mới = thêm một dòng ở
// `PATH_TP`, không sửa chỗ dùng (07/12: đã gỡ idle hiếm và pose `_tp` cùng pose IK). Tách khỏi `animFx.ts` để các file chỉ cần cờ không phải nạp `@dtl/content`.
import { pathOf } from '@dtl/content';

export interface PathTp {
  /** Nét kéo lưỡi ở đường chém (chỉ hướng có lưỡi: kiếm, đao). */
  smear: boolean;
  /** Dáng lướt thấp khi chạy (chúi thân + hạ hông). */
  glide: boolean;
  /** Cut-in chiêu cuối (khựng + tranh Codex theo bộ trang phục); chỉ Kiếm tu trong TP-1. */
  cutin: boolean;
}

/** Hướng tu đã bật Thân Pháp riêng (khóa = `PathDef.id` trong paths.json). Hướng không có dòng chỉ nhận lớp chung. */
export const PATH_TP: Readonly<Record<string, PathTp>> = {
  kiem_tu: { smear: true, glide: true, cutin: true },
};

/** Hướng tu (khóa `PATH_TP`) của công pháp `method`, hoặc undefined nếu hướng đó chưa bật Thân Pháp riêng (khóa trống/lạ cũng undefined). */
export function tpPathOf(method: string | undefined): string | undefined {
  const id = pathOf(method)?.id;
  return id && PATH_TP[id] ? id : undefined;
}
