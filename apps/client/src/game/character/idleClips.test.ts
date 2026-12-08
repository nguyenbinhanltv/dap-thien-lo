import { describe, expect, it } from 'vitest';
import type { IdleEvent } from '@dtl/shared';
import { clipsOf } from './tripoV4';
import { BASE_GUARD, BASE_IDLE, BASIC_FALLBACK, BASIC_HIT, BORROW_FALLBACK, SKILL_CLIP_BORROW, ULT_CLIP, ULT_FALLBACK } from './skillClips';
import { SKILL } from '@dtl/content';
import { IDLE_KT_CLIPS, IDLE_LT_ONLY_CLIPS, IDLE_RESERVED_CLIPS, idleClipFor, idleClipNames, idleClipSeconds, idleClipTiming, idleCuesOfEvent, type IdleCueCtx } from './idleClips';

describe('idleClips', () => {
  it('mọi clip ánh xạ đều có ở cả hai giới, kèm hitAt cho clip đánh', () => {
    // nam/nữ có mọi clip chung (trừ clip riêng của Lâm Thồn); Lâm Thồn có mọi clip chung + clip riêng; clip dành chỗ (`base_idle`) luôn có fallback
    const common = idleClipNames().filter((x) => !IDLE_LT_ONLY_CLIPS.includes(x) && !IDLE_RESERVED_CLIPS.includes(x) && !IDLE_KT_CLIPS.includes(x));
    for (const g of ['m', 'lp', 'f', 'flp', 'lt', 'ltlp'] as const) for (const c of common) expect(clipsOf(g)[c], `${g}:${c}`).toBeTruthy();
    // clip Tripo riêng Kiếm tu (08/12): có ở cả bốn model Kiếm tu kèm khung trúng; Lâm Thồn không có (lùi clip chung)
    expect(IDLE_KT_CLIPS.length).toBe(9);
    for (const g of ['m', 'lp', 'f', 'flp'] as const) for (const c of IDLE_KT_CLIPS) expect(clipsOf(g)[c]?.hitAt, `${g}:${c}`).toBeGreaterThan(0);
    for (const g of ['lt', 'ltlp'] as const) for (const c of IDLE_KT_CLIPS) expect(clipsOf(g)[c], `${g}:${c}`).toBeUndefined();
    // 08/12: bỏ `idle`/`kt_idle`; `base_idle` dành chỗ, chưa thư viện nào có (trạng thái nghỉ phát `base_guard`)
    for (const g of ['m', 'lp', 'f', 'flp', 'lt', 'ltlp'] as const) {
      for (const c of IDLE_RESERVED_CLIPS) expect(clipsOf(g)[c], `${g}:${c}`).toBeUndefined();
      for (const c of ['idle', 'kt_idle']) expect(clipsOf(g)[c], `${g}:${c}`).toBeUndefined();
      // mọi tên clip theo cấu trúc `<nhóm>_<tên>`
      for (const c of Object.keys(clipsOf(g))) expect(c, `${g}:${c}`).toMatch(/^(base|atk|move|skill|ult|react|cue)_[a-z0-9_]+$/);
    }
    for (const c of idleClipNames()) expect(c, 'không còn clip pose IK').not.toMatch(/^pose_/);
    for (const c of IDLE_LT_ONLY_CLIPS) expect(clipsOf('lt')[c]!.hitAt, `lt:${c}`).toBeGreaterThan(0);
    for (const g of ['m', 'f'] as const)
      for (const c of ['atk_old_1', 'atk_old_2', 'atk_old_3', 'ult_old']) expect(clipsOf(g)[c]!.hitAt, `${g}:${c}`).toBeGreaterThan(0);
    expect(clipsOf('m').react_stun!.loop).toBe(true);
  });

  it('đòn thường: atk_1..3 (model thiếu thì atk_old_*), vòng lặp theo chỉ số', () => {
    expect([0, 1, 2, 3].map((i) => idleClipFor({ t: 'basic', index: i }, 'kiem_tu').clip)).toEqual(['atk_1', 'atk_2', 'atk_3', 'atk_1']);
    expect([0, 1, 2, 4].map((i) => idleClipFor({ t: 'basic', index: i }, 'tuyet_thuc').fallback)).toEqual(['atk_old_1', 'atk_old_2', 'atk_old_3', 'atk_old_2']);
    expect(BASIC_FALLBACK).toEqual({ atk_1: 'atk_old_1', atk_2: 'atk_old_2', atk_3: 'atk_old_3' });
  });

  it('không còn trả clip nhóm A đã gỡ (07/12)', () => {
    const gone = ['fist_1', 'fist_2', 'fist_3', 'ult_the', 'cast', 'cast_aoe', 'cast_buff', 'hit_heavy', 'jump', 'meditate', 'fly_idle'];
    for (const c of idleClipNames()) expect(gone, c).not.toContain(c);
    for (const g of ['m', 'lp', 'f', 'flp', 'lt', 'ltlp'] as const) for (const c of gone) expect(clipsOf(g)[c], `${g}:${c}`).toBeUndefined();
    expect(idleClipFor({ t: 'hurt', heavy: true }).clip).toBe('react_hit');
  });

  it('tuyệt chiêu, choáng, thắng, vào sân, đứng nghỉ', () => {
    expect(ULT_CLIP.kiem_tu).toBe('ult_van_kiem');
    expect(idleClipFor({ t: 'skill', kind: 'damage', ult: true }, 'kiem_tu')).toEqual({ clip: 'ult_van_kiem', loop: false, then: 'base_guard', fallback: ULT_FALLBACK });
    expect(idleClipFor({ t: 'skill', kind: 'aoe', ult: true }, 'tuyet_thuc').fallback).toBeUndefined();
    expect(idleClipFor({ t: 'skill', kind: 'aoe', ult: true }, 'tuyet_thuc').clip).toBe('ult_co_chi');
    expect(idleClipFor({ t: 'stun' })).toEqual({ clip: 'react_stun', loop: true, then: null });
    // clip riêng và clip chung cùng vai mang cùng tên (08/12): không còn fallback cho thắng/vào sân
    expect(idleClipFor({ t: 'win' })).toEqual({ clip: 'cue_win', loop: false, then: 'base_guard' });
    expect(idleClipFor({ t: 'win' }, 'tuyet_thuc').clip).toBe('cue_win');
    expect(idleClipFor({ t: 'enter' })).toEqual({ clip: 'cue_enter', loop: false, then: 'base_guard' });
    expect(idleClipFor({ t: 'getUp' }).clip).toBe('react_getup');
    expect(idleClipFor({ t: 'knockdown' }).clip).toBe('react_knockdown');
    expect(idleClipFor({ t: 'death' })).toEqual({ clip: 'react_death', loop: false, then: null });
    expect(idleClipFor({ t: 'idle' })).toEqual({ clip: BASE_IDLE, loop: true, then: null, fallback: BASE_GUARD });
    expect(idleClipFor({ t: 'ready' })).toEqual({ clip: BASE_GUARD, loop: true, then: null });
    expect(idleClipFor({ t: 'basic', index: 0 }, 'moi_phai')).toMatchObject({ clip: 'atk_1', fallback: 'atk_old_1' });
  });

  it('chiêu lướt → move_dodge; chiêu khác mượn tạm clip đòn theo bảng, lùi về atk_old_1', () => {
    for (const school of ['kiem_tu', 'tuyet_thuc'])
      for (const skill of ['skl_kiem_anh_bo', 'skl_nghich_kiem_chuyen_phong', 'skl_phong_anh_bo', undefined])
        expect(idleClipFor({ t: 'skill', kind: 'dash' }, school, skill), String(skill)).toEqual({ clip: 'move_dodge', loop: false, then: 'base_guard' });
    expect(idleClipFor({ t: 'skill', kind: 'damage' }, 'kiem_tu', 'skl_thuan_di_tram')).toMatchObject({ clip: 'move_dodge', fallback: 'atk_old_1' });
    expect(idleClipFor({ t: 'skill', kind: 'aoe' }, 'kiem_tu', 'skl_thien_kiem_hoa_hinh')).toMatchObject({ clip: 'atk_old_3', fallback: 'atk_old_1' });
    // clip riêng P1 (08/12): năm chiêu + hai chiêu tư thế dùng lại; model thiếu (Lâm Thồn) lùi `atk_old_1`
    const own: Record<string, string> = {
      skl_kiem_khi_tram: 'skill_kiem_khi_tram',
      skl_thien_kiem_vu: 'skill_thien_kiem_vu',
      skl_phi_kiem_truy_hon: 'skill_phi_kiem_truy_hon',
      skl_hoanh_kiem_pha_mach: 'skill_hoanh_kiem',
      skl_loi_dinh_nhat_kiem: 'skill_loi_dinh',
      skl_tran_kiem_tram: 'skill_kiem_khi_tram',
      skl_tran_kiem_vu: 'skill_thien_kiem_vu',
    };
    for (const [skill, clip] of Object.entries(own))
      for (const school of ['kiem_tu', 'tuyet_thuc'])
        expect(idleClipFor({ t: 'skill', kind: 'damage' }, school, skill), skill).toMatchObject({ clip, fallback: BORROW_FALLBACK });
    // chiêu lạ / chiêu mượn đúng `atk_old_1`: không cần clip thay
    expect(idleClipFor({ t: 'skill', kind: 'damage' }, 'kiem_tu', 'skl_la')).toEqual({ clip: 'atk_old_1', loop: false, then: 'base_guard' });
    expect(idleClipFor({ t: 'skill', kind: 'damage' }, 'kiem_tu', 'skl_tran_kiem').fallback).toBeUndefined();
    // bảng chỉ trỏ tới clip chung có ở mọi model hoặc clip riêng Kiếm tu `skill_*` (bốn model Kiếm tu); chỉ chiêu có thật, không tuyệt chiêu, không kind dash
    for (const [skill, clip] of Object.entries(SKILL_CLIP_BORROW)) {
      const def = SKILL.get(skill);
      expect(def, skill).toBeTruthy();
      expect(def!.ult, skill).toBeFalsy();
      expect(def!.kind, skill).not.toBe('dash');
      const models = clip.startsWith('skill_') ? (['m', 'lp', 'f', 'flp'] as const) : (['m', 'lp', 'f', 'flp', 'lt', 'ltlp'] as const);
      for (const g of models) expect(clipsOf(g)[clip], `${g}:${clip}`).toBeTruthy();
    }
  });

  it('khung trúng đòn thường của clip cắt nhịp trùng hitAt của chuỗi skl_phi_kiem', () => {
    for (const h of SKILL.get('skl_phi_kiem')!.combo!.hits) expect(h.hitAt).toBe(BASIC_HIT);
  });

  it('căn khung trúng: rate = hitAt / hitSec, kẹp [0,8; 2,2]', () => {
    const hit = clipsOf('m').atk_old_2!.hitAt!;
    const tm = idleClipTiming('atk_old_2', 'm', 0.26);
    expect(tm.rate).toBeCloseTo(Math.min(2.2, hit / 0.26), 5);
    expect(tm.lead).toBeCloseTo(hit / tm.rate, 5);
    expect(idleClipTiming('base_guard', 'm', 0.3)).toEqual({ rate: 1, lead: 0 });
    expect(idleClipSeconds('atk_old_2', 'm', 2)).toBeCloseTo(clipsOf('m').atk_old_2!.duration / 2, 5);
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
