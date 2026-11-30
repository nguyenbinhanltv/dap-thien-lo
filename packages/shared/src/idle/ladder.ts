// Thang Ải (U3): Mốc Thưởng, Tự Đẩy Tầng, Quét Ải, khóa tab, chấm báo. Hàm thuần theo `IdleCharState` — server quyết định, client chỉ đọc kết quả qua view.
// SSOT: docs/handbook/idle-design.md; đề xuất UI/UX `idle-uiux-proposal.md` mục 4.3–4.4.
import { applyReward, bestBlueprint, bpLevel, canEnter, forgeCost, kmCap, kmCost, type IdleCharState } from './economy';
import { TOWER_MIN_LEVEL } from './tower';
import type { IdleData } from './validate';
import { MERIDIAN_LINES, type IdleBossDef, type IdleRewardDef, type IdleStageDef } from './types';

/** Ba mốc cố định của mỗi Ải: Tầng 10, Tầng 20, hạ Ải Chủ cuối. */
export const MILESTONE_KINDS = ['t10', 't20', 'boss'] as const;
export type MilestoneKind = (typeof MILESTONE_KINDS)[number];
export const isMilestoneKind = (v: unknown): v is MilestoneKind => typeof v === 'string' && (MILESTONE_KINDS as readonly string[]).includes(v);
export const milestoneId = (stage: string, kind: MilestoneKind): string => `${stage}:${kind}`;

/** Vé Quét Ải: nguyên liệu `ve_quet` (sổ cái `mat`). Nguồn: Mốc Thưởng. 1 vé = 1 lượt quét một Ải Chủ đã hạ. */
export const SCAN_TICKET_ID = 've_quet';
export const MILESTONE_TICKETS: Record<MilestoneKind, number> = { t10: 1, t20: 1, boss: 3 };
/** Số trận cày quy đổi trong một Mốc Thưởng (nhân phần thưởng Ải ở Tầng mốc). */
export const MILESTONE_RUNS: Record<MilestoneKind, number> = { t10: 10, t20: 20, boss: 30 };

/** Tự Đẩy Tầng: thắng liên tiếp bấy nhiêu trận thì lên 1 Tầng; thua liên tiếp bấy nhiêu thì lùi 1 Tầng. */
export const AUTO_PUSH_WINS = 3;
export const AUTO_PUSH_LOSSES = 2;

export interface AutoPush {
  push: boolean;
  /** Số thắng/thua liên tiếp ở Tầng đang cày. */
  w: number;
  l: number;
}
export const DEFAULT_AUTO: AutoPush = { push: true, w: 0, l: 0 };
export const autoOf = (st: Pick<IdleCharState, 'auto'>): AutoPush => st.auto ?? DEFAULT_AUTO;

/** Tầng mốc của Ải: `t10` ở Tầng 10, `t20` ở Tầng 20 (Ải ngắn hơn: tầng cuối). */
export const milestoneTier = (stage: IdleStageDef, kind: MilestoneKind): number => (kind === 't10' ? Math.min(10, stage.tiers) : stage.tiers);

/** Ải Chủ cuối của Ải (Tầng cao nhất). */
export function finalBoss(data: Pick<IdleData, 'bosses'>, stageId: string): IdleBossDef | undefined {
  let best: IdleBossDef | undefined;
  for (const b of data.bosses) if (b.stage === stageId && (!best || b.tier > best.tier)) best = b;
  return best;
}

export function milestoneReached(st: IdleCharState, data: Pick<IdleData, 'bosses'>, stage: IdleStageDef, kind: MilestoneKind): boolean {
  if (kind === 'boss') {
    const b = finalBoss(data, stage.id);
    return !!b && st.bossDone.includes(b.id);
  }
  return (st.best[stage.id] ?? 0) >= milestoneTier(stage, kind);
}

export const milestoneClaimed = (st: Pick<IdleCharState, 'claimed'>, stage: string, kind: MilestoneKind): boolean => (st.claimed ?? []).includes(milestoneId(stage, kind));

