// E1-A: đa level — dựng level giả lập (đảo nổi + khu phẳng) để chứng minh `terrainOf`, `heightAt`, `stepMove` theo từng level.
// (Bản đối chiếu bit-for-bit với địa hình Vân Lam đã gỡ cùng bản đồ ở X5b.)
import { describe, expect, it } from 'vitest';
import type { TerrainDef } from './level';
import { registerTerrain, terrainOf } from './terrain';
import { type MoveState, stepMove } from './movement';

describe('E1-A: nhiều level', () => {
  const ISLE: TerrainDef = {
    id: 'test_isle',
    seed: 777,
    size: 1024,
    margin: 8,
    natural: { freq: 0.002, baseOct: 3, ridgeOct: 2, level: 0, baseAmp: 0, ridgeAmp: 0, maskFreq: 0.001, maskOct: 1, maskLo: 0, maskHi: 1 },
    islands: [
      { x: 300, z: 300, r: 60, edge: 20, y: 400 },
      { x: 700, z: 600, r: 80, edge: 30, y: 420 },
    ],
    voidFloor: -200,
    features: [{ id: 'altar', x: 300, z: 300, y: 405, flatR: 15, outerR: 40, round: true }],
    play: { cx: 512, cz: 512, half: 400, wallH: 100 },
    biomes: [{ feature: 'altar', biome: 'sect', min: 0.5 }],
    colliders: [{ x: 320, z: 300, r: 3 }],
  };
  const isle = registerTerrain(ISLE);

  it('terrainOf trả địa hình riêng theo level, level lạ ném lỗi', () => {
    expect(terrainOf('test_isle')).toBe(isle);
    expect(terrainOf({ id: 'x', terrain: 'test_isle' })).toBe(isle);
    expect(() => terrainOf('khong_co')).toThrow(/khong_co/);
  });

  it('độ cao theo level: đảo cao, khoảng trống thấp, khu phẳng, tất định', () => {
    expect(isle.heightAt(300, 350)).toBeCloseTo(400, 6);
    expect(isle.heightAt(300, 300)).toBeCloseTo(405, 6);
    expect(isle.heightAt(450, 450)).toBeCloseTo(-200, 6);
    expect(isle.heightAt(700, 600)).toBeCloseTo(420, 6);
    expect(isle.heightAt(123.4, 567.8)).toBe(isle.heightAt(123.4, 567.8));
    expect(isle.biomeAt(300, 300)).toBe('sect');
    expect(isle.biomeAt(700, 600)).toBe('wild');
    expect(isle.inWater(300, 300)).toBe(false);
    expect(isle.groundAt(450, 450)).toBe(-200);
  });

  it('stepMove theo level: collider, lề thế giới và ranh vùng chơi của level đó', () => {
    const ctx = { canFly: false, frozen: false, speedMul: 1, terrain: isle };
    // yaw 0: mx = +1 đi về +x
    const s: MoveState = { x: 300, y: 405, z: 300, vy: 0, grounded: true, flying: false };
    for (let i = 0; i < 100; i++) stepMove(s, { s: i, mx: 1, mz: 0, yaw: 0, f: 0 }, ctx);
    expect(s.x).toBeLessThanOrEqual(320 - 3 - 0.5 + 1e-6);
    // bay ra xa: dừng ở chân vách của level (half 400 → vách 390)
    const f: MoveState = { x: 512, y: 100, z: 512, vy: 0, grounded: false, flying: true };
    for (let i = 0; i < 2000; i++) stepMove(f, { s: i, mx: 0, mz: -1, yaw: 0, f: 2 }, { ...ctx, canFly: true });
    expect(isle.playDist(f.x, f.z)).toBeLessThanOrEqual(isle.playWall + 1e-6);
    expect(Math.abs(f.z - 512)).toBeGreaterThan(300);
    // collider của level khác không áp ở level này
    const open = registerTerrain({ ...ISLE, id: 'test_open', size: 4096, margin: 24, play: undefined, colliders: [] });
    const t: MoveState = { x: 2048, y: 0, z: 2040, vy: 0, grounded: true, flying: false };
    for (let i = 0; i < 200; i++)
      stepMove(t, { s: i, mx: 0, mz: 1, yaw: 0, f: 0 }, { canFly: false, frozen: false, speedMul: 1, terrain: open });
    expect(t.z).toBeLessThan(2000);
  });
});
