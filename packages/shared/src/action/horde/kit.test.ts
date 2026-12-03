// Bộ chiêu vùng của Biển Quái (H4): mỗi hình (quạt, mưa kiếm, quỹ đạo, lưỡi trăng, cự kiếm) hạ ĐÚNG những quái lính nằm trong hình mà sự kiện `HEV_FX`
// mô tả (lớp vẽ dựng VFX từ chính sự kiện đó: thấy gì trúng nấy), trần mục tiêu, xác định, vùng kéo dài và ô vùng.
import { describe, expect, it } from 'vitest';
import { hashSeed } from '../../idle/rng';
import { build, enemy, skill, wave } from '../../idle/testkit';
import type { IdleBuild, IdleSkill } from '../../idle/simtypes';
import { ACTION_DT, ACTION_HZ, type ActionCue, type ActionInput } from '../types';
import { hordeAutopilot } from './ai';
import { makeHordePlan } from './plan';
import { HordeSim } from './sim';
import { HEF_KILL, HEF_SKILL, HEV_AIM, HEV_FX, HEV_HIT, HFX_CAST, HFX_END, HFX_HIT, SEA_ZONES, clampHordeShape, type HordePlan, type HordeShape } from './types';

const ARENA = { cx: 0, cz: 0, half: 22 };
const RAD = 0.38;
const EPS = 2e-3;
const IDLE: ActionInput = { mx: 0, mz: 0, cast: -1, auto: false };
const CAST0: ActionInput = { mx: 0, mz: 0, cast: 0, auto: false };

const hero = (skills: IdleSkill[], over: Partial<IdleBuild> = {}): IdleBuild =>
  build('h', {
    stats: { ...build('x').stats, hp: 1_000_000, mp: 100_000, critChance: 0 },
    basic: [],
    skills,
    tactics: skills.slice(0, 4).map((s, i) => ({ slot: i, skill: s.id, when: { kind: 'ready' as const } })),
    ...over,
  });

/** Kế hoạch không thủy triều, không tinh anh: test tự đặt quái lính đứng yên (tốc độ 0, không cắn) vào sân. */
function labPlan(b: IdleBuild, kit: { skill: string; shape: HordeShape }[], hp = 1): HordePlan {
  const p = makeHordePlan({ seed: 5, mode: 'farm', stage: 'lab', tier: 1, build: b, ref: b, waves: [wave(enemy('m1', { atk: 0 }), 10)], marks: [{ id: 'mk', max: 9, dur: 30 }], arena: ARENA, kit, maxSec: 600 });
  p.horde.tides = [];
  p.horde.total = 0;
  p.waves = [];
  for (const t of p.horde.types) {
    t.enemy.hp = hp;
    t.speed = 0;
  }
  return p;
}

/** Lưới quái lính đứng yên cách nhau 1,5 m phủ ±14,25 m (400 con), lệch khỏi gốc để không con nào trùng người chơi. */
function grid(sim: HordeSim, hp = 1, only?: (x: number, z: number) => boolean): void {
  for (let iz = 0; iz < 20; iz++) {
    for (let ix = 0; ix < 20; ix++) {
      const x = -14.25 + ix * 1.5;
      const z = -14.25 + iz * 1.5;
      if (only && !only(x, z)) continue;
      sim.field.spawn(0, x, z, hp, RAD, 0, 0, 1);
    }
  }
  sim.field.rebuild();
}

interface Fx {
  step: number;
  slot: number;
  kit: number;
  phase: number;
  v: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
}
interface StepLog {
  /** Vị trí quái lính đang sống TRƯỚC bước (ô nhớ → [x, z]). */
  before: Map<number, [number, number]>;
  fx: Fx[];
  /** Ô nhớ quái lính trúng chiêu ở bước này (theo thứ tự sự kiện). */
  hits: number[];
  kills: number;
  cues: ActionCue[];
}

