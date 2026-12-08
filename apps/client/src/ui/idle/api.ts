/**
 * Lớp API client mỏng của UI idle. Màn chỉ biết `IdleApi` (dựng theo giao thức P4 `@dtl/shared` idle/protocol.ts: `IdleViewState`,
 * `IdleBattleMsg`, `IdleErr`); hôm nay là `createLocalIdleApi` (server giả cục bộ, dùng chung hàm kinh tế của shared), sau P4 thay bằng
 * `remoteIdleApi` nói chuyện với `HubRoom` cùng giao diện, màn không phải sửa. Lệnh trả `{ ok:false, err }` thay vì ném lỗi.
 */
import { useEffect, useReducer, useRef, useSyncExternalStore } from 'react';
import { getStageProbe } from './stageProbe';
import { autoPushStep, milestoneRows, pushCeiling } from './stagepage';
import { BANNER_REWARD, EXCHANGE, balanceOf, canAfford, dailyItems, exchangePrice, resetAt, type BannerReward, type ShopItemView } from './shop';
import type { ArenaApi } from './arena/arenaApi';
import type { SectApi } from './sect/sectApi';
import type { GiftApi } from './gift/giftApi';
import {
  IDLE_FORGE_BATCH_MAX,
  TACTIC_SLOTS,
  TOWER_MIN_LEVEL,
  alchView,
  companionClaimFirst,
  companionSet,
  companionUp,
  companionView,
  questGold,
  IDLE_LT_MODEL,
  modelOf,
  modelUnlocked,
  type IdleModelId,
  MILESTONE_TICKETS,
  applyReward,
  bossAt,
  canEnter,
  forgeOnce as forgeOnceShared,
  hashSeed,
  kmUpgrade,
  levelGates,
  levelUp,
  makeRng,
  newCharState,
  realmOfLevel,
  rewardScale,
  stageUnlocked,
  idleXpNeed,
  actionFarmReward,
  actionMinDurMs,
  actionTotals,
  hordeMinDurMs,
  hordeSchedule,
  hordeTotals,
  isHordePlan,
  type ActionPlan,
  type GearItem,
  type IdleBattleMsg,
  type IdleTowerBoardRow,
  type IdleCharState,
  type IdleErr,
  type IdleMeridian,
  type IdleTacticCond,
  type IdleTacticRule,
  type IdleViewState,
} from '@dtl/shared';
import { actionPlan, hordePlan } from '@dtl/content/idle-build';
import {
  IDLE_DATA,
  IDLE_STAGES,
  ITEM_SYS,
  OFFLINE_CAP_SEC,
  ORE_BY_REALM,
  type HarvestReport,
  buildOfState,
  farmProfile,
  powerOf,
  runBattle,
  stageOf,
} from './model';

export type ApiResult<T = object> = ({ ok: true } & T) | { ok: false; err: IdleErr };

/** Phần thưởng một Mốc Thưởng Ải (số hiển thị; sổ cái do server giữ). */
export interface MilestoneReward {
  linhThach: number;
  ores: Record<string, number>;
  shards?: Record<string, number>;
  /** Vé Quét Ải nhận thêm. */
  tickets?: number;
}

/** U3 (mock cục bộ, server chưa có — ghi chú u3-proto.md): Mốc Thưởng Ải. Tầng 0 = mốc Ải Chủ. */
export interface MilestoneApi {
  claimed(stage: string): number[];
  claim(stage: string, tier: number): Maybe<ApiResult<{ reward: MilestoneReward }>>;
}

/** U3 (mock cục bộ): Tự Đẩy Tầng (thắng 3 → lên, thua 2 → lùi). */
export interface AutoPushApi {
  on(): boolean;
  set(on: boolean): Maybe<ApiResult>;
}

/** Bảo Các (U8, mock cục bộ; ghi chú u8-shop-proto.md): chỉ tiền trong game. */
export interface ShopView {
  items: ShopItemView[];
  /** Mốc đổi mới kế (ms, giờ máy chủ). */
  resetAt: number;
  /** Đổi Khoáng: giá Linh Thạch lần kế, số Khoáng nhận, số lần còn trong ngày. */
  exchange: { price: number; ore: number; left: number };
  banner: { reward: BannerReward; claimed: boolean };
}
export interface ShopApi {
  view(): ShopView;
  buy(id: string): Maybe<ApiResult>;
  exchange(): Maybe<ApiResult>;
  claimBanner(): Maybe<ApiResult>;
}

export interface ForgeMade {
  item: GearItem;
  equipped: boolean;
}

type Maybe<T> = T | Promise<T>;

