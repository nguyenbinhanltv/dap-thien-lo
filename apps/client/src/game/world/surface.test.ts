import { describe, expect, it } from 'vitest';
import { registerTerrain } from '@dtl/shared';
import { setActiveLevel } from '../../base/levelCtx';
import { ROCK_SLOPE, SURFACES, surfaceAt, WOOD_ZONES } from './surface';

// Địa hình thử phẳng 60 m (địa hình Vân Lam, sân lát tông môn, cầu treo, đường mòn, bờ hồ đã gỡ ở X5b).
registerTerrain({
  id: 'test_surface',
  seed: 5,
  size: 4096,
  margin: 24,
  natural: { freq: 0.002, baseOct: 2, ridgeOct: 1, level: 60, baseAmp: 0, ridgeAmp: 0, maskFreq: 0.001, maskOct: 1, maskLo: 0, maskHi: 1 },
  features: [],
  colliders: [],
});
setActiveLevel('test_surface');

describe('surfaceAt', () => {
  it('level bí cảnh luôn là nền đá', () => {
    expect(surfaceAt(900, 1000, 'stone')).toBe('stone');
  });
  it('mặt đất phẳng ngoài trời là cỏ', () => {
    expect(surfaceAt(2088, 2500)).toBe('grass');
  });
  it('hằng số: ngưỡng dốc đá hợp lý, sáu chất liệu, chưa có sàn gỗ', () => {
    expect(ROCK_SLOPE).toBeGreaterThan(0.3);
    expect(SURFACES).toHaveLength(6);
    expect(WOOD_ZONES).toEqual([]);
  });
});
