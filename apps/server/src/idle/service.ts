// IdleService (P4): chạy mô phỏng CHÍNH THỨC và quyết định mọi thứ của game idle. Client chỉ gửi ý định (`IdleClientMsg`).
// Không biết Colyseus: nhận tin đã qua `parseIdleMsg`, trả phản hồi + nhật ký trận; HubRoom chỉ chuyển tiếp. Lưu qua `IdleStore`.
// Nguyên tắc: mọi thay đổi trạng thái đều clone → áp → `store.commit` (kiểm `seq`, khóa idempotency, sổ cái); commit thất bại thì bỏ phiên.
import {
  IDLE_C,
  IDLE_GEAR_SLOTS,
  applyReward,
  autoOf,
  autoPushStep,
  pushCeiling,
  badgesOf,
  bossAt,
  claimMilestone,
  claimedTiers,
  shopBuy,
  shopClaimBanner,
  shopExchange,
  shopView,
  companionClaimFirst,
  companionDef,
  TIN_VAT_ID,
  companionSet,
  companionUp,
  companionView,
  questGold,
  HERB_DROP_RATE,
  alchClaim,
  alchReadyCount,
  alchStart,
  alchView,
  applyPills,
  consumePills,
  herbOfTier,
  HERB_IDS,
  herbTierOf,
  pillsValid,
  questClaim,
  questEvent,
  questReadyCount,
  questView,
  newBlueprints,
  scanBoss,
  scanReward,
  tabLocks,
  canEnter,
  forgeOnce,
  kmUpgrade,
  levelGates,
  levelUp,
  makeRng,
  newCharState,
  rewardScale,
  simulateBattle,
  stageUnlocked,
  IDLE_PATHS,
  isFreshIdleChar,
  IDLE_SPECIAL_PATH,
  specialPathReady,
  TOWER_GAP_MS,
  TOWER_MAX_FLOOR,
  TOWER_MIN_LEVEL,
  pvpSeasonEnd,
  towerReward,
  towerSeasonBest,
  towerSeasonOf,
  towerSeasonReward,
  realmOfLevel,
  TOWER_BOARD_SIZE,
  type IdleTowerBoardRow,
  idleXpNeed,
  type IdleBattleMsg,
  type IdleBattleResult,
  type IdleBuild,
  type IdleCharState,
  type IdleClientMsg,
  type IdleData,
  type IdleErr,
  type IdleForgeMade,
  type IdleRes,
  type IdleViewState,
  type IdleStageDef,
} from '@dtl/shared';
import { createHmac, randomBytes } from 'node:crypto';
import { ITEM_SYS } from '@dtl/content';
import { IDLE_ORES } from '@dtl/content/idle';
import { bossBattle, buildOfState, idleSkillPool, IDLE_MARK_RULES, stageWaves, towerBattle } from '@dtl/content/idle-build';
import { bossPower, lcOf } from '@dtl/content/idle-measure';
import { log } from '../log';
import type { IdleCommitKind, IdleStore } from './store';

/** Hướng tu mở cho người chơi ở P2–P4 (có dữ liệu Pháp Lệnh mẫu). */
const ORE_BY_REALM: readonly string[] = IDLE_ORES.slice().sort((a, b) => a.realm - b.realm).map((o) => o.id);
/** Khoảng nghỉ giữa hai trận cày (giây) ngoài thời gian trận: tải màn, hiển thị thưởng. */
export const FARM_GAP_SEC = 3;
/** Thu Hoạch offline với Tự Đẩy Tầng: chỉ lên Tầng khi xác suất thắng ≥ ngưỡng này (điểm cân bằng của luật 3 thắng lên / 2 thua lùi). */
export const PUSH_WIN_PROB = 0.62;
/** Giãn cách tối thiểu giữa hai lần thử Ải Chủ (ms). */
export const BOSS_COOLDOWN_MS = 10_000;
const REQ_KEEP = 64;
/** Cửa sổ `reqId` hợp lệ so với `lastReq`. */
const REQ_WINDOW = 1000;

export interface IdleServiceDeps {
  store: IdleStore;
  data: IdleData;
  now?: () => number;
  /** Bí mật của server trộn vào mọi hạt RNG (client không đoán/mài được kết quả rèn, rơi, chí mạng). Mặc định ngẫu nhiên mỗi lần chạy. */
  secret?: string;
  /** Thu hoạch offline (worker DB cung cấp): nhận trạng thái vừa nạp, trả báo cáo và đã đổi `st` tại chỗ; null = không có gì. */
  settleOffline?: (st: IdleCharState, now: number) => { summary: Record<string, number> } | null;
  /** Gọi trước khi nạp trạng thái lúc vào hub (thu hoạch offline qua DB: `settleOffline` của idledb với `farmProfile`). Lỗi được bắt và ghi log. */
  beforeLoad?: (charId: number, now: number) => void;
  /** Bảng Tháp của mùa (SQLite): `{charId, name, floor}` giảm dần theo tầng. Không có thì bảng rỗng. */
  towerBoard?: (season: number, limit: number) => { charId: number; name: string; floor: number }[];
  /** Bật lệnh GM idle (`IDLE_DEV_GM`, dev/QA; không bao giờ ở production). */
  devGm?: boolean;
  /** Lệnh GM `pvp`: đặt Đạo Vị `rating` và làm mới lượt trong ngày của nhân vật (cần SQLite). */
  devPvp?: (charId: number, rating: number) => boolean;
  /** Lệnh GM `friend`: tạo nhân vật thử tên `name` (có trạng thái idle) để Tặng Lễ có đạo hữu. Trả false nếu trùng tên/lỗi. */
  devFriend?: (name: string) => boolean;
}

export interface IdleOutput {
  /** Phản hồi cho tin vừa xử lý (không có với tick). */
  res?: IdleRes;
  battles: IdleBattleMsg[];
  /** Bảng Tháp (chỉ với `idle.tower.board`). */
  towerBoard?: IdleTowerBoardRow[];
  /** Trạng thái đổi: nên gửi `S.STATE`. */
  stateChanged: boolean;
}

interface Session {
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
  lcSig: string;
  lc: IdleViewState['lc'];
}

const ok = (reqId: number): IdleRes => ({ reqId, ok: true });
const fail = (reqId: number, err: IdleErr): IdleRes => ({ reqId, ok: false, err });

