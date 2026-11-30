/**
 * API client của Tông Môn Ải Chủ + Nhật Ải Chủ (`idle.sect.*`, `idle.day.hit`, P7-6). Client chỉ gửi ý định (đánh một lượt, nhận thưởng, xin bảng);
 * máu chung, điểm, lượt, thưởng và nhật ký trận do server dựng. Lệnh trả `{ ok:false, err }` thay vì ném lỗi.
 */
import { useSyncExternalStore } from 'react';
import type { RoomLike } from '../link';
import { SECT_C, SECT_S, type SectBattleMsg, type SectBoardRow, type SectErr, type SectRes, type SectView } from '@dtl/shared';

export type SectResult<T = object> = ({ ok: true } & T) | { ok: false; err: SectErr };

export interface SectApi {
  view(): SectView | null;
  subscribe(fn: () => void): () => void;
  battle(): SectBattleMsg | null;
  board(): SectBoardRow[];
  refreshState(): Promise<SectResult>;
  loadBoard(): Promise<SectResult>;
  /** Một lượt Tông Môn Ải Chủ (`pills` = đan dùng cho lượt này). */
  hit(pills?: string[]): Promise<SectResult<{ battle: SectBattleMsg }>>;
  /** Nhật Ải Chủ (một mình, 1 lượt/ngày). */
  dayHit(pills?: string[]): Promise<SectResult<{ battle: SectBattleMsg }>>;
  claim(what: 'kill' | 'week'): Promise<SectResult>;
}

const REQ_TIMEOUT_MS = 12000;

export function useSectView(api: SectApi): SectView | null {
  return useSyncExternalStore(api.subscribe, api.view, api.view);
}

export function createRemoteSect(room: RoomLike): SectApi {
  let view: SectView | null = null;
  let last: SectBattleMsg | null = null;
  let board: SectBoardRow[] = [];
  let reqId = Math.floor(Date.now() / 1000) % 2_000_000_000;
  const subs = new Set<() => void>();
  const pending = new Map<number, (r: SectRes) => void>();
  const battleWaiters: ((b: SectBattleMsg) => void)[] = [];
  const notify = (): void => subs.forEach((f) => f());

  room.onMessage(SECT_S.STATE, (v: SectView) => {
    view = v;
    notify();
  });
  room.onMessage(SECT_S.BOARD, (b: SectBoardRow[]) => {
    board = b;
    notify();
  });
  room.onMessage(SECT_S.BATTLE, (b: SectBattleMsg) => {
    last = b;
    battleWaiters.splice(0).forEach((f) => f(b));
    notify();
  });
  room.onMessage(SECT_S.RES, (r: SectRes) => {
    const f = pending.get(r.reqId);
    if (f) {
      pending.delete(r.reqId);
      f(r);
    }
  });

  const send = (type: string, payload: Record<string, unknown> = {}): Promise<SectRes> =>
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
  const simple = async (type: string, payload?: Record<string, unknown>): Promise<SectResult> => {
    const r = await send(type, payload);
    return r.ok ? { ok: true } : { ok: false, err: r.err ?? 'internal' };
  };
  const fight = async (type: string, pills?: string[]): Promise<SectResult<{ battle: SectBattleMsg }>> => {
    const got = new Promise<SectBattleMsg | null>((res) => {
      const t = setTimeout(() => res(null), REQ_TIMEOUT_MS);
      battleWaiters.push((b) => {
        clearTimeout(t);
        res(b);
      });
    });
    const r = await send(type, pills?.length ? { pills } : {});
    if (!r.ok) {
      battleWaiters.pop();
      return { ok: false, err: r.err ?? 'internal' };
    }
    const battle = await got;
    return battle ? { ok: true, battle } : { ok: false, err: 'internal' };
  };

  return {
    view: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    battle: () => last,
    board: () => board,
    refreshState: () => simple(SECT_C.STATE),
    loadBoard: () => simple(SECT_C.BOARD),
    hit: (pills) => fight(SECT_C.HIT, pills),
    dayHit: (pills) => fight(SECT_C.DAY, pills),
    claim: (what) => simple(SECT_C.CLAIM, { what }),
  };
}