/** Mở trận chơi tay (`idle.action.start`, docs/handbook/action-mode.md). `low` = máy yếu/cảm ứng (ít quái sống cùng lúc). */
export interface ActionStartReq {
  mode: 'farm' | 'boss';
  stage: string;
  tier: number;
  pills?: string[];
  low?: boolean;
  /** Trận Biển Quái (`?play=horde`): server dựng kế hoạch bầy quái + bộ chiêu (docs/handbook/horde.md, mục H5). */
  horde?: boolean;
}
/** Kế hoạch + token một lần do server cấp; báo kết quả không sớm hơn `minDurMs` kể từ lúc mở. */
export interface ActionOpened {
  token: string;
  plan: ActionPlan;
  minDurMs: number;
}
/** Kết quả trận chơi tay client báo (`idle.action.finish`): server chỉ kiểm giới hạn rồi tự tính thưởng. */
export interface ActionClaimReq {
  token: string;
  won: boolean;
  kills: number;
  elites: number;
  bossKilled: boolean;
  durMs: number;
}
/** Thưởng do server tính (null = không có thưởng: thua Ải Chủ, chưa hạ quái nào). */
export type ActionReward = IdleBattleMsg['reward'];

/** Bản đồng bộ (API cục bộ/mock): kết quả trả ngay. */
export interface SyncIdleApi {
  view(): IdleViewState;
  subscribe(fn: () => void): () => void;
  /** Trận gần nhất (cày hoặc Ải Chủ) để HUD phát lại. */
  battle(): IdleBattleMsg | null;
  /** Rèn `count` (1..3) món vào ô. Trả các món và lực chiến trước/sau. */
  forge(slot: string, count: number): ApiResult<{ made: ForgeMade[]; lcBefore: number; lcAfter: number }>;
  km(line: keyof IdleMeridian, count?: number): ApiResult<{ levels: number }>;
  tactics(rules: IdleTacticRule[], ult?: { skill: string; when: IdleTacticCond }): ApiResult;
  farmStart(stage: string, tier: number): ApiResult;
  farmStop(): ApiResult;
  boss(stage: string, tier: number): ApiResult<{ battle: IdleBattleMsg }>;
  towerBoard(): ApiResult<{ rows: IdleTowerBoardRow[] }>;
  /** Chỉ bản cục bộ: chạy trận cày kế tiếp (server thật tự đẩy `IDLE_S.BATTLE` theo `nextInSec`). */
  tickFarm(): IdleBattleMsg | null;
  /** Thu Hoạch offline; `null` nếu chưa tới 1 phút kể từ lần trước. (Chưa có trong giao thức P4: chốt khi `OfflineService` xong.) */
  claimHarvest(): HarvestReport | null;
  /** Đổi model nhân vật (`lam_thon` từ cấp 30, `kiem_tu` lúc nào cũng được): chỉ là hình, lối chơi như nhau. */
  setModel(model: IdleModelId): ApiResult;
  milestones: MilestoneApi;
  autoPush: AutoPushApi;
  shop: ShopApi;
  scan(boss: string): ApiResult<{ reward: MilestoneReward }>;
  actionStart(o: ActionStartReq): ApiResult<ActionOpened>;
  actionFinish(o: ActionClaimReq): ApiResult<{ reward: ActionReward }>;
  /** Linh Bạn: cùng hàm shared + cùng giá Linh Thạch (`questGold`) như `IdleService` (economy.ts `companion`); không sổ cái (bộ nhớ). */
  compClaim(id: string): ApiResult;
  compSet(id: string): ApiResult;
  compUp(id: string): ApiResult;
}

/**
 * Giao diện màn dùng: lệnh có thể trả ngay (cục bộ) hoặc `Promise` (server thật qua `HubRoom`); màn luôn `await`.
 * `SyncIdleApi` gán được vào đây.
 */
