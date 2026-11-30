import { describe, expect, it } from 'vitest';
import {
  collisionOf,
  SANDBOX_LEVEL,
  STAGE_ARENA_RINGS,
  STAGE_BUC_RISE,
  STAGE_CENTER,
  STAGE_CROWD,
  STAGE_EXIT,
  STAGE_FX_TILES,
  STAGE_HALF,
  STAGE_PROPS,
  STAGE_RULER,
  STAGE_SPAWN,
  STAGE_ZONES,
  sandboxSpawnAt,
  sandboxStandAt,
  dv2RulerAt,
  STAGE_WAVE_ARC,
  STAGE_ALLY_SLOTS,
  dv2Zone,
  type MoveInput,
  type MoveState,
  PLAYER_RADIUS,
  SBX_PROP_DEFS,
  stepMove,
  terrainOf,
} from '@dtl/shared';
import { LEVELS } from './index';

const T = terrainOf(SANDBOX_LEVEL);
const ctx = { canFly: false, frozen: false, speedMul: 1, terrain: T, collision: collisionOf(SANDBOX_LEVEL) };
let seq = 0;
const inp = (mx: number, mz: number): MoveInput => ({ s: ++seq, mx, mz, yaw: 0, f: 0 });

function at(x: number, z: number): MoveState {
  return { x, y: T.groundAt(x, z), z, vy: 0, grounded: true, flying: false };
}
describe('Sandbox v2: level và layout', () => {
  it('sân khấu trận: 10 điểm địch trong sàn đấu phía bắc, 4 chỗ phe ta phía nam, đợt quái dùng điểm vòng cung', () => {
    const a = dv2Zone('arena');
    expect(STAGE_WAVE_ARC).toHaveLength(10);
    for (const p of STAGE_WAVE_ARC) {
      expect(Math.hypot(p.x - a.x, p.z - a.z)).toBeLessThanOrEqual(a.r! - 1);
      expect(p.z).toBeLessThan(a.z);
    }
    for (const p of STAGE_ALLY_SLOTS) {
      expect(Math.hypot(p.x - a.x, p.z - a.z)).toBeLessThanOrEqual(a.r! - 1);
      expect(p.z).toBeGreaterThan(a.z);
    }
    const w = [0, 1, 2].map((i) => sandboxSpawnAt(i, 3, false));
    expect(new Set(w.map((p) => `${p.x}|${p.z}`)).size).toBe(3);
  });

  it('level dien_vo_v2 là phòng tập riêng, spawn/exit khớp hằng số', () => {
    const d = LEVELS[SANDBOX_LEVEL]!.dungeon!;
    expect(d.practice && d.private).toBe(true);
    expect(d.spawn).toEqual(STAGE_SPAWN);
    expect(d.exit).toEqual(STAGE_EXIT);
    expect(d.center).toEqual(STAGE_CENTER);
    expect(d.bound!).toBeGreaterThan(STAGE_HALF);
  });

  it('mười khu, giữ sáu id cũ, khu nào cũng nằm trong sàn 56 × 56', () => {
    expect(STAGE_ZONES.map((z) => z.id).sort()).toEqual(['arena', 'boss', 'cong', 'dam', 'fx', 'light', 'props', 'stage', 'thuoc', 'xuong']);
    for (const z of STAGE_ZONES) {
      const hx = z.r ?? z.hx ?? 0;
      const hz = z.r ?? z.hz ?? 0;
      expect(Math.abs(z.x - hx - STAGE_CENTER.x), z.id).toBeLessThanOrEqual(STAGE_HALF);
      expect(Math.abs(z.x + hx - STAGE_CENTER.x), z.id).toBeLessThanOrEqual(STAGE_HALF);
      expect(Math.abs(z.z - hz - STAGE_CENTER.z), z.id).toBeLessThanOrEqual(STAGE_HALF);
      expect(Math.abs(z.z + hz - STAGE_CENTER.z), z.id).toBeLessThanOrEqual(STAGE_HALF);
    }
  });

  it('sàn đấu và hố boss không chồng nhau; quái gọi ra nằm trong khu', () => {
    const a = dv2Zone('arena');
    const b = dv2Zone('boss');
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((a.r ?? 0) + (b.r ?? 0));
    for (const boss of [false, true]) {
      const z = dv2Zone(boss ? 'boss' : 'arena');
      for (const n of [1, 3, 8, 20]) for (let i = 0; i < n; i++) {
        const p = sandboxSpawnAt(i, n, boss);
        expect(Math.hypot(p.x - z.x, p.z - z.z)).toBeLessThanOrEqual((z.r ?? 0) - 1 + 1e-6);
      }
    }
    for (const id of STAGE_ZONES.map((z) => z.id)) {
      const p = sandboxStandAt(id);
      expect(Math.abs(p.x - STAGE_CENTER.x)).toBeLessThanOrEqual(STAGE_HALF);
      expect(Math.abs(p.z - STAGE_CENTER.z)).toBeLessThanOrEqual(STAGE_HALF);
    }
  });

  it('bục boss: collider đi được khớp mặt bục (ép về STAGE_BUC_RISE), đi từ nam vào giữa bục thì đứng trên mặt bục', () => {
    const b = dv2Zone('boss');
    const st = at(b.x, b.z + 11);
    for (let i = 0; i < 400 && st.z > b.z; i++) stepMove(st, inp(0, 1), ctx); // mz = +1 đi về phía bắc (-z)
    // đã đi vào giữa bục (z gần tâm) và chân nằm trên mặt bục
    expect(Math.abs(st.z - b.z)).toBeLessThan(1.5);
    expect(st.y - T.groundAt(st.x, st.z)).toBeCloseTo(STAGE_BUC_RISE, 1) // mặt bục = đất tại tâm + 0,1; đất lệch nhẹ quanh tâm;
    // mép ngoài đĩa (r = 8) vẫn là đất
    expect(collisionOf(SANDBOX_LEVEL).standY(b.x, b.z + 8, 5)).toBe(-Infinity);
  });

  it('hố đám đông có 12 điểm trong khu, cách nhau ≥ 3 m', () => {
    const z = dv2Zone('dam');
    expect(STAGE_CROWD).toHaveLength(12);
    for (const p of STAGE_CROWD) {
      expect(Math.abs(p.x - z.x)).toBeLessThanOrEqual((z.hx ?? 0) - 1);
      expect(Math.abs(p.z - z.z)).toBeLessThanOrEqual((z.hz ?? 0) - 1);
    }
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) expect(Math.hypot(STAGE_CROWD[i]!.x - STAGE_CROWD[j]!.x, STAGE_CROWD[i]!.z - STAGE_CROWD[j]!.z)).toBeGreaterThanOrEqual(3 - 1e-9);
  });

  it('đường thước dài 26 m, vòng thước nằm trong sàn đấu, bốn tấm nền mẫu 3 × 3 trong tường FX', () => {
    expect(STAGE_RULER.marks.at(-1)).toBe(26);
    expect(STAGE_RULER.z0 - 26).toBeGreaterThanOrEqual(STAGE_CENTER.z - STAGE_HALF);
    expect(dv2RulerAt(26).z).toBe(STAGE_RULER.z0 - 26);
    expect(Math.max(...STAGE_ARENA_RINGS)).toBe(dv2Zone('arena').r);
    const fx = dv2Zone('fx');
    expect(STAGE_FX_TILES.map((t) => t.id)).toEqual(['dark', 'light', 'grass', 'snow']);
    for (const t of STAGE_FX_TILES) {
      expect(t.size).toBe(3);
      expect(Math.abs(t.x - fx.x) + t.size / 2).toBeLessThanOrEqual(fx.hx!);
      expect(Math.abs(t.z - fx.z) + t.size / 2).toBeLessThanOrEqual(fx.hz!);
    }
  });

  it('mọi vật thể có kích thước trong bảng và nằm trong sàn; vật chặn không đè sàn đấu/hố boss', () => {
    for (const p of STAGE_PROPS) {
      expect(SBX_PROP_DEFS[p.id], p.id).toBeDefined();
      expect(Math.abs(p.x - STAGE_CENTER.x), p.id).toBeLessThanOrEqual(STAGE_HALF);
      expect(Math.abs(p.z - STAGE_CENTER.z), p.id).toBeLessThanOrEqual(STAGE_HALF);
      if (!SBX_PROP_DEFS[p.id]!.block) continue;
      for (const id of ['arena', 'boss'] as const) {
        const z = dv2Zone(id);
        expect(Math.hypot(p.x - z.x, p.z - z.z), `${p.id} trong ${id}`).toBeGreaterThan((z.r ?? 0) - 0.5);
      }
    }
  });

});