export class IdleService {
  readonly sessions = new Map<number, Session>();
  /** Gọi khi một phiên bị bỏ vì commit thất bại: room đóng kết nối để client vào lại. */
  onDrop?: (charId: number) => void;
  private readonly gates: ReadonlyMap<number, string>;
  private readonly now: () => number;
  private readonly secret: string;
  /** Hồ sơ cày cho thu hoạch offline (xem `farmProfile`). */
  farmProfileOf(st: IdleCharState): FarmProfileOut | null {
    return farmProfile(st, this.deps.data, (...p) => this.seedOf(...p));
  }

  /** Hạt có khóa bí mật cho phần ngoài service (thu hoạch offline). */
  seedFor(...parts: (string | number)[]): number {
    return this.seedOf(...parts);
  }

  /** Hạt RNG dựng bằng HMAC-SHA256 khóa bí mật server: không đảo ngược được từ đầu ra, không lộ qua nhật ký trận. */
  private seedOf(...parts: (string | number)[]): number {
    return createHmac('sha256', this.secret).update(parts.join('|')).digest().readUInt32LE(0);
  }
  /** Mốc trận cày kế và lần thử Ải Chủ gần nhất theo nhân vật: sống qua lần vào/ra hub để vào lại không bỏ qua giãn cách. */
  private readonly nextAt = new Map<number, number>();
  private lastPrune = 0;
  /** Đồng hồ đo ngân sách nhịp bơm (ms, đơn điệu); test thay được. */
  clock: () => number = () => performance.now();
  private readonly bossAt = new Map<number, number>();
  /** Số trận chính thức đã chạy và tổng thời gian (ms) để đo tải (`stats()`). */
  private battlesRun = 0;
  private battleMs = 0;

  constructor(private readonly deps: IdleServiceDeps) {
    this.now = deps.now ?? Date.now;
    this.secret = deps.secret ?? randomBytes(16).toString('hex');
    this.gates = levelGates(deps.data);
  }

  stats(): { sessions: number; farming: number; battles: number; avgBattleMs: number } {
    let farming = 0;
    for (const s of this.sessions.values()) if (s.st.farm) farming++;
    return { sessions: this.sessions.size, farming, battles: this.battlesRun, avgBattleMs: this.battlesRun ? this.battleMs / this.battlesRun : 0 };
  }

  // ---- vòng đời ----

  /** Vào hub: nạp (hoặc tạo) trạng thái. `path` chỉ có tác dụng khi tạo mới. Phiên cũ của cùng nhân vật (nếu có) bị thay. */
  join(charId: number, path?: string): { state: IdleCharState; created: boolean; replaced: boolean } {
    const replaced = this.sessions.has(charId);
    if (replaced) this.sessions.delete(charId);
    const now = this.now();
    // Phiên đang sống bị thay (đăng nhập đôi): phiên cũ vừa chốt sổ trực tuyến, không thu hoạch offline chồng lên.
    if (this.deps.beforeLoad && !replaced) {
      try {
        this.deps.beforeLoad(charId, now);
      } catch (e) {
        log.error(`[idle] thu hoạch offline nhân vật ${charId} lỗi:`, e);
      }
    }
    let st = this.deps.store.load(charId);
    let created = false;
    if (!st) {
      const p = (IDLE_PATHS as readonly string[]).includes(path ?? '') ? (path as string) : IDLE_PATHS[0];
      st = this.deps.store.initial ? this.deps.store.initial(charId, p, now) : newCharState(p, now);
      if (!this.commit(charId, 'create', -1, null, st, {})) throw new Error('idle: tạo trạng thái thất bại');
      created = true;
    } else if (this.deps.settleOffline) {
      const next = structuredClone(st);
      const rep = this.deps.settleOffline(next, now);
      if (rep) {
        const c = this.commitNext(charId, 'offline', st, next, rep.summary);
        if (c) st = c;
      }
    }
    const settledAtJoin = this.settleTowerSeason(charId, st, now);
    st = settledAtJoin.st;
    this.sessions.set(charId, {
      charId,
      st,
      ...(settledAtJoin.settled ? { towerSettled: settledAtJoin.settled } : {}),
      nextBattleAt: Math.max(now, this.nextAt.get(charId) ?? 0),
      battleNo: 0,
      lastBossAt: this.bossAt.get(charId) ?? 0,
      tower: null,
      towerAt: 0,
      harvestPending: this.deps.store.peekReport?.(charId) != null,
      reqSeen: new Map(),
      lcSig: '',
      lc: { dps: 0, ehp: 0, lc: 0 },
    });
    return { state: st, created, replaced };
  }

  /** Rời hub: ghi mốc rời (cho thu hoạch offline). Farm giữ nguyên để offline tiếp tục. */
  leave(charId: number): void {
    const s = this.sessions.get(charId);
    if (!s) return;
    this.sessions.delete(charId);
    const next = structuredClone(s.st);
    next.lastSettleTs = this.now();
    this.commitNext(charId, 'leave', s.st, next, {});
  }

  /** Nạp lại trạng thái phiên từ store sau khi một hệ khác (Luận Đạo Đài) đổi Linh Thạch/Khoáng của nhân vật ngoài phiên. Không đổi `seq`. */
  reload(charId: number): boolean {
    const s = this.sessions.get(charId);
    const st = s && this.deps.store.load(charId);
    if (!s || !st) return false;
    s.st = st;
    s.lcSig = '';
    return true;
  }

  // ---- xem ----

