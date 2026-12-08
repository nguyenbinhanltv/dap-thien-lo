import { describe, expect, it } from 'vitest';
import type { IdleEvent } from '@dtl/shared';
import { clipsOf } from './tripoV4';
import { BASE_GUARD, BASE_IDLE, BASIC_HIT, SKILL_CLIP_BORROW, SKILL_CLIP_DEFAULT, ULT_CLIP } from './skillClips';
import { SKILL } from '@dtl/content';
import { idleClipFor, idleClipNames, idleClipSeconds, idleClipTiming, idleCuesOfEvent, type IdleCueCtx } from './idleClips';

const ALL = ['m', 'lp', 'f', 'flp', 'lt', 'ltlp'] as const;
/** Bốn clip đòn cũ và clip riêng cũ của Lâm Thồn đã gỡ 08/12: không thư viện nào còn, bảng không trả ra. */
const REMOVED = ['atk_old_1', 'atk_old_2', 'atk_old_3', 'ult_old', 'ult_co_chi'];

describe('idleClips', () => {
  it('mọi thư viện (Kiếm tu nam/nữ, Lâm Thồn) có cùng danh sách clip và mọi clip bảng ánh xạ trả ra, kèm hitAt cho clip đánh', () => {
    const ref = Object.keys(clipsOf('lp')).sort();
    for (const g of ALL) expect(Object.keys(clipsOf(g)).sort(), g).toEqual(ref);
    for (const g of ALL) for (const c of idleClipNames()) expect(clipsOf(g)[c], `${g}:${c}`).toBeTruthy();
    // đòn thường, chiêu, tuyệt chiêu: clip Tripo riêng Kiếm tu có khung trúng ở mọi thư viện (Lâm Thồn retarget từ rig nam lp)
    const hits = ['atk_1', 'atk_2', 'atk_3', ...Object.values(SKILL_CLIP_BORROW).filter((c) => c.startsWith('skill_')), ULT_CLIP];
    for (const g of ALL) for (const c of hits) expect(clipsOf(g)[c]?.hitAt, `${g}:${c}`).toBeGreaterThan(0);
    for (const g of ALL) {
      for (const c of [...REMOVED, 'idle', 'kt_idle']) expect(clipsOf(g)[c], `${g}:${c}`).toBeUndefined();
      expect(clipsOf(g)[BASE_IDLE], `${g}:${BASE_IDLE}`).toMatchObject({ loop: true, own: true });
      // mọi tên clip theo cấu trúc `<nhóm>_<tên>`
      for (const c of Object.keys(clipsOf(g))) expect(c, `${g}:${c}`).toMatch(/^(base|atk|move|skill|ult|react|cue)_[a-z0-9_]+$/);
    }
    for (const c of idleClipNames()) {
      expect(c, 'không còn clip pose IK').not.toMatch(/^pose_/);
      expect(REMOVED, c).not.toContain(c);
    }
    expect(clipsOf('m').react_stun!.loop).toBe(true);
  });

  it('đòn thường: atk_1..3 cho mọi hướng tu, vòng lặp theo chỉ số, không clip thay', () => {
    for (const school of ['kiem_tu', 'tuyet_thuc'])
      expect([0, 1, 2, 3, 4].map((i) => idleClipFor({ t: 'basic', index: i }, school))).toEqual(
        ['atk_1', 'atk_2', 'atk_3', 'atk_1', 'atk_2'].map((clip) => ({ clip, loop: false, then: 'base_guard' })),
      );
  });

  it('không còn trả clip nhóm A đã gỡ (07/12)', () => {
    const gone = ['fist_1', 'fist_2', 'fist_3', 'ult_the', 'cast', 'cast_aoe', 'cast_buff', 'hit_heavy', 'jump', 'meditate', 'fly_idle'];
    for (const c of idleClipNames()) expect(gone, c).not.toContain(c);
    for (const g of ALL) for (const c of gone) expect(clipsOf(g)[c], `${g}:${c}`).toBeUndefined();
    expect(idleClipFor({ t: 'hurt', heavy: true }).clip).toBe('react_hit');
  });

  it('tuyệt chiêu (mọi hướng tu ult_van_kiem), choáng, thắng, vào sân, đứng nghỉ', () => {
    expect(ULT_CLIP).toBe('ult_van_kiem');
    for (const school of ['kiem_tu', 'tuyet_thuc', 'moi_phai'])
      expect(idleClipFor({ t: 'skill', kind: 'aoe', ult: true }, school, 'skl_co_chi_tran_the')).toEqual({ clip: 'ult_van_kiem', loop: false, then: 'base_guard' });
    expect(idleClipFor({ t: 'stun' })).toEqual({ clip: 'react_stun', loop: true, then: null });
    expect(idleClipFor({ t: 'win' })).toEqual({ clip: 'cue_win', loop: false, then: 'base_guard' });
    expect(idleClipFor({ t: 'win' }, 'tuyet_thuc').clip).toBe('cue_win');
    expect(idleClipFor({ t: 'enter' }, 'tuyet_thuc')).toEqual({ clip: 'cue_enter', loop: false, then: 'base_guard' });
    expect(idleClipFor({ t: 'getUp' }).clip).toBe('react_getup');
    expect(idleClipFor({ t: 'knockdown' }).clip).toBe('react_knockdown');
    expect(idleClipFor({ t: 'death' })).toEqual({ clip: 'react_death', loop: false, then: null });
    expect(idleClipFor({ t: 'idle' }, 'tuyet_thuc')).toEqual({ clip: BASE_IDLE, loop: true, then: null });
    expect(idleClipFor({ t: 'ready' })).toEqual({ clip: BASE_GUARD, loop: true, then: null });
  });

  it('chiêu lướt: clip riêng trong bảng, không có dòng → move_dodge; chiêu khác theo bảng, chiêu lạ → SKILL_CLIP_DEFAULT', () => {
    for (const school of ['kiem_tu', 'tuyet_thuc']) {
      expect(idleClipFor({ t: 'skill', kind: 'dash' }, school, 'skl_kiem_anh_bo')).toEqual({ clip: 'skill_kiem_anh_bo', loop: false, then: 'base_guard' });
      expect(idleClipFor({ t: 'skill', kind: 'dash', skillId: 'skl_nghich_kiem_chuyen_phong' }, school)).toMatchObject({ clip: 'skill_nghich_kiem' });
      expect(idleClipFor({ t: 'skill', kind: 'dash' }, school, 'skl_phong_anh_bo')).toMatchObject({ clip: 'skill_kiem_anh_bo' });
      expect(idleClipFor({ t: 'skill', kind: 'dash' }, school)).toEqual({ clip: 'move_dodge', loop: false, then: 'base_guard' });
    }
    // clip riêng P1 + T2 + T3 (08/12); hai chiêu tư thế dùng lại clip P1; chiêu Tuyệt Thức Quyết (Lâm Thồn) dùng clip Kiếm tu gần nhất
    const own: Record<string, string> = {
      skl_kiem_khi_tram: 'skill_kiem_khi_tram',
      skl_thien_kiem_vu: 'skill_thien_kiem_vu',
      skl_phi_kiem_truy_hon: 'skill_phi_kiem_truy_hon',
      skl_hoanh_kiem_pha_mach: 'skill_hoanh_kiem',
      skl_loi_dinh_nhat_kiem: 'skill_loi_dinh',
      skl_tran_kiem_tram: 'skill_kiem_khi_tram',
      skl_tran_kiem_vu: 'skill_thien_kiem_vu',
      skl_linh_khi_ho_the: 'skill_ho_the',
      skl_hoi_nguyen_thuat: 'skill_hoi_nguyen',
      skl_kiem_vu_tam_diep: 'skill_tam_diep',
      skl_kiem_dan_ban_menh: 'skill_kiem_dan',
      skl_thuan_di_tram: 'skill_thuan_di',
      skl_thien_kiem_hoa_hinh: 'skill_hoa_hinh',
      skl_ngu_kiem_tran: 'skill_ngu_kiem_tran',
      skl_tran_kiem: 'skill_tran_kiem',
      skl_phan_anh_kiem_anh: 'skill_phan_anh',
      skl_mai_hoa_phong_an: 'skill_thuan_di',
      skl_ngung_than_an: 'skill_tran_kiem',
      skl_ho_phong_hoan_vu: 'skill_ngu_kiem_tran',
    };
    for (const [skill, clip] of Object.entries(own))
      for (const school of ['kiem_tu', 'tuyet_thuc'])
        expect(idleClipFor({ t: 'skill', kind: 'damage' }, school, skill), skill).toEqual({ clip, loop: false, then: 'base_guard' });
    expect(SKILL_CLIP_DEFAULT).toBe('atk_1');
    expect(idleClipFor({ t: 'skill', kind: 'damage' }, 'kiem_tu', 'skl_la')).toEqual({ clip: 'atk_1', loop: false, then: 'base_guard' });
    // bảng chỉ trỏ tới clip riêng Kiếm tu `skill_*` có ở MỌI thư viện; chỉ chiêu có thật, không tuyệt chiêu
    for (const [skill, clip] of Object.entries(SKILL_CLIP_BORROW)) {
      const def = SKILL.get(skill);
      expect(def, skill).toBeTruthy();
      expect(def!.ult, skill).toBeFalsy();
      expect(clip, skill).toMatch(/^skill_/);
      for (const g of ALL) expect(clipsOf(g)[clip], `${g}:${clip}`).toBeTruthy();
    }
    // mọi chiêu không phải tuyệt chiêu của Tuyệt Thức Quyết (Lâm Thồn) có dòng trong bảng
    for (const s of ['skl_mai_hoa_phong_an', 'skl_ngung_than_an', 'skl_ho_phong_hoan_vu', 'skl_phong_anh_bo']) expect(SKILL_CLIP_BORROW[s], s).toBeTruthy();
  });

  it('khung trúng đòn thường của clip cắt nhịp trùng hitAt của chuỗi skl_phi_kiem', () => {
    for (const h of SKILL.get('skl_phi_kiem')!.combo!.hits) expect(h.hitAt).toBe(BASIC_HIT);
  });

  it('căn khung trúng: rate = hitAt / hitSec, kẹp [0,8; 2,2]', () => {
    const hit = clipsOf('m').skill_loi_dinh!.hitAt!;
    const tm = idleClipTiming('skill_loi_dinh', 'm', 0.26);
    expect(tm.rate).toBeCloseTo(Math.min(2.2, hit / 0.26), 5);
    expect(tm.lead).toBeCloseTo(hit / tm.rate, 5);
    expect(idleClipTiming('base_guard', 'm', 0.3)).toEqual({ rate: 1, lead: 0 });
    expect(idleClipSeconds('skill_loi_dinh', 'm', 2)).toBeCloseTo(clipsOf('m').skill_loi_dinh!.duration / 2, 5);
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