describe('Sandbox v2: bot đi qua dốc, bậc, tường (stepMove dùng chung với server)', () => {
  it('trụ cổng chặn; đi giữa hai trụ (thông thủy 3,2 m) tới sát tường nam', () => {
    // yaw 0: mz = -1 là đi nam (+z). Đâm thẳng vào trụ cổng trái (tâm x = 1298, sâu 1,5 m quanh z = 1010,4).
    const s = at(1298, 1004);
    for (let i = 0; i < 60; i++) stepMove(s, inp(0, -1), ctx);
    expect(s.z).toBeLessThan(1010.4 - 0.75 - PLAYER_RADIUS + 0.05);
    // Giữa hai trụ: lọt qua cổng, dừng trước tường nam (mép trong z = 1013).
    const s2 = at(1300, 1004);
    for (let i = 0; i < 60; i++) stepMove(s2, inp(0, -1), ctx);
    expect(s2.z).toBeGreaterThan(1011);
    expect(s2.z).toBeLessThanOrEqual(STAGE_CENTER.z + STAGE_HALF - PLAYER_RADIUS + 0.01);
  });

  it('bốn tường bao: đi thẳng ra mọi hướng không vượt ra ngoài sàn', () => {
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [mx, mz] of dirs) {
      for (const [sx, sz] of [
        [1300, 985],
        [1290, 1000],
      ]) {
        const s = at(sx!, sz!);
        for (let i = 0; i < 400; i++) stepMove(s, inp(mx, mz), ctx);
        expect(Math.abs(s.x - STAGE_CENTER.x), `${mx},${mz}`).toBeLessThanOrEqual(STAGE_HALF + 0.01);
        expect(Math.abs(s.z - STAGE_CENTER.z), `${mx},${mz}`).toBeLessThanOrEqual(STAGE_HALF + 0.01);
      }
    }
    expect(PLAYER_RADIUS).toBeGreaterThan(0);
  });

  it('hố đám đông: vào được qua lối bắc, tường thấp chặn các cạnh khác', () => {
    const z = dv2Zone('dam');
    const s = at(z.x, z.z - z.hz! - 3);
    for (let i = 0; i < 40; i++) stepMove(s, inp(0, -1), ctx); // đi nam (+z) qua lối vào
    expect(s.z).toBeGreaterThan(z.z - 1);
    const e = at(z.x + z.hx! - 2, z.z);
    for (let i = 0; i < 60; i++) stepMove(e, inp(1, 0), ctx); // đi đông: tường chặn
    expect(e.x).toBeLessThan(z.x + z.hx! - PLAYER_RADIUS + 0.01);
    for (const p of STAGE_CROWD) expect(collisionOf(SANDBOX_LEVEL).standY(p.x, p.z, 1e9)).toBe(-Infinity);
  });

  it('chạy dọc Đường Thước 26 m không bị chặn (trụ đo đặt lệch 0,7 m)', () => {
    const s = at(STAGE_RULER.x, STAGE_RULER.z0);
    for (let i = 0; i < 90; i++) stepMove(s, inp(0, 1), ctx);
    expect(s.z).toBeLessThan(STAGE_RULER.z0 - 25);
  });
});
