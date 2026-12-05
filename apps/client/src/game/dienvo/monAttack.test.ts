import { describe, expect, it } from 'vitest';
import { MONSTER, MONSTERS } from '@dtl/content';
import { refBuild } from '@dtl/content/idle-build';
import { ACTION_TELE_SEC } from '@dtl/shared';
import { BOSS_SWING_SEC } from '../action/bossWind';
import { MONSTER_SKINS, movesOf, type MonsterSkin } from '../character/monsterSkins';
import { moveTiming } from '../character/skinned';
import { AtkSim, atkPlan, clipTimeAt, clsOf, gameClipPlan, labEnemy, measureAtk, probeZone, runAtk } from './monAttack';

const build = refBuild('kiem_tu', 20, { q: 2, plus: 0, bpLevel: 1 });
const mon = MONSTERS.find((m) => !m.elite && !m.boss)!;
const elite = MONSTERS.find((m) => !!m.elite && MONSTER_SKINS[m.id])!;
const boss = MONSTERS.find((m) => !!m.boss && MONSTER_SKINS[m.id]?.moves?.slam)!;

describe('AtkSim trên ActionSim thật', () => {
  it('một quái duy nhất vào sân, đòn thường trúng sau 9 bước (= BOSS_SWING_SEC của sân khấu)', () => {
    const plan = atkPlan(labEnemy(mon), build);
    expect(plan.waves[0]!.groups[0]!.count).toBe(1);
    const a = runAtk(plan, 'basic')!;
    expect(a.foe).toBeGreaterThan(0);
    expect(a.cueF).toBeGreaterThanOrEqual(0);
    expect(a.dmgSec).toBeCloseTo(BOSS_SWING_SEC, 5);
    expect(a.tele).toBeNull();
  });

  it('đặc chiêu: cue tele tại chỗ bia, nổ đúng ACTION_TELE_SEC', () => {
    const plan = atkPlan(labEnemy(boss, true), build);
    const a = runAtk(plan, 'special')!;
    expect(a.tele).not.toBeNull();
    expect(a.tele!.sec).toBe(ACTION_TELE_SEC);
    expect(a.tele!.x).toBeCloseTo(a.at.x, 6);
    expect(a.tele!.z).toBeCloseTo(a.at.z, 6);
    expect(a.dmgSec).toBeCloseTo(ACTION_TELE_SEC, 5);
  });

  it('quái không có đặc chiêu: fire(special) = false', () => {
    const plain = MONSTERS.find((m) => !m.elite && !m.boss && !m.ai)!;
    const a = new AtkSim(atkPlan(labEnemy(plain), build));
    expect(a.spawn()).toBe(true);
    expect(a.can('special')).toBe(false);
    expect(a.fire('special')).toBe(false);
  });

  it('bia đứng yên: máu đầy, không đánh lại quái', () => {
    const a = runAtk(atkPlan(labEnemy(mon), build), 'basic')!;
    const foe = a.foeEnt()!;
    expect(foe.hp).toBe(foe.hpMax);
    expect(a.sim.ent(0)!.hp).toBe(a.sim.ent(0)!.hpMax);
  });
});

describe('probeZone: vùng sát thương dò bằng mô phỏng', () => {
  it('đòn thường: vòng tròn quanh quái, bán kính = mép thân + tầm + 0,8 m + bán kính bia', () => {
    const a = new AtkSim(atkPlan(labEnemy(mon), build));
    a.spawn();
    const e = a.foeEnt()!;
    const pr = a.sim.ent(0)!.r;
    const z = probeZone(atkPlan(labEnemy(mon), build), 'basic')!;
    expect(z.at).toBe('self');
    expect(z.arc).toBeCloseTo(Math.PI * 2, 6);
    expect(z.r).toBeCloseTo(e.r + e.melee + 0.8 + pr, 1);
  });

  it('đặc chiêu: vòng quanh chỗ bia, rộng hơn vạch báo đúng nửa bán kính bia', () => {
    const plan = atkPlan(labEnemy(boss, true), build);
    const a = runAtk(plan, 'special')!;
    const pr = a.sim.ent(0)!.r;
    const z = probeZone(plan, 'special')!;
    expect(z.at).toBe('target');
    expect(z.arc).toBeCloseTo(Math.PI * 2, 6);
    expect(z.r).toBeCloseTo(a.tele!.r + pr * 0.5, 1);
  });
});

