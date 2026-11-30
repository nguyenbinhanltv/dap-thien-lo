// Tông Môn Ải Chủ (boss tuần dùng chung) + Nhật Ải Chủ (boss ngày, một mình) — P7-5. Logic chung + giao thức. SSOT: docs/handbook/idle-design.md mục 6.6.
// Điểm một lượt = % máu boss đã gây (boss dựng theo cảnh giới người đánh) nên cấp 12 và cấp 44 cùng thước. Công Trạng chỉ là điểm xếp hạng tuần, KHÔNG phải tiền.
import { questDayOf, questGold, questWeekOf, questWeekEnd, TIN_VAT_ID } from './quest';
import { herbOfTier, herbTierOf } from './alchemy';
import type { IdleData } from './validate';

export const SECT_MIN_LEVEL = 16;
export const SECT_DAILY_ATTEMPTS = 3;
export const SECT_GAP_MS = 3000;
export const SECT_MAX_SEC = 90;
export const SECT_BOARD_SIZE = 20;
/** Số lượt tối thiểu để nhận thưởng hạ boss / cuối tuần. */
export const SECT_KILL_MIN_ATTEMPTS = 3;
export const SECT_WEEK_MIN_ATTEMPTS = 5;
/** Người đánh tham chiếu gây ≈ 4% máu boss mỗi lượt; mục tiêu nhóm = 55% số lượt tối đa của nhóm hoạt động. */
export const SECT_F_REF = 0.04;
export const SECT_TARGET_FRAC = 0.55;
export const SECT_MIN_ACTIVE = 3;
/** Máu boss theo cảnh giới (0..8), hiệu chỉnh bằng `pnpm idle:sect` để f_ref ≈ `SECT_F_REF`. */
export const SECT_BOSS_HP: readonly number[] = [1e6, 1.2e6, 2.4e6, 5.4e6, 9.0e6, 13.7e6, 20.6e6, 27.2e6, 38e6];

export const SECT_BOSSES = ['sb_hac_lan_cu_mang', 'sb_co_tuong_thiet_khoi', 'sb_vong_dang_quy_mau'] as const;
export const sectBossOfWeek = (week: number): string => SECT_BOSSES[((week % 3) + 3) % 3] as string;
export const sectWeekOf = questWeekOf;
export const sectDayOf = questDayOf;
export const sectWeekEnd = questWeekEnd;

/** Điểm (Công Trạng) của một lượt, tính theo phần nghìn máu boss. */
export const sectMilli = (f: number): number => (Number.isFinite(f) ? Math.max(0, Math.min(1000, Math.floor(f * 1000))) : 0);
/** Mục tiêu chung (phần nghìn máu boss, cộng dồn mọi người): `N × 21 lượt × f_ref × 0,55`. */
export const sectTargetMilli = (nActive: number): number => Math.round(Math.max(SECT_MIN_ACTIVE, nActive) * 7 * SECT_DAILY_ATTEMPTS * SECT_F_REF * SECT_TARGET_FRAC * 1000);

export interface SectReward {
  linhThach: number;
  mats: Record<string, number>;
}
const add = (m: Record<string, number>, k: string, n: number): void => {
  if (n) m[k] = (m[k] ?? 0) + n;
};

/** Mỗi lượt (≈ 1,5 trận cày + 1 Dược Liệu của cảnh giới). */
export function sectAttemptReward(data: Pick<IdleData, 'stages'>, level: number): SectReward {
  const mats: Record<string, number> = {};
  add(mats, herbOfTier(herbTierOf(level) + 1), 1);
  return { linhThach: questGold(data, level, 1.125), mats };
}
/** Hạ boss (cả nhóm), cho ai ≥ 3 lượt: Linh Thạch ≈ 10 phút cày + Tín Vật + Dược Liệu. */
export function sectKillReward(data: Pick<IdleData, 'stages'>, level: number): SectReward {
  const mats: Record<string, number> = {};
  add(mats, TIN_VAT_ID, 2);
  add(mats, herbOfTier(herbTierOf(level) + 1), 3);
  return { linhThach: questGold(data, level, 10), mats };
}
/** Cuối tuần: tham gia (≥ 5 lượt) Đạo Bài + Tín Vật; nửa trên thêm Dược Liệu bậc cao; top 3 thêm mảnh Linh Bạn. `rank` từ 1; `n` = số người xếp hạng. */
export function sectWeekReward(rank: number, n: number, attempts: number): SectReward | null {
  if (attempts < SECT_WEEK_MIN_ATTEMPTS) return null;
  const mats: Record<string, number> = {};
  add(mats, 'dao_bai', 3);
  add(mats, TIN_VAT_ID, 2);
  if (rank <= Math.ceil(n / 2)) add(mats, herbOfTier(3), 4);
  if (rank <= 3) add(mats, rank === 2 ? 'lb_da_dang_linh' : 'lb_thanh_phong_kiem_dong', 1);
  return { linhThach: 0, mats };
}
/** Nhật Ải Chủ: Dược Liệu + vé Quét; `shardRoll` (0..1, server bốc) < 10% thì thêm một mảnh Linh Bạn. */
export function dayBossReward(level: number, won: boolean, shardRoll: number): SectReward {
  const mats: Record<string, number> = {};
  add(mats, herbOfTier(herbTierOf(level) + 1), 2);
  add(mats, 've_quet', 1);
  if (won) add(mats, TIN_VAT_ID, 1);
  if (shardRoll < 0.1) add(mats, 'lb_thanh_phong_kiem_dong', 1);
  return { linhThach: 0, mats };
}

