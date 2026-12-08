// Giao thức client ↔ server của game idle (P4). Client chỉ gửi Ý ĐỊNH; server quyết định mọi thứ (sim, thưởng, rèn).
// Mọi tin client đi qua `parseIdleMsg` (kiểm kiểu, miền giá trị, độ dài) trước khi vào `IdleService`.
// Tin có `reqId` nhận phản hồi `S.RES` cùng `reqId`. SSOT: docs/handbook/idle-design.md mục 14.
import { TACTIC_COND_KINDS, TACTIC_SLOTS, type IdleTacticCond, type IdleTacticRule } from './types';
import type { IdleBattleStats, IdleEntityInfo, IdleEvent, IdleWinner } from './simtypes';
import { IDLE_GEAR_SLOTS, type GearItem, type IdleMeridian } from './gear';
import { isIdleModel, type IdleModelId } from './economy';
import type { IdleBadges, IdleTabLocks } from './ladder';
import type { IdleQuestView, QuestKind } from './quest';
import type { IdleAlchView } from './alchemy';
import type { IdleCompanionView } from './companion';
import type { ShopView } from './shop';
import type { ActionPlan } from '../action/types';

/** Tên room Colyseus của hub idle. */
export const ROOM_IDLE = 'idle';
/** Room sân khấu 3D (Đài Thí Luyện) của `?game=idle`: chỉ cảnh + nhân vật, không phải phòng tập (xem server `rooms/idleStage.ts`). */
export const ROOM_IDLE_STAGE = 'idle_stage';

/** Tin client → server. */
export const IDLE_C = {
  /** Xin ảnh chụp trạng thái đầy đủ. */
  STATE: 'idle.state',
  FARM_START: 'idle.farm.start',
  FARM_STOP: 'idle.farm.stop',
  /** Đổi Pháp Lệnh (4 khe + ult). */
  TACTICS: 'idle.tactics',
  FORGE: 'idle.forge',
  KM: 'idle.km',
  /** Thử Ải Chủ một lần. */
  BOSS: 'idle.boss',
  /** Xem báo cáo Thu Hoạch offline chưa xác nhận (null nếu không có). */
  HARVEST: 'idle.harvest',
  /** Xác nhận đã nhận báo cáo Thu Hoạch (server mới xóa báo cáo; rớt mạng trước đó thì lần sau vẫn nhận lại). */
  HARVEST_ACK: 'idle.harvest.ack',
  /** Đạp Thiên Tháp: `start` mở lượt mới từ tầng 1, ngược lại đánh tiếp tầng kế của lượt đang chạy. */
  TOWER: 'idle.tower',
  /** Đổi model nhân vật (`IDLE_MODELS`, CHỈ hình): `lam_thon` từ cấp `IDLE_LT_UNLOCK_LEVEL`, đổi qua lại tự do; chiêu/Pháp Lệnh/chỉ số không đổi. Thay `idle.path` cũ (08/12). */
  MODEL: 'idle.model',
  /** Bảng Đạp Thiên Tháp của mùa hiện tại (cả nhóm); trả qua `IDLE_S.TOWER_BOARD`. */
  TOWER_BOARD: 'idle.tower.board',
  /** Lệnh GM chỉ dev/QA (`IDLE_DEV_GM=1`, tắt khi production): level, gold, ore, tower, pvp, stage, boss, herb, friend, shard, tinvat. Tắt thì trả `gm_off`. */
  GM: 'idle.gm',
  /** Nhận Mốc Thưởng của một Ải (`tier` 5/10/15/20, 0 = mốc Ải Chủ), một lần mỗi mốc. */
  MILESTONE: 'idle.ms.claim',
  /** Bật/tắt Tự Đẩy Tầng. */
  AUTO: 'idle.farm.auto',
  /** Quét một Ải Chủ đã hạ (tốn 1 vé `ve_quet`). */
  SCAN: 'idle.scan',
  /** Đánh dấu đã xem (tắt chấm báo): hiện chỉ `bp` = mọi Đồ Phổ đang mở. */
  SEEN: 'idle.seen',
  /** Nhận rương Nhật Khóa/Tuần Khóa (`kind`, bậc `tier` 1..3). */
  QUEST_CLAIM: 'idle.quest.claim',
  /** Luyện Đan Phòng: bắt đầu mẻ (`slot` 0..2, `recipe`, `count` 1..3) / thu mẻ đã xong. */
  ALCH_START: 'idle.alch.start',
  ALCH_CLAIM: 'idle.alch.claim',
  /** Linh Bạn (P7-3): nhận mẫu đầu miễn phí / đặt bạn đi cùng / nâng cấp (hoặc mở mẫu bằng mảnh). */
  COMP_CLAIM: 'idle.comp.claim',
  COMP_SET: 'idle.comp.set',
  COMP_UP: 'idle.comp.up',
  /** Bảo Các thật: mua một ô Hằng Ngày (`id`) / Đổi Khoáng / nhận Gói Đạo Hữu Mới. Chỉ tiền trong game. */
  SHOP_BUY: 'idle.shop.buy',
  SHOP_EXCHANGE: 'idle.shop.exchange',
  SHOP_BANNER: 'idle.shop.banner',
  /**
   * Chế độ chơi tay (docs/handbook/action-mode.md): xin mở một trận (`mode` farm|boss ở Ải/Tầng, `pills` chỉ với boss, `low` = ít quái sống cùng lúc,
   * `horde` = trận Biển Quái: server tự dựng kế hoạch bầy quái + bộ chiêu, docs/handbook/horde.md mục H5).
   * Server kiểm điều kiện vào như cày/Ải Chủ, trả `IDLE_S.ACTION {phase:'start', token, plan}`.
   */
  ACTION_START: 'idle.action.start',
  /** Báo kết quả trận chơi tay (client quyết, server kiểm giới hạn rồi cấp thưởng); trả `IDLE_S.ACTION {phase:'finish', reward}`. */
  ACTION_FINISH: 'idle.action.finish',
} as const;

