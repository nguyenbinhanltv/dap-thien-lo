import { describe, expect, it } from 'vitest';
import { countUpValue } from './countup';

describe('countUpValue', () => {
  it('đầu = nguồn, cuối = đích đúng, giữa nằm trong khoảng và đơn điệu', () => {
    expect(countUpValue(100, 500, 0)).toBe(100);
    expect(countUpValue(100, 500, 1)).toBe(500);
    let prev = 100;
    for (let k = 0.1; k < 1; k += 0.1) {
      const v = countUpValue(100, 500, k);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v).toBeLessThanOrEqual(500);
      prev = v;
    }
  });
  it('đếm xuống (tiêu tiền) cũng đơn điệu và trả số nguyên', () => {
    let prev = 900;
    for (let k = 0.1; k < 1; k += 0.1) {
      const v = countUpValue(900, 40, k);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeLessThanOrEqual(prev);
      expect(v).toBeGreaterThanOrEqual(40);
      prev = v;
    }
  });
  it('ease-out: nửa thời gian đã đi quá nửa đường', () => {
    expect(countUpValue(0, 1000, 0.5)).toBeGreaterThan(500);
  });
});