  view(charId: number): IdleViewState | null {
    const s = this.sessions.get(charId);
    if (!s) return null;
    const st = s.st;
    const sig = JSON.stringify([st.level, st.items, st.km, st.tactics, st.ult, st.path, st.companion?.active, st.companion?.owned]);
    if (s.lcSig !== sig) {
      s.lc = lcOf(buildOfState(st));
      s.lcSig = sig;
    }
    return {
      path: st.path,
      level: st.level,
      tuVi: Math.floor(st.tuVi),
      tuViNeed: idleXpNeed(st.level),
      linhThach: Math.floor(st.linhThach),
      ores: roundMap(st.ores),
      shards: { ...st.shards },
      items: st.items,
      km: st.km,
      tactics: st.tactics,
      ...(st.ult ? { ult: st.ult } : {}),
      best: st.best,
      bossDone: st.bossDone,
      farm: st.farm ? { stage: st.farm.stage, tier: st.farm.tier, streak: { win: autoOf(st).w, lose: autoOf(st).l } } : null,
      pathLocked: !isFreshIdleChar(st),
      pathChange: { options: [...IDLE_PATHS], free: isFreshIdleChar(st), cost: 0 },
      tower: this.towerView(s),
      stageMilestones: this.milestonesView(st),
      autoPush: autoOf(st).push,
      bossLc: this.bossLc(),
      tickets: st.tickets ?? 0,
      locks: tabLocks(st),
      badges: { ...badgesOf(st, this.deps.data, s.harvestPending), quest: questReadyCount(this.deps.data, st, charId, this.now()), alch: alchReadyCount(st, this.now()), companion: companionBadge(st, this.deps.data, this.now()) },
      bag: { ...(st.bag ?? {}) },
      quest: questView(this.deps.data, st, charId, this.now()),
      alch: alchView(st, this.deps.data, this.now()),
      companion: companionView(st, this.deps.data, this.now()),
      shop: shopView(st, this.deps.data, this.now()),
      lc: { dps: Math.round(s.lc.dps), ehp: Math.round(s.lc.ehp), lc: Math.round(s.lc.lc) },
      now: this.now(),
      lastReq: st.lastReq,
    };
  }

  private milestonesView(st: IdleCharState): Record<string, number[]> {
    const out: Record<string, number[]> = {};
    for (const stage of this.deps.data.stages) if (stageUnlocked(st, this.deps.data, stage)) out[stage.id] = claimedTiers(st, stage.id);
    return out;
  }

  private bossLcCache?: Record<string, number>;
  /** Lực chiến mọi Ải Chủ: tính một lần (dữ liệu tĩnh). */
  private bossLc(): Record<string, number> {
    return (this.bossLcCache ??= Object.fromEntries(this.deps.data.bosses.map((b) => [b.id, bossPower(b.id)])));
  }

  // ---- ý định ----

  handle(charId: number, msg: IdleClientMsg): IdleOutput {
    const s = this.sessions.get(charId);
    if (!s) return { res: fail('reqId' in msg ? msg.reqId : 0, 'internal'), battles: [], stateChanged: false };
    if (msg.t === IDLE_C.STATE) return { battles: [], stateChanged: true };
    const seen = s.reqSeen.get(msg.reqId);
    if (seen) return { res: seen, battles: [], stateChanged: false };
    // reqId phải tăng và không nhảy quá xa (chống khóa vĩnh viễn bằng reqId khổng lồ).
    if (msg.reqId <= s.st.lastReq || msg.reqId > s.st.lastReq + REQ_WINDOW) return { res: fail(msg.reqId, 'bad_msg'), battles: [], stateChanged: false };
    const out = this.dispatch(s, msg);
    const res = out.res as IdleRes;
    s.reqSeen.set(msg.reqId, res);
    if (s.reqSeen.size > REQ_KEEP) s.reqSeen.delete(s.reqSeen.keys().next().value as number);
    return out;
  }

  /**
   * Chạy các trận cày đến hạn. Gọi định kỳ (~500 ms). Mỗi nhịp có NGÂN SÁCH thời gian (`budgetMs`, mặc định 8 ms): chạy phiên trễ hạn nhất
   * trước, hết ngân sách thì dừng, phần còn lại vẫn đến hạn và được chạy ở nhịp sau (trận tới chậm vài trăm ms khi đông, chấp nhận). Nhờ vậy
   * 100 phiên cùng bắt đầu không dồn thành một nhịp trăm ms; mỗi phiên chạy xong tự lệch pha vì `nextBattleAt` tính từ lúc nó được chạy.
   * Luôn chạy ít nhất một trận mỗi nhịp (không đói). Phần dọn `nextAt` của phiên đã rời quá hạn làm mỗi phút một lần.
   */
  tick(budgetMs = 8): Array<{ charId: number; battle: IdleBattleMsg; stateChanged: boolean }> {
    const now = this.now();
    const out: Array<{ charId: number; battle: IdleBattleMsg; stateChanged: boolean }> = [];
    if (now - this.lastPrune >= 60_000) {
      this.lastPrune = now;
      for (const [id, at] of this.nextAt) if (at <= now) this.nextAt.delete(id); // đã quá hạn: `join` dùng max(now, ·) nên giữ cũng vô nghĩa
    }
    const due: Session[] = [];
    for (const s of this.sessions.values()) if (s.st.farm && now >= s.nextBattleAt) due.push(s);
    due.sort((x, y) => x.nextBattleAt - y.nextBattleAt || x.charId - y.charId);
    const t0 = this.clock();
    for (const s of due) {
      if (out.length > 0 && this.clock() - t0 >= budgetMs) break;
      try {
        const b = this.runFarm(s, now);
        if (b) out.push({ charId: s.charId, battle: b, stateChanged: true });
      } catch (e) {
        s.nextBattleAt = now + 30_000;
        log.error(`[idle] trận cày của nhân vật ${s.charId} lỗi:`, e);
      }
    }
    return out;
  }

  // ---- nội bộ ----

  private stage(id: string): IdleStageDef | undefined {
    return this.deps.data.stages.find((x) => x.id === id);
  }

