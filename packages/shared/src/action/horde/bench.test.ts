// Đo vi mô: một bước `HordeSim` với 300 (desktop) / 150 (thấp) quái lính ĐANG SỐNG suốt lúc đo. Ngưỡng: trung bình < 2 ms mỗi bước (ngân sách CPU khung 8 ms,
// 30 bước/giây). In số đo để chép vào docs/handbook/horde.md.
import { describe, expect, it } from 'vitest';
import { build, enemy, skill, wave } from '../../idle/testkit';
import { ACTION_DT, type ActionInput } from '../types';
import { hordeAutopilot } from './ai';
import { makeHordePlan } from './plan';
import { HordeSim } from './sim';
import type { HordeKitSkill, HordePlan } from './types';

const ARENA = { cx: 0, cz: 0, half: 22 };

/** Kế hoạch giữ sân luôn đầy: lính rất trâu (không chết), cắn không đau, sinh hết ngay từ đầu; người chơi có đủ chiêu vùng + kiếm bay. */
/** Bộ chiêu bầy của phép đo H4: đủ năm hình, hồi chiêu ngắn nên mưa kiếm, quỹ đạo và lưỡi trăng gần như luôn chạy cùng lúc; cự kiếm r20 mỗi 4 giây. */
const KIT: HordeKitSkill[] = [
  { skill: 's4', shape: { kind: 'fan', range: 8, arc: 2.4435, knock: 9, cap: 48 } },
  { skill: 's2', shape: { kind: 'rain', range: 9, radius: 6, ticks: 4, every: 0.3, mul: 0.5, cap: 40 } },
  { skill: 's5', shape: { kind: 'orbit', radius: 4, width: 0.9, swords: 7, spin: 4.8, dur: 6, every: 0.2, entEvery: 5, mul: 0.3, knock: 4, cap: 24 } },
  { skill: 's3', shape: { kind: 'line', len: 16, half: 1.5, speed: 30, waves: 3, gap: 0.15, mul: 0.45, knock: 6, cap: 40 } },
  { skill: 'u', shape: { kind: 'drop', range: 6, radius: 20, knock: 10, cap: 300 } },
];

function fullPlan(alive: number, kit = false): HordePlan {
  const hero = build('a', {
    stats: { ...build('x').stats, hp: 10_000_000, mp: 1_000_000, regenMp: 10_000 },
    skills: [
      ...(kit ? [skill('s5', { power: 2.3, cd: 5, mp: 1 }), skill('u', { kind: 'aoe', power: 3.7, cd: 4, mp: 1, hitAt: 0.75, lock: 1 })] : []),
      skill('s2', { kind: 'aoe', power: 1.5, cd: 2, mp: 1, reach: { range: 3, radius: 6 } }), skill('s3', { kind: 'line', power: 1.2, cd: 1.5, mp: 1, reach: { range: 10 } }), skill('s4', { power: 1, cd: 1, mp: 1, reach: { range: 5, arc: 2 } }),
    ],
    // có bộ chiêu: quỹ đạo (6 s, hồi 5 s) ở khe đầu để luôn chạy, rồi mưa kiếm, lưỡi trăng, quạt
    tactics: (kit ? ['s5', 's2', 's3', 's4'] : ['s2', 's3', 's4']).map((id, slot) => ({ slot, skill: id, when: { kind: 'ready' as const } })),
    ...(kit ? { ult: { skill: 'u', when: { kind: 'ready' as const } } } : {}),
  });
  const p = makeHordePlan({ seed: 9, mode: 'farm', stage: 'bench', tier: 1, build: hero, ref: hero, waves: [wave(enemy('m1'), 10), wave(enemy('m2'), 10)], marks: [], arena: ARENA, maxSec: 600, ...(kit ? { kit: KIT } : {}) });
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

function measure(alive: number, collide: boolean, kit = false): { mean: number; p95: number; max: number; minAlive: number; zones: number } {
  const sim = new HordeSim(fullPlan(alive, kit), collide ? { collide: (pt) => void (pt.x += 0) } : {});
  const input = (i: number): ActionInput => {
    const a = hordeAutopilot(sim);
    // chạy vòng để bầy luôn di chuyển (tách nhau, đổi ô lưới) thay vì đứng ép quanh người chơi
    return i % 90 < 60 ? { ...a, mx: Math.cos(i / 50), mz: Math.sin(i / 50) } : a;
  };
  for (let i = 0; i < 300; i++) sim.step(ACTION_DT, input(i));
  const ts: number[] = [];
  let minAlive = Number.POSITIVE_INFINITY;
  let zones = 0;
  for (let i = 0; i < 900; i++) {
    const inp = input(300 + i);
    const t0 = performance.now();
    sim.step(ACTION_DT, inp);
    ts.push(performance.now() - t0);
    minAlive = Math.min(minAlive, sim.minions());
    zones += sim.zones();
  }
  expect(sim.ended).toBe(false);
  ts.sort((a, b) => a - b);
  return { mean: ts.reduce((a, b) => a + b, 0) / ts.length, p95: ts[Math.floor(ts.length * 0.95)]!, max: ts[ts.length - 1]!, minAlive, zones: zones / ts.length };
}

describe('horde: đo một bước mô phỏng', () => {
  it('300 lính sống: trung bình < 2 ms mỗi bước; 150 lính: < 1 ms', () => {
    const rows = [
      { n: 300, ...measure(300, false) },
      { n: 300, collide: true, ...measure(300, true) },
      { n: 150, ...measure(150, false) },
      { n: 300, kit: true, ...measure(300, false, true) },
      { n: 150, kit: true, ...measure(150, false, true) },
    ];
    console.log('[horde bench] ms/bước ' + rows.map((r) => `${r.n}${'collide' in r ? '+collide' : ''}${'kit' in r ? `+bộ chiêu bầy (${r.zones.toFixed(1)} vùng)` : ''}: tb ${r.mean.toFixed(3)} p95 ${r.p95.toFixed(3)} max ${r.max.toFixed(3)}`).join(' | '));
    expect(rows[0]!.minAlive).toBe(300);
    expect(rows[2]!.minAlive).toBe(150);
    expect(rows[0]!.mean).toBeLessThan(2);
    expect(rows[1]!.mean).toBeLessThan(2);
    expect(rows[2]!.mean).toBeLessThan(1);
    // H4: bộ chiêu bầy chạy liên tục (vùng kéo dài luôn có) vẫn trong cùng ngưỡng
    expect(rows[3]!.minAlive).toBe(300);
    expect(rows[3]!.zones).toBeGreaterThan(1);
    expect(rows[3]!.mean).toBeLessThan(2);
    expect(rows[4]!.mean).toBeLessThan(1);
  });
});
