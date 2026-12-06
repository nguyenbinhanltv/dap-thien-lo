import { describe, expect, it } from 'vitest';
import type { IdleEvent } from '@dtl/shared';
import { clipsOf } from './tripoV4';
import { IDLE_LT_ONLY_CLIPS, idleClipFor, idleClipNames, idleClipSeconds, idleClipTiming, idleCuesOfEvent, type IdleCueCtx } from './idleClips';

describe('idleClips', () => {
  it('mọi clip ánh xạ đều có ở cả hai giới, kèm hitAt cho clip đánh', () => {
    // nam/nữ có mọi clip trừ clip riêng của Lâm Thồn; thư viện lt có đủ mọi clip (kể cả clip riêng)
    for (const g of ['m', 'f'] as const) for (const c of idleClipNames().filter((x) => !IDLE_LT_ONLY_CLIPS.includes(x) && !x.startsWith('pose_'))) expect(clipsOf(g)[c], `${g}:${c}`).toBeTruthy();
    for (const c of idleClipNames().filter((x) => !x.startsWith('pose_'))) expect(clipsOf('lt')[c], `lt:${c}`).toBeTruthy();
    for (const c of IDLE_LT_ONLY_CLIPS) expect(clipsOf('lt')[c]!.hitAt, `lt:${c}`).toBeGreaterThan(0);
    for (const g of ['m', 'f'] as const)
      for (const c of ['attack', 'attack_2', 'attack_3', 'ult_kiem']) expect(clipsOf(g)[c]!.hitAt, `${g}:${c}`).toBeGreaterThan(0);
    expect(clipsOf('m').stunned_loop!.loop).toBe(true);
  });

  it('đòn thường: mọi hướng → attack*, vòng lặp theo chỉ số', () => {
    expect([0, 1, 2, 3].map((i) => idleClipFor({ t: 'basic', index: i }, 'kiem_tu').clip)).toEqual(['attack', 'attack_2', 'attack_3', 'attack']);
    expect([0, 1, 2, 4].map((i) => idleClipFor({ t: 'basic', index: i }, 'tuyet_thuc').clip)).toEqual(['attack', 'attack_2', 'attack_3', 'attack_2']);
  });

  it('không còn trả clip nhóm A đã gỡ (07/12)', () => {
    const gone = ['fist_1', 'fist_2', 'fist_3', 'ult_the', 'cast', 'cast_aoe', 'cast_buff', 'hit_heavy', 'jump', 'meditate', 'fly_idle'];
    for (const c of idleClipNames()) expect(gone, c).not.toContain(c);
    for (const g of ['m', 'lp', 'f', 'flp', 'lt', 'ltlp'] as const) for (const c of gone) expect(clipsOf(g)[c], `${g}:${c}`).toBeUndefined();
    expect(idleClipFor({ t: 'hurt', heavy: true }).clip).toBe('hit_light');
  });

  it('tuyệt chiêu, choáng, thắng, vào sân', () => {
    expect(idleClipFor({ t: 'skill', kind: 'damage', ult: true }, 'kiem_tu')).toMatchObject({ clip: 'pose_kt_ult', fallback: 'ult_kiem' });
    expect(idleClipFor({ t: 'skill', kind: 'damage' }, 'kiem_tu', 'skl_tran_kiem').clip).toBe('pose_kt_cast_phi_kiem');
    expect(idleClipFor({ t: 'skill', kind: 'damage' }, 'kiem_tu', 'skl_la').clip).toBe('attack_3'); // chiêu chưa có clip riêng: nhát chém (sân khấu không phát, castClipOf lọc)
    expect(idleClipTiming('pose_kt_ult', 'm', 0.5).rate).toBe(2.2); // số đo lấy từ dữ liệu pose
    expect(idleClipFor({ t: 'skill', kind: 'aoe', ult: true }, 'tuyet_thuc').clip).toBe('ult_co_chi');
    expect(idleClipFor({ t: 'stun' })).toEqual({ clip: 'stunned_loop', loop: true, then: null });
    expect(idleClipFor({ t: 'win' })).toMatchObject({ clip: 'pose_kt_win', fallback: 'victory' });
    expect(idleClipFor({ t: 'win' }, 'tuyet_thuc').clip).toBe('victory');
    expect(idleClipFor({ t: 'skill', kind: 'dash' }, 'kiem_tu')).toMatchObject({ clip: 'pose_kt_dodge', fallback: 'dodge' });
    expect(idleClipFor({ t: 'skill', kind: 'dash' }, 'tuyet_thuc').clip).toBe('dodge');
    expect(idleClipFor({ t: 'enter' }).clip).toBe('enter_arena');
    expect(idleClipFor({ t: 'skill', kind: 'shield' }).clip).toBe('attack_3');
    expect(idleClipFor({ t: 'basic', index: 0 }, 'moi_phai').clip).toBe('attack');
  });

  it('chiêu lõi/nhánh của Kiếm tu có clip kt_* riêng, mốc trúng lấy từ pose', () => {
    const want: Record<string, string> = {
      skl_kiem_khi_tram: 'pose_kt_cast_kiem_khi',
      skl_thien_kiem_vu: 'pose_kt_cast_aoe',
      skl_linh_khi_ho_the: 'pose_kt_buff_ho_the',
      skl_hoi_nguyen_thuat: 'pose_kt_heal',
      skl_loi_dinh_nhat_kiem: 'pose_kt_cast_loi',
      skl_ngu_kiem_tran: 'pose_kt_ngu_tran',
      skl_nghich_kiem_chuyen_phong: 'pose_kt_nghich_phong',
      skl_kiem_anh_bo: 'pose_kt_kiem_anh_bo',
      skl_thien_kiem_hoa_hinh: 'pose_kt_ult2',
      skl_phi_kiem_truy_hon: 'pose_kt_truy_hon',
      skl_phan_anh_kiem_anh: 'pose_kt_phan_anh',
      skl_kiem_dan_ban_menh: 'pose_kt_ban_menh',
    };
    for (const [skill, clip] of Object.entries(want)) {
      expect(idleClipFor({ t: 'skill', kind: 'damage' }, 'kiem_tu', skill).clip, skill).toBe(clip);
      expect(idleClipTiming(clip, 'm', 0.4).lead, clip).toBeGreaterThan(0);
      expect(idleClipSeconds(clip, 'm'), clip).toBeGreaterThan(0.5);
    }
    // chiêu lướt (kind dash) có clip riêng LUÔN có fallback `dodge` (model không thuộc bộ kt phát clip Tripo thay vì đứng yên)
    for (const skill of ['skl_nghich_kiem_chuyen_phong', 'skl_kiem_anh_bo']) {
      const plan = idleClipFor({ t: 'skill', kind: 'dash' }, 'kiem_tu', skill);
      expect(plan.clip, skill).toMatch(/^pose_kt_/);
      expect(plan.fallback, skill).toBe('dodge');
    }
    // dash không có clip riêng vẫn là né; hướng khác (Lâm Thồn) không dùng bảng kt
    expect(idleClipFor({ t: 'skill', kind: 'dash' }, 'kiem_tu', 'skl_la').clip).toBe('pose_kt_dodge');
    expect(idleClipFor({ t: 'skill', kind: 'aoe' }, 'tuyet_thuc', 'skl_thien_kiem_vu').clip).toBe('attack_3');
  });

  it('căn khung trúng: rate = hitAt / hitSec, kẹp [0,8; 2,2]', () => {
    const hit = clipsOf('m').attack_2!.hitAt!;
    const tm = idleClipTiming('attack_2', 'm', 0.26);
    expect(tm.rate).toBeCloseTo(Math.min(2.2, hit / 0.26), 5);
    expect(tm.lead).toBeCloseTo(hit / tm.rate, 5);
    expect(idleClipTiming('idle', 'm', 0.3)).toEqual({ rate: 1, lead: 0 });
    expect(idleClipSeconds('attack_2', 'm', 2)).toBeCloseTo(clipsOf('m').attack_2!.duration / 2, 5);
  });

  it('dịch nhật ký thành cue', () => {
    const ctx: IdleCueCtx = {
      skill: (id) => (id === 'a' ? { kind: 'aoe' } : undefined),
      school: (i) => (i === 0 ? 'tuyet_thuc' : undefined),
      team: (i) => (i === 0 ? 0 : 1),
    };
    const ev = (e: IdleEvent) => idleCuesOfEvent(e, ctx, [0]).map((c) => `${c.idx}:${c.cue.t}${'index' in c.cue ? c.cue.index : ''}${'ult' in c.cue && c.cue.ult ? '!' : ''}`);
    expect(ev({ t: 0, e: 'spawn', a: 0, s: 'x' })).toEqual(['0:enter']);
    expect(ev({ t: 0, e: 'spawn', a: 1, s: 'q' })).toEqual([]);
    expect(ev({ t: 3, e: 'cast', a: 0, s: 'basic', k: 'basic', n: 2 })).toEqual(['0:basic2']);
    expect(ev({ t: 3, e: 'hit', a: 0, b: 1, v: 5 })).toEqual(['1:hurt']);
    expect(ev({ t: 8, e: 'hit', a: 0, b: 1, v: 5, c: 1 })).toEqual(['1:hurt']);
    expect(ev({ t: 8, e: 'hit', a: 1, b: 0, v: 5, s: 'reflect' })).toEqual([]);
    expect(ev({ t: 9, e: 'cast', a: 0, s: 'a', k: 'skill' })).toEqual(['0:skill']);
    expect(ev({ t: 9, e: 'cast', a: 0, s: 'u', k: 'ult' })).toEqual(['0:skill!']);
    expect(ev({ t: 10, e: 'stun', b: 1, v: 20 })).toEqual(['1:stun']);
    expect(ev({ t: 11, e: 'death', a: 0, b: 1 })).toEqual(['1:death']);
    expect(ev({ t: 99, e: 'end', s: 'A' })).toEqual(['0:win']);
    expect(ev({ t: 99, e: 'end', s: 'B' })).toEqual([]);
  });
});
