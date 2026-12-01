import { describe, expect, it } from 'vitest';
import { registerCollision } from '@dtl/shared';
import { walkableGround } from './walkableGround';

const flat = () => 0;

describe('walkableGround (COL-1)', () => {
  it('bậc thang: lấy mặt bậc cao hơn địa hình, đỉnh quá tầm bước thì bỏ qua', () => {
    registerCollision('walkable_test', [
      { k: 'box', x: 0, z: 0, hx: 1, hz: 1, y0: -1, y1: 0.3, yaw: 0 },
      { k: 'box', x: 5, z: 0, hx: 1, hz: 1, y0: -1, y1: 3, yaw: 0 },
    ]);
    const g = walkableGround(0, 'walkable_test', flat);
    expect(g(0, 0)).toBeCloseTo(0.3, 3);
    expect(g(5, 0)).toBeCloseTo(0, 3); // đỉnh cao hơn tầm bước: không đứng được
    expect(g(20, 20)).toBeCloseTo(0, 5);
  });
});
