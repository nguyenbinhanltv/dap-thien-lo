/**
 * `IdleApi` nói chuyện với server thật qua room `idle` (HubRoom, P4). Client chỉ gửi ý định; trạng thái (`IDLE_S.STATE`) và nhật ký trận
 * (`IDLE_S.BATTLE`) do server đẩy. Lệnh trả `Promise` giải bằng `IDLE_S.RES` cùng `reqId` (hết 8 s → `internal`).
 * `reqId` bắt đầu từ `lastReq + 1` của server và tăng dần (server từ chối `reqId` ≤ `lastReq`, chống gửi lại sau khi rớt mạng).
 */
import type { Room } from 'colyseus.js';
import { IDLE_C, IDLE_S, type IdleActionMsg, type IdleBattleMsg, type IdleErr, type IdleRes, type IdleTowerBoardRow, type IdleViewState } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import type { ApiResult, ForgeMade, IdleApi } from './api';
import { createRemoteArena } from './arena/arenaApi';
import { createRemoteSect } from './sect/sectApi';
import { createRemoteGift } from './gift/giftApi';
import { createRoomLink } from './link';

const REQ_TIMEOUT_MS = 8000;
const SETTLE_WAIT_MS = 2500;

export interface RemoteIdle {
  api: IdleApi;
  /** Đóng kết nối. */
  close(): void;
}

