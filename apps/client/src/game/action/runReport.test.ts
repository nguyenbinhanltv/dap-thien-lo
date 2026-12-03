import { describe, expect, it } from 'vitest';
import { hordeTotals, type ActionPlan, type ActionSummary } from '@dtl/shared';
import { EMPTY_NOTE } from './actionStore';
import { runReport, RunTrack } from './runReport';

const sum = (o: Partial<ActionSummary> = {}): ActionSummary =>
  ({ kills: 3, elites: 0, total: 12, bossKilled: false, ended: false, winner: '', won: false, sec: 12.34, durMs: 12340, wave: 1, ...o }) as ActionSummary;

describe('RunTrack', () => {
  it('giữ đỉnh quái lính và máu thấp nhất', () => {
    const t = new RunTrack();
    t.note(10, 100, 100);
    t.note(250, 40, 100);
    t.note(120, 90, 100);
    expect(t.peakMinions).toBe(250);
    expect(t.hpMin).toBeCloseTo(0.4);
    t.note(5, -3, 100); // máu âm (đã gục) kẹp về 0
    expect(t.hpMin).toBe(0);
    t.note(5, 10, 0); // máu tối đa 0: bỏ qua
    expect(t.hpMin).toBe(0);
  });
});

describe('runReport', () => {
  it('trận chơi tay thường: tổng theo summary, không có quái lính', () => {
    const plan = { mode: 'farm', stage: 'ai_nk_1', tier: 1, waves: [] } as unknown as ActionPlan;
    const r = runReport(plan, sum(), 0, new RunTrack(), EMPTY_NOTE);
    expect(r).toMatchObject({ server: false, horde: false, stage: 'ai_nk_1', tier: 1, sec: 12.3, kills: 3, total: 12, peakMinions: 0, hpMinPct: 100 });
  });

  it('Biển Quái có token server: tổng = hordeTotals (gồm quái lính), mang thưởng', () => {
    const plan = {
      mode: 'farm',
      stage: 'ai_nk_1',
      tier: 1,
      waves: [{ groups: [{ count: 3, enemy: { elite: true } }] }],
      horde: { total: 500, types: [], tides: [], aliveMax: 300 },
    } as unknown as ActionPlan;
    const t = new RunTrack();
    t.note(300, 50, 200);
    const reward = { tuVi: 10, linhThach: 2, ores: {} } as unknown as NonNullable<(typeof EMPTY_NOTE)['reward']>;
    const r = runReport(plan, sum({ ended: true, winner: 'A' }), 12, t, { ...EMPTY_NOTE, server: true, reward });
    expect(r.horde).toBe(true);
    expect(r.server).toBe(true);
    expect(r.total).toBe(hordeTotals(plan as unknown as Parameters<typeof hordeTotals>[0]).total);
    expect(r).toMatchObject({ minions: 12, peakMinions: 300, hpMinPct: 25, ended: true, winner: 'A', reward });
  });
});
