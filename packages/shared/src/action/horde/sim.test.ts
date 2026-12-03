import { describe, expect, it } from 'vitest';
import { hashSeed } from '../../idle/rng';
import { build, enemy, skill, wave } from '../../idle/testkit';
import { ACTION_ALIVE_MAX, ACTION_DT, type ActionCue, type ActionInput } from '../types';
import { hordeAutopilot } from './ai';
import { hordeOnboard, hordeRefHit, hordeTotals, makeHordePlan, type HordePlanInput } from './plan';
import { HordeSim } from './sim';
import {
  HEF_KILL,
  HEV_BITE,
  HEV_HIT,
  HEV_SHOT,
  HEV_SPAWN,
  SEA_ALIVE_MAX,
  SEA_BITE_MUL,
  SEA_ELITE_HP_MUL,
  SEA_ELITES_PER_PEAK,
  SEA_HP_OF_HIT,
  SEA_MUL,
  SEA_NEW,
  SEA_PEAKS,
  SEA_TIDE_RISE,
  SEA_TIDE_SEC,
  SEA_TOTAL_CLAMP,
  type HordePlan,
} from './types';

const ARENA = { cx: 0, cz: 0, half: 22 };
const REF = build('ref');
const HERO = build('a', {
  skills: [skill('s1', { reach: { range: 6 } }), skill('s2', { kind: 'aoe', power: 1.5, cd: 6, mp: 20, reach: { range: 3, radius: 5 } }), skill('s3', { kind: 'line', power: 1.2, cd: 4, mp: 10, reach: { range: 9 } })],
  tactics: [
    { slot: 0, skill: 's2', when: { kind: 'targets_gte', n: 3 } },
    { slot: 1, skill: 's3', when: { kind: 'targets_gte', n: 2 } },
    { slot: 2, skill: 's1', when: { kind: 'ready' } },
  ],
});

const plan = (over: Partial<HordePlanInput> = {}): HordePlan =>
  makeHordePlan({
    seed: 11,
    mode: 'farm',
    stage: 'ai_test',
    tier: 1,
    build: HERO,
    ref: REF,
    waves: [wave(enemy('m1', { atk: 4 }), 12), wave(enemy('m2', { atk: 6 }), 8), { groups: [{ enemy: enemy('el', { elite: true, hp: 900 }), count: 1, row: 'front', arriveSec: 1 }] }],
    marks: [],
    arena: ARENA,
    ...over,
  });

interface Run {
  sim: HordeSim;
  cues: ActionCue[];
  maxMinions: number;
  hash: number;
  counts: Record<number, number>;
}

const run = (p: HordePlan, drive: (sim: HordeSim, i: number) => ActionInput = (s) => hordeAutopilot(s), cap = 30 * 200): Run => {
  const sim = new HordeSim(p);
  const cues: ActionCue[] = [];
  let maxMinions = 0;
  let hash = 0;
  const counts: Record<number, number> = {};
  const bad: string[] = [];
  for (let i = 0; i < cap && !sim.ended; i++) {
    cues.push(...sim.step(ACTION_DT, drive(sim, i)));
    const ev = sim.events;
    for (let k = 0; k < ev.n; k++) {
      counts[ev.kind[k]!] = (counts[ev.kind[k]!] ?? 0) + 1;
      hash = hashSeed(hash, ev.kind[k]!, ev.slot[k]!, ev.flags[k]!, Math.round(ev.v[k]!), Math.round(ev.x[k]! * 1000), Math.round(ev.z[k]! * 1000));
    }
    const fl = sim.field;
    maxMinions = Math.max(maxMinions, fl.n);
    let alive = 0;
    for (let j = 0; j < fl.hi; j++) {
      if (!fl.alive[j]) continue;
      alive++;
      if (!(Number.isFinite(fl.x[j]!) && Number.isFinite(fl.z[j]!))) bad.push(`NaN lính ${j}@${i}`);
      if (Math.abs(fl.x[j]!) > ARENA.half || Math.abs(fl.z[j]!) > ARENA.half) bad.push(`lính ra ngoài sân ${j}@${i}`);
      if (fl.hp[j]! <= 0) bad.push(`lính sống mà hết máu ${j}@${i}`);
    }
    if (alive !== fl.n) bad.push(`đếm lệch ${alive}/${fl.n}@${i}`);
    if (fl.n > p.horde.aliveMax) bad.push(`quá trần ${fl.n}@${i}`);
    for (const e of sim.ents) if (!(Number.isFinite(e.x) && Number.isFinite(e.z) && Number.isFinite(e.hp)) || e.hp < 0) bad.push(`thực thể hỏng ${e.idx}@${i}`);
  }
  expect(bad.slice(0, 5)).toEqual([]);
  expect(sim.events.dropped).toBe(0);
  return { sim, cues, maxMinions, hash, counts };
};

