import { describe, expect, it } from 'vitest';
import { ActionSim, type ActionInput, type ActionPlan } from '@dtl/shared';
import { DV_HORDE_PRESETS, DvAction, densify, healMe, jumpWave, killAll, resetCd, skipWave } from './action';
import { DEFAULT_SCENARIO } from './scene';
import type { ActionStage } from '../action/actionStage';

const plan = async (boss = false): Promise<ActionPlan> => {
  const ib = await import('@dtl/content/idle-build');
  const p = ib.actionPlan(ib.refBuild('kiem_tu', boss ? 12 : 8, { q: 2, plus: 0, bpLevel: 1 }), { mode: boss ? 'boss' : 'farm', stage: 'ai_nk_1', tier: boss ? 10 : 1, seed: 1, low: false });
  if (!p) throw new Error('không dựng được kế hoạch');
  return p;
};
const IDLE: ActionInput = { mx: 0, mz: 0, cast: -1, auto: true };
/** Chạy tới khi có quái sống trên sân (đợt đầu sinh dần). */
const untilFoes = (sim: ActionSim): void => {
  for (let i = 0; i < 900 && sim.aliveFoes() === 0 && !sim.ended; i++) sim.step(1 / 30, IDLE);
};
const run = (sim: ActionSim, steps: number, pre?: (s: ActionSim) => void): void => {
  for (let i = 0; i < steps && !sim.ended; i++) {
    pre?.(sim);
    sim.step(1 / 30, IDLE);
  }
};

describe('núm dev của đấu trường Chơi tay (chỉ client, không đổi luật)', () => {
  it('densify nhân số con và trần quái sống; ×1 giữ nguyên', async () => {
    const p = await plan();
    expect(densify(p, 1)).toBe(p);
    const d = densify(p, 2);
    expect(d.aliveMax).toBe(p.aliveMax * 2);
    expect(d.waves[0]!.groups[0]!.count).toBe(Math.round(p.waves[0]!.groups[0]!.count * 2));
    expect(p.waves[0]!.groups[0]!.count).toBeLessThan(d.waves[0]!.groups[0]!.count); // không sửa kế hoạch gốc
    expect(densify(p, 0.01).waves.every((w) => w.groups.every((g) => g.count >= 1))).toBe(true);
  });
  it('jumpWave bỏ các đợt trước; kẹp trong số đợt', async () => {
    const p = await plan();
    expect(jumpWave(p, 1)).toBe(p);
    expect(jumpWave(p, 2).waves.length).toBe(p.waves.length - 1);
    expect(jumpWave(p, 99).waves.length).toBe(1);
  });
  it('bất tử giữ máu đầy, trận không thua', async () => {
    const p = await plan(true);
    const sim = new ActionSim({ ...p, maxSec: 40 });
    run(sim, 40 * 30, healMe);
    expect(sim.winner).not.toBe('B');
    expect(sim.ent(0)!.hp).toBe(sim.ent(0)!.hpMax);
  });
  it('hồi chiêu tức thì: mọi ô hết hồi', async () => {
    const sim = new ActionSim(await plan());
    run(sim, 120);
    resetCd(sim);
    for (const c of sim.cooldowns()) expect(c.left).toBe(0);
    expect(sim.mana().mp).toBe(sim.mana().max);
  });
  it('hạ hết quái đếm số giết; qua đợt mở đợt kế', async () => {
    const p = await plan();
    const sim = new ActionSim(p);
    untilFoes(sim);
    const before = sim.summary.kills;
    const n = killAll(sim);
    expect(n).toBeGreaterThan(0);
    expect(sim.aliveFoes()).toBe(0);
    expect(sim.summary.kills).toBe(before + n);
    const w = sim.wave;
    skipWave(sim);
    run(sim, 30 * 4);
    expect(sim.wave > w || sim.ended).toBe(true);
  });
});

