// Biển Quái H6: lớp "nhịp sướng tay" (gộp loạt hạ, trần tiếng, khựng hình có trần, chuỗi Trảm, thủy triều cho HUD) + kho HUD. Thuần, chạy node.
import { describe, expect, it } from 'vitest';
import { ACTION_DT, HEF_CRIT, HEF_KILL, HEF_SKILL, HEV_FX, HEV_HIT, HEV_SHOT, HFX_CAST, HFX_END, HFX_HIT, HordeEvents, hordeAutopilot, type ActionInput, type HordePlan, type HordeSim } from '@dtl/shared';
import { HORDE_REF_GEAR, hordePlan, refBuild } from '@dtl/content/idle-build';
import type { Cue } from '../idle/replay';
import { FEEL, HordeFeel, SKILL_FEEL, batchGain, batchLayers, batchStop, elitePeaks, phaseLen, skillFeelOf, tideOf, ultIdsOf, type FeelHooks } from './hordeFeel';
import { VSTOP, VisualStop, stopSecOf } from './visualStop';
import { createHordeStore, EMPTY_HORDE_SNAP, sameHordeSnap } from './hordeStore';
import { fillHorde, LiveSource } from './liveSource';

const plan = (seed = 7) => hordePlan(refBuild('kiem_tu', 8, HORDE_REF_GEAR), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed })!;

interface Rec {
  holds: number[];
  punches: number[];
  shakes: number[];
  sfx: { name: string; vol: number; rate: number; delay: number }[];
  swings: number;
  crits: number;
}
function rig(over: Partial<FeelHooks> = {}, p0?: HordePlan) {
  const rec: Rec = { holds: [], punches: [], shakes: [], sfx: [], swings: 0, crits: 0 };
  const store = createHordeStore();
  const hooks: FeelHooks = {
    hold: (s) => rec.holds.push(s),
    punch: (a) => rec.punches.push(a),
    shake: (l) => rec.shakes.push(l),
    sfx: (name, vol, _x, _z, rate, delay) => rec.sfx.push({ name, vol, rate, delay }),
    swing: () => rec.swings++,
    crit: () => rec.crits++,
    store,
    rng: () => 0.5,
    ...over,
  };
  const p = p0 ?? plan();
  return { rec, store, feel: new HordeFeel(p, hooks), plan: p };
}
/** Mô phỏng giả: chỉ có bộ đệm sự kiện, đồng hồ và danh sách thực thể mà lớp nhịp đọc. */
function fake(time = 0, ents: unknown[] = []) {
  return { events: new HordeEvents(1024), time, ents } as unknown as HordeSim & { time: number };
}
function kills(sim: HordeSim, n: number, flags = 0): void {
  sim.events.clear();
  for (let i = 0; i < n; i++) sim.events.push(HEV_HIT, i, 0, HEF_KILL | flags, 10, i, 2, 1, 0);
}
const NO_CUES: Cue[] = [];
/** Một sự kiện `HEV_FX` (pha, mục bộ chiêu, `v`) làm sự kiện duy nhất của bước. */
function skillEv(sim: HordeSim, phase: number, ki: number, v = 0): void {
  sim.events.clear();
  sim.events.push(HEV_FX, -1, ki, phase, v, 3, 4, 0, 1);
}

