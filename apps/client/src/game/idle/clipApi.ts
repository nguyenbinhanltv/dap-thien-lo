// Gán clip chiến đấu v4 cho sự kiện trận trên sân khấu idle (StageClipApi): ult_kiem/ult_the cho tuyệt chiêu cận chiến, dodge cho chiêu lướt,
// victory khi thắng, knockdown + get_up khi Ải Chủ đánh trúng nặng. Bảng ánh xạ ở `character/idleClips.ts` (SSOT docs/handbook/chr-v4.md).
// Chỉ BỔ SUNG lên đường cũ (FxMsg/hit-react/chết): luôn trả false nên số/VFX/banner vẫn chạy như trước; chạy SAU đường cũ để clip ghi đè động tác IK.
import { METHOD_SKILLS, SKILLS } from '@dtl/content';
import type { Cue } from './replay';
import type { StageClipApi } from './stagePresenter';
import { idleClipFor, idleClipTiming, type IdleSchool } from '../character/idleClips';
import type { V4Key } from '../character/tripoV4';
import type { IdleSkillKind } from '@dtl/shared';

/** Môn có clip ult/dodge riêng (cận chiến); hướng pháp dùng clip cast của mechFx. */
const MELEE_SCHOOLS: ReadonlySet<string> = new Set(['kiem_tu', 'the_tu']);

const CAST = { cast: true } as const;

const DEF = new Map<string, { kind: string; hitAt: number }>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) DEF.set(s.id, { kind: s.kind, hitAt: s.hitAt?.[0] ?? 0.5 });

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
          const school: IdleSchool = env.pathOf(c.idx) ?? 'kiem_tu';
          if (!MELEE_SCHOOLS.has(school)) break;
          const d = DEF.get(c.skill);
          const ult = ctx.ultIds?.has(c.skill) ?? false;
          const plan = idleClipFor({ t: 'skill', kind: (d?.kind ?? 'damage') as IdleSkillKind, ...(ult ? { ult: true } : {}) }, school, c.skill);
          // chiêu thường chỉ có clip khi bảng `KT_BY_SKILL` riêng cho nó (fallback undefined → giữ động tác IK cũ); ult/dash luôn có clip
          if (!ult && d?.kind !== 'dash' && !plan.clip.startsWith('pose_')) break;
          const g = env.genderOf(c.idx);
          const m = model(c.idx);
          const rate = idleClipTiming(plan.clip, g, d?.hitAt ?? 0.5).rate;
          // clip chiêu (#C58): đang chạy thì chỉ thân trên ra chiêu, chân chạy tiếp (trước đây toàn thân: chân đứng hình, thân trượt)
          if (!m?.playClip?.(plan.clip, rate, CAST) && plan.fallback) m?.playClip?.(plan.fallback, idleClipTiming(plan.fallback, g, d?.hitAt ?? 0.5).rate, CAST);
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
