import { describe, expect, it } from 'vitest';
import { PVP_EPOCH, PVP_SEASON_MS } from './pvp/season';
import { towerFloorKind, towerLadder, towerReward, towerSeasonBest, towerSeasonOf, towerWaveIdx, TOWER_MAX_FLOOR } from './tower';

describe('Đạp Thiên Tháp (công thức)', () => {
  it('loại tầng: 5 tinh anh, 10 Ải Chủ', () => {
    expect([1, 4, 5, 9, 10, 15, 20].map(towerFloorKind)).toEqual(['normal', 'normal', 'elite', 'normal', 'boss', 'elite', 'boss']);
  });
  it('thang Ải: 10 tầng một Ải, hết thang thì giữ Ải cuối và tăng tầng tương đương', () => {
    expect(towerLadder(1, 10)).toEqual({ stageIdx: 0, tier: 1 });
    expect(towerLadder(10, 10)).toEqual({ stageIdx: 0, tier: 10 });
    expect(towerLadder(11, 10)).toEqual({ stageIdx: 1, tier: 1 });
    expect(towerLadder(100, 10)).toEqual({ stageIdx: 9, tier: 10 });
    expect(towerLadder(101, 10)).toEqual({ stageIdx: 9, tier: 11 });
    expect(towerLadder(TOWER_MAX_FLOOR, 10).tier).toBe(TOWER_MAX_FLOOR - 90);
    expect(towerLadder(1, 10, 7)).toEqual({ stageIdx: 7, tier: 1 });
    expect(towerLadder(25, 10, 7)).toEqual({ stageIdx: 9, tier: 5 });
    expect(towerLadder(45, 10, 7)).toEqual({ stageIdx: 9, tier: 25 });
  });
  it('đợt thường xoay trong 0..3', () => {
    for (let f = 1; f < 60; f++) expect(towerWaveIdx(f)).toBeLessThan(4);
  });
  it('mùa: kỷ lục mùa cũ không tính', () => {
    const s0 = towerSeasonOf(PVP_EPOCH + 1);
    const s1 = towerSeasonOf(PVP_EPOCH + PVP_SEASON_MS + 1);
    expect(s1).toBe(s0 + 1);
    expect(towerSeasonBest({ season: s0, floor: 12, allTime: 12 }, s0)).toBe(12);
    expect(towerSeasonBest({ season: s0, floor: 12, allTime: 12 }, s1)).toBe(0);
    expect(towerSeasonBest(undefined, s0)).toBe(0);
  });
  it('thưởng: không Tu Vi, boss > tinh anh > thường, boss có mảnh Đồ Phổ và rơi chắc', () => {
    const base = { tuVi: 5, linhThach: 10, ores: { kt_x: [1, 2] as [number, number] }, shards: { dp_a: 0.06 }, drop: { chance: 0.05, weights: [50, 32, 14, 3.5, 0.5, 0] } };
    const n = towerReward(base, 3);
    const e = towerReward(base, 5);
    const b = towerReward(base, 10);
    expect(n.tuVi).toBeUndefined();
    expect((n.linhThach ?? 0) < (e.linhThach ?? 0) && (e.linhThach ?? 0) < (b.linhThach ?? 0)).toBe(true);
    expect(n.shards).toBeUndefined();
    expect(b.shards?.dp_a).toBeCloseTo(0.24);
    expect(b.drop?.chance).toBe(1);
  });
});