describe('Biển Quái H6: hàm thuần', () => {
  it('khựng hình theo bậc, loạt nhỏ không khựng', () => {
    expect(batchStop(0)).toBe(0);
    expect(batchStop(9)).toBe(0);
    expect(batchStop(10)).toBe(0.05);
    expect(batchStop(25)).toBe(0.06);
    expect(batchStop(300)).toBe(0.075);
  });

  it('tiếng loạt hạ: âm lượng tăng theo log và có trần, số lớp theo cỡ loạt', () => {
    expect(batchGain(0)).toBe(0);
    expect(batchGain(1)).toBeCloseTo(1 / 6);
    expect(batchGain(8)).toBeGreaterThan(batchGain(1));
    expect(batchGain(300)).toBe(1);
    expect([0, 1, 5, 6, 17, 18, 300].map(batchLayers)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });

  it('thủy triều: pha, tiến độ, đang dâng; hết pha cuối đứng ở 1', () => {
    const { phases, tides } = plan().horde;
    expect(phases).toHaveLength(3);
    expect(phaseLen(phases, 2)).toBeCloseTo(phaseLen(phases, 1));
    expect(tideOf(phases, tides, 0)).toMatchObject({ phase: 0, frac: 0, rising: true });
    // Ải đầu dùng bộ số nhập môn (H5: triều dâng trong SEA_NEW.rise = 55% pha) nên đo ở 80% pha
    const mid = tideOf(phases, tides, phases[1]! + phaseLen(phases, 1) * 0.8);
    expect(mid.phase).toBe(1);
    expect(mid.frac).toBeCloseTo(0.8);
    expect(mid.rising).toBe(false);
    expect(tideOf(phases, tides, phases[1]! + phaseLen(phases, 1) * 0.3).rising).toBe(true);
    expect(tideOf(phases, tides, 1e4)).toMatchObject({ phase: 2, frac: 1, rising: false });
    expect(tideOf([], [], 5)).toMatchObject({ phase: 0, frac: 0, rising: false });
  });

  it('mốc tinh anh của từng pha nằm ở 70% pha', () => {
    const peaks = elitePeaks(plan());
    expect(peaks).toHaveLength(3);
    for (const p of peaks) expect(p).toBeCloseTo(0.7, 2);
  });
});

describe('Biển Quái H6: lớp nhịp', () => {
  it('gộp mọi cú hạ giữa hai lần xả thành MỘT loạt: tiếng theo loạt (không theo con), chuỗi Trảm cộng dồn', () => {
    const { feel, rec, store } = rig();
    const sim = fake();
    kills(sim, 3);
    feel.onStep(sim);
    kills(sim, 4);
    feel.onStep(sim);
    feel.frame(1 / 60, NO_CUES, sim);
    expect(feel.stats.batches).toBe(1);
    expect(rec.sfx.map((s) => s.name)).toEqual(['slash', 'hit']); // 7 con = 2 lớp
    expect(store.tram()).toEqual({ n: 7, seq: 1, size: 7 });
    // loạt kế phải chờ đủ flushSec
    kills(sim, 2);
    feel.onStep(sim);
    feel.frame(0.01, NO_CUES, sim);
    expect(feel.stats.batches).toBe(1);
    feel.frame(FEEL.flushSec, NO_CUES, sim);
    expect(feel.stats.batches).toBe(2);
    expect(store.tram()).toEqual({ n: 9, seq: 1, size: 7 }); // loạt 2 con không đủ lớn để nảy
    // chuỗi tắt sau chainGapSec không hạ thêm
    feel.frame(FEEL.chainGapSec + 0.1, NO_CUES, sim);
    expect(store.tram().n).toBe(0);
  });

  it('trần tiếng: hạ dồn dập liên tục cũng không vượt voiceBurst + voiceRate × giây', () => {
    const { feel, rec } = rig();
    const sim = fake();
    const secs = 4;
    for (let f = 0; f < secs * 60; f++) {
      kills(sim, 40);
      feel.onStep(sim);
      sim.events.clear();
      sim.events.push(HEV_SHOT, 0, 0, 0, 0, 0, 0, 1, 0);
      feel.onStep(sim);
      feel.frame(1 / 60, NO_CUES, sim);
    }
    expect(rec.sfx.length).toBeLessThanOrEqual(FEEL.voiceBurst + FEEL.voiceRate * secs + 1);
    expect(rec.sfx.length).toBeGreaterThan(FEEL.voiceRate * secs * 0.8);
    expect(feel.stats.voicesCut).toBeGreaterThan(0);
    for (const s of rec.sfx) expect(s.vol).toBeLessThanOrEqual(0.62);
  });

  it('khựng hình có khoảng nghỉ: tổng khựng không quá 17% thời gian dù bước nào cũng hạ 40 con', () => {
    const { feel, rec } = rig();
    const sim = fake();
    const secs = 6;
    for (let f = 0; f < secs * 60; f++) {
      kills(sim, 40);
      feel.onStep(sim);
      feel.frame(1 / 60, NO_CUES, sim);
    }
    const total = rec.holds.reduce((a, b) => a + b, 0);
    expect(rec.holds.length).toBeGreaterThan(5);
    expect(Math.max(...rec.holds)).toBeLessThanOrEqual(0.075);
    expect(total / secs).toBeLessThanOrEqual(0.075 / FEEL.stopGapSec + 0.01);
  });

  it('giảm chuyển động: không khựng hình, không nảy camera; tiếng và chuỗi Trảm vẫn có', () => {
    const { feel, rec, store, plan: p } = rig({ calm: () => true });
    const sim = fake();
    const ult = p.build.ult!.skill;
    kills(sim, 40, HEF_SKILL);
    feel.onStep(sim);
    feel.frame(1 / 60, [{ k: 'cast', idx: 0, skill: ult, target: -1 }], sim);
    expect(rec.holds).toEqual([]);
    expect(rec.punches).toEqual([]);
    expect(rec.sfx.length).toBe(3);
    expect(store.tram().n).toBe(40);
  });

  it('tuyệt chiêu: dí camera lúc tung, MỘT lần rung ở nhịp trúng (không rung / nảy lần hai khi quét trúng bầy)', () => {
    const { feel, rec, plan: p } = rig();
    const sim = fake();
    const ki = p.horde.kit!.findIndex((k) => k.shape.kind === 'drop');
    feel.frame(1 / 60, [{ k: 'cast', idx: 0, skill: p.build.ult!.skill, target: -1 }], sim);
    expect(rec.punches).toEqual([FEEL.kickCast]);
    expect(rec.shakes).toEqual([]);
    skillEv(sim, HFX_HIT, ki);
    sim.events.push(HEV_HIT, 1, 0, HEF_KILL | HEF_SKILL, 10, 0, 0, 1, 0);
    feel.onStep(sim);
    kills(sim, 30, HEF_SKILL);
    feel.onStep(sim);
    feel.frame(0.2, NO_CUES, sim);
    kills(sim, 30, HEF_SKILL);
    feel.onStep(sim);
    feel.frame(0.2, NO_CUES, sim);
    expect(rec.punches).toEqual([FEEL.kickCast]);
    expect(rec.shakes).toEqual([SKILL_FEEL.ult.shake]);
    expect(rec.holds[0]).toBe(SKILL_FEEL.ult.stop);
  });

  it('HEV_FX: tiếng ra chiêu, nhịp trúng đầu khựng + rung + tiếng; nhịp sau chỉ tiếng (nếu hình có); kết thúc im', () => {
    const { feel, rec, plan: p } = rig();
    const sim = fake();
    const rain = p.horde.kit!.findIndex((k) => k.shape.kind === 'rain');
    expect(rain).toBeGreaterThanOrEqual(0);
    skillEv(sim, HFX_CAST, rain, 0.4);
    feel.onStep(sim);
    expect(rec.sfx.map((s) => s.name)).toEqual(['sword']);
    expect(rec.holds).toEqual([]);
    skillEv(sim, HFX_HIT, rain, 0);
    feel.onStep(sim);
    expect(rec.holds).toEqual([SKILL_FEEL.rain.stop]);
    expect(rec.shakes).toEqual([SKILL_FEEL.rain.shake]);
    expect(rec.sfx.map((s) => s.name)).toEqual(['sword', 'slash', 'impact']);
    skillEv(sim, HFX_HIT, rain, 1);
    feel.onStep(sim);
    skillEv(sim, HFX_END, rain, 3);
    feel.onStep(sim);
    expect(rec.holds).toHaveLength(1);
    expect(rec.shakes).toHaveLength(1);
    expect(rec.sfx.map((s) => s.name)).toEqual(['sword', 'slash', 'impact', 'impact']);
    expect(feel.stats).toMatchObject({ skillCasts: 1, skillHits: 1, skillStops: 1, shakes: 1, skillVoices: 4 });
    // nhịp trúng chiêu kế trong `skillGapSec`: không khựng / rung; quá khoảng nghỉ thì có (không chờ `stopGapSec` của loạt hạ); mục ngoài bộ chiêu bỏ qua
    skillEv(sim, HFX_HIT, rain, 0);
    feel.onStep(sim);
    expect(rec.holds).toHaveLength(1);
    expect(rec.shakes).toHaveLength(1);
    feel.frame(FEEL.skillGapSec + 0.01, NO_CUES, sim);
    skillEv(sim, HFX_HIT, rain, 0);
    feel.onStep(sim);
    expect(rec.holds).toHaveLength(2);
    expect(rec.shakes).toHaveLength(2);
    feel.frame(1, NO_CUES, sim);
    skillEv(sim, HFX_HIT, 99, 0);
    feel.onStep(sim);
    expect(rec.holds).toHaveLength(2);
  });

  it('nhiều chiêu trúng cùng bước: MỘT lần rung (mức lớn nhất) và MỘT lần khựng; tuyệt chiêu không chờ khoảng nghỉ', () => {
    const { feel, rec, plan: p } = rig({}, hordePlan(refBuild('kiem_tu', 30, HORDE_REF_GEAR), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 5 })!);
    const sim = fake();
    const kit = p.horde.kit!;
    expect(kit.map((k) => k.shape.kind)).toEqual(expect.arrayContaining(['fan', 'line', 'drop']));
    const fan = kit.findIndex((k) => k.shape.kind === 'fan');
    const line = kit.findIndex((k) => k.shape.kind === 'line');
    const drop = kit.findIndex((k) => k.shape.kind === 'drop');
    sim.events.clear();
    sim.events.push(HEV_FX, -1, fan, HFX_HIT, 0, 0, 0, 0, 1);
    sim.events.push(HEV_FX, -1, line, HFX_HIT, 0, 0, 0, 0, 1);
    feel.onStep(sim);
    expect(rec.shakes).toEqual([Math.max(SKILL_FEEL.fan.shake, SKILL_FEEL.line.shake)]);
    expect(rec.holds).toEqual([Math.max(SKILL_FEEL.fan.stop, SKILL_FEEL.line.stop)]);
    feel.frame(0.05, NO_CUES, sim);
    skillEv(sim, HFX_HIT, drop, 0);
    feel.onStep(sim);
    expect(rec.shakes).toEqual([SKILL_FEEL.fan.shake, SKILL_FEEL.ult.shake]);
    expect(rec.holds[1]).toBe(SKILL_FEEL.ult.stop);
  });

  it('HEV_FX + giảm chuyển động: tiếng vẫn có, không khựng, không rung', () => {
    const { feel, rec, plan: p } = rig({ calm: () => true });
    const sim = fake();
    skillEv(sim, HFX_HIT, p.horde.kit!.findIndex((k) => k.shape.kind === 'fan'));
    feel.onStep(sim);
    expect(rec.holds).toEqual([]);
    expect(rec.shakes).toEqual([]);
    expect(rec.sfx.length).toBe(SKILL_FEEL.fan.hit.length);
  });

  it('nhịp theo hình: mọi mục bộ chiêu của cả hai hướng tu có nhịp, cự kiếm r ≥ 12 là tuyệt chiêu, khựng trong 50–110 ms', () => {
    for (const path of ['kiem_tu', 'tuyet_thuc'] as const) {
      const p = hordePlan(refBuild(path, 30, HORDE_REF_GEAR), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 3 })!;
      const ult = ultIdsOf(p);
      const kit = p.horde.kit!;
      expect(kit.length).toBe(5);
      kit.forEach((k, i) => {
        const f = skillFeelOf(p, i, ult)!;
        expect(f).not.toBeNull();
        if (k.shape.kind === 'drop' && k.shape.radius >= 12) expect(f).toBe(SKILL_FEEL.ult);
        expect(f.stop).toBeGreaterThanOrEqual(VSTOP.min);
        expect(f.stop).toBeLessThanOrEqual(VSTOP.max);
      });
    }
  });

  it('kiếm bay: tiếng vút và động tác vung có giãn nhịp; chí mạng có trần mỗi bước', () => {
    const { feel, rec } = rig();
    const sim = fake();
    for (let f = 0; f < 60; f++) {
      sim.events.clear();
      sim.events.push(HEV_SHOT, 0, 0, 0, 0, 0, 0, 0, 1);
      for (let i = 0; i < 8; i++) sim.events.push(HEV_HIT, i, 0, HEF_CRIT, 5, i, 0, 0, 1);
      feel.onStep(sim);
      feel.frame(1 / 60, NO_CUES, sim);
    }
    expect(rec.swings).toBeLessThanOrEqual(Math.ceil(1 / FEEL.swingGapSec) + 1);
    expect(rec.swings).toBeGreaterThanOrEqual(3);
    expect(rec.sfx.filter((s) => s.name === 'sword').length).toBeLessThanOrEqual(Math.ceil(1 / FEEL.whooshGapSec) + 1);
    expect(rec.crits).toBe(60 * FEEL.critPerStep);
  });

  it('trận thật tự lái: HUD nhận thủy triều + tinh anh; kho chỉ báo khi ảnh chụp đổi (không phải mỗi khung)', () => {
    const p = fillHorde(plan(11), 0);
    const src: LiveSource = new LiveSource(p, (): ActionInput => ({ ...hordeAutopilot(src.horde!), auto: true }));
    const { rec } = rig();
    const store = createHordeStore();
    const feel = new HordeFeel(p, { hold: () => {}, punch: () => {}, sfx: (name, vol, _x, _z, rate, delay) => rec.sfx.push({ name, vol, rate, delay }), store });
    src.onHordeStep = (sim) => feel.onStep(sim);
    let snapN = 0;
    let tramN = 0;
    store.subscribe(() => snapN++);
    store.subscribeTram(() => tramN++);
    let frames = 0;
    let sawPeak = false;
    let sawRise = false;
    const sim = src.horde!;
    for (; frames < 60 * 40 && !src.ended; frames++) {
      // phe ta bất tử để trận chạy đủ lâu tới đỉnh tinh anh đầu tiên
      const me = sim.ent(0)!;
      (me as { hp: number }).hp = me.hpMax;
      const cues = src.advance(1 / 60);
      feel.frame(1 / 60, cues, sim);
      const s = store.snap();
      if (s.mode === 'peak') sawPeak = true;
      if (s.mode === 'rise') sawRise = true;
      expect(s.frac).toBeGreaterThanOrEqual(0);
      expect(s.frac).toBeLessThanOrEqual(1);
      expect(s.eliteHp).toBeLessThanOrEqual(200);
    }
    expect(store.snap().live).toBe(true);
    expect(store.snap().phases).toBe(3);
    expect(sawRise).toBe(true);
    expect(sawPeak).toBe(true);
    expect(store.tram().seq).toBeGreaterThan(0);
    // ảnh chụp HUD: tối đa vài lần mỗi giây; kênh Trảm: tối đa một lần mỗi loạt (≤ 1/flushSec mỗi giây)
    const secs = frames / 60;
    expect(snapN / secs).toBeLessThan(8);
    expect(tramN / secs).toBeLessThan(1 / FEEL.flushSec + 1);
    expect(snapN).toBeLessThan(frames / 4);
    // tiếng: không vượt trần của lớp nhịp
    expect(rec.sfx.length / secs).toBeLessThanOrEqual(FEEL.voiceRate + 1);
    // mô phỏng không bị khựng hình bóp nghẹt: chạy được ít nhất 80% số bước lý tưởng
    expect(src.steps * ACTION_DT).toBeGreaterThan(secs * 0.8);
    feel.dispose();
    expect(store.snap().live).toBe(false);
  });
});

