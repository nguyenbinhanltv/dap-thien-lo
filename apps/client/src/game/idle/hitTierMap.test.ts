import { describe, expect, it } from 'vitest';
import { HIT_TIER, HIT_TIER_ORDER } from '@dtl/shared';
import { hitStopOf, shakeOf, tierFromTr } from '../combat/hitjuice';
import { STAGE_PUNCH, stageHitTr } from './hitTierMap';

const stopOf = (tr: number) => hitStopOf({ crit: false, heavy: tr > 0, combo3: false, power: 0, ult: false, victimIsMe: false, byMe: true, tier: tierFromTr(tr) });

describe('stageHitTr (#C31)', () => {
  it('giữ đúng nghĩa bậc đòn của cue: nhẹ → nhẹ, vừa → vừa, nặng → nặng', () => {
    expect(stageHitTr(0, false, false)).toBe(0);
    expect(stageHitTr(1, false, false)).toBe(1);
    expect(stageHitTr(2, false, false)).toBe(2);
  });

  it('chỉ chiêu cuối và đòn hạ Ải Chủ là "chiêu cuối"', () => {
    expect(stageHitTr(2, true, false)).toBe(3);
    expect(stageHitTr(2, false, true)).toBe(3);
    expect(HIT_TIER_ORDER[stageHitTr(2, true, false)]).toBe('finisher');
  });

  it('đòn hạ quái lính (bậc 2 do ≥ 35% máu) khựng ≤ 90 ms, người chơi khựng nửa, nhẹ hơn hẳn chiêu cuối', () => {
    const kill = stopOf(stageHitTr(2, false, false));
    const ult = stopOf(stageHitTr(2, true, false));
    expect(kill.target).toBeLessThanOrEqual(0.09);
    expect(kill.target).toBeGreaterThanOrEqual(0.04);
    expect(kill.attacker).toBeCloseTo(kill.target / 2);
    expect(ult.target).toBeGreaterThan(kill.target);
  });

  it('đòn nhẹ không khựng, không rung camera, không nảy camera (chuỗi đòn thường liền mạch)', () => {
    expect(stopOf(0).target).toBe(0);
    expect(HIT_TIER[HIT_TIER_ORDER[stageHitTr(0, false, false)]!].stopMs).toBe(0);
    expect(shakeOf({ crit: false, heavy: false, combo3: false, power: 0, ult: false, victimIsMe: false, byMe: true, tier: tierFromTr(0) })).toBe(0);
    expect(STAGE_PUNCH[0]).toBe(0);
  });

  it('nảy camera tăng dần theo cấp', () => {
    expect(STAGE_PUNCH[1]).toBeLessThan(STAGE_PUNCH[2]);
    expect(STAGE_PUNCH[2]).toBeLessThan(STAGE_PUNCH[3]);
  });
});
