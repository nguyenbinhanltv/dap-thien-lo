// Địa hình phẳng cho test của gói shared (X5b: thay địa hình Vân Lam đã gỡ). Chỉ test import file này.
import { registerTerrain } from './terrain';

export const TEST_FLAT = registerTerrain({
  id: 'test_flat',
  seed: 20261130,
  size: 4096,
  margin: 24,
  natural: { freq: 0.002, baseOct: 2, ridgeOct: 1, level: 60, baseAmp: 0, ridgeAmp: 0, maskFreq: 0.001, maskOct: 1, maskLo: 0, maskHi: 1 },
  features: [],
  colliders: [{ x: 2048, z: 2004, r: 6 }], // một vật cản tròn cho test va chạm/lướt/ghost
});
export const heightAt = TEST_FLAT.heightAt;
export const groundAt = TEST_FLAT.groundAt;