export interface IdleApi {
  view(): IdleViewState;
  subscribe(fn: () => void): () => void;
  battle(): IdleBattleMsg | null;
  forge(slot: string, count: number): Maybe<ApiResult<{ made: ForgeMade[]; lcBefore: number; lcAfter: number }>>;
  /** Nâng `count` cấp (mặc định 1) một lệnh; `levels` = số cấp thật sự nâng (ít hơn khi hết Linh Thạch/chạm trần). */
  km(line: keyof IdleMeridian, count?: number): Maybe<ApiResult<{ levels: number }>>;
  tactics(rules: IdleTacticRule[], ult?: { skill: string; when: IdleTacticCond }): Maybe<ApiResult>;
  farmStart(stage: string, tier: number): Maybe<ApiResult>;
  farmStop(): Maybe<ApiResult>;
  boss(stage: string, tier: number, pills?: string[]): Maybe<ApiResult<{ battle: IdleBattleMsg }>>;
  /** Đạp Thiên Tháp: `start` mở lượt mới, sai thì đánh tầng kế. Chỉ có với server thật. `pills` = đan dùng cho tầng này (P7-2). */
  tower?(start: boolean, pills?: string[]): Maybe<ApiResult<{ battle: IdleBattleMsg }>>;
  /** Bảng Đạp Thiên Tháp của mùa (cả nhóm). Bản cục bộ trả vài dòng mẫu. */
  towerBoard?(): Maybe<ApiResult<{ rows: IdleTowerBoardRow[] }>>;
  /** Bản cục bộ chạy trận cày kế tiếp; bản server thật trả null (server tự đẩy trận). */
  tickFarm(): IdleBattleMsg | null;
  claimHarvest(): Maybe<HarvestReport | null>;
  /** Báo đã nhận báo cáo Thu Hoạch (server mới xóa). Bản cục bộ không cần. */
  ackHarvest?(): void;
  /** Đổi model nhân vật (Lâm Thồn từ cấp 30; server kiểm cấp). Vắng = server chưa hỗ trợ: nút đổi hình tắt. */
  setModel?(model: IdleModelId): Maybe<ApiResult>;
  /** true = nói chuyện với server thật. */
  readonly remote?: boolean;
  /** Tình trạng kết nối (chỉ bản server thật): `ok` / `retrying` (đang nối lại) / `lost` (hết lần thử). */
  readonly link?: { status(): 'ok' | 'retrying' | 'lost'; subscribe(fn: () => void): () => void; nextRetryAt?(): number | null; retryNow?(): void };
  /** Luận Đạo Đài (P6): có thì IdleApp hiện tab Luận Đạo. */
  arena?: ArenaApi;
  /** Tông Môn Ải Chủ + Nhật Ải Chủ (P7-6): có thì Thiên Thử hiện tab Tông Môn. */
  sect?: SectApi;
  /** Tặng Lễ / Đạo Hữu (P7-7): có thì Bảo Các hiện mục Tặng Lễ. */
  gift?: GiftApi;
  /** Mốc Thưởng Ải (U3): vắng = server chưa hỗ trợ, UI ẩn mục nhận thưởng. */
  milestones?: MilestoneApi;
  /** Tự Đẩy Tầng (U3): vắng = server chưa hỗ trợ, UI ẩn công tắc. */
  autoPush?: AutoPushApi;
  /** Bảo Các (U8): vắng = server chưa hỗ trợ, UI hiện chỗ giữ. */
  shop?: ShopApi;
  /** Quét Ải (U6): quét một Ải Chủ đã hạ, tốn 1 vé. Vắng = chưa hỗ trợ. */
  scan?(boss: string): Maybe<ApiResult<{ reward: MilestoneReward }>>;
  /** Đánh dấu đã xem Đồ Phổ mới (tắt chấm báo); server thật có. */
  seen?(what: 'bp'): void;
  /** Nhận rương Nhật Khóa/Tuần Khóa (P7-1). Vắng = bản cục bộ: UI ẩn nút Nhật Khóa. */
  questClaim?(kind: 'daily' | 'weekly', tier: number): Maybe<ApiResult>;
  /** Luyện Đan Phòng (P7-2): bắt đầu mẻ / thu mẻ. Vắng = bản cục bộ: UI ẩn. */
  alchStart?(slot: number, recipe: string, count: number): Maybe<ApiResult>;
  alchClaim?(slot: number): Maybe<ApiResult>;
  /** Linh Bạn (P7-4): nhận mẫu đầu / đặt đi cùng / nâng (hoặc mở bằng mảnh). Vắng = ẩn trang Linh Bạn. */
  compClaim?(id: string): Maybe<ApiResult>;
  compSet?(id: string): Maybe<ApiResult>;
  compUp?(id: string): Maybe<ApiResult>;
  /** Chế độ chơi tay: mở trận (kế hoạch + token). Vắng = chỉ phát lại. */
  actionStart?(o: ActionStartReq): Maybe<ApiResult<ActionOpened>>;
  /** Chế độ chơi tay: báo kết quả, nhận thưởng do server tính (lỗi `run_*`: docs/handbook/action-mode.md). */
  actionFinish?(o: ActionClaimReq): Maybe<ApiResult<{ reward: ActionReward }>>;
}

const GATES = levelGates(IDLE_DATA);
const fail = (err: IdleErr): { ok: false; err: IdleErr } => ({ ok: false, err });

