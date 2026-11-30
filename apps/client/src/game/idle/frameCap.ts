import { effectiveFpsCap, getIdleSettings, powerSaverActive } from '../../ui/idle/idleSettings';

/**
 * Cổng giới hạn khung hình của sân khấu idle (U5, đề xuất UI/UX): đọc `fpsCap` + Tiết kiệm pin từ `ui/idle/idleSettings`.
 * `engine.ts` gọi `idleFrameGate(now)` đầu mỗi lần vòng lặp render (chỉ khi `?game=idle`); trả `false` thì bỏ khung đó.
 * Power Saver ép 30 khung/giây (`auto`: khi tab ẩn hoặc pin yếu). Không giảm gì khác (mô phỏng chạy ở server, sân khấu chỉ trình bày).
 */
/** Dung sai thời gian (ms): vsync dao động nên không chặn khung tới sớm chút ít. */
const SLACK_MS = 2;

/** Khoảng tối thiểu giữa hai khung (ms) ứng với trần `cap` (0 = không giới hạn). */
export const minFrameMs = (cap: number): number => (cap > 0 ? 1000 / cap : 0);

/** Tạo cổng: `read()` trả trần FPS hiện hành (0 = không giới hạn); `gate(nowMs)` cho biết khung này có được vẽ không. */
export function createFrameGate(read: () => number): (nowMs: number) => boolean {
  let last = -Infinity;
  return (nowMs) => {
    const min = minFrameMs(read());
    if (min === 0) {
      last = nowMs;
      return true;
    }
    const dt = nowMs - last;
    if (dt + SLACK_MS < min) return false;
    // bám nhịp cố định (giữ phần dư): trần 30 trên màn 60 Hz vẫn ra đủ 30, không tụt còn 20; trễ quá 2 nhịp thì đặt lại mốc
    last = dt > 2 * min ? nowMs : last + min;
    return true;
  };
}

/** Pin yếu (< 20%, không cắm sạc) theo Battery API nếu có; cập nhật khi mức pin đổi. */
let batteryLow = false;
let batteryHooked = false;
function hookBattery(): void {
  if (batteryHooked || typeof navigator === 'undefined') return;
  batteryHooked = true;
  const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (t: string, f: () => void) => void }> };
  void nav
    .getBattery?.()
    .then((b) => {
      const upd = (): void => {
        batteryLow = b.level < 0.2 && !b.charging;
      };
      upd();
      b.addEventListener('levelchange', upd);
      b.addEventListener('chargingchange', upd);
    })
    .catch(() => undefined);
}

/** Cổng dùng thật: theo cài đặt hiện hành + trạng thái tab/pin. */
export const idleFrameGate = createFrameGate(() => {
  hookBattery();
  const s = getIdleSettings();
  const saver = powerSaverActive(s, { hidden: typeof document !== 'undefined' && document.hidden, batteryLow });
  return effectiveFpsCap(s, saver);
});
