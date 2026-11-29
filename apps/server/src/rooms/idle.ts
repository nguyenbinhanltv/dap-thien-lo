// Hub idle (P4): một room cho cả nhóm; chỉ chuyển tin giữa client và IdleService. Xác thực ở `onAuth` (như GameRoom).
// Mọi tin đi qua `parseIdleMsg` + token bucket mỗi client; tin hỏng nhiều lần thì ngắt. Không có state schema: server đẩy `S.STATE`/`S.BATTLE`.
import { Room, type Client } from 'colyseus';
import { IDLE_C, IDLE_S, parseIdleMsg, ROOM_IDLE, type IdleErr } from '@dtl/shared';
import { config } from '../config';
import { idleService } from '../idle';
import { log } from '../log';
import { GameRoom, type JoinAuth } from './base';

/** Mỗi client: dồn tối đa 20 tin, nạp lại 8 tin/giây. */
export const IDLE_BUCKET = { burst: 20, perSec: 8 };
/** Số tin hỏng/vượt giới hạn trước khi ngắt kết nối. */
export const IDLE_MAX_BAD = 30;
const PUMP_MS = 500;
export const CLOSE_BAD = 4001;
export const CLOSE_REPLACED = 4002;

interface ClientData {
  charId: number;
  tokens: number;
  last: number;
  bad: number;
}

/** Client đang giữ phiên của từng nhân vật (xuyên mọi room idle): một nhân vật chỉ một phiên. */
const byChar = new Map<number, Client>();

let pump: ReturnType<typeof setInterval> | null = null;
function ensurePump(): void {
  if (pump) return;
  pump = setInterval(() => {
    try {
      for (const { charId, battle } of idleService.tick()) {
        const c = byChar.get(charId);
        if (!c) continue;
        try {
          c.send(IDLE_S.BATTLE, battle);
          sendState(c, charId);
        } catch (e) {
          log.warn('[idle] gửi nhật ký lỗi:', e);
        }
      }
    } catch (e) {
      log.error('[idle] tick lỗi:', e);
    }
  }, PUMP_MS);
  pump.unref();
  idleService.onDrop = (charId) => {
    const c = byChar.get(charId);
    byChar.delete(charId);
    try {
      c?.leave(1011);
    } catch {
      /* đã đóng */
    }
  };
}

function sendState(c: Client, charId: number): void {
  const v = idleService.view(charId);
  if (v) c.send(IDLE_S.STATE, v);
}

export class IdleRoom extends Room {
  override maxClients = Math.max(1, config.maxClients);

  /** Xác thực ở mức class: không có thông tin đăng nhập hợp lệ thì không dựng được room. */
  static override async onAuth(token: string, options: unknown): Promise<JoinAuth> {
    if (!config.idle) throw new Error('idle_disabled');
    return GameRoom.onAuth(token, options);
  }

  override onCreate(): void {
    ensurePump();
    this.onMessage('*', (client, type, payload) => this.onClientMsg(client, String(type), payload));
  }

  override onJoin(client: Client, options: unknown, auth: JoinAuth): void {
    const charId = auth.charId;
    const old = byChar.get(charId);
    if (old && old !== client) {
      try {
        old.leave(CLOSE_REPLACED);
      } catch {
        /* đã đóng */
      }
    }
    byChar.set(charId, client);
    client.userData = { charId, tokens: IDLE_BUCKET.burst, last: Date.now(), bad: 0 } satisfies ClientData;
    const path = (options as { path?: unknown } | null)?.path;
    try {
      idleService.join(charId, typeof path === 'string' ? path : undefined);
    } catch (e) {
      log.error('[idle] vào hub thất bại:', e);
      client.leave(1011);
      return;
    }
    sendState(client, charId);
  }

  override onLeave(client: Client): void {
    const d = client.userData as ClientData | undefined;
    if (!d || byChar.get(d.charId) !== client) return;
    byChar.delete(d.charId);
    idleService.leave(d.charId);
  }

  private allow(d: ClientData): boolean {
    const now = Date.now();
    d.bad = Math.max(0, d.bad - (now - d.last) / 10_000);
    d.tokens = Math.min(IDLE_BUCKET.burst, d.tokens + ((now - d.last) / 1000) * IDLE_BUCKET.perSec);
    d.last = now;
    if (d.tokens < 1) return false;
    d.tokens -= 1;
    return true;
  }

  private strike(c: Client, d: ClientData): void {
    if (++d.bad >= IDLE_MAX_BAD) c.leave(CLOSE_BAD);
  }

  private reply(c: Client, reqId: number, err: IdleErr): void {
    c.send(IDLE_S.RES, { reqId, ok: false, err });
  }

  private onClientMsg(client: Client, type: string, payload: unknown): void {
    const d = client.userData as ClientData | undefined;
    if (!d || byChar.get(d.charId) !== client) return;
    if (!type.startsWith('idle.') || type.startsWith('idle.s.')) {
      this.strike(client, d);
      return;
    }
    const rid = (payload as { reqId?: unknown } | null)?.reqId;
    const reqId = typeof rid === 'number' && Number.isInteger(rid) && rid >= 0 && rid <= 2 ** 31 - 1 ? rid : 0;
    if (!this.allow(d)) {
      this.strike(client, d);
      this.reply(client, reqId, 'rate');
      return;
    }
    const msg = parseIdleMsg(type, payload);
    if (!msg) {
      this.strike(client, d);
      this.reply(client, reqId, 'bad_msg');
      return;
    }
    try {
      const out = idleService.handle(d.charId, msg);
      if (out.res) client.send(IDLE_S.RES, out.res);
      for (const b of out.battles) client.send(IDLE_S.BATTLE, b);
      if (out.stateChanged || msg.t === IDLE_C.STATE) sendState(client, d.charId);
    } catch (e) {
      log.error('[idle] xử lý tin lỗi:', e);
      this.reply(client, reqId, 'internal');
    }
  }
}

export { ROOM_IDLE };