/** Tin server → client. */
export const IDLE_S = {
  STATE: 'idle.s.state',
  RES: 'idle.s.res',
  /** Nhật ký một trận để phát lại. */
  BATTLE: 'idle.s.battle',
  TOWER_BOARD: 'idle.s.tower.board',
  /** Chế độ chơi tay: kế hoạch + token khi mở trận, phần thưởng khi kết thúc (`IdleActionMsg`). */
  ACTION: 'idle.s.action',
} as const;

export type IdleErr =
  | 'bad_msg'
  | 'rate'
  | 'locked'
  | 'tier'
  | 'busy'
  | 'slot'
  | 'ore'
  | 'linh_thach'
  | 'cap'
  | 'skill'
  | 'no_farm'
  | 'boss_done'
  | 'tower_over'
  | 'same_model'
  | 'gm_off'
  | 'level'
  | 'ms_unreached'
  | 'ms_claimed'
  | 'ms_bad'
  | 'not_done'
  | 'ticket'
  | 'q_bad'
  | 'q_claimed'
  | 'q_unmet'
  | 'alch_locked'
  | 'alch_bad'
  | 'alch_busy'
  | 'alch_herb'
  | 'alch_gold'
  | 'alch_cap'
  | 'alch_wait'
  | 'alch_empty'
  | 'no_pill'
  | 'comp_locked'
  | 'comp_bad'
  | 'comp_have'
  | 'comp_none'
  | 'comp_lock'
  | 'comp_max'
  | 'comp_shard'
  | 'comp_gold'
  | 'shop_bought'
  | 'shop_coin'
  | 'shop_cap'
  | 'shop_gone'
  | 'shop_have'
  /** Chơi tay: token sai/đã dùng/hết hạn. */
  | 'run_token'
  /** Chơi tay: trận ngắn hơn mức tối thiểu hoặc đồng hồ server chưa trôi đủ (giữ token, thử lại được). */
  | 'run_fast'
  /** Chơi tay: vượt số trận mỗi giờ. */
  | 'run_cap'
  /** Chơi tay: đang có trận sống chưa kết thúc. */
  | 'run_live'
  | 'internal';

