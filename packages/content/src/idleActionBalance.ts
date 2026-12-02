// `pnpm idle:balance --action`: ước lượng chế độ chơi tay (docs/handbook/action-mode.md) bằng `ActionSim` + `autopilot` (người chơi tự lái tạm đạt)
// so với cày idle cùng Ải/Tầng: tỉ lệ thắng, thời lượng, máu còn, và thưởng mỗi giờ quy ra "số trận cày idle" theo đúng luật server
// (`actionFarmReward`: tỉ lệ giết, trần theo thời gian thật ÷ chu kỳ idle, nhân `ACTION_BONUS`; tối đa `ACTION_RUNS_PER_HOUR` trận mở mỗi giờ).
import { ACTION_DT, ACTION_RUNS_PER_HOUR, ActionSim, actionFarmReward, actionMinDurMs, actionTotals, autopilot, hashSeed, type IdleBuild } from '@dtl/shared';
import { actionPlan, stageBattle } from './idleBuild';

/** Nghỉ giữa hai trận cày idle ở server (`FARM_GAP_SEC`, apps/server/src/idle/farm.ts). */
export const IDLE_FARM_GAP_SEC = 3;
/** Giữa hai trận chơi tay ở client: banner 1,6 s (`ActionStage` GAP_SEC) + biên báo kết quả 0,25 s + một vòng mạng ước 0,3 s. */
export const ACTION_GAP_SEC = 2.15;

export interface ActionRunStat {
  /** Tỉ lệ thắng (giết hết đợt / hạ Ải Chủ). */
  win: number;
  /** Thời lượng mô phỏng trung bình (giây). */
  sec: number;
  /** Thời lượng một trận ở client (giây): max(mô phỏng, thời lượng tối thiểu server) + nghỉ. */
  cycle: number;
  /** Tỉ lệ quái đã giết trung bình. */
  killFrac: number;
  /** Máu còn trung bình khi thắng (0..1). */
  hp: number;
  /** Tổng quái của kế hoạch (không gồm triệu tập). */
  total: number;
}

/** Chạy `n` trận chơi tay tự lái của `build` ở (Ải, Tầng) cày. */
export function actionRuns(build: IdleBuild, stage: string, tier: number, n: number, tag: string): ActionRunStat {
  let wins = 0;
  let sec = 0;
  let kill = 0;
  let hp = 0;
  let total = 0;
  let minDur = 0;
  for (let i = 0; i < n; i++) {
    const plan = actionPlan(build, { mode: 'farm', stage, tier, seed: hashSeed('act-bal', tag, i) });
    if (!plan) throw new Error(`không dựng được kế hoạch ${stage}/${tier}`);
    const sim = new ActionSim(plan);
    const maxSteps = Math.ceil(plan.maxSec / ACTION_DT) + 2;
    for (let s = 0; s < maxSteps && !sim.ended; s++) sim.step(ACTION_DT, autopilot(sim));
    const sm = sim.summary;
    total = actionTotals(plan).total;
    minDur = actionMinDurMs(total) / 1000;
    if (sm.won) {
      wins++;
      const me = sim.ent(0);
      hp += me ? me.hp / Math.max(1, me.hpMax) : 0;
    }
    sec += sm.sec;
    kill += total > 0 ? sm.kills / total : 0;
  }
  const avgSec = sec / n;
  return { win: wins / n, sec: avgSec, cycle: Math.max(avgSec, minDur) + ACTION_GAP_SEC, killFrac: kill / n, hp: wins ? hp / wins : 0, total };
}

/** Chu kỳ cày idle (giây, gồm nghỉ) và tỉ lệ thắng của build ở (Ải, Tầng), `n` trận có hạt. */
export function idleCycle(build: IdleBuild, stage: string, tier: number, n: number, tag: string): { win: number; cycle: number } {
  let wins = 0;
  let secs = 0;
  for (let i = 0; i < n; i++) {
    const r = stageBattle(build, stage, tier, hashSeed('idle-bal', tag, i));
    if (r.winner === 'A') wins++;
    secs += r.seconds;
  }
  return { win: wins / n, cycle: secs / n + IDLE_FARM_GAP_SEC };
}

/**
 * Thưởng mỗi giờ quy ra số "trận cày idle thắng" (1 = thưởng một trận cày idle cùng Tầng). Chơi tay: mỗi trận nhận
 * `actionFarmReward(kills, total, thời gian thật, chu kỳ idle)` × `ACTION_BONUS`, số trận mở mỗi giờ kẹp ở `ACTION_RUNS_PER_HOUR`.
 */
export function rewardPerHour(a: ActionRunStat, idle: { win: number; cycle: number }): { action: number; idle: number; runsPerHour: number } {
  const runsPerHour = Math.min(ACTION_RUNS_PER_HOUR, 3600 / a.cycle);
  const r = actionFarmReward(Math.round(a.killFrac * a.total), a.total, a.cycle * 1000, idle.cycle * 1000);
  return { action: runsPerHour * r.times * r.scaleMul, idle: (3600 / idle.cycle) * idle.win, runsPerHour };
}