describe('gameClipPlan: động tác như sân khấu chơi tay hẹn', () => {
  const skin = (id: string): MonsterSkin => MONSTER_SKINS[id]!;

  it('quái thường: attack() 1× ngay lúc cue, khung trúng = mốc strike của clip attack', () => {
    const s = skin(Object.keys(MONSTER_SKINS).find((k) => !MONSTER.get(k)?.elite && !MONSTER.get(k)?.boss && movesOf(MONSTER_SKINS[k]!)?.strike)!);
    const p = gameClipPlan('mon', 'basic', s, 0)!;
    expect(p.move).toBe('attack');
    expect(p.rate).toBe(1);
    expect(p.land).toBe(movesOf(s)!.strike!.impact);
  });

  it('Ải Chủ đòn thường: strike hẹn 0,3 s (moveTiming late)', () => {
    const s = skin(boss.id);
    const st = movesOf(s)!.strike;
    const p = gameClipPlan('boss', 'basic', s, 0)!;
    if (!st) {
      expect(p.move).toBe('attack');
      return;
    }
    const m = moveTiming(st.impact, BOSS_SWING_SEC, true);
    expect(p.move).toBe('strike');
    expect(p.land!).toBeCloseTo(m.wait + (st.impact - m.from) / m.rate, 9);
  });

  it('Ải Chủ đặc chiêu: slam hẹn đúng thời gian vạch báo (không late); thiếu clip → attack 1×', () => {
    const s = skin(boss.id);
    const sl = movesOf(s)!.slam!;
    const p = gameClipPlan('boss', 'special', s, ACTION_TELE_SEC)!;
    expect(p.move).toBe('slam');
    const m = moveTiming(sl.impact, ACTION_TELE_SEC, false);
    expect(p.from).toBe(0);
    expect(p.land!).toBeCloseTo(m.wait + sl.impact / m.rate, 9);
    expect(gameClipPlan('boss', 'special', s, ACTION_TELE_SEC, (c) => c !== sl.clip)!.move).toBe('attack');
  });

  it('tinh anh đặc chiêu: slam nếu có, không thì strike', () => {
    const s = skin(elite.id);
    const p = gameClipPlan('elite', 'special', s, ACTION_TELE_SEC);
    const mv = movesOf(s) ?? {};
    expect(p?.move).toBe(mv.slam ? 'slam' : mv.strike ? 'strike' : 'attack');
  });

  it('clipTimeAt: đứng ở điểm vào tới hết chờ, rồi chạy theo nhịp', () => {
    const p = { rate: 1.25, wait: 0.2, from: 0.1 };
    expect(clipTimeAt(p, 0)).toBe(0.1);
    expect(clipTimeAt(p, 0.2)).toBe(0.1);
    expect(clipTimeAt(p, 0.6)).toBeCloseTo(0.1 + 0.4 * 1.25, 9);
  });
});

describe('measureAtk', () => {
  it('Ải Chủ đặc chiêu: vạch kín trùng khung sát thương; slam hẹn khớp (|lệch| ≤ 50 ms)', () => {
    const r = measureAtk(atkPlan(labEnemy(boss, true), build), 'special', MONSTER_SKINS[boss.id] ?? null, () => true, { zone: false })!;
    expect(r.cls).toBe('boss');
    expect(r.skewTele).toBe(0);
    expect(r.clip?.move).toBe('slam');
    expect(Math.abs(r.skewHit!)).toBeLessThanOrEqual(50);
  });

  it('hạng thân suy từ kẻ địch', () => {
    expect(clsOf({})).toBe('mon');
    expect(clsOf({ elite: true })).toBe('elite');
    expect(clsOf({ boss: true, elite: true })).toBe('boss');
  });
});
