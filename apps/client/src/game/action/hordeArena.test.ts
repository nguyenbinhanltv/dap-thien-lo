import { describe, expect, it, vi } from 'vitest';

// lớp dựng hình cần DOM/GPU; ở đây chỉ kiểm phần thuần (mép bãi, chỗ đặt vật cảnh)
vi.mock('../core/assets', () => ({ assets: {} }));

import { arenaEdgeDist, HORDE_ARENA, hordeArenaPlaces } from './hordeArena';

const HALF = 22;

describe('arenaEdgeDist (mép bãi Biển Quái)', () => {
  it('tâm ở trong, mép thẳng cách giới hạn chạy đúng `pad`, ngoài xa thì dương', () => {
    expect(arenaEdgeDist(0, 0, HALF)).toBeLessThan(-HALF);
    expect(arenaEdgeDist(HALF, 0, HALF)).toBeCloseTo(-HORDE_ARENA.pad, 6);
    expect(arenaEdgeDist(0, -HALF, HALF)).toBeCloseTo(-HORDE_ARENA.pad, 6);
    expect(arenaEdgeDist(HALF + 5, 0, HALF)).toBeCloseTo(5 - HORDE_ARENA.pad, 6);
  });

  it('bốn góc vuông thật của vùng chạy chỉ lấn ra vành loang dưới 1 m', () => {
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const d = arenaEdgeDist(sx * HALF, sz * HALF, HALF);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThan(1);
    }
  });
});

describe('hordeArenaPlaces (rặng vật cảnh quanh bãi)', () => {
  const places = hordeArenaPlaces(HALF);

  it('xác định theo seed, đủ dày', () => {
    expect(hordeArenaPlaces(HALF)).toEqual(places);
    expect(hordeArenaPlaces(HALF, 7)).not.toEqual(places);
    expect(places.length).toBeGreaterThan(30);
  });

  it('mọi vật nằm ngoài vùng chạy (không model nào đứng trong chỗ quái và người chơi đi được) và trong mặt giấy', () => {
    for (const p of places) {
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeGreaterThan(HALF + 1.5);
      expect(arenaEdgeDist(p.x, p.z, HALF)).toBeGreaterThan(2.3);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(HORDE_ARENA.size / 2 - 5);
    }
  });

  it('phía nam (phía camera) chỉ có đá thấp: vật cao ở đó che vùng chạy', () => {
    const south = places.filter((p) => p.z > HALF && Math.abs(p.x) < p.z * 0.8);
    expect(south.length).toBeGreaterThan(2);
    for (const p of south) expect(p.asset).toBe('prop_pf_da_thai_ho');
  });
});
