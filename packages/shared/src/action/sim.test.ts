import { describe, expect, it } from 'vitest';
import { build, enemy, skill, wave } from '../idle/testkit';
import { autopilot } from './ai';
import { actionMinDurMs, actionTotals, makeActionPlan } from './plan';
import { ActionSim } from './sim';
import { ACTION_DT, HORDE_HP_DIV, HORDE_MUL, type ActionCue, type ActionInput, type ActionPlan } from './types';

const ARENA = { cx: 0, cz: 0, half: 22 };

const plan = (over: Partial<Parameters<typeof makeActionPlan>[0]> = {}): ActionPlan =>
  makeActionPlan({
    seed: 11,
    mode: 'farm',
    stage: 'ai_test',
    tier: 1,
    build: build('a', {
      skills: [skill('s1', { reach: { range: 6 } }), skill('s2', { kind: 'aoe', power: 1.5, cd: 8, mp: 20, reach: { range: 3, radius: 5 } })],
      tactics: [
        { slot: 0, skill: 's2', when: { kind: 'targets_gte', n: 3 } },
        { slot: 1, skill: 's1', when: { kind: 'ready' } },
      ],
    }),
    waves: [wave(enemy('m1'), 3), wave(enemy('m2', { special: { cd: 4, mul: 2 } }), 4), { groups: [{ enemy: enemy('el', { elite: true, hp: 900 }), count: 1, row: 'front', arriveSec: 1 }] }],
    marks: [],
    arena: ARENA,
    ...over,
  });

const run = (p: ActionPlan, drive: (sim: ActionSim, i: number) => ActionInput, cap = 30 * 400): { sim: ActionSim; cues: ActionCue[]; maxAlive: number } => {
  const sim = new ActionSim(p);
  const cues: ActionCue[] = [];
  let maxAlive = 0;
  const bad: string[] = [];
  for (let i = 0; i < cap && !sim.ended; i++) {
    cues.push(...sim.step(ACTION_DT, drive(sim, i)));
    maxAlive = Math.max(maxAlive, sim.aliveFoes());
    for (const e of sim.ents) {
      if (!(Number.isFinite(e.x) && Number.isFinite(e.z) && Number.isFinite(e.hp))) bad.push(`NaN ${e.idx}@${i}`);
      if (e.hp < 0) bad.push(`HP âm ${e.idx}@${i}`);
      if (Math.abs(e.x) > ARENA.half || Math.abs(e.z) > ARENA.half) bad.push(`ra ngoài sân ${e.idx}@${i}`);
    }
  }
  expect(bad.slice(0, 5)).toEqual([]);
  return { sim, cues, maxAlive };
};

/** Kịch bản phím có hạt: chạy vòng, bấm chiêu lúc này lúc kia, bật/tắt tự động. */
const script = (sim: ActionSim, i: number): ActionInput => {
  void sim;
  const a = i / 40;
  return { mx: Math.cos(a), mz: Math.sin(a * 1.3), cast: i % 47 === 0 ? 1 : i % 89 === 0 ? 0 : -1, auto: Math.floor(i / 300) % 2 === 0 };
};

describe('action: kế hoạch', () => {
  it('bầy: quái thường ×HORDE_MUL, máu chia HORDE_HP_DIV; tinh anh giữ nguyên; tổng và thời lượng tối thiểu', () => {
    const p = plan();
    expect(p.waves[0]!.groups[0]!.count).toBe(3 * HORDE_MUL);
    expect(p.waves[0]!.groups[0]!.enemy.hp).toBe(Math.round(300 / HORDE_HP_DIV));
    expect(p.waves[2]!.groups[0]!.count).toBe(1);
    expect(p.waves[2]!.groups[0]!.enemy.hp).toBe(900);
    expect(actionTotals(p)).toEqual({ total: 3 * HORDE_MUL + 4 * HORDE_MUL + 1, elites: 1, bosses: 0 });
    expect(actionMinDurMs(22)).toBe(8000 + 150 * 22);
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });
});