// ---- giao thức ----

export const SECT_C = {
  STATE: 'idle.sect.state',
  HIT: 'idle.sect.hit',
  BOARD: 'idle.sect.board',
  CLAIM: 'idle.sect.claim',
  DAY: 'idle.day.hit',
} as const;
export const SECT_S = {
  RES: 'idle.s.sect.res',
  STATE: 'idle.s.sect.state',
  BATTLE: 'idle.s.sect.battle',
  BOARD: 'idle.s.sect.board',
} as const;
export const isSectType = (type: string): boolean => type.startsWith('idle.sect.') || type === SECT_C.DAY;

export type SectErr = 'rate' | 'bad_msg' | 'gate' | 'busy' | 'attempts' | 'no_pill' | 'nothing' | 'done' | 'internal';

export type SectClientMsg =
  | { t: typeof SECT_C.STATE | typeof SECT_C.BOARD; reqId: number }
  | { t: typeof SECT_C.HIT | typeof SECT_C.DAY; reqId: number; pills?: string[] }
  | { t: typeof SECT_C.CLAIM; reqId: number; what: 'kill' | 'week' };

export interface SectView {
  week: number;
  boss: string;
  weekEndsAt: number;
  /** Phần nghìn máu boss đã gây (cả nhóm) / mục tiêu. */
  total: number;
  target: number;
  nActive: number;
  attemptsLeft: number;
  myScore: number;
  myAttempts: number;
  myRank: number;
  /** Hạ boss rồi và mình đủ lượt mà chưa nhận. */
  killReady: boolean;
  killClaimed: boolean;
  /** Thưởng tuần trước còn chờ nhận. */
  weekClaim: { week: number; rank: number } | null;
  dayDone: boolean;
  gate: { ok: boolean; minLevel: number };
  now: number;
}
export interface SectBoardRow {
  rank: number;
  name: string;
  score: number;
  attempts: number;
  mine: boolean;
}
export interface SectBattleMsg {
  /** `sect` = Tông Môn Ải Chủ, `day` = Nhật Ải Chủ. */
  kind: 'sect' | 'day';
  boss: string;
  seed: number;
  winner: 'A' | 'B' | 'timeout';
  seconds: number;
  /** Phần trăm máu boss đã gây (0..1) và điểm Công Trạng của lượt. */
  f: number;
  score: number;
  stats: unknown;
  entities: unknown;
  events: unknown;
  /** Tên tối đa 3 đạo hữu đánh gần nhất (vẽ bóng mực, chỉ trình bày). */
  echo: string[];
}
export interface SectRes {
  reqId: number;
  ok: boolean;
  err?: SectErr;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const ID_RE = /^[a-z][a-z0-9_]{0,47}$/;

export function parseSectMsg(type: string, payload: unknown): SectClientMsg | null {
  if (!isObj(payload) || typeof payload.reqId !== 'number' || !Number.isInteger(payload.reqId) || payload.reqId < 0 || payload.reqId > 2 ** 31 - 1) return null;
  const reqId = payload.reqId;
  switch (type) {
    case SECT_C.STATE:
    case SECT_C.BOARD:
      return { t: type, reqId };
    case SECT_C.HIT:
    case SECT_C.DAY: {
      const p = payload.pills;
      if (p !== undefined && (!Array.isArray(p) || p.length > 2 || !p.every((x) => typeof x === 'string' && ID_RE.test(x)))) return null;
      return { t: type, reqId, ...(Array.isArray(p) && p.length ? { pills: p as string[] } : {}) };
    }
    case SECT_C.CLAIM:
      if (payload.what !== 'kill' && payload.what !== 'week') return null;
      return { t: type, reqId, what: payload.what };
    default:
      return null;
  }
}