export interface IdleViewState {
  path: string;
  /** Model nhân vật (chỉ hình; không có = Kiếm tu theo giới). */
  model?: 'lam_thon';
  level: number;
  tuVi: number;
  tuViNeed: number;
  linhThach: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
  items: Record<string, GearItem>;
  km: IdleMeridian;
  tactics: IdleTacticRule[];
  ult?: { skill: string; when: IdleTacticCond };
  best: Record<string, number>;
  bossDone: string[];
  /** `streak`: số trận thắng/thua liên tiếp ở Tầng đang cày (Tự Đẩy Tầng). */
  farm: { stage: string; tier: number; streak?: { win: number; lose: number } } | null;
  /** Đạp Thiên Tháp: kỷ lục mùa/toàn thời, mùa hiện tại, tầng kế của lượt đang chạy (0 = không có lượt). */
  tower: { season: number; seasonEndsAt: number; seasonBest: number; allTime: number; runNext: number; minLevel: number; settled?: { season: number; floor: number; linhThach: number; ores: number } };
  /** Lực chiến hiện tại (DPS đo 30 s vào bù nhìn, EHP, LC). */
  lc: { dps: number; ehp: number; lc: number };
  // Các trường U3 dưới đây do server LUÔN gửi; để optional chỉ vì client cục bộ/mock (`ui/idle/api.ts`) chưa điền.
  /** Mốc Thưởng đã nhận theo Ải: id Ải → các Tầng mốc đã nhận (mốc Ải Chủ = 0). */
  stageMilestones?: Record<string, number[]>;
  /** Tự Đẩy Tầng (mặc định bật). */
  autoPush?: boolean;
  /** Lực chiến của từng Ải Chủ (hiển thị chip LC; công thức `bossPower`). */
  bossLc?: Record<string, number>;
  /** Số vé Quét Ải đang có. */
  tickets?: number;
  /** Khóa tab (server là nguồn sự thật) và chấm báo. */
  locks?: IdleTabLocks;
  badges?: IdleBadges;
  /** Nguyên liệu "túi": Tín Vật, Đạo Bài, Dược Liệu, đan… (id → số lượng). */
  bag?: Record<string, number>;
  /** Nhật Khóa / Tuần Khóa (P7-1). */
  quest?: IdleQuestView;
  /** Luyện Đan Phòng (P7-2). */
  alch?: IdleAlchView;
  /** Linh Bạn (P7-3). */
  companion?: IdleCompanionView;
  /** Bảo Các (server thật). */
  shop?: ShopView;
  /** Giờ máy chủ (ms) lúc gửi. */
  now: number;
  /** `reqId` lớn nhất server đã áp: client đánh số tiếp từ `lastReq + 1`. */
  lastReq: number;
}

/** Một món vừa rèn (kết quả `idle.forge`). */
export interface IdleForgeMade {
  item: GearItem;
  /** Đã mặc (tốt hơn món đang mặc). */
  equipped: boolean;
}

/** Báo cáo Thu Hoạch offline (từ `settleOffline`). */
export interface IdleHarvestReport {
  seconds: number;
  capped: boolean;
  runs: number;
  stage: string;
  tier: number;
  fellBack: boolean;
  tuVi: number;
  linhThach: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
  levelsGained: number;
}

