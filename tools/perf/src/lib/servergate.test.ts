import { describe, expect, it } from 'vitest';
import { evaluate, gateMarkdown, parseLatency, pollStats, type HealthPoll, type ServerGateInput } from './servergate';

const poll = (o: Partial<HealthPoll> = {}): HealthPoll => ({ sessions: 100, farming: 90, battles: 0, avgBattleMs: 2, pumpN: 60, pumpP95: 3, pumpMax: 6, cpuPct: 10, rssMB: 200, ...o });

describe('pollStats', () => {
  it('bỏ mẫu lúc chưa có phiên; lấy trung vị/lớn nhất; số trận là hiệu cuối − đầu', () => {
    const s = pollStats([poll({ sessions: 0, pumpP95: 99, battles: 5 }), poll({ pumpP95: 3, battles: 10, cpuPct: 8 }), poll({ pumpP95: 7, battles: 25, cpuPct: 30, rssMB: 250 }), poll({ pumpP95: 5, battles: 40, cpuPct: 12 })]);
    expect(s).toMatchObject({ samples: 3, sessionsMax: 100, battlesDelta: 30, pumpP95Median: 5, pumpP95Max: 7, cpuMedian: 12, cpuMax: 30, rssMax: 250 });
  });
  it('không có mẫu nào có phiên thì null', () => {
    expect(pollStats([poll({ sessions: 0 })])).toBeNull();
    expect(pollStats([])).toBeNull();
  });
});

describe('parseLatency', () => {
  it('đọc bảng độ trễ của bot, bỏ dòng khác', () => {
    const r = parseLatency(['Độ trễ phản hồi:', 'idle.c.farm        n=  120  p50    4 ms  p95   18 ms  max   40 ms', 'idle.c.pvp.fight   n=   10  p50   30 ms  p95  210 ms  max  260 ms', 'rác']);
    expect(r).toEqual([
      { type: 'idle.c.farm', n: 120, p50: 4, p95: 18, max: 40 },
      { type: 'idle.c.pvp.fight', n: 10, p50: 30, p95: 210, max: 260 },
    ]);
  });
});

describe('evaluate', () => {
  const base: ServerGateInput = {
    botsWanted: 100,
    botsJoined: 100,
    poll: pollStats([poll({ battles: 0 }), poll({ battles: 50 })]),
    latency: [{ type: 'idle.c.farm', n: 100, p50: 4, p95: 20, max: 50 }],
    refIdLines: 0,
    ledgerOk: true,
    ledgerSummary: 'Sổ cái khớp.',
    kbpsPerBotP95: 2,
  };
  const lim = { tickMs: 25, minBots: 100, cpuPct: 60, rssMb: 1024, latencyMs: 250 };

  it('đạt khi mọi chỉ số trong ngưỡng', () => {
    const r = evaluate(base, lim);
    expect(r.ok).toBe(true);
    expect(gateMarkdown(base, r.checks, r.ok, 'ghi chú')).toContain('Cổng server (idle): ĐẠT');
  });

  it('chặn từng loại vi phạm', () => {
    const bad = (patch: Partial<ServerGateInput>) => evaluate({ ...base, ...patch }, lim).ok;
    expect(bad({ poll: pollStats([poll({ pumpP95: 25.01 }), poll({ battles: 50 })]) })).toBe(false);
    expect(bad({ poll: pollStats([poll({ cpuPct: 80 }), poll({ cpuPct: 80, battles: 50 })]) })).toBe(false);
    expect(bad({ poll: pollStats([poll({ rssMB: 2000 }), poll({ battles: 50 })]) })).toBe(false);
    expect(bad({ poll: pollStats([poll({ battles: 5 }), poll({ battles: 5 })]) })).toBe(false);
    expect(bad({ latency: [{ type: 'x', n: 1, p50: 1, p95: 251, max: 300 }] })).toBe(false);
    expect(bad({ latency: [] })).toBe(false);
    expect(bad({ refIdLines: 1 })).toBe(false);
    expect(bad({ ledgerOk: false })).toBe(false);
    expect(bad({ botsJoined: 99 })).toBe(false);
    expect(bad({ poll: null })).toBe(false);
  });

  it('bỏ qua sổ cái khi không chạy đối soát', () => {
    const r = evaluate({ ...base, ledgerOk: null }, lim);
    expect(r.ok).toBe(true);
    expect(r.checks.some((c) => c.name.includes('Sổ cái'))).toBe(false);
  });
});
