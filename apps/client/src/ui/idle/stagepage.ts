import { AUTO_PUSH_LOSSES, AUTO_PUSH_WINS, BOSS_MILESTONE, MILESTONE_TIERS, stageUnlocked, type IdleBossDef, type IdleCharState, type IdleStageDef, type IdleViewState } from '@dtl/shared';
import { IDLE_DATA, IDLE_STAGES, stageOf } from './model';

/**
 * Dữ liệu thuần cho trang Chọn Ải và HUD trang chủ (U3, đề xuất UI/UX 30/11): chip cảnh giới, nút Ải, Mốc Thưởng, Ải Chủ kế tiếp, luật Tự Đẩy Tầng.
 * Không React, không gọi server: số liệu hiển thị; server vẫn là nơi quyết định (`api.farmStart`, `api.boss`, `milestones.claim`).
 */
const asState = (v: IdleViewState): IdleCharState => v as unknown as IdleCharState;

/** Các Tầng có Mốc Thưởng (cắt theo `stage.tiers`); mốc Ải Chủ là Tầng 0 trong `claimed`. Hằng số dùng chung với server (`@dtl/shared` ladder). */
export { BOSS_MILESTONE, MILESTONE_TIERS };

export interface RealmChip {
  realm: number;
  open: boolean;
  stages: IdleStageDef[];
}

/** Chip cảnh giới: mở khi Ải đầu của cảnh giới đó mở. */
export function realmChips(v: IdleViewState): RealmChip[] {
  const st = asState(v);
  const realms = [...new Set(IDLE_STAGES.map((s) => s.realm))].sort((a, b) => a - b);
  return realms.map((realm) => {
    const stages = IDLE_STAGES.filter((s) => s.realm === realm).sort((a, b) => a.order - b.order);
    return { realm, stages, open: stages.length > 0 && stageUnlocked(st, IDLE_DATA, stages[0]!) };
  });
}

export interface StageNode {
  stage: IdleStageDef;
  open: boolean;
  /** Tầng cao nhất đã thắng. */
  best: number;
  /** Đang cày Ải này. */
  current: boolean;
  /** Ải cần thắng trước (khi khóa). */
  needs?: string;
}

export function stageNodes(v: IdleViewState, realm: number): StageNode[] {
  const st = asState(v);
  return IDLE_STAGES.filter((s) => s.realm === realm)
    .sort((a, b) => a.order - b.order)
    .map((stage) => {
      const open = stageUnlocked(st, IDLE_DATA, stage);
      return { stage, open, best: v.best[stage.id] ?? 0, current: v.farm?.stage === stage.id, needs: open ? undefined : stage.requires };
    });
}

/** Cảnh giới nên mở sẵn: cảnh giới của Ải đang cày, không có thì cảnh giới mở cao nhất. */
export function defaultRealm(v: IdleViewState): number {
  const chips = realmChips(v);
  const farmStage = v.farm ? IDLE_STAGES.find((s) => s.id === v.farm?.stage) : undefined;
  if (farmStage) return farmStage.realm;
  return [...chips].reverse().find((c) => c.open)?.realm ?? chips[0]?.realm ?? 0;
}

export interface MilestoneRow {
  /** Tầng mốc; 0 = mốc Ải Chủ. */
  tier: number;
  boss: boolean;
  reached: boolean;
  claimed: boolean;
}

/** Ải Chủ cuối của một Ải (mốc "Chủ"); undefined nếu Ải không có. */
export function lastBoss(stage: IdleStageDef): IdleBossDef | undefined {
  return IDLE_DATA.bosses.filter((b) => b.stage === stage.id).sort((a, b) => b.tier - a.tier)[0];
}

export function milestoneRows(v: IdleViewState, stage: IdleStageDef, claimed: readonly number[]): MilestoneRow[] {
  const best = v.best[stage.id] ?? 0;
  const rows: MilestoneRow[] = MILESTONE_TIERS.filter((t) => t <= stage.tiers).map((tier) => ({ tier, boss: false, reached: best >= tier, claimed: claimed.includes(tier) }));
  const lb = lastBoss(stage);
  if (lb) rows.push({ tier: BOSS_MILESTONE, boss: true, reached: v.bossDone.includes(lb.id), claimed: claimed.includes(BOSS_MILESTONE) });
  return rows;
}

/** Số mốc nhận được ngay (chấm báo). */
export const claimableCount = (rows: readonly MilestoneRow[]): number => rows.filter((r) => r.reached && !r.claimed).length;

export interface HomeBoss {
  boss: IdleBossDef;
  /** Đủ điều kiện thách (Ải mở và đã thắng Tầng cổng). */
  ready: boolean;
  done: boolean;
}

/** Ải Chủ kế tiếp của Ải đang cày (chưa hạ trước, không còn thì cái cuối). */
export function homeBoss(v: IdleViewState, stageId: string | undefined): HomeBoss | null {
  if (!stageId) return null;
  const stage = stageOf(stageId);
  const bosses = IDLE_DATA.bosses.filter((b) => b.stage === stage.id).sort((a, b) => a.tier - b.tier);
  const boss = bosses.find((b) => !v.bossDone.includes(b.id)) ?? bosses[bosses.length - 1];
  if (!boss) return null;
  const done = v.bossDone.includes(boss.id);
  const ready = !done && stageUnlocked(asState(v), IDLE_DATA, stage) && (v.best[stage.id] ?? 0) >= boss.tier;
  return { boss, ready, done };
}

export interface AutoPushCfg {
  /** Thắng liên tiếp bao nhiêu trận thì lên Tầng. */
  up: number;
  /** Thua liên tiếp bao nhiêu trận thì lùi Tầng. */
  down: number;
}
export const AUTO_PUSH: AutoPushCfg = { up: AUTO_PUSH_WINS, down: AUTO_PUSH_LOSSES };
export interface AutoPushState {
  tier: number;
  win: number;
  lose: number;
}

/**
 * Luật Tự Đẩy Tầng (đã duyệt): thắng liên tiếp `up` → lên 1 Tầng (không vượt `top` = Tầng cao nhất được vào: thắng tới đâu + 1, chặn ở cổng Ải Chủ);
 * thua liên tiếp `down` → lùi 1 Tầng (≥ 1). Đổi Tầng thì reset chuỗi. Đặc tả cho server (u3-proto.md), mock cục bộ dùng chính hàm này.
 */
export function autoPushStep(s: AutoPushState, won: boolean, top: number, cfg: AutoPushCfg = AUTO_PUSH): AutoPushState {
  const win = won ? s.win + 1 : 0;
  const lose = won ? 0 : s.lose + 1;
  if (won && win >= cfg.up && s.tier < top) return { tier: s.tier + 1, win: 0, lose: 0 };
  if (!won && lose >= cfg.down && s.tier > 1) return { tier: s.tier - 1, win: 0, lose: 0 };
  return { tier: s.tier, win, lose };
}

/** Tầng cao nhất cày được của một Ải: thắng tới đâu + 1, chặn ở Tầng cổng Ải Chủ chưa hạ (bội số 10 / Tầng cuối). */
export function pushCeiling(v: IdleViewState, stage: IdleStageDef): number {
  const best = v.best[stage.id] ?? 0;
  const gate = IDLE_DATA.bosses.filter((b) => b.stage === stage.id && !v.bossDone.includes(b.id)).sort((a, b) => a.tier - b.tier)[0];
  const top = Math.min(stage.tiers, best + 1);
  return gate ? Math.min(top, gate.tier) : top;
}
