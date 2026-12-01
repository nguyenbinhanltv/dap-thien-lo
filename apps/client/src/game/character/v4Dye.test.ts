import { describe, expect, it } from 'vitest';
import { hexToLinear } from '@dtl/shared';
import { v4DyeMask, v4MainDye } from './v4Dye';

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

describe('v4MainDye (màu áo chính của nhân vật v4)', () => {
  const DYES = new Map([
    ['attire_sect', { hex: '#3B6584' }],
    ['wood_cinnabar', { hex: '#9D392E' }],
  ]);
  it('đồ khởi đầu: màu đạo bào khác mặc định thì nhuộm, mặc định/lạ thì giữ màu gốc', () => {
    expect(v4MainDye({ dye: 'wood_cinnabar' }, DYES, 'attire_sect')).toBe('#9D392E');
    expect(v4MainDye({ dye: 'attire_sect' }, DYES, 'attire_sect')).toBeNull();
    expect(v4MainDye({ dye: 'khong_co' }, DYES, 'attire_sect')).toBeNull();
  });
  it('mặc bộ giữ màu riêng, trừ khi có nhuộm tủ ngoại trang; skin toàn thân không nhuộm', () => {
    expect(v4MainDye({ dye: 'wood_cinnabar', set: 'set_dan_tam' }, DYES, 'attire_sect')).toBeNull();
    expect(v4MainDye({ dye: 'attire_sect', set: 'set_dan_tam', tint: { hex: '#55475F' } }, DYES, 'attire_sect')).toBe('#55475F');
    expect(v4MainDye({ dye: 'wood_cinnabar', skin: 'set_skin_varkessa', tint: { hex: '#55475F' } }, DYES, 'attire_sect')).toBeNull();
  });
});
