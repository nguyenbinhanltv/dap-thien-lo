// Toán thuần của vòng chơi tay với server (game/action/actionLoop.ts): thời lượng báo `action.finish`, thời gian chờ, thử lại.
import type { IdleErr } from '@dtl/shared';

/** Chờ trước khi thử lại lệnh lỗi tạm thời (ms). */
export const RETRY_MS = 1200;
/** Báo kết quả muộn hơn `minDurMs` chừng này (đồng hồ server và client lệch nhịp mạng). */
export const SETTLE_MARGIN_MS = 250;
/** Sau `run_cap` (quá số trận mỗi giờ): phát lại cày idle, thử chơi tay lại sau chừng này. */
export const CAP_RETRY_MS = 5 * 60_000;
/** Sau `run_live` (còn trận cũ chưa hết hạn, vd. tải lại trang) hoặc lỗi khác: thử lại sau chừng này. */
export const LIVE_RETRY_MS = 20_000;

/** Lỗi đáng thử lại một lần (mạng chập chờn, quá nhịp). */
export const transientErr = (e: IdleErr): boolean => e === 'internal' || e === 'rate';

/** `durMs` báo server: thời lượng thật kể từ lúc mở trận (gồm lúc giữ banner) hoặc thời lượng mô phỏng nếu lớn hơn; không vượt trần trận. */
export function claimDurMs(simMs: number, elapsedMs: number, maxMs: number): number {
  return Math.max(0, Math.min(maxMs, Math.max(Math.floor(simMs), Math.floor(elapsedMs))));
}

/** Còn phải chờ (ms) trước khi được báo kết quả: tới `minDurMs` + biên kể từ lúc mở trận. */
export function settleWaitMs(minDurMs: number, elapsedMs: number): number {
  return Math.max(0, minDurMs + SETTLE_MARGIN_MS - elapsedMs);
}

/** Thời gian chờ trước khi thử chơi tay lại sau lỗi mở trận. */
export function retryDelayMs(err: IdleErr): number {
  return err === 'run_cap' ? CAP_RETRY_MS : LIVE_RETRY_MS;
}
