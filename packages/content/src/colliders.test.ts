import { collisionOf, type MoveCtx, type MoveState, type Shape, stepMove, terrainOf } from '@dtl/shared';
import { describe, expect, it } from 'vitest';
import { LEVELS } from './index';
import { COLLIDER_LIB, INST_BY_LEVEL, propShapesOf } from './colliders';

describe('collider prop theo level (COL-1 / C-2)', () => {
  it('mọi level đã bake có hình được đăng ký theo levelId', () => {
    for (const level of ['van_lam']) {
      expect(collisionOf(level).size, level).toBeGreaterThan(50);
    }
  });

  it('mọi id prop trong file bake đều có mục trong lib (hình hoặc rỗng = đi xuyên có chủ ý)', () => {
    const missing = new Set<string>();
    for (const f of Object.values(INST_BY_LEVEL)) for (const id of f.ids) if (!(id in COLLIDER_LIB)) missing.add(id);
    expect([...missing], 'asset thiếu trong lib.json: chạy pnpm colliders:lib').toEqual([]);
  });

  it('áp x, z, yaw, tỉ lệ: trụ thân cây ở đúng chỗ, cao theo tỉ lệ', () => {
    const lib = { t: [{ k: 'cyl' as const, x: 1, z: 0, r: 1, y0: 0, y1: 10 }] };
    // propShapesOf đọc INST_BY_LEVEL; thử trực tiếp bằng một level giả.
    INST_BY_LEVEL.__t = { ids: ['t'], p: [[0, 100, 200, 5, Math.PI / 2, 2]] };
    const [s] = propShapesOf('__t', lib) as Shape[];
    delete INST_BY_LEVEL.__t;
    // yaw 90°: (lx=1,lz=0) → (cos, -sin) = (0, -1) nhân s=2 → x=100, z=198.
    expect(s).toMatchObject({ k: 'cyl', r: 2, y0: 5, y1: 25 });
    expect(s!.x).toBeCloseTo(100, 6);
    expect(s!.z).toBeCloseTo(198, 6);
  });
});

describe('vòng va chạm Vân Lam không rò sang bí cảnh dùng chung địa hình', () => {
  const stuck = (level: string, x: number, z: number): boolean => {
    const g = terrainOf(level).groundAt(x, z);
    const s: MoveState = { x: x - 8, y: terrainOf(level).groundAt(x - 8, z), z, vy: 0, grounded: true, flying: false };
    const ctx: MoveCtx = { canFly: false, frozen: false, speedMul: 1, terrain: terrainOf(level), collision: collisionOf(level) };
    // Chạy thẳng về phía +x (yaw −π/2: hướng tiến = (−sin, −cos) = (+1, 0)) qua tâm trong 3 s.
    for (let k = 0; k < 60; k++) stepMove(s, { s: k, mx: 0, mz: 1, yaw: -Math.PI / 2, f: 0 }, ctx);
    return s.x < x + 4 && Math.abs(s.z - z) < 2 && g > -1e3; // chưa vượt qua tâm
  };

  it('tâm các bí cảnh Vân Lam (1520, 1300) không còn vòng tròn cự kiếm; Kiếm Trủng vẫn có', () => {
    for (const level of ['do_kiep']) {
      expect(terrainOf(level).colliders, level).toEqual([]);
      expect(terrainOf(level).heightAt, level).toBe(terrainOf('van_lam').heightAt); // cùng heightmap, không dựng lại
    }
    for (const level of ['van_lam']) {
      expect(
        terrainOf(level).colliders.some((c) => c.x === 1520 && c.z === 1300 && c.r === 3.4),
        level,
      ).toBe(true);
    }
    // terrainOf nhận cả LevelDef (server): bí cảnh vẫn nhận bản sao sạch
    expect(terrainOf(LEVELS.do_kiep!).colliders).toEqual([]);
  });

  it('chạy thẳng qua tâm: Vân Lam bị cự kiếm chặn, sân độ kiếp đi xuyên được', () => {
    expect(stuck('van_lam', 1520, 1300)).toBe(true);
    expect(stuck('do_kiep', 1520, 1300)).toBe(false);
  });
});