export interface IdleRes {
  reqId: number;
  ok: boolean;
  err?: IdleErr;
  /** `idle.forge`: các món vừa rèn. */
  made?: IdleForgeMade[];
  /** `idle.harvest`: báo cáo (null = không có gì để nhận). */
  harvest?: IdleHarvestReport | null;
  /** `idle.km`: số cấp đã nâng (có thể ít hơn `count` khi hết Linh Thạch/chạm trần). */
  levels?: number;
  /** `idle.milestone` / `idle.scan`: phần thưởng thực nhận (cùng dạng `IdleBattleMsg.reward`, thêm `tickets`). */
  reward?: { tuVi: number; linhThach: number; ores: Record<string, number>; shards: Record<string, number>; tickets: number; leveled: boolean };
}

export interface IdleBattleMsg {
  /** Số thứ tự trận trong phiên (tăng dần). */
  id: number;
  kind: 'farm' | 'boss' | 'tower';
  stage: string;
  tier: number;
  seed: number;
  winner: IdleWinner;
  seconds: number;
  wavesCleared: number;
  stats: IdleBattleStats;
  entities: IdleEntityInfo[];
  events: IdleEvent[];
  /** Phần thưởng thực nhận (số liệu hiển thị; sổ cái do server giữ). */
  reward: { tuVi: number; linhThach: number; ores: Record<string, number>; shards: Record<string, number>; leveled: boolean } | null;
  /** Hẹn trận kế (giây) khi đang cày liên tục. */
  nextInSec?: number;
  /** `kind = 'tower'`: `tier` = tầng; `over` = lượt kết thúc (thua hoặc hết tầng); `newBest` = vượt kỷ lục mùa. */
  tower?: { floor: number; over: boolean; newBest: boolean; hpFrac: number };
}

/** Tin `IDLE_S.ACTION` của chế độ chơi tay. */
export type IdleActionMsg =
  | { phase: 'start'; reqId: number; token: string; plan: ActionPlan; minDurMs: number }
  | { phase: 'finish'; reqId: number; token: string; won: boolean; kills: number; reward: IdleBattleMsg['reward'] };

export type IdleClientMsg =
  | { t: typeof IDLE_C.STATE }
  | { t: typeof IDLE_C.FARM_START; reqId: number; stage: string; tier: number }
  | { t: typeof IDLE_C.FARM_STOP; reqId: number }
  | { t: typeof IDLE_C.TACTICS; reqId: number; tactics: IdleTacticRule[]; ult?: { skill: string; when: IdleTacticCond } }
  | { t: typeof IDLE_C.FORGE; reqId: number; slot: string; count: number }
  | { t: typeof IDLE_C.KM; reqId: number; line: keyof IdleMeridian; count?: number }
  | { t: typeof IDLE_C.BOSS; reqId: number; stage: string; tier: number; pills?: string[] }
  | { t: typeof IDLE_C.HARVEST; reqId: number }
  | { t: typeof IDLE_C.HARVEST_ACK; reqId: number }
  | { t: typeof IDLE_C.TOWER; reqId: number; start: boolean; pills?: string[] }
  | { t: typeof IDLE_C.MODEL; reqId: number; model: IdleModelId }
  | { t: typeof IDLE_C.TOWER_BOARD; reqId: number }
  | { t: typeof IDLE_C.GM; reqId: number; cmd: IdleGmCmd; n: number; id?: string }
  | { t: typeof IDLE_C.MILESTONE; reqId: number; stage: string; tier: number }
  | { t: typeof IDLE_C.AUTO; reqId: number; on: boolean }
  | { t: typeof IDLE_C.SCAN; reqId: number; boss: string }
  | { t: typeof IDLE_C.SEEN; reqId: number; what: 'bp' }
  | { t: typeof IDLE_C.QUEST_CLAIM; reqId: number; kind: QuestKind; tier: number }
  | { t: typeof IDLE_C.ALCH_START; reqId: number; slot: number; recipe: string; count: number }
  | { t: typeof IDLE_C.ALCH_CLAIM; reqId: number; slot: number }
  | { t: typeof IDLE_C.COMP_CLAIM | typeof IDLE_C.COMP_SET | typeof IDLE_C.COMP_UP; reqId: number; id: string }
  | { t: typeof IDLE_C.SHOP_BUY; reqId: number; id: string }
  | { t: typeof IDLE_C.SHOP_EXCHANGE | typeof IDLE_C.SHOP_BANNER; reqId: number }
  | { t: typeof IDLE_C.ACTION_START; reqId: number; mode: 'farm' | 'boss'; stage: string; tier: number; pills?: string[]; low?: boolean; horde?: boolean }
  | { t: typeof IDLE_C.ACTION_FINISH; reqId: number; token: string; won: boolean; kills: number; elites: number; bossKilled: boolean; durMs: number };

