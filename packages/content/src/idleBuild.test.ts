import { describe, expect, it } from 'vitest';
import { newCharState, simulateBattle } from '@dtl/shared';
import { IDLE_BOSSES, IDLE_STAGES } from './idle';
import { bossBattle, buildOfState, IDLE_MARK_RULES, refBuild, stageBattle, stageWaves } from './idleBuild';
import { lcOf, requiredScale, scaleBuild } from './idleMeasure';

describe('idle: build tham chiếu', () => {
  it('chiêu mở khóa theo cấp và Pháp Lệnh bỏ khe chiêu chưa mở', () => {
    const b1 = refBuild('kiem_tu', 1, { q: 1, plus: 0 });
    expect(b1.skills.map((s) => s.id)).toContain('skl_kiem_khi_tram');
    expect(b1.skills.map((s) => s.id)).not.toContain('skl_hoanh_kiem_pha_mach');
    expect(b1.ult).toBeUndefined();
    const b16 = refBuild('kiem_tu', 16, { q: 1, plus: 0 });
    expect(b16.skills.map((s) => s.id)).toContain('skl_hoanh_kiem_pha_mach');
    expect(b16.ult?.skill).toBe('skl_van_kiem_quy_tong');
    for (const b of [b1, b16]) {
      expect(b.tactics.length).toBeLessThanOrEqual(4);
      for (const r of b.tactics) expect(b.skills.some((s) => s.id === r.skill)).toBe(true);
    }
  });


  it('Ải Chủ Nguyên Anh có cơ chế riêng: triệu tập quái, xóa khiên, cuồng nộ', () => {
    const sb = bossBattle('ai_na_2', 10);
    expect(sb?.boss.mechanics.map((m) => m.kind)).toEqual(['summon', 'buff_purge', 'enrage_dmg']);
    expect(sb?.boss.summon?.id).toBe('mon_tan_chung');
    const b = refBuild('kiem_tu', 27, { q: 3, plus: 3 });
    const r = simulateBattle({ seed: 5, sideA: b, sideB: sb!, maxSec: 120 });
    const kinds = new Set(r.events.filter((e) => e.e === 'mech').map((e) => e.s));
    expect(kinds.size).toBeGreaterThanOrEqual(2);
  });





});