describe('action: ActionSim', () => {
  it('tự lái thắng, không NaN, HP ≥ 0, giết đủ, kết thúc bằng cue end', () => {
    const { sim, cues } = run(plan(), (s) => autopilot(s));
    const sum = sim.summary;
    expect(sum.ended).toBe(true);
    expect(sum.winner).toBe('A');
    expect(sum.won).toBe(true);
    expect(sum.kills).toBe(sum.total);
    expect(sum.elites).toBe(1);
    expect(sum.durMs).toBe(Math.round(sum.sec * 1000));
    expect(cues.at(-1)).toEqual({ k: 'end', winner: 'A' });
    expect(cues.filter((c) => c.k === 'wave').map((c) => (c as { n: number }).n)).toEqual([1, 2, 3]);
    expect(cues.some((c) => c.k === 'tele')).toBe(true);
    expect(cues.filter((c) => c.k === 'death').length).toBe(sum.total);
    expect(sim.step(ACTION_DT, { mx: 0, mz: 0, cast: -1, auto: true })).toEqual([]);
  });

  it('xác định: cùng kế hoạch + cùng kịch bản phím → cùng chuỗi cue và tổng kết', () => {
    const a = run(plan(), script);
    const b = run(plan(), script);
    expect(a.cues).toEqual(b.cues);
    expect(a.sim.summary).toEqual(b.sim.summary);
    const c = run(plan({ seed: 12 }), script);
    expect(c.cues).not.toEqual(a.cues);
  });

  it('số quái sống không bao giờ vượt aliveMax (còn lại xếp hàng)', () => {
    const p = { ...plan({ waves: [wave(enemy('m1', { hp: 4000 }), 20)] }), aliveMax: 24 };
    const { maxAlive } = run(p, () => ({ mx: 0, mz: 0, cast: -1, auto: false }), 30 * 30);
    expect(maxAlive).toBe(24);
  });

  it('đứng yên không đánh được ai: quái kéo tới, người chơi chết → thua (B)', () => {
    const p = plan({ build: build('weak', { basic: [], stats: { ...build('x').stats, hp: 200 } }), waves: [wave(enemy('m1', { atk: 80 }), 4)] });
    const { sim } = run(p, () => ({ mx: 0, mz: 0, cast: -1, auto: false }));
    expect(sim.summary.winner).toBe('B');
    expect(sim.summary.won).toBe(false);
    expect(sim.ent(0)!.alive).toBe(false);
  });

  it('bấm chiêu tay: ra chiêu, vào hồi chiêu, ô sau hiện vòng hồi', () => {
    const sim = new ActionSim(plan());
    for (let i = 0; i < 60; i++) sim.step(ACTION_DT, { mx: 0, mz: 0, cast: -1, auto: false });
    const cues = sim.step(ACTION_DT, { mx: 0, mz: 0, cast: 1, auto: false });
    expect(cues.some((c) => c.k === 'cast' && c.skill === 's1')).toBe(true);
    const cd = sim.cooldowns();
    expect(cd).toHaveLength(5);
    expect(cd[1]!.id).toBe('s1');
    expect(cd[1]!.left).toBeGreaterThan(4.5);
    expect(cd[1]!.total).toBeCloseTo(5, 5);
    expect(cd[2]!.id).toBe('');
  });

  it('né được vạch cảnh báo: chạy ra khỏi vòng thì đòn đặc biệt không trúng', () => {
    // đòn thường của quái hẹn sau 49,5 s (attackCd/2): trong 40 s mọi sát thương lên người chơi là đòn đặc biệt
    const p = plan({ build: build('tank', { basic: [], stats: { ...build('x').stats, hp: 1e6 } }), waves: [wave(enemy('caster', { atk: 50, attackCd: 99, special: { cd: 3, mul: 3 } }), 1)] });
    const hitsOnMe = (dodge: boolean): { hits: number; teles: number } => {
      const sim = new ActionSim(p);
      let hits = 0;
      let teles = 0;
      let dir = 0;
      for (let i = 0; i < 30 * 40 && !sim.ended; i++) {
        const me = sim.ent(0)!;
        const t = sim.teles().find((x) => Math.hypot(me.x - x.x, me.z - x.z) <= x.r + 0.6);
        // né theo trục z (giữ hướng tới khi ra khỏi mọi vạch), hướng về giữa sân để không bị dồn vào tường
        if (!t) dir = 0;
        else if (dir === 0) dir = me.z > 0 ? -1 : 1;
        const inp: ActionInput = dodge && t ? { mx: 0, mz: dir, cast: -1, auto: false } : { mx: 0, mz: 0, cast: -1, auto: false };
        for (const c of sim.step(ACTION_DT, inp)) {
          if (c.k === 'hit' && c.dst === 0 && c.src !== 0) hits++;
          if (c.k === 'tele') teles++;
        }
      }
      return { hits, teles };
    };
    const still = hitsOnMe(false);
    expect(still.teles).toBeGreaterThan(3);
    expect(still.hits).toBe(still.teles);
    const moved = hitsOnMe(true);
    expect(moved.teles).toBeGreaterThan(3);
    expect(moved.hits).toBe(0);
  });

  it('Ải Chủ: cơ chế theo HP/thời gian, triệu tập không tính vào tổng, hạ boss = thắng', () => {
    const boss = enemy('boss', { boss: true, hp: 6000, atk: 10, level: 10 });
    const p = makeActionPlan({
      seed: 3,
      mode: 'boss',
      stage: 'ai_test',
      tier: 10,
      build: build('a', { stats: { ...build('x').stats, atk: 220, hp: 5000 } }),
      waves: [{ groups: [{ enemy: boss, count: 1, row: 'front', arriveSec: 1 }] }],
      boss: { enrageSec: 20, enrageRamp: 0.1, mechanics: [{ kind: 'summon', atHpFrac: 0.7, value: 2 }, { kind: 'shield', atSec: 5, value: 0.05 }], summon: enemy('add', { hp: 120 }) },
      marks: [],
      arena: ARENA,
    });
    const { sim, cues } = run(p, (s) => autopilot(s));
    expect(cues.filter((c) => c.k === 'mech').map((c) => (c as { kind: string }).kind).sort()).toEqual(['shield', 'summon']);
    expect(sim.ents.filter((e) => e.summoned).length).toBe(2 * HORDE_MUL);
    expect(sim.summary.bossKilled).toBe(true);
    expect(sim.summary.winner).toBe('A');
    expect(sim.summary.total).toBe(1);
    expect(sim.summary.kills).toBe(1);
  });
});
