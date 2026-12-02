// Hub idle (P4): một room cho cả nhóm; chỉ chuyển tin giữa client và IdleService. Xác thực ở `onAuth` (`joinAuth`).
// Mọi tin đi qua `parseIdleMsg` + token bucket mỗi client; tin hỏng nhiều lần thì ngắt. Không có state schema: server đẩy `S.STATE`/`S.BATTLE`.
import { Room, type Client } from 'colyseus';
import { IDLE_C, IDLE_S, isPvpType, isGiftType, isSectType, GIFT_S, parseGiftMsg, parseIdleMsg, parsePvpMsg, parseSectMsg, PVP_S, ROOM_IDLE, SECT_S, type IdleErr } from '@dtl/shared';
import { config } from '../config';
import { giftService, idleService, pvpService, sectService } from '../idle';
import { log } from '../log';
import { joinAuth, type StageAuth } from './joinAuth';

/** Mỗi client: dồn tối đa 20 tin, nạp lại 8 tin/giây. */
export const IDLE_BUCKET = { burst: 20, perSec: 8 };
/** Số tin hỏng/vượt giới hạn trước khi ngắt kết nối. */
export const IDLE_MAX_BAD = 30;
const PUMP_MS = 500;
/** Ngân sách thời gian mô phỏng mỗi nhịp bơm (ms): p95 nhịp < 25 ms, đỉnh < 100 ms @100 phiên (Q1.3); phần dư sang nhịp sau. */
const PUMP_BUDGET_MS = 8;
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

/** Thời gian (ms) của các nhịp bơm gần nhất, để đo tải (/health.idle.pump). */
const pumpMs: number[] = [];
let pumpMax = 0;
export function idlePumpStats(): { n: number; p95: number; max: number } {
  if (!pumpMs.length) return { n: 0, p95: 0, max: pumpMax };
  const a = [...pumpMs].sort((x, y) => x - y);
  return { n: a.length, p95: Number((a[Math.min(a.length - 1, Math.floor(a.length * 0.95))] ?? 0).toFixed(2)), max: Number(pumpMax.toFixed(2)) };
}

