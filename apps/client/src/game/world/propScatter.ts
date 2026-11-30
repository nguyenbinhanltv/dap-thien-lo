import { propsOf, terrainOf } from '@dtl/shared';

/**
 * Danh sách prop theo level: prop điểm nhấn đặt tay (`propsOf`, shared) đặt lên địa hình của level. (Bộ rải tự động của bản đồ Vân Lam — cây, đá, kiếm gãy
 * Kiếm Trủng — đã gỡ ở X5b.)
 */
export interface PropInstance {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
  /** Tỉ lệ chiều cao thêm (cây: 0,9–1,12); không có thì bằng 1. */
  sy?: number;
  /** Sắc độ nhẹ theo từng cây: nhân vào màu (cây). */
  tint?: [number, number, number];
  /** Nghiêng quanh trục ngang (rad) sau khi xoay `yaw`: cột đổ, tượng nghiêng (E4-I). */
  lean?: number;
}

/** Mọi instance prop của level (điểm nhấn). Tính một lần theo level. */
export function allProps(level: string): PropInstance[] {
  let list = levelCache.get(level);
  if (!list) {
    const raw = propsOf(level);
    const tr = raw.length ? terrainOf(level) : null;
    list = raw.map((h) => ({ id: h.id, x: h.x, y: tr!.heightAt(h.x, h.z), z: h.z, yaw: h.yaw, s: h.s }));
    levelCache.set(level, list);
  }
  return list;
}
const levelCache = new Map<string, PropInstance[]>();

/** Quên danh sách prop đã dựng của một level (chế độ chỉnh phòng tập, chỉ bản dev: bố cục vừa đổi, lần vào kế phải đọc lại). */
export function forgetProps(level: string): void {
  levelCache.delete(level);
}