export function createLocalIdleApi(now: () => number = Date.now, seed?: IdleCharState): SyncIdleApi {
  let st: IdleCharState = seed ?? { ...newCharState('kiem_tu', now()), linhThach: 600, ores: { kt_thanh_mach: 600 }, shards: Object.fromEntries(IDLE_DATA.blueprints.filter((b) => b.realm === 0).map((b) => [b.id, b.unlockShards])) };
  let counter = 1;
  let last: IdleBattleMsg | null = null;
  let viewCache: { s: IdleCharState; v: IdleViewState } | null = null;
  const subs = new Set<() => void>();
  const commit = (next: IdleCharState): void => {
    st = next;
    subs.forEach((f) => f());
  };
  const clone = (): IdleCharState => structuredClone(st);
  const rngOf = (tag: string): (() => number) => makeRng(hashSeed(tag, counter++, st.lastSettleTs));
  // U3 mock (bộ nhớ, không lưu): Mốc Thưởng đã nhận + Tự Đẩy Tầng
  const claimedMs: Record<string, number[]> = {};
  let autoOn = true;
  let streak = { win: 0, lose: 0 };
  let tickets = 2;
  const boughtShop = new Set<string>();
  let exchanged = 0;
  let bannerClaimed = false;
  // Chế độ chơi tay (mock): trận sống + token một lần; thưởng tính bằng cùng hàm shared như server (không kiểm đồng hồ/trần giờ).
  let actionRun: { token: string; mode: 'farm' | 'boss'; stage: string; tier: number; total: number; elites: number } | null = null;

  function view(): IdleViewState {
    if (viewCache && viewCache.s === st) return viewCache.v;
    const b = buildOfState(st);
    const v: IdleViewState = {
      path: st.path,
      ...(st.model ? { model: st.model } : {}),
      level: st.level,
      tuVi: st.tuVi,
      tuViNeed: st.level >= 47 ? 0 : idleXpNeed(st.level),
      linhThach: st.linhThach,
      ores: st.ores,
      shards: st.shards,
      items: st.items,
      km: st.km,
      tactics: b.tactics,
      ...(b.ult ? { ult: b.ult } : {}),
      best: st.best,
      bossDone: st.bossDone,
      farm: st.farm ? { stage: st.farm.stage, tier: st.farm.tier } : null,
      tickets,
      tower: { season: 0, seasonEndsAt: 0, seasonBest: st.tower?.floor ?? 0, allTime: st.tower?.allTime ?? 0, runNext: 0, minLevel: TOWER_MIN_LEVEL },
      // túi đan + trạng thái Luyện Đan (chỉ để hàng chọn đan hiện ở trang xem / `?idle=mock`; lò luyện vẫn chỉ có ở API server: `alchStart` không có ở đây)
      ...(st.bag ? { bag: st.bag } : {}),
      alch: alchView(st, IDLE_DATA, now()),
      // Linh Bạn: cùng hình `view.companion` của server (`companionView`), để trang xem / `?idle=mock` mở được tab Linh Bạn (cấp ≥ 24)
      companion: companionView(st, IDLE_DATA, now()),
      lc: powerOf(b),
      now: now(),
      lastReq: -1,
    };
    viewCache = { s: st, v };
    return v;
  }

  function finishBattle(n: IdleCharState, kind: 'farm' | 'boss', stage: string, tier: number, r: NonNullable<ReturnType<typeof runBattle>>): IdleBattleMsg {
    const s = stageOf(stage);
    const before = { tuVi: n.tuVi, linhThach: n.linhThach, ores: { ...n.ores }, shards: { ...n.shards }, level: n.level };
    let gained = { tuVi: 0, linhThach: 0 };
    if (r.winner === 'A') {
      if (kind === 'boss') {
        const bd = bossAt(IDLE_DATA, stage, tier);
        if (bd && !n.bossDone.includes(bd.id)) {
          n.bossDone.push(bd.id);
          applyReward(n, ITEM_SYS, bd.firstClear, 1, 1, rngOf('boss'), ORE_BY_REALM);
        }
        n.best[stage] = Math.max(n.best[stage] ?? 0, tier);
      } else {
        applyReward(n, ITEM_SYS, s.reward, 1, rewardScale(s, tier), rngOf('farm'), ORE_BY_REALM);
        n.best[stage] = Math.max(n.best[stage] ?? 0, tier);
      }
      gained = { tuVi: n.tuVi - before.tuVi, linhThach: n.linhThach - before.linhThach };
      levelUp(n, GATES);
    }
    const diff = (a: Record<string, number>, b: Record<string, number>): Record<string, number> => {
      const o: Record<string, number> = {};
      for (const k of Object.keys(b)) if ((b[k] ?? 0) - (a[k] ?? 0) > 0) o[k] = Math.floor((b[k] ?? 0) - (a[k] ?? 0));
      return o;
    };
    return {
      id: counter++,
      kind,
      stage,
      tier,
      seed: 0,
      winner: r.winner,
      seconds: r.seconds,
      wavesCleared: r.wavesCleared,
      stats: r.stats,
      entities: r.entities,
      events: r.events,
      reward:
        r.winner === 'A'
          ? { tuVi: Math.round(gained.tuVi), linhThach: Math.round(gained.linhThach), ores: diff(before.ores, n.ores), shards: diff(before.shards, n.shards), leveled: n.level > before.level }
          : null,
      nextInSec: kind === 'farm' ? 3 : undefined,
    };
  }

  return {
    view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    battle: () => last,
    towerBoard() {
      // Demo cục bộ: kỷ lục của mình xen vài đạo hữu mẫu để thấy bảng.
      const mine = st.tower?.floor ?? 0;
      const rows = [
        { name: 'Mặc Tử Hàn', floor: 31, mine: false },
        { name: 'Lạc Thanh Vân', floor: 18, mine: false },
        { name: 'Bạn', floor: mine, mine: true },
      ]
        .filter((r) => r.floor >= 1)
        .sort((a, b) => b.floor - a.floor)
        .map((r, i) => ({ rank: i + 1, ...r }));
      return { ok: true, rows };
    },
    setModel(model) {
      // Giống server (`forge.ts#changeModel`): chỉ đổi hình; giữ hướng tu, Pháp Lệnh, tuyệt chiêu và mọi tiến trình.
      if (model === modelOf(st)) return fail('same_model');
      if (!modelUnlocked(st.level, model)) return fail('level');
      const n = clone();
      if (model === IDLE_LT_MODEL) n.model = IDLE_LT_MODEL;
      else delete n.model;
      commit(n);
      return { ok: true };
    },
    forge(slot, count) {
      if (!Number.isInteger(count) || count < 1 || count > IDLE_FORGE_BATCH_MAX) return fail('bad_msg');
      const lcBefore = view().lc.lc;
      const n = clone();
      const made: ForgeMade[] = [];
      for (let i = 0; i < count; i++) {
        const r = forgeOnceShared(n, IDLE_DATA, ITEM_SYS, slot, rngOf('forge'));
        if (!r.ok) {
          if (made.length === 0) return fail(({ slot: 'slot', locked: 'locked', ore: 'ore', linhThach: 'linh_thach' } as const)[r.err]);
          break;
        }
        made.push({ item: r.item, equipped: r.equipped });
      }
      commit(n);
      return { ok: true, made, lcBefore, lcAfter: view().lc.lc };
    },
    km(line, count = 1) {
      const n = clone();
      let levels = 0;
      let why: 'cap' | 'linh_thach' | null = null;
      for (let i = 0; i < Math.max(1, Math.min(count, 100)); i++) {
        const r = kmUpgrade(n, line);
        if (r !== 'ok') {
          why = r === 'cap' ? 'cap' : 'linh_thach';
          break;
        }
        levels++;
      }
      if (levels === 0) return fail(why ?? 'linh_thach');
      commit(n);
      return { ok: true, levels };
    },
    tactics(rules, ult) {
      if (rules.length > TACTIC_SLOTS) return fail('bad_msg');
      const known = new Set(buildOfState({ ...st, tactics: [] }).skills.map((s) => s.id));
      if (rules.some((r) => !known.has(r.skill)) || (ult && !known.has(ult.skill))) return fail('skill');
      commit({ ...st, tactics: rules, ult });
      return { ok: true };
    },
    farmStart(stage, tier) {
      const s = IDLE_STAGES.find((x) => x.id === stage);
      if (!s) return fail('bad_msg');
      if (!stageUnlocked(st, IDLE_DATA, s)) return fail('locked');
      if (!canEnter(st, IDLE_DATA, s, tier)) return fail('tier');
      commit({ ...st, farm: { stage, tier, batch: 0 } });
      return { ok: true };
    },
    farmStop() {
      if (!st.farm) return fail('no_farm');
      commit({ ...st, farm: null });
      return { ok: true };
    },
    boss(stage, tier) {
      const s = IDLE_STAGES.find((x) => x.id === stage);
      const bd = s && bossAt(IDLE_DATA, stage, tier);
      if (!s || !bd) return fail('bad_msg');
      if (!stageUnlocked(st, IDLE_DATA, s) || (st.best[stage] ?? 0) < bd.tier) return fail('locked');
      if (st.bossDone.includes(bd.id)) return fail('boss_done');
      const r = runBattle(st, stage, tier, true, hashSeed('bossrun', stage, tier, counter++));
      if (!r) return fail('bad_msg');
      const n = clone();
      const battle = finishBattle(n, 'boss', stage, tier, r);
      last = battle;
      commit(n);
      return { ok: true, battle };
    },
    tickFarm() {
      if (!st.farm) return null;
      const { stage, tier } = st.farm;
      const r = runBattle(st, stage, tier, false, hashSeed('farmrun', stage, tier, counter++));
      if (!r) return null;
      const n = clone();
      const battle = finishBattle(n, 'farm', stage, tier, r);
      if (autoOn && n.farm) {
        const step = autoPushStep({ tier: n.farm.tier, ...streak }, battle.winner === 'A', pushCeiling(n as unknown as IdleViewState, stageOf(stage)));
        streak = { win: step.win, lose: step.lose };
        n.farm = { ...n.farm, tier: step.tier };
      }
      last = battle;
      commit(n);
      return battle;
    },
    actionStart(o) {
      const s = IDLE_STAGES.find((x) => x.id === o.stage);
      if (!s) return fail('locked');
      if (o.mode === 'boss') {
        const bd = bossAt(IDLE_DATA, o.stage, o.tier);
        if (!bd) return fail('locked');
        if (!stageUnlocked(st, IDLE_DATA, s) || (st.best[o.stage] ?? 0) < bd.tier) return fail('tier');
        if (st.bossDone.includes(bd.id)) return fail('boss_done');
      } else if (!canEnter(st, IDLE_DATA, s, o.tier)) return fail(stageUnlocked(st, IDLE_DATA, s) ? 'tier' : 'locked');
      const popts = { mode: o.mode, stage: o.stage, tier: o.tier, seed: hashSeed('action', o.stage, o.tier, counter++), ...(o.low ? { low: true } : {}) };
      const plan = o.horde ? hordePlan(buildOfState(st), popts) : actionPlan(buildOfState(st), popts);
      if (!plan) return fail('internal');
      if (o.mode === 'farm' && !(st.farm && st.farm.stage === o.stage && st.farm.tier === o.tier)) commit({ ...st, farm: { stage: o.stage, tier: o.tier, batch: 0 } });
      // Biển Quái: cùng luật server (tổng gồm quái lính, thời lượng tối thiểu theo lịch sinh)
      const horde = isHordePlan(plan) && plan.horde.total > 0 ? plan : null;
      const tot = horde ? hordeTotals(horde) : actionTotals(plan);
      const token = (counter++).toString(16).padStart(32, '0');
      actionRun = { token, mode: o.mode, stage: o.stage, tier: o.tier, total: tot.total, elites: tot.elites };
      return { ok: true, token, plan, minDurMs: horde ? hordeMinDurMs(hordeSchedule(horde), tot.total, tot.elites) : actionMinDurMs(tot.total) };
    },
    actionFinish(o) {
      const run = actionRun;
      if (!run || run.token !== o.token) return fail('run_token');
      actionRun = null;
      if (o.kills > run.total || o.elites > run.elites || (o.won && (run.mode === 'boss' ? !o.bossKilled : o.kills !== run.total))) return fail('bad_msg');
      const s = stageOf(run.stage);
      const n = clone();
      const before = { tuVi: n.tuVi, linhThach: n.linhThach, ores: { ...n.ores }, shards: { ...n.shards }, level: n.level };
      if (run.mode === 'farm') {
        const r = actionFarmReward(o.kills, run.total);
        if (r.times > 0) applyReward(n, ITEM_SYS, s.reward, r.times, rewardScale(s, run.tier) * r.scaleMul, rngOf('action'), ORE_BY_REALM);
        if (o.won) n.best[run.stage] = Math.max(n.best[run.stage] ?? 0, run.tier);
      } else if (o.won) {
        const bd = bossAt(IDLE_DATA, run.stage, run.tier);
        if (bd && !n.bossDone.includes(bd.id)) {
          n.bossDone.push(bd.id);
          applyReward(n, ITEM_SYS, bd.firstClear, 1, 1, rngOf('boss'), ORE_BY_REALM);
        }
      }
      levelUp(n, GATES);
      const diff = (a: Record<string, number>, b: Record<string, number>): Record<string, number> => {
        const d: Record<string, number> = {};
        for (const k of Object.keys(b)) if ((b[k] ?? 0) - (a[k] ?? 0) >= 1) d[k] = Math.floor((b[k] ?? 0) - (a[k] ?? 0));
        return d;
      };
      const got = run.mode === 'farm' ? o.kills > 0 : o.won;
      const reward: ActionReward = got
        ? { tuVi: Math.round(n.tuVi - before.tuVi), linhThach: Math.round(n.linhThach - before.linhThach), ores: diff(before.ores, n.ores), shards: diff(before.shards, n.shards), leveled: n.level > before.level }
        : null;
      commit(n);
      return { ok: true, reward };
    },
    // Linh Bạn (mock cục bộ, chỉ trang xem / test): mỗi lệnh chạy đúng hàm shared server dùng trên bản sao trạng thái, lỗi `comp_*` y như server.
    compClaim(id) {
      const n = clone();
      const r = companionClaimFirst(n, id);
      if (r !== 'ok') return fail(r);
      commit(n);
      return { ok: true };
    },
    compSet(id) {
      const n = clone();
      const r = companionSet(n, id, now());
      if (r !== 'ok') return fail(r);
      commit(n);
      return { ok: true };
    },
    compUp(id) {
      const n = clone();
      const r = companionUp(n, id, (min) => questGold(IDLE_DATA, n.level, min));
      if (r !== 'ok') return fail(r);
      commit(n);
      return { ok: true };
    },
    milestones: {
      claimed: (stage) => [...(claimedMs[stage] ?? [])],
      claim(stage, tier) {
        const s = stageOf(stage);
        const row = milestoneRows(view(), s, claimedMs[stage] ?? []).find((x) => x.tier === tier);
        if (!row || !row.reached || row.claimed) return fail('locked');
        const sc = rewardScale(s, tier || s.tiers);
        const reward: MilestoneReward = {
          linhThach: Math.round(10 * (s.reward.linhThach ?? 0) * sc),
          ores: Object.fromEntries(Object.entries(s.reward.ores ?? {}).map(([k, [a, b]]) => [k, Math.max(1, Math.floor(((a + b) / 2) * 5 * sc))])),
        };
        const n = clone();
        n.linhThach += reward.linhThach;
        for (const [k, c] of Object.entries(reward.ores)) n.ores[k] = (n.ores[k] ?? 0) + c;
        const tk = MILESTONE_TICKETS[tier] ?? 0;
        tickets += tk;
        reward.tickets = tk;
        (claimedMs[stage] ??= []).push(tier);
        commit(n);
        return { ok: true, reward };
      },
    },
    autoPush: {
      on: () => autoOn,
      set(on) {
        autoOn = on;
        streak = { win: 0, lose: 0 };
        commit(clone());
        return { ok: true };
      },
    },
    scan(bossId) {
      const b = IDLE_DATA.bosses.find((x) => x.id === bossId);
      if (!b || !st.bossDone.includes(bossId)) return fail('not_done');
      if (tickets < 1) return fail('ticket');
      const rw = b.repeat ?? b.firstClear;
      const reward: MilestoneReward = {
        linhThach: Math.round(rw.linhThach ?? 0),
        ores: Object.fromEntries(Object.entries(rw.ores ?? {}).map(([k, [a, c]]) => [k, Math.max(1, Math.floor((a + c) / 2))])),
        tickets: 0,
      };
      const n = clone();
      n.linhThach += reward.linhThach;
      for (const [k, c] of Object.entries(reward.ores)) n.ores[k] = (n.ores[k] ?? 0) + c;
      tickets--;
      commit(n);
      return { ok: true, reward };
    },
    shop: {
      view: () => ({
        items: dailyItems(view()).map((i) => ({ ...i, bought: boughtShop.has(i.id) })),
        resetAt: resetAt(now()),
        exchange: { price: exchangePrice(exchanged), ore: EXCHANGE.ore, left: Math.max(0, EXCHANGE.cap - exchanged) },
        banner: { reward: BANNER_REWARD, claimed: bannerClaimed },
      }),
      buy(id) {
        const it = dailyItems(view()).find((x) => x.id === id);
        if (!it || boughtShop.has(id)) return fail('locked');
        if (!canAfford(balanceOf(view()), it)) return fail(it.cur === 'linhThach' ? 'linh_thach' : 'locked');
        const n = clone();
        if (it.cur === 'linhThach') n.linhThach -= it.price;
        else n.ores['dao_bai'] = (n.ores['dao_bai'] ?? 0) - it.price;
        if (it.kind === 'stone') n.linhThach += it.qty;
        else if (it.kind === 'ore') n.ores[it.ref!] = (n.ores[it.ref!] ?? 0) + it.qty;
        else n.shards[it.ref!] = (n.shards[it.ref!] ?? 0) + it.qty;
        boughtShop.add(id);
        commit(n);
        return { ok: true };
      },
      exchange() {
        if (exchanged >= EXCHANGE.cap) return fail('locked');
        const price = exchangePrice(exchanged);
        if (st.linhThach < price) return fail('linh_thach');
        const n = clone();
        const ore = ORE_BY_REALM[Math.min(realmOfLevel(n.level), ORE_BY_REALM.length - 1)]!;
        n.linhThach -= price;
        n.ores[ore] = (n.ores[ore] ?? 0) + EXCHANGE.ore;
        exchanged++;
        commit(n);
        return { ok: true };
      },
      claimBanner() {
        if (bannerClaimed) return fail('locked');
        const n = clone();
        const ore = ORE_BY_REALM[Math.min(realmOfLevel(n.level), ORE_BY_REALM.length - 1)]!;
        n.linhThach += BANNER_REWARD.stone;
        n.ores[ore] = (n.ores[ore] ?? 0) + BANNER_REWARD.ore;
        bannerClaimed = true;
        commit(n);
        return { ok: true };
      },
    },
    claimHarvest() {
      const t = now();
      const raw = Math.max(0, (t - st.lastSettleTs) / 1000);
      if (raw < 60) return null;
      const seconds = Math.min(raw, OFFLINE_CAP_SEC);
      const n = clone();
      const target = n.farm ?? { stage: IDLE_STAGES[0]!.id, tier: Math.max(1, Math.min(10, (n.best[IDLE_STAGES[0]!.id] ?? 0) + 1)), batch: 0 };
      let tier = target.tier;
      let prof = farmProfile(n, target.stage, tier, hashSeed('harvest', st.lastSettleTs));
      let fellBack = false;
      // thua nhiều: lùi về tầng thấp nhất còn thắng ≥ 90% (idle-design mục 8)
      while (prof.win < 0.5 && tier > 1) {
        tier--;
        fellBack = true;
        prof = farmProfile(n, target.stage, tier, hashSeed('harvest', st.lastSettleTs));
        if (prof.win >= 0.9) break;
      }
      const runs = prof.win > 0 ? Math.floor(seconds / prof.cycle) : 0;
      const wins = Math.floor(runs * prof.win);
      const s = stageOf(target.stage);
      const before = { tuVi: n.tuVi, linhThach: n.linhThach, ores: { ...n.ores }, shards: { ...n.shards }, level: n.level };
      let gained = { tuVi: 0, linhThach: 0 };
      if (wins > 0) {
        applyReward(n, ITEM_SYS, s.reward, wins, rewardScale(s, tier), makeRng(hashSeed('offline', n.lastSettleTs)), ORE_BY_REALM);
        gained = { tuVi: n.tuVi - before.tuVi, linhThach: n.linhThach - before.linhThach };
        levelUp(n, GATES);
      }
      n.lastSettleTs = t;
      const diff = (a: Record<string, number>, b: Record<string, number>): Record<string, number> => {
        const o: Record<string, number> = {};
        for (const k of Object.keys(b)) if ((b[k] ?? 0) - (a[k] ?? 0) >= 1) o[k] = Math.floor((b[k] ?? 0) - (a[k] ?? 0));
        return o;
      };
      commit(n);
      return {
        seconds,
        capped: raw > OFFLINE_CAP_SEC,
        runs,
        stage: target.stage,
        tier,
        fellBack,
        tuVi: Math.round(gained.tuVi),
        linhThach: Math.round(gained.linhThach),
        ores: diff(before.ores, n.ores),
        shards: diff(before.shards, n.shards),
        levelsGained: n.level - before.level,
      };
    },
  };
}

let singleton: IdleApi | null = null;
/** API dùng chung cả ứng dụng. */
export function idleApi(): IdleApi {
  return (singleton ??= createLocalIdleApi());
}
export function setIdleApi(a: IdleApi): void {
  singleton = a;
}

/** Trạng thái hiện tại; render lại khi API báo đổi. */
export function useIdleView(api: IdleApi = idleApi()): IdleViewState {
  const live = useSyncExternalStore(api.subscribe, api.view);
  // Chống lộ kết quả: trong lúc sân khấu còn phát lại trận Ải Chủ/Tháp/Luận Đạo, giữ trạng thái cũ (cấp, Lực chiến, thưởng); phát xong mới cập nhật.
  const held = useRef(live);
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const busy = getStageProbe()?.replaying?.() === true;
  if (!busy) held.current = live;
  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => bump(), 250);
    return () => window.clearInterval(id);
  }, [busy]);
  return held.current;
}