describe('horde: kế hoạch', () => {
  it('quái thường → bầy lính (kẹp), thủy triều đủ tổng; tinh anh ba đỉnh; trần theo thiết bị; nhập môn (H5): ít chiêu bầy = bầy nhỏ, lính một đòn chết', () => {
    // không bộ chiêu bầy (hoặc ≤ 1 chiêu): bộ số nhập môn SEA_NEW, kiếm bay một phát một con
    const p = plan();
    const t = hordeTotals(p);
    expect(hordeOnboard(REF, undefined)).toBe(0);
    expect(t.minions).toBe(Math.min(SEA_TOTAL_CLAMP[1], Math.max(SEA_TOTAL_CLAMP[0], 20 * SEA_NEW.mul)));
    expect(p.horde.tides.reduce((s, x) => s + x.count, 0)).toBe(t.minions);
    expect(p.horde.types.map((x) => x.enemy.id)).toEqual(['m1', 'm2']);
    for (const ty of p.horde.types) {
      expect(ty.enemy.hp).toBeLessThan(hordeRefHit(REF, ty.enemy));
      expect(ty.enemy.hp).toBeGreaterThan(0);
      expect(ty.enemy.elite ?? ty.enemy.boss).toBeUndefined();
    }
    // build tham chiếu có đủ 3 chiêu bầy: bầy đầy đủ (SEA_MUL), lính cần SEA_HP_OF_HIT đòn thường, triều dồn trong SEA_TIDE_RISE của pha
    const kit = HERO.skills.map((s) => ({ skill: s.id, shape: { kind: 'drop' as const, range: 6, radius: 4, knock: 0, cap: 40 } }));
    const ref3 = { ...REF, tactics: HERO.tactics };
    expect(hordeOnboard(ref3, kit)).toBe(1);
    expect(hordeOnboard({ ...REF, tactics: HERO.tactics.slice(0, 2) }, kit)).toBe(0.5);
    expect(hordeOnboard({ ...REF, tactics: HERO.tactics.slice(0, 1) }, kit)).toBe(0);
    const full = plan({ ref: ref3, kit });
    expect(hordeTotals(full).minions).toBe(Math.min(SEA_TOTAL_CLAMP[1], 20 * SEA_MUL));
    for (const ty of full.horde.types) expect(ty.enemy.hp).toBe(Math.floor(hordeRefHit(REF, ty.enemy) * SEA_HP_OF_HIT));
    const T = full.horde.tides[0]!;
    expect(T.toSec - T.fromSec).toBeCloseTo((SEA_TIDE_SEC / SEA_PEAKS) * SEA_TIDE_RISE, 6);
    expect(full.waves[0]!.groups[0]!.enemy.hp).toBe(Math.round(900 * SEA_ELITE_HP_MUL));
    expect(p.waves[0]!.groups[0]!.enemy.hp).toBe(Math.round(900 * SEA_NEW.eliteHp));
    // ATK cú cắn giữ phần lẻ (không sàn 1)
    expect(full.horde.types[0]!.enemy.atk).toBeCloseTo(4 * SEA_BITE_MUL, 2);
    expect(p.horde.types[0]!.enemy.atk).toBeCloseTo(4 * SEA_NEW.biteMul, 2);
    expect(p.horde.phases.length).toBe(SEA_PEAKS);
    expect(p.waves.length).toBe(1);
    expect(p.waves[0]!.groups.map((g) => g.count)).toEqual(SEA_ELITES_PER_PEAK.slice(0, SEA_PEAKS));
    expect(p.waves[0]!.groups.every((g) => g.enemy.elite && g.enemy.special && g.count >= 3 && g.count <= 8)).toBe(true);
    expect(t.total).toBe(t.minions + t.elites);
    expect(p.horde.aliveMax).toBe(SEA_ALIVE_MAX.desktop);
    expect(plan({ low: true }).horde.aliveMax).toBe(SEA_ALIVE_MAX.low);
    // trần thực thể (tinh anh, quái triệu tập) vẫn là hằng của chế độ chơi tay, không đổi
    expect(p.aliveMax).toBe(ACTION_ALIVE_MAX.desktop);
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });

  it('Ải không có tinh anh: nâng quái thường khỏe nhất; Ải Chủ: giữ kế hoạch chơi tay, không có lính', () => {
    const p = plan({ waves: [wave(enemy('m1'), 10), wave(enemy('big', { hp: 500 }), 4)] });
    expect(p.waves[0]!.groups[0]!.enemy.id).toBe('big');
    expect(p.waves[0]!.groups[0]!.enemy.elite).toBe(true);
    const bossWaves = [{ groups: [{ enemy: enemy('bs', { boss: true, hp: 5000 }), count: 1, row: 'front' as const, arriveSec: 2 }] }];
    const b = plan({ mode: 'boss', waves: bossWaves, boss: { enrageSec: 60, enrageRamp: 0.1, mechanics: [] } });
    expect([b.horde.total, b.horde.tides.length, b.horde.phases.length]).toEqual([0, 0, 0]);
    expect(b.waves[0]!.groups[0]!.enemy.boss).toBe(true);
    expect(hordeTotals(b)).toEqual({ total: 1, minions: 0, elites: 0, bosses: 1 });
  });
});

