// Ánh xạ sự kiện trận idle (nhật ký `IdleEvent` của `simulateBattle`) → clip nhân vật v4. Thuần dữ liệu (không three, không DOM) để sân khấu
// phát trận (P3-scene) và trang xem clip dùng chung. SSOT bảng ánh xạ: docs/handbook/chr-v4.md mục "Clip chiến đấu idle".
//
// Quy ước: mọi tên clip có ở CẢ HAI giới (thư viện `anim_tripo_v4_nam|nu`); số đo (duration, hitAt) lấy theo giới qua `clipsOf(g)`.
// Nam không có clip `knockdown` gốc nên pipeline retarget clip nữ (`chr-v4-clips.json: retargetFrom`), vẫn dùng tên `knockdown`.
import type { IdleEvent, IdleSkillKind } from '@dtl/shared';
import { POSE } from '@dtl/content';
import { clipsOf, type V4Key } from './tripoV4';

/** Môn phái quyết định giọng đòn (id trong `paths.json`). Môn khác rơi về giọng kiếm tu. */
export type IdleSchool = 'kiem_tu' | 'the_tu' | (string & {});

/** Tình huống cần một clip. */
export type IdleCue =
  | { t: 'enter' }
  | { t: 'idle' }
  | { t: 'ready' }
  | { t: 'basic'; index: number }
  | { t: 'skill'; kind: IdleSkillKind; ult?: boolean; skillId?: string }
  | { t: 'hurt'; heavy?: boolean }
  | { t: 'stun' }
  | { t: 'knockdown' }
  | { t: 'getUp' }
  | { t: 'death' }
  | { t: 'win' };

export interface IdleClipPlan {
  /** Tên clip trong thư viện `anim_tripo_v4_<giới>`. */
  clip: string;
  /** Clip lặp (giữ cho tới khi có cue khác), ngược lại phát một lần rồi quay về `then`. */
  loop: boolean;
  /** Clip nền sau khi clip một lần chạy xong (thường `idle_combat`); `null` = giữ khung cuối (chết, ngã) hoặc đã lặp. */
  then: string | null;
  /** Clip thay khi nhân vật không có `clip` (vd. nữ chưa có bộ kt_*): `playClip` trả false thì thử clip này. */
  fallback?: string;
}

/** Tên clip trong thư viện của pose kt_* (clip nướng từ `packages/content/data/poses/kt_*.json`, xem `poseClipName`). */
const kt = (id: string) => `pose_${id}`;

/**
 * Bảng clip riêng theo `skillId` của Kiếm tu (kế hoạch animation Tu Tiên, 2.4), ưu tiên hơn ánh xạ chung theo `kind`. Tương thích ngược: chiêu không có trong bảng dùng
 * ánh xạ cũ. Clip kt_* chỉ có ở Kiếm tu nam (chưa có ở nữ/Lâm Thồn) nên mỗi mục kèm `fallback` clip Tripo cũ hoặc undefined (giữ động tác IK cũ).
 */
