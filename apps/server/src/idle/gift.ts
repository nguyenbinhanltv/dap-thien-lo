// Tặng Lễ / Đạo Hữu (P7-7). Server quyết định mọi thứ: chuyển 1 Tín Vật từ người gửi (trừ ngay, một transaction + ledger khóa `gift:<id>`),
// người nhận bấm "Nhận" mới được cộng (khóa `giftclaim:<id>`). Hạn mức: gửi ≤ 3/ngày, ≤ 1 lần/người/ngày, nhận ≤ 10/ngày; không tự tặng; hết hạn 14 ngày.
// Không biết Colyseus: nhận tin đã qua `parseGiftMsg`. Đạo Hữu = cả nhóm (không email, không tài nguyên).
import type Database from 'better-sqlite3';
import {
  GIFT_ACTIVE_MS,
  GIFT_C,
  GIFT_CLAIM_PER_DAY,
  GIFT_EXPIRE_MS,
  GIFT_FRIENDS_MAX,
  GIFT_GAP_MS,
  GIFT_ITEM,
  GIFT_PER_RECIPIENT_PER_DAY,
  GIFT_SEND_PER_DAY,
  giftDayOf,
  giftOpenReward,
  type GiftClientMsg,
  type GiftErr,
  type GiftFriend,
  type GiftInboxRow,
  type GiftRes,
  type GiftView,
  type IdleCharState,
  type IdleData,
} from '@dtl/shared';
import { log } from '../log';
import { applyIdleDelta, idleKey } from '../idledb/store';

export interface GiftDeps {
  sqlite: Database.Database;
  data: IdleData;
  loadState: (charId: number) => IdleCharState | null;
  now?: () => number;
  onChanged?: (charId: number) => void;
}
export interface GiftOut {
  res: GiftRes;
  view?: GiftView;
}

const fail = (reqId: number, err: GiftErr): GiftOut => ({ res: { reqId, ok: false, err } });
const ok = (reqId: number, view?: GiftView): GiftOut => ({ res: { reqId, ok: true }, ...(view ? { view } : {}) });
const SEEN_TTL_MS = 30_000;

class Rollback extends Error {
  constructor(readonly code: GiftErr) {
    super(code);
  }
}

export class GiftService {
  private readonly now: () => number;
  private readonly last = new Map<number, number>();
  private readonly seen = new Map<string, { out: GiftOut; at: number }>();

  constructor(private readonly deps: GiftDeps) {
    this.now = deps.now ?? Date.now;
  }

  handle(charId: number, msg: GiftClientMsg): GiftOut {
    const key = `${charId}:${msg.t}:${msg.reqId}`;
    const cached = this.seen.get(key);
    if (cached && this.now() - cached.at < SEEN_TTL_MS) return cached.out;
    let out: GiftOut;
    try {
      out = this.dispatch(charId, msg);
    } catch (e) {
      log.error(`[gift] ${msg.t} của nhân vật ${charId} lỗi:`, e);
      out = fail(msg.reqId, 'internal');
    }
    const transient = !out.res.ok && (out.res.err === 'busy' || out.res.err === 'internal');
    if (!transient && msg.t !== GIFT_C.STATE) {
      this.seen.set(key, { out, at: this.now() });
      if (this.seen.size > 512) this.seen.delete(this.seen.keys().next().value as string);
    }
    return out;
  }

  private dispatch(charId: number, msg: GiftClientMsg): GiftOut {
    const rid = msg.reqId;
    const st = this.deps.loadState(charId);
    if (!st) return fail(rid, 'internal');
    if (msg.t === GIFT_C.STATE) return ok(rid, this.view(charId, st));
    const now = this.now();
    const gap = now - (this.last.get(charId) ?? 0);
    if (gap >= 0 && gap < GIFT_GAP_MS) return fail(rid, 'busy');
    this.last.set(charId, now);
    return msg.t === GIFT_C.SEND ? this.send(charId, st, msg.to, rid) : this.claim(charId, st, msg.id, rid);
  }

