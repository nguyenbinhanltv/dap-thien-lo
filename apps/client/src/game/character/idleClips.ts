// Ánh xạ sự kiện trận idle (nhật ký `IdleEvent` của `simulateBattle`) → clip nhân vật v4. Thuần dữ liệu (không three, không DOM) để sân khấu
// phát trận (P3-scene) và trang xem clip dùng chung. SSOT bảng ánh xạ: docs/handbook/chr-v4.md mục "Clip chiến đấu idle".
//
// Quy ước: mọi clip là clip Tripo (07/12: đã gỡ pose IK `pose_*`); tên chung có ở mọi thư viện (`anim_tripo_v4_nam|nu|lt…`), clip riêng của một
// model (Kiếm tu nữ `kt_*`, Lâm Thồn `ult_co_chi`) đi kèm `fallback` clip chung. Số đo (duration, hitAt) lấy theo model qua `clipsOf(g)`.
// Chiêu chưa có clip riêng mượn tạm clip đòn (`skillClips.ts#SKILL_CLIP_BORROW`).
import type { IdleEvent, IdleSkillKind } from '@dtl/shared';
import { BASIC_FALLBACK, BASIC_MOVES, BORROW_FALLBACK, borrowedClipOf, DASH_CLIP, OWN_CUE_CLIPS, SKILL_CLIP_BORROW, ULT_CLIP, ULT_FALLBACK } from './skillClips';
import { clipsOf, type V4Key } from './tripoV4';

/** Hướng tu quyết định giọng đòn (id trong `paths.json`: `kiem_tu`, `tuyet_thuc`). Hướng khác rơi về giọng kiếm tu. */
export type IdleSchool = 'kiem_tu' | 'tuyet_thuc' | (string & {});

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
  /** Clip thay khi model không có `clip` (clip riêng của model khác, hoặc clip mượn chưa có ở thư viện này): `playClip` trả false thì thử clip này. */
  fallback?: string;
}

/** Ba đòn thường (mọi hướng tu dùng chuỗi kiếm); vòng lặp theo chỉ số đòn. */
const BASIC = Object.values(BASIC_MOVES);

/** Cue → clip. Mọi cue đều ra một clip có thật (kiểm bằng test với `tripoV4Clips.json`). */
export function idleClipFor(cue: IdleCue, school: IdleSchool = 'kiem_tu', skillId?: string): IdleClipPlan {
  const once = (clip: string, then: string | null = 'idle_combat', fallback?: string): IdleClipPlan => ({ clip, loop: false, then, ...(fallback ? { fallback } : {}) });
  // clip Tripo riêng của model (Kiếm tu nữ `kt_enter`/`kt_win`) nếu thư viện có, không thì clip chung cùng vai
  const own = (clip: string): IdleClipPlan => (OWN_CUE_CLIPS[clip] ? once(OWN_CUE_CLIPS[clip], 'idle_combat', clip) : once(clip));
  switch (cue.t) {
    case 'enter':
      return own('enter_arena');
    case 'idle':
      return { clip: 'idle', loop: true, then: null };
    case 'ready':
      return { clip: 'idle_combat', loop: true, then: null };
    case 'basic': {
      // clip đòn riêng Kiếm tu `kt_atk_*`; model thiếu (Lâm Thồn) lùi clip đòn chung
      const clip = BASIC[((cue.index % 3) + 3) % 3]!;
      return once(clip, 'idle_combat', BASIC_FALLBACK[clip]);
    }
    case 'skill': {
      if (cue.ult) {
        const clip = ULT_CLIP[school] ?? ULT_CLIP.kiem_tu!;
        // clip riêng Kiếm tu `kt_ult_van_kiem`: model thiếu thì `ult_kiem`; `ult_co_chi` (Lâm Thồn) không có dự phòng
        return once(clip, 'idle_combat', clip === ULT_CLIP.kiem_tu ? ULT_FALLBACK : undefined);
      }
      if (cue.kind === 'dash') return once(DASH_CLIP);
      // clip riêng của chiêu (`kt_*`) hoặc clip đòn mượn tạm (`SKILL_CLIP_BORROW`); model thiếu clip trong bảng thì lùi về `attack`
      const clip = borrowedClipOf(skillId ?? cue.skillId);
      return once(clip, 'idle_combat', clip === BORROW_FALLBACK ? undefined : BORROW_FALLBACK);
    }
    case 'hurt':
      return once('hit_light'); // đòn nặng cũng `hit_light` (clip `hit_heavy` đã gỡ 07/12: không chế độ nào phát)
    case 'stun':
      return { clip: 'stunned_loop', loop: true, then: null };
    case 'knockdown':
      return once('knockdown', null); // nằm đó cho tới khi `getUp`
    case 'getUp':
      return once('get_up');
    case 'death':
      return once('death', null);
    case 'win':
      return own('victory');
  }
}

/** Clip chỉ có trong thư viện riêng của Lâm Thồn (`lt`), không có ở nam/nữ (ult của hướng Tuyệt Thức Kiếm Tu). */
export const IDLE_LT_ONLY_CLIPS: readonly string[] = [ULT_CLIP.tuyet_thuc!];
/** Clip riêng của một số model (Kiếm tu nữ `kt_*`), luôn đi kèm `fallback` clip chung. */
export const IDLE_OWN_CLIPS: readonly string[] = Object.values(OWN_CUE_CLIPS);
/** Clip Tripo riêng của Kiếm tu (nam + nữ, mọi bản; 08/12): ba đòn thường, chiêu P1, tuyệt chiêu. Lâm Thồn không có, lùi clip chung. */
export const IDLE_KT_CLIPS: readonly string[] = [
  ...Object.values(BASIC_MOVES),
  ...Object.values(SKILL_CLIP_BORROW).filter((c) => c.startsWith('kt_')),
  ULT_CLIP.kiem_tu!,
].filter((c, i, a) => a.indexOf(c) === i);

/** Mọi tên clip mà bảng ánh xạ có thể trả ra (để test/nạp trước). */
export function idleClipNames(): string[] {
  const out = new Set<string>(['enter_arena', 'idle', 'idle_combat', 'hit_light', 'stunned_loop', 'knockdown', 'get_up', 'death', 'victory', DASH_CLIP, BORROW_FALLBACK, ULT_FALLBACK]);
  BASIC.forEach((c) => out.add(c));
  Object.values(BASIC_FALLBACK).forEach((c) => out.add(c));
  Object.values(ULT_CLIP).forEach((c) => out.add(c));
  Object.values(SKILL_CLIP_BORROW).forEach((c) => out.add(c));
  IDLE_OWN_CLIPS.forEach((c) => out.add(c));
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

/** Số đo clip theo thư viện Tripo của model (`tripoV4Clips.json`); undefined nếu model không có clip này. */
function clipMeta(clip: string, g: V4Key): { duration: number; hitAt?: number } | undefined {
  return clipsOf(g)[clip];
}

/** Model `g` có clip này trong thư viện (theo `tripoV4Clips.json`). */
export const hasIdleClip = (clip: string, g: V4Key): boolean => clipMeta(clip, g) !== undefined;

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
