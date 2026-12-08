// IdleService (P4): chạy mô phỏng CHÍNH THỨC và quyết định mọi thứ của game idle. Client chỉ gửi ý định (`IdleClientMsg`).
// Không biết Colyseus: nhận tin đã qua `parseIdleMsg`, trả phản hồi + nhật ký trận; HubRoom chỉ chuyển tiếp. Lưu qua `IdleStore`.
// Nguyên tắc: mọi thay đổi trạng thái đều clone → áp → `store.commit` (kiểm `seq`, khóa idempotency, sổ cái); commit thất bại thì bỏ phiên.
import {
  nextSettleTs,
  IDLE_C,
  actionRunLive,
  autoOf,
  badgesOf,
  claimedTiers,
  shopView,
  companionView,
  alchReadyCount,
  alchView,
  questReadyCount,
  questView,
  tabLocks,
  levelGates,
  newCharState,
  simulateBattle,
  stageUnlocked,
  IDLE_PATHS,
  idleXpNeed,
  type IdleBattleMsg,
  type IdleBattleResult,
  type IdleBuild,
  type IdleCharState,
  type IdleClientMsg,
  type IdleData,
  type IdleRes,
  type IdleViewState,
  type IdleStageDef,
} from '@dtl/shared';
import { createHmac, randomBytes } from 'node:crypto';
import { buildOfState, IDLE_MARK_RULES } from '@dtl/content/idle-build';
import { bossPower, lcOf } from '@dtl/content/idle-measure';
import { log } from '../log';
import type { IdleCommitKind, IdleStore } from './store';
import { fail, roundMap, companionBadge, type Session, type IdleOutput } from './core';
import { farmStart, farmStop, runFarm, farmProfile, type FarmProfileOut } from './farm';
import { tactics, forge, meridian, changeModel, blueprintsSeen, MODEL_COOLDOWN_MS } from './forge';
import { questClaimMsg, shop, companion, alchStartMsg, alchClaimMsg, harvest, harvestAck, milestone, scan, autoPush } from './economy';
import { handleGm } from './gm';
import { towerBoard, towerRun, settleTowerSeason, towerView } from './tower';
import { bossRun } from './boss';
import { actionStart, actionFinish } from './action';

export { FARM_GAP_SEC, PUSH_WIN_PROB, farmProfile, type FarmProfileOut } from './farm';
export { BOSS_COOLDOWN_MS } from './boss';
export { MODEL_COOLDOWN_MS } from './forge';
export type { IdleOutput } from './core';
export { IDLE_GEAR_SLOTS } from '@dtl/shared';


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


export class IdleService {
  readonly sessions = new Map<number, Session>();
  /** Gọi khi một phiên bị bỏ vì commit thất bại: room đóng kết nối để client vào lại. */
  onDrop?: (charId: number) => void;
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  readonly gates: ReadonlyMap<number, string>;
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  readonly now: () => number;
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
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  seedOf(...parts: (string | number)[]): number {
    return createHmac('sha256', this.secret).update(parts.join('|')).digest().readUInt32LE(0);
  }
  /** Mốc trận cày kế và lần thử Ải Chủ gần nhất theo nhân vật: sống qua lần vào/ra hub để vào lại không bỏ qua giãn cách. */
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  readonly nextAt = new Map<number, number>();
  private lastPrune = 0;
  /** Đồng hồ đo ngân sách nhịp bơm (ms, đơn điệu); test thay được. */
  clock: () => number = () => performance.now();
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  readonly bossAt = new Map<number, number>();
  /** Mốc đổi model thành công gần nhất theo nhân vật (giãn cách `MODEL_COOLDOWN_MS`, sống qua lần vào/ra hub). */
  readonly modelAt = new Map<number, number>();
  /** Mốc mở các trận chơi tay trong giờ qua theo nhân vật (trần `ACTION_RUNS_PER_HOUR`, sống qua lần vào/ra hub). */
  readonly actionRuns = new Map<number, number[]>();
  /** Số trận chính thức đã chạy và tổng thời gian (ms) để đo tải (`stats()`). */
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  battlesRun = 0;
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  battleMs = 0;

  constructor(readonly deps: IdleServiceDeps) {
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
    const settledAtJoin = settleTowerSeason(this, charId, st, now);
    st = settledAtJoin.st;
    this.sessions.set(charId, {
      charId,
      st,
      ...(settledAtJoin.settled ? { towerSettled: settledAtJoin.settled } : {}),
      // `nextAt` chỉ trong RAM; mốc chốt sổ lưu DB nên sau khởi động lại vòng bơm cũng không chạy trận mới trước khi hết chu kỳ đã trả.
      nextBattleAt: Math.max(now, this.nextAt.get(charId) ?? 0, st.lastSettleTs),
      battleNo: 0,
      lastBossAt: this.bossAt.get(charId) ?? 0,
      tower: null,
      towerAt: 0,
      harvestPending: this.deps.store.peekReport?.(charId) != null,
      reqSeen: new Map(),
      action: null,
      lcSig: '',
      lc: { dps: 0, ehp: 0, lc: 0 },
    });
    return { state: st, created, replaced };
  }

