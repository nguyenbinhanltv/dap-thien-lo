// Tặng Lễ / Đạo Hữu trên SQLite thật: chuyển đúng 1 Tín Vật, hạn mức, tự tặng, hết hạn, nhận hai lần, sổ cái khớp.
import { beforeAll, describe, expect, it } from 'vitest';
import { GIFT_C, GIFT_EXPIRE_MS, GIFT_GAP_MS, GIFT_SEND_PER_DAY, parseGiftMsg, QUEST_DAY_MS } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let IdleService: typeof import('./service').IdleService;
let SqliteIdleStore: typeof import('./sqliteStore').SqliteIdleStore;
let GiftService: typeof import('./gift').GiftService;
let auditLedger: typeof import('../idledb/audit').auditLedger;

beforeAll(async () => {
  ({ openDb } = await import('../db'));
  ({ IdleService } = await import('./service'));
  ({ SqliteIdleStore } = await import('./sqliteStore'));
  ({ GiftService } = await import('./gift'));
  ({ auditLedger } = await import('../idledb/audit'));
});

function setup() {
  const { sqlite } = openDb(':memory:');
  let t = Date.now();
  const store = new SqliteIdleStore(sqlite);
  const idle = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 'x' });
  const gift = new GiftService({ sqlite, data: IDLE_DATA, loadState: (id) => store.load(id), now: () => t, onChanged: (id) => idle.reload(id) });
  let rid = 1;
  const mk = (name: string, tin = 0): number => {
    const id = Number(sqlite.prepare('INSERT INTO characters (account_id, name) VALUES ((SELECT COALESCE(MAX(account_id),0)+1 FROM characters), ?)').run(name).lastInsertRowid);
    idle.join(id);
    if (tin) {
      sqlite.prepare("INSERT INTO materials (char_id, mat_id, qty) VALUES (?, 'tin_vat', ?)").run(id, tin);
      sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'mat', 'tin_vat', ?, 'test', ?, ?)").run(id, tin, `t-${id}`, t);
    }
    idle.reload(id);
    return id;
  };
  // mỗi lệnh cách nhau quá giãn cách chống dồn dập (trừ khi test chủ ý thử `busy`)
  const send = (from: number, to: number, fast = false) => {
    if (!fast) t += GIFT_GAP_MS + 1;
    return gift.handle(from, { t: GIFT_C.SEND, reqId: rid++, to });
  };
  const claim = (who: number, id: number) => {
    t += GIFT_GAP_MS + 1;
    return gift.handle(who, { t: GIFT_C.CLAIM, reqId: rid++, id });
  };
  const view = (who: number) => gift.handle(who, { t: GIFT_C.STATE, reqId: rid++ }).view!;
  const tin = (id: number): number => (sqlite.prepare("SELECT COALESCE(SUM(qty),0) AS q FROM materials WHERE char_id = ? AND mat_id = 'tin_vat'").get(id) as { q: number }).q;
  return { sqlite, mk, send, claim, view, tin, advance: (ms: number) => (t += ms) };
}

