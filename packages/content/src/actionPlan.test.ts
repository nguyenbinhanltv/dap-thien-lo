import { describe, expect, it } from 'vitest';
import { ACTION_DT, ActionSim, actionTotals, autopilot, HORDE_MUL, STAGE_CENTER } from '@dtl/shared';
import { IDLE_STAGES } from './idle';
import { actionPlan, refBuild } from './idleBuild';

const play = (plan: NonNullable<ReturnType<typeof actionPlan>>): ActionSim => {
  const sim = new ActionSim(plan);
  while (!sim.ended) sim.step(ACTION_DT, autopilot(sim));
  return sim;
};

describe('action: actionPlan từ dữ liệu thật', () => {
  it('Ải và Ải Chủ: đợt bầy quái, tâm sân Đài Thí Luyện; Ải lạ trả null', () => {
    const b = refBuild('kiem_tu', 3, { q: 1, plus: 0 });
    const p = actionPlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1 })!;
    expect(p.v).toBe(1);
    expect(p.arena.cx).toBe(STAGE_CENTER.x);
    expect(p.waves.length).toBe(IDLE_STAGES[0]!.waves.length);
    const idleCount = IDLE_STAGES[0]!.waves.reduce((s, w) => s + w.groups.reduce((a, g) => a + g.count, 0), 0);
    expect(actionTotals(p).total).toBeGreaterThanOrEqual(idleCount * 2);
    const bp = actionPlan(b, { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 1 })!;
    expect(bp.boss).toBeDefined();
    expect(actionTotals(bp).bosses).toBe(1);
    expect(actionPlan(b, { mode: 'farm', stage: 'khong_co', tier: 1, seed: 1 })).toBeNull();
    expect(actionPlan(b, { mode: 'boss', stage: 'ai_nk_1', tier: 3, seed: 1 })).toBeNull();
    expect(actionPlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1, low: true })!.aliveMax).toBeLessThan(p.aliveMax);
    // chiêu mang tầm cho chế độ chơi tay (mô phỏng idle bỏ qua)
    expect(refBuild('kiem_tu', 16, { q: 1, plus: 0 }).skills.find((s) => s.id === 'skl_thien_kiem_vu')?.reach).toEqual({ range: 26, radius: 6 });
    expect(HORDE_MUL).toBe(3);
  });

  it('tự lái qua Tầng 1 của ai_nk_1 với build mẫu Kiếm tu (cấp 1 và cấp 30; Lâm Thồn chỉ là model, cùng build)', () => {
    for (const [path, lv] of [
      ['kiem_tu', 1],
      ['kiem_tu', 30],
    ] as const) {
      const sim = play(actionPlan(refBuild(path, lv, { q: 1, plus: 0 }), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 7 })!);
      expect(sim.summary.winner, path).toBe('A');
      expect(sim.summary.kills).toBe(sim.summary.total);
      expect(sim.summary.durMs).toBeLessThan(180_000);
    }
  });

  it('tự lái hạ Ải Chủ Tầng 10 của ai_nk_1 ở cấp phù hợp', () => {
    const sim = play(actionPlan(refBuild('kiem_tu', 12, { q: 2, plus: 1 }), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 3 })!);
    expect(sim.summary.bossKilled).toBe(true);
    expect(sim.summary.winner).toBe('A');
  });
});
