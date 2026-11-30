import { WATER_Y } from '@dtl/shared';
import { heightAt, inLakeWater } from '../../base/levelCtx';

/**
 * Chất liệu mặt đất dưới chân, dùng chọn tiếng bước chân (P2-D3). Suy ra từ cùng dữ liệu với mặt nạ vùng của shader
 * mặt đất (render/groundMask.ts: đường mòn, sân lát đá, cát ven hồ) và độ dốc, nên tiếng khớp với thứ người chơi nhìn thấy.
 */
export type Surface = 'stone' | 'grass' | 'dirt' | 'sand' | 'wood' | 'water';

export const SURFACES: readonly Surface[] = ['stone', 'grass', 'dirt', 'sand', 'wood', 'water'];

/** Độ dốc (Δy/Δx) từ đó mặt đất là đá trơ (lớp rock/cliff của shader). */
export const ROCK_SLOPE = 0.7;
/** Độ cao (m) từ đó mặt đất là đá (khớp smoothstep(175, 235) của lớp rock trong render/materials/ground.ts, lấy điểm giữa). */
const ROCK_HEIGHT = 205;

interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * Sàn gỗ đi lên được (cầu, sàn đài). Hiện bản đồ chưa có kiến trúc gỗ đi bộ được (sàn đình ở tông môn là đá),
 * nên danh sách rỗng; thêm vùng vào đây khi có cầu gỗ thì tiếng bước chân tự đổi, không cần sửa nơi khác.
 */
export const WOOD_ZONES: Rect[] = [];

const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/**
 * Chất liệu tại (x, z). `level` 'stone' (bí cảnh) là nền đá. Thứ tự ưu tiên: nước nông > gỗ > sườn dốc/đỉnh cao (đá) > cỏ.
 * (Sân lát tông môn, đường mòn, cát ven hồ, ván cầu treo của bản đồ Vân Lam đã gỡ ở X5b.)
 */
export function surfaceAt(x: number, z: number, level: 'outdoor' | 'stone' = 'outdoor', _y?: number): Surface {
  if (level === 'stone') return 'stone';
  const h = heightAt(x, z);
  // Lội nước: đáy thấp hơn mặt nước của level.
  if (h < WATER_Y - 0.05 && inLakeWater(x, z)) return 'water';
  for (const r of WOOD_ZONES) if (inRect(r, x, z)) return 'wood';
  const sx = (heightAt(x + 1.5, z) - heightAt(x - 1.5, z)) / 3;
  const sz = (heightAt(x, z + 1.5) - heightAt(x, z - 1.5)) / 3;
  // Dốc đứng, hoặc đỉnh núi cao (shader pha lớp rock từ ~175 m): đá trơ.
  if (Math.hypot(sx, sz) > ROCK_SLOPE || h > ROCK_HEIGHT) return 'stone';
  return 'grass';
}