describe('Tặng Lễ / Đạo Hữu', () => {
  it('gửi trừ đúng 1 Tín Vật; người nhận chỉ được cộng khi bấm Nhận, một lần; sổ cái khớp', () => {
    const h = setup();
    const a = h.mk('a', 3);
    const b = h.mk('b');
    expect(h.send(a, b).res.ok).toBe(true);
    expect(h.tin(a)).toBe(2);
    expect(h.tin(b)).toBe(0);
    const inbox = h.view(b).inbox;
    expect(inbox).toHaveLength(1);
    expect(inbox[0]!.from).toBe('a');
    expect(h.claim(a, inbox[0]!.id).res).toMatchObject({ ok: false, err: 'nothing' }); // người khác không nhận hộ được
    expect(h.claim(b, inbox[0]!.id).res.ok).toBe(true);
    expect(h.tin(b)).toBe(1);
    expect((h.sqlite.prepare('SELECT gold FROM characters WHERE id = ?').get(b) as { gold: number }).gold).toBe(0); // chỉ chuyển Tín Vật, không sinh Linh Thạch
    h.advance(GIFT_GAP_MS + 1);
    expect(h.claim(b, inbox[0]!.id).res).toMatchObject({ ok: false, err: 'nothing' });
    expect(h.view(b).inbox).toHaveLength(0);
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('không tự tặng, không người lạ, không có Tín Vật; hạn mức 1 lần/người và 3 lần/ngày', () => {
    const h = setup();
    const a = h.mk('a', 10);
    const b = h.mk('b');
    const c = h.mk('c');
    const d = h.mk('d');
    const e = h.mk('e');
    expect(h.send(a, a).res).toMatchObject({ ok: false, err: 'self' });
    expect(h.send(a, 9999).res).toMatchObject({ ok: false, err: 'no_user' });
    expect(h.send(h.mk('trong'), b).res).toMatchObject({ ok: false, err: 'no_tin_vat' });
    h.advance(GIFT_GAP_MS + 1);
    expect(h.send(a, b).res.ok).toBe(true);
    h.advance(GIFT_GAP_MS + 1);
    expect(h.send(a, b).res).toMatchObject({ ok: false, err: 'pair_cap' });
    h.advance(GIFT_GAP_MS + 1);
    expect(h.send(a, c).res.ok).toBe(true);
    h.advance(GIFT_GAP_MS + 1);
    expect(h.send(a, d).res.ok).toBe(true);
    h.advance(GIFT_GAP_MS + 1);
    expect(h.send(a, e).res).toMatchObject({ ok: false, err: 'send_cap' });
    expect(GIFT_SEND_PER_DAY).toBe(3);
    expect(h.tin(a)).toBe(7);
    // gửi dồn dập bị chặn
    expect(h.send(a, e, true).res).toMatchObject({ ok: false, err: 'busy' });
    // sang ngày: gửi lại được cho cùng người
    h.advance(3 * QUEST_DAY_MS);
    expect(h.send(a, b).res.ok).toBe(true);
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('quà hết hạn sau 14 ngày (Tín Vật không hoàn); nhận tối đa 10/ngày', () => {
    const h = setup();
    const a = h.mk('a', 20);
    const b = h.mk('b');
    const senders = Array.from({ length: 11 }, (_, i) => h.mk('s' + i, 1));
    expect(h.send(a, b).res.ok).toBe(true);
    const id = h.view(b).inbox[0]!.id;
    h.advance(GIFT_EXPIRE_MS + 1000);
    expect(h.view(b).inbox).toHaveLength(0);
    expect(h.claim(b, id).res).toMatchObject({ ok: false, err: 'expired' });
    expect(h.tin(a)).toBe(19);
    // trần nhận 10/ngày: dựng 11 quà từ 11 người khác nhau
    const ids: number[] = [];
    for (const s of senders) {
      h.advance(GIFT_GAP_MS + 1);
      expect(h.send(s, b).res.ok).toBe(true);
    }
    for (const r of h.view(b).inbox) ids.push(r.id);
    let okN = 0;
    for (const gid of ids) {
      h.advance(GIFT_GAP_MS + 1);
      if (h.claim(b, gid).res.ok) okN++;
    }
    expect(okN).toBe(10);
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('parseGiftMsg: id nguyên dương, bỏ trường thừa', () => {
    expect(parseGiftMsg(GIFT_C.SEND, { reqId: 1, to: 5, qty: 99 })).toEqual({ t: GIFT_C.SEND, reqId: 1, to: 5 });
    for (const p of [{ reqId: 1, to: 0 }, { reqId: 1, to: -2 }, { reqId: 1, to: 1.5 }, { reqId: 1, to: '5' }, { reqId: 1 }]) expect(parseGiftMsg(GIFT_C.SEND, p)).toBeNull();
    expect(parseGiftMsg(GIFT_C.CLAIM, { reqId: 1, id: 7 })).toEqual({ t: GIFT_C.CLAIM, reqId: 1, id: 7 });
    expect(parseGiftMsg('idle.gift.khac', { reqId: 1 })).toBeNull();
  });
});
