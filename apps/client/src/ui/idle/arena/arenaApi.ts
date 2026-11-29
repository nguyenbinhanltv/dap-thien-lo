/**
 * API client của Luận Đạo Đài (`idle.pvp.*`, P6). Client chỉ gửi ý định (đặt phòng thủ, làm mới, khiêu chiến, nhận thưởng mùa);
 * Đạo Vị, lượt, đối thủ, kết quả và nhật ký trận do server dựng. Lệnh trả `{ ok:false, err }` thay vì ném lỗi.
 */
import { useSyncExternalStore } from 'react';
import type { RoomLike } from '../link';
import { PVP_C, PVP_S, type PvpBattleMsg, type PvpBoardRow, type PvpErr, type PvpRes, type PvpView } from '@dtl/shared';

export type ArenaResult<T = object> = ({ ok: true } & T) | { ok: false; err: PvpErr };

export interface ArenaApi {
  view(): PvpView | null;
  subscribe(fn: () => void): () => void;
  /** Trận gần nhất (để phát lại). */
  battle(): PvpBattleMsg | null;
  board(): PvpBoardRow[];
  /** Xin trạng thái mới (server tự đặt phòng thủ lần đầu khi đủ cấp). */
  refreshState(): Promise<ArenaResult>;
  loadBoard(): Promise<ArenaResult>;
  setDefense(): Promise<ArenaResult>;
  /** `refresh` true = làm mới danh sách đối thủ (miễn phí 1 lần/giờ). */
  list(refresh: boolean): Promise<ArenaResult>;
  attack(opp: number): Promise<ArenaResult<{ battle: PvpBattleMsg }>>;
  claim(): Promise<ArenaResult>;
}

const REQ_TIMEOUT_MS = 8000;

/** Đăng ký nghe một `ArenaApi` trong React. */
export function useArenaView(api: ArenaApi): PvpView | null {
  return useSyncExternalStore(api.subscribe, api.view, api.view);
}

/**
 * Nói chuyện với room `idle` thật. `reqId` bắt đầu từ mốc theo giờ để một lần tải lại trang không trùng `reqId` còn trong bộ đệm
 * chống phát lại của server (server nhớ phản hồi của lệnh đổi trạng thái theo (nhân vật, reqId)).
 */
export function createRemoteArena(room: RoomLike): ArenaApi {
  let view: PvpView | null = null;
  let last: PvpBattleMsg | null = null;
  let board: PvpBoardRow[] = [];
  let reqId = Math.floor(Date.now() / 1000) % 2_000_000_000;
  const subs = new Set<() => void>();
  const pending = new Map<number, (r: PvpRes) => void>();
  const notify = (): void => subs.forEach((f) => f());
  const battleWaiters: ((b: PvpBattleMsg) => void)[] = [];

  room.onMessage(PVP_S.STATE, (v: PvpView) => {
    view = v;
    notify();
  });
  room.onMessage(PVP_S.BOARD, (b: PvpBoardRow[]) => {
    board = b;
    notify();
  });
  room.onMessage(PVP_S.BATTLE, (b: PvpBattleMsg) => {
    last = b;
    battleWaiters.splice(0).forEach((f) => f(b));
    notify();
  });
  room.onMessage(PVP_S.RES, (r: PvpRes) => {
    const f = pending.get(r.reqId);
    if (f) {
      pending.delete(r.reqId);
      f(r);
    }
  });

  const send = (type: string, payload: Record<string, unknown> = {}): Promise<PvpRes> =>
    new Promise((res) => {
      const id = ++reqId;
      const timer = setTimeout(() => {
        pending.delete(id);
        res({ reqId: id, ok: false, err: 'internal' });
      }, REQ_TIMEOUT_MS);
      pending.set(id, (r) => {
        clearTimeout(timer);
        res(r);
      });
      room.send(type, { reqId: id, ...payload });
    });
  const simple = async (type: string, payload?: Record<string, unknown>): Promise<ArenaResult> => {
    const r = await send(type, payload);
    return r.ok ? { ok: true } : { ok: false, err: r.err ?? 'internal' };
  };

  return {
    view: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    battle: () => last,
    board: () => board,
    refreshState: () => simple(PVP_C.STATE),
    loadBoard: () => simple(PVP_C.BOARD),
    setDefense: () => simple(PVP_C.DEFENSE),
    list: (refresh) => simple(PVP_C.LIST, { refresh }),
    claim: () => simple(PVP_C.CLAIM),
    async attack(opp) {
      // RES tới trước rồi tới nhật ký trận (cùng tick): đăng ký chờ trước khi gửi để không lỡ.
      const got = new Promise<PvpBattleMsg | null>((res) => {
        const t = setTimeout(() => res(null), REQ_TIMEOUT_MS);
        battleWaiters.push((b) => {
          clearTimeout(t);
          res(b);
        });
      });
      const r = await send(PVP_C.ATTACK, { opp });
      if (!r.ok) {
        battleWaiters.pop();
        return { ok: false, err: r.err ?? 'internal' };
      }
      const battle = await got;
      return battle ? { ok: true, battle } : { ok: false, err: 'internal' };
    },
  };
}
