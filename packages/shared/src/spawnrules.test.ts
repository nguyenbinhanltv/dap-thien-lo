import { describe, expect, it } from 'vitest';
import { AOI_BOSS_IN, AOI_BOSS_OUT, AOI_IN, AOI_OUT, aoiVisible } from './index';

describe('AOI', () => {
  it('vào ở AOI_IN, ra ở AOI_OUT (độ trễ), boss rộng hơn', () => {
    const d = (r: number) => r * r;
    expect(aoiVisible(d(AOI_IN - 1), false, false)).toBe(true);
    expect(aoiVisible(d(AOI_IN + 1), false, false)).toBe(false);
    expect(aoiVisible(d(AOI_IN + 1), true, false)).toBe(true);
    expect(aoiVisible(d(AOI_OUT + 1), true, false)).toBe(false);
    expect(aoiVisible(d(AOI_BOSS_IN - 1), false, true)).toBe(true);
    expect(aoiVisible(d(AOI_BOSS_OUT + 1), true, true)).toBe(false);
    expect(AOI_OUT).toBeGreaterThan(AOI_IN);
    // client dựng model quái thường trong MON_NEAR = 100 m, boss trong BOSS_NEAR = 190 m (entities.ts): server phải gửi xa hơn, kèm biên
    expect(AOI_IN).toBeGreaterThanOrEqual(110);
    expect(AOI_BOSS_IN).toBeGreaterThanOrEqual(200);
    // camera chéo thấy tối đa ~45 m sâu; phòng boss khổng lồ ISO_DIST_MUL = 1,4 → ~63 m: AOI thường phải rộng hơn nhiều lần
    expect(AOI_IN).toBeGreaterThan(63 * 1.5);
  });
});
