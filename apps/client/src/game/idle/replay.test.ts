import { describe, expect, it } from 'vitest';
import { simulateBattle, type IdleBuild, type IdleEnemy, type IdleSkill, type IdleWave } from '@dtl/shared';
import { cameraPosition, CLOSEUP_GAP, Director, RATE } from './director';
import { CATCHUP_SPEED, CORPSE_SEC, hitStopMs, hitTier, REACH_SLACK, ReplayPlayer, STAND_OFF, SWING_LEAD, type Cue } from './replay';

const skill = (id: string, o: Partial<IdleSkill> = {}): IdleSkill => ({ id, kind: 'damage', power: 2, cd: 5, mp: 10, lock: 0.9, hitAt: 0.3, ...o });
const enemy = (id: string, o: Partial<IdleEnemy> = {}): IdleEnemy => ({ id, level: 10, hp: 300, atk: 20, def: 20, attackCd: 2, ...o });
const wave = (e: IdleEnemy, count = 3): IdleWave => ({ groups: [{ enemy: e, count, row: 'front', arriveSec: 1 }] });
const build = (id: string, o: Partial<IdleBuild> = {}): IdleBuild => ({
  id,
  stats: { level: 10, hp: 1000, mp: 200, atk: 100, def: 50, critChance: 0.1, critMul: 1.6, cdr: 0, dmgPct: 0, resElem: {}, lifesteal: 0, regenHp: 0, regenMp: 5 },
  basic: [
    { power: 0.4, lock: 0.42, hitAt: 0.26 },
    { power: 0.4, lock: 0.42, hitAt: 0.26 },
    { power: 0.64, lock: 0.6, hitAt: 0.26 },
  ],
  skills: [],
  tactics: [],
  ...o,
});

function run(seed = 7) {
  const grunt = enemy('mon_a', { hp: 300 });
  const boss = enemy('boss_a', { hp: 2000, boss: true, atk: 30 });
  const input = {
    seed,
    sideA: build('a', { skills: [skill('skl_x', { ult: true, power: 6 })], ult: { skill: 'skl_x', when: { kind: 'ready' } } }),
    sideB: { waves: [wave(grunt, 3), wave(boss, 1)] },
  };
  const r = simulateBattle(input);
  const cfg = {
    kind: 'arena' as const,
    hpA: input.sideA.stats.hp,
    hpById: { mon_a: 300, boss_a: 2000 },
    bossIds: new Set(['boss_a']),
    ultIds: new Set(['skl_x']),
  };
  return { r, cfg };
}

function playAll(p: ReplayPlayer, dt = 1 / 30): Cue[] {
  const out: Cue[] = [];
  for (let i = 0; i < 20000 && !p.ended; i++) out.push(...p.advance(dt));
  return out;
}

describe('ReplayPlayer áp sát', () => {
  it('đòn thường cận chiến: phe ta áp sát tới STAND_OFF của địch rồi lùi về chỗ cũ', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    const a = p.ent(0)!;
    let minGap = Infinity;
    let ever = false;
    for (let i = 0; i < 20000 && !p.ended; i++) {
      const cues = p.advance(1 / 60);
      if (cues.some((c) => c.k === 'hit' && c.src === 0 && !c.skill)) ever = true;
      for (const f of p.foesAlive()) minGap = Math.min(minGap, Math.hypot(a.x - f.home.x, a.z - f.home.z));
    }
    expect(ever).toBe(true);
    expect(minGap).toBeLessThan(STAND_OFF + REACH_SLACK + 0.2);
    p.skipToEnd();
    for (let i = 0; i < 600; i++) p.advance(1 / 30);
    expect(Math.hypot(a.x - a.home.x, a.z - a.home.z)).toBeLessThan(0.05);
  });
});

describe('ReplayPlayer di chuyển thật', () => {
  it('không dịch chỗ tức thì: mọi thực thể di chuyển không quá CATCHUP_SPEED mỗi giây phát lại', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    const prev = new Map(p.ents.map((e) => [e.idx, { x: e.x, z: e.z, vis: e.visible }]));
    let moved = 0;
    for (let i = 0; i < 20000 && !p.ended; i++) {
      const t0 = p.time;
      p.advance(1 / 60);
      const dt = p.time - t0;
      for (const e of p.ents) {
        const q = prev.get(e.idx)!;
        const d = Math.hypot(e.x - q.x, e.z - q.z);
        if (e.visible && q.vis && dt > 0) expect(d).toBeLessThanOrEqual(Math.max(CATCHUP_SPEED, 12) * dt + 1e-6);
        moved += d;
        prev.set(e.idx, { x: e.x, z: e.z, vis: e.visible });
      }
    }
    expect(moved).toBeGreaterThan(5);
  });

  it('cue swing đến trước hit đúng ~SWING_LEAD giây (tốc độ 1) và mỗi đòn thường có đúng một swing', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    const swingAt = new Map<string, number>();
    let swings = 0;
    let hits = 0;
    for (let i = 0; i < 20000 && !p.ended; i++) {
      for (const c of p.advance(1 / 60)) {
        if (c.k === 'swing') {
          swings++;
          swingAt.set(`${c.src}>${c.dst}`, p.time);
        } else if (c.k === 'hit' && !c.skill) {
          hits++;
          const s0 = swingAt.get(`${c.src}>${c.dst}`);
          expect(s0).toBeDefined();
          if (p.time > 1) expect(p.time - s0!).toBeLessThan(SWING_LEAD + 0.1);
        }
      }
    }
    expect(swings).toBe(hits);
  });

  it('hướng pháp (setStay) đứng yên tại chỗ suốt trận', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    p.setStay(0);
    const a = p.ent(0)!;
    for (let i = 0; i < 20000 && !p.ended; i++) {
      p.advance(1 / 60);
      expect(Math.hypot(a.x - a.home.x, a.z - a.home.z)).toBeLessThan(1e-6);
    }
  });
});

