// Đo vi mô: một bước `HordeSim` với 300 (desktop) / 150 (thấp) quái lính ĐANG SỐNG suốt lúc đo. Ngưỡng: trung bình < 2 ms mỗi bước (ngân sách CPU khung 8 ms,
// 30 bước/giây). In số đo để chép vào docs/handbook/horde.md.
import { describe, expect, it } from 'vitest';
import { build, enemy, skill, wave } from '../../idle/testkit';
import { ACTION_DT, type ActionInput } from '../types';
import { hordeAutopilot } from './ai';
import { makeHordePlan } from './plan';
import { HordeSim } from './sim';
import type { HordePlan } from './types';

const ARENA = { cx: 0, cz: 0, half: 22 };

/** Kế hoạch giữ sân luôn đầy: lính rất trâu (không chết), cắn không đau, sinh hết ngay từ đầu; người chơi có đủ chiêu vùng + kiếm bay. */
function fullPlan(alive: number): HordePlan {
  const hero = build('a', {
    stats: { ...build('x').stats, hp: 10_000_000, mp: 1_000_000, regenMp: 10_000 },
    skills: [skill('s2', { kind: 'aoe', power: 1.5, cd: 2, mp: 1, reach: { range: 3, radius: 6 } }), skill('s3', { kind: 'line', power: 1.2, cd: 1.5, mp: 1, reach: { range: 10 } }), skill('s4', { power: 1, cd: 1, mp: 1, reach: { range: 5, arc: 2 } })],
    tactics: [
      { slot: 0, skill: 's2', when: { kind: 'ready' } },
      { slot: 1, skill: 's3', when: { kind: 'ready' } },
      { slot: 2, skill: 's4', when: { kind: 'ready' } },
    ],
  });
  const p = makeHordePlan({ seed: 9, mode: 'farm', stage: 'bench', tier: 1, build: hero, ref: hero, waves: [wave(enemy('m1'), 10), wave(enemy('m2'), 10)], marks: [], arena: ARENA, maxSec: 600 });
  for (const t of p.horde.types) t.enemy.hp = 2_000_000_000;
  p.horde.aliveMax = alive;
  p.horde.total = alive;
  p.horde.tides = [
    { type: 0, fromSec: 0, toSec: 0, count: alive / 2, pack: 8 },
    { type: 1, fromSec: 0, toSec: 0, count: alive / 2, pack: 8 },
  ];
  p.waves = [{ trickleSec: 0.3, groups: [{ enemy: enemy('el', { elite: true, hp: 2_000_000_000, special: { cd: 4, mul: 1 } }), count: 5, ring: 13, delaySec: 1 }] }];
  return p;
}

function measure(alive: number, collide: boolean): { mean: number; p95: number; max: number; minAlive: number } {
  const sim = new HordeSim(fullPlan(alive), collide ? { collide: (pt) => void (pt.x += 0) } : {});
  const input = (i: number): ActionInput => {
    const a = hordeAutopilot(sim);
    // chạy vòng để bầy luôn di chuyển (tách nhau, đổi ô lưới) thay vì đứng ép quanh người chơi
    return i % 90 < 60 ? { ...a, mx: Math.cos(i / 50), mz: Math.sin(i / 50) } : a;
  };
  for (let i = 0; i < 300; i++) sim.step(ACTION_DT, input(i));
  const ts: number[] = [];
  let minAlive = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 900; i++) {
    const inp = input(300 + i);
    const t0 = performance.now();
    sim.step(ACTION_DT, inp);
    ts.push(performance.now() - t0);
    minAlive = Math.min(minAlive, sim.minions());
  }
  expect(sim.ended).toBe(false);
  ts.sort((a, b) => a - b);
  return { mean: ts.reduce((a, b) => a + b, 0) / ts.length, p95: ts[Math.floor(ts.length * 0.95)]!, max: ts[ts.length - 1]!, minAlive };
}

describe('horde: đo một bước mô phỏng', () => {
  it('300 lính sống: trung bình < 2 ms mỗi bước; 150 lính: < 1 ms', () => {
    const rows = [
      { n: 300, ...measure(300, false) },
      { n: 300, collide: true, ...measure(300, true) },
      { n: 150, ...measure(150, false) },
    ];
    console.log('[horde bench] ms/bước ' + rows.map((r) => `${r.n}${'collide' in r ? '+collide' : ''}: tb ${r.mean.toFixed(3)} p95 ${r.p95.toFixed(3)} max ${r.max.toFixed(3)}`).join(' | '));
    expect(rows[0]!.minAlive).toBe(300);
    expect(rows[2]!.minAlive).toBe(150);
    expect(rows[0]!.mean).toBeLessThan(2);
    expect(rows[1]!.mean).toBeLessThan(2);
    expect(rows[2]!.mean).toBeLessThan(1);
  });
});
