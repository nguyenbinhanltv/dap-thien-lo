import { describe, expect, it } from 'vitest';
import { CAST_FADE_OUT, castClipOf, castHoldSec, makeStageClips, type ClipEnv } from './clipApi';
import { idleClipSeconds } from '../character/idleClips';
import type { Cue, StageEnt } from './replay';

function setup(path = 'kiem_tu') {
  const calls: string[] = [];
  const model = { playClip: (n: string, r?: number) => (calls.push(`clip:${n}:${r?.toFixed(1)}`), true), knockdown: () => calls.push('knockdown') };
  const ents = new Map<number, StageEnt>([
    [0, { idx: 0, alive: true, boss: false } as StageEnt],
    [1, { idx: 1, alive: true, boss: true } as StageEnt],
  ]);
  const env: ClipEnv = { pathOf: (i) => (i === 0 ? path : undefined), genderOf: () => 'm', isPlayer: (i) => i === 0, won: (w) => w === 'A', meIdx: () => 0, oppIdx: () => -1 };
  const api = makeStageClips(env);
  const ctx = { eng: { ents: { players: new Map([['me', { model }]]) } } as never, ent: (i: number) => ents.get(i), monId: (i: number) => (i === 0 ? 'me' : `i${i}`), combo: 0, ultIds: new Set(['skl_ult_x']) };
  return { calls, play: (c: Cue) => api.onCue(c, ctx) };
}

describe('StageClipApi', () => {
  it('không bao giờ chặn đường cũ (luôn false)', () => {
    const t = setup();
    expect(t.play({ k: 'end', winner: 'A' })).toBe(false);
  });
  it('vào sân (spawn) của mình → enter_arena; choáng của mình → stunned_loop co theo thời gian choáng; của quái thì không', () => {
    const t = setup();
    t.play({ k: 'spawn', idx: 0 });
    t.play({ k: 'spawn', idx: 1 });
    t.play({ k: 'stun', idx: 0, sec: 0.8 });
    t.play({ k: 'stun', idx: 1, sec: 2 });
    expect(t.calls).toEqual(['clip:enter_arena:undefined', 'clip:stunned_loop:2.0']);
    const f = setup('the_tu');
    f.play({ k: 'spawn', idx: 0 });
    expect(f.calls).toEqual([]); // chỉ kiếm tu có clip vào sân riêng
  });
  it('thắng → kt_win (kiếm tu) cho mình; hòa giờ (timeout) không', () => {
    const t = setup();
    t.play({ k: 'end', winner: 'A' });
    t.play({ k: 'end', winner: 'timeout' });
    t.play({ k: 'end', winner: 'B' });
    expect(t.calls).toEqual(['clip:pose_kt_win:undefined']); // Kiếm tu: pose kt_win (fallback victory)
  });
  it('tuyệt chiêu kiếm tu → kt_ult (pose), thể tu → ult_the; hướng pháp không', () => {
    const a = setup('kiem_tu');
    a.play({ k: 'cast', idx: 0, skill: 'skl_ult_x', target: 1 });
    expect(a.calls[0]).toMatch(/^clip:pose_kt_ult/);
    const b = setup('the_tu');
    b.play({ k: 'cast', idx: 0, skill: 'skl_ult_x', target: 1 });
    expect(b.calls[0]).toMatch(/^clip:ult_the/);
    const c = setup('dan_su');
    c.play({ k: 'cast', idx: 0, skill: 'skl_ult_x', target: 1 });
    expect(c.calls).toEqual([]);
  });
  it('Ải Chủ đánh nặng không kết liễu → knockdown; đòn nhẹ/kết liễu thì không', () => {
    const t = setup();
    t.play({ k: 'hit', src: 1, dst: 0, v: 5, crit: false, tier: 2, kill: false });
    t.play({ k: 'hit', src: 1, dst: 0, v: 5, crit: false, tier: 1, kill: false });
    t.play({ k: 'hit', src: 1, dst: 0, v: 5, crit: false, tier: 2, kill: true });
    expect(t.calls).toEqual(['knockdown']);
  });
});

describe('castHoldSec (#C61: nhát vung Biển Quái nhường đúng độ dài clip chiêu)', () => {
  it('bằng đúng clip + nhịp mà onCue phát, trừ phần mờ ra', () => {
    for (const [skill, ult] of [
      ['skl_kiem_khi_tram', false],
      ['skl_hoanh_kiem_pha_mach', false],
      ['skl_phi_kiem_truy_hon', false],
      ['skl_van_kiem_quy_tong', true],
    ] as const) {
      const ultIds = ult ? new Set([skill]) : new Set<string>();
      const cc = castClipOf(skill, 'kiem_tu', 'm', ult);
      expect(cc, skill).not.toBeNull();
      // onCue phát đúng clip đó
      const api = makeStageClips({ pathOf: () => 'kiem_tu', genderOf: () => 'm', isPlayer: (i) => i === 0, won: () => true, meIdx: () => 0, oppIdx: () => -1 });
      const calls: string[] = [];
      const model = { playClip: (n: string, r?: number) => (calls.push(`${n}:${r}`), true) };
      api.onCue({ k: 'cast', idx: 0, skill, target: 1 }, { eng: { ents: { players: new Map([['me', { model }]]) } } as never, ent: () => undefined, monId: () => 'me', combo: 0, ultIds } as never);
      expect(calls).toEqual([`${cc!.clip}:${cc!.rate}`]);
      const sec = castHoldSec(skill, 'kiem_tu', 'm', ult, true);
      expect(sec).toBeCloseTo(idleClipSeconds(cc!.clip, 'm', cc!.rate) - CAST_FADE_OUT, 6);
      expect(sec).toBeGreaterThan(0.1);
      expect(sec).toBeLessThan(ult ? 2.4 : 1.1); // ngắn hơn số đoán cũ: hết khoảng chết sau chiêu
    }
  });
  it('không có clip chiêu (Lâm Thồn, hướng pháp) → 0; tắt bộ kt → clip thay', () => {
    expect(castHoldSec('skl_kiem_khi_tram', 'tuyet_thuc', 'lt', false, true)).toBe(0);
    expect(castHoldSec('skl_kiem_khi_tram', 'dan_su', 'm', false, true)).toBe(0);
    const cc = castClipOf('skl_van_kiem_quy_tong', 'kiem_tu', 'm', true)!;
    if (cc.clip.startsWith('pose_kt_') && cc.fallback)
      expect(castHoldSec('skl_van_kiem_quy_tong', 'kiem_tu', 'm', true, false)).toBeCloseTo(idleClipSeconds(cc.fallback.clip, 'm', cc.fallback.rate) - CAST_FADE_OUT, 6);
  });
});
