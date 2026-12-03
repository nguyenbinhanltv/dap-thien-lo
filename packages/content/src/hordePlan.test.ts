import { describe, expect, it } from 'vitest';
import { ACTION_DT, HordeSim, SEA_ALIVE_MAX, SEA_PEAKS, STAGE_CENTER, hordeAutopilot, hordeRefHit, hordeTotals, type HordePlan } from '@dtl/shared';
import { IDLE_STAGES } from './idle';
import { HORDE_REF_GEAR, hordePlan, refBuild } from './idleBuild';

const play = (plan: HordePlan): { sim: HordeSim; maxAlive: number; minHp: number } => {
  const sim = new HordeSim(plan);
  let maxAlive = 0;
  let minHp = 1;
  while (!sim.ended) {
    sim.step(ACTION_DT, hordeAutopilot(sim));
    maxAlive = Math.max(maxAlive, sim.minions());
    const me = sim.ent(0)!;
    minHp = Math.min(minHp, me.hp / me.hpMax);
  }
  return { sim, maxAlive, minHp };
};

describe('horde: hordePlan từ dữ liệu thật', () => {
  it('Ải đầu: bầy lính từ quái thường của Ải, một đòn thường tham chiếu là chết, ba đỉnh tinh anh; Ải Chủ giữ nguyên; Ải lạ trả null', () => {
    const b = refBuild('kiem_tu', 8, HORDE_REF_GEAR);
    const p = hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1 })!;
    expect(p.arena.cx).toBe(STAGE_CENTER.x);
    const t = hordeTotals(p);
    const normals = IDLE_STAGES[0]!.waves.filter((w) => !w.elite).reduce((s, w) => s + w.groups.reduce((a, g) => a + g.count, 0), 0);
    expect(t.minions).toBeGreaterThanOrEqual(normals * 20);
    expect(t.elites).toBeGreaterThanOrEqual(SEA_PEAKS * 3);
    expect(p.horde.types.length).toBeGreaterThan(0);
    // mọi loại lính phải là quái có model (trình bày vẽ bằng VAT theo id quái)
    for (const ty of p.horde.types) {
      expect(ty.enemy.id.startsWith('mon_')).toBe(true);
      const ref = refBuild('kiem_tu', Math.max(1, Math.round(ty.enemy.level)), HORDE_REF_GEAR);
      expect(ty.enemy.hp).toBeLessThan(hordeRefHit(ref, ty.enemy));
    }
    expect(p.horde.aliveMax).toBe(SEA_ALIVE_MAX.desktop);
    expect(hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1, low: true })!.horde.aliveMax).toBe(SEA_ALIVE_MAX.low);
    const bp = hordePlan(refBuild('kiem_tu', 12, HORDE_REF_GEAR), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 1 })!;
    expect(bp.boss).toBeDefined();
    expect(hordeTotals(bp)).toMatchObject({ minions: 0, bosses: 1 });
    expect(hordePlan(b, { mode: 'farm', stage: 'khong_co', tier: 1, seed: 1 })).toBeNull();
    expect(hordePlan(b, { mode: 'boss', stage: 'ai_nk_1', tier: 3, seed: 1 })).toBeNull();
  });

  it('mọi Ải dựng được kế hoạch Tầng 1 và Tầng 10 với đủ lính và tinh anh', () => {
    const b = refBuild('kiem_tu', 30, HORDE_REF_GEAR);
    for (const st of IDLE_STAGES) {
      for (const tier of [1, 10]) {
        const p = hordePlan(b, { mode: 'farm', stage: st.id, tier, seed: 2 })!;
        const t = hordeTotals(p);
        expect(t.minions, st.id).toBeGreaterThan(0);
        expect(t.elites, st.id).toBeGreaterThanOrEqual(9);
        expect(p.horde.types.every((x) => x.enemy.hp >= 1 && x.enemy.atk >= 0)).toBe(true);
      }
    }
  });

  it('tự lái ở build tham chiếu thắng Ải đầu trong 90–150 giây, sân đầy tới trần 300 (bản thấp 150)', () => {
    for (const [lv, tier] of [[8, 1], [12, 5]] as const) {
      const b = refBuild('kiem_tu', lv, HORDE_REF_GEAR);
      const r = play(hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier, seed: 7 })!);
      const s = r.sim.summary;
      expect(s.winner, `cấp ${lv} Tầng ${tier}`).toBe('A');
      expect(s.kills).toBe(s.total);
      expect(s.sec).toBeGreaterThanOrEqual(90);
      expect(s.sec).toBeLessThanOrEqual(150);
      expect(r.maxAlive).toBeGreaterThan(200);
    }
    const low = play(hordePlan(refBuild('kiem_tu', 8, HORDE_REF_GEAR), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 7, low: true })!);
    expect(low.maxAlive).toBe(SEA_ALIVE_MAX.low);
    expect(low.sim.summary.winner).toBe('A');
    expect(low.sim.summary.sec).toBeLessThanOrEqual(150);
  });

  it('Ải Chủ ở Biển Quái: kiếm bay thay đòn thường, trận vẫn kết thúc có kết quả', () => {
    const r = play(hordePlan(refBuild('kiem_tu', 12, { q: 2, plus: 1 }), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 3 })!);
    expect(r.sim.ended).toBe(true);
    expect(['A', 'B', 'timeout']).toContain(r.sim.summary.winner);
    expect(r.sim.ents.some((e) => e.boss)).toBe(true);
    expect(r.sim.ents.find((e) => e.boss)!.hp).toBeLessThan(r.sim.ents.find((e) => e.boss)!.hpMax);
  });
});