const KT_BY_SKILL: Readonly<Record<string, { clip: string; fallback?: string }>> = {
  // phi kiếm: kiếm rời tay bay đi
  skl_phi_kiem_truy_hon: { clip: kt('kt_truy_hon') },
  skl_phan_anh_kiem_anh: { clip: kt('kt_phan_anh') },
  skl_tran_kiem: { clip: kt('kt_cast_phi_kiem') },
  skl_tran_kiem_tram: { clip: kt('kt_cast_phi_kiem') },
  // chém dọc / quét ngang bằng hai tay
  skl_kiem_khi_tram: { clip: kt('kt_cast_kiem_khi') },
  skl_hoanh_kiem_pha_mach: { clip: kt('kt_cast_kiem_khi') },
  skl_kiem_vu_tam_diep: { clip: kt('kt_cast_kiem_khi') },
  skl_thuan_di_tram: { clip: kt('kt_kiem_anh_bo') },
  // diện rộng: ngửa tay lên trời, hạ tay kiếm mưa
  skl_thien_kiem_vu: { clip: kt('kt_cast_aoe') },
  skl_tran_kiem_vu: { clip: kt('kt_cast_aoe') },
  skl_thien_kiem_hoa_hinh: { clip: kt('kt_ult2') },
  skl_kiem_dan_ban_menh: { clip: kt('kt_ban_menh') },
  // sét, hộ thể, hồi, trận, bộ pháp
  skl_loi_dinh_nhat_kiem: { clip: kt('kt_cast_loi') },
  skl_linh_khi_ho_the: { clip: kt('kt_buff_ho_the') },
  skl_hoi_nguyen_thuat: { clip: kt('kt_heal') },
  skl_ngu_kiem_tran: { clip: kt('kt_ngu_tran') },
  skl_nghich_kiem_chuyen_phong: { clip: kt('kt_nghich_phong') },
  skl_kiem_anh_bo: { clip: kt('kt_kiem_anh_bo') },
};
/** Clip tuyệt chiêu của Kiếm tu (kt_ult, fallback `ult_kiem`). */
const KT_ULT = { clip: kt('kt_ult'), fallback: 'ult_kiem' } as const;
/** Né (chiêu lướt) và thắng của Kiếm tu: pose kt_*, fallback clip Tripo cũ. */
const KT_DODGE = { clip: kt('kt_dodge'), fallback: 'dodge' } as const;
const KT_WIN = { clip: kt('kt_win'), fallback: 'victory' } as const;

/** Ba đòn thường theo môn phái; vòng lặp theo chỉ số đòn. */
const BASIC: Record<string, readonly [string, string, string]> = {
  kiem_tu: ['attack', 'attack_2', 'attack_3'],
  the_tu: ['fist_1', 'fist_2', 'fist_3'],
};

/** Chiêu chủ động: (môn phái, kind) → clip; `ult` đứng riêng. */
const SKILL_BY_KIND: Record<string, Partial<Record<IdleSkillKind, string>>> = {
  kiem_tu: { damage: 'cast', line: 'attack_3', aoe: 'cast_aoe', dash: 'dodge', taunt: 'cast_buff', guard: 'cast_buff', shield: 'cast_buff', heal: 'cast_buff', hot: 'cast_buff' },
  the_tu: { damage: 'fist_3', line: 'fist_2', aoe: 'cast_aoe', dash: 'dodge', taunt: 'cast_buff', guard: 'cast_buff', shield: 'cast_buff', heal: 'cast_buff', hot: 'cast_buff' },
};
const ULT: Record<string, string> = { kiem_tu: 'ult_kiem', the_tu: 'ult_the', tuyet_thuc: 'ult_co_chi' };
const SKILL_FALLBACK = 'cast';

