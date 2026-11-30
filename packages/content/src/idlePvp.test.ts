import { describe, expect, it } from 'vitest';
import { IDLE_PVP_PATHS } from '@dtl/shared';
import { refBuild } from './idleBuild';
import { gearPosition, PVP_ANCHOR_LEVELS, PVP_GEARS, PVP_PATH_SCALE, pvpBuild, pvpScaleAt } from './idlePvp';
import { lcOf } from './idleMeasure';

describe('hệ số cân bằng Luận Đạo', () => {
  it('có đủ bảng cho 10 hướng (9 + hướng đặc biệt), đúng kích thước (mốc cấp × mốc trang bị), số hợp lý', () => {
    for (const p of IDLE_PVP_PATHS) {
      const t = PVP_PATH_SCALE[p];
      expect(t, p).toBeTruthy();
      expect(t).toHaveLength(PVP_ANCHOR_LEVELS.length);
      for (const row of t as number[][]) {
        expect(row).toHaveLength(PVP_GEARS.length);
        for (const x of row) expect(x > 0.4 && x < 1.6, `${p} ${x}`).toBe(true);
      }
    }
  });

  it('nội suy: đúng ở mốc, giữa hai mốc nằm giữa hai giá trị, kẹp ngoài biên', () => {
    const t = PVP_PATH_SCALE.dan_su as number[][];
    expect(pvpScaleAt('dan_su', 20, 1)).toBeCloseTo(t[1]![1] as number, 6);
    const mid = pvpScaleAt('dan_su', 24, 1);
    const lo = Math.min(t[1]![1] as number, t[2]![1] as number);
    const hi = Math.max(t[1]![1] as number, t[2]![1] as number);
    expect(mid).toBeGreaterThanOrEqual(lo - 1e-9);
    expect(mid).toBeLessThanOrEqual(hi + 1e-9);
    expect(pvpScaleAt('dan_su', 1, 0)).toBeCloseTo(t[0]![0] as number, 6);
    expect(pvpScaleAt('dan_su', 99, 5)).toBeCloseTo(t[5]![2] as number, 6);
    expect(pvpScaleAt('khong_co', 30, 1)).toBe(1);
  });

  it('vị trí trang bị: yếu = 0, vừa = 1, mạnh = 2', () => {
    const g = PVP_GEARS.map((x) => lcOf(refBuild('kiem_tu', 30, x)).lc);
    expect(gearPosition('kiem_tu', 30, g[0] as number)).toBeCloseTo(0, 6);
    expect(gearPosition('kiem_tu', 30, g[1] as number)).toBeCloseTo(1, 6);
    expect(gearPosition('kiem_tu', 30, g[2] as number)).toBeCloseTo(2, 6);
    expect(gearPosition('kiem_tu', 30, (((g[0] as number) + (g[1] as number)) / 2))).toBeGreaterThan(0.4);
  });

  it('pvpBuild nhân HP và ATK theo hệ số (Đan sư yếu đi, Kiếm tu mạnh lên) và không đổi build khác', () => {
    const ds = refBuild('dan_su', 35, PVP_GEARS[1] as never);
    const ks = refBuild('kiem_tu', 35, PVP_GEARS[1] as never);
    expect(pvpBuild(ds).stats.hp).toBeLessThan(ds.stats.hp);
    expect(pvpBuild(ds).stats.atk).toBeLessThan(ds.stats.atk);
    expect(pvpBuild(ks).stats.hp).toBeGreaterThan(ks.stats.hp);
    expect(pvpBuild({ ...ks, path: 'khong_co' }).stats.hp).toBe(ks.stats.hp);
    expect(pvpBuild(ds).skills).toBe(ds.skills);
  });
});
