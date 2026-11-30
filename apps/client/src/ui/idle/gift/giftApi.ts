/**
 * API client của Tặng Lễ / Đạo Hữu (`idle.gift.*`, P7-7). Client chỉ gửi ý định (xin danh sách, tặng, nhận); hạn mức, số dư Tín Vật
 * và hộp thư do server quyết định. Lệnh trả `{ ok:false, err }` thay vì ném lỗi.
 */
import { useSyncExternalStore } from 'react';
import type { RoomLike } from '../link';
import { GIFT_C, GIFT_S, type GiftErr, type GiftRes, type GiftView } from '@dtl/shared';

export type GiftResult = { ok: true } | { ok: false; err: GiftErr };

export interface GiftApi {
  view(): GiftView | null;
  subscribe(fn: () => void): () => void;
  refresh(): Promise<GiftResult>;
  send(to: number): Promise<GiftResult>;
  claim(id: number): Promise<GiftResult>;
}

const REQ_TIMEOUT_MS = 8000;

export function useGiftView(api: GiftApi): GiftView | null {
  return useSyncExternalStore(api.subscribe, api.view, api.view);
}

export function createRemoteGift(room: RoomLike): GiftApi {
  let view: GiftView | null = null;
  let reqId = Math.floor(Date.now() / 1000) % 2_000_000_000;
  const subs = new Set<() => void>();
  const pending = new Map<number, (r: GiftRes) => void>();
  room.onMessage(GIFT_S.STATE, (v: GiftView) => {
    view = v;
    subs.forEach((f) => f());
  });
  room.onMessage(GIFT_S.RES, (r: GiftRes) => {
    const f = pending.get(r.reqId);
    if (f) {
      pending.delete(r.reqId);
      f(r);
    }
  });
  const simple = (type: string, payload: Record<string, unknown> = {}): Promise<GiftResult> =>
    new Promise((res) => {
      const id = ++reqId;
      const timer = setTimeout(() => {
        pending.delete(id);
        res({ ok: false, err: 'internal' });
      }, REQ_TIMEOUT_MS);
      pending.set(id, (r) => {
        clearTimeout(timer);
        res(r.ok ? { ok: true } : { ok: false, err: r.err ?? 'internal' });
      });
      room.send(type, { reqId: id, ...payload });
    });
  return {
    view: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    refresh: () => simple(GIFT_C.STATE),
    send: (to) => simple(GIFT_C.SEND, { to }),
    claim: (id) => simple(GIFT_C.CLAIM, { id }),
  };
}