/** Cue → clip. Mọi cue đều ra một clip có thật (kiểm bằng test với `tripoV4Clips.json`). */
export function idleClipFor(cue: IdleCue, school: IdleSchool = 'kiem_tu', skillId?: string): IdleClipPlan {
  const once = (clip: string, then: string | null = 'idle_combat', fallback?: string): IdleClipPlan => ({ clip, loop: false, then, ...(fallback ? { fallback } : {}) });
  switch (cue.t) {
    case 'enter':
      return once('enter_arena');
    case 'idle':
      return { clip: 'idle', loop: true, then: null };
    case 'ready':
      return { clip: 'idle_combat', loop: true, then: null };
    case 'basic': {
      const set = BASIC[school] ?? BASIC.kiem_tu!;
      return once(set[((cue.index % 3) + 3) % 3]!);
    }
    case 'skill':
      if (school === 'kiem_tu') {
        if (cue.ult) return once(KT_ULT.clip, 'idle_combat', KT_ULT.fallback);
        const sid = skillId ?? cue.skillId;
        const own = sid ? KT_BY_SKILL[sid] : undefined;
        if (!own && cue.kind === 'dash') return once(KT_DODGE.clip, 'idle_combat', KT_DODGE.fallback);
        // chiêu lướt có clip riêng vẫn lùi về clip `dodge` của Tripo khi model không có bộ kt (nữ, Lâm Thồn, `?animx=0`): trước PR này chúng đi nhánh dash → kt_dodge/dodge
        if (own) return once(own.clip, 'idle_combat', own.fallback ?? (cue.kind === 'dash' ? KT_DODGE.fallback : undefined));
      }
      if (cue.ult) return once(ULT[school] ?? ULT.kiem_tu!);
      return once((SKILL_BY_KIND[school] ?? SKILL_BY_KIND.kiem_tu!)[cue.kind] ?? SKILL_FALLBACK);
    case 'hurt':
      return once(cue.heavy ? 'hit_heavy' : 'hit_light');
    case 'stun':
      return { clip: 'stunned_loop', loop: true, then: null };
    case 'knockdown':
      return once('knockdown', null); // nằm đó cho tới khi `getUp`
    case 'getUp':
      return once('get_up');
    case 'death':
      return once('death', null);
    case 'win':
      return school === 'kiem_tu' ? once(KT_WIN.clip, 'idle_combat', KT_WIN.fallback) : once('victory', 'idle_combat');
  }
}

/** Clip chỉ có trong thư viện riêng của Lâm Thồn (`lt`), không có ở nam/nữ (ult của hướng Tuyệt Thức Kiếm Tu). */
export const IDLE_LT_ONLY_CLIPS: readonly string[] = [ULT.tuyet_thuc!];

/** Mọi tên clip mà bảng ánh xạ có thể trả ra (để test/nạp trước). */
export function idleClipNames(): string[] {
  const out = new Set<string>(['enter_arena', 'idle', 'idle_combat', 'hit_light', 'hit_heavy', 'stunned_loop', 'knockdown', 'get_up', 'death', 'victory', SKILL_FALLBACK]);
  for (const v of Object.values(BASIC)) v.forEach((c) => out.add(c));
  for (const v of Object.values(SKILL_BY_KIND)) Object.values(v).forEach((c) => out.add(c!));
  Object.values(ULT).forEach((c) => out.add(c));
  out.add(KT_ULT.clip);
  out.add(KT_DODGE.clip);
  out.add(KT_WIN.clip);
  for (const v of Object.values(KT_BY_SKILL)) out.add(v.clip);
  return [...out];
}

export interface ClipTiming {
  /** Tốc độ phát (1 = nhịp gốc). */
  rate: number;
  /** Số giây (đồng hồ trận) clip phải chạy trước sự kiện `hit` để khung trúng rơi đúng lúc sự kiện. */
  lead: number;
}

const RATE_MIN = 0.8;
const RATE_MAX = 2.2;

/**
 * Căn khung trúng (`hitAt` đo từ FK) của clip vào thời điểm trúng `hitSec` giây kể từ lúc ra đòn (`IdleSkill.hitAt`/`IdleBasicHit.hitAt`): đổi
 * nhịp phát để `hitAt / rate = hitSec` (kẹp [0,8; 2,2]); `lead` là thời gian clip chạy trước khung trúng. Clip không có `hitAt` (hiệu ứng nền)
 * thì phát nhịp gốc, `lead = 0`.
 */
export function idleClipTiming(clip: string, g: V4Key, hitSec: number): ClipTiming {
  const hit = clipMeta(clip, g)?.hitAt;
  if (hit === undefined || hitSec <= 0) return { rate: 1, lead: 0 };
  const rate = Math.min(RATE_MAX, Math.max(RATE_MIN, hit / hitSec));
  return { rate, lead: hit / rate };
}