  private dispatch(s: Session, msg: Exclude<IdleClientMsg, { t: typeof IDLE_C.STATE }>): IdleOutput {
    const none = (res: IdleRes, changed = false): IdleOutput => ({ res, battles: [], stateChanged: changed });
    const rid = msg.reqId;
    switch (msg.t) {
      case IDLE_C.FARM_START: {
        const stage = this.stage(msg.stage);
        if (!stage) return none(fail(rid, 'locked'));
        if (!canEnter(s.st, this.deps.data, stage, msg.tier)) return none(fail(rid, stageUnlocked(s.st, this.deps.data, stage) ? 'tier' : 'locked'));
        if (s.st.farm && s.st.farm.stage === stage.id && s.st.farm.tier === msg.tier) return none(ok(rid));
        const next = structuredClone(s.st);
        next.farm = { stage: stage.id, tier: msg.tier, batch: 0 };
        if (next.auto) next.auto = { ...next.auto, w: 0, l: 0 };
        next.lastReq = rid;
        if (!this.apply(s, 'farm_ctl', next, {})) return none(fail(rid, 'internal'));
        s.nextBattleAt = Math.max(s.nextBattleAt, this.now());
        return none(ok(rid), true);
      }
      case IDLE_C.FARM_STOP: {
        if (!s.st.farm) return none(fail(rid, 'no_farm'));
        const next = structuredClone(s.st);
        next.farm = null;
        next.lastReq = rid;
        if (!this.apply(s, 'farm_ctl', next, {})) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.TACTICS: {
        const pool = idleSkillPool(s.st.path, s.st.level);
        const used = new Set<string>();
        for (const r of msg.tactics) {
          const sk = pool.get(r.skill);
          if (!sk || sk.ult || used.has(r.skill)) return none(fail(rid, 'skill'));
          used.add(r.skill);
        }
        if (msg.ult) {
          const sk = pool.get(msg.ult.skill);
          if (!sk || !sk.ult || used.has(msg.ult.skill)) return none(fail(rid, 'skill'));
        }
        if (JSON.stringify([s.st.tactics, s.st.ult ?? null]) === JSON.stringify([msg.tactics, msg.ult ?? null])) return none(ok(rid));
        const next = structuredClone(s.st);
        next.tactics = msg.tactics;
        if (msg.ult) next.ult = msg.ult;
        else delete next.ult;
        next.lastReq = rid;
        if (!this.apply(s, 'tactics', next, {})) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.FORGE: {
        const next = structuredClone(s.st);
        const rng = makeRng(this.seedOf('forge', s.charId, s.st.seq, msg.slot));
        let made = 0;
        const madeList: IdleForgeMade[] = [];
        let firstErr: IdleErr = 'internal';
        const before = snapshot(next);
        const delta: Record<string, number> = {};
        for (let i = 0; i < (msg.count ?? 1); i++) {
          const r = forgeOnce(next, this.deps.data, ITEM_SYS, msg.slot, rng);
          if (!r.ok) {
            if (made === 0) firstErr = r.err === 'linhThach' ? 'linh_thach' : r.err;
            break;
          }
          made++;
          madeList.push({ item: r.item, equipped: r.equipped });
          delta.forge = (delta.forge ?? 0) + 1;
          const ik = `item:${r.item.slot}:q${r.item.q}:i${r.item.ilvl}${r.equipped ? ':worn' : ':kept'}`;
          delta[ik] = (delta[ik] ?? 0) + 1;
        }
        if (made === 0) return none(fail(rid, firstErr));
        questEvent(next, s.charId, this.now(), 'forge', made);
        Object.assign(delta, diff(before, snapshot(next)).ledger);
        next.lastReq = rid;
        if (!this.apply(s, 'forge', next, delta)) return none(fail(rid, 'internal'));
        return none({ reqId: rid, ok: true, made: madeList }, true);
      }
      case IDLE_C.KM: {
        const next = structuredClone(s.st);
        const before = next.linhThach;
        let levels = 0;
        let firstErr: IdleErr = 'internal';
        for (let i = 0; i < (msg.count ?? 1); i++) {
          const r = kmUpgrade(next, msg.line);
          if (r !== 'ok') {
            if (levels === 0) firstErr = r === 'cap' ? 'cap' : 'linh_thach';
            break;
          }
          levels++;
        }
        if (levels === 0) return none(fail(rid, firstErr));
        questEvent(next, s.charId, this.now(), 'km', levels);
        next.lastReq = rid;
        if (!this.apply(s, 'km', next, { linhThach: next.linhThach - before, kmLevels: levels })) return none(fail(rid, 'internal'));
        return none({ reqId: rid, ok: true, levels }, true);
      }
      case IDLE_C.QUEST_CLAIM: {
        const next = structuredClone(s.st);
        const r = questClaim(next, this.deps.data, s.charId, this.now(), msg.kind, msg.tier);
        if (r !== 'ok') return none(fail(rid, r));
        next.lastReq = rid;
        const d: Record<string, number> = {};
        if (next.linhThach !== s.st.linhThach) d.linhThach = next.linhThach - s.st.linhThach;
        const dt = (next.tickets ?? 0) - (s.st.tickets ?? 0);
        if (dt) d.ticket = dt;
        for (const [k, v] of Object.entries(next.bag ?? {})) if (v !== (s.st.bag?.[k] ?? 0)) d[`mat:${k}`] = v - (s.st.bag?.[k] ?? 0);
        if (!this.apply(s, 'quest', next, d)) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.SHOP_BUY:
      case IDLE_C.SHOP_EXCHANGE:
      case IDLE_C.SHOP_BANNER: {
        const next = structuredClone(s.st);
        const now = this.now();
        const r = msg.t === IDLE_C.SHOP_BUY ? shopBuy(next, this.deps.data, now, msg.id) : msg.t === IDLE_C.SHOP_EXCHANGE ? shopExchange(next, this.deps.data, now) : shopClaimBanner(next, this.deps.data, now);
        if (r !== 'ok') return none(fail(rid, r));
        next.lastReq = rid;
        // Đồng hồ ngày: nếu trạng thái lưu còn ngày cũ mà vừa đổi mới thì đã cuộn trong `shop*` (ghi vào `next.shop`).
        const d = diff(snapshot(s.st), snapshot(next));
        const bagD = matsDelta(s.st, next);
        for (const [k, v] of Object.entries(bagD)) if (k.startsWith('mat:')) d.ledger[k] = v;
        if (!this.apply(s, 'shop', next, d.ledger)) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.COMP_CLAIM:
      case IDLE_C.COMP_SET:
      case IDLE_C.COMP_UP: {
        const next = structuredClone(s.st);
        const now = this.now();
        const r =
          msg.t === IDLE_C.COMP_CLAIM
            ? companionClaimFirst(next, msg.id)
            : msg.t === IDLE_C.COMP_SET
              ? companionSet(next, msg.id, now)
              : companionUp(next, msg.id, (min) => questGold(this.deps.data, next.level, min));
        if (r !== 'ok') return none(fail(rid, r));
        next.lastReq = rid;
        if (!this.apply(s, 'comp', next, matsDelta(s.st, next))) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.ALCH_START: {
        const next = structuredClone(s.st);
        const now = this.now();
        const r = alchStart(next, this.deps.data, now, msg.slot, msg.recipe, msg.count, makeRng(this.seedOf('alch', s.charId, s.st.seq, msg.slot)));
        if (r !== 'ok') return none(fail(rid, r));
        next.lastReq = rid;
        if (!this.apply(s, 'alch', next, matsDelta(s.st, next))) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.ALCH_CLAIM: {
        const next = structuredClone(s.st);
        const r = alchClaim(next, this.now(), msg.slot);
        if (typeof r === 'string') return none(fail(rid, r));
        questEvent(next, s.charId, this.now(), 'alch_claim', 1);
        next.lastReq = rid;
        if (!this.apply(s, 'alch', next, matsDelta(s.st, next))) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.HARVEST: {
        const harvest = this.deps.store.peekReport?.(s.charId) ?? null;
        return none({ reqId: rid, ok: true, harvest });
      }
      case IDLE_C.HARVEST_ACK:
        this.deps.store.ackReport?.(s.charId);
        s.harvestPending = false;
        return none(ok(rid));
      case IDLE_C.MILESTONE: {
        const stage = this.stage(msg.stage);
        if (!stage) return none(fail(rid, 'ms_bad'));
        if (!stageUnlocked(s.st, this.deps.data, stage)) return none(fail(rid, 'locked'));
        const next = structuredClone(s.st);
        const before = snapshot(next);
        const leveledFrom = next.level;
        const r = claimMilestone(next, this.deps.data, stage, msg.tier, makeRng(this.seedOf('milestone', s.charId, s.st.seq, stage.id, msg.tier)), ORE_BY_REALM, ITEM_SYS);
        if (r !== 'ok') return none(fail(rid, r));
        levelUp(next, this.gates);
        next.lastReq = rid;
        const d = diff(before, snapshot(next));
        const tickets = (next.tickets ?? 0) - (s.st.tickets ?? 0);
        if (tickets) d.ledger.ticket = tickets;
        if (!this.apply(s, 'milestone', next, d.ledger)) return none(fail(rid, 'internal'));
        return none({ reqId: rid, ok: true, reward: { ...d.reward, tickets, leveled: next.level > leveledFrom } }, true);
      }
      case IDLE_C.SCAN: {
        const sc = scanBoss(s.st, this.deps.data, msg.boss);
        if (!sc.ok) return none(fail(rid, sc.err));
        const stage = this.stage(sc.boss.stage);
        if (!stage) return none(fail(rid, 'locked'));
        const next = structuredClone(s.st);
        const before = snapshot(next);
        const leveledFrom = next.level;
        const rw = scanReward(stage, sc.boss);
        next.tickets = (next.tickets ?? 0) - 1;
        applyReward(next, ITEM_SYS, rw.reward, rw.times, rw.scale, makeRng(this.seedOf('scan', s.charId, s.st.seq, sc.boss.id)), ORE_BY_REALM);
        levelUp(next, this.gates);
        next.lastReq = rid;
        const d = diff(before, snapshot(next));
        d.ledger.ticket = -1;
        if (!this.apply(s, 'scan', next, d.ledger)) return none(fail(rid, 'internal'));
        return none({ reqId: rid, ok: true, reward: { ...d.reward, tickets: -1, leveled: next.level > leveledFrom } }, true);
      }
      case IDLE_C.AUTO: {
        const cur = autoOf(s.st);
        if (cur.push === msg.on) return none(ok(rid));
        const next = structuredClone(s.st);
        next.auto = { push: msg.on, w: 0, l: 0 };
        next.lastReq = rid;
        if (!this.apply(s, 'auto', next, {})) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.SEEN: {
        const fresh = newBlueprints(s.st, this.deps.data);
        if (!fresh.length) return none(ok(rid));
        const next = structuredClone(s.st);
        next.bpSeen = [...new Set([...(next.bpSeen ?? []), ...fresh])];
        next.lastReq = rid;
        if (!this.apply(s, 'seen', next, {})) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.GM: {
        if (!this.deps.devGm) return none(fail(rid, 'gm_off'));
        const next = structuredClone(s.st);
        const before = snapshot(next);
        next.lastReq = rid;
        switch (msg.cmd) {
          case 'level':
            if (msg.n < 1 || msg.n > 47) return none(fail(rid, 'bad_msg'));
            next.level = msg.n;
            next.tuVi = 0;
            break;
          case 'gold':
            next.linhThach += msg.n;
            break;
          case 'ore': {
            if (!msg.id || !this.deps.data.ores.some((o) => o.id === msg.id)) return none(fail(rid, 'bad_msg'));
            next.ores[msg.id] = (next.ores[msg.id] ?? 0) + msg.n;
            break;
          }
          case 'tower': {
            if (msg.n > TOWER_MAX_FLOOR) return none(fail(rid, 'bad_msg'));
            next.tower = { season: towerSeasonOf(this.now()), floor: msg.n, allTime: Math.max(msg.n, next.tower?.allTime ?? 0) };
            break;
          }
          case 'stage': {
            const st = msg.id ? this.stage(msg.id) : undefined;
            if (!st || msg.n < 1 || msg.n > st.tiers) return none(fail(rid, 'bad_msg'));
            next.best[st.id] = Math.max(next.best[st.id] ?? 0, msg.n);
            break;
          }
          case 'boss': {
            const b = msg.id ? this.deps.data.bosses.find((x) => x.id === msg.id) : undefined;
            if (!b) return none(fail(rid, 'bad_msg'));
            next.best[b.stage] = Math.max(next.best[b.stage] ?? 0, b.tier);
            if (!next.bossDone.includes(b.id)) next.bossDone = [...next.bossDone, b.id];
            break;
          }
          case 'herb': {
            const hid = msg.id ?? herbOfTier(herbTierOf(next.level) + 1);
            if (!(HERB_IDS as readonly string[]).includes(hid) || msg.n < 1) return none(fail(rid, 'bad_msg'));
            const bag = (next.bag ??= {});
            bag[hid] = (bag[hid] ?? 0) + msg.n;
            break;
          }
          case 'shard': {
            if (!msg.id || !companionDef(msg.id) || msg.n < 1) return none(fail(rid, 'bad_msg'));
            const bag = (next.bag ??= {});
            bag[msg.id] = (bag[msg.id] ?? 0) + msg.n;
            break;
          }
          case 'tinvat': {
            if (msg.n < 1) return none(fail(rid, 'bad_msg'));
            const bag = (next.bag ??= {});
            bag[TIN_VAT_ID] = (bag[TIN_VAT_ID] ?? 0) + msg.n;
            break;
          }
          case 'friend':
            if (!msg.id || !this.deps.devFriend?.(msg.id)) return none(fail(rid, 'bad_msg'));
            return none(ok(rid), true);
          case 'pvp':
            if (!this.deps.devPvp?.(s.charId, msg.n)) return none(fail(rid, 'internal'));
            return none(ok(rid), true);
        }
        const d = diff(before, snapshot(next));
        if (!this.apply(s, 'gm', next, d.ledger)) return none(fail(rid, 'internal'));
        s.tower = null;
        return none(ok(rid), true);
      }
      case IDLE_C.TOWER_BOARD: {
        const season = towerSeasonOf(this.now());
        const rows = this.deps.towerBoard?.(season, TOWER_BOARD_SIZE) ?? [];
        return { res: ok(rid), battles: [], stateChanged: false, towerBoard: rows.map((r, i) => ({ rank: i + 1, name: r.name, floor: r.floor, mine: r.charId === s.charId })) };
      }
      case IDLE_C.PATH: {
        const special = msg.path === IDLE_SPECIAL_PATH;
        if (!special && !(IDLE_PATHS as readonly string[]).includes(msg.path)) return none(fail(rid, 'bad_msg'));
        if (msg.path === s.st.path) return none(fail(rid, 'same_path'));
        if (special) {
          // Hướng đặc biệt: giữ nguyên tiến trình (cấp, trang bị, Khoáng...), chỉ đổi hướng và về Pháp Lệnh/ult mẫu; một chiều (sau đó hướng tu khóa như thường).
          if (!specialPathReady(s.st)) return none(fail(rid, 'level'));
          const sp = { ...structuredClone(s.st), path: IDLE_SPECIAL_PATH, tactics: [], ult: undefined, seq: s.st.seq, lastReq: rid };
          if (!this.apply(s, 'path', sp, {})) return none(fail(rid, 'internal'));
          return none(ok(rid), true);
        }
        if (!isFreshIdleChar(s.st)) return none(fail(rid, 'path_locked'));
        // Như nhân vật mới tạo với hướng này: Pháp Lệnh/ult về mẫu, trang bị/Khoáng mặc định (fresh nên không mất gì).
        const next = { ...structuredClone(s.st), ...newCharState(msg.path, s.st.lastSettleTs), seq: s.st.seq, lastReq: rid };
        if (!this.apply(s, 'path', next, {})) return none(fail(rid, 'internal'));
        return none(ok(rid), true);
      }
      case IDLE_C.TOWER: {
        if (s.st.level < TOWER_MIN_LEVEL) return none(fail(rid, 'level'));
        if (pillsValid(s.st, msg.pills) !== 'ok') return none(fail(rid, 'no_pill'));
        const now = this.now();
        if (now - s.towerAt < TOWER_GAP_MS) return none(fail(rid, 'busy'));
        const sealed = this.settleTowerSeason(s.charId, s.st, now);
        if (sealed.settled) {
          s.st = sealed.st;
          s.towerSettled = sealed.settled;
        }
        if (msg.start) {
          s.tower = { next: 1 };
          delete s.towerSettled;
        }
        else if (!s.tower) return none(fail(rid, 'tower_over'));
        s.towerAt = now;
        const b = this.runTower(s, rid, now, msg.pills);
        if (!b) return none(fail(rid, 'internal'));
        return { res: ok(rid), battles: [b], stateChanged: true };
      }
      case IDLE_C.BOSS: {
        const stage = this.stage(msg.stage);
        const boss = stage && bossAt(this.deps.data, stage.id, msg.tier);
        if (!stage || !boss) return none(fail(rid, 'locked'));
        if (!stageUnlocked(s.st, this.deps.data, stage) || (s.st.best[stage.id] ?? 0) < boss.tier) return none(fail(rid, 'tier'));
        if (s.st.bossDone.includes(boss.id)) return none(fail(rid, 'boss_done'));
        if (pillsValid(s.st, msg.pills) !== 'ok') return none(fail(rid, 'no_pill'));
        const now = this.now();
        if (now - s.lastBossAt < BOSS_COOLDOWN_MS) return none(fail(rid, 'busy'));
        s.lastBossAt = now;
        this.bossAt.set(s.charId, now);
        const b = this.runBoss(s, stage, boss.tier, rid, msg.pills);
        if (!b) return none(fail(rid, 'internal'));
        return { res: ok(rid), battles: [b], stateChanged: true };
      }
    }
  }

  private simulate(build: IdleBuild, seed: number, sideB: Parameters<typeof simulateBattle>[0]['sideB'], maxSec?: number): IdleBattleResult {
    const t0 = performance.now();
    const r = simulateBattle({ seed, sideA: build, sideB, marks: IDLE_MARK_RULES, ...(maxSec ? { maxSec } : {}) });
    this.battlesRun++;
    this.battleMs += performance.now() - t0;
    return r;
  }

  private runFarm(s: Session, now: number): IdleBattleMsg | null {
    const farm = s.st.farm;
    const stage = farm && this.stage(farm.stage);
    if (!farm || !stage) return null;
    const seed = this.seedOf('farm', s.charId, s.st.seq, farm.batch);
    const r = this.simulate(buildOfState(s.st), seed, { waves: stageWaves(stage, farm.tier) });
    const next = structuredClone(s.st);
    const before = snapshot(next);
    const leveledFrom = next.level;
    if (r.winner === 'A') {
      applyReward(next, ITEM_SYS, stage.reward, 1, rewardScale(stage, farm.tier), makeRng(this.seedOf('eco', s.charId, s.st.seq)), ORE_BY_REALM);
      if (farm.tier > (next.best[stage.id] ?? 0)) next.best[stage.id] = farm.tier;
      levelUp(next, this.gates);
      (next.farm as NonNullable<typeof next.farm>).batch++;
      autoPushStep(next, this.deps.data, stage, true);
      questEvent(next, s.charId, this.now(), 'farm_win', 1);
      // Dược Liệu rơi (≈ 0,15/trận thắng), bậc theo cảnh giới.
      if (makeRng(this.seedOf('herb', s.charId, s.st.seq))() < HERB_DROP_RATE) {
        const h = herbOfTier(herbTierOf(next.level) + 1);
        const bag = (next.bag ??= {});
        bag[h] = (bag[h] ?? 0) + 1;
      }
    } else {
      (next.farm as NonNullable<typeof next.farm>).batch++;
      autoPushStep(next, this.deps.data, stage, false);
    }
    const d = diff(before, snapshot(next));
    if (!this.apply(s, 'farm', next, d.ledger)) {
      this.sessions.delete(s.charId);
      this.onDrop?.(s.charId);
      return null;
    }
    s.battleNo++;
    const nextInSec = next.farm ? r.seconds + FARM_GAP_SEC : undefined;
    s.nextBattleAt = now + (nextInSec ?? FARM_GAP_SEC) * 1000;
    this.nextAt.set(s.charId, s.nextBattleAt);
    return battleMsg(s.battleNo, 'farm', stage.id, farm.tier, s.battleNo, r, r.winner === 'A' ? { ...d.reward, leveled: next.level > leveledFrom } : null, nextInSec);
  }

  /**
   * Chốt mùa Tháp cũ: kỷ lục thuộc mùa trước thì trao thưởng một lần (Linh Thạch + Khoáng của cảnh giới) và đặt kỷ lục mùa về 0 (giữ toàn thời),
   * cùng một commit/sổ cái. Gọi lúc vào hub và trước mỗi lượt Tháp (phiên sống qua ranh giới mùa).
   */
  private settleTowerSeason(charId: number, st: IdleCharState, now: number): { st: IdleCharState; settled?: { season: number; floor: number; linhThach: number; ores: number } } {
    const season = towerSeasonOf(now);
    const t = st.tower;
    if (!t || t.season >= season) return { st };
    const next = structuredClone(st);
    const r = towerSeasonReward(t.floor);
    if (r.linhThach > 0) next.linhThach += r.linhThach;
    const ore = ORE_BY_REALM[realmOfLevel(st.level)] ?? ORE_BY_REALM[0];
    if (r.ores > 0 && ore) next.ores[ore] = (next.ores[ore] ?? 0) + r.ores;
    next.tower = { season, floor: 0, allTime: t.allTime };
    const delta: Record<string, number> = {};
    if (r.linhThach) delta.linhThach = r.linhThach;
    if (r.ores && ore) delta[`ore:${ore}`] = r.ores;
    const c = this.commitNext(charId, 'tower', st, next, delta);
    if (!c) return { st };
    return { st: c, ...(r.linhThach > 0 ? { settled: { season: t.season, floor: t.floor, linhThach: r.linhThach, ores: r.ores } } : {}) };
  }

  private towerView(s: Session): IdleViewState['tower'] {
    const season = towerSeasonOf(this.now());
    return { season, seasonEndsAt: pvpSeasonEnd(season), seasonBest: towerSeasonBest(s.st.tower, season), allTime: s.st.tower?.allTime ?? 0, runNext: s.tower?.next ?? 0, minLevel: TOWER_MIN_LEVEL, ...(s.towerSettled ? { settled: s.towerSettled } : {}) };
  }

  /** Một tầng Đạp Thiên Tháp: HP/MP mang sang; thắng thì sang tầng kế, thua/hết tầng thì kết thúc lượt. Thưởng chỉ khi vượt kỷ lục mùa (mỗi tầng nhận một lần mỗi mùa). */
  private runTower(s: Session, rid: number, now: number, pills?: readonly string[]): IdleBattleMsg | null {
    const run = s.tower;
    if (!run) return null;
    const floor = run.next;
    const tb = towerBattle(floor);
    if (!tb) {
      s.tower = null;
      return null;
    }
    const seed = this.seedOf('tower', s.charId, s.st.seq, floor);
    const build = applyPills(buildOfState(s.st), pills);
    const t0 = performance.now();
    const r = simulateBattle({ seed, sideA: build, sideB: tb.sideB, marks: IDLE_MARK_RULES, maxSec: 120, ...(run.hp !== undefined ? { startHp: run.hp } : {}), ...(run.mp !== undefined ? { startMp: run.mp } : {}) });
    this.battlesRun++;
    this.battleMs += performance.now() - t0;
    const season = towerSeasonOf(now);
    const best = towerSeasonBest(s.st.tower, season);
    const next = structuredClone(s.st);
    const before = snapshot(next);
    next.lastReq = rid;
    if (pills?.length) {
      consumePills(next, pills);
      questEvent(next, s.charId, this.now(), 'pill_use', pills.length);
    }
    let newBest = false;
    const won = r.winner === 'A';
    if (won) questEvent(next, s.charId, this.now(), 'tower_floor', 1);
    if (won && floor > best) {
      newBest = true;
      applyReward(next, ITEM_SYS, towerReward(tb.stage.reward, floor), 1, 1, makeRng(this.seedOf('eco', s.charId, s.st.seq)), ORE_BY_REALM);
      next.tower = { season, floor, allTime: Math.max(floor, next.tower?.allTime ?? 0) };
    }
    const d = diff(before, snapshot(next));
    if (!this.apply(s, 'tower', next, d.ledger)) {
      this.sessions.delete(s.charId);
      this.onDrop?.(s.charId);
      return null;
    }
    const over = !won || floor >= TOWER_MAX_FLOOR;
    if (over) s.tower = null;
    else s.tower = { next: floor + 1, hp: r.stats.hpEndA, mp: r.stats.mpEndA };
    s.battleNo++;
    const b = battleMsg(s.battleNo, 'tower', tb.stage.id, floor, s.battleNo, r, won && newBest ? { ...d.reward, leveled: false } : null);
    b.tower = { floor, over, newBest, hpFrac: Math.round((r.stats.hpEndA / Math.max(1, build.stats.hp)) * 1000) / 1000 };
    return b;
  }

  private runBoss(s: Session, stage: IdleStageDef, tier: number, rid: number, pills?: readonly string[]): IdleBattleMsg | null {
    const sb = bossBattle(stage.id, tier);
    const def = bossAt(this.deps.data, stage.id, tier);
    if (!sb || !def) return null;
    const seed = this.seedOf('boss', s.charId, s.st.seq, def.id);
    const r = this.simulate(applyPills(buildOfState(s.st), pills), seed, sb, 120);
    const next = structuredClone(s.st);
    const before = snapshot(next);
    const leveledFrom = next.level;
    next.lastReq = rid;
    if (pills?.length) {
      consumePills(next, pills);
      questEvent(next, s.charId, this.now(), 'pill_use', pills.length);
    }
    if (r.winner === 'A') {
      next.bossDone.push(def.id);
      // Đang cày chính Ải này thì giữ Tầng cao nhất đã thắng (không rơi về Tầng 1 sau khi hạ Ải Chủ).
      if (next.farm && next.farm.stage === stage.id) next.farm.tier = Math.max(next.farm.tier, Math.min(stage.tiers, next.best[stage.id] ?? 0));
      applyReward(next, ITEM_SYS, def.firstClear, 1, 1, makeRng(this.seedOf('eco', s.charId, s.st.seq)), ORE_BY_REALM);
      levelUp(next, this.gates);
    }
    const d = diff(before, snapshot(next));
    if (!this.apply(s, 'boss', next, d.ledger)) {
      this.sessions.delete(s.charId);
      this.onDrop?.(s.charId);
      return null;
    }
    s.battleNo++;
    return battleMsg(s.battleNo, 'boss', stage.id, tier, s.battleNo, r, r.winner === 'A' ? { ...d.reward, leveled: next.level > leveledFrom } : null);
  }

  /** Commit trạng thái mới của phiên; thành công thì phiên giữ bản mới. */
  private apply(s: Session, kind: IdleCommitKind, next: IdleCharState, delta: Record<string, number>): boolean {
    const c = this.commitNext(s.charId, kind, s.st, next, delta);
    if (!c) return false;
    s.st = c;
    return true;
  }

  private commitNext(charId: number, kind: IdleCommitKind, old: IdleCharState, next: IdleCharState, delta: Record<string, number>): IdleCharState | null {
    next.seq = old.seq + 1;
    // Mốc chốt sổ tăng chặt theo mỗi commit: đồng thời là phép so sánh-và-đặt (`expectSettleTs`) của DB và mốc tính thu hoạch offline.
    next.lastSettleTs = Math.max(this.now(), old.lastSettleTs + 1);
    return this.commit(charId, kind, old.seq, old, next, delta) ? next : null;
  }

  private commit(charId: number, kind: IdleCommitKind, expectSeq: number, prev: IdleCharState | null, state: IdleCharState, delta: Record<string, number>): boolean {
    return this.deps.store.commit({ charId, kind, expectSeq, prev, state, delta, key: `${kind}:${charId}:${state.seq}` });
  }
}

// ---- hồ sơ cày (thu hoạch offline) ----

export interface FarmProfileOut {
  stageId: string;
  tier: number;
  cycleSec: number;
  winProb: number;
  fellBack?: boolean;
}

/**
 * Hồ sơ cày của nhân vật từ mô phỏng chính thức (idle-design mục 8): 5 trận có hạt ở (Ải, Tầng) đang cày → chu kỳ và xác suất thắng;
 * xác suất < 0,5 thì tự lùi tới Tầng thấp nhất còn thắng ≥ 90% (`fellBack`). null = chưa chọn Ải.
 */
export function farmProfile(st: IdleCharState, data: IdleData, seedOf: (...p: (string | number)[]) => number): FarmProfileOut | null {
  const farm = st.farm;
  const stage = farm && data.stages.find((x) => x.id === farm.stage);
  if (!farm || !stage) return null;
  const build = buildOfState(st);
  const probe = (tier: number): { winProb: number; cycleSec: number } => {
    let w = 0;
    let secs = 0;
    for (let i = 0; i < 5; i++) {
      const r = simulateBattle({ seed: seedOf('profile', st.level, stage.id, tier, i), sideA: build, sideB: { waves: stageWaves(stage, tier) }, marks: IDLE_MARK_RULES, noEvents: true });
      if (r.winner === 'A') w++;
      secs += r.seconds;
    }
    return { winProb: w / 5, cycleSec: secs / 5 + FARM_GAP_SEC };
  };
  let tier = Math.min(farm.tier, stage.tiers);
  let p = probe(tier);
  let fellBack = false;
  // Tự Đẩy Tầng (bật): lên Tầng theo trần đang cho phép khi còn thắng đủ (cân bằng của luật thắng 3 lên / thua 2 lùi ≈ tỉ lệ thắng 0,62).
  if (autoOf(st).push && p.winProb >= PUSH_WIN_PROB) {
    const ceiling = pushCeiling(st, data, stage);
    for (let t = tier + 1; t <= ceiling; t++) {
      const q = probe(t);
      if (q.winProb < PUSH_WIN_PROB) break;
      tier = t;
      p = q;
    }
  }
  if (p.winProb < 0.5) {
    for (let t = tier - 1; t >= 1; t--) {
      const q = probe(t);
      tier = t;
      p = q;
      fellBack = true;
      if (q.winProb >= 0.9) break;
    }
  }
  return { stageId: stage.id, tier, cycleSec: p.cycleSec, winProb: p.winProb, ...(fellBack ? { fellBack: true } : {}) };
}

// ---- tiện ích ----

interface Snap {
  tuVi: number;
  linhThach: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
}
const snapshot = (st: IdleCharState): Snap => ({ tuVi: st.tuVi, linhThach: st.linhThach, ores: { ...st.ores }, shards: { ...st.shards } });

/** Chấm báo Linh Bạn: chưa có bạn mà được nhận, hoặc đủ mảnh + Linh Thạch nâng một bạn. */
function companionBadge(st: IdleCharState, data: IdleData, now: number): boolean {
  const v = companionView(st, data, now);
  if (!v.unlocked) return false;
  if (v.canClaimFirst) return true;
  return v.models.some((m) => m.next && m.shards >= m.next.shards && st.linhThach >= m.next.gold);
}

/** Chênh lệch túi nguyên liệu + Linh Thạch của một commit (khóa sổ cái cho bộ nhớ test; DB suy từ trạng thái). */
function matsDelta(a: IdleCharState, b: IdleCharState): Record<string, number> {
  const d: Record<string, number> = {};
  if (b.linhThach !== a.linhThach) d.linhThach = b.linhThach - a.linhThach;
  for (const k of new Set([...Object.keys(a.bag ?? {}), ...Object.keys(b.bag ?? {})])) {
    const x = (b.bag?.[k] ?? 0) - (a.bag?.[k] ?? 0);
    if (x) d[`mat:${k}`] = x;
  }
  return d;
}

function diff(a: Snap, b: Snap): { ledger: Record<string, number>; reward: { tuVi: number; linhThach: number; ores: Record<string, number>; shards: Record<string, number> } } {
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

function battleMsg(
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

const roundMap = (m: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.floor(v)]));

export { IDLE_GEAR_SLOTS };
