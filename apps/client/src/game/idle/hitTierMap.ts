// Thang cấp đòn của sân khấu (chơi tay + phát lại), polish #C31: bậc đòn của cue (`ActionSim` / `simulateBattle`: 0 nhẹ, 1 vừa, 2 nặng) →
// cấp `tr` của `DmgMsg` (0 nhẹ, 1 vừa, 2 nặng, 3 chiêu cuối; bảng `HIT_TIER` dùng chung lo khựng / rung / ngã của từng thực thể ở client).
// Trước đây ánh xạ dồn lên một bậc (0 → vừa, 1 → nặng, 2 → chiêu cuối): mô phỏng chấm bậc 2 cho mọi đòn ≥ 35% máu tối đa, nên ĐÒN HẠ một quái
// lính (gần như mọi đòn thường ở Ải thường) mang đủ mức chiêu cuối: mục tiêu khựng 110 ms, người chơi khựng 55 ms, rung 0,09 m, quái ngã, camera
// nảy 1,5, cả sân khấu chơi tay đứng 110 ms; chiêu cuối thật không còn nặng hơn một nhát thường. Giờ mỗi bậc giữ đúng nghĩa và chỉ chiêu cuối /
// đòn hạ Ải Chủ mới là "chiêu cuối".
// Chỉ là lớp hình: không đổi sát thương, thời gian hay tính xác định của mô phỏng. Hàm thuần, có test.

export type StageTr = 0 | 1 | 2 | 3;

export interface StageHitKind {
  /** Đòn của chiêu tối thượng. */
  ult: boolean;
  /** Đòn hạ Ải Chủ. */
  bossKill: boolean;
  /** Đòn của một chiêu (không phải đòn thường / phản đòn): tối thiểu "vừa", để chiêu trúng Ải Chủ (thường < 12% máu) vẫn có trọng lượng. */
  skill?: boolean;
}

/** Cấp `tr` (0 nhẹ … 3 chiêu cuối) của một cue `hit` có bậc `tier`. */
export function stageHitTr(tier: number, k: StageHitKind): StageTr {
  if (k.ult || k.bossKill) return 3;
  if (tier >= 2) return 2;
  return tier >= 1 || k.skill ? 1 : 0;
}

/** Nảy camera (thang `StageCam.punch`) khi ta đánh trúng với cấp `tr`; 0 = không nảy. Đòn nhẹ không nảy để chuỗi đòn thường không rung khung. */
export const STAGE_PUNCH: Readonly<Record<StageTr, number>> = { 0: 0, 1: 0.35, 2: 0.7, 3: 1.5 };

/**
 * Khựng TOÀN sân khấu chơi tay (ms, `LiveSource`: mô phỏng ngừng bước, mọi thứ đứng hình) khi đòn của mình trúng với cấp `tr`. Đòn nhẹ và vừa giữ
 * như trình phát nhật ký (0 / 45 ms); đòn hạ quái lính 60 ms; chiêu cuối / hạ Ải Chủ 90 ms (trước: 110 ms cho cả hai). Nằm trong 40–90 ms của
 * chuẩn cảm giác đòn: khựng dài hơn thì người chơi mất điều khiển rõ ở mỗi con quái gục.
 */
export const STAGE_HOLD_MS: Readonly<Record<StageTr, number>> = { 0: 0, 1: 45, 2: 60, 3: 90 };
