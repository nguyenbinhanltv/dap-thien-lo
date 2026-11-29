import { describe, expect, it } from 'vitest';
import {
  collisionOf,
  DIEN_VO_V2_LEVEL,
  DV2_ARENA_RINGS,
  DV2_CENTER,
  DV2_CROWD,
  DV2_EXIT,
  DV2_FX_TILES,
  DV2_HALF,
  DV2_PROPS,
  DV2_RULER,
  DV2_SPAWN,
  DV2_STRUCTS,
  DV2_ZONES,
  dienVoV2SpawnAt,
  dienVoV2StandAt,
  dv2RulerAt,
  dv2SurfaceAt,
  dv2Zone,
  type MoveInput,
  type MoveState,
  PLAYER_RADIUS,
  SBX_PROP_DEFS,
  stepMove,
  terrainOf,
} from '@dtl/shared';
import { LEVELS } from './index';

const T = terrainOf(DIEN_VO_V2_LEVEL);
const ctx = { canFly: false, frozen: false, speedMul: 1, terrain: T, collision: collisionOf(DIEN_VO_V2_LEVEL) };
let seq = 0;
const inp = (mx: number, mz: number): MoveInput => ({ s: ++seq, mx, mz, yaw: 0, f: 0 });

function at(x: number, z: number): MoveState {
  return { x, y: T.groundAt(x, z), z, vy: 0, grounded: true, flying: false };
}
/** Bot đi thẳng theo (mx, mz) (mx=1 → +x, mz=1 → -z) n bước; trả tuyến độ cao và số lần rơi. */
function run(s: MoveState, mx: number, mz: number, n: number): { ys: number[]; maxDy: number; airborne: number } {
  const ys: number[] = [];
  let maxDy = 0;
  let airborne = 0;
  let py = s.y;
  for (let i = 0; i < n; i++) {
    stepMove(s, inp(mx, mz), ctx);
    ys.push(s.y);
    maxDy = Math.max(maxDy, Math.abs(s.y - py));
    py = s.y;
    if (!s.grounded) airborne++;
  }
  return { ys, maxDy, airborne };
}