describe('horde: mô phỏng', () => {
  it('xác định: cùng hạt → cùng tổng kết, cùng chuỗi cue và sự kiện; khác hạt → khác', () => {
    const a = run(plan());
    const b = run(plan());
    expect(a.sim.summary).toEqual(b.sim.summary);
    expect(a.hash).toBe(b.hash);
    expect(a.cues).toEqual(b.cues);
    const c = run(plan({ seed: 12 }));
    expect(c.hash).not.toBe(a.hash);
  });

  it('tự lái thắng: giết đủ lính + tinh anh, ba pha, sân đầy tới gần trần; bản thấp không vượt 150', () => {
    const a = run(plan());
    const s = a.sim.summary;
    expect(s.winner).toBe('A');
    expect(s.kills).toBe(s.total);
    expect(s.elites).toBe(hordeTotals(a.sim.plan as HordePlan).elites);
    expect(s.waveCount).toBe(SEA_PEAKS);
    expect(a.cues.filter((c) => c.k === 'wave').map((c) => (c as { n: number }).n)).toEqual([1, 2, 3]);
    expect(a.maxMinions).toBeGreaterThan(120);
    expect(a.counts[HEV_SPAWN]).toBe(hordeTotals(a.sim.plan as HordePlan).minions);
    expect(a.counts[HEV_SHOT]).toBeGreaterThan(50);
    expect(s.sec).toBeGreaterThan(60);
    expect(s.sec).toBeLessThan(170);
    expect(a.sim.aliveFoes()).toBe(0);
    const low = run(plan({ low: true }));
    expect(low.maxMinions).toBeLessThanOrEqual(SEA_ALIVE_MAX.low);
    expect(low.maxMinions).toBeGreaterThan(100);
    expect(low.sim.summary.kills).toBe(low.sim.summary.total);
  });

  it('kiếm bay: build tham chiếu một đòn một con, xuyên tối đa `pierce` con mỗi phát; không chiêu vẫn dọn được bầy', () => {
    const p = plan({ build: build('ref', { stats: { ...REF.stats, hp: 1_000_000 } }), seed: 5 });
    const sim = new HordeSim(p);
    let hits = 0;
    let kills = 0;
    let shots = 0;
    for (let i = 0; i < 30 * 40 && !sim.ended; i++) {
      sim.step(ACTION_DT, { mx: 0, mz: 0, cast: -1, auto: false });
      const ev = sim.events;
      let hitsNow = 0;
      for (let k = 0; k < ev.n; k++) {
        if (ev.kind[k] === HEV_SHOT) shots++;
        if (ev.kind[k] !== HEV_HIT) continue;
        hits++;
        hitsNow++;
        if (ev.flags[k]! & HEF_KILL) kills++;
      }
      // tối đa 3 kiếm đang bay × pierce
      expect(hitsNow).toBeLessThanOrEqual(3 * p.horde.sword.pierce);
    }
    expect(shots).toBeGreaterThan(40);
    expect(kills).toBeGreaterThan(shots);
    expect(kills).toBe(hits);
    expect(kills).toBeLessThanOrEqual(shots * p.horde.sword.pierce);
    expect(sim.summary.kills).toBe(kills);
  });

  it('chiêu vùng quét lính qua lưới: một lần ra chiêu hạ nhiều con (hơn số xuyên của kiếm bay)', () => {
    const sim = new HordeSim(plan({ seed: 3 }));
    let best = 0;
    for (let i = 0; i < 30 * 30 && !sim.ended; i++) {
      const cues = sim.step(ACTION_DT, { mx: 0, mz: 0, cast: -1, auto: true });
      void cues;
      const ev = sim.events;
      let skillKills = 0;
      for (let k = 0; k < ev.n; k++) if (ev.kind[k] === HEV_HIT && ev.flags[k]! & 4 && ev.flags[k]! & HEF_KILL) skillKills++;
      best = Math.max(best, skillKills);
    }
    expect(best).toBeGreaterThan(6);
  });

  it('cắn: đứng yên giữa bầy thì mất máu, cue trúng đòn mang src −1; lính không có ATK thì không cắn', () => {
    const weak = build('w', { stats: { ...REF.stats, atk: 1, hp: 100000 }, basic: [] });
    const a = new HordeSim(plan({ build: weak }));
    let bites = 0;
    let hurt = 0;
    for (let i = 0; i < 30 * 25; i++) {
      for (const c of a.step(ACTION_DT, { mx: 0, mz: 0, cast: -1, auto: false })) if (c.k === 'hit' && c.dst === 0 && c.src === -1) hurt += c.v;
      for (let k = 0; k < a.events.n; k++) if (a.events.kind[k] === HEV_BITE) bites++;
    }
    expect(bites).toBeGreaterThan(20);
    expect(hurt).toBeGreaterThan(0);
    expect(a.ent(0)!.hp).toBe(100000 - hurt);
    const b = new HordeSim(plan({ build: weak, waves: [wave(enemy('m0', { atk: 0 }), 20)] }));
    let bites0 = 0;
    for (let i = 0; i < 30 * 25; i++) {
      b.step(ACTION_DT, { mx: 0, mz: 0, cast: -1, auto: false });
      for (let k = 0; k < b.events.n; k++) if (b.events.kind[k] === HEV_BITE) bites0++;
    }
    expect(bites0).toBe(0);
  });

  it('ý định bẩn (NaN, vô cực, ô chiêu sai) không làm hỏng trạng thái; hết giờ thì hòa', () => {
    const dirty = (_s: HordeSim, i: number): ActionInput => ({ mx: i % 3 === 0 ? Number.NaN : Number.POSITIVE_INFINITY, mz: i % 5 === 0 ? -Number.POSITIVE_INFINITY : 1e30, cast: (i % 7) as ActionInput['cast'], auto: i % 2 === 0 });
    const r = run(plan({ maxSec: 20 }), dirty);
    expect(r.sim.ended).toBe(true);
    expect(['timeout', 'A', 'B']).toContain(r.sim.summary.winner);
  });
});
