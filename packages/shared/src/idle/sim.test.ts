import { describe, expect, it } from 'vitest';
import { ccStunTicks } from './cc';
import { armorFactor, capStats, ehp, idleCombatPower } from './formulas';
import { hashSeed, makeRng } from './rng';
import { simulateBattle } from './sim';
import type { IdleBattleInput } from './simtypes';
import { build, enemy, skill, statBlock, wave } from './testkit';

const pve = (over: Partial<IdleBattleInput> = {}): IdleBattleInput => ({
  seed: 1,
  sideA: build('a', {
    skills: [skill('s1'), skill('s2', { kind: 'aoe', power: 1.5, cd: 8, mp: 20 })],
    tactics: [
      { slot: 0, skill: 's2', when: { kind: 'targets_gte', n: 3 } },
      { slot: 1, skill: 's1', when: { kind: 'ready' } },
    ],
  }),
  sideB: { waves: [wave(enemy('m1'), 3), wave(enemy('m2'), 4)] },
  ...over,
});

describe('idle: rng', () => {
  it('mulberry32 xác định và nằm trong [0,1)', () => {
    const a = makeRng(42);
    const b = makeRng(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it('hashSeed khác nhau theo đầu vào và ổn định', () => {
    expect(hashSeed('m1', 'a', 'b')).toBe(hashSeed('m1', 'a', 'b'));
    expect(hashSeed('m1', 'a', 'b')).not.toBe(hashSeed('m1', 'b', 'a'));
    expect(hashSeed(1, 2)).not.toBe(hashSeed('1', '2'));
  });
});

describe('idle: công thức', () => {
  it('giáp giảm dần theo def; K tăng theo cấp bên tấn công', () => {
    expect(armorFactor(0, 10)).toBe(1);
    expect(armorFactor(160, 10)).toBeCloseTo(0.5, 5); // K = 40 + 12 × 10 = 160
    expect(armorFactor(100, 20)).toBeGreaterThan(armorFactor(100, 10));
  });
  it('ehp và lực chiến', () => {
    expect(ehp({ hp: 1000, def: 160 }, 10)).toBeCloseTo(2000, 3);
    expect(idleCombatPower(100, 400)).toBeCloseTo(2.5 * 200, 5);
    expect(idleCombatPower(-1, 400)).toBe(0);
  });
  it('capStats kẹp về trần', () => {
    const s = capStats(statBlock(1, { critChance: 2, cdr: 2, lifesteal: 2, resElem: { kim: 2 } }));
    expect([s.critChance, s.cdr, s.lifesteal, s.resElem.kim]).toEqual([0.75, 0.5, 0.25, 0.7]);
  });
});

describe('idle: giảm dần hiệu lực choáng (tick)', () => {
  it('quái thường: 100% → 50% → miễn; tinh anh nửa; boss miễn', () => {
    const fresh = { n: 0, last: -1_000_000 };
    const r1 = ccStunTicks(2, {}, fresh, 100);
    expect(r1.ticks).toBe(20);
    const r2 = ccStunTicks(2, {}, r1.dr, 110);
    expect(r2.ticks).toBe(10);
    const r3 = ccStunTicks(2, {}, r2.dr, 120);
    expect(r3.ticks).toBe(0);
    expect(ccStunTicks(2, {}, r2.dr, 110 + 81).ticks).toBe(20); // quá 8 s: đếm lại
    expect(ccStunTicks(2, { elite: true }, fresh, 0).ticks).toBe(10);
    expect(ccStunTicks(2, { boss: true }, fresh, 0).ticks).toBe(0);
  });
});

describe('idle: simulateBattle', () => {
  it('xác định: cùng đầu vào cho cùng kết quả và nhật ký', () => {
    const a = simulateBattle(pve());
    const b = simulateBattle(pve());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.events.length).toBeGreaterThan(10);
    expect(a.events[a.events.length - 1]?.e).toBe('end');
  });

  it('noEvents không đổi kết quả', () => {
    const a = simulateBattle(pve());
    const b = simulateBattle(pve({ noEvents: true }));
    expect(b.events).toEqual([]);
    expect({ ...a, events: [], entities: [] }).toEqual(b);
    expect(a.entities.length).toBeGreaterThan(1);
  });

  it('build mạnh thắng, build yếu thua', () => {
    expect(simulateBattle(pve()).winner).toBe('A');
    const r = simulateBattle(pve({ sideA: build('w', { stats: statBlock(10, { hp: 80, atk: 5, def: 0 }) }) }));
    expect(r.winner).toBe('B');
    expect(r.wavesCleared).toBe(0);
  });

  it('đi qua các đợt theo thứ tự', () => {
    const r = simulateBattle(pve());
    expect(r.wavesCleared).toBe(2);
    expect(r.events.filter((e) => e.e === 'wave').map((e) => e.v)).toEqual([1, 2]);
  });

  it('Pháp Lệnh: aoe khi ≥ 3 địch, đơn mục tiêu khi ít hơn', () => {
    const many = simulateBattle(pve({ sideB: { waves: [wave(enemy('m', { hp: 4000 }), 4)] }, maxSec: 20 }));
    expect(many.stats.casts.s2).toBeGreaterThan(0);
    const few = simulateBattle(pve({ sideB: { waves: [wave(enemy('m', { hp: 4000 }), 1)] }, maxSec: 20 }));
    expect(few.stats.casts.s2 ?? 0).toBe(0);
    expect(few.stats.casts.s1).toBeGreaterThan(0);
  });

  it('hồi chiêu giới hạn số lần ra chiêu', () => {
    const r = simulateBattle({
      seed: 1,
      maxSec: 30,
      sideA: build('a', { skills: [skill('s1', { cd: 5, mp: 10 })], tactics: [{ slot: 0, skill: 's1', when: { kind: 'ready' } }] }),
      sideB: { waves: [wave(enemy('m', { hp: 1e9, atk: 0 }), 1)] },
    });
    expect(r.stats.casts.s1).toBeLessThanOrEqual(7);
    expect(r.stats.casts.s1).toBeGreaterThanOrEqual(5);
  });

  it('Ải Chủ: enrage làm boss mạnh dần, kéo dài thì thua', () => {
    const r = simulateBattle({
      seed: 7,
      maxSec: 120,
      sideA: build('a', { stats: statBlock(10, { hp: 3000 }) }),
      sideB: { waves: [wave(enemy('boss', { hp: 1e7, atk: 60, boss: true, def: 100 }), 1)], boss: { enrageSec: 30, enrageRamp: 0.2, mechanics: [] } },
    });
    expect(r.winner).toBe('B');
    expect(r.events.some((e) => e.e === 'enrage')).toBe(true);
    expect(r.seconds).toBeLessThan(120);
  });

  it('cơ chế boss: khiên ở mốc HP và triệu tập', () => {
    const r = simulateBattle({
      seed: 3,
      maxSec: 60,
      sideA: build('a', { stats: statBlock(10, { atk: 200, hp: 20000 }), skills: [skill('s1', { power: 3, cd: 2, mp: 5 })], tactics: [{ slot: 0, skill: 's1', when: { kind: 'ready' } }] }),
      sideB: {
        waves: [wave(enemy('boss', { hp: 4000, atk: 10, boss: true }), 1)],
        boss: {
          enrageSec: 100,
          enrageRamp: 0.1,
          summon: enemy('add', { hp: 200, atk: 5 }),
          mechanics: [
            { kind: 'shield', atHpFrac: 0.5, value: 0.3 },
            { kind: 'summon', atSec: 2, value: 2 },
          ],
        },
      },
    });
    const mechs = r.events.filter((e) => e.e === 'mech').map((e) => e.s);
    expect(mechs).toContain('shield');
    expect(mechs).toContain('summon');
    expect(r.events.filter((e) => e.e === 'spawn' && e.s === 'add')).toHaveLength(2);
    expect(r.winner).toBe('A');
  });

  it('ấn: tiêu ấn tăng sát thương; boss miễn choáng', () => {
    const marks = [{ id: 'an', max: 3, dur: 8, amp: 0.2 }];
    const run = (consume: boolean) =>
      simulateBattle({
        seed: 5,
        maxSec: 12,
        marks,
        sideA: build('a', {
          stats: statBlock(10, { critChance: 0 }),
          skills: [
            skill('mk', { cd: 1, mp: 0, applyMark: { id: 'an' }, power: 1 }),
            skill('cs', { cd: 3, mp: 0, power: 2, consumeMark: consume ? { id: 'an', perMark: 0.5 } : undefined }),
          ],
          tactics: [
            { slot: 0, skill: 'cs', when: { kind: 'mark_has', mark: 'an' } },
            { slot: 1, skill: 'mk', when: { kind: 'ready' } },
          ],
        }),
        sideB: { waves: [wave(enemy('dummy', { hp: 1e9, atk: 0, def: 0 }), 1)] },
      }).stats.dmgDealtA;
    expect(run(true)).toBeGreaterThan(run(false));
    const st = simulateBattle({
      seed: 5,
      maxSec: 10,
      sideA: build('a', { skills: [skill('st', { stun: 3, cd: 1, mp: 0 })], tactics: [{ slot: 0, skill: 'st', when: { kind: 'ready' } }] }),
      sideB: { waves: [wave(enemy('b', { hp: 1e9, boss: true }), 1)] },
    });
    expect(st.events.filter((e) => e.e === 'stun')).toHaveLength(0);
  });

  it('guard/shield giảm sát thương nhận', () => {
    const taken = (sk?: ReturnType<typeof skill>) =>
      simulateBattle({
        seed: 9,
        maxSec: 20,
        sideA: build('a', { stats: statBlock(10, { hp: 5000 }), skills: sk ? [sk] : [], tactics: sk ? [{ slot: 0, skill: sk.id, when: { kind: 'ready' } }] : [] }),
        sideB: { waves: [wave(enemy('m', { hp: 1e9, atk: 80 }), 3)] },
      }).stats.dmgDealtB;
    const none = taken();
    expect(taken(skill('g', { kind: 'guard', reduce: 0.6, duration: 5, cd: 6, mp: 0 }))).toBeLessThan(none);
    expect(taken(skill('sh', { kind: 'shield', power: 0.3, duration: 6, cd: 6, mp: 0 }))).toBeLessThan(none);
  });

  it('nhật ký có đủ loại sự kiện để ánh xạ clip: vào trận, đòn thường theo chuỗi, chiêu/ult, choáng, thắng', () => {
    const r = simulateBattle({
      seed: 2,
      maxSec: 40,
      sideA: build('a', {
        path: 'kiem_tu',
        skills: [skill('sk', { stun: 1, cd: 4 }), skill('ul', { ult: true, cd: 8, mp: 0, power: 3 })],
        tactics: [{ slot: 0, skill: 'sk', when: { kind: 'ready' } }],
        ult: { skill: 'ul', when: { kind: 'ready' } },
      }),
      sideB: { waves: [wave(enemy('m', { hp: 2500, atk: 5 }), 2)] },
    });
    const ev = r.events;
    expect(ev.some((e) => e.e === 'spawn' && e.a === 0)).toBe(true); // người chơi vào sân
    expect(ev.filter((e) => e.e === 'cast' && e.k === 'basic').map((e) => e.n)).toContain(2);
    expect(ev.some((e) => e.e === 'cast' && e.k === 'skill' && e.s === 'sk')).toBe(true);
    expect(ev.some((e) => e.e === 'cast' && e.k === 'ult' && e.s === 'ul')).toBe(true);
    expect(ev.some((e) => e.e === 'stun')).toBe(true);
    expect(ev[ev.length - 1]).toMatchObject({ e: 'end', s: 'A' });
    expect(r.entities[0]?.path).toBe('kiem_tu');
  });

  it('phản sát thương: kẻ tấn công nhận lại một phần', () => {
    const run = (reflect: number) =>
      simulateBattle({
        seed: 4,
        maxSec: 20,
        sideA: build('a', { stats: statBlock(10, { hp: 5000, atk: 1, reflect }) }),
        sideB: { waves: [wave(enemy('m', { hp: 3000, atk: 100 }), 1)] },
      });
    const none = run(0);
    const ref = run(0.5);
    expect(ref.events.filter((e) => e.s === 'reflect').length).toBeGreaterThan(0);
    expect(ref.stats.dmgDealtA).toBeGreaterThan(none.stats.dmgDealtA);
  });

  it('PvP: cùng seed cho cùng kết quả; hai bên đều gây sát thương', () => {
    const mk = (): IdleBattleInput => ({
      seed: hashSeed('m', 'a', 'b'),
      sideA: build('a', { skills: [skill('s1')], tactics: [{ slot: 0, skill: 's1', when: { kind: 'ready' } }] }),
      sideB: { build: build('b', { skills: [skill('s1')], tactics: [{ slot: 0, skill: 's1', when: { kind: 'ready' } }] }) },
    });
    const r1 = simulateBattle(mk());
    expect(JSON.stringify(simulateBattle(mk()))).toBe(JSON.stringify(r1));
    expect(r1.stats.dmgDealtA).toBeGreaterThan(0);
    expect(r1.stats.dmgDealtB).toBeGreaterThan(0);
  });

  it('startHp: mang máu sang tầng sau (Tháp)', () => {
    const r = simulateBattle(pve({ startHp: 10, sideB: { waves: [wave(enemy('m', { atk: 500 }), 3)] } }));
    expect(r.winner).toBe('B');
  });

  it('fuzz: không NaN, HP không âm, luôn kết thúc trong giới hạn', () => {
    const rng = makeRng(2024);
    for (let i = 0; i < 60; i++) {
      const lv = 1 + Math.floor(rng() * 40);
      const r = simulateBattle({
        seed: Math.floor(rng() * 1e9),
        maxSec: 40,
        sideA: build('f', {
          stats: statBlock(lv, { hp: 100 + rng() * 5000, atk: 10 + rng() * 800, def: rng() * 400, critChance: rng(), cdr: rng(), lifesteal: rng() }),
          skills: [skill('s1', { cd: rng() * 6 })],
          tactics: [{ slot: 0, skill: 's1', when: { kind: 'ready' } }],
        }),
        sideB: { waves: [wave(enemy('e1', { level: lv, hp: 100 + rng() * 8000, atk: rng() * 300 }), 1 + Math.floor(rng() * 5)), wave(enemy('e2', { level: lv }), 2, 'back')] },
      });
      for (const v of [r.seconds, r.stats.hpFracA, r.stats.hpFracB, r.stats.dmgDealtA, r.stats.dmgDealtB, r.stats.maxHit]) expect(Number.isFinite(v)).toBe(true);
      expect(r.stats.hpEndA).toBeGreaterThanOrEqual(0);
      expect(r.ticks).toBeLessThanOrEqual(400);
      for (const e of r.events) if (e.v !== undefined) expect(Number.isFinite(e.v)).toBe(true);
    }
  });

  it('kết quả không phụ thuộc thứ tự khai báo chiêu', () => {
    const a = pve();
    const b = pve({ sideA: { ...a.sideA, skills: [...a.sideA.skills].reverse() } });
    expect(JSON.stringify(simulateBattle(a).stats)).toBe(JSON.stringify(simulateBattle(b).stats));
  });

  it('golden: nhật ký trận mẫu không đổi', () => {
    const r = simulateBattle(pve());
    const hash = hashSeed(JSON.stringify(r.events));
    expect({ winner: r.winner, ticks: r.ticks, hits: r.stats.hits, dealt: r.stats.dmgDealtA, taken: r.stats.dmgDealtB, hash }).toMatchInlineSnapshot(`
      {
        "dealt": 2100,
        "hash": 3169382538,
        "hits": 47,
        "taken": 240,
        "ticks": 164,
        "winner": "A",
      }
    `);
  });
});

describe('chiêu hồi sinh (revive)', () => {
  const frail = (withRevive: boolean) =>
    build('r', {
      stats: statBlock(10, { hp: 600, def: 0 }),
      skills: withRevive ? [skill('rv', { kind: 'revive', power: 0.5, cd: 0, ult: true, mp: 0 })] : [],
      ...(withRevive ? { ult: { skill: 'rv', when: { kind: 'ready' as const } } } : {}),
    });
  const input = (withRevive: boolean): IdleBattleInput => ({ seed: 3, maxSec: 30, sideA: frail(withRevive), sideB: { waves: [wave(enemy('m', { hp: 5000, atk: 120, attackCd: 1.5 }), 2)] } });

  it('sắp chết thì hồi một nửa HP một lần rồi vào hồi chiêu; không có chiêu thì chết sớm hơn', () => {
    const a = simulateBattle(input(false));
    const b = simulateBattle(input(true));
    expect(b.stats.casts.rv).toBeGreaterThanOrEqual(1);
    expect(b.seconds).toBeGreaterThan(a.seconds);
    const heals = b.events.filter((e) => e.e === 'heal' && e.s === 'rv');
    expect(heals.length).toBe(b.stats.casts.rv);
    expect(heals[0]?.v).toBe(300);
    // hồi chiêu: lần thứ hai không xảy ra ngay lập tức (cd mặc định của ult)
    const casts = b.events.filter((e) => e.e === 'cast' && e.s === 'rv').map((e) => e.t);
    if (casts.length > 1) expect((casts[1] as number) - (casts[0] as number)).toBeGreaterThan(100);
  });

  it('xác định: cùng hạt cho cùng nhật ký; không bao giờ chủ động bắn như chiêu thường', () => {
    const x = simulateBattle(input(true));
    const y = simulateBattle(input(true));
    expect(JSON.stringify(x.events)).toBe(JSON.stringify(y.events));
    expect(x.events.filter((e) => e.e === 'cast' && e.s === 'rv').length).toBe(x.events.filter((e) => e.e === 'heal' && e.s === 'rv').length);
  });
});

describe('triệu hồi, trận pháp, tư thế', () => {
  const foes = { waves: [wave(enemy('m', { hp: 3000, atk: 5, attackCd: 3 }), 2)] };
  const run = (b: ReturnType<typeof build>, seed = 2) => simulateBattle({ seed, maxSec: 25, sideA: b, sideB: foes });
  const hitsOf = (r: ReturnType<typeof run>, id: string) => r.events.filter((e) => e.e === 'hit' && e.s === id);

  it('summon: mỗi nhịp mỗi hiện thân đánh một lần trong thời lượng, rồi dừng', () => {
    const sm = skill('sm', { kind: 'summon', power: 0.5, cd: 40, mp: 0, duration: 4, summon: { count: 3, every: 1 } });
    const b = build('s', { skills: [sm], tactics: [{ slot: 0, skill: 'sm', when: { kind: 'ready' } }] });
    const r = run(b);
    expect(r.stats.casts.sm).toBe(1);
    // 4 giây × 3 hiện thân mỗi nhịp 1 giây (nhịp đầu sau 1 giây): 3 nhịp đầy đủ trước khi hết hạn
    const h = hitsOf(r, 'sm');
    expect(h.length).toBeGreaterThanOrEqual(9);
    expect(h.length).toBeLessThanOrEqual(12);
    const last = Math.max(...h.map((e) => e.t));
    const first = Math.min(...h.map((e) => e.t));
    expect(last - first).toBeLessThan(50);
  });

  it('formation: dựng arm giây rồi phát tác theo nhịp và hồi cho người đặt', () => {
    const f = skill('fm', { kind: 'formation', power: 0.4, cd: 60, mp: 0, duration: 5, formation: { power: 0.4, every: 1, arm: 2, heal: 0.05 } });
    const b = build('f', { stats: statBlock(10, { hp: 2000 }), skills: [f], tactics: [{ slot: 0, skill: 'fm', when: { kind: 'ready' } }] });
    const r = run(b);
    const h = hitsOf(r, 'fm');
    expect(h.length).toBeGreaterThan(0);
    const cast = r.events.find((e) => e.e === 'cast' && e.s === 'fm')!;
    expect(Math.min(...h.map((e) => e.t))).toBeGreaterThanOrEqual(cast.t + 20 + 3 - 5); // sau thời gian dựng (trừ độ trễ ra chiêu)
    expect(h.length).toBeGreaterThanOrEqual(4);
  });

  it('stance: chiêu stanceOf chỉ ra được khi đang trong tư thế', () => {
    const st = skill('st', { kind: 'stance', power: 0, cd: 60, mp: 0, duration: 6, stance: { reduce: 0.2 } });
    const only = skill('only', { power: 1, cd: 2, mp: 0, stanceOf: 'st' });
    const noStance = build('n', { skills: [only], tactics: [{ slot: 0, skill: 'only', when: { kind: 'ready' } }] });
    expect(run(noStance).stats.casts.only ?? 0).toBe(0);
    const withStance = build('w', { skills: [st, only], tactics: [{ slot: 0, skill: 'st', when: { kind: 'ready' } }, { slot: 1, skill: 'only', when: { kind: 'ready' } }] });
    const r = run(withStance);
    expect(r.stats.casts.st).toBe(1);
    expect(r.stats.casts.only).toBeGreaterThanOrEqual(2);
    // sau khi hết tư thế (6 giây) không ra thêm chiêu stanceOf
    const castT = r.events.filter((e) => e.e === 'cast' && e.s === 'only').map((e) => e.t);
    const stT = (r.events.find((e) => e.e === 'cast' && e.s === 'st') as { t: number }).t;
    expect(Math.max(...castT)).toBeLessThanOrEqual(stT + 60 + 5);
  });

  it('xác định: cùng hạt cùng nhật ký', () => {
    const sm = skill('sm', { kind: 'summon', power: 0.5, cd: 40, mp: 0, duration: 4, summon: { count: 2, every: 1 } });
    const b = build('s', { skills: [sm], tactics: [{ slot: 0, skill: 'sm', when: { kind: 'ready' } }] });
    expect(JSON.stringify(run(b, 9).events)).toBe(JSON.stringify(run(b, 9).events));
  });
});

describe('idle: Tuyệt Thức Kiếm Tu (nội tại Sát ý, Đoạn Thế, applyMark.n)', () => {
  const psv = { id: 'psv', max: 3, power: 2, targets: 3 };
  const run = (b: ReturnType<typeof build>, sideB: IdleBattleInput['sideB'], over: Partial<IdleBattleInput> = {}) =>
    simulateBattle({ seed: 7, sideA: b, sideB, ...over });

  it('đủ max tầng thì bắn đường xuyên lên tối đa `targets` mục tiêu rồi xóa tầng', () => {
    const b = build('p', { passive: psv });
    const r = run(b, { waves: [wave(enemy('m', { hp: 99999, atk: 0 }), 4)] }, { maxSec: 12 });
    const casts = r.events.filter((e) => e.e === 'cast' && e.s === 'psv');
    expect(casts.length).toBeGreaterThan(0);
    const t0 = casts[0]!.t;
    const hits = r.events.filter((e) => e.e === 'hit' && e.s === 'psv' && e.t === t0);
    expect(hits.length).toBeLessThanOrEqual(3);
    expect(hits.length).toBeGreaterThan(1);
    // cứ max+1 đòn thì một lần bắn: số lần bắn ≈ số đòn / (max+1)
    const basics = r.events.filter((e) => e.e === 'cast' && e.s === 'basic').length;
    expect(casts.length).toBe(Math.floor(basics / (psv.max + 1)));
  });

  it('không có passive thì kết quả không đổi (không sinh cast psv)', () => {
    const r = run(build('p'), { waves: [wave(enemy('m'), 2)] });
    expect(r.events.some((e) => e.s === 'psv')).toBe(false);
  });

  it('Ải Chủ miễn choáng chịu Đoạn Thế: nhận thêm sát thương sau chiêu choáng có breakStance', () => {
    const stunSk = skill('st', { power: 0.1, cd: 60, stun: 1.5, breakStance: { dur: 5, amp: 0.5 } });
    const plain = skill('st', { power: 0.1, cd: 60, stun: 1.5 });
    const bossWave = { waves: [wave(enemy('b', { boss: true, hp: 9999, atk: 0 }), 1)] };
    const mk = (s: typeof stunSk) => build('p', { skills: [s], tactics: [{ slot: 0, skill: 'st', when: { kind: 'ready' } }] });
    const a = run(mk(stunSk), bossWave, { maxSec: 8 });
    const c = run(mk(plain), bossWave, { maxSec: 8 });
    expect(a.stats.dmgDealtA).toBeGreaterThan(c.stats.dmgDealtA);
    expect(a.events.some((e) => e.e === 'stun')).toBe(false);
  });

  it('applyMark.n đặt nhiều tầng mỗi lần (amp theo tầng làm sát thương đòn sau cao hơn), kẹp trong max', () => {
    const mk = (n?: number) => build('p', { skills: [skill('mk', { power: 0.5, cd: 60, applyMark: { id: 'mai', ...(n ? { n } : {}) } })], tactics: [{ slot: 0, skill: 'mk', when: { kind: 'ready' } }] });
    const sideB = { waves: [wave(enemy('m', { hp: 99999, atk: 0 }), 1)] };
    const marks = [{ id: 'mai', max: 4, dur: 12, amp: 0.1 }];
    const one = run(mk(), sideB, { maxSec: 10, marks });
    const six = run(mk(6), sideB, { maxSec: 10, marks });
    expect(six.stats.dmgDealtA).toBeGreaterThan(one.stats.dmgDealtA);
    expect(six.stats.casts['mk']).toBe(1);
  });
});
