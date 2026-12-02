import { describe, expect, it } from 'vitest';
import { bossMechDue, cdSec, cdTicks, condOk, idleMarkCount, rollHit, skillMaxTargets, skillReady, type CombatStats } from './combatCore';
import { skill } from './testkit';

const cs = (over: Partial<CombatStats> = {}): CombatStats => ({
  team: 0,
  level: 10,
  atk: 100,
  def: 0,
  critChance: 0,
  critMul: 2,
  critAcc: 0,
  dmgPct: 0,
  atkMul: 1,
  resElem: {},
  guardReduce: 0,
  guardUntil: 0,
  exposedUntil: 0,
  exposedAmp: 0,
  marks: new Map(),
  ...over,
});

describe('idle: lõi chiến đấu dùng chung', () => {
  it('rollHit: sàn 1, bộ tích lũy chí mạng, hộ thân, Đoạn Thế, ấn', () => {
    const ctx = { t: 5, marks: new Map([['kiem_an', { id: 'kiem_an', max: 5, dur: 4, amp: 0.1 }]]), enrageMul: 1 };
    expect(rollHit(cs(), cs({ def: 0 }), 1, undefined, 1, ctx)).toEqual({ dmg: 100, crit: false });
    expect(rollHit(cs({ atk: 0 }), cs(), 1, undefined, 1, ctx).dmg).toBe(1);
    const src = cs({ critChance: 0.5 });
    expect([rollHit(src, cs(), 1, undefined, 1, ctx).crit, rollHit(src, cs(), 1, undefined, 1, ctx).crit]).toEqual([false, true]);
    expect(rollHit(cs(), cs({ guardReduce: 0.5, guardUntil: 6 }), 1, undefined, 1, ctx).dmg).toBe(50);
    expect(rollHit(cs(), cs({ exposedAmp: 0.5, exposedUntil: 6 }), 1, undefined, 1, ctx).dmg).toBe(150);
    const marked = cs({ marks: new Map([['kiem_an', { n: 3, until: 9 }]]) });
    expect(rollHit(cs(), marked, 1, undefined, 1, ctx).dmg).toBe(130);
    expect(rollHit(cs({ team: 1 }), marked, 1, undefined, 1, ctx).dmg).toBe(100);
  });

  it('ấn quá hạn bị xóa', () => {
    const e = { marks: new Map([['a', { n: 2, until: 10 }]]) };
    expect(idleMarkCount(e, 'a', 9)).toBe(2);
    expect(idleMarkCount(e, 'a', 10)).toBe(0);
    expect(e.marks.size).toBe(0);
  });

  it('hồi chiêu, số mục tiêu, sẵn sàng', () => {
    expect(cdTicks(skill('s', { cd: 5 }), 0.2)).toBe(40);
    expect(cdTicks(skill('s', { cd: 5 }), 0.2, 30)).toBe(120);
    expect(cdSec(skill('u', { cd: 0, ult: true }), 0)).toBe(30);
    expect(skillMaxTargets(skill('a', { kind: 'aoe' }))).toBe(5);
    expect(skillMaxTargets(skill('l', { kind: 'line', maxTargets: 2 }))).toBe(2);
    const st = skill('st', { stanceOf: 'tu_the' });
    const e = { mp: 50, readyAt: new Map([['st', 3]]), stanceId: 'tu_the', stanceUntil: 10 };
    expect(skillReady(e, st, 2)).toBe(false);
    expect(skillReady(e, st, 3)).toBe(true);
    expect(skillReady(e, st, 11)).toBe(false);
  });

  it('điều kiện Pháp Lệnh và cơ chế Ải Chủ', () => {
    const me = { hp: 30, hpMax: 100, mp: 10, mpMax: 100 };
    const foes = [{ elite: false, boss: false }, { elite: true, boss: false }];
    expect(condOk(me, { kind: 'targets_gte', n: 2 }, foes, () => foes[0], () => 0)).toBe(true);
    expect(condOk(me, { kind: 'hp_below', n: 0.5 }, foes, () => foes[0], () => 0)).toBe(true);
    expect(condOk(me, { kind: 'mp_gte', n: 0.5 }, foes, () => foes[0], () => 0)).toBe(false);
    expect(condOk(me, { kind: 'mark_has', mark: 'x' }, foes, () => foes[0], () => 1)).toBe(true);
    expect(bossMechDue({ atHpFrac: 0.5 }, 0.5, 0)).toBe(true);
    expect(bossMechDue({ atSec: 20 }, 1, 199)).toBe(false);
    expect(bossMechDue({ atSec: 20 }, 1, 600, 30)).toBe(true);
  });
});