  /** Rời hub: ghi mốc rời (cho thu hoạch offline; không lùi dưới phần đã trả trước, `nextSettleTs`). Farm giữ nguyên để offline tiếp tục. */
  leave(charId: number): void {
    const s = this.sessions.get(charId);
    if (!s) return;
    this.sessions.delete(charId);
    this.commitNext(charId, 'leave', s.st, structuredClone(s.st), {});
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
      ...(st.model ? { model: st.model } : {}),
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
      tower: towerView(this, s),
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
      for (const [id, runs] of this.actionRuns) if (runs.every((t) => now - t >= 3_600_000)) this.actionRuns.delete(id);
      for (const [id, at] of this.modelAt) if (now - at >= MODEL_COOLDOWN_MS) this.modelAt.delete(id);
    }
    const due: Session[] = [];
    for (const s of this.sessions.values()) {
      // Phiên đang có trận chơi tay sống: không chạy trận cày idle song song (client không gửi `action.start` thì bơm như cũ).
      if (s.action) {
        if (actionRunLive(s.action, now)) continue;
        s.action = null;
      }
      if (s.st.farm && now >= s.nextBattleAt) due.push(s);
    }
    due.sort((x, y) => x.nextBattleAt - y.nextBattleAt || x.charId - y.charId);
    const t0 = this.clock();
    for (const s of due) {
      if (out.length > 0 && this.clock() - t0 >= budgetMs) break;
      try {
        const b = runFarm(this, s, now);
        if (b) out.push({ charId: s.charId, battle: b, stateChanged: true });
      } catch (e) {
        s.nextBattleAt = now + 30_000;
        log.error(`[idle] trận cày của nhân vật ${s.charId} lỗi:`, e);
      }
    }
    return out;
  }

  // ---- nội bộ ----

  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  stage(id: string): IdleStageDef | undefined {
    return this.deps.data.stages.find((x) => x.id === id);
  }

  private dispatch(s: Session, msg: Exclude<IdleClientMsg, { t: typeof IDLE_C.STATE }>): IdleOutput {
    switch (msg.t) {
      case IDLE_C.FARM_START:
        return farmStart(this, s, msg);
      case IDLE_C.FARM_STOP:
        return farmStop(this, s, msg);
      case IDLE_C.TACTICS:
        return tactics(this, s, msg);
      case IDLE_C.FORGE:
        return forge(this, s, msg);
      case IDLE_C.KM:
        return meridian(this, s, msg);
      case IDLE_C.QUEST_CLAIM:
        return questClaimMsg(this, s, msg);
      case IDLE_C.SHOP_BUY:
      case IDLE_C.SHOP_EXCHANGE:
      case IDLE_C.SHOP_BANNER:
        return shop(this, s, msg);
      case IDLE_C.COMP_CLAIM:
      case IDLE_C.COMP_SET:
      case IDLE_C.COMP_UP:
        return companion(this, s, msg);
      case IDLE_C.ALCH_START:
        return alchStartMsg(this, s, msg);
      case IDLE_C.ALCH_CLAIM:
        return alchClaimMsg(this, s, msg);
      case IDLE_C.HARVEST:
        return harvest(this, s, msg);
      case IDLE_C.HARVEST_ACK:
        return harvestAck(this, s, msg);
      case IDLE_C.MILESTONE:
        return milestone(this, s, msg);
      case IDLE_C.SCAN:
        return scan(this, s, msg);
      case IDLE_C.AUTO:
        return autoPush(this, s, msg);
      case IDLE_C.SEEN:
        return blueprintsSeen(this, s, msg);
      case IDLE_C.GM:
        return handleGm(this, s, msg);
      case IDLE_C.TOWER_BOARD:
        return towerBoard(this, s, msg);
      case IDLE_C.MODEL:
        return changeModel(this, s, msg);
      case IDLE_C.TOWER:
        return towerRun(this, s, msg);
      case IDLE_C.BOSS:
        return bossRun(this, s, msg);
      case IDLE_C.ACTION_START:
        return actionStart(this, s, msg);
      case IDLE_C.ACTION_FINISH:
        return actionFinish(this, s, msg);
    }
  }

  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  simulate(build: IdleBuild, seed: number, sideB: Parameters<typeof simulateBattle>[0]['sideB'], maxSec?: number): IdleBattleResult {
    const t0 = performance.now();
    const r = simulateBattle({ seed, sideA: build, sideB, marks: IDLE_MARK_RULES, ...(maxSec ? { maxSec } : {}) });
    this.battlesRun++;
    this.battleMs += performance.now() - t0;
    return r;
  }

  /** Commit trạng thái mới của phiên; thành công thì phiên giữ bản mới. */
  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  apply(s: Session, kind: IdleCommitKind, next: IdleCharState, delta: Record<string, number>, key?: string, paidUntil?: number): boolean {
    const c = this.commitNext(s.charId, kind, s.st, next, delta, key, paidUntil);
    if (!c) return false;
    s.st = c;
    return true;
  }

  /** Dùng bởi các miền (farm/forge/economy/gm/tower/boss). */
  /** `paidUntil`: commit trả trước thưởng tới mốc này (trận cày idle thắng) → mốc chốt sổ không trước nó (`nextSettleTs`). */
  commitNext(charId: number, kind: IdleCommitKind, old: IdleCharState, next: IdleCharState, delta: Record<string, number>, key?: string, paidUntil?: number): IdleCharState | null {
    next.seq = old.seq + 1;
    // Mốc chốt sổ tăng chặt theo mỗi commit: đồng thời là phép so sánh-và-đặt (`expectSettleTs`) của DB và mốc tính thu hoạch offline / chơi tay.
    next.lastSettleTs = nextSettleTs(this.now(), old.lastSettleTs, paidUntil);
    return this.commit(charId, kind, old.seq, old, next, delta, key) ? next : null;
  }

  /** `key` mặc định `<kind>:<charId>:<seq mới>`; trận chơi tay truyền `action:<charId>:<token>` (token một lần). */
  private commit(charId: number, kind: IdleCommitKind, expectSeq: number, prev: IdleCharState | null, state: IdleCharState, delta: Record<string, number>, key?: string): boolean {
    return this.deps.store.commit({ charId, kind, expectSeq, prev, state, delta, key: key ?? `${kind}:${charId}:${state.seq}` });
  }
}
