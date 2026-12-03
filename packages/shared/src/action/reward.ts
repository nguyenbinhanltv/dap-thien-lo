// Luật server cho kết quả trận chơi tay do CLIENT báo (ngoại lệ có chủ đích với "server quyết định mọi thứ", chỉ cho kết quả trận).
// Server không mô phỏng lại; chỉ kiểm giới hạn hợp lý (token một lần, số quái ≤ kế hoạch, thời lượng tối thiểu, đồng hồ server, trần mỗi giờ)
// rồi cấp thưởng tự tính trong một transaction có khóa idempotency + sổ cái. Dùng bởi `apps/server/src/idle/action.ts`.
import { hordeMinDurMs, type HordeSchedule } from './horde/plan';

/** Thưởng chơi tay nhân thêm (Tu Vi, Linh Thạch) so với trận cày idle cùng Ải/Tầng. */
export const ACTION_BONUS = 1.1;
/** Tối đa số trận chơi tay được mở mỗi giờ (mỗi nhân vật). */
export const ACTION_RUNS_PER_HOUR = 120;
/** Thời gian thực ở server phải trôi ít nhất tỉ lệ này của `durMs` client báo. */
export const ACTION_CLOCK_SLACK = 0.9;
/** Trận sống quá `maxSec` + chừng này (ms) thì hết hạn (token vô hiệu, trận mới mở được). */
export const ACTION_GRACE_MS = 30_000;
/** Sau mỗi trận chơi tay, vòng bơm cày idle tạm nghỉ chừng này (ms) để không chạy trận cày xen giữa hai trận chơi tay. */
export const ACTION_PUMP_PAUSE_MS = 15_000;

/** Phần server giữ về một trận đang sống (không gửi client ngoài `token`). */
export interface ActionRunRef {
  mode: 'farm' | 'boss';
  total: number;
  elites: number;
  minDurMs: number;
  maxSec: number;
  /** Mốc server (ms) lúc mở trận. */
  startedAt: number;
  /**
   * Trận Biển Quái: lịch sinh sớm nhất của kế hoạch server dựng. Có lịch thì thời lượng tối thiểu tính theo SỐ QUÁI BÁO HẠ (`hordeMinDurMs`: không hạ được
   * con chưa sinh) thay cho `minDurMs` cố định; `minDurMs` khi đó là mức của trận thắng (gửi client).
   */
  sched?: HordeSchedule;
}

export interface ActionClaim {
  won: boolean;
  kills: number;
  elites: number;
  bossKilled: boolean;
  durMs: number;
}

/** Trận còn sống ở thời điểm `now` (chưa quá `maxSec` + ân hạn). */
export const actionRunLive = (run: Pick<ActionRunRef, 'startedAt' | 'maxSec'>, now: number): boolean => now <= run.startedAt + run.maxSec * 1000 + ACTION_GRACE_MS;

/**
 * Kiểm kết quả client báo so với trận đang sống. null = hợp lệ.
 * `bad_msg`: số vô lý (giết quá kế hoạch, thắng mà chưa giết hết/chưa hạ boss, thời lượng quá trần); `run_token`: trận đã hết hạn;
 * `run_fast`: ngắn hơn mức tối thiểu hoặc đồng hồ server chưa trôi đủ (client thử lại được).
 */
export function checkActionClaim(run: ActionRunRef, c: ActionClaim, now: number): 'bad_msg' | 'run_token' | 'run_fast' | null {
  if (c.kills > run.total || c.elites > run.elites || c.elites > c.kills) return 'bad_msg';
  if (c.bossKilled && run.mode !== 'boss') return 'bad_msg';
  if (c.won && (run.mode === 'boss' ? !c.bossKilled : c.kills !== run.total)) return 'bad_msg';
  if (c.durMs > run.maxSec * 1000 + 1000) return 'bad_msg';
  if (!actionRunLive(run, now)) return 'run_token';
  if (c.durMs < (run.sched ? hordeMinDurMs(run.sched, c.kills, c.elites) : run.minDurMs)) return 'run_fast';
  if (now - run.startedAt < ACTION_CLOCK_SLACK * c.durMs) return 'run_fast';
  return null;
}

/**
 * Mốc server (ms) bắt đầu tính thưởng THEO THỜI GIAN của một trận chơi tay: không sớm hơn mốc chốt sổ (`IdleCharState.lastSettleTs`, `nextSettleTs`: trận cày idle thắng đẩy tới cuối chu kỳ đã trả trước).
 * Trận cày idle trả thưởng ngay lúc chạy cho cả chu kỳ phía sau (thời gian trận + nghỉ); trận chơi tay mở trong chu kỳ đó chỉ được tính phần thời gian
 * SAU khi chu kỳ ấy hết, nếu không hai khoản cùng trả cho một khoảng thời gian (trước 03/12 đo ~1,48× idle/giờ chơi tay, ~1,45× Biển Quái khi nghỉ 16 s giữa hai trận).
 */
export const actionPaidFrom = (startedAt: number, settledTo: number): number => Math.max(startedAt, settledTo);

/** Trần số chu kỳ cày idle một trận chơi tay được tính (trận bầy quái thường dài 1,3–1,6 chu kỳ). */
export const ACTION_MAX_CYCLES = 2;

/**
 * Hệ số thưởng cày chơi tay: `times` = tỉ lệ giết × số chu kỳ cày idle đã trôi theo đồng hồ server (`elapsedMs / cycleMs`, trần
 * `ACTION_MAX_CYCLES`; `cycleMs` = một trận cày idle cùng Ải/Tầng, gồm nghỉ giữa trận), `scaleMul` nhân thêm vào `rewardScale` của Tầng.
 * Thưởng tăng đúng theo thời gian thật nên mỗi giờ không vượt cày idle ngoài `ACTION_BONUS`, kéo dài trận không lợi hơn; trận dài hơn
 * một chu kỳ (bầy quái) được trả đủ thay vì bị chặn ở 1 (trước đây chơi tay chỉ được ~0,7 lần idle mỗi giờ). `maxCycles` = trần chu kỳ của chế độ
 * (`ACTION_MAX_CYCLES`; Biển Quái `SEA_MAX_CYCLES`): trần nào cũng ≤ thời gian thật ÷ chu kỳ, và server chỉ cho một trận sống mỗi lúc, nên tổng mỗi giờ
 * không vượt cày idle × `ACTION_BONUS` dù trần lớn hay nhỏ.
 */
export function actionFarmReward(kills: number, total: number, elapsedMs = Infinity, cycleMs = 0, maxCycles = ACTION_MAX_CYCLES): { times: number; scaleMul: number } {
  const byKills = total > 0 ? Math.min(1, Math.max(0, kills / total)) : 0;
  const byTime = cycleMs > 0 ? Math.min(maxCycles, Math.max(0, elapsedMs / cycleMs)) : 1;
  return { times: byKills * byTime, scaleMul: ACTION_BONUS };
}