/** Phần thưởng một Mốc: phần thưởng Ải ở Tầng mốc × số trận quy đổi (lấy mẫu có hạt ở `applyReward`). */
export function milestoneReward(stage: IdleStageDef, kind: MilestoneKind): { reward: IdleRewardDef; times: number; scale: number; tickets: number } {
  return { reward: stage.reward, times: MILESTONE_RUNS[kind], scale: Math.pow(stage.rewardGrowth, milestoneTier(stage, kind) - 1), tickets: MILESTONE_TICKETS[kind] };
}

/** Mốc của một Ải đang ở trạng thái nào. */
export type MilestoneState = 'locked' | 'ready' | 'claimed';
export function milestoneState(st: IdleCharState, data: Pick<IdleData, 'bosses'>, stage: IdleStageDef, kind: MilestoneKind): MilestoneState {
  if (milestoneClaimed(st, stage.id, kind)) return 'claimed';
  return milestoneReached(st, data, stage, kind) ? 'ready' : 'locked';
}

/** Nhận một Mốc Thưởng (đổi `st` tại chỗ). Trả mã lỗi hoặc 'ok'. Không xét thứ tự: server kiểm trước khi gọi. */
export function claimMilestone(st: IdleCharState, data: Pick<IdleData, 'bosses'>, stage: IdleStageDef, kind: MilestoneKind, rng: () => number, oreByRealm: readonly string[], sys: Parameters<typeof applyReward>[1]): 'ok' | 'not_reached' | 'claimed' {
  if (milestoneClaimed(st, stage.id, kind)) return 'claimed';
  if (!milestoneReached(st, data, stage, kind)) return 'not_reached';
  const m = milestoneReward(stage, kind);
  applyReward(st, sys, m.reward, m.times, m.scale, rng, oreByRealm);
  st.tickets = (st.tickets ?? 0) + m.tickets;
  (st.claimed ??= []).push(milestoneId(stage.id, kind));
  return 'ok';
}

/** Quét Ải: chỉ Ải Chủ đã hạ, 1 vé/lượt, thưởng = `repeat` (không có thì phần thưởng Ải ở Tầng Ải Chủ × 5). */
export function scanReward(stage: IdleStageDef, boss: IdleBossDef): { reward: IdleRewardDef; times: number; scale: number } {
  if (boss.repeat) return { reward: boss.repeat, times: 1, scale: 1 };
  return { reward: stage.reward, times: 5, scale: Math.pow(stage.rewardGrowth, boss.tier - 1) };
}

export function scanBoss(st: IdleCharState, data: Pick<IdleData, 'bosses'>, bossId: string): { ok: true; boss: IdleBossDef } | { ok: false; err: 'locked' | 'not_done' | 'ticket' } {
  const boss = data.bosses.find((b) => b.id === bossId);
  if (!boss) return { ok: false, err: 'locked' };
  if (!st.bossDone.includes(boss.id)) return { ok: false, err: 'not_done' };
  if ((st.tickets ?? 0) < 1) return { ok: false, err: 'ticket' };
  return { ok: true, boss };
}

/**
 * Bước Tự Đẩy Tầng sau một trận cày (đổi `st.farm`/`st.auto` tại chỗ; trả đổi Tầng để client báo).
 * Bật: thắng 3 liên tiếp → lên Tầng (tối đa Tầng cao nhất đã thắng + 1, `canEnter`); thua 2 liên tiếp → lùi 1 Tầng (Tầng 1 thì dừng cày).
 * Tắt: giữ Tầng khi thắng; thua thì lùi/dừng ngay (hành vi cũ).
 */
