// Phần thưởng Luận Đạo Đài (số khởi điểm, cân lại ở G4). Đạo Bài là nguyên liệu `dao_bai` (không phải Khoáng `kt_*`).
import { pvpTierIndex } from './rating';

export const PVP_TOKEN_ID = 'dao_bai';
/** Khoáng hiếm thưởng mùa (cùng id với dữ liệu ores). */
export const PVP_SEASON_ORE = 'kt_xich_luyen';

export interface PvpReward {
  daoBai: number;
  linhThach: number;
  ores: number;
}

/** Thưởng một trận. Phân Ảnh không cho Đạo Bài (chống cày bot). */
export function pvpMatchReward(won: boolean, ghost: boolean, oppRating: number, myRating: number): PvpReward {
  if (ghost) return { daoBai: 0, linhThach: 0, ores: 0 };
  if (!won) return { daoBai: 1, linhThach: 0, ores: 0 };
  return { daoBai: 3 + (oppRating - myRating >= 100 ? 1 : 0), linhThach: 0, ores: 0 };
}

const SEASON_BY_TIER: PvpReward[] = [
  { daoBai: 20, linhThach: 50, ores: 0 },
  { daoBai: 40, linhThach: 100, ores: 0 },
  { daoBai: 70, linhThach: 200, ores: 2 },
  { daoBai: 110, linhThach: 400, ores: 4 },
  { daoBai: 160, linhThach: 800, ores: 8 },
];
export const PVP_TOP_BONUS = 30;
export const PVP_TOP_N = 3;

/** Thưởng mùa theo Đạo Vị cuối mùa và thứ hạng (1 = đầu bảng). */
export function pvpSeasonReward(finalRating: number, rank: number): PvpReward {
  const base = SEASON_BY_TIER[pvpTierIndex(finalRating)] as PvpReward;
  return { ...base, daoBai: base.daoBai + (rank >= 1 && rank <= PVP_TOP_N ? PVP_TOP_BONUS : 0) };
}
