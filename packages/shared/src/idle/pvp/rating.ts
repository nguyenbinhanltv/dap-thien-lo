// Đạo Vị (Elo giản lược) và hạng của Luận Đạo Đài. SSOT: docs/handbook/idle-design.md mục 9.

export const PVP_RATING_START = 1000;
export const PVP_K = 24;
/** Phân Ảnh: K nửa (thắng bot không đáng giá bằng thắng người). */
export const PVP_K_GHOST = 12;
export const PVP_RATING_FLOOR = 0;
/** Ngưỡng cận trên (loại trừ) của từng hạng: Sơ, Trung, Cao, Đại Thành; còn lại Tông Sư. */
export const PVP_TIER_BOUNDS = [1100, 1400, 1700, 2000] as const;
export const PVP_TIERS = ['so', 'trung', 'cao', 'dai_thanh', 'tong_su'] as const;
export type PvpTier = (typeof PVP_TIERS)[number];

/** Chỉ số hạng 0..4. */
export function pvpTierIndex(rating: number): number {
  let i = 0;
  while (i < PVP_TIER_BOUNDS.length && rating >= (PVP_TIER_BOUNDS[i] as number)) i++;
  return i;
}
export const pvpTier = (rating: number): PvpTier => PVP_TIERS[pvpTierIndex(rating)] as PvpTier;

/** Xác suất thắng kỳ vọng của bên có Đạo Vị `ra` trước bên `rb`. */
export const pvpExpected = (ra: number, rb: number): number => 1 / (1 + 10 ** ((rb - ra) / 400));

/** Đạo Vị đổi của người tấn công (số nguyên; thắng luôn ≥ +1, thua luôn ≤ −1 để không có trận "miễn phí"). */
export function pvpDelta(ra: number, rb: number, won: boolean, k: number = PVP_K): number {
  const raw = Math.round(k * ((won ? 1 : 0) - pvpExpected(ra, rb)));
  return won ? Math.max(1, raw) : Math.min(-1, raw);
}

/** Phòng thủ nhận nửa độ đổi, ngược dấu. */
export const pvpDefenderDelta = (deltaAttacker: number): number => -Math.trunc(deltaAttacker / 2);

/** Áp Δ lên Đạo Vị có sàn. Trả Đạo Vị mới và Δ thực áp (có thể nhỏ hơn do sàn). */
export const pvpApply = (rating: number, delta: number): { rating: number; applied: number } => {
  const next = Math.max(PVP_RATING_FLOOR, rating + delta);
  return { rating: next, applied: next - rating };
};

/** Đối thủ hợp lệ: hạng chênh ≤ 1. */
export const pvpEligible = (mine: number, theirs: number): boolean => Math.abs(pvpTierIndex(mine) - pvpTierIndex(theirs)) <= 1;

/** Đạo Vị khởi đầu mùa mới: reset mềm về nửa quãng so với 1000. */
export const pvpSoftReset = (prev: number): number => PVP_RATING_START + Math.trunc((prev - PVP_RATING_START) / 2);

/** Đạo Vị ảo của Phân Ảnh thứ `k` (0..4) so với người tấn công. */
export const PVP_GHOST_OFFSETS = [-100, -50, 0, 50, 100] as const;
export const PVP_GHOST_COUNT = PVP_GHOST_OFFSETS.length;
export const pvpGhostRating = (mine: number, k: number): number => Math.max(PVP_RATING_FLOOR, mine + (PVP_GHOST_OFFSETS[k] ?? 0));
/** Id đối thủ Phân Ảnh trên dây/DB: −(k+1). */
export const ghostId = (k: number): number => -(k + 1);
export const ghostIndex = (id: number): number | null => (Number.isInteger(id) && id <= -1 && id >= -PVP_GHOST_COUNT ? -id - 1 : null);

export interface PvpRoundSummary {
  /** Tỉ lệ HP còn lại của bên tấn công và phòng thủ khi lượt kết thúc. */
  atk: number;
  def: number;
  /** Bên tấn công thắng lượt này. */
  atkWon: boolean;
}

/** Hai lượt đổi bên: tấn công thắng nếu thắng cả hai lượt; nếu không, so tổng HP còn lại (hòa nghiêng về phòng thủ). */
export function pvpMatchWinner(rounds: readonly PvpRoundSummary[]): 'attacker' | 'defender' {
  if (rounds.length > 0 && rounds.every((r) => r.atkWon)) return 'attacker';
  const d = rounds.reduce((s, r) => s + r.atk - r.def, 0);
  return d > 0 ? 'attacker' : 'defender';
}
