// Phần dùng chung của các miền trong IdleService (phiên, kiểu đầu ra, hàm dựng phản hồi, so sánh thay đổi để ghi sổ cái).
// CHỈ di chuyển mã từ service.ts (Q3), không đổi hành vi.
import {
  companionView,
  type IdleTowerBoardRow,
  type IdleActionMsg,
  type IdleBattleMsg,
  type IdleBattleResult,
  type IdleCharState,
  type IdleData,
  type IdleErr,
  type IdleRes,
  type IdleViewState,
  type HordeSchedule,
} from '@dtl/shared';
import { IDLE_ORES } from '@dtl/content/idle';

/** Hướng tu mở cho người chơi ở P2–P4 (có dữ liệu Pháp Lệnh mẫu). */
export const ORE_BY_REALM: readonly string[] = IDLE_ORES.slice().sort((a, b) => a.realm - b.realm).map((o) => o.id);

export interface IdleOutput {
  /** Phản hồi cho tin vừa xử lý (không có với tick). */
  res?: IdleRes;
  battles: IdleBattleMsg[];
  /** Bảng Tháp (chỉ với `idle.tower.board`). */
  towerBoard?: IdleTowerBoardRow[];
  /** Trạng thái đổi: nên gửi `S.STATE`. */
  stateChanged: boolean;
  /** Chế độ chơi tay: kế hoạch + token (mở trận) hoặc phần thưởng (kết thúc), gửi qua `IDLE_S.ACTION`. */
  action?: IdleActionMsg;
}

/** Trận chơi tay đang sống của phiên (chỉ trong bộ nhớ; vào lại hub thì mất, token cũ vô hiệu). */
export interface ActionRun {
  token: string;
  mode: 'farm' | 'boss';
  stage: string;
  tier: number;
  total: number;
  elites: number;
  minDurMs: number;
  /** Cày: chu kỳ một trận cày idle cùng Ải/Tầng (ms, gồm nghỉ) làm trần thưởng theo thời gian thực; Ải Chủ: 0. */
  cycleMs: number;
  maxSec: number;
  startedAt: number;
  /** Mốc bắt đầu tính thưởng theo thời gian (`actionPaidFrom`: sau phần chu kỳ cày idle vòng bơm đã trả trước), ≥ `startedAt`. */
  paidFrom: number;
  /** Trần số chu kỳ cày idle được trả của trận (`ACTION_MAX_CYCLES`; Biển Quái `SEA_MAX_CYCLES`). */
  maxCycles: number;
  /** Trận Biển Quái: lịch sinh sớm nhất (thời lượng tối thiểu theo số quái báo hạ, `checkActionClaim`). */
  sched?: HordeSchedule;
}

export interface Session {
  charId: number;
  st: IdleCharState;
  nextBattleAt: number;
  battleNo: number;
  lastBossAt: number;
  /** Lượt Đạp Thiên Tháp đang chạy (chỉ trong phiên, không lưu): tầng kế và HP/MP mang sang. */
  tower: { next: number; hp?: number; mp?: number } | null;
  /** Thưởng mùa Tháp vừa chốt (hiện trong view tới khi mở lượt Tháp kế). */
  towerSettled?: { season: number; floor: number; linhThach: number; ores: number };
  /** Mốc yêu cầu Tháp gần nhất (giãn cách áp cho cả mở lượt lẫn tầng kế, kể cả sau khi lượt kết thúc). */
  towerAt: number;
  /** Có báo cáo Thu Hoạch chưa nhận (đọc một lần lúc vào hub, tắt khi `harvest.ack`). */
  harvestPending: boolean;
  reqSeen: Map<number, IdleRes>;
  /** Trận chơi tay đang sống (null = không có): vòng bơm cày bỏ qua phiên này khi còn sống. */
  action: ActionRun | null;
  lcSig: string;
  lc: IdleViewState['lc'];
}

export const ok = (reqId: number): IdleRes => ({ reqId, ok: true });
export const fail = (reqId: number, err: IdleErr): IdleRes => ({ reqId, ok: false, err });
export const none = (res: IdleRes, changed = false): IdleOutput => ({ res, battles: [], stateChanged: changed });

export interface Snap {
  tuVi: number;
  linhThach: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
}
export const snapshot = (st: IdleCharState): Snap => ({ tuVi: st.tuVi, linhThach: st.linhThach, ores: { ...st.ores }, shards: { ...st.shards } });

/** Chấm báo Linh Bạn: chưa có bạn mà được nhận, hoặc đủ mảnh + Linh Thạch nâng một bạn. */
export function companionBadge(st: IdleCharState, data: IdleData, now: number): boolean {
  const v = companionView(st, data, now);
  if (!v.unlocked) return false;
  if (v.canClaimFirst) return true;
  return v.models.some((m) => m.next && m.shards >= m.next.shards && st.linhThach >= m.next.gold);
}

/** Chênh lệch túi nguyên liệu + Linh Thạch của một commit (khóa sổ cái cho bộ nhớ test; DB suy từ trạng thái). */
export function matsDelta(a: IdleCharState, b: IdleCharState): Record<string, number> {
  const d: Record<string, number> = {};
  if (b.linhThach !== a.linhThach) d.linhThach = b.linhThach - a.linhThach;
  for (const k of new Set([...Object.keys(a.bag ?? {}), ...Object.keys(b.bag ?? {})])) {
    const x = (b.bag?.[k] ?? 0) - (a.bag?.[k] ?? 0);
    if (x) d[`mat:${k}`] = x;
  }
  return d;
}

export function diff(a: Snap, b: Snap): { ledger: Record<string, number>; reward: { tuVi: number; linhThach: number; ores: Record<string, number>; shards: Record<string, number> } } {
  const ledger: Record<string, number> = {};
  const reward = { tuVi: Math.round((b.tuVi - a.tuVi) * 100) / 100, linhThach: Math.round((b.linhThach - a.linhThach) * 100) / 100, ores: {} as Record<string, number>, shards: {} as Record<string, number> };
  if (b.tuVi !== a.tuVi) ledger.tuVi = b.tuVi - a.tuVi;
  if (b.linhThach !== a.linhThach) ledger.linhThach = b.linhThach - a.linhThach;
  for (const k of Object.keys(b.ores)) {
    const d = (b.ores[k] ?? 0) - (a.ores[k] ?? 0);
    if (d) {
      ledger[`ore:${k}`] = d;
      reward.ores[k] = Math.round(d * 10) / 10;
    }
  }
  for (const k of Object.keys(b.shards)) {
    const d = (b.shards[k] ?? 0) - (a.shards[k] ?? 0);
    if (d) {
      ledger[`shard:${k}`] = d;
      reward.shards[k] = d;
    }
  }
  return { ledger, reward };
}

export function battleMsg(
  id: number,
  kind: 'farm' | 'boss' | 'tower',
  stage: string,
  tier: number,
  seed: number,
  r: IdleBattleResult,
  reward: (NonNullable<IdleBattleMsg['reward']> extends infer R ? Omit<R & object, 'leveled'> & { leveled: boolean } : never) | null,
  nextInSec?: number,
): IdleBattleMsg {
  return {
    id,
    kind,
    stage,
    tier,
    seed,
    winner: r.winner,
    seconds: r.seconds,
    wavesCleared: r.wavesCleared,
    stats: r.stats,
    entities: r.entities,
    events: r.events,
    reward,
    ...(nextInSec !== undefined ? { nextInSec } : {}),
  };
}

export const roundMap = (m: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.floor(v)]));
