import { describe, expect, it } from 'vitest';
import { TICKS_PER_SEC, type IdleBattleMsg, type IdleEvent } from '@dtl/shared';
import { ULT_HOLD, ultGauge } from './ultGauge';

const msg = (events: IdleEvent[]): IdleBattleMsg =>
  ({
    id: 1,
    kind: 'farm',
    stage: 's',
    tier: 1,
    seed: 0,
    winner: 'A',
    seconds: 60,
    wavesCleared: 1,
    stats: {} as IdleBattleMsg['stats'],
    entities: [
      { idx: 0, team: 0, id: 'me', hpMax: 100 },
      { idx: 1, team: 1, id: 'wolf', hpMax: 50 },
    ] as IdleBattleMsg['entities'],
    events,
    reward: null,
  }) as IdleBattleMsg;

const ult = (t: number, a = 0): IdleEvent => ({ t, e: 'cast', a, s: 'u', k: 'ult' }) as IdleEvent;

describe('bút tuyệt kỹ (ultGauge)', () => {
  it('chưa tung: đầy dần theo cdSec nhưng dừng ở ULT_HOLD, không báo sẵn sàng', () => {
    const m = msg([]);
    expect(ultGauge(m, 0, 5 * TICKS_PER_SEC, 10)!.frac).toBeCloseTo(0.5);
    expect(ultGauge(m, 0, 60 * TICKS_PER_SEC, 10)!.frac).toBe(ULT_HOLD);
  });

  it('vừa tung thì bừng (đầy + flash), sau đó về 0 và đầy lại theo nhịp đo được', () => {
    const m = msg([ult(100), ult(300)]);
    expect(ultGauge(m, 1, 105)).toMatchObject({ frac: 1, flash: true, casts: 1 });
    const g = ultGauge(m, 2, 400)!; // nhịp đo 200 tick, đã qua 100
    expect(g.flash).toBe(false);
    expect(g.frac).toBeCloseTo(0.5);
  });

  it('bỏ qua tuyệt kỹ của địch và sự kiện chưa phát tới', () => {
    const m = msg([ult(50, 1), ult(80)]);
    expect(ultGauge(m, 1, 60, 10)!.casts).toBe(0);
    expect(ultGauge(m, 2, 85, 10)!.casts).toBe(1);
  });
});
