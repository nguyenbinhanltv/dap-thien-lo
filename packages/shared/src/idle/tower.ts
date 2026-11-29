// Đạp Thiên Tháp (P5): công thức thuần cho tầng, mùa, thưởng. SSOT: docs/handbook/idle-design.md mục 6.
// Mỗi tầng một đợt; HP/MP mang sang tầng sau (không hồi); thua thì dừng lượt; điểm tháp = tầng cao nhất. Mùa 14 ngày cùng Luận Đạo Đài.
import { pvpSeasonOf } from './pvp/season';
import type { IdleRewardDef } from './types';

/** Mỗi bội số này là tầng Ải Chủ (đợt = một boss). */
export const TOWER_BOSS_EVERY = 10;
/** Mỗi bội số này (không phải tầng boss) là tầng tinh anh. */
export const TOWER_ELITE_EVERY = 5;
/** Trần tầng (chặn vòng lặp vô hạn và số khổng lồ). */
export const TOWER_MAX_FLOOR = 300;
/** Một Ải của thang địch dùng cho 10 tầng. */
export const TOWER_FLOORS_PER_STAGE = 10;
/** Giãn cách giữa hai tầng liên tiếp / hai lượt (ms) phía server. */
export const TOWER_GAP_MS = 2500;
/** Cấp tối thiểu để vào Tháp (Trúc Cơ, cùng Luận Đạo Đài). */
export const TOWER_MIN_LEVEL = 16;

/** Trạng thái Tháp lưu theo nhân vật: kỷ lục mùa hiện tại (`season`/`floor`) và kỷ lục toàn thời. */
export interface IdleTowerState {
  season: number;
  floor: number;
  allTime: number;
}

export const towerSeasonOf = (now: number): number => pvpSeasonOf(now);

/** Kỷ lục mùa hiện tại (0 nếu kỷ lục lưu thuộc mùa cũ). */
export const towerSeasonBest = (t: IdleTowerState | undefined, season: number): number => (t && t.season === season ? t.floor : 0);

export type TowerFloorKind = 'normal' | 'elite' | 'boss';

export function towerFloorKind(floor: number): TowerFloorKind {
  if (floor % TOWER_BOSS_EVERY === 0) return 'boss';
  if (floor % TOWER_ELITE_EVERY === 0) return 'elite';
  return 'normal';
}

/**
 * Vị trí trên thang Ải (0-based, bắt đầu từ `baseIdx` = Ải đầu của cảnh giới vào Tháp, kẹp theo số Ải có) và "Tầng" tương đương trong Ải đó
 * (tăng tiếp khi hết thang → leo vô hạn bằng `growth` của Ải).
 */
export function towerLadder(floor: number, stageCount: number, baseIdx = 0): { stageIdx: number; tier: number } {
  const f = Math.max(1, Math.floor(floor));
  const base = Math.min(Math.max(0, baseIdx), Math.max(0, stageCount - 1));
  const stageIdx = Math.min(Math.max(0, stageCount - 1), base + Math.floor((f - 1) / TOWER_FLOORS_PER_STAGE));
  return { stageIdx, tier: f - (stageIdx - base) * TOWER_FLOORS_PER_STAGE };
}

/** Chỉ số đợt thường (0..3) trong danh sách đợt của Ải cho tầng thường. */
export const towerWaveIdx = (floor: number): number => (Math.floor(floor) - 1) % 4;

/** Số hàng tối đa của bảng Tháp. */
export const TOWER_BOARD_SIZE = 20;
/** Tầng thấp nhất để nhận thưởng mùa. */
export const TOWER_SEASON_MIN_FLOOR = 5;

export interface IdleTowerBoardRow {
  rank: number;
  name: string;
  floor: number;
  mine: boolean;
}

/**
 * Thưởng cuối mùa theo kỷ lục mùa (nhận một lần khi sang mùa mới): Linh Thạch `20 × tầng`, Khoáng của cảnh giới nhân vật `2 × ⌈tầng/5⌉`,
 * mỗi mốc 50 tầng thêm 10 Khoáng. Dưới `TOWER_SEASON_MIN_FLOOR` không có thưởng.
 */
export function towerSeasonReward(floor: number): { linhThach: number; ores: number } {
  if (floor < TOWER_SEASON_MIN_FLOOR) return { linhThach: 0, ores: 0 };
  return { linhThach: 20 * floor, ores: 2 * Math.ceil(floor / 5) + 10 * Math.floor(floor / 50) };
}

/**
 * Thưởng một tầng lần đầu vượt kỷ lục mùa (người chơi chỉ nhận một lần mỗi tầng mỗi mùa → không cày lặp được).
 * Dựng từ thưởng một trận của Ải tương ứng: bỏ Tu Vi (Tháp không phải đường lên cấp), nhân Linh Thạch/Khoáng, tầng boss ×3.
 */
export function towerReward(stageReward: IdleRewardDef, floor: number): IdleRewardDef {
  const kind = towerFloorKind(floor);
  const mul = kind === 'boss' ? 6 : kind === 'elite' ? 3 : 1.5;
  const ores: Record<string, [number, number]> = {};
  for (const [id, [lo, hi]] of Object.entries(stageReward.ores ?? {})) ores[id] = [Math.ceil(lo * mul), Math.ceil(hi * mul)];
  const shards: Record<string, number> = {};
  if (kind === 'boss') for (const [id, p] of Object.entries(stageReward.shards ?? {})) shards[id] = Math.min(1, p * 4);
  return {
    linhThach: Math.ceil((stageReward.linhThach ?? 0) * mul),
    ores,
    ...(Object.keys(shards).length ? { shards } : {}),
    ...(kind === 'boss' && stageReward.drop ? { drop: { chance: 1, weights: stageReward.drop.weights } } : {}),
  };
}
