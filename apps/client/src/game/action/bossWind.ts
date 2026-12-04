// Nhịp gồng đòn của Ải Chủ ở chế độ chơi tay (#C41): mốc hết gồng theo giây mô phỏng, đọc từ cue của `ActionSim` (chỉ đọc). Hàm thuần.

/**
 * Đòn thường của quái trong `ActionSim`: cue `swing` → sát thương sau `ENEMY_WINDUP_F` = 9 bước = 0,3 s (hằng riêng của `packages/shared`, không
 * export; `bossBeat.test.ts` đo lại trên mô phỏng thật để hai bên không lệch). Client dùng để co vòng nhìn xuyên + hẹn khung đớp của Ải Chủ (#C41).
 */
export const BOSS_SWING_SEC = 0.3;

/** Mốc (giây mô phỏng) Ải Chủ hết gồng đòn: vạch báo đặc chiêu nổ / đòn thường trúng (#C41). Hàm thuần để kiểm. */
export interface BossWind {
  swing: number;
  tele: number;
}

/**
 * Cập nhật mốc gồng đòn của Ải Chủ `boss` (idx) theo cue của khung (`now` = giây mô phỏng cuối khung): `swing` bắt đầu vung (hết sau
 * `BOSS_SWING_SEC`), `hit` của chính Ải Chủ = đòn đã ra (hết vung). Trả số cue `swing` còn đang vung (để hẹn động tác; khung dài gom cả `swing` lẫn `hit` của nó
 * thì 0: đòn đã trúng, không hẹn cú đớp muộn). Không cấp phát.
 */
export function bossWindCues(w: BossWind, cues: readonly { k: string; src?: number; skill?: string; at?: number }[], boss: number, now: number): number {
  let swings = 0;
  for (const c of cues) {
    if (c.src !== boss) continue;
    if (c.k === 'swing') {
      // mốc của chính bước phát cue (`LiveSource` gắn `at`); thiếu thì mốc cuối khung (#C41)
      w.swing = (c.at ?? now) + BOSS_SWING_SEC;
      swings++;
    } else if (c.k === 'hit' && !c.skill) w.swing = -1;
  }
  return w.swing > now ? swings : 0;
}

/** Trần dưới của hẹn động tác / vạch báo (giây): cue đến muộn (khung dài) vẫn có một nhịp gồng ngắn thay vì chạm tức thì. */
export const FOE_MOVE_MIN = 0.05;

/**
 * Giây trận từ đồng hồ trình bày `clock` (`LiveSource.clock` lúc ĐẦU khung: mục hẹn trong khung còn nhận phần đồng hồ của chính khung đó) tới khung
 * sát thương của cue phát ở bước `at` sau `sec` giây (#C47). Bước `at` chạy giữa khung nên hẹn thẳng `sec` lệch tới một khung. Không có `at` thì `sec`.
 */
export function foeMoveDelay(at: number | undefined, sec: number, clock: number): number {
  return Math.max(FOE_MOVE_MIN, at === undefined ? sec : at + sec - clock);
}
