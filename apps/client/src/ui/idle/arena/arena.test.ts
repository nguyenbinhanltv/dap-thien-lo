import { describe, expect, it } from 'vitest';
import type { PvpRound } from '@dtl/shared';
import { createMockArena } from './arenaMock';
import { daysLeft, minutesLeft, rewardParts, roundHp, roundTicks } from './model';

const round: PvpRound = {
  swapped: false,
  winner: 'A',
  seconds: 3,
  stats: { dmgDealtA: 0, dmgDealtB: 0, hpFracA: 1, hpFracB: 0, hpEndA: 0, mpEndA: 0, crits: 0, hits: 0, maxHit: 0, casts: {} },
  entities: [
    { idx: 0, id: 'a', team: 0, row: 0, hpMax: 100 },
    { idx: 1, id: 'b', team: 1, row: 0, hpMax: 200 },
  ],
  events: [
    { t: 5, e: 'hit', a: 0, b: 1, v: 100 },
    { t: 10, e: 'hit', a: 1, b: 0, v: 40 },
    { t: 12, e: 'heal', a: 0, v: 10 },
    { t: 20, e: 'death', b: 1 },
  ],
};

describe('arena model', () => {
  it('thanh máu dựng từ sự kiện', () => {
    expect(roundHp(round, 0)).toEqual({ a: 1, b: 1 });
    expect(roundHp(round, 5)).toEqual({ a: 1, b: 0.5 });
    expect(roundHp(round, 12)).toEqual({ a: 0.7, b: 0.5 });
    expect(roundHp(round, 25)).toEqual({ a: 0.7, b: 0 });
    expect(roundTicks(round)).toBe(30);
  });
  it('đếm ngược và thưởng', () => {
    expect(daysLeft(86_400_000 * 2.1, 0)).toBe(3);
    expect(daysLeft(0, 5)).toBe(0);
    expect(minutesLeft(61_000, 0)).toBe(2);
    expect(rewardParts({ daoBai: 3, linhThach: 0, ores: 2 })).toEqual([['dao_bai', 3], ['ore', 2]]);
  });
  it('mock: khiêu chiến trừ lượt, đối thủ lạ bị từ chối', async () => {
    const api = createMockArena(() => 1);
    const r = await api.attack(-1);
    expect(r.ok && r.battle.reward.daoBai).toBe(0);
    expect(api.view()?.attemptsLeft).toBe(4);
    expect(await api.attack(12345)).toEqual({ ok: false, err: 'opponent' });
  });
});