describe('Sandbox v2: level và layout', () => {
  it('level dien_vo_v2 là phòng tập riêng, spawn/exit khớp hằng số', () => {
    const d = LEVELS[DIEN_VO_V2_LEVEL]!.dungeon!;
    expect(d.practice && d.private).toBe(true);
    expect(d.spawn).toEqual(DV2_SPAWN);
    expect(d.exit).toEqual(DV2_EXIT);
    expect(d.center).toEqual(DV2_CENTER);
    expect(d.bound!).toBeGreaterThan(DV2_HALF);
  });

  it('mười khu, giữ sáu id cũ, khu nào cũng nằm trong sàn 56 × 56', () => {
    expect(DV2_ZONES.map((z) => z.id).sort()).toEqual(['arena', 'boss', 'chan', 'cong', 'dam', 'fx', 'light', 'props', 'stage', 'thuoc']);
    for (const z of DV2_ZONES) {
      const hx = z.r ?? z.hx ?? 0;
      const hz = z.r ?? z.hz ?? 0;
      expect(Math.abs(z.x - hx - DV2_CENTER.x), z.id).toBeLessThanOrEqual(DV2_HALF);
      expect(Math.abs(z.x + hx - DV2_CENTER.x), z.id).toBeLessThanOrEqual(DV2_HALF);
      expect(Math.abs(z.z - hz - DV2_CENTER.z), z.id).toBeLessThanOrEqual(DV2_HALF);
      expect(Math.abs(z.z + hz - DV2_CENTER.z), z.id).toBeLessThanOrEqual(DV2_HALF);
    }
  });

  it('sàn đấu và hố boss không chồng nhau; quái gọi ra nằm trong khu', () => {
    const a = dv2Zone('arena');
    const b = dv2Zone('boss');
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((a.r ?? 0) + (b.r ?? 0));
    for (const boss of [false, true]) {
      const z = dv2Zone(boss ? 'boss' : 'arena');
      for (const n of [1, 3, 8, 20]) for (let i = 0; i < n; i++) {
        const p = dienVoV2SpawnAt(i, n, boss);
        expect(Math.hypot(p.x - z.x, p.z - z.z)).toBeLessThanOrEqual((z.r ?? 0) - 1 + 1e-6);
      }
    }
    for (const id of DV2_ZONES.map((z) => z.id)) {
      const p = dienVoV2StandAt(id);
      expect(Math.abs(p.x - DV2_CENTER.x)).toBeLessThanOrEqual(DV2_HALF);
      expect(Math.abs(p.z - DV2_CENTER.z)).toBeLessThanOrEqual(DV2_HALF);
    }
  });

  it('hố đám đông có 12 điểm trong khu, cách nhau ≥ 3 m', () => {
    const z = dv2Zone('dam');
    expect(DV2_CROWD).toHaveLength(12);
    for (const p of DV2_CROWD) {
      expect(Math.abs(p.x - z.x)).toBeLessThanOrEqual((z.hx ?? 0) - 1);
      expect(Math.abs(p.z - z.z)).toBeLessThanOrEqual((z.hz ?? 0) - 1);
    }
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) expect(Math.hypot(DV2_CROWD[i]!.x - DV2_CROWD[j]!.x, DV2_CROWD[i]!.z - DV2_CROWD[j]!.z)).toBeGreaterThanOrEqual(3 - 1e-9);
  });

  it('đường thước dài 26 m, vòng thước nằm trong sàn đấu, bốn tấm nền mẫu 3 × 3 trong tường FX', () => {
    expect(DV2_RULER.marks.at(-1)).toBe(26);
    expect(DV2_RULER.z0 - 26).toBeGreaterThanOrEqual(DV2_CENTER.z - DV2_HALF);
    expect(dv2RulerAt(26).z).toBe(DV2_RULER.z0 - 26);
    expect(Math.max(...DV2_ARENA_RINGS)).toBe(dv2Zone('arena').r);
    const fx = dv2Zone('fx');
    expect(DV2_FX_TILES.map((t) => t.id)).toEqual(['dark', 'light', 'grass', 'snow']);
    for (const t of DV2_FX_TILES) {
      expect(t.size).toBe(3);
      expect(Math.abs(t.x - fx.x) + t.size / 2).toBeLessThanOrEqual(fx.hx!);
      expect(Math.abs(t.z - fx.z) + t.size / 2).toBeLessThanOrEqual(fx.hz!);
    }
  });

  it('mọi vật thể có kích thước trong bảng và nằm trong sàn; vật chặn không đè sàn đấu/hố boss', () => {
    for (const p of DV2_PROPS) {
      expect(SBX_PROP_DEFS[p.id], p.id).toBeDefined();
      expect(Math.abs(p.x - DV2_CENTER.x), p.id).toBeLessThanOrEqual(DV2_HALF);
      expect(Math.abs(p.z - DV2_CENTER.z), p.id).toBeLessThanOrEqual(DV2_HALF);
      if (!SBX_PROP_DEFS[p.id]!.block) continue;
      for (const id of ['arena', 'boss'] as const) {
        const z = dv2Zone(id);
        expect(Math.hypot(p.x - z.x, p.z - z.z), `${p.id} trong ${id}`).toBeGreaterThan((z.r ?? 0) - 0.5);
      }
    }
  });

  it('sáu mặt sàn cho tiếng bước chân', () => {
    const seen = new Set<string>();
    for (let x = 1283; x < 1308; x += 0.5) for (let z = 995.5; z < 1000; z += 0.5) seen.add(dv2SurfaceAt(x, z));
    expect([...seen].sort()).toEqual(['dirt', 'grass', 'sand', 'stone', 'water', 'wood']);
    expect(dv2SurfaceAt(1300, 975)).toBe('stone');
  });

  it('dốc không quá 20° (Q3)', () => {
    for (const s of DV2_STRUCTS) {
      if (s.rise0 === s.rise1) continue;
      const deg = (Math.atan(Math.abs(s.rise1 - s.rise0) / (2 * s.hz)) * 180) / Math.PI;
      // `hz` cục bộ là nửa độ dài theo hướng dốc (trục z cục bộ).
      expect(deg, s.id).toBeLessThanOrEqual(20 + 1e-6);
    }
  });
});

