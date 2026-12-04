import { describe, expect, it } from 'vitest';
import { ACTION_TELE_SEC, autopilot, type ActionCue } from '@dtl/shared';
import { actionPlan, refBuild } from '@dtl/content/idle-build';
import { moveTiming } from '../character/skinned';
import { MONSTER_SKINS } from '../character/monsterSkins';
import { BOSS_SWING_SEC, bossWindCues, FOE_MOVE_MIN, foeMoveDelay, type BossWind } from './bossWind';
import { LiveSource, type CueAt } from './liveSource';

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

/**
 * Mô phỏng lại cách `ActionStage` trình bày (#C47): mỗi khung `advance(dt)`, đồng hồ khung `sdt` = hiệu dương của `LiveSource.clock`, vạch báo / động tác
 * hẹn từ đồng hồ đầu khung `c0` và tiến `sdt` mỗi khung (kể cả khung tạo). Trả số khung lệch giữa lúc vạch nổ và khung sát thương (bước `at + sec` chạy).
 */
function ringDrift(seed: number, fps: number, stops: readonly number[], clocked: boolean): { n: number; worst: number; maxStop: number } {
  const plan = actionPlan(refBuild('kiem_tu', 12, { q: 2, plus: 0, bpLevel: 1 }), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed });
  if (!plan) throw new Error('không dựng được kế hoạch Ải Chủ');
  let src!: LiveSource;
  src = new LiveSource(plan, () => autopilot(src.sim));
  const raw = src as unknown as { freeze: number; acc: number };
  const rings: { t: number; delay: number; dmg: number; done: number; due: number; stops: number; at: number }[] = [];
  let clockAt = 0;
  let n = 0;
  let worst = 0;
  let maxStop = 0;
  for (let f = 0; f < fps * 90 && !src.ended; f++) {
    const dt = 1 / fps;
    // khựng đòn ép trong cửa sổ vạch báo (như người chơi chém trúng quái giữa lúc vạch đang đầy): 90 ms mỗi mốc
    for (const r of rings) {
      if (r.stops < stops.length && src.sim.time >= r.at + stops[r.stops]! - 1e-9) {
        raw.freeze = Math.max(raw.freeze, 0.09);
        raw.acc = 0;
        r.stops++;
      }
    }
    const c0 = clockAt;
    src.advance(dt);
    const clk = src.clock;
    const sdt = clocked ? Math.min(dt, Math.max(0, clk - c0)) : dt;
    clockAt = Math.max(c0, clk);
    for (const t of src.takeTeles()) rings.push({ t: 0, delay: clocked ? foeMoveDelay(t.at, t.sec, c0) : t.sec, dmg: -1, done: -1, due: t.at! + t.sec, stops: 0, at: t.at! });
    for (const r of rings) {
      if (r.done < 0) {
        r.t += sdt;
        if (r.t >= r.delay - 1e-9) r.done = f;
      }
      if (r.dmg < 0 && src.sim.time >= r.due - 1e-9) r.dmg = f;
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]!;
      if (r.done < 0 || r.dmg < 0) continue;
      n++;
      worst = Math.max(worst, Math.abs(r.done - r.dmg));
      maxStop = Math.max(maxStop, r.stops);
      rings.splice(i, 1);
    }
  }
  return { n, worst, maxStop };
}

describe('vạch báo / động tác theo đồng hồ trận (#C47)', () => {
  it('LiveSource gắn `at` (giây mô phỏng sau bước) lên cue tele / swing; đồng hồ đứng yên khi khựng đòn', () => {
    const plan = actionPlan(refBuild('kiem_tu', 12, { q: 2, plus: 0, bpLevel: 1 }), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 1 })!;
    let src!: LiveSource;
    src = new LiveSource(plan, () => autopilot(src.sim));
    let tagged = 0;
    for (let i = 0; i < 60 * 30 && !src.ended; i++) {
      const before = src.clock;
      const frozen = src.stopLeft;
      const cues = src.advance(1 / 60);
      // khung bị khựng trọn: đồng hồ trình bày không tiến
      if (frozen >= 1 / 60) expect(src.clock).toBeCloseTo(before, 9);
      for (const c of cues) if (c.k === 'swing') {
        expect((c as CueAt).at).toBeGreaterThan(0);
        expect((c as CueAt).at).toBeLessThanOrEqual(src.sim.time + 1e-9);
        tagged++;
      }
      for (const t of src.takeTeles()) {
        expect(t.at).toBeLessThanOrEqual(src.sim.time + 1e-9);
        tagged++;
      }
    }
    expect(tagged).toBeGreaterThan(3);
  });

  it('khựng đòn trong cửa sổ vạch báo: vạch theo giờ thật nổ SỚM, theo đồng hồ trận nổ đúng khung sát thương', () => {
    let wallWorst = 0;
    for (const seed of [1, 2, 3]) {
      for (const fps of [30, 60, 144]) {
        const on = ringDrift(seed, fps, [0.25, 0.5], true);
        expect(on.n, `seed ${seed} ${fps} Hz`).toBeGreaterThan(0);
        expect(on.maxStop).toBe(2);
        expect(on.worst, `seed ${seed} ${fps} Hz`).toBeLessThanOrEqual(0);
        // không ép khựng cũng khớp (lệch đầu cue tới một khung trước đây)
        expect(ringDrift(seed, fps, [], true).worst).toBe(0);
        wallWorst = Math.max(wallWorst, ringDrift(seed, fps, [0.25, 0.5], false).worst);
      }
    }
    // bản giờ thật (trước #C47): hai lần khựng 90 ms = sớm ≥ 5 khung 60 Hz
    expect(wallWorst).toBeGreaterThanOrEqual(5);
  });

  it('foeMoveDelay: tính từ đồng hồ đầu khung, có trần dưới', () => {
    expect(foeMoveDelay(10.0, 0.8, 9.99)).toBeCloseTo(0.81, 9);
    expect(foeMoveDelay(undefined, 0.3, 50)).toBe(0.3);
    expect(foeMoveDelay(10, 0.3, 11)).toBe(FOE_MOVE_MIN);
  });
});
