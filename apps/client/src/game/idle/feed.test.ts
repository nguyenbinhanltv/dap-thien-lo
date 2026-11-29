import { describe, expect, it } from 'vitest';
import { simulateBattle, type IdleBattleInput, type IdleBattleMsg, type IdleEnemy, type IdleWave } from '@dtl/shared';
import { nextFromServer, runFromBattle } from './feed';

const stats = { level: 10, hp: 1000, mp: 200, atk: 100, def: 50, critChance: 0.1, critMul: 1.6, cdr: 0, dmgPct: 0, resElem: {}, lifesteal: 0, regenHp: 0, regenMp: 5 };
const build = (over: object): IdleBattleInput['sideA'] => ({ id: 'a', stats, basic: [{ power: 0.5, lock: 0.5, hitAt: 0.2 }], skills: [], tactics: [], ...over });
const skill = (id: string, over: object) => ({ id, kind: 'damage' as const, power: 2, cd: 5, mp: 0, lock: 0.9, hitAt: 0.3, ...over });
const enemy = (id: string, over: Partial<IdleEnemy>): IdleEnemy => ({ id, level: 10, hp: 300, atk: 20, def: 20, attackCd: 2, ...over });
const wave = (e: IdleEnemy, count: number): IdleWave => ({ groups: [{ enemy: e, count, row: 'front' as const, arriveSec: 1 }] });

function msg(id: number): IdleBattleMsg {
  const r = simulateBattle({
    seed: id,
    maxSec: 30,
    sideA: build({ skills: [skill('u', { ult: true, cd: 3 })], ult: { skill: 'u', when: { kind: 'ready' } } }),
    sideB: { waves: [wave(enemy('m', { hp: 400, boss: true }), 1)] },
  });
  return { id, kind: 'boss', stage: 'ai_nk_1', tier: 10, seed: 0, winner: r.winner, seconds: r.seconds, wavesCleared: r.wavesCleared, stats: r.stats, entities: r.entities, events: r.events, reward: null };
}

describe('feed: nhật ký server → IdleRun', () => {
  it('dựng cấu hình trình diễn từ thực thể và sự kiện server gửi', () => {
    const run = runFromBattle(msg(3));
    expect(run.kind).toBe('boss');
    expect(run.battleId).toBe(3);
    expect(run.cfg.hpA).toBeGreaterThan(0);
    expect([...(run.cfg.bossIds ?? [])]).toEqual(['m']);
    expect([...(run.cfg.ultIds ?? [])]).toEqual(['u']);
    expect(run.result.events.length).toBeGreaterThan(3);
  });

  it('nextFromServer: trả trận mới hơn ngay, chưa có thì chờ subscribe', async () => {
    let cur: IdleBattleMsg | null = msg(1);
    const subs = new Set<() => void>();
    const src = { battle: () => cur, subscribe: (f: () => void) => (subs.add(f), () => subs.delete(f)) };
    const next = nextFromServer(() => src);
    const first = runFromBattle(msg(1));
    let got: number | undefined;
    const p = next(first).then((r) => (got = r.battleId));
    await new Promise((r) => setTimeout(r, 10));
    expect(got).toBeUndefined();
    cur = msg(2);
    subs.forEach((f) => f());
    await p;
    expect(got).toBe(2);
    expect(subs.size).toBe(0);
  });
});