describe('Sandbox v2: bot đi qua dốc, bậc, tường (stepMove dùng chung với server)', () => {
  it('đi dọc Đường Chân hàng A: dốc 10°, 20°, cầu thang, bậc thấp, không rơi, không nhảy cao độ', () => {
    const s = at(1282, 994.7);
    const { ys, maxDy, airborne } = run(s, 1, 0, 700);
    const g = T.groundAt(1296, 994.7);
    expect(s.x).toBeGreaterThan(1311);
    expect(airborne).toBe(0);
    // Mỗi bước (7 m/s × 0,05 s = 0,35 m) cao độ đổi < 0,3 m: dốc 20° ≈ 0,13 m/bước; bậc 0,15 m (chạy nhanh qua bậc ăn tới hai bậc mỗi bước).
    expect(maxDy).toBeLessThan(0.3);
    // Lên tới đỉnh dốc 20° (≈ 0,91 m) và chiếu nghỉ cầu thang (0,9 m).
    expect(Math.max(...ys) - g).toBeGreaterThan(0.85);
    // Xuống hết thì về mặt đất.
    expect(Math.abs(s.y - T.groundAt(s.x, s.z))).toBeLessThan(0.05);
  });

  it('đi ngược lại (tây) cũng không kẹt, về đúng mặt đất', () => {
    const s = at(1311, 994.7);
    const { airborne, maxDy } = run(s, -1, 0, 700);
    expect(s.x).toBeLessThan(1283);
    expect(airborne).toBe(0);
    expect(maxDy).toBeLessThan(0.3);
  });

  it('trụ cổng chặn; đi giữa hai trụ (thông thủy 3,2 m) tới sát tường nam', () => {
    // yaw 0: mz = -1 là đi nam (+z). Đâm thẳng vào trụ cổng trái (tâm x = 1298, sâu 1,5 m quanh z = 1010,4).
    const s = at(1298, 1004);
    for (let i = 0; i < 60; i++) stepMove(s, inp(0, -1), ctx);
    expect(s.z).toBeLessThan(1010.4 - 0.75 - PLAYER_RADIUS + 0.05);
    // Giữa hai trụ: lọt qua cổng, dừng trước tường nam (mép trong z = 1013).
    const s2 = at(1300, 1004);
    for (let i = 0; i < 60; i++) stepMove(s2, inp(0, -1), ctx);
    expect(s2.z).toBeGreaterThan(1011);
    expect(s2.z).toBeLessThanOrEqual(DV2_CENTER.z + DV2_HALF - PLAYER_RADIUS + 0.01);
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
        expect(Math.abs(s.x - DV2_CENTER.x), `${mx},${mz}`).toBeLessThanOrEqual(DV2_HALF + 0.01);
        expect(Math.abs(s.z - DV2_CENTER.z), `${mx},${mz}`).toBeLessThanOrEqual(DV2_HALF + 0.01);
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
    for (const p of DV2_CROWD) expect(collisionOf(DIEN_VO_V2_LEVEL).standY(p.x, p.z, 1e9)).toBe(-Infinity);
  });

  it('chạy dọc Đường Thước 26 m không bị chặn (trụ đo đặt lệch 0,7 m)', () => {
    const s = at(DV2_RULER.x, DV2_RULER.z0);
    for (let i = 0; i < 90; i++) stepMove(s, inp(0, 1), ctx);
    expect(s.z).toBeLessThan(DV2_RULER.z0 - 25);
  });
});
