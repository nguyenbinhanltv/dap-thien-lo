import { describe, expect, it } from 'vitest';
import { HIT_TIER, HIT_TIER_ORDER } from '@dtl/shared';
import { hitStopOf, shakeOf, tierFromTr } from '../combat/hitjuice';
import { STAGE_HOLD_MS, STAGE_PUNCH, stageHitTr } from './hitTierMap';

const plain = { ult: false, bossKill: false };
const stopOf = (tr: number) => hitStopOf({ crit: false, heavy: tr > 0, combo3: false, power: 0, ult: false, victimIsMe: false, byMe: true, tier: tierFromTr(tr) });

describe('stageHitTr (#C31)', () => {
  it('giữ đúng nghĩa bậc đòn của cue: nhẹ → nhẹ, vừa → vừa, nặng → nặng', () => {
    expect(stageHitTr(0, plain)).toBe(0);
    expect(stageHitTr(1, plain)).toBe(1);
    expect(stageHitTr(2, plain)).toBe(2);
  });

  it('chỉ chiêu cuối và đòn hạ Ải Chủ là "chiêu cuối"', () => {
    expect(stageHitTr(2, { ult: true, bossKill: false })).toBe(3);
    expect(stageHitTr(2, { ult: false, bossKill: true })).toBe(3);
    expect(HIT_TIER_ORDER[stageHitTr(2, { ult: true, bossKill: false })]).toBe('finisher');
  });

  it('đòn chiêu (không phải đòn thường) tối thiểu "vừa": chiêu trúng Ải Chủ (< 12% máu) vẫn khựng', () => {
    expect(stageHitTr(0, { ...plain, skill: true })).toBe(1);
    expect(stopOf(stageHitTr(0, { ...plain, skill: true })).target).toBeGreaterThanOrEqual(0.04);
    expect(stageHitTr(2, { ...plain, skill: true })).toBe(2);
  });

  it('đòn hạ quái lính (bậc 2 do ≥ 35% máu) khựng ≤ 90 ms, người chơi khựng nửa, nhẹ hơn hẳn chiêu cuối', () => {
    const kill = stopOf(stageHitTr(2, plain));
    const ult = stopOf(stageHitTr(2, { ult: true, bossKill: false }));
    expect(kill.target).toBeLessThanOrEqual(0.09);
    expect(kill.target).toBeGreaterThanOrEqual(0.04);
    expect(kill.attacker).toBeCloseTo(kill.target / 2);
    expect(ult.target).toBeGreaterThan(kill.target);
  });

  it('đòn thường nhẹ không khựng, không rung camera, không nảy camera (chuỗi đòn thường liền mạch)', () => {
    expect(stopOf(0).target).toBe(0);
    expect(HIT_TIER[HIT_TIER_ORDER[stageHitTr(0, plain)]!].stopMs).toBe(0);
    expect(shakeOf({ crit: false, heavy: false, combo3: false, power: 0, ult: false, victimIsMe: false, byMe: true, tier: tierFromTr(0) })).toBe(0);
    expect(STAGE_PUNCH[0]).toBe(0);
    expect(STAGE_HOLD_MS[0]).toBe(0);
  });

  it('nảy camera và khựng toàn sân khấu tăng dần theo cấp, khựng toàn sân khấu ≤ 90 ms', () => {
    expect(STAGE_PUNCH[1]).toBeLessThan(STAGE_PUNCH[2]);
    expect(STAGE_PUNCH[2]).toBeLessThan(STAGE_PUNCH[3]);
    expect(STAGE_HOLD_MS[1]).toBeLessThan(STAGE_HOLD_MS[2]);
    expect(STAGE_HOLD_MS[2]).toBeLessThan(STAGE_HOLD_MS[3]);
    expect(STAGE_HOLD_MS[3]).toBeLessThanOrEqual(90);
  });
});
