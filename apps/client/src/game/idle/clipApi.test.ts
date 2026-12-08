import { describe, expect, it } from 'vitest';
import { CAST_FADE_OUT, castClipOf, castHitSec, castHoldSec, makeStageClips, type ClipEnv } from './clipApi';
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
  it('vào sân (spawn) của mình → cue_enter (nam, nữ); choáng của mình → react_stun co theo thời gian choáng; của quái thì không', () => {
    const t = setup('kiem_tu', 'm');
    t.play({ k: 'spawn', idx: 0 });
    t.play({ k: 'spawn', idx: 1 });
    t.play({ k: 'stun', idx: 0, sec: 0.8 });
    t.play({ k: 'stun', idx: 1, sec: 2 });
    expect(t.calls).toEqual(['clip:cue_enter:undefined', 'clip:react_stun:2.0']);
    const nu = setup('kiem_tu', 'f');
    nu.play({ k: 'spawn', idx: 0 });
    expect(nu.calls).toEqual(['clip:cue_enter:undefined']);
    const f = setup('tuyet_thuc', 'lt');
    f.play({ k: 'spawn', idx: 0 });
    expect(f.calls).toEqual(['clip:cue_enter:undefined']); // Lâm Thồn cùng clip vào sân của Kiếm tu (08/12)
  });
  it('thắng → cue_win cho mình (nam, nữ); hòa giờ (timeout) không', () => {
    const t = setup('kiem_tu', 'f');
    t.play({ k: 'end', winner: 'A' });
    t.play({ k: 'end', winner: 'timeout' });
    t.play({ k: 'end', winner: 'B' });
    expect(t.calls).toEqual(['clip:cue_win:undefined']);
    const m = setup('kiem_tu', 'm');
    m.play({ k: 'end', winner: 'A' });
    expect(m.calls).toEqual(['clip:cue_win:undefined']);
  });
  it('tuyệt chiêu → ult_van_kiem cho mọi hướng tu (Lâm Thồn từ 08/12)', () => {
    const a = setup('kiem_tu');
    a.play({ k: 'cast', idx: 0, skill: 'skl_ult_x', target: 1 });
    expect(a.calls[0]).toMatch(/^clip:ult_van_kiem:/);
    const b = setup('tuyet_thuc', 'lt');
    b.play({ k: 'cast', idx: 0, skill: 'skl_ult_x', target: 1 });
    expect(b.calls[0]).toMatch(/^clip:ult_van_kiem:/);
  });
  it('chiêu thường: clip riêng Kiếm tu (cả hai chiêu lướt, T2); chiêu Lâm Thồn → clip Kiếm tu gần nhất (Phong Ảnh Bộ → skill_kiem_anh_bo)', () => {
    const a = setup('kiem_tu');
    a.play({ k: 'cast', idx: 0, skill: 'skl_thien_kiem_hoa_hinh', target: 1 });
    a.play({ k: 'cast', idx: 0, skill: 'skl_kiem_anh_bo', target: 1 });
    expect(a.calls.map((c) => c.split(':')[1])).toEqual(['skill_hoa_hinh', 'skill_kiem_anh_bo']);
    const b = setup('tuyet_thuc', 'lt');
    for (const skill of ['skl_kiem_khi_tram', 'skl_mai_hoa_phong_an', 'skl_ngung_than_an', 'skl_ho_phong_hoan_vu', 'skl_phong_anh_bo'])
      b.play({ k: 'cast', idx: 0, skill, target: 1 });
    expect(b.calls.map((c) => c.split(':')[1])).toEqual(['skill_kiem_khi_tram', 'skill_thuan_di', 'skill_tran_kiem', 'skill_ngu_kiem_tran', 'skill_kiem_anh_bo']);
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
  it('Lâm Thồn: chiêu thường và tuyệt chiêu có clip (cùng clip Kiếm tu); mọi model Kiếm tu có clip riêng đã chọn', () => {
    expect(castHoldSec('skl_kiem_khi_tram', 'tuyet_thuc', 'ltlp', false)).toBeGreaterThan(0.1);
    expect(castHoldSec('skl_co_chi_tran_the', 'tuyet_thuc', 'ltlp', true)).toBeCloseTo(idleClipSeconds('ult_van_kiem', 'ltlp', castClipOf('skl_co_chi_tran_the', 'tuyet_thuc', 'ltlp', true)!.rate) - CAST_FADE_OUT, 6);
    for (const g of ['m', 'lp', 'f', 'flp'] as const) expect(castClipOf('skl_thien_kiem_hoa_hinh', 'kiem_tu', g, false), g).toMatchObject({ clip: 'skill_hoa_hinh' });
  });
});

