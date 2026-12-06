// Gán clip chiến đấu v4 cho sự kiện trận trên sân khấu idle (StageClipApi): pose kt_ult / ult_kiem cho tuyệt chiêu Kiếm tu, pose kt_* cho chiêu riêng, dodge cho chiêu lướt,
// victory khi thắng, knockdown + get_up khi Ải Chủ đánh trúng nặng. Bảng ánh xạ ở `character/idleClips.ts` (SSOT docs/handbook/chr-v4.md).
// Chỉ BỔ SUNG lên đường cũ (FxMsg/hit-react/chết): luôn trả false nên số/VFX/banner vẫn chạy như trước; chạy SAU đường cũ để clip ghi đè động tác IK.
import { METHOD_SKILLS, SKILLS } from '@dtl/content';
import type { Cue } from './replay';
import type { StageClipApi } from './stagePresenter';
import { idleClipFor, idleClipSeconds, idleClipTiming, type IdleSchool } from '../character/idleClips';
import type { V4Key } from '../character/tripoV4';
import type { IdleSkillKind } from '@dtl/shared';

/** Hướng có clip chiêu/ult/dodge riêng (Kiếm tu); Lâm Thồn (`tuyet_thuc`) giữ động tác IK cũ cho chiêu. */
const MELEE_SCHOOLS: ReadonlySet<string> = new Set(['kiem_tu']);

const CAST = { cast: true } as const;

const DEF = new Map<string, { kind: string; hitAt: number }>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) DEF.set(s.id, { kind: s.kind, hitAt: s.hitAt?.[0] ?? 0.5 });

/** Clip chiêu (và clip thay khi model không có clip chính) cùng nhịp phát của một cue `cast`; null = chiêu này không có clip (giữ động tác cũ). */
export interface CastClip {
  clip: string;
  rate: number;
  fallback?: { clip: string; rate: number };
}

/** Clip mà cue `cast` của người chơi phát qua `playClip` (dùng chung với `hordeFeelFx` để biết động tác chiêu dài bao lâu, #C61). */
export function castClipOf(skill: string, school: IdleSchool, g: V4Key, ult: boolean): CastClip | null {
  if (!MELEE_SCHOOLS.has(school)) return null;
  const d = DEF.get(skill);
  const plan = idleClipFor({ t: 'skill', kind: (d?.kind ?? 'damage') as IdleSkillKind, ...(ult ? { ult: true } : {}) }, school, skill);
  // chiêu thường chỉ có clip khi bảng `KT_BY_SKILL` riêng cho nó (fallback undefined → giữ động tác IK cũ); ult/dash luôn có clip
  if (!ult && d?.kind !== 'dash' && !plan.clip.startsWith('pose_')) return null;
  const hit = d?.hitAt ?? 0.5;
  return {
    clip: plan.clip,
    rate: idleClipTiming(plan.clip, g, hit).rate,
    ...(plan.fallback ? { fallback: { clip: plan.fallback, rate: idleClipTiming(plan.fallback, g, hit).rate } } : {}),
  };
}

/**
 * Phần mờ ra của clip chồng thân (`FADE_OUT_SHOT` của `SkinnedCharacter`, `startLayer`): động tác chiêu mới (`startPerform`) chỉ rút clip chồng về
 * đúng phần mờ này, nên nhát vung bắt đầu lúc clip chiêu bắt đầu mờ ra thì vung mờ vào trong lúc chiêu mờ ra (không cắt chiêu, không khoảng chết).
 */
export const CAST_FADE_OUT = 0.16;

/**
 * Giây ANIMATION đòn thường phải nhường cho clip chiêu của một cue `cast` (#C61, nhịp vung Biển Quái `hordeFeelFx`): đúng clip `onCue` phát
 * (`castClipOf`, cùng nhịp phát), trừ phần mờ ra; 0 khi chiêu không có clip (Lâm Thồn, chiêu không có pose kt). `kt` = model có bộ kt (`?animx`):
 * pose kt_* chỉ phát trên model bộ kt (`TripoV4Character.playClip`), không thì `onCue` phát clip thay.
 */