describe('Biển Quái #C1: khựng hình thuần hình', () => {
  it('kẹp 50–110 ms, nhân hệ số người dùng, quá nhỏ thì bỏ', () => {
    expect(stopSecOf(0)).toBe(0);
    expect(stopSecOf(0.01)).toBe(VSTOP.min);
    expect(stopSecOf(0.5)).toBe(VSTOP.max);
    expect(stopSecOf(0.08, 0.5)).toBeCloseTo(0.04);
    expect(stopSecOf(0.08, 0.2)).toBe(0);
    expect(stopSecOf(0.08, 0)).toBe(0);
  });

  it('lấy lớn nhất (không cộng dồn) và trả dt hình đã trừ phần khựng', () => {
    const v = new VisualStop();
    expect(v.request(0.06)).toBeCloseTo(0.06);
    expect(v.request(0.05)).toBe(0);
    expect(v.step(1 / 60)).toBe(0);
    expect(v.active).toBeCloseTo(0.06 - 1 / 60);
    let vis = 0;
    for (let f = 0; f < 10; f++) vis += v.step(1 / 60);
    // 11 khung thật = 0,1833 s; khựng 0,06 s → lớp hình chạy 0,1233 s
    expect(vis).toBeCloseTo(11 / 60 - 0.06 - 0, 5);
    expect(v.active).toBe(0);
    expect(v.stats.stops).toBe(1);
    expect(v.stats.sec).toBeCloseTo(0.06);
    v.request(0.2);
    v.clear();
    expect(v.step(0.016)).toBe(0.016);
  });
});

describe('Biển Quái H6: kho HUD', () => {
  it('publish nhận đối tượng nháp dùng lại: chỉ báo và sao chép khi khác', () => {
    const s = createHordeStore();
    let n = 0;
    s.subscribe(() => n++);
    const draft = { ...EMPTY_HORDE_SNAP, live: true, phases: 3 };
    s.publish(draft);
    s.publish(draft);
    expect(n).toBe(1);
    const first = s.snap();
    expect(first).not.toBe(draft);
    draft.frac = 0.5;
    expect(first.frac).toBe(0);
    s.publish(draft);
    expect(n).toBe(2);
    expect(sameHordeSnap(s.snap(), draft)).toBe(true);
  });

  it('kênh Trảm tách riêng, gỡ được, reset về rỗng', () => {
    const s = createHordeStore();
    let a = 0;
    let b = 0;
    s.subscribe(() => a++);
    const off = s.subscribeTram(() => b++);
    s.setTram(5, 1, 5);
    s.setTram(5, 1, 5);
    expect([a, b]).toEqual([0, 1]);
    off();
    s.setTram(9, 2, 4);
    expect(b).toBe(1);
    s.reset();
    expect(s.tram()).toEqual({ n: 0, seq: 0, size: 0 });
  });
});