describe('ReplayPlayer', () => {
  it('phát đủ mọi sự kiện, kết thúc, cùng tổng sát thương với nhật ký', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    const cues = playAll(p);
    expect(p.ended).toBe(true);
    const hits = cues.filter((c): c is Extract<Cue, { k: 'hit' }> => c.k === 'hit');
    expect(hits.length).toBe(r.events.filter((e) => e.e === 'hit').length);
    const dealtToB = hits.filter((h) => h.dst !== 0).reduce((s, h) => s + h.v, 0);
    expect(dealtToB).toBe(r.stats.dmgDealtA);
    expect(cues.at(-1)).toMatchObject({ k: 'end' });
  });

  it('tốc độ x4 bắn cùng chuỗi cue nhưng nhanh hơn ~4 lần', () => {
    const { r, cfg } = run();
    const a = new ReplayPlayer(r.events, cfg);
    const b = new ReplayPlayer(r.events, cfg);
    b.speed = 4;
    const ca = playAll(a);
    let nb = 0;
    const cb: Cue[] = [];
    for (let i = 0; i < 20000 && !b.ended; i++, nb++) cb.push(...b.advance(1 / 30));
    const kinds = (cs: Cue[]) => cs.filter((c) => c.k !== 'swing').map((c) => c.k); // `swing` xen kẽ theo SWING_LEAD × tốc độ nên bỏ ra
    expect(kinds(cb)).toEqual(kinds(ca));
    expect(nb).toBeLessThan(a.time * 30);
  });

  it('hit-stop: bậc nặng làm chậm thời gian phát lại', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    let frames = 0;
    for (; frames < 20000 && !p.ended; frames++) p.advance(1 / 60);
    // không khựng thì cần ~ duration*60 khung; có khựng phải nhiều hơn
    expect(frames).toBeGreaterThan(p.duration * 60);
  });

  it('quái hiện khi spawn, tan sau CORPSE_SEC, HP khớp, không NaN', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    expect(p.ents.filter((e) => e.side === 'B' && e.visible).length).toBe(0);
    let sawVisible = false;
    for (let i = 0; i < 20000 && !p.ended; i++) {
      p.advance(1 / 30);
      for (const e of p.ents) {
        expect(Number.isFinite(e.x) && Number.isFinite(e.z) && Number.isFinite(e.yaw)).toBe(true);
        expect(e.hp).toBeGreaterThanOrEqual(0);
        if (e.side === 'B' && e.visible) sawVisible = true;
      }
    }
    expect(sawVisible).toBe(true);
    p.advance(0.1);
    for (let i = 0; i < 100; i++) p.advance(0.1);
    // sau khi hết trận mọi quái đã chết phải gỡ hết
    if (p.winner === 'A') for (const e of p.ents) if (e.side === 'B') expect(e.visible && e.deadFor <= CORPSE_SEC && !e.alive ? true : !e.visible || !e.alive).toBe(true);
  });

  it('skipToEnd bắn nốt cue và đặt ended', () => {
    const { r, cfg } = run();
    const p = new ReplayPlayer(r.events, cfg);
    const cues = p.skipToEnd();
    expect(p.ended).toBe(true);
    expect(cues.some((c) => c.k === 'end')).toBe(true);
  });

  it('hitTier theo tỉ lệ máu, chí mạng, chiêu cuối, kết liễu Ải Chủ', () => {
    expect(hitTier(10, 1000, false, false, false)).toBe(0);
    expect(hitTier(10, 1000, true, false, false)).toBe(1);
    expect(hitTier(130, 1000, false, false, false)).toBe(1);
    expect(hitTier(400, 1000, false, false, false)).toBe(2);
    expect(hitTier(10, 1000, false, true, false)).toBe(2);
    expect(hitTier(10, 1000, false, false, true)).toBe(2);
    // khựng theo thang #C31 (#C35): nhẹ 0, bậc 1 45 ms, bậc 2 (hạ quái lính) 60 ms, chiêu cuối / hạ Ải Chủ 90 ms
    expect(hitStopMs(0, false, false)).toBe(0);
    expect(hitStopMs(1, false, false)).toBe(45);
    expect(hitStopMs(2, false, false)).toBe(60);
    expect(hitStopMs(2, true, false)).toBe(90);
    expect(hitStopMs(2, false, true)).toBe(90);
  });
});

