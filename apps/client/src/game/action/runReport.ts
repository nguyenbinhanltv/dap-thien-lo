import { hordeTotals, isHordePlan, type ActionPlan, type ActionSummary } from '@dtl/shared';
import type { ActionNote } from './actionStore';

/**
 * Bản tóm tắt một trận chơi tay / Biển Quái cho người thử (G2) và công cụ đo: `__action.report()` (chỉ bản dev) và `pnpm shots idlestage --server 1`.
 * Chỉ đọc; không đổi mô phỏng, không gửi gì lên server. `server` = trận có token (thưởng thật, HUD tắt dòng "Chơi thử").
 */
export interface RunReport {
  server: boolean;
  horde: boolean;
  mode: ActionPlan['mode'];
  stage: string;
  tier: number;
  /** Giây mô phỏng đã chạy. */
  sec: number;
  kills: number;
  /** Tổng quái của kế hoạch (Biển Quái: `hordeTotals`, gồm quái lính). */
  total: number;
  /** Quái lính đang sống / nhiều nhất từ đầu trận (0 khi không phải Biển Quái). */
  minions: number;
  peakMinions: number;
  /** Máu thấp nhất của người chơi (%, từ đầu trận). */
  hpMinPct: number;
  ended: boolean;
  winner: string;
  settling: boolean;
  /** Thưởng server tính (undefined = chưa có; null = không thưởng). */
  reward: ActionNote['reward'];
  err: string;
}

/** Theo dõi đỉnh quái lính và máu thấp nhất trong một trận (dựng lại mỗi trận). */
export class RunTrack {
  peakMinions = 0;
  hpMin = 1;
  /** Gọi mỗi bước mô phỏng (hoặc mỗi khung): số quái lính đang sống, máu / máu tối đa của người chơi. */
  note(minions: number, hp: number, hpMax: number): void {
    if (minions > this.peakMinions) this.peakMinions = minions;
    const f = hpMax > 0 ? Math.max(0, hp) / hpMax : 1;
    if (f < this.hpMin) this.hpMin = f;
  }
}

export function runReport(plan: ActionPlan, sum: ActionSummary, minions: number, track: RunTrack, note: ActionNote): RunReport {
  const horde = isHordePlan(plan);
  return {
    server: note.server,
    horde,
    mode: plan.mode,
    stage: plan.stage,
    tier: plan.tier,
    sec: Math.round(sum.sec * 10) / 10,
    kills: sum.kills,
    total: horde ? hordeTotals(plan).total : sum.total,
    minions,
    peakMinions: track.peakMinions,
    hpMinPct: Math.round(track.hpMin * 100),
    ended: sum.ended,
    winner: sum.winner,
    settling: note.settling,
    reward: note.reward,
    err: note.err,
  };
}