describe('DvAction', () => {
  const fake = () => {
    const started: ActionPlan[] = [];
    const st = {
      devPre: null as ((s: ActionSim) => void) | null,
      autopilotOn: false,
      next: null as unknown,
      start: (p: ActionPlan) => void started.push(p),
    };
    return { st, started, stage: st as unknown as ActionStage };
  };
  it('load dựng kế hoạch theo núm, trận kế lặp lại kịch bản; đổi mật độ thì dựng lại', async () => {
    const f = fake();
    const p = await plan();
    const a = new DvAction(f.stage, async () => p);
    expect(f.st.devPre).toBeTypeOf('function');
    await a.load(DEFAULT_SCENARIO);
    expect(f.started.length).toBe(1);
    expect(typeof f.st.next).toBe('function');
    a.set({ density: 2 });
    await new Promise((r) => setTimeout(r, 0));
    expect(f.started.length).toBe(2);
    expect(f.started[1]!.aliveMax).toBe(p.aliveMax * 2);
    a.set({ autopilot: true });
    expect(f.st.autopilotOn).toBe(true);
    a.dispose();
    expect(f.st.devPre).toBeNull();
  });
  it('lệnh hạ hết quái chạy ở bước mô phỏng kế (qua devPre)', async () => {
    const f = fake();
    const a = new DvAction(f.stage, () => plan());
    const sim = new ActionSim(await plan());
    untilFoes(sim);
    a.killAll();
    expect(sim.aliveFoes()).toBeGreaterThan(0);
    f.st.devPre!(sim);
    expect(sim.aliveFoes()).toBe(0);
  });

  it('Biển Quái: núm horde dựng lại trận bằng kế hoạch bầy quái; hạ hết quái dọn cả quái lính và đếm số giết', async () => {
    const ib = await import('@dtl/content/idle-build');
    const { HordeSim, isHordePlan } = await import('@dtl/shared');
    const seen: boolean[] = [];
    const started: ActionPlan[] = [];
    const stage = { devPre: null, autopilotOn: false, next: null, start: (p: ActionPlan) => started.push(p) } as unknown as ActionStage;
    const act = new DvAction(stage, async (_s, horde) => {
      seen.push(horde);
      const b = ib.refBuild('kiem_tu', 8, ib.HORDE_REF_GEAR);
      return horde ? ib.hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1 })! : ib.actionPlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1 })!;
    });
    expect(act.knobs.horde).toBe(false);
    await act.load(DEFAULT_SCENARIO);
    act.set({ horde: true });
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(seen).toEqual([false, true]);
    expect(isHordePlan(started[0]!)).toBe(false);
    const hp = started[1]!;
    expect(isHordePlan(hp)).toBe(true);
    if (!isHordePlan(hp)) return;
    const sim = new HordeSim(hp);
    run(sim, 30 * 6);
    const alive = sim.minions();
    expect(alive).toBeGreaterThan(10);
    const k0 = sim.summary.kills;
    expect(killAll(sim)).toBe(alive);
    expect(sim.minions()).toBe(0);
    expect(sim.summary.kills).toBe(k0 + alive);
  });
});

describe('Mốc thử Biển Quái (H7)', () => {
  it('mỗi mốc trỏ tới Ải có thật, Tầng trong giới hạn, cấp hợp lệ', async () => {
    const { IDLE_STAGES } = await import('@dtl/content/idle');
    for (const p of DV_HORDE_PRESETS) {
      const st = IDLE_STAGES.find((s) => s.id === p.stage);
      expect(st, p.stage).toBeDefined();
      expect(p.tier).toBeGreaterThanOrEqual(1);
      expect(p.tier).toBeLessThanOrEqual(st!.tiers);
      expect(p.level).toBeGreaterThanOrEqual(1);
    }
  });
  it('dòng phụ: tổng lấy từ report (gồm quái lính), hordeInfo null khi không phải Biển Quái', () => {
    const rep = { horde: true, sec: 41.6, kills: 9, total: 700, minions: 120, peakMinions: 280, hpMinPct: 64 };
    const sim = { wave: 2, waveCount: 3, aliveFoes: () => 125 };
    const stage = { devPre: null, autopilotOn: false, next: null, start: () => {}, src: { sim }, report: () => rep } as unknown as ActionStage;
    const act = new DvAction(stage, async () => ({}) as ActionPlan);
    expect(act.info()).toEqual({ wave: 2, waves: 3, alive: 125, kills: 9, total: 700 });
    expect(act.hordeInfo()).toEqual({ sec: 42, minions: 120, peak: 280, hp: 64 });
    rep.horde = false;
    expect(act.hordeInfo()).toBeNull();
  });
});
