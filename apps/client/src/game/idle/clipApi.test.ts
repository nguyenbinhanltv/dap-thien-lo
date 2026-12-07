import { describe, expect, it } from 'vitest';
import { CAST_FADE_OUT, castClipOf, castHoldSec, makeStageClips, type ClipEnv } from './clipApi';
import { idleClipSeconds } from '../character/idleClips';
import type { Cue, StageEnt } from './replay';

function setup(path = 'kiem_tu', g: 'm' | 'f' | 'lt' = 'm', has: (n: string) => boolean = () => true) {
  const calls: string[] = [];
  const model = { playClip: (n: string, r?: number) => has(n) && (calls.push(`clip:${n}:${r?.toFixed(1)}`), true), knockdown: () => calls.push('knockdown') };
  const ents = new Map<number, StageEnt>([
    [0, { idx: 0, alive: true, boss: false } as StageEnt],
    [1, { idx: 1, alive: true, boss: true } as StageEnt],
  ]);
  const env: ClipEnv = { pathOf: (i) => (i === 0 ? path : undefined), genderOf: () => g, isPlayer: (i) => i === 0, won: (w) => w === 'A', meIdx: () => 0, oppIdx: () => -1 };
  const api = makeStageClips(env);
  const ctx = { eng: { ents: { players: new Map([['me', { model }]]) } } as never, ent: (i: number) => ents.get(i), monId: (i: number) => (i === 0 ? 'me' : `i${i}`), combo: 0, ultIds: new Set(['skl_ult_x']) };
  return { calls, play: (c: Cue) => api.onCue(c, ctx) };
}

describe('StageClipApi', () => {
  it('không bao giờ chặn đường cũ (luôn false)', () => {
    const t = setup();
    expect(t.play({ k: 'end', winner: 'A' })).toBe(false);
  });
  it('vào sân (spawn) của mình → kt_enter (nữ) / enter_arena; choáng của mình → stunned_loop co theo thời gian choáng; của quái thì không', () => {
    const t = setup('kiem_tu', 'm', (n) => !n.startsWith('kt_'));
    t.play({ k: 'spawn', idx: 0 });
    t.play({ k: 'spawn', idx: 1 });
    t.play({ k: 'stun', idx: 0, sec: 0.8 });
    t.play({ k: 'stun', idx: 1, sec: 2 });
    expect(t.calls).toEqual(['clip:enter_arena:undefined', 'clip:stunned_loop:2.0']);
    const nu = setup('kiem_tu', 'f');
    nu.play({ k: 'spawn', idx: 0 });
    expect(nu.calls).toEqual(['clip:kt_enter:undefined']);
    const f = setup('tuyet_thuc', 'lt');
    f.play({ k: 'spawn', idx: 0 });
    expect(f.calls).toEqual([]); // Lâm Thồn chưa phát vào sân (lỗi đã biết, để sau)
  });
  it('thắng → kt_win (nữ có clip riêng) / victory cho mình; hòa giờ (timeout) không', () => {
    const t = setup('kiem_tu', 'f');
    t.play({ k: 'end', winner: 'A' });
    t.play({ k: 'end', winner: 'timeout' });
    t.play({ k: 'end', winner: 'B' });
    expect(t.calls).toEqual(['clip:kt_win:undefined']);
    const m = setup('kiem_tu', 'm', (n) => !n.startsWith('kt_'));
    m.play({ k: 'end', winner: 'A' });
    expect(m.calls).toEqual(['clip:victory:undefined']);
  });
  it('tuyệt chiêu kiếm tu → ult_kiem; tuyệt chiêu Lâm Thồn chưa phát clip (lỗi đã biết)', () => {
    const a = setup('kiem_tu');
    a.play({ k: 'cast', idx: 0, skill: 'skl_ult_x', target: 1 });
    expect(a.calls[0]).toMatch(/^clip:ult_kiem:/);
    const b = setup('tuyet_thuc', 'lt');
    b.play({ k: 'cast', idx: 0, skill: 'skl_ult_x', target: 1 });
    expect(b.calls).toEqual([]);
  });
  it('chiêu thường của cả Kiếm tu lẫn Lâm Thồn phát clip mượn tạm; lướt → dodge', () => {
    const a = setup('kiem_tu');
    a.play({ k: 'cast', idx: 0, skill: 'skl_thien_kiem_hoa_hinh', target: 1 });
    a.play({ k: 'cast', idx: 0, skill: 'skl_kiem_anh_bo', target: 1 });
    expect(a.calls.map((c) => c.split(':')[1])).toEqual(['attack_3', 'dodge']);
    const b = setup('tuyet_thuc', 'lt');
    for (const skill of ['skl_kiem_khi_tram', 'skl_mai_hoa_phong_an', 'skl_ngung_than_an', 'skl_ho_phong_hoan_vu', 'skl_phong_anh_bo'])
      b.play({ k: 'cast', idx: 0, skill, target: 1 });
    expect(b.calls.map((c) => c.split(':')[1])).toEqual(['attack', 'attack', 'attack_2', 'attack_2', 'dodge']);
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
      const sec = castHoldSec(skill, 'kiem_tu', 'm', ult);
      expect(sec).toBeCloseTo(idleClipSeconds(cc!.clip, 'm', cc!.rate) - CAST_FADE_OUT, 6);
      expect(sec).toBeGreaterThan(0.1);
      expect(sec).toBeLessThan(ult ? 2.4 : 1.1); // ngắn hơn số đoán cũ: hết khoảng chết sau chiêu
    }
  });
  it('Lâm Thồn: chiêu thường có clip (mượn), tuyệt chiêu 0; mọi model có clip đã chọn', () => {
    expect(castHoldSec('skl_kiem_khi_tram', 'tuyet_thuc', 'ltlp', false)).toBeGreaterThan(0.1);
    expect(castHoldSec('skl_co_chi_tran_the', 'tuyet_thuc', 'ltlp', true)).toBe(0);
    for (const g of ['m', 'lp', 'f', 'flp'] as const) expect(castClipOf('skl_thien_kiem_hoa_hinh', 'kiem_tu', g, false), g).toMatchObject({ clip: 'attack_3' });
  });
});
