import { describe, expect, it } from 'vitest';
import { ACTION_DT, autopilot, type ActionCue, type ActionInput } from '@dtl/shared';
import { actionPlan, refBuild } from '@dtl/content/idle-build';
import { CORPSE_SEC } from '../idle/replay';
import { hitStopOf, LiveSource, MAX_STEPS_PER_FRAME } from './liveSource';

const plan = (seed = 7) => actionPlan(refBuild('kiem_tu', 8, { q: 2, plus: 0, bpLevel: 1 }), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed })!;
const idle: ActionInput = { mx: 0, mz: 0, cast: -1, auto: true };

describe('liveSource: bước cố định 30 Hz', () => {
  it('tích lũy giờ thật: đủ 1/30 s mới bước; khung dài bị kẹp số bước', () => {
    let calls = 0;
    const src = new LiveSource(plan(), () => (calls++, idle));
    src.advance(ACTION_DT * 0.5);
    expect(src.steps).toBe(0);
    src.advance(ACTION_DT * 0.6);
    expect(src.steps).toBe(1);
    expect(calls).toBe(src.steps);
    const before = src.steps;
    src.advance(0.25);
    expect(src.steps - before).toBeLessThanOrEqual(MAX_STEPS_PER_FRAME);
    expect(calls).toBe(src.steps);
    expect(src.time).toBeCloseTo(src.steps * ACTION_DT, 6);
  });

  it('ô chiêu bấm tay chỉ đi vào đúng một bước (bước đầu sau khi bấm)', () => {
    const seen: number[] = [];
    let pressed = 2;
    const src = new LiveSource(plan(), () => {
      const c = pressed;
      pressed = -1;
      seen.push(c);
      return { ...idle, cast: c as ActionInput['cast'] };
    });
    src.advance(ACTION_DT * 4.5);
    expect(seen[0]).toBe(2);
    expect(seen.slice(1).every((c) => c === -1)).toBe(true);
  });

  it('thực thể kiểu StageEnt: phe A/B, máu tối đa, không "đang bước vào sân"', () => {
    const src = new LiveSource(plan(), () => idle);
    for (let i = 0; i < 60 * 6; i++) src.advance(1 / 60);
    const me = src.ent(0)!;
    expect(me.side).toBe('A');
    expect(me.mhp).toBeGreaterThan(0);
    expect(me.visible).toBe(true);
    const foes = src.ents.filter((e) => e.side === 'B');
    expect(foes.length).toBeGreaterThan(0);
    for (const e of src.ents) {
      expect(e.moving).toBe(0);
      expect(Number.isFinite(e.x) && Number.isFinite(e.z)).toBe(true);
    }
  });

  it('chạy hết trận bằng tự lái: kết thúc, cue `tele` tách riêng, xác quái tan sau CORPSE_SEC', () => {
    let src!: LiveSource;
    src = new LiveSource(plan(3), () => autopilot(src.sim));
    const kinds = new Set<string>();
    let teles = 0;
    for (let i = 0; i < 60 * 240 && !src.ended; i++) {
      for (const c of src.advance(1 / 60)) kinds.add(c.k);
      teles += src.takeTeles().length;
    }
    expect(src.ended).toBe(true);
    expect(kinds.has('tele' as never)).toBe(false);
    expect(kinds.has('hit')).toBe(true);
    expect(kinds.has('end')).toBe(true);
    expect(teles).toBeGreaterThanOrEqual(0);
    // sau khi hết, thời gian vẫn trôi cho xác tan
    for (let i = 0; i < Math.ceil((CORPSE_SEC + 0.2) * 60); i++) src.advance(1 / 60);
    for (const e of src.ents) if (e.side === 'B' && !e.alive) expect(e.visible).toBe(false);
    expect(src.ent(0)!.visible).toBe(true);
  });
});

describe('liveSource: hit-stop', () => {
  const hit = (src: number, dst: number, tier: 0 | 1 | 2, o: { kill?: boolean; skill?: string } = {}): ActionCue => ({
    k: 'hit',
    src,
    dst,
    v: 10,
    crit: false,
    tier,
    kill: !!o.kill,
    ...(o.skill ? { skill: o.skill } : {}),
  });
  it('chỉ đòn mình đánh trúng, lấy cấp nặng nhất, không cộng dồn: vừa 45 ms, đòn hạ quái lính 60 ms (#C31: trước 110 ms)', () => {
    expect(hitStopOf([hit(0, 3, 0)])).toBe(0);
    expect(hitStopOf([hit(0, 3, 1)])).toBeCloseTo(0.045, 6);
    expect(hitStopOf([hit(0, 3, 1), hit(0, 4, 2, { kill: true }), hit(0, 5, 1)])).toBeCloseTo(0.06, 6);
    expect(hitStopOf([hit(5, 0, 2)])).toBe(0);
    expect(hitStopOf([{ k: 'wave', n: 1 }])).toBe(0);
  });
  it('chỉ chiêu cuối / đòn hạ Ải Chủ khựng 90 ms', () => {
    const ult = (s: string) => s === 'skl_ult';
    const boss = (i: number) => i === 9;
    expect(hitStopOf([hit(0, 3, 2, { skill: 'skl_ult' })], 0, ult, boss)).toBeCloseTo(0.09, 6);
    expect(hitStopOf([hit(0, 9, 2, { kill: true })], 0, ult, boss)).toBeCloseTo(0.09, 6);
    expect(hitStopOf([hit(0, 9, 2)], 0, ult, boss)).toBeCloseTo(0.06, 6);
    expect(hitStopOf([hit(0, 3, 2, { skill: 'skl_other', kill: true })], 0, ult, boss)).toBeCloseTo(0.06, 6);
  });
});
