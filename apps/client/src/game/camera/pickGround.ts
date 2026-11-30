import { groundAt } from '../../base/levelCtx';

/**
 * Hàm "mặt để chọn" cho tia chuột (chuột phải đi tới, ngắm chiêu): mặt đất của level. (Mặt ván cầu treo Lạc Kiếm đã gỡ cùng bản đồ Vân Lam ở X5b.)
 * Chỉ client (ý định); server vẫn tự quyết vị trí.
 */
export function pickGround(_player: { x: number; y: number; z: number }): (x: number, z: number) => number {
  return groundAt;
}