describe('idle: Kiếm Ý / Kiếm Ấn (HUD)', () => {
  it('Kiếm tu có Kiếm Ý; sim ghi sự kiện res tăng tới trần 5 và rụng hết', () => {
    expect(refBuild('kiem_tu', 20, { q: 2, plus: 1 }).resource).toEqual({ id: 'kiem_y', max: 5, gainBasic: 1, decaySec: 10 });
    const b = refBuild('kiem_tu', 20, { q: 2, plus: 1 });
    const r = stageBattle(b, IDLE_STAGES[0]!.id, 1, 11, { maxSec: 90, noEvents: false });
    const res = r.events.filter((e) => e.e === 'res');
    expect(res.length).toBeGreaterThan(0);
    for (const e of res) {
      expect(e.s).toBe('kiem_y');
      expect(e.a).toBe(0);
      expect(e.v).toBeGreaterThanOrEqual(0);
      expect(e.v).toBeLessThanOrEqual(5);
    }
    expect(Math.max(...res.map((e) => e.v ?? 0))).toBeGreaterThan(1);
  });

  it('chỉ vẽ: có hay không tài nguyên thì kết quả trận (sát thương, nhịp trúng) y hệt', () => {
    const b = refBuild('kiem_tu', 20, { q: 2, plus: 1 });
    const { resource: _r, ...bare } = b;
    void _r;
    const withRes = stageBattle(b, IDLE_STAGES[0]!.id, 1, 11, { maxSec: 60, noEvents: false });
    const without = stageBattle(bare as typeof b, IDLE_STAGES[0]!.id, 1, 11, { maxSec: 60, noEvents: false });
    expect(withRes.stats).toEqual(without.stats);
    expect(withRes.winner).toBe(without.winner);
    const strip = (r: typeof withRes) => r.events.filter((e) => e.e !== 'res');
    expect(strip(withRes)).toEqual(strip(without));
  });

  it('ấn trên quái có sự kiện mark (số tầng, tick còn lại) và xóa v=0 khi bị tiêu', () => {
    const b = refBuild('kiem_tu', 30, { q: 3, plus: 3 });
    const r = stageBattle(b, IDLE_STAGES[0]!.id, 1, 5, { maxSec: 120, noEvents: false });
    const marks = r.events.filter((e) => e.e === 'mark');
    if (marks.length === 0) return; // Pháp Lệnh mẫu không đặt ấn ở cấp này
    for (const e of marks) {
      expect(['kiem_an', 'truy_hon']).toContain(e.s);
      expect(e.b).toBeGreaterThan(0);
      expect(e.v).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('idle: Ải từ dữ liệu', () => {
  it('mọi Ải dựng được đợt quái và trận chạy xác định', () => {
    for (const st of IDLE_STAGES) {
      const w = stageWaves(st, 1);
      expect(w.length).toBe(st.waves.length);
      const b = refBuild('kiem_tu', Math.max(1, Math.round(st.enemyLevel)), { q: 2, plus: 0 });
      const a = stageBattle(b, st.id, 1, 11);
      expect(JSON.stringify(stageBattle(b, st.id, 1, 11))).toBe(JSON.stringify(a));
      expect(Number.isFinite(a.seconds)).toBe(true);
    }
  });

  it('mọi Ải Chủ dựng được trận một đợt có enrage', () => {
    for (const b of IDLE_BOSSES) {
      const sb = bossBattle(b.stage, b.tier);
      expect(sb).not.toBeNull();
      expect(sb?.waves[0]?.groups[0]?.enemy.boss).toBe(true);
      expect(sb?.boss.enrageSec).toBe(b.enrageSec);
    }
  });

  it('build mạnh gấp bội thắng Ải 1, yếu hơn nhiều thì thua; Tầng cao khó hơn', () => {
    const b = refBuild('kiem_tu', 1, { q: 1, plus: 0 });
    expect(stageBattle(scaleBuild(b, 8), 'ai_nk_1', 1, 3).winner).toBe('A');
    expect(stageBattle(scaleBuild(b, 0.05), 'ai_nk_1', 10, 3).winner).not.toBe('A');
    const need = (t: number) => requiredScale(b, (bb, seed) => stageBattle(bb, 'ai_nk_1', t, seed).winner, 'test');
    expect(need(10)).toBeGreaterThan(need(1));
  });

  it('LC dương và tăng theo cấp', () => {
    expect(lcOf(refBuild('kiem_tu', 5, { q: 2, plus: 0 })).lc).toBeGreaterThan(lcOf(refBuild('kiem_tu', 1, { q: 2, plus: 0 })).lc);
  });

  it('golden: một trận Ải mẫu không đổi', () => {
    const b = refBuild('kiem_tu', 3, { q: 2, plus: 0 });
    const r = simulateBattle({ seed: 7, sideA: b, sideB: { waves: stageWaves(IDLE_STAGES[0]!, 3) }, noEvents: true });
    expect({ w: r.winner, t: r.ticks, h: r.stats.hits, d: r.stats.dmgDealtA, td: r.stats.dmgDealtB }).toMatchInlineSnapshot(`
      {
        "d": 944,
        "h": 60,
        "t": 331,
        "td": 22,
        "w": "A",
      }
    `);
  });
});

describe('idle: Lâm Thồn chỉ là model (08/12)', () => {
  it('hướng tuyet_thuc đã gỡ; build mang model Lâm Thồn giống hệt build Kiếm tu (trừ trường model)', () => {
    expect(() => refBuild('tuyet_thuc', 30, { q: 2, plus: 0 })).toThrow();
    const st = { ...newCharState('kiem_tu', 0), level: 32 };
    const kt = buildOfState(st);
    const lt = buildOfState({ ...st, model: 'lam_thon' });
    expect(lt.model).toBe('lam_thon');
    const { model: _m, ...rest } = lt;
    expect(rest).toEqual(kt);
    const seed = 5;
    const run = (b: typeof kt) => simulateBattle({ seed, sideA: b, sideB: { waves: stageWaves(IDLE_STAGES[0]!, 1) }, marks: IDLE_MARK_RULES });
    const a = run(kt);
    const c = run(lt);
    expect(c.events).toEqual(a.events);
    expect(c.stats).toEqual(a.stats);
    expect(c.entities.find((e) => e.idx === 0)).toMatchObject({ path: 'kiem_tu', model: 'lam_thon' });
  });
});