const ID_RE = /^[a-z][a-z0-9_]{0,47}$/;
const isId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v);
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Số nhỏ nhất/lớn nhất của `reqId` (client tự đánh số tăng dần). */
/** Lệnh GM idle: `level` (đặt cấp 1–47), `gold` (+Linh Thạch), `ore` (+Khoáng `id`), `tower` (đặt kỷ lục mùa), `pvp` (đặt Đạo Vị, làm mới lượt),
 * `stage` (`id` Ải, `n` Tầng: nâng Tầng cao nhất đã thắng lên ít nhất `n`, không quá số Tầng của Ải),
 * `boss` (`id` Ải Chủ: đánh dấu đã hạ + nâng Tầng cao nhất của Ải tới Tầng chặn; không phát thưởng),
 * `herb` (+`n` Dược Liệu `id` — mặc định loại hợp cấp — để thử Luyện Đan Phòng), `friend` (tạo nhân vật thử tên `id` để Tặng Lễ có đạo hữu),
 * `shard` (+`n` mảnh Linh Bạn `id` — id mẫu `lb_*` — để thử mở/nâng Linh Bạn),
 * `tinvat` (+`n` Tín Vật để thử Tặng Lễ). */
export const IDLE_GM_CMDS = ['level', 'gold', 'ore', 'tower', 'pvp', 'stage', 'boss', 'herb', 'friend', 'shard', 'tinvat'] as const;
export type IdleGmCmd = (typeof IDLE_GM_CMDS)[number];

export const IDLE_REQ_MAX = 2 ** 31 - 1;
export const IDLE_FORGE_BATCH_MAX = 3;
/** `idle.km` nâng tối đa bấy nhiêu cấp một lệnh (trần Kinh Mạch ≤ 90/tuyến; dừng sớm khi hết Linh Thạch hoặc chạm trần). */
export const IDLE_KM_BATCH_MAX = 100;
export const IDLE_TIER_MAX = 200;
/** Token trận chơi tay: 16 byte ngẫu nhiên dạng hex. */
const ACTION_TOKEN_RE = /^[0-9a-f]{32}$/;
/** Trần thô của số quái/thời lượng client báo (kiểm chặt theo kế hoạch ở server). */
export const IDLE_ACTION_KILLS_MAX = 10_000;
export const IDLE_ACTION_DUR_MAX_MS = 60 * 60 * 1000;

export function parseCond(v: unknown): IdleTacticCond | null {
  if (!isObj(v) || typeof v.kind !== 'string' || !(TACTIC_COND_KINDS as readonly string[]).includes(v.kind)) return null;
  const kind = v.kind as IdleTacticCond['kind'];
  const out: IdleTacticCond = { kind };
  if (v.n !== undefined) {
    if (typeof v.n !== 'number' || !Number.isFinite(v.n) || v.n < 0 || v.n > 100) return null;
    out.n = v.n;
  }
  if (v.mark !== undefined) {
    if (!isId(v.mark)) return null;
    out.mark = v.mark;
  }
  if (kind === 'targets_gte' && !(Number.isInteger(out.n) && (out.n as number) >= 2)) return null;
  if ((kind === 'hp_below' || kind === 'mp_gte') && !(typeof out.n === 'number' && out.n > 0 && out.n < 1)) return null;
  if (kind === 'mark_has' && !out.mark) return null;
  return out;
}