  private view(charId: number, st: IdleCharState): GiftView {
    const db = this.deps.sqlite;
    const now = this.now();
    const day = giftDayOf(now);
    const sentTo = new Set((db.prepare('SELECT to_char FROM idle_gift WHERE from_char = ? AND day = ?').all(charId, day) as { to_char: number }[]).map((r) => r.to_char));
    const rows = db
      .prepare("SELECT id, name, level, path, last_settle_ts FROM characters WHERE id != ? AND idle_state != '' ORDER BY last_settle_ts DESC, id ASC LIMIT ?")
      .all(charId, GIFT_FRIENDS_MAX) as { id: number; name: string; level: number; path: string; last_settle_ts: number }[];
    const friends: GiftFriend[] = rows.map((r) => ({ id: r.id, name: r.name, level: r.level, path: r.path, active: now - r.last_settle_ts < GIFT_ACTIVE_MS, sentToday: sentTo.has(r.id) }));
    const inbox = (
      db
        .prepare('SELECT g.id AS id, c.name AS name, g.created AS created FROM idle_gift g JOIN characters c ON c.id = g.from_char WHERE g.to_char = ? AND g.claimed_at IS NULL AND g.created > ? ORDER BY g.id DESC LIMIT 50')
        .all(charId, now - GIFT_EXPIRE_MS) as { id: number; name: string; created: number }[]
    ).map((r): GiftInboxRow => ({ id: r.id, from: r.name, created: r.created, expiresAt: r.created + GIFT_EXPIRE_MS }));
    const sent = (db.prepare('SELECT COUNT(*) AS n FROM idle_gift WHERE from_char = ? AND day = ?').get(charId, day) as { n: number }).n;
    const claimed = (db.prepare('SELECT COUNT(*) AS n FROM idle_gift WHERE to_char = ? AND claim_day = ?').get(charId, day) as { n: number }).n;
    return { friends, inbox, sendLeft: Math.max(0, GIFT_SEND_PER_DAY - sent), claimLeft: Math.max(0, GIFT_CLAIM_PER_DAY - claimed), tinVat: st.bag?.[GIFT_ITEM] ?? 0, now };
  }

  private send(charId: number, st: IdleCharState, to: number, rid: number): GiftOut {
    if (to === charId) return fail(rid, 'self');
    const db = this.deps.sqlite;
    if (!db.prepare("SELECT 1 FROM characters WHERE id = ? AND idle_state != ''").get(to)) return fail(rid, 'no_user');
    if ((st.bag?.[GIFT_ITEM] ?? 0) < 1) return fail(rid, 'no_tin_vat');
    const now = this.now();
    const day = giftDayOf(now);
    try {
      db.transaction(() => {
        const sent = (db.prepare('SELECT COUNT(*) AS n FROM idle_gift WHERE from_char = ? AND day = ?').get(charId, day) as { n: number }).n;
        if (sent >= GIFT_SEND_PER_DAY) throw new Rollback('send_cap');
        const pair = (db.prepare('SELECT COUNT(*) AS n FROM idle_gift WHERE from_char = ? AND to_char = ? AND day = ?').get(charId, to, day) as { n: number }).n;
        if (pair >= GIFT_PER_RECIPIENT_PER_DAY) throw new Rollback('pair_cap');
        const id = Number(db.prepare('INSERT INTO idle_gift (from_char, to_char, item, qty, created, day) VALUES (?, ?, ?, 1, ?, ?)').run(charId, to, GIFT_ITEM, now, day).lastInsertRowid);
        const r = applyIdleDelta(db, charId, { mats: { [GIFT_ITEM]: -1 } }, 'gift', idleKey.gift(id), { now });
        if (!r.ok) throw new Rollback(r.reason === 'neg_mat' ? 'no_tin_vat' : 'internal');
      })();
    } catch (e) {
      return fail(rid, e instanceof Rollback ? e.code : 'internal');
    }
    this.deps.onChanged?.(charId);
    const st2 = this.deps.loadState(charId) ?? st;
    return ok(rid, this.view(charId, st2));
  }

  private claim(charId: number, st: IdleCharState, id: number, rid: number): GiftOut {
    const db = this.deps.sqlite;
    const now = this.now();
    const day = giftDayOf(now);
    const row = db.prepare('SELECT created, claimed_at FROM idle_gift WHERE id = ? AND to_char = ?').get(id, charId) as { created: number; claimed_at: number | null } | undefined;
    if (!row || row.claimed_at !== null) return fail(rid, 'nothing');
    if (now - row.created > GIFT_EXPIRE_MS) return fail(rid, 'expired');
    try {
      db.transaction(() => {
        const n = (db.prepare('SELECT COUNT(*) AS n FROM idle_gift WHERE to_char = ? AND claim_day = ?').get(charId, day) as { n: number }).n;
        if (n >= GIFT_CLAIM_PER_DAY) throw new Rollback('claim_cap');
        if (db.prepare('UPDATE idle_gift SET claimed_at = ?, claim_day = ? WHERE id = ? AND to_char = ? AND claimed_at IS NULL').run(now, day, id, charId).changes === 0) throw new Rollback('nothing');
        const rw = giftOpenReward(this.deps.data, st.level);
        const r = applyIdleDelta(db, charId, { gold: rw.linhThach, mats: { [GIFT_ITEM]: rw.tinVat } }, 'giftclaim', idleKey.giftClaim(id), { now });
        if (!r.ok) throw new Rollback(r.reason === 'dup' ? 'nothing' : 'internal');
      })();
    } catch (e) {
      return fail(rid, e instanceof Rollback ? e.code : 'internal');
    }
    this.deps.onChanged?.(charId);
    return ok(rid, this.view(charId, this.deps.loadState(charId) ?? st));
  }
}
