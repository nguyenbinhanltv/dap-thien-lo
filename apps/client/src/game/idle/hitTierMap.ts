// Thang cấp đòn của sân khấu (chơi tay + phát lại), polish #C31: bậc đòn của cue (`ActionSim` / `simulateBattle`: 0 nhẹ, 1 vừa, 2 nặng) →
// cấp `tr` của `DmgMsg` (0 nhẹ, 1 vừa, 2 nặng, 3 chiêu cuối; bảng `HIT_TIER` dùng chung lo khựng / rung / ngã ở client).
// Trước đây ánh xạ dồn lên một bậc (0 → vừa, 1 → nặng, 2 → chiêu cuối): mô phỏng chấm bậc 2 cho mọi đòn ≥ 35% máu tối đa, nên ĐÒN HẠ một quái
// lính (gần như mọi đòn thường ở Ải thường) mang đủ mức chiêu cuối: mục tiêu khựng 110 ms, người chơi khựng 55 ms, rung 0,09 m, quái ngã, camera
// nảy 1,5; chiêu cuối thật không còn nặng hơn một nhát thường. Giờ mỗi bậc giữ đúng nghĩa và chiêu cuối / hạ Ải Chủ mới là "chiêu cuối".
// Chỉ là lớp hình: không đổi sát thương, thời gian hay tính xác định của mô phỏng. Hàm thuần, có test.

/** Cấp `tr` (0 nhẹ … 3 chiêu cuối) của một cue `hit`. `ult`: đòn của chiêu cuối; `bossKill`: đòn hạ Ải Chủ. */
export function stageHitTr(tier: number, ult: boolean, bossKill: boolean): 0 | 1 | 2 | 3 {
  if (ult || bossKill) return 3;
  if (tier >= 2) return 2;
  return tier >= 1 ? 1 : 0;
}

/** Nảy camera (thang `StageCam.punch`) khi ta đánh trúng với cấp `tr`; 0 = không nảy. Đòn nhẹ không nảy để chuỗi đòn thường không rung khung. */
export const STAGE_PUNCH: Readonly<Record<0 | 1 | 2 | 3, number>> = { 0: 0, 1: 0.35, 2: 0.7, 3: 1.5 };
