// Dựng kế hoạch trận chơi tay từ đợt quái idle (bầy, vòng sinh, giãn cách) và các con số server cần để kiểm kết quả client báo.
// Dùng chung bởi `actionPlan()` (packages/content/src/idleBuild.ts), server (`apps/server/src/idle/action.ts`) và client.
import type { IdleBossRules, IdleBuild, IdleMarkRule, IdleWave } from '../idle/simtypes';
import { ACTION_ALIVE_MAX, ACTION_SPAWN_RING, HORDE_HP_DIV, HORDE_MUL, type ActionPlan, type ActionWave } from './types';

/** Thời lượng tối thiểu hợp lệ của một trận (ms): `ACTION_MIN_BASE_MS + ACTION_MIN_PER_FOE_MS × tổng quái`. */
export const ACTION_MIN_BASE_MS = 8000;
export const ACTION_MIN_PER_FOE_MS = 150;
/** Giãn cách mặc định giữa hai con liên tiếp của một nhóm (giây). */
export const ACTION_TRICKLE_SEC = 0.35;
/** Trần thời gian mặc định của trận chơi tay (giây) theo chế độ. */
export const ACTION_MAX_SEC = { farm: 180, boss: 150 } as const;

/** Đợt quái idle → đợt chơi tay: quái thường nhân `HORDE_MUL` và chia máu `HORDE_HP_DIV`; tinh anh/Ải Chủ giữ nguyên. */
export function actionWavesFrom(waves: readonly IdleWave[]): ActionWave[] {
  const [r0, r1] = ACTION_SPAWN_RING;
  return waves.map((w, wi) => ({
    trickleSec: ACTION_TRICKLE_SEC,
    groups: w.groups.map((g, gi) => {
      const solo = !!g.enemy.boss || !!g.enemy.elite;
      return {
        enemy: solo ? { ...g.enemy } : { ...g.enemy, hp: Math.max(1, Math.round(g.enemy.hp / HORDE_HP_DIV)) },
        count: solo ? g.count : g.count * HORDE_MUL,
        ring: r0 + (((wi + gi) % 3) * (r1 - r0)) / 2,
        delaySec: g.arriveSec,
      };
    }),
  }));
}

/** Tổng quái (không gồm quái Ải Chủ triệu tập), số tinh anh và Ải Chủ của kế hoạch. */
export function actionTotals(plan: Pick<ActionPlan, 'waves'>): { total: number; elites: number; bosses: number } {
  let total = 0;
  let elites = 0;
  let bosses = 0;
  for (const w of plan.waves) {
    for (const g of w.groups) {
      total += g.count;
      if (g.enemy.elite) elites += g.count;
      if (g.enemy.boss) bosses += g.count;
    }
  }
  return { total, elites, bosses };
}

/** Thời lượng tối thiểu (ms) mà server chấp nhận cho trận có `total` quái. */
export const actionMinDurMs = (total: number): number => ACTION_MIN_BASE_MS + ACTION_MIN_PER_FOE_MS * Math.max(0, total);

export interface ActionPlanInput {
  seed: number;
  mode: 'farm' | 'boss';
  stage: string;
  tier: number;
  build: IdleBuild;
  waves: readonly IdleWave[];
  boss?: IdleBossRules;
  marks: readonly IdleMarkRule[];
  arena: { cx: number; cz: number; half: number };
  /** Chất lượng thấp/di động: ít quái sống cùng lúc hơn. */
  low?: boolean;
  maxSec?: number;
}

export function makeActionPlan(i: ActionPlanInput): ActionPlan {
  return {
    v: 1,
    seed: i.seed >>> 0,
    mode: i.mode,
    stage: i.stage,
    tier: i.tier,
    build: i.build,
    waves: actionWavesFrom(i.waves),
    ...(i.boss ? { boss: i.boss } : {}),
    marks: i.marks.slice(),
    maxSec: i.maxSec ?? ACTION_MAX_SEC[i.mode],
    arena: { ...i.arena },
    aliveMax: i.low ? ACTION_ALIVE_MAX.low : ACTION_ALIVE_MAX.desktop,
  };
}

/**
 * Luật Pháp Lệnh của 4 ô chiêu chơi tay (phím 1–4), theo thứ tự khe tăng dần và DỒN về đầu: ô i = luật thứ i (khe ≥ 0).
 * Dồn để không có ô trống giữa thanh khi chiêu ở khe đầu chưa mở theo cấp, và để luật lấp ở khe ≥ 4 (build tham chiếu cấp thấp) vẫn bấm được.
 * Dùng chung bởi `ActionSim` (ô → chiêu) và HUD (ô hiển thị), nên phím luôn khớp chiêu.
 */
export function actionSlotRules<R extends { slot: number }>(tactics: readonly R[], slots = 4): R[] {
  return tactics
    .filter((r) => r.slot >= 0)
    .slice()
    .sort((a, b) => a.slot - b.slot)
    .slice(0, slots);
}