function drive(sim: HordeSim, steps: number, input: (i: number) => ActionInput): StepLog[] {
  const out: StepLog[] = [];
  for (let i = 0; i < steps && !sim.ended; i++) {
    const fl = sim.field;
    const before = new Map<number, [number, number]>();
    for (let j = 0; j < fl.hi; j++) if (fl.alive[j]) before.set(j, [fl.x[j]!, fl.z[j]!]);
    const cues = sim.step(ACTION_DT, input(i));
    const ev = sim.events;
    const log: StepLog = { before, fx: [], hits: [], kills: 0, cues };
    for (let k = 0; k < ev.n; k++) {
      if (ev.kind[k] === HEV_FX) log.fx.push({ step: i, slot: ev.slot[k]!, kit: ev.type[k]!, phase: ev.flags[k]!, v: ev.v[k]!, x: ev.x[k]!, z: ev.z[k]!, dx: ev.dx[k]!, dz: ev.dz[k]! });
      else if (ev.kind[k] === HEV_HIT && ev.flags[k]! & HEF_SKILL) {
        log.hits.push(ev.slot[k]!);
        if (ev.flags[k]! & HEF_KILL) log.kills++;
      }
    }
    out.push(log);
  }
  expect(sim.events.dropped).toBe(0);
  return out;
}

/** So tập trúng với vị từ hình: con nằm hẳn trong (lề `EPS`) phải trúng, con nằm hẳn ngoài không được trúng; con sát mép bỏ qua (sai số float32 của sự kiện). */
function expectShape(before: Map<number, [number, number]>, hits: readonly number[], signed: (x: number, z: number) => number): { inside: number } {
  const got = new Set(hits);
  expect(got.size).toBe(hits.length);
  let inside = 0;
  const missed: number[] = [];
  const extra: number[] = [];
  for (const [j, [x, z]] of before) {
    const d = signed(x, z);
    if (d < -EPS) {
      inside++;
      if (!got.has(j)) missed.push(j);
    } else if (d > EPS && got.has(j)) extra.push(j);
  }
  expect({ missed, extra }).toEqual({ missed: [], extra: [] });
  return { inside };
}

const fxOf = (logs: StepLog[], phase: number): Fx[] => logs.flatMap((l) => l.fx.filter((f) => f.phase === phase));
const FAN: HordeShape = { kind: 'fan', range: 8, arc: (140 * Math.PI) / 180, knock: 9, cap: 512 };
const RAIN: HordeShape = { kind: 'rain', range: 9, radius: 6, ticks: 4, every: 0.3, mul: 0.5, cap: 512 };
const ORBIT: HordeShape = { kind: 'orbit', radius: 4, width: 0.9, swords: 7, spin: 4.8, dur: 6, every: 0.2, entEvery: 5, mul: 0.3, knock: 0, cap: 512 };
const LINE: HordeShape = { kind: 'line', len: 16, half: 1.5, speed: 30, waves: 3, gap: 0.15, mul: 0.45, knock: 0, cap: 512 };
const DROP: HordeShape = { kind: 'drop', range: 6, radius: 20, knock: 10, cap: 512 };

describe('horde kit: kẹp dữ liệu hình', () => {
  it('số lạ (NaN, âm, quá lớn) về miền hợp lệ; loại hình không biết → null; hình hợp lệ giữ nguyên', () => {
    for (const sh of [FAN, RAIN, ORBIT, LINE, DROP]) expect(clampHordeShape(sh)).toEqual(sh);
    const bad = clampHordeShape({ kind: 'rain', range: Number.NaN, radius: 1e9, ticks: -4, every: 0, mul: Number.POSITIVE_INFINITY, cap: 1e9 } as HordeShape)!;
    expect(bad).toEqual({ kind: 'rain', range: 9, radius: 12, ticks: 1, every: 0.1, mul: 0.4, cap: 512 });
    const line = clampHordeShape({ kind: 'line', len: 1e9, half: 0, speed: 0, waves: 99, gap: 0, mul: -1, knock: -5, cap: 0 } as HordeShape)!;
    expect(line).toEqual({ kind: 'line', len: 30, half: 0.3, speed: 8, waves: 6, gap: 0.05, mul: 0, knock: 0, cap: 1 });
    expect(clampHordeShape({ kind: 'nova' } as unknown as HordeShape)).toBeNull();
    expect(clampHordeShape(null as unknown as HordeShape)).toBeNull();
  });
});

