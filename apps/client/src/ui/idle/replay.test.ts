import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { advanceReplay, hpFractions, newReplay, totalTicks } from './replay';

describe('phát lại trận', () => {
  it('đầu trận đủ máu, cuối trận khớp kết quả server', () => {
    const api = createLocalIdleApi(() => 0, demoState(0, 'mid'));
    api.farmStart('ai_nk_1', 1);
    const msg = api.tickFarm()!;
    const s = newReplay(msg);
    const f0 = hpFractions(s, msg);
    expect(f0.you).toBe(1);
    expect(f0.foe).toBe(1);
    advanceReplay(s, msg, totalTicks(msg) + 5);
    expect(s.ended).toBe(true);
    const f = hpFractions(s, msg);
    expect(f.you).toBeGreaterThanOrEqual(0);
    expect(f.you).toBeLessThanOrEqual(1);
    if (msg.winner === 'A') expect(f.foe).toBe(0);
    // HP người chơi dựng lại khớp thống kê của sim (tolerance: làm tròn/hồi sau tick cuối)
    expect(f.you).toBeCloseTo(msg.stats.hpFracA, 1);
  });
  it('chỉ tiến, không lùi; nhật ký có trần', () => {
    const api = createLocalIdleApi(() => 0, demoState(0, 'mid'));
    api.farmStart('ai_nk_1', 1);
    const msg = api.tickFarm()!;
    const s = newReplay(msg);
    advanceReplay(s, msg, 50);
    const c = s.cursor;
    advanceReplay(s, msg, 10);
    expect(s.cursor).toBe(c);
    advanceReplay(s, msg, 99999);
    expect(s.log.length).toBeLessThanOrEqual(40);
  });
});
