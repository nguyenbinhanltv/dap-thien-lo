import { type LocalShape, registerCollision, type Shape } from '@dtl/shared';
import { type ArchFile, archShapesFrom, type InstFile, propShapesFrom, registerCodeShapes } from './colliders.core';
import archSect from '../data/colliders/arch_sect.boxes.json';
import libJson from '../data/colliders/lib.json';
import extraLib from '../data/colliders/extra-lib.json';
import vanLam from '../data/colliders/van_lam.inst.json';
import doKiepBacHoang from '../data/colliders/do_kiep_bac_hoang.inst.json';

/**
 * Collider 3D của prop theo level (COL-1 / C-2). Client và server cùng nạp ở đây khi import `@dtl/content`, cùng dữ liệu → dự đoán khớp.
 * - `lib.json`: hình cục bộ theo asset (sinh từ GLB bằng `pnpm colliders:lib`, `overrides.json` ghi tay).
 * - `<level>.inst.json`: vị trí prop đã rải (bake từ `allProps` của client bằng `pnpm colliders:bake`).
 * Tập hình khóa theo `levelId` (Kiếm Trủng dùng chung địa hình Vân Lam nhưng là level riêng; danh sách prop dùng chung với Vân Lam như `allPropsRaw`).
 */
/** `lib.json` (sinh từ GLB) + `extra-lib.json` (hình ghi tay cho đồ dựng bằng mã: cây phong, thân cây vườn…, id `x_*`). */
export const COLLIDER_LIB = { ...libJson, ...extraLib } as unknown as Record<string, LocalShape[]>;

/** Level → file prop đã bake (kiếm cắm Kiếm Trủng, vườn Lạc Kiếm… nằm trong cùng file qua `extraInstances`). */
export const INST_BY_LEVEL: Record<string, InstFile> = {
  van_lam: vanLam,
  do_kiep_bac_hoang: doKiepBacHoang,
} as Record<string, InstFile>;

/** Hình thế giới của mọi prop một level (hàm thuần, dùng cho test và công cụ). */
export function propShapesOf(level: string, lib: Record<string, LocalShape[]> = COLLIDER_LIB): Shape[] {
  return propShapesFrom(INST_BY_LEVEL[level], lib);
}

for (const level of Object.keys(INST_BY_LEVEL)) registerCollision(level, propShapesOf(level));

/** Level → hộp kiến trúc gộp (arch_*): khóa theo level đang dùng kiến trúc đó. */
export const ARCH_BY_LEVEL: Record<string, ArchFile[]> = {
  van_lam: [archSect as unknown as ArchFile],
};

for (const level of Object.keys(ARCH_BY_LEVEL)) registerCollision(level, archShapesFrom(ARCH_BY_LEVEL[level] ?? []));

for (const level of ['van_lam', 'gioi_tri']) registerCodeShapes(level);