describe('horde kit: hình trúng = hình của sự kiện', () => {
  it('quạt 140° tầm 8 m: hạ đúng các con trong quạt tính từ gốc + hướng của HFX_HIT; báo trước đúng thời điểm', () => {
    const sk = skill('fan', { power: 2, cd: 30, hitAt: 0.4, lock: 0.8 });
    const sim = new HordeSim(labPlan(hero([sk]), [{ skill: 'fan', shape: FAN }]));
    grid(sim);
    const logs = drive(sim, 40, (i) => (i === 0 ? CAST0 : IDLE));
    const cast = fxOf(logs, HFX_CAST);
    const hit = fxOf(logs, HFX_HIT);
    expect(cast.length).toBe(1);
    expect(hit.length).toBe(1);
    expect(cast[0]!.v).toBeCloseTo(0.4, 5);
    expect(hit[0]!.step - cast[0]!.step).toBe(Math.round(0.4 * ACTION_HZ));
    expect(hit[0]!.slot).toBe(-1);
    expect(fxOf(logs, HFX_END).length).toBe(0);
    const h = hit[0]!;
    expect(Math.hypot(h.dx, h.dz)).toBeCloseTo(1, 5);
    const cos = Math.cos(FAN.arc / 2);
    const log = logs[h.step]!;
    const { inside } = expectShape(log.before, log.hits, (x, z) => {
      const d = Math.hypot(x - h.x, z - h.z);
      const radial = d - (FAN.range + RAD);
      // lề góc quy ra mét ở khoảng cách d
      const ang = (cos - ((x - h.x) * h.dx + (z - h.z) * h.dz) / d) * d;
      return Math.max(radial, ang);
    });
    expect(inside).toBeGreaterThan(20);
    expect(log.kills).toBe(log.hits.length);
    // ngoài bước trúng không còn đòn chiêu nào
    expect(logs.reduce((s, l) => s + l.hits.length, 0)).toBe(log.hits.length);
    expect(sim.summary.kills).toBe(log.hits.length);
  });

  it('cự kiếm (drop) r20: nổ đúng vòng tròn quanh tâm đã chốt lúc ra chiêu; tâm đặt lên tốp dày nhất trong tầm', () => {
    const sk = skill('ult', { power: 3, cd: 30, hitAt: 0.75, lock: 1, kind: 'aoe' });
    const shape: HordeShape = { ...DROP, radius: 7 };
    const sim = new HordeSim(labPlan(hero([sk]), [{ skill: 'ult', shape }]));
    // hai tốp: tốp dày ở (+4,5; +4,5), tốp thưa ở phía đối diện
    grid(sim, 1, (x, z) => (x > 2 && z > 2 && x < 8 && z < 8) || (x < -6 && z < -6 && (Math.round(x * 2) + Math.round(z * 2)) % 4 === 0));
    const logs = drive(sim, 40, (i) => (i === 0 ? CAST0 : IDLE));
    const c = fxOf(logs, HFX_CAST)[0]!;
    const h = fxOf(logs, HFX_HIT)[0]!;
    expect([h.x, h.z]).toEqual([c.x, c.z]);
    expect(Math.hypot(c.x, c.z)).toBeLessThanOrEqual(shape.range + 1e-4);
    expect(c.x).toBeGreaterThan(2);
    expect(c.z).toBeGreaterThan(2);
    const log = logs[h.step]!;
    const { inside } = expectShape(log.before, log.hits, (x, z) => Math.hypot(x - h.x, z - h.z) - (shape.radius + RAD));
    expect(inside).toBeGreaterThan(10);
    // điểm ngắm đi kèm cue ra chiêu (lớp trình bày quay người / hướng VFX)
    const ev0 = logs[0]!.cues.find((q) => q.k === 'cast');
    expect(ev0 && ev0.k === 'cast' && ev0.target).toBe(-1);
  });

  it('mưa kiếm: `ticks` nhịp cách đều trên CÙNG tâm, mỗi nhịp trúng đúng các con trong vòng tròn lúc đó, hết nhịp thì HFX_END', () => {
    const sk = skill('rain', { power: 2, cd: 30, hitAt: 0.4, lock: 0.8, kind: 'aoe' });
    const sim = new HordeSim(labPlan(hero([sk]), [{ skill: 'rain', shape: RAIN }], 1_000_000));
    grid(sim, 1_000_000);
    const logs = drive(sim, 80, (i) => (i === 0 ? CAST0 : IDLE));
    const hit = fxOf(logs, HFX_HIT);
    expect(hit.map((h) => h.v)).toEqual([0, 1, 2, 3]);
    const every = Math.round(RAIN.every * ACTION_HZ);
    expect(hit.map((h) => h.step - hit[0]!.step)).toEqual([0, every, every * 2, every * 3]);
    const c = fxOf(logs, HFX_CAST)[0]!;
    for (const h of hit) {
      expect([h.x, h.z]).toEqual([c.x, c.z]);
      expect(h.slot).toBe(hit[0]!.slot);
      const log = logs[h.step]!;
      const { inside } = expectShape(log.before, log.hits, (x, z) => Math.hypot(x - h.x, z - h.z) - (RAIN.radius + RAD));
      expect(inside).toBeGreaterThan(20);
    }
    const end = fxOf(logs, HFX_END);
    expect(end.length).toBe(1);
    expect(end[0]!.step).toBe(hit[3]!.step);
    expect(sim.zones()).toBe(0);
  });

  it('quỹ đạo kiếm: bám người chơi đang chạy, mỗi nhịp quét đúng vành radius ± width, hết `dur` thì tắt; hướng sự kiện = góc thanh kiếm số 0', () => {
    const sk = skill('orb', { power: 2, cd: 30, hitAt: 0.3, lock: 0.6 });
    const sim = new HordeSim(labPlan(hero([sk]), [{ skill: 'orb', shape: ORBIT }], 1_000_000));
    grid(sim, 1_000_000);
    const logs = drive(sim, 260, (i) => (i === 0 ? CAST0 : { mx: 0.25, mz: 0.1, cast: -1, auto: false }));
    const hit = fxOf(logs, HFX_HIT);
    const everyF = Math.round(ORBIT.every * ACTION_HZ);
    expect(hit.length).toBe(Math.ceil((ORBIT.dur * ACTION_HZ) / everyF));
    let moved = 0;
    let a0 = 0;
    hit.forEach((h, n) => {
      expect(h.v).toBe(n);
      const log = logs[h.step]!;
      const { inside } = expectShape(log.before, log.hits, (x, z) => {
        const d = Math.hypot(x - h.x, z - h.z);
        return Math.max(d - (ORBIT.radius + ORBIT.width + RAD), ORBIT.radius - ORBIT.width - RAD - d);
      });
      expect(inside).toBeGreaterThan(3);
      moved = Math.max(moved, Math.hypot(h.x - hit[0]!.x, h.z - hit[0]!.z));
      const a = Math.atan2(h.dx, h.dz);
      if (n === 0) a0 = a;
      const want = a0 + (ORBIT.spin * n * everyF) / ACTION_HZ;
      expect(Math.cos(a - want)).toBeGreaterThan(0.9999);
    });
    expect(moved).toBeGreaterThan(5);
    const end = fxOf(logs, HFX_END);
    expect(end.length).toBe(1);
    expect(end[0]!.step - hit[0]!.step).toBe(Math.round(ORBIT.dur * ACTION_HZ));
    // giữa hai nhịp các thanh kiếm quét kín vành (điều kiện dữ liệu của hình)
    expect(ORBIT.spin * ORBIT.every * ORBIT.swords).toBeGreaterThanOrEqual(Math.PI * 2);
  });

  it('lưỡi trăng (line): mỗi lưỡi bay hết 16 m, hạ đúng dải nửa rộng 1,5 m dọc đường; ba lưỡi mỗi lưỡi trúng mỗi con đúng một lần', () => {
    const sk = skill('line', { power: 2, cd: 30, hitAt: 0.3, lock: 0.6 });
    const one: HordeShape = { ...LINE, waves: 1 };
    const sim = new HordeSim(labPlan(hero([sk]), [{ skill: 'line', shape: one }]));
    grid(sim);
    const before = new Map<number, [number, number]>();
    for (let j = 0; j < sim.field.hi; j++) before.set(j, [sim.field.x[j]!, sim.field.z[j]!]);
    const logs = drive(sim, 60, (i) => (i === 0 ? CAST0 : IDLE));
    const h = fxOf(logs, HFX_HIT)[0]!;
    const end = fxOf(logs, HFX_END)[0]!;
    expect(end.step - h.step).toBe(Math.ceil(one.len / (one.speed / ACTION_HZ)) - 1);
    expect(Math.hypot(end.x - h.x, end.z - h.z)).toBeCloseTo(one.len, 3);
    const rect = (x: number, z: number): number => {
      const rx = x - h.x;
      const rz = z - h.z;
      const along = rx * h.dx + rz * h.dz;
      return Math.max(-RAD - along, along - (one.len + RAD), Math.abs(rx * h.dz - rz * h.dx) - (one.half + RAD));
    };
    const all = logs.flatMap((l) => l.hits);
    const { inside } = expectShape(before, all, rect);
    expect(inside).toBeGreaterThan(15);

    // ba lưỡi, quái không chết, không bị đẩy: mỗi con trong dải nhận đúng 3 đòn (mỗi lưỡi một lần), lưỡi rời gốc cách nhau `gap`
    const sim3 = new HordeSim(labPlan(hero([sk]), [{ skill: 'line', shape: LINE }], 1_000_000));
    grid(sim3, 1_000_000);
    const logs3 = drive(sim3, 60, (i) => (i === 0 ? CAST0 : IDLE));
    const h3 = fxOf(logs3, HFX_HIT);
    expect(h3.map((x) => x.v)).toEqual([0, 1, 2]);
    const gapF = Math.round(LINE.gap * ACTION_HZ);
    expect(h3.map((x) => x.step - h3[0]!.step)).toEqual([0, gapF, gapF * 2]);
    expect(new Set(h3.map((x) => x.slot)).size).toBe(3);
    const count = new Map<number, number>();
    for (const j of logs3.flatMap((l) => l.hits)) count.set(j, (count.get(j) ?? 0) + 1);
    expect([...count.values()].every((n) => n === 3)).toBe(true);
    expect(count.size).toBe(new Set(all).size);
    expect(fxOf(logs3, HFX_END).length).toBe(3);
    expect(sim3.zones()).toBe(0);
  });
});

