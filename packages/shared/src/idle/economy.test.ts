import { describe, expect, it } from 'vitest';
import { makeRng } from './rng';
import { IDLE_GEAR_SLOTS } from './gear';
import { forgeQualityOdds, pickForgeQuality, stochRound, bpLevel, canEnter, forgeCost, forgeOnce, kmUpgrade, levelGates, levelUp, newCharState, applyReward, kmCost } from './economy';
import type { IdleBlueprintDef, IdleBossDef, IdleStageDef } from './types';

const sys = {
  slots: IDLE_GEAR_SLOTS.map((id) => ({ id, weight: 1, main: { atk: 1 } })),
  qualities: [0, 1, 2, 3, 4, 5].map((id) => ({ id, color: '#fff', affixes: id, affixFrac: 0.1 })),
} as never;

const bp: IdleBlueprintDef = {
  id: 'dp_w', slot: 'weapon', realm: 0, unlockShards: 3, levelShards: [3, 5], maxLevel: 3, baseMul: 1, levelMul: 0.1,
  qualityWeights: [1, 1, 1, 1, 1, 1], qualityShiftPerLevel: 0, ore: 'kt_a', oreCost: { base: 10, growth: 1 }, linhThachCost: { base: 5, growth: 1 }, forgeSeconds: 1,
};
const stages = [
  { id: 's1', realm: 0, order: 1, tiers: 10, bosses: ['b1'], waves: [], reward: {}, rewardGrowth: 1, growth: 1, levelPerTier: 0, enemyLevel: 1 },
  { id: 's2', realm: 0, order: 2, tiers: 10, bosses: ['b2'], requires: 's1', waves: [], reward: {}, rewardGrowth: 1, growth: 1, levelPerTier: 0, enemyLevel: 1 },
] as unknown as IdleStageDef[];
const bosses = [
  { id: 'b1', stage: 's1', tier: 10, breakthrough: false },
  { id: 'b2', stage: 's2', tier: 10, breakthrough: true },
] as unknown as IdleBossDef[];
const data = { blueprints: [bp], stages, bosses };

describe('idle: kinh tế (pure)', () => {
  it('cấp Đồ Phổ theo mảnh', () => {
    expect([0, 2, 3, 5, 6, 10, 11, 99].map((n) => bpLevel(bp, n))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it('forgeQualityOdds: tổng 1, dịch về phẩm cao theo cấp Đồ Phổ, khớp phân phối rút', () => {
    const b = { ...bp, qualityWeights: [60, 28, 9, 2.5, 0.5, 0], qualityShiftPerLevel: 0.2 };
    const o1 = forgeQualityOdds(b, 1);
    const o3 = forgeQualityOdds(b, 3);
    expect(o1.reduce((a, c) => a + c, 0)).toBeCloseTo(1, 9);
    expect(o3[2]! + o3[3]!).toBeGreaterThan(o1[2]! + o1[3]!);
    const rng = makeRng(7);
    let q0 = 0;
    for (let i = 0; i < 20000; i++) if (pickForgeQuality(b, 1, rng) === 0) q0++;
    expect(q0 / 20000).toBeCloseTo(o1[0]!, 1);
  });

  it('stochRound giữ kỳ vọng và trả số nguyên', () => {
    const rng = makeRng(3);
    let sum = 0;
    for (let i = 0; i < 20000; i++) {
      const v = stochRound(0.18, rng);
      expect(Number.isInteger(v)).toBe(true);
      sum += v;
    }
    expect(sum / 20000).toBeCloseTo(0.18, 1);
  });

  it('rèn: cần Đồ Phổ mở, đủ Khoáng và Linh Thạch; trừ đúng chi phí', () => {
    const st = newCharState('kiem_tu', 0);
    const rng = makeRng(1);
    expect(forgeOnce(st, data, sys, 'weapon', rng)).toEqual({ ok: false, err: 'locked' });
    expect(forgeOnce(st, data, sys, 'artifact', rng)).toEqual({ ok: false, err: 'slot' });
    st.shards.dp_w = 3;
    expect(forgeOnce(st, data, sys, 'weapon', rng)).toEqual({ ok: false, err: 'ore' });
    st.ores.kt_a = 10;
    expect(forgeOnce(st, data, sys, 'weapon', rng)).toEqual({ ok: false, err: 'linhThach' });
    st.linhThach = 7;
    const r = forgeOnce(st, data, sys, 'weapon', rng);
    expect(r.ok).toBe(true);
    expect(st.ores.kt_a).toBe(0);
    expect(st.linhThach).toBe(2);
    expect(forgeCost(bp, 1)).toEqual({ ore: 10, linhThach: 5 });
  });

  it('Kinh Mạch: trừ Linh Thạch, chặn ở trần', () => {
    const st = newCharState('kiem_tu', 0);
    expect(kmUpgrade(st, 'cong')).toBe('linhThach');
    st.linhThach = 1e6;
    expect(kmUpgrade(st, 'cong')).toBe('ok');
    expect(st.linhThach).toBe(1e6 - kmCost(0));
    st.km.cong = 10;
    expect(kmUpgrade(st, 'cong')).toBe('cap');
  });

  it('lên cấp dừng ở cấp bị chặn tới khi qua Ải Chủ Đột Phá', () => {
    const gates = levelGates(data);
    expect(gates.get(15)).toBe('b2');
    const st = newCharState('kiem_tu', 0);
    st.level = 15;
    st.tuVi = 1e9;
    expect(levelUp(st, gates)).toBe(false);
    st.bossDone.push('b2');
    expect(levelUp(st, gates)).toBe(true);
    expect(st.level).toBeGreaterThan(15);
  });

  it('vào Tầng: Ải mở, tầng ≤ cao nhất + 1', () => {
    const st = newCharState('kiem_tu', 0);
    expect(canEnter(st, data, stages[0] as IdleStageDef, 1)).toBe(true);
    expect(canEnter(st, data, stages[0] as IdleStageDef, 2)).toBe(false);
    expect(canEnter(st, data, stages[1] as IdleStageDef, 1)).toBe(false);
    st.best.s1 = 5;
    expect(canEnter(st, data, stages[0] as IdleStageDef, 6)).toBe(true);
    expect(canEnter(st, data, stages[0] as IdleStageDef, 7)).toBe(false);
    st.bossDone.push('b1');
    expect(canEnter(st, data, stages[1] as IdleStageDef, 1)).toBe(true);
    expect(canEnter(st, data, stages[0] as IdleStageDef, 0)).toBe(false);
    expect(canEnter(st, data, stages[0] as IdleStageDef, 1.5)).toBe(false);
  });

  it('phần thưởng: xác định theo hạt, mảnh theo xác suất', () => {
    const run = (): string => {
      const st = newCharState('kiem_tu', 0);
      applyReward(st, sys, { tuVi: 10, linhThach: 5, ores: { kt_a: [1, 3] }, shards: { dp_w: 0.5 } }, 100, 1, makeRng(3), ['kt_a']);
      return JSON.stringify(st);
    };
    expect(run()).toBe(run());
    const st = newCharState('kiem_tu', 0);
    applyReward(st, sys, { tuVi: 10, linhThach: 5, ores: { kt_a: [1, 3] }, shards: { dp_w: 0.5 } }, 100, 1, makeRng(3), ['kt_a']);
    expect(st.tuVi).toBe(1000);
    expect(st.ores.kt_a).toBe(200);
    expect(st.shards.dp_w).toBe(50);
  });
});