/** Chờ trạng thái đầu tiên rồi dựng API. Lỗi nếu quá `timeoutMs` chưa có trạng thái. */
export function connectRemoteIdle(first: Room, timeoutMs = 10_000, rejoin?: (old: Room) => Promise<Room>): Promise<RemoteIdle> {
  return new Promise((resolve, reject) => {
    const room = createRoomLink(first, rejoin);
    let view: IdleViewState | null = null;
    let last: IdleBattleMsg | null = null;
    let reqId = 0;
    const subs = new Set<() => void>();
    const pending = new Map<number, (r: IdleRes) => void>();
    const bossWaiters: ((b: IdleBattleMsg) => void)[] = [];
    const towerWaiters: ((b: IdleBattleMsg) => void)[] = [];
    const boardWaiters: ((rows: IdleTowerBoardRow[]) => void)[] = [];
    // Chế độ chơi tay: `IDLE_S.ACTION` tới SAU `IDLE_S.RES` cùng reqId; giữ tin tới sớm theo reqId để lệnh đang chờ lấy.
    const actionMsgs = new Map<number, IdleActionMsg>();
    const actionWaiters = new Map<number, (m: IdleActionMsg) => void>();
    const actionMsg = (id: number): Promise<IdleActionMsg | null> =>
      new Promise((res) => {
        const got = actionMsgs.get(id);
        if (got) {
          actionMsgs.delete(id);
          return res(got);
        }
        const t = setTimeout(() => {
          actionWaiters.delete(id);
          res(null);
        }, REQ_TIMEOUT_MS);
        actionWaiters.set(id, (m) => {
          clearTimeout(t);
          res(m);
        });
      });
    const notify = (): void => subs.forEach((f) => f());
    const timer = setTimeout(() => reject(new Error('idle: không nhận được trạng thái từ server')), timeoutMs);

    const send = (type: string, payload: Record<string, unknown>): Promise<IdleRes> =>
      new Promise((res) => {
        const id = ++reqId;
        const t = setTimeout(() => {
          pending.delete(id);
          res({ reqId: id, ok: false, err: 'internal' });
        }, REQ_TIMEOUT_MS);
        pending.set(id, (r) => {
          clearTimeout(t);
          res(r);
        });
        // mất kết nối: không gửi, trả lỗi ngay (không đợi hết 8 s)
        if (!room.trySend(type, { reqId: id, ...payload })) {
          clearTimeout(t);
          pending.delete(id);
          res({ reqId: id, ok: false, err: 'internal' });
        }
      });
    /** Chờ trạng thái phản ánh yêu cầu `id` (server gửi RES trước rồi STATE). */
    const settled = (id: number): Promise<void> =>
      new Promise((res) => {
        if ((view?.lastReq ?? -1) >= id) return res();
        const done = (): void => {
          if ((view?.lastReq ?? -1) >= id) {
            subs.delete(done);
            clearTimeout(t);
            res();
          }
        };
        const t = setTimeout(() => {
          subs.delete(done);
          res();
        }, SETTLE_WAIT_MS);
        subs.add(done);
      });
    const fail = (err: IdleErr | undefined): { ok: false; err: IdleErr } => ({ ok: false, err: err ?? 'internal' });
    const simple = async (type: string, payload: Record<string, unknown> = {}): Promise<ApiResult> => {
      const r = await send(type, payload);
      if (!r.ok) return fail(r.err);
      await settled(r.reqId);
      return { ok: true };
    };

    room.onMessage(IDLE_S.STATE, (s: IdleViewState) => {
      view = s;
      reqId = s.lastReq > reqId || reqId - s.lastReq > 500 ? s.lastReq : reqId;
      clearTimeout(timer);
      notify();
    });
    room.onMessage(IDLE_S.RES, (r: IdleRes) => {
      // reqId bị từ chối (lệch với server): đồng bộ lại bộ đếm từ trạng thái mới.
      if (!r.ok && r.err === 'bad_msg') room.send(IDLE_C.STATE, {});
      const f = pending.get(r.reqId);
      if (f) {
        pending.delete(r.reqId);
        f(r);
      }
    });
    room.onMessage(IDLE_S.TOWER_BOARD, (rows: IdleTowerBoardRow[]) => boardWaiters.splice(0).forEach((f) => f(rows)));
    room.onMessage(IDLE_S.BATTLE, (b: IdleBattleMsg) => {
      last = b;
      if (b.kind === 'boss') bossWaiters.splice(0).forEach((f) => f(b));
      if (b.kind === 'tower') towerWaiters.splice(0).forEach((f) => f(b));
      notify();
    });
    room.onMessage(IDLE_S.ACTION, (m: IdleActionMsg) => {
      const w = actionWaiters.get(m.reqId);
      if (w) {
        actionWaiters.delete(m.reqId);
        return w(m);
      }
      actionMsgs.set(m.reqId, m);
      // tin không ai chờ (lệnh đã hết hạn): chỉ giữ vài tin gần nhất
      if (actionMsgs.size > 8) actionMsgs.delete(actionMsgs.keys().next().value as number);
    });
    room.onMessage('*', () => {});

    const api: IdleApi = {
      remote: true,
      link: { status: room.status, subscribe: room.subscribe, nextRetryAt: room.nextRetryAt, retryNow: room.retryNow },
      arena: createRemoteArena(room),
      sect: createRemoteSect(room),
      gift: createRemoteGift(room),
      view: () => view as IdleViewState,
      subscribe(fn) {
        subs.add(fn);
        return () => subs.delete(fn);
      },
      battle: () => last,
      async forge(slot, count) {
        const lcBefore = view?.lc.lc ?? 0;
        const r = await send(IDLE_C.FORGE, { slot, count });
        if (!r.ok) return fail(r.err);
        await settled(r.reqId);
        const made: ForgeMade[] = (r.made ?? []).map((m) => ({ item: m.item, equipped: m.equipped }));
        return { ok: true, made, lcBefore, lcAfter: view?.lc.lc ?? lcBefore };
      },
      async km(line, count) {
        const r = await send(IDLE_C.KM, count && count > 1 ? { line, count } : { line });
        if (!r.ok) return fail(r.err);
        await settled(r.reqId);
        return { ok: true, levels: r.levels ?? 1 };
      },
      milestones: {
        claimed: (stage) => view?.stageMilestones?.[stage] ?? [],
        async claim(stage, tier) {
          const r = await send(IDLE_C.MILESTONE, { stage, tier });
          if (!r.ok) return fail(r.err);
          await settled(r.reqId);
          const w = r.reward;
          return { ok: true, reward: { linhThach: w?.linhThach ?? 0, ores: w?.ores ?? {}, shards: w?.shards, tickets: w?.tickets } };
        },
      },
      autoPush: {
        on: () => view?.autoPush ?? true,
        async set(on) {
          const r = await simple(IDLE_C.AUTO, { on });
          return r;
        },
      },
      async scan(boss) {
        const r = await send(IDLE_C.SCAN, { boss });
        if (!r.ok) return fail(r.err);
        await settled(r.reqId);
        const w = r.reward;
        return { ok: true, reward: { linhThach: w?.linhThach ?? 0, ores: w?.ores ?? {}, shards: w?.shards, tickets: w?.tickets } };
      },
      seen: (what) => void send(IDLE_C.SEEN, { what }),
      // Bảo Các thật: view do server dựng (`view.shop`); mọi giao dịch là lệnh `idle.shop.*` (server kiểm tiền, trần, ngày UTC, ghi sổ cái).
      shop: {
        view: () =>
          view?.shop ?? {
            items: [],
            resetAt: Date.now() + 86_400_000,
            exchange: { price: 0, ore: 0, left: 0 },
            banner: { reward: { ore: 0, stone: 0 }, claimed: true },
          },
        buy: (id) => simple(IDLE_C.SHOP_BUY, { id }),
        exchange: () => simple(IDLE_C.SHOP_EXCHANGE),
        claimBanner: () => simple(IDLE_C.SHOP_BANNER),
      },
      questClaim: (kind, tier) => simple(IDLE_C.QUEST_CLAIM, { kind, tier }),
      alchStart: (slot, recipe, count) => simple(IDLE_C.ALCH_START, { slot, recipe, count }),
      alchClaim: (slot) => simple(IDLE_C.ALCH_CLAIM, { slot }),
      compClaim: (id) => simple(IDLE_C.COMP_CLAIM, { id }),
      compSet: (id) => simple(IDLE_C.COMP_SET, { id }),
      compUp: (id) => simple(IDLE_C.COMP_UP, { id }),
      tactics: (tactics, ult) => simple(IDLE_C.TACTICS, { tactics, ...(ult ? { ult } : {}) }),
      setPath: (path) => simple(IDLE_C.PATH, { path }),
      farmStart: (stage, tier) => simple(IDLE_C.FARM_START, { stage, tier }),
      farmStop: () => simple(IDLE_C.FARM_STOP),
      async boss(stage, tier, pills) {
        // RES tới trước rồi tới nhật ký trận (cùng tick): đăng ký chờ trước khi gửi để không lỡ.
        const got = new Promise<IdleBattleMsg | null>((res) => {
          const t = setTimeout(() => res(null), REQ_TIMEOUT_MS);
          bossWaiters.push((b) => {
            clearTimeout(t);
            res(b);
          });
        });
        const r = await send(IDLE_C.BOSS, { stage, tier, ...(pills?.length ? { pills } : {}) });
        if (!r.ok) {
          bossWaiters.pop();
          return fail(r.err);
        }
        const battle = await got;
        if (!battle) return fail('internal');
        await settled(r.reqId);
        return { ok: true, battle };
      },
      async tower(start, pills) {
        const got = new Promise<IdleBattleMsg | null>((res) => {
          const t = setTimeout(() => res(null), REQ_TIMEOUT_MS);
          towerWaiters.push((b) => {
            clearTimeout(t);
            res(b);
          });
        });
        const r = await send(IDLE_C.TOWER, { start, ...(pills?.length ? { pills } : {}) });
        if (!r.ok) {
          towerWaiters.pop();
          return fail(r.err);
        }
        const battle = await got;
        if (!battle) return fail('internal');
        await settled(r.reqId);
        return { ok: true, battle };
      },
      async towerBoard() {
        const got = new Promise<IdleTowerBoardRow[] | null>((res) => {
          const t = setTimeout(() => res(null), REQ_TIMEOUT_MS);
          boardWaiters.push((rows) => {
            clearTimeout(t);
            res(rows);
          });
        });
        const r = await send(IDLE_C.TOWER_BOARD, {});
        if (!r.ok) {
          boardWaiters.pop();
          return fail(r.err);
        }
        const rows = await got;
        if (!rows) return fail('internal');
        return { ok: true, rows };
      },
      async actionStart(o) {
        const r = await send(IDLE_C.ACTION_START, {
          mode: o.mode,
          stage: o.stage,
          tier: o.tier,
          ...(o.pills?.length ? { pills: o.pills } : {}),
          ...(o.low ? { low: true } : {}),
          ...(o.horde ? { horde: true } : {}),
        });
        if (!r.ok) return fail(r.err);
        const m = await actionMsg(r.reqId);
        if (!m || m.phase !== 'start') return fail('internal');
        // không đợi STATE: server chỉ gửi khi đổi mục tiêu cày (đợi thì trễ 2,5 s ở mỗi trận)
        return { ok: true, token: m.token, plan: m.plan, minDurMs: m.minDurMs };
      },
      async actionFinish(o) {
        const r = await send(IDLE_C.ACTION_FINISH, { token: o.token, won: o.won, kills: o.kills, elites: o.elites, bossKilled: o.bossKilled, durMs: o.durMs });
        if (!r.ok) return fail(r.err);
        const m = await actionMsg(r.reqId);
        if (!m || m.phase !== 'finish') return fail('internal');
        await settled(r.reqId);
        return { ok: true, reward: m.reward };
      },
      tickFarm: () => null,
      ackHarvest: () => void send(IDLE_C.HARVEST_ACK, {}),
      async claimHarvest() {
        const r = await send(IDLE_C.HARVEST, {});
        return r.ok ? (r.harvest ?? null) : null;
      },
    };
    // `?gm=1` (dev/QA, cần server `IDLE_DEV_GM=1`): `window.__idleGm('level', 30)`, `('gold', 5000)`, `('ore', 100, 'kt_thanh_mach')`, `('tower', 20)`, `('pvp', 1200)`, `('stage', 10, 'ai_nk_1')` (nhảy Tầng), `('boss', 0, 'ac_nk_1')` (hạ Ải Chủ, id Ải Chủ), `('herb', 20)` (Dược Liệu hợp cấp; thêm id để chọn loại), `('friend', 0, 'ban_thu')` (tạo đạo hữu thử cho Tặng Lễ), `('shard', 5, 'lb_da_dang_linh')` (mảnh Linh Bạn), `('tinvat', 5)` (Tín Vật để Tặng Lễ).
    if ((typeof location !== 'undefined' && new URLSearchParams(location.search).has('gm')) || (import.meta.env.DEV && FLAGS.dienvoGm)) {
      Object.assign(window, { __idleGm: (cmd: string, n = 0, id?: string) => send(IDLE_C.GM, { cmd, n, ...(id ? { id } : {}) }) });
    }
    // Xin trạng thái một lần nữa phòng khi tin đầu tới trước lúc đăng ký (server trả lại ngay).
    room.send(IDLE_C.STATE, {});
    // nối lại xong: xin lại trạng thái (server trả ngay; reqId đồng bộ theo `lastReq`)
    room.onRestored(() => room.send(IDLE_C.STATE, {}));
    const ready = (): void => {
      if (view) {
        clearTimeout(timer);
        resolve({ api, close: () => room.close() });
      } else setTimeout(ready, 30);
    };
    ready();
  });
}
