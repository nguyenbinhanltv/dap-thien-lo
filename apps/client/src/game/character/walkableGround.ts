// Mặt đứng hiệu dụng của level hiện tại, cho công cụ gỡ lỗi (animLab, animWorkshop) đo độ cao bàn chân.
import { collisionOf, STEP_UP } from '@dtl/shared';
import { groundAt as terrainGround, levelId } from '../../base/levelCtx';

/** Hàm độ cao mặt đứng được tại (x, z). */
export type GroundFn = (x: number, z: number) => number;

/**
 * Mặt đứng hiệu dụng của level hiện tại (COL-1): max(địa hình, mặt đi được 3D như bậc thang, cầu, mặt đá) mà đỉnh không cao
 * quá `footY + STEP_UP`, đúng công thức `stepMove` dùng cho vị trí chân.
 */
export function walkableGround(footY: number, level: string = levelId(), terrain: GroundFn = terrainGround): GroundFn {
  const col = collisionOf(level);
  if (!col.size) return terrain;
  const maxTop = footY + STEP_UP;
  return (x, z) => Math.max(terrain(x, z), col.standY(x, z, maxTop));
}