export function autoPushStep(st: IdleCharState, data: Pick<IdleData, 'bosses'>, stage: IdleStageDef, won: boolean): 'up' | 'down' | 'stop' | null {
  const farm = st.farm;
  if (!farm) return null;
  const a = { ...autoOf(st) };
  let change: 'up' | 'down' | 'stop' | null = null;
  if (won) {
    a.w = a.push ? a.w + 1 : 0;
    a.l = 0;
    if (a.push && a.w >= AUTO_PUSH_WINS) {
      a.w = 0;
      if (canEnter(st, data, stage, farm.tier + 1)) {
        farm.tier++;
        change = 'up';
      }
    }
  } else {
    a.l++;
    a.w = 0;
    if (!a.push || a.l >= AUTO_PUSH_LOSSES) {
      a.l = 0;
      if (farm.tier > 1) {
        farm.tier--;
        change = 'down';
      } else {
        st.farm = null;
        change = 'stop';
      }
    }
  }
  if (a.push !== DEFAULT_AUTO.push || a.w || a.l || st.auto) st.auto = a;
  return change;
}

/** Khóa tab theo điều kiện (server là nguồn sự thật): Thiên Thử từ cấp 16, Bảo Các sau khi hạ Ải Chủ đầu tiên. */
export interface IdleTabLocks {
  thienThu: { open: boolean; minLevel: number };
  baoCac: { open: boolean };
}
export function tabLocks(st: Pick<IdleCharState, 'level' | 'bossDone'>): IdleTabLocks {
  return { thienThu: { open: st.level >= TOWER_MIN_LEVEL, minLevel: TOWER_MIN_LEVEL }, baoCac: { open: st.bossDone.length > 0 } };
}

/** Chấm báo của client (server tính từ trạng thái: client không phải tự suy). */
export interface IdleBadges {
  /** Đủ Linh Thạch nâng ít nhất một tuyến Kinh Mạch (chưa chạm trần). */
  km: boolean;
  /** Số Mốc Thưởng nhận được. */
  milestone: number;
  /** Đồ Phổ mới mở khóa mà người chơi chưa xem (id). */
  newBp: string[];
  /** Đủ Khoáng + Linh Thạch rèn ít nhất một ô. */
  forge: boolean;
  /** Có báo cáo Thu Hoạch chưa nhận. */
  harvest: boolean;
}

export function canUpgradeMeridian(st: Pick<IdleCharState, 'level' | 'km' | 'linhThach'>): boolean {
  return MERIDIAN_LINES.some((l) => st.km[l] < kmCap(st) && st.linhThach >= kmCost(st.km[l]));
}

export function canForgeAny(st: IdleCharState, data: Pick<IdleData, 'blueprints'>): boolean {
  for (const slot of Object.keys(st.items)) {
    const b = bestBlueprint(st, data, slot);
    if (!b) continue;
    const c = forgeCost(b.bp, st.level);
    if ((st.ores[b.bp.ore] ?? 0) >= c.ore && st.linhThach >= c.linhThach) return true;
  }
  return false;
}

/** Đồ Phổ đã mở (đủ mảnh) của cảnh giới đã tới và chưa đánh dấu đã xem. */
export function newBlueprints(st: IdleCharState, data: Pick<IdleData, 'blueprints'>): string[] {
  const seen = new Set(st.bpSeen ?? []);
  return data.blueprints.filter((b) => !seen.has(b.id) && bpLevel(b, st.shards[b.id] ?? 0) > 0).map((b) => b.id);
}

/** Số Mốc đang nhận được (mọi Ải đã mở). */
export function readyMilestones(st: IdleCharState, data: Pick<IdleData, 'bosses' | 'stages'>): number {
  let n = 0;
  for (const s of data.stages) for (const k of MILESTONE_KINDS) if (milestoneState(st, data, s, k) === 'ready') n++;
  return n;
}

export function badgesOf(st: IdleCharState, data: Pick<IdleData, 'bosses' | 'stages' | 'blueprints'>, harvestPending: boolean): IdleBadges {
  return { km: canUpgradeMeridian(st), milestone: readyMilestones(st, data), newBp: newBlueprints(st, data), forge: canForgeAny(st, data), harvest: harvestPending };
}