function parseRules(v: unknown): IdleTacticRule[] | null {
  if (!Array.isArray(v) || v.length > TACTIC_SLOTS) return null;
  const out: IdleTacticRule[] = [];
  const slots = new Set<number>();
  for (const r of v) {
    if (!isObj(r) || !isInt(r.slot, 0, TACTIC_SLOTS - 1) || !isId(r.skill) || slots.has(r.slot)) return null;
    const when = parseCond(r.when);
    if (!when) return null;
    slots.add(r.slot);
    out.push({ slot: r.slot, skill: r.skill, when });
  }
  return out;
}

/** Danh sách id đan kèm tin đánh (≤ 2, id hợp lệ); vắng = rỗng; sai kiểu = null. */
function parsePills(v: unknown): string[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 2 || !v.every(isId)) return null;
  return v as string[];
}

/** Kiểm một tin từ client. Trả null nếu sai kiểu/miền giá trị (server từ chối và đếm vi phạm). */
export function parseIdleMsg(type: string, payload: unknown): IdleClientMsg | null {
  if (type === IDLE_C.STATE) return { t: IDLE_C.STATE };
  if (!isObj(payload) || !isInt(payload.reqId, 0, IDLE_REQ_MAX)) return null;
  const reqId = payload.reqId;
  switch (type) {
    case IDLE_C.FARM_START:
      if (!isId(payload.stage) || !isInt(payload.tier, 1, IDLE_TIER_MAX)) return null;
      return { t: type, reqId, stage: payload.stage, tier: payload.tier };
    case IDLE_C.BOSS: {
      if (!isId(payload.stage) || !isInt(payload.tier, 1, IDLE_TIER_MAX)) return null;
      const pills = parsePills(payload.pills);
      if (pills === null) return null;
      return { t: type, reqId, stage: payload.stage, tier: payload.tier, ...(pills.length ? { pills } : {}) };
    }
    case IDLE_C.ACTION_START: {
      if ((payload.mode !== 'farm' && payload.mode !== 'boss') || !isId(payload.stage) || !isInt(payload.tier, 1, IDLE_TIER_MAX)) return null;
      if (payload.low !== undefined && typeof payload.low !== 'boolean') return null;
      if (payload.horde !== undefined && typeof payload.horde !== 'boolean') return null;
      const pills = parsePills(payload.pills);
      if (pills === null || (pills.length > 0 && payload.mode !== 'boss')) return null;
      return {
        t: type,
        reqId,
        mode: payload.mode,
        stage: payload.stage,
        tier: payload.tier,
        ...(pills.length ? { pills } : {}),
        ...(payload.low ? { low: true } : {}),
        ...(payload.horde ? { horde: true } : {}),
      };
    }
    case IDLE_C.ACTION_FINISH: {
      const p = payload;
      if (typeof p.token !== 'string' || !ACTION_TOKEN_RE.test(p.token) || typeof p.won !== 'boolean' || typeof p.bossKilled !== 'boolean') return null;
      if (!isInt(p.kills, 0, IDLE_ACTION_KILLS_MAX) || !isInt(p.elites, 0, IDLE_ACTION_KILLS_MAX) || !isInt(p.durMs, 0, IDLE_ACTION_DUR_MAX_MS)) return null;
      return { t: type, reqId, token: p.token, won: p.won, kills: p.kills, elites: p.elites, bossKilled: p.bossKilled, durMs: p.durMs };
    }
    case IDLE_C.ALCH_START:
      if (!isInt(payload.slot, 0, 2) || !isId(payload.recipe) || !isInt(payload.count, 1, 3)) return null;
      return { t: type, reqId, slot: payload.slot, recipe: payload.recipe, count: payload.count };
    case IDLE_C.SHOP_BUY:
      if (!isId(payload.id)) return null;
      return { t: type, reqId, id: payload.id };
    case IDLE_C.SHOP_EXCHANGE:
    case IDLE_C.SHOP_BANNER:
      return { t: type, reqId };
    case IDLE_C.COMP_CLAIM:
    case IDLE_C.COMP_SET:
    case IDLE_C.COMP_UP:
      if (!isId(payload.id)) return null;
      return { t: type, reqId, id: payload.id };
    case IDLE_C.ALCH_CLAIM:
      if (!isInt(payload.slot, 0, 2)) return null;
      return { t: type, reqId, slot: payload.slot };
    case IDLE_C.FARM_STOP:
    case IDLE_C.HARVEST:
    case IDLE_C.HARVEST_ACK:
      return { t: type, reqId };
    case IDLE_C.TOWER_BOARD:
      return { t: type, reqId };
    case IDLE_C.GM: {
      if (typeof payload.cmd !== 'string' || !(IDLE_GM_CMDS as readonly string[]).includes(payload.cmd) || !isInt(payload.n, 0, 1_000_000_000)) return null;
      if (payload.id !== undefined && !isId(payload.id)) return null;
      return { t: type, reqId, cmd: payload.cmd as IdleGmCmd, n: payload.n, ...(payload.id !== undefined ? { id: payload.id } : {}) };
    }
    case IDLE_C.MODEL:
      if (!isIdleModel(payload.model)) return null;
      return { t: type, reqId, model: payload.model };
    case IDLE_C.MILESTONE:
      if (!isId(payload.stage) || !isInt(payload.tier, 0, 20)) return null;
      return { t: type, reqId, stage: payload.stage, tier: payload.tier };
    case IDLE_C.AUTO:
      if (typeof payload.on !== 'boolean') return null;
      return { t: type, reqId, on: payload.on };
    case IDLE_C.SCAN:
      if (!isId(payload.boss)) return null;
      return { t: type, reqId, boss: payload.boss };
    case IDLE_C.QUEST_CLAIM:
      if ((payload.kind !== 'daily' && payload.kind !== 'weekly') || !isInt(payload.tier, 1, 3)) return null;
      return { t: type, reqId, kind: payload.kind, tier: payload.tier };
    case IDLE_C.SEEN:
      if (payload.what !== 'bp') return null;
      return { t: type, reqId, what: 'bp' };
    case IDLE_C.TOWER: {
      if (typeof payload.start !== 'boolean') return null;
      const pills = parsePills(payload.pills);
      if (pills === null) return null;
      return { t: type, reqId, start: payload.start, ...(pills.length ? { pills } : {}) };
    }
    case IDLE_C.TACTICS: {
      const tactics = parseRules(payload.tactics);
      if (!tactics) return null;
      let ult: { skill: string; when: IdleTacticCond } | undefined;
      if (payload.ult !== undefined) {
        const u = payload.ult;
        const when = isObj(u) ? parseCond(u.when) : null;
        if (!isObj(u) || !isId(u.skill) || !when) return null;
        ult = { skill: u.skill, when };
      }
      return { t: type, reqId, tactics, ...(ult ? { ult } : {}) };
    }
    case IDLE_C.FORGE:
      if (typeof payload.slot !== 'string' || !(IDLE_GEAR_SLOTS as readonly string[]).includes(payload.slot) || !isInt(payload.count, 1, IDLE_FORGE_BATCH_MAX)) return null;
      return { t: type, reqId, slot: payload.slot, count: payload.count };
    case IDLE_C.KM:
      if (payload.line !== 'cong' && payload.line !== 'thu' && payload.line !== 'menh') return null;
      if (payload.count !== undefined && !isInt(payload.count, 1, IDLE_KM_BATCH_MAX)) return null;
      return { t: type, reqId, line: payload.line, count: (payload.count as number | undefined) ?? 1 };
    default:
      return null;
  }
}
