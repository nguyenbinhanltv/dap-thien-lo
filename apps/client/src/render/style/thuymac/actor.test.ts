import { describe, expect, it } from 'vitest';
import { THUYMAC } from './env';
import { TM_INK_COLOR, tmInkScale, tmLevel } from './actor';

describe('thuymac actor', () => {
  it('chỉ hai bậc: bóng ~0,62, sáng ~1', () => {
    expect(tmLevel(0.3)).toBeCloseTo(0.62, 2);
    expect(tmLevel(1.0)).toBeCloseTo(1.0, 2);
  });
  it('nhấn sáng bị chặn trần', () => {
    expect(tmLevel(3)).toBeLessThanOrEqual(1.36);
    expect(tmLevel(1.3)).toBeGreaterThan(tmLevel(1.0));
  });
  it('viền mực đúng màu và co theo cỡ màn hình', () => {
    expect(TM_INK_COLOR).toBe(parseInt(THUYMAC.ink.slice(1), 16));
    expect(tmInkScale(720)).toBeGreaterThan(tmInkScale(1440));
    expect(tmInkScale(10)).toBe(1.6);
    expect(tmInkScale(9999)).toBe(0.75);
  });
});
