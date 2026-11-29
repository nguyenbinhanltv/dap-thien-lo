import { describe, expect, it } from 'vitest';
import { dv2SunVec } from './dv2Light';

describe('dv2SunVec', () => {
  it('giữ độ dài, độ cao đúng góc, phương vị 0 là từ phía nam (+z)', () => {
    const [x, y, z] = dv2SunVec(0, 30, 100);
    expect(Math.hypot(x, y, z)).toBeCloseTo(100, 6);
    expect(y).toBeCloseTo(50, 6);
    expect(x).toBeCloseTo(0, 6);
    expect(z).toBeGreaterThan(0);
  });
});