describe('horde kit: trần, ô vùng, thực thể, xác định', () => {
  it('trần `cap`: mỗi nhịp chỉ trúng `cap` con GẦN TÂM NHẤT', () => {
    const sk = skill('ult', { power: 3, cd: 30, hitAt: 0.3, lock: 0.6, kind: 'aoe' });
    const sim = new HordeSim(labPlan(hero([sk]), [{ skill: 'ult', shape: { ...DROP, cap: 30 } }]));
    grid(sim);
    const logs = drive(sim, 20, (i) => (i === 0 ? CAST0 : IDLE));
    const h = fxOf(logs, HFX_HIT)[0]!;
    const log = logs[h.step]!;
    expect(log.hits.length).toBe(30);
    const dist = (j: number): number => Math.hypot(log.before.get(j)![0] - h.x, log.before.get(j)![1] - h.z);
    const far = Math.max(...log.hits.map(dist));
    const skipped = [...log.before.keys()].filter((j) => !log.hits.includes(j)).map(dist);
    expect(Math.min(...skipped)).toBeGreaterThanOrEqual(far - 2e-3);
  });

  it('tinh anh trong vùng: nhịp đầu đi nguyên đường chiêu (đặt ấn, đủ sức mạnh), nhịp sau chỉ sát thương × mul', () => {
    const sk = skill('rain', { power: 2, cd: 30, hitAt: 0.3, lock: 0.6, kind: 'aoe', applyMark: { id: 'mk' } });
    const p = labPlan(hero([sk]), [{ skill: 'rain', shape: RAIN }]);
    p.waves = [{ trickleSec: 0.1, groups: [{ enemy: enemy('el', { elite: true, hp: 1_000_000, atk: 0, def: 0 }), count: 1, ring: 3, delaySec: 0 }] }];
    const sim = new HordeSim(p);
    const cues: ActionCue[] = [];
    // chờ tinh anh vào sân rồi mới ra chiêu
    for (let i = 0; i < 150; i++) cues.push(...sim.step(ACTION_DT, i === 20 ? CAST0 : IDLE));
    const hits = cues.filter((c): c is Extract<ActionCue, { k: 'hit' }> => c.k === 'hit' && c.dst === 1 && c.skill === 'rain');
    expect(hits.length).toBe(RAIN.ticks);
    expect(sim.markStacks(1, 'mk')).toBe(1);
    for (const h of hits.slice(1)) expect(h.v / hits[0]!.v).toBeCloseTo(RAIN.mul, 1);
  });

  it('ra chiêu dồn dập không vượt số ô vùng; người chơi gục thì mọi vùng tắt (HFX_END)', () => {
    const sks = [skill('a', { cd: 0.2, mp: 0, hitAt: 0.05, lock: 0.1 }), skill('b', { cd: 0.2, mp: 0, hitAt: 0.05, lock: 0.1, kind: 'aoe' }), skill('c', { cd: 0.2, mp: 0, hitAt: 0.05, lock: 0.1 })];
    const kit = [
      { skill: 'a', shape: { ...LINE, waves: 6, speed: 8, len: 30 } },
      { skill: 'b', shape: { ...RAIN, ticks: 12, every: 0.5 } },
      { skill: 'c', shape: ORBIT },
    ];
    const p = labPlan(hero(sks), kit, 1_000_000);
    const sim = new HordeSim(p);
    grid(sim, 1_000_000);
    let maxZones = 0;
    let opened = 0;
    let ended = 0;
    for (let i = 0; i < 400; i++) {
      sim.step(ACTION_DT, { mx: 0, mz: 0, cast: (i % 3) as 0 | 1 | 2, auto: false });
      maxZones = Math.max(maxZones, sim.zones());
      for (let k = 0; k < sim.events.n; k++) {
        if (sim.events.kind[k] !== HEV_FX) continue;
        if (sim.events.flags[k] === HFX_END) ended++;
        // ô vùng của sự kiện luôn nằm trong bộ đệm
        expect(sim.events.slot[k]!).toBeLessThan(SEA_ZONES);
        if (sim.events.flags[k] === HFX_CAST) opened++;
      }
    }
    expect(opened).toBeGreaterThan(30);
    expect(maxZones).toBe(SEA_ZONES);
    expect(ended).toBeGreaterThan(10);
    expect(sim.events.dropped).toBe(0);
    // gục giữa lúc vùng đang chạy: trận kết thúc ngay trong bước đó (cue `end`), không có HFX_END riêng: lớp vẽ dọn theo cue `end`
    const weak = hero([skill('c', { cd: 30, hitAt: 0.05, lock: 0.1 })], { stats: { ...build('x').stats, hp: 30, mp: 1000 } });
    const p2 = makeHordePlan({ seed: 2, mode: 'farm', stage: 'lab', tier: 1, build: weak, ref: weak, waves: [wave(enemy('m1', { atk: 400, attackCd: 0.3 }), 20)], marks: [], arena: ARENA, kit: [{ skill: 'c', shape: ORBIT }] });
    for (const t of p2.horde.types) t.enemy.hp = 1_000_000;
    const s2 = new HordeSim(p2);
    let endCue = false;
    for (let i = 0; i < 30 * 60 && !s2.ended; i++) endCue = s2.step(ACTION_DT, { mx: 0, mz: 0, cast: 0, auto: false }).some((c) => c.k === 'end') || endCue;
    expect(s2.summary.winner).toBe('B');
    expect(endCue).toBe(true);
    expect(s2.step(ACTION_DT, IDLE)).toEqual([]);
  });

  it('xác định: cùng kế hoạch có bộ chiêu → cùng tổng kết, cùng chuỗi cue và sự kiện (gồm HEV_FX); chiêu ngoài bộ và kế hoạch không khai bộ chiêu đi đường cũ', () => {
    const sks = [skill('s1', { kind: 'line', power: 2.5, cd: 12, mp: 10, reach: { range: 12 } }), skill('s2', { kind: 'aoe', power: 1.7, cd: 14, mp: 10, reach: { range: 12, radius: 6 } }), skill('s3', { power: 2.3, cd: 9, mp: 10 }), skill('s4', { power: 2.3, cd: 6, mp: 10 })];
    const b = build('a', { skills: [...sks, skill('u', { kind: 'aoe', power: 3.7, cd: 0, mp: 0, ult: true, hitAt: 0.75, lock: 1 })], tactics: sks.map((s, i) => ({ slot: i, skill: s.id, when: { kind: 'ready' as const } })), ult: { skill: 'u', when: { kind: 'ready' } } });
    const kit = [
      { skill: 's1', shape: { ...FAN, cap: 48 } },
      { skill: 's2', shape: { ...RAIN, cap: 40 } },
      { skill: 's3', shape: { ...ORBIT, knock: 4, cap: 24 } },
      { skill: 's4', shape: { ...LINE, knock: 6, cap: 40 } },
      { skill: 'u', shape: { ...DROP, cap: 300 } },
    ];
    const mk = (withKit: boolean): HordePlan =>
      makeHordePlan({ seed: 21, mode: 'farm', stage: 'ai_test', tier: 1, build: b, ref: build('ref'), waves: [wave(enemy('m1', { atk: 4 }), 12), wave(enemy('m2', { atk: 6 }), 8), { groups: [{ enemy: enemy('el', { elite: true, hp: 900 }), count: 1, row: 'front', arriveSec: 1 }] }], marks: [], arena: ARENA, ...(withKit ? { kit } : {}) });
    const play = (p: HordePlan): { sum: unknown; hash: number; cues: ActionCue[]; fx: number[]; aims: number } => {
      const sim = new HordeSim(p);
      const cues: ActionCue[] = [];
      let hash = 0;
      const fx = [0, 0, 0];
      let aims = 0;
      for (let i = 0; i < 30 * 200 && !sim.ended; i++) {
        cues.push(...sim.step(ACTION_DT, hordeAutopilot(sim)));
        const ev = sim.events;
        let aimNow = 0;
        for (let k = 0; k < ev.n; k++) {
          hash = hashSeed(hash, ev.kind[k]!, ev.slot[k]!, ev.type[k]!, ev.flags[k]!, Math.round(ev.v[k]! * 100), Math.round(ev.x[k]! * 1000), Math.round(ev.z[k]! * 1000), Math.round(ev.dx[k]! * 1000));
          if (ev.kind[k] === HEV_FX) fx[ev.flags[k]!]!++;
          if (ev.kind[k] === HEV_AIM) aimNow++;
        }
        aims += aimNow;
        // mỗi lần ra chiêu chỉ còn MỘT điểm ngắm (điểm của hình), không sót điểm ngắm "con gần nhất" của lớp cha
        expect(aimNow).toBeLessThanOrEqual(cues.slice(-8).filter((c) => c.k === 'cast').length + 1);
      }
      expect(sim.events.dropped).toBe(0);
      return { sum: sim.summary, hash, cues, fx, aims };
    };
    const a = play(mk(true));
    const a2 = play(mk(true));
    expect(a.sum).toEqual(a2.sum);
    expect(a.hash).toBe(a2.hash);
    expect(a.cues).toEqual(a2.cues);
    expect((a.sum as { winner: string }).winner).toBe('A');
    expect(a.fx[HFX_CAST]).toBeGreaterThan(20);
    expect(a.fx[HFX_HIT]).toBeGreaterThan(a.fx[HFX_CAST]!);
    expect(a.fx[HFX_END]).toBeGreaterThan(5);
    const plain = play(mk(false));
    expect(plain.fx).toEqual([0, 0, 0]);
    expect(plain.hash).not.toBe(a.hash);
    expect((plain.sum as { winner: string }).winner).toBe('A');
    // kế hoạch là JSON thuần (H5: server dựng và gửi kèm token)
    const p = mk(true);
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
    // mục bộ chiêu bẩn bị bỏ, không làm hỏng mô phỏng
    const dirty = mk(true);
    dirty.horde.kit = [{ skill: 's1', shape: { kind: 'nova' } as unknown as HordeShape }, null as unknown as { skill: string; shape: HordeShape }, { skill: 's2', shape: { kind: 'rain', range: Number.NaN, radius: -1, ticks: 1e9, every: 0, mul: Number.NaN, cap: -3 } as HordeShape }];
    const d = new HordeSim(dirty);
    expect(d.kitShape(0)).toBeNull();
    expect(d.kitShape(1)).toBeNull();
    expect(d.kitShape(2)).toMatchObject({ kind: 'rain', ticks: 12, cap: 1 });
    expect(d.kitIndex('s1')).toBe(-1);
    expect(d.kitIndex('s2')).toBe(2);
    for (let i = 0; i < 30 * 30 && !d.ended; i++) d.step(ACTION_DT, hordeAutopilot(d));
    expect(Number.isFinite(d.ent(0)!.hp)).toBe(true);
  });
});
