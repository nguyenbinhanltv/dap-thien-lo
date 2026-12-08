// Giao thức Luận Đạo Đài (`idle.pvp.*`). Cùng mẫu với giao thức idle: client chỉ gửi Ý ĐỊNH kèm `reqId`; server dựng snapshot, ghép,
// chạy mô phỏng, thưởng. Mọi tin qua `parsePvpMsg` trước khi vào PvpService. Phản hồi: `IDLE_S.RES`-dạng `PvpRes` cùng `reqId`.
import type { IdleBattleStats, IdleEntityInfo, IdleEvent, IdleWinner } from '../simtypes';
import type { PvpTier } from './rating';
import type { PvpReward } from './rewards';

export const PVP_C = {
  STATE: 'idle.pvp.state',
  DEFENSE: 'idle.pvp.defense',
  LIST: 'idle.pvp.list',
  ATTACK: 'idle.pvp.attack',
  BOARD: 'idle.pvp.board',
  CLAIM: 'idle.pvp.claim',
} as const;

export const PVP_S = {
  STATE: 'idle.s.pvp.state',
  RES: 'idle.s.pvp.res',
  BATTLE: 'idle.s.pvp.battle',
  BOARD: 'idle.s.pvp.board',
} as const;

export type PvpErr = 'bad_msg' | 'rate' | 'gate' | 'attempts' | 'opponent' | 'locked' | 'no_defense' | 'nothing' | 'busy' | 'internal';

export interface PvpRes {
  reqId: number;
  ok: boolean;
  err?: PvpErr;
}

/** Một đối thủ gợi ý. `id` âm = Phân Ảnh (bot dựng từ hồ sơ cày, luôn gắn nhãn). */
export interface PvpOpponent {
  id: number;
  name: string;
  level: number;
  path: string;
  /** Model nhân vật (chỉ hình; không có = Kiếm tu). */
  model?: 'lam_thon';
  lc: number;
  rating: number;
  tier: PvpTier;
  ghost: boolean;
}

export interface PvpSeasonClaim {
  season: number;
  tier: PvpTier;
  rank: number;
  reward: PvpReward;
}

export interface PvpView {
  season: number;
  seasonEndsAt: number;
  gate: { ok: boolean; minLevel: number };
  rating: number;
  tier: PvpTier;
  wins: number;
  losses: number;
  attemptsLeft: number;
  defense: { lockedUntil: number; lc: number; ts: number } | null;
  opponents: PvpOpponent[];
  /** Mốc làm mới miễn phí kế tiếp (ms, giờ máy chủ). */
  canRefreshAt: number;
  /** Thưởng mùa trước đang chờ nhận (null = không có/đã nhận). */
  claim: PvpSeasonClaim | null;
  now: number;
}

export interface PvpRound {
  /** `false`: bên tấn công là phe A (lượt 1); `true`: đổi bên, tấn công là phe B (lượt 2). */
  swapped: boolean;
  winner: IdleWinner;
  seconds: number;
  stats: IdleBattleStats;
  entities: IdleEntityInfo[];
  events: IdleEvent[];
}

export interface PvpBattleMsg {
  matchId: string;
  rounds: PvpRound[];
  /** Kết quả chung cuộc cho bên tấn công. */
  won: boolean;
  /** Đạo Vị đổi và mới của bên tấn công. */
  ratingDelta: number;
  rating: number;
  reward: PvpReward;
  opp: { id: number; name: string; level: number; path: string; model?: 'lam_thon'; ghost: boolean; tier: PvpTier };
  attemptsLeft: number;
}

export interface PvpBoardRow {
  rank: number;
  name: string;
  rating: number;
  tier: PvpTier;
  wins: number;
  losses: number;
  mine: boolean;
}

export type PvpClientMsg =
  | { t: typeof PVP_C.STATE; reqId: number }
  | { t: typeof PVP_C.DEFENSE; reqId: number }
  | { t: typeof PVP_C.LIST; reqId: number; refresh: boolean }
  | { t: typeof PVP_C.ATTACK; reqId: number; opp: number }
  | { t: typeof PVP_C.BOARD; reqId: number }
  | { t: typeof PVP_C.CLAIM; reqId: number };

export const isPvpType = (type: string): boolean => type.startsWith('idle.pvp.');

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const REQ_MAX = 2 ** 31 - 1;
/** Id đối thủ trên dây: id nhân vật dương (an toàn) hoặc Phân Ảnh −1..−5. */
const OPP_MAX = 2 ** 31 - 1;

/** Kiểm tin Luận Đạo từ client. null = sai kiểu/miền giá trị. Trường thừa bị bỏ. */
export function parsePvpMsg(type: string, payload: unknown): PvpClientMsg | null {
  if (!isObj(payload) || typeof payload.reqId !== 'number' || !Number.isInteger(payload.reqId) || payload.reqId < 0 || payload.reqId > REQ_MAX) return null;
  const reqId = payload.reqId;
  switch (type) {
    case PVP_C.STATE:
    case PVP_C.DEFENSE:
    case PVP_C.BOARD:
    case PVP_C.CLAIM:
      return { t: type, reqId };
    case PVP_C.LIST:
      if (payload.refresh !== undefined && typeof payload.refresh !== 'boolean') return null;
      return { t: type, reqId, refresh: payload.refresh === true };
    case PVP_C.ATTACK: {
      const o = payload.opp;
      if (typeof o !== 'number' || !Number.isInteger(o) || o === 0 || o > OPP_MAX || o < -5) return null;
      return { t: type, reqId, opp: o };
    }
    default:
      return null;
  }
}
