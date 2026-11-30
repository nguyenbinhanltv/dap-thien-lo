/**
 * Liên kết room idle có nối lại: báo mất kết nối NGAY khi socket đóng, thử nối lại có lùi nhịp (nhiều lần, ~90 s) rồi mới báo `lost`,
 * và ngừng gửi khi không còn kết nối (tránh spam `WebSocket is already in CLOSING or CLOSED state`).
 * Handler đăng ký một lần qua liên kết, được gắn lại vào room mới sau khi nối lại.
 */
import type { Room } from 'colyseus.js';

export type LinkStatus = 'ok' | 'retrying' | 'lost';

/** Phần của `Room` mà `remote.ts` và Luận Đạo cần. */
export interface RoomLike {
  onMessage(type: string, cb: (m: never) => void): unknown;
  send(type: string, payload?: unknown): unknown;
}

export interface RoomLink extends RoomLike {
  status(): LinkStatus;
  subscribe(fn: () => void): () => void;
  /** Gọi sau mỗi lần nối lại thành công. */
  onRestored(fn: () => void): void;
  /** Gửi nếu đang nối; trả false (không gửi gì) khi mất kết nối. */
  trySend(type: string, payload?: unknown): boolean;
  close(): void;
}

/** Mã đóng do server chủ động (phiên bị thay, vi phạm): không thử nối lại để khỏi giành phiên với tab khác. */
export const LINK_NO_RETRY_CODES: ReadonlySet<number> = new Set([4001, 4002]);
/**
 * Chờ trước mỗi lần thử (ms): ~90 s tổng, đủ để server khởi động lại (QA V4: 3 lần ~8 s thì người treo máy rơi ra tiêu đề);
 * hết các lần mới báo `lost` (nút Thử lại).
 */
export const LINK_RETRY_MS: readonly number[] = [1000, 2500, 5000, 8000, 10000, 15000, 20000, 30000];

export function createRoomLink(first: Room, rejoin?: (old: Room) => Promise<Room>, delays: readonly number[] = LINK_RETRY_MS): RoomLink {
  let room = first;
  let status: LinkStatus = 'ok';
  let closing = false;
  const subs = new Set<() => void>();
  const restored: (() => void)[] = [];
  const regs: [string, (m: never) => void][] = [];
  const setStatus = (s: LinkStatus): void => {
    if (status === s) return;
    status = s;
    subs.forEach((f) => f());
  };
  const watch = (r: Room): void => {
    r.onLeave?.((code: number) => void lost(r, code));
  };
  const lost = async (r: Room, code: number): Promise<void> => {
    if (closing || r !== room) return;
    if (!rejoin || LINK_NO_RETRY_CODES.has(code)) return setStatus('lost');
    setStatus('retrying');
    for (const d of delays) {
      await new Promise((res) => setTimeout(res, d));
      if (closing) return;
      try {
        const next = await rejoin(r);
        if (closing) {
          void next.leave();
          return;
        }
        room = next;
        for (const [t, cb] of regs) next.onMessage(t, cb);
        watch(next);
        setStatus('ok');
        restored.forEach((f) => f());
        return;
      } catch {
        /* thử lần sau */
      }
    }
    setStatus('lost');
  };
  watch(room);
  return {
    onMessage(type, cb) {
      regs.push([type, cb]);
      return room.onMessage(type, cb as (m: never) => void);
    },
    send(type, payload) {
      this.trySend(type, payload);
    },
    trySend(type, payload) {
      if (status !== 'ok') return false;
      try {
        room.send(type, payload);
        return true;
      } catch {
        return false;
      }
    },
    status: () => status,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    onRestored: (fn) => void restored.push(fn),
    close() {
      closing = true;
      void room.leave();
    },
  };
}