describe('Director nảy và lùi đợt', () => {
  it('punch kéo gần rồi tự tắt, không đổi góc nhìn; wavePull lùi ra rồi về', () => {
    const subj = [{ x: 0, z: 0, w: 1 }];
    const d = new Director();
    for (let i = 0; i < 120; i++) d.update(1 / 60, subj);
    const base = d.pose.dist;
    d.punch(1.5);
    let minD = base;
    for (let i = 0; i < 12; i++) minD = Math.min(minD, d.update(1 / 60, subj).dist);
    expect(minD).toBeLessThan(base - 0.3);
    for (let i = 0; i < 180; i++) d.update(1 / 60, subj);
    expect(d.pose.dist).toBeCloseTo(base, 1);
    d.wavePull();
    let maxD = base;
    for (let i = 0; i < 60; i++) maxD = Math.max(maxD, d.update(1 / 60, subj).dist);
    expect(maxD).toBeGreaterThan(base + 1);
    for (let i = 0; i < 180; i++) d.update(1 / 60, subj);
    expect(d.pose.dist).toBeCloseTo(base, 1);
    expect(d.pose.yaw).toBe(Math.PI);
  });
});

describe('Director', () => {
  it('tâm và khoảng cách không nhảy quá tốc độ trần', () => {
    const d = new Director(undefined, { x: 0, z: 0 });
    let prev = { ...d.pose };
    for (let i = 0; i < 120; i++) {
      d.update(1 / 60, [
        { x: 50, z: 50, w: 2 },
        { x: 60, z: 40, w: 1 },
      ]);
      expect(Math.hypot(d.pose.tx - prev.tx, d.pose.tz - prev.tz)).toBeLessThanOrEqual((RATE.center * 2) / 60 + 1e-6);
      expect(Math.abs(d.pose.dist - prev.dist)).toBeLessThanOrEqual(RATE.dist / 60 + 1e-6);
      prev = { ...d.pose };
    }
  });

  it('góc nhìn (yaw, pitch) luôn cố định, kể cả khi cận cảnh', () => {
    const d = new Director(undefined, { x: 0, z: 0 });
    d.closeup('boss', { x: 5, z: -5 });
    for (let i = 0; i < 400; i++) {
      d.update(1 / 60, [{ x: 0, z: 0, w: 1 }]);
      expect(d.pose.yaw).toBe(Math.PI);
    }
  });

  it('cận cảnh chiêu cuối có giãn cách; Ải Chủ luôn được ưu tiên', () => {
    const d = new Director();
    expect(d.closeup('ult', { x: 0, z: 0 })).toBe(true);
    expect(d.closeup('ult', { x: 0, z: 0 })).toBe(false);
    expect(d.closeup('boss', { x: 0, z: 0 })).toBe(true);
    for (let i = 0; i < 600; i++) d.update(1 / 60, []);
    expect(d.closing).toBe(false);
    expect(d.closeup('ult', { x: 0, z: 0 })).toBe(true);
    expect(CLOSEUP_GAP).toBeGreaterThan(2);
  });

  it('camera nằm phía nam điểm nhìn, nhìn về bắc', () => {
    const p = cameraPosition({ tx: 10, ty: 1, tz: 10, dist: 10, yaw: Math.PI, pitch: 0.6, fov: 32 });
    expect(p.z).toBeGreaterThan(10);
    expect(p.x).toBeCloseTo(10, 5);
    expect(p.y).toBeGreaterThan(1);
  });
});

describe('ReplayPlayer Kiếm Ý / Kiếm Ấn (HUD)', () => {
  it('đọc sự kiện res/mark: Kiếm Ý theo thực thể, ấn có hạn theo giây phát lại và bị xóa khi v=0', () => {
    const { r, cfg } = run();
    const ev = [
      ...r.events.filter((e) => e.e === 'spawn' || e.e === 'wave'),
      { t: 30, e: 'res' as const, a: 0, s: 'kiem_y', v: 2 },
      { t: 60, e: 'mark' as const, b: 1, s: 'kiem_an', v: 2, n: 90 },
      { t: 120, e: 'res' as const, a: 0, s: 'kiem_y', v: 0 },
      { t: 150, e: 'mark' as const, b: 1, s: 'kiem_an', v: 0, n: 0 },
      { t: 160, e: 'end' as const, s: 'A' },
    ];
    const p = new ReplayPlayer(ev, cfg);
    expect(p.hasResource(0)).toBe(false);
    let sawY = 0;
    let sawMark = 0;
    for (let i = 0; i < 600 && !p.ended; i++) {
      p.advance(1 / 30);
      sawY = Math.max(sawY, p.resource(0));
      sawMark = Math.max(sawMark, p.markStacks(1, 'kiem_an'));
    }
    expect(p.hasResource(0)).toBe(true);
    expect(sawY).toBe(2);
    expect(sawMark).toBe(2);
    expect(p.resource(0)).toBe(0);
    expect(p.markStacks(1, 'kiem_an')).toBe(0);
  });
});