export function castHoldSec(skill: string, school: IdleSchool, g: V4Key, ult: boolean, kt: boolean): number {
  const cc = castClipOf(skill, school, g, ult);
  if (!cc) return 0;
  const use = cc.clip.startsWith('pose_kt_') && !kt ? cc.fallback : cc;
  return use ? Math.max(0, idleClipSeconds(use.clip, g, use.rate) - CAST_FADE_OUT) : 0;
}

export interface ClipEnv {
  /** Hướng tu của thực thể người chơi `idx`; undefined với quái. */
  pathOf(idx: number): string | undefined;
  genderOf(idx: number): V4Key;
  isPlayer(idx: number): boolean;
  /** Mình thắng/thua theo cue `end` (Luận Đạo: theo phía mình). */
  won(winner: string): boolean;
  meIdx(): number;
  oppIdx(): number;
}

export function makeStageClips(env: ClipEnv): StageClipApi {
  return {
    onCue(c: Cue, ctx): boolean {
      const model = (idx: number) => ctx.eng.ents.players.get(ctx.monId(idx))?.model;
      switch (c.k) {
        case 'cast': {
          if (!env.isPlayer(c.idx)) break;
          const cc = castClipOf(c.skill, env.pathOf(c.idx) ?? 'kiem_tu', env.genderOf(c.idx), ctx.ultIds?.has(c.skill) ?? false);
          if (!cc) break;
          const m = model(c.idx);
          // clip chiêu (#C58): đang chạy thì chỉ thân trên ra chiêu, chân chạy tiếp (trước đây toàn thân: chân đứng hình, thân trượt)
          if (!m?.playClip?.(cc.clip, cc.rate, CAST) && cc.fallback) m?.playClip?.(cc.fallback.clip, cc.fallback.rate, CAST);
          break;
        }
        case 'spawn': {
          // vào sân: clip `enter_arena` (bộ kt: pose kt_enter thay clip Tripo cùng tên); đang chạy thì model bỏ clip (#C58, clip phụ)
          if (!env.isPlayer(c.idx) || (env.pathOf(c.idx) ?? 'kiem_tu') !== 'kiem_tu') break;
          model(c.idx)?.playClip?.(idleClipFor({ t: 'enter' }, 'kiem_tu').clip);
          break;
        }
        case 'stun': {
          // người chơi bị choáng: clip `stunned_loop` phát một lần co theo thời gian choáng (bộ kt: pose kt_stun, 1,6 s)
          if (!env.isPlayer(c.idx)) break;
          model(c.idx)?.playClip?.(idleClipFor({ t: 'stun' }).clip, Math.min(2, Math.max(0.5, 1.6 / Math.max(0.3, c.sec))));
          break;
        }
        case 'hit': {
          // Ải Chủ đánh trúng nặng (không kết liễu): hất ngã rồi đứng dậy bằng clip knockdown/get_up của v4
          const src = ctx.ent(c.src);
          if (c.tier === 2 && !c.kill && src?.boss && env.isPlayer(c.dst)) model(c.dst)?.knockdown?.();
          break;
        }
        case 'end': {
          if (c.winner === 'timeout') break;
          const mineWon = env.won(c.winner);
          for (const idx of [env.meIdx(), env.oppIdx()]) {
            if (idx < 0 || !ctx.ent(idx)?.alive) continue;
            const wins = idx === env.meIdx() ? mineWon : !mineWon;
            if (wins) {
              const plan = idleClipFor({ t: 'win' }, env.pathOf(idx) ?? 'kiem_tu');
              if (!model(idx)?.playClip?.(plan.clip) && plan.fallback) model(idx)?.playClip?.(plan.fallback);
            }
          }
          break;
        }
        default:
          break;
      }
      return false;
    },
  };
}
