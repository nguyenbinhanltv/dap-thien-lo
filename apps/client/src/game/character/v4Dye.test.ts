import { describe, expect, it } from 'vitest';
import { hexToLinear } from '@dtl/shared';
import { v4DyeMask } from './v4Dye';

const m = (hex: string): number => v4DyeMask(...hexToLinear(hex));

describe('v4DyeMask (nhuộm một kênh áo de_tu theo màu texel)', () => {
  it('áo ngà và xám sáng được nhuộm', () => {
    expect(m('#eee8da')).toBeGreaterThan(0.9);
    expect(m('#c9ccc6')).toBeGreaterThan(0.9);
    expect(m('#9ea39d')).toBeGreaterThan(0.9);
  });
  it('da hồng, tóc, đai/viền tối và khóa vàng không bị nhuộm', () => {
    expect(m('#f0a58f')).toBeLessThan(0.1);
    expect(m('#3a3a3a')).toBeLessThan(0.1);
    expect(m('#1f1c1b')).toBeLessThan(0.05);
    expect(m('#d9b030')).toBeLessThan(0.1);
  });
});