/** Thời lượng clip (giây đồng hồ trận) ở nhịp `rate`. */
export const idleClipSeconds = (clip: string, g: V4Key, rate = 1): number => (clipMeta(clip, g)?.duration ?? 0) / rate;

/** Số đo clip: thư viện Tripo theo giới (`tripoV4Clips.json`), hoặc pose kt_* (`pose_<id>`: thời lượng + `hit[0]` của dữ liệu pose). */
function clipMeta(clip: string, g: V4Key): { duration: number; hitAt?: number } | undefined {
  if (clip.startsWith('pose_')) {
    const d = POSE.get(clip.slice(5));
    return d ? { duration: d.duration, ...(d.hit ? { hitAt: d.hit[0] } : {}) } : undefined;
  }
  return clipsOf(g)[clip];
}

export interface IdleCueCtx {
  /** Chiêu → loại và cờ tuyệt chiêu (từ `IdleBuild.skills`); id lạ → coi là `damage`. */
  skill: (id: string) => { kind: IdleSkillKind; ult?: boolean } | undefined;
  /** Môn phái của thực thể phe A (chỉ số `idx`); phe B (quái) không cần. */
  school: (idx: number) => IdleSchool | undefined;
  /** Chỉ số thực thể → phe (0 = người chơi, 1 = quái), từ `IdleBattleMsg.entities`. */
  team: (idx: number) => 0 | 1 | undefined;
}

export interface IdleCueOut {
  /** Thực thể sẽ diễn clip. */
  idx: number;
  cue: IdleCue;
  school: IdleSchool;
  /** Tick của sự kiện gốc. */
  t: number;
}

/**
 * Dịch một sự kiện nhật ký (idle-design.md 14.1) thành các cue, theo thứ tự diễn. `aliveA` = thực thể phe A còn sống lúc `end`.
 *   spawn (phe A)            → enter
 *   cast k:'basic' (n)       → basic n (chỉ số đòn trong chuỗi do sim ghi sẵn)
 *   cast k:'skill' | 'ult'   → skill (kind tra bằng ctx.skill; ult → tuyệt chiêu)
 *   hit lên `b`              → hurt (chí mạng: nặng); `s:'reflect'` bỏ qua
 *   stun                     → stun của `b`
 *   death                    → death của `b`
 *   end (thắng 'A')          → win cho mọi thực thể trong `aliveA`
 */
export function idleCuesOfEvent(ev: IdleEvent, ctx: IdleCueCtx, aliveA: readonly number[] = []): IdleCueOut[] {
  const out: IdleCueOut[] = [];
  const push = (idx: number, cue: IdleCue) => out.push({ idx, cue, school: ctx.school(idx) ?? 'kiem_tu', t: ev.t });
  switch (ev.e) {
    case 'spawn':
      if (ev.a !== undefined && ctx.team(ev.a) === 0) push(ev.a, { t: 'enter' });
      break;
    case 'cast': {
      if (ev.a === undefined) break;
      if (ev.k === 'basic') push(ev.a, { t: 'basic', index: ev.n ?? 0 });
      else {
        const d = ev.s ? ctx.skill(ev.s) : undefined;
        push(ev.a, { t: 'skill', kind: d?.kind ?? 'damage', ...(ev.k === 'ult' || d?.ult ? { ult: true } : {}), ...(ev.s ? { skillId: ev.s } : {}) });
      }
      break;
    }
    case 'hit':
      if (ev.s !== 'reflect' && ev.b !== undefined) push(ev.b, { t: 'hurt', ...(ev.c ? { heavy: true } : {}) });
      break;
    case 'stun':
      if (ev.b !== undefined) push(ev.b, { t: 'stun' });
      break;
    case 'death':
      if (ev.b !== undefined) push(ev.b, { t: 'death' });
      break;
    case 'end':
      if (ev.s === 'A') for (const i of aliveA) push(i, { t: 'win' });
      break;
    default:
      break;
  }
  return out;
}
