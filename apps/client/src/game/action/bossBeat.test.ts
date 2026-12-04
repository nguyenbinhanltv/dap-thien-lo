import { describe, expect, it } from 'vitest';
import { ACTION_TELE_SEC, autopilot, type ActionCue } from '@dtl/shared';
import { actionPlan, refBuild } from '@dtl/content/idle-build';
import { moveTiming } from '../character/skinned';
import { MONSTER_SKINS } from '../character/monsterSkins';
import { BOSS_SWING_SEC, bossWindCues, type BossWind } from './bossWind';
import { LiveSource } from './liveSource';

/** Chạy trận Ải Chủ thật (Kiếm tu cấp 12, Ải 1 Tầng 10, tự lái) và ghi giây mô phỏng của mọi cue `swing` / `hit` / `tele` của Ải Chủ. */
function bossCues(seed: number): { swing: number[]; hit: number[]; tele: { at: number; sec: number }[] } {
  const plan = actionPlan(refBuild('kiem_tu', 12, { q: 2, plus: 0, bpLevel: 1 }), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed });
  if (!plan) throw new Error('không dựng được kế hoạch Ải Chủ');
  let src!: LiveSource;
  src = new LiveSource(plan, () => autopilot(src.sim));
  const sim = src.sim;
  const out = { swing: [] as number[], hit: [] as number[], tele: [] as { at: number; sec: number }[] };
  const step = sim.step.bind(sim);
  sim.step = (dt, inp) => {
    // giây mô phỏng ở ĐẦU bước (cue phát trong bước đó)
    const t = sim.time;
    const cues = step(dt, inp) as ActionCue[];
    const b = sim.ents.findIndex((e) => e.boss);
    for (const c of cues) {
      if (c.k === 'swing' && c.src === b) out.swing.push(t);
      else if (c.k === 'hit' && c.src === b && c.dst === 0) out.hit.push(t);
      else if (c.k === 'tele' && c.src === b) out.tele.push({ at: t, sec: c.sec });
    }
    return cues;
  };
  for (let i = 0; i < 60 * 90 && !src.ended; i++) src.advance(1 / 60);
  return out;
}

describe('nhịp gồng đòn Ải Chủ chơi tay (#C41)', () => {
  it('BOSS_SWING_SEC khớp mô phỏng: cue swing của Ải Chủ → cú trúng đúng 0,3 s sau', () => {
    let pairs = 0;
    for (const seed of [1, 2, 3]) {
      const r = bossCues(seed);
      for (const s of r.swing) {
        const h = r.hit.find((x) => x >= s - 1e-9);
        // cú trúng của đặc chiêu / cú vung bị né không tính: chỉ cặp trúng trong cửa sổ vung
        if (h === undefined || h - s > BOSS_SWING_SEC + 0.05) continue;
        expect(h - s).toBeCloseTo(BOSS_SWING_SEC, 6);
        pairs++;
      }
      for (const t of r.tele) expect(t.sec).toBe(ACTION_TELE_SEC);
    }
    expect(pairs).toBeGreaterThan(3);
  });

  it('bossWindCues: swing mở cửa sổ vung, cú trúng của chính Ải Chủ đóng; cue của kẻ khác / đòn chiêu không đổi', () => {
    const w: BossWind = { swing: -1, tele: -1 };
    expect(bossWindCues(w, [{ k: 'swing', src: 3 }], 3, 10)).toBe(1);
    expect(w.swing).toBeCloseTo(10 + BOSS_SWING_SEC);
    bossWindCues(w, [{ k: 'hit', src: 0 }, { k: 'swing', src: 4 }, { k: 'hit', src: 3, skill: 'x' }], 3, 10.1);
    expect(w.swing).toBeCloseTo(10 + BOSS_SWING_SEC);
    bossWindCues(w, [{ k: 'hit', src: 3 }], 3, 10.3);
    expect(w.swing).toBe(-1);
    // khung dài gom cả swing lẫn cú trúng của nó: đòn đã ra, không hẹn cú đớp muộn
    expect(bossWindCues(w, [{ k: 'swing', src: 3 }, { k: 'hit', src: 3 }], 3, 12)).toBe(0);
    expect(w.swing).toBe(-1);
  });

  it('động tác hẹn của Giao (Hàn Giao) rơi đúng khung sát thương, trong giới hạn tốc độ clip', () => {
    const mv = MONSTER_SKINS.boss_han_giao!.moves!;
    for (const [kind, delay] of [
      ['slam', ACTION_TELE_SEC],
      ['strike', BOSS_SWING_SEC],
    ] as const) {
      const m = mv[kind]!;
      const { rate, wait } = moveTiming(m.impact, delay);
      expect(wait + m.impact / rate).toBeCloseTo(delay, 6);
      expect(rate).toBeLessThan(1.5);
    }
  });
});