let pump: ReturnType<typeof setInterval> | null = null;
function ensurePump(): void {
  if (pump) return;
  pump = setInterval(() => {
    const t0 = performance.now();
    let tickMs = 0;
    let sent = 0;
    try {
      const batch = idleService.tick(PUMP_BUDGET_MS);
      tickMs = performance.now() - t0;
      sent = batch.length;
      for (const { charId, battle } of batch) {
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
    const dt = performance.now() - t0;
    if (dt > 100) log.warn(`[idle] nhịp bơm chậm ${dt.toFixed(0)} ms (mô phỏng ${tickMs.toFixed(0)} ms, ${sent} trận)`);
    pumpMax = Math.max(pumpMax, dt);
    pumpMs.push(dt);
    if (pumpMs.length > 240) pumpMs.shift();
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
  static override async onAuth(_token: string, options: unknown): Promise<StageAuth> {
    if (!config.idle) throw new Error('idle_disabled');
    return joinAuth(options);
  }

  override onCreate(): void {
    ensurePump();
    this.onMessage('*', (client, type, payload) => this.onClientMsg(client, String(type), payload));
  }

  override onJoin(client: Client, options: unknown, auth: StageAuth): void {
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

  /** Luận Đạo Đài: cùng token bucket và đếm tin hỏng như tin idle; phản hồi qua `PVP_S.*` cùng `reqId`. */
  private onPvp(client: Client, d: ClientData, type: string, payload: unknown): void {
    const rid = (payload as { reqId?: unknown } | null)?.reqId;
    const reqId = typeof rid === 'number' && Number.isInteger(rid) && rid >= 0 && rid <= 2 ** 31 - 1 ? rid : 0;
    const res = (err: 'rate' | 'bad_msg' | 'internal'): void => client.send(PVP_S.RES, { reqId, ok: false, err });
    if (!this.allow(d)) {
      this.strike(client, d);
      return res('rate');
    }
    const msg = parsePvpMsg(type, payload);
    if (!msg) {
      this.strike(client, d);
      return res('bad_msg');
    }
    if (!pvpService) return res('internal');
    const out = pvpService.handle(d.charId, msg);
    client.send(PVP_S.RES, out.res);
    if (out.view) client.send(PVP_S.STATE, out.view);
    if (out.battle) client.send(PVP_S.BATTLE, out.battle);
    if (out.board) client.send(PVP_S.BOARD, out.board);
    if (out.res.ok && msg.t === 'idle.pvp.claim') sendState(client, d.charId);
  }

  /** Tông Môn Ải Chủ / Nhật Ải Chủ: cùng token bucket và đếm tin hỏng; phản hồi qua `SECT_S.*` cùng `reqId`. */
  private onSect(client: Client, d: ClientData, type: string, payload: unknown): void {
    const rid = (payload as { reqId?: unknown } | null)?.reqId;
    const reqId = typeof rid === 'number' && Number.isInteger(rid) && rid >= 0 && rid <= 2 ** 31 - 1 ? rid : 0;
    const res = (err: 'rate' | 'bad_msg' | 'internal'): void => client.send(SECT_S.RES, { reqId, ok: false, err });
    if (!this.allow(d)) {
      this.strike(client, d);
      return res('rate');
    }
    const msg = parseSectMsg(type, payload);
    if (!msg) {
      this.strike(client, d);
      return res('bad_msg');
    }
    if (!sectService) return res('internal');
    const out = sectService.handle(d.charId, msg);
    client.send(SECT_S.RES, out.res);
    if (out.view) client.send(SECT_S.STATE, out.view);
    if (out.battle) client.send(SECT_S.BATTLE, out.battle);
    if (out.board) client.send(SECT_S.BOARD, out.board);
    if (out.res.ok && out.view) sendState(client, d.charId);
  }

  /** Tặng Lễ / Đạo Hữu: cùng token bucket và đếm tin hỏng; phản hồi qua `GIFT_S.*` cùng `reqId`. */
  private onGift(client: Client, d: ClientData, type: string, payload: unknown): void {
    const rid = (payload as { reqId?: unknown } | null)?.reqId;
    const reqId = typeof rid === 'number' && Number.isInteger(rid) && rid >= 0 && rid <= 2 ** 31 - 1 ? rid : 0;
    const res = (err: 'rate' | 'bad_msg' | 'internal'): void => client.send(GIFT_S.RES, { reqId, ok: false, err });
    if (!this.allow(d)) {
      this.strike(client, d);
      return res('rate');
    }
    const msg = parseGiftMsg(type, payload);
    if (!msg) {
      this.strike(client, d);
      return res('bad_msg');
    }
    if (!giftService) return res('internal');
    const out = giftService.handle(d.charId, msg);
    client.send(GIFT_S.RES, out.res);
    if (out.view) client.send(GIFT_S.STATE, out.view);
    if (out.res.ok && msg.t !== 'idle.gift.list') sendState(client, d.charId);
  }

  private onClientMsg(client: Client, type: string, payload: unknown): void {
    const d = client.userData as ClientData | undefined;
    if (!d || byChar.get(d.charId) !== client) return;
    if (!type.startsWith('idle.') || type.startsWith('idle.s.')) {
      this.strike(client, d);
      return;
    }
    if (isGiftType(type)) {
      this.onGift(client, d, type, payload);
      return;
    }
    if (isSectType(type)) {
      this.onSect(client, d, type, payload);
      return;
    }
    if (isPvpType(type)) {
      this.onPvp(client, d, type, payload);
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
      if (out.towerBoard) client.send(IDLE_S.TOWER_BOARD, out.towerBoard);
      if (out.action) client.send(IDLE_S.ACTION, out.action);
      for (const b of out.battles) client.send(IDLE_S.BATTLE, b);
      if (out.stateChanged || msg.t === IDLE_C.STATE) sendState(client, d.charId);
    } catch (e) {
      log.error('[idle] xử lý tin lỗi:', e);
      this.reply(client, reqId, 'internal');
    }
  }
}

export { ROOM_IDLE };
