// Level thử cho test cơ chế (X5b): `test_arena` = nền phẳng 60 m, 4096 m, không vật cản, đăng ký riêng cho test (thay cho bản đồ Vân Lam đã gỡ khỏi dữ liệu).
// SandboxSim dựng trên level này ở toạ độ quanh (2048, 2088); test va chạm tự đăng ký hình riêng bằng `registerCollision`.
// Chỉ vitest.setup.ts và test import file này (không vào bản dựng server).
import { LEVELS } from '@dtl/content';
import { registerTerrain } from '@dtl/shared';

export const TEST_ARENA = 'test_arena';

const terrain = registerTerrain({
  id: TEST_ARENA,
  seed: 20261130,
  size: 4096,
  margin: 24,
  natural: { freq: 0.002, baseOct: 2, ridgeOct: 1, level: 60, baseAmp: 0, ridgeAmp: 0, maskFreq: 0.001, maskOct: 1, maskLo: 0, maskHi: 1 },
  features: [],
  colliders: [],
});
LEVELS[TEST_ARENA] = {
  id: TEST_ARENA,
  spawn: { x: 2048, z: 2088 },
  portals: [],
  zones: [],
  pois: [],
  camps: [],
  spawns: [],
  nodes: [],
} as unknown as (typeof LEVELS)[string];

/** Độ cao mặt đất của level thử (thay cho `groundAt` Vân Lam của @dtl/shared trong test). */
export const groundAt = terrain.groundAt;