describe('G-nhịp: clip Tripo riêng P1 + T2 phát ở nhịp ~1 (khung trúng clip = khung trúng mô phỏng)', () => {
  const P1: Array<[string, string, boolean]> = [
    ['skl_kiem_khi_tram', 'skill_kiem_khi_tram', false],
    ['skl_thien_kiem_vu', 'skill_thien_kiem_vu', false],
    ['skl_phi_kiem_truy_hon', 'skill_phi_kiem_truy_hon', false],
    ['skl_hoanh_kiem_pha_mach', 'skill_hoanh_kiem', false],
    ['skl_loi_dinh_nhat_kiem', 'skill_loi_dinh', false],
    ['skl_tran_kiem_tram', 'skill_kiem_khi_tram', false],
    ['skl_tran_kiem_vu', 'skill_thien_kiem_vu', false],
    ['skl_van_kiem_quy_tong', 'ult_van_kiem', true],
    // T2 (08/12)
    ['skl_linh_khi_ho_the', 'skill_ho_the', false],
    ['skl_hoi_nguyen_thuat', 'skill_hoi_nguyen', false],
    ['skl_kiem_vu_tam_diep', 'skill_tam_diep', false],
    ['skl_kiem_dan_ban_menh', 'skill_kiem_dan', false],
    ['skl_thuan_di_tram', 'skill_thuan_di', false],
    ['skl_thien_kiem_hoa_hinh', 'skill_hoa_hinh', false],
    ['skl_ngu_kiem_tran', 'skill_ngu_kiem_tran', false],
    ['skl_tran_kiem', 'skill_tran_kiem', false],
    ['skl_kiem_anh_bo', 'skill_kiem_anh_bo', false],
    ['skl_nghich_kiem_chuyen_phong', 'skill_nghich_kiem', false],
  ];
  it('mọi model (Kiếm tu nam/nữ, Lâm Thồn): clip riêng, rate = 1,00 ± 0,05 (Lâm Thồn hi ± 0,15: khung trúng đo trên rig lệch một khung)', () => {
    for (const g of ['m', 'lp', 'f', 'flp', 'lt', 'ltlp'] as const)
      for (const [skill, clip, ult] of P1) {
        const cc = castClipOf(skill, g === 'lt' || g === 'ltlp' ? 'tuyet_thuc' : 'kiem_tu', g, ult);
        expect(cc, `${g}:${skill}`).toEqual({ clip, rate: cc!.rate });
        expect(Math.abs(cc!.rate - 1), `${g}:${skill} rate ${cc!.rate}`).toBeLessThanOrEqual(g === 'lt' ? 0.17 : 0.05);
      }
  });
  it('khung trúng lấy từ mô phỏng: Lôi Đình Nhất Kiếm (cast 1,5) trúng ở 1,5 s, chiêu khác ở hitAt', () => {
    expect(castHitSec('skl_loi_dinh_nhat_kiem')).toBe(1.5);
    expect(castHitSec('skl_kiem_khi_tram')).toBe(0.28);
    expect(castHitSec('skl_van_kiem_quy_tong')).toBe(0.75);
  });
  it('chiêu Tuyệt Thức Quyết (Lâm Thồn) → clip Kiếm tu gần nhất, nhịp căn khung trúng trong [0,8; 1,4]', () => {
    const LT: Array<[string, string, boolean]> = [
      ['skl_mai_hoa_phong_an', 'skill_thuan_di', false],
      ['skl_ngung_than_an', 'skill_tran_kiem', false],
      ['skl_ho_phong_hoan_vu', 'skill_ngu_kiem_tran', false],
      ['skl_phong_anh_bo', 'skill_kiem_anh_bo', false],
      ['skl_co_chi_tran_the', 'ult_van_kiem', true],
    ];
    for (const g of ['lt', 'ltlp'] as const)
      for (const [skill, clip, ult] of LT) {
        const cc = castClipOf(skill, 'tuyet_thuc', g, ult);
        expect(cc, `${g}:${skill}`).toMatchObject({ clip });
        expect(cc!.rate, `${g}:${skill}`).toBeGreaterThanOrEqual(0.8);
        expect(cc!.rate, `${g}:${skill}`).toBeLessThanOrEqual(1.4);
      }
  });
});
