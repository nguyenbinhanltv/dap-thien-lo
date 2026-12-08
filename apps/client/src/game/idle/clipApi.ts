// Gán clip chiến đấu nhân vật (toàn clip Tripo) cho sự kiện trận trên sân khấu idle (StageClipApi): `ult_van_kiem` cho tuyệt chiêu (mọi hướng tu, Lâm Thồn
// từ 08/12), clip lướt riêng hoặc `move_dodge` cho chiêu lướt, clip `skill_*` theo bảng `character/skillClips.ts` cho chiêu khác,
// vào sân / thắng (`cue_enter` / `cue_win`, clip riêng Kiếm tu T2 cùng tên, rút/tra kiếm theo mốc trong clip), hất ngã + đứng dậy (`react_knockdown` / `react_getup`) khi Ải Chủ đánh trúng nặng.
// Bảng ánh xạ ở `character/idleClips.ts` (SSOT docs/handbook/nhan-vat.md). Chỉ BỔ SUNG lên đường cũ (FxMsg/hit-react/chết): luôn trả false nên số/VFX/banner
// vẫn chạy như trước; chạy SAU đường cũ để clip chiêu thay động tác dự phòng (`attack()`) mà FxMsg vừa gọi.
import { METHOD_SKILLS, SKILLS } from '@dtl/content';
import type { Cue } from './replay';
import type { StageClipApi } from './stagePresenter';
import { hasIdleClip, idleClipFor, idleClipSeconds, idleClipTiming, type IdleSchool } from '../character/idleClips';
import type { HeroKey } from '../character/heroModels';
import { idleSkillFrom, type IdleSkillKind } from '@dtl/shared';

const CAST = { cast: true } as const;

/**
 * Chiêu → loại và khung trúng THẬT của mô phỏng (`idleSkillFrom`: chiêu có `cast` > 0 trúng ở `cast`, vd. Lôi Đình Nhất Kiếm 1,5 s; còn lại `hitAt[0]`).
 * Chiêu mô phỏng không hỗ trợ (vd. `kind: buff`) lấy `hitAt[0]` của dữ liệu.
 */
const DEF = new Map<string, { kind: string; hitAt: number }>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) DEF.set(s.id, { kind: s.kind, hitAt: idleSkillFrom(s)?.hitAt ?? s.hitAt?.[0] ?? 0.5 });

/** Khung trúng (giây kể từ lúc ra chiêu) mà clip chiêu được căn vào: đúng khung trúng của mô phỏng. */
export const castHitSec = (skill: string): number => DEF.get(skill)?.hitAt ?? 0.5;

/** Clip chiêu cùng nhịp phát của một cue `cast`; null = model không có clip này (giữ động tác dự phòng). */
export interface CastClip {
  clip: string;
  rate: number;
}

/**
 * Clip mà cue `cast` của người chơi phát qua `playClip` (dùng chung với `hordeFeelFx` để biết động tác chiêu dài bao lâu, #C61): tuyệt chiêu →
 * `ult_van_kiem`, lướt → clip riêng nếu bảng có (Kiếm Ảnh Bộ, Nghịch Kiếm, Phong Ảnh Bộ) không thì `move_dodge`, chiêu khác → bảng `SKILL_CLIP_BORROW`.
 * Nhịp căn khung trúng của clip (`heroClips.json` của model `g`) vào khung trúng mô phỏng.
 */
export function castClipOf(skill: string, school: IdleSchool, g: HeroKey, ult: boolean): CastClip | null {
  const d = DEF.get(skill);
  const { clip } = idleClipFor({ t: 'skill', kind: (d?.kind ?? 'damage') as IdleSkillKind, ...(ult ? { ult: true } : {}) }, school, skill);
  if (!hasIdleClip(clip, g)) return null;
  return { clip, rate: idleClipTiming(clip, g, castHitSec(skill)).rate };
}

/**
 * Phần mờ ra của clip chồng thân (`FADE_OUT_SHOT` của `SkinnedCharacter`, `startLayer`): động tác chiêu mới (`startPerform`) chỉ rút clip chồng về
 * đúng phần mờ này, nên nhát vung bắt đầu lúc clip chiêu bắt đầu mờ ra thì vung mờ vào trong lúc chiêu mờ ra (không cắt chiêu, không khoảng chết).
 */
export const CAST_FADE_OUT = 0.16;

/**
 * Giây ANIMATION đòn thường phải nhường cho clip chiêu của một cue `cast` (#C61, nhịp vung Biển Quái `hordeFeelFx`): đúng clip `onCue` phát
 * (`castClipOf`, cùng nhịp phát), trừ phần mờ ra; 0 khi model không có clip.
 */
export function castHoldSec(skill: string, school: IdleSchool, g: HeroKey, ult: boolean): number {
  const cc = castClipOf(skill, school, g, ult);
  return cc ? Math.max(0, idleClipSeconds(cc.clip, g, cc.rate) - CAST_FADE_OUT) : 0;
}

export interface ClipEnv {
  /** Hướng tu của thực thể người chơi `idx`; undefined với quái. */
  pathOf(idx: number): string | undefined;
  genderOf(idx: number): HeroKey;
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
          m?.playClip?.(cc.clip, cc.rate, CAST);
          break;
        }
        case 'spawn': {
          // vào sân: `cue_enter` (clip riêng Kiếm tu T2, rút kiếm theo mốc; Lâm Thồn cùng clip từ 08/12); đang chạy thì model bỏ clip (#C58, clip phụ)
          if (!env.isPlayer(c.idx)) break;
          model(c.idx)?.playClip?.(idleClipFor({ t: 'enter' }).clip);
          break;
        }
        case 'stun': {
          // người chơi bị choáng: clip `react_stun` phát một lần co theo thời gian choáng
          if (!env.isPlayer(c.idx)) break;
          model(c.idx)?.playClip?.(idleClipFor({ t: 'stun' }).clip, Math.min(2, Math.max(0.5, 1.6 / Math.max(0.3, c.sec))));
          break;
        }
        case 'hit': {
          // Ải Chủ đánh trúng nặng (không kết liễu): hất ngã rồi đứng dậy bằng clip `react_knockdown` / `react_getup` của nhân vật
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
            if (wins) model(idx)?.playClip?.(idleClipFor({ t: 'win' }).clip);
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
