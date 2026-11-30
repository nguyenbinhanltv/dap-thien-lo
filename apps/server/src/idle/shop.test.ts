// Bảo Các thật trên SQLite: chỉ tiền trong game, mua một lần/ô/ngày, Đổi Khoáng có trần và giá tăng, Gói Đạo Hữu Mới một lần, ledger khớp.
import { beforeAll, describe, expect, it } from 'vitest';
import { IDLE_C, SHOP_EXCHANGE, parseIdleMsg, shopDailyItems } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let IdleService: typeof import('./service').IdleService;
let SqliteIdleStore: typeof import('./sqliteStore').SqliteIdleStore;
let auditLedger: typeof import('../idledb/audit').auditLedger;

beforeAll(async () => {
  ({ openDb } = await import('../db'));
  ({ IdleService } = await import('./service'));
  ({ SqliteIdleStore } = await import('./sqliteStore'));
  ({ auditLedger } = await import('../idledb/audit'));
});

function setup() {
  const { sqlite } = openDb(':memory:');
  let t = Date.now();
  const store = new SqliteIdleStore(sqlite);
  const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 'x' });
  let rid = 1;
  const mk = (): number => {
    const id = Number(sqlite.prepare('INSERT INTO characters (account_id, name) VALUES ((SELECT COALESCE(MAX(account_id),0)+1 FROM characters), ?)').run('s' + Math.random()).lastInsertRowid);
    svc.join(id);
    return id;
  };
  const addGold = (id: number, n: number): void => {
    sqlite.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').run(n, id);
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'gold', '', ?, 'test', ?, ?)").run(id, n, `g-${id}-${Math.random()}`, t);
    svc.reload(id);
  };
  const addMat = (id: number, mat: string, n: number): void => {
    sqlite.prepare('INSERT INTO materials (char_id, mat_id, qty) VALUES (?, ?, ?) ON CONFLICT (char_id, mat_id) DO UPDATE SET qty = qty + excluded.qty').run(id, mat, n);
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'mat', ?, ?, 'test', ?, ?)").run(id, mat, n, `m-${id}-${Math.random()}`, t);
    svc.reload(id);
  };
  const buy = (id: number, item: string) => svc.handle(id, { t: IDLE_C.SHOP_BUY, reqId: rid++, id: item }).res;
  const exch = (id: number) => svc.handle(id, { t: IDLE_C.SHOP_EXCHANGE, reqId: rid++ }).res;
  const banner = (id: number) => svc.handle(id, { t: IDLE_C.SHOP_BANNER, reqId: rid++ }).res;
  // Lùi ngày đã lưu của Bảo Các về hôm qua (DB từ chối giờ tương lai nên không tua đồng hồ thật): mô phỏng "sang ngày mới".
  const nextDay = (id: number): void => {
    const meta = JSON.parse((sqlite.prepare('SELECT idle_state FROM characters WHERE id = ?').get(id) as { idle_state: string }).idle_state) as { shop?: { day: number } };
    if (meta.shop) meta.shop.day -= 1;
    sqlite.prepare('UPDATE characters SET idle_state = ? WHERE id = ?').run(JSON.stringify(meta), id);
    svc.reload(id);
  };
  return { sqlite, svc, mk, addGold, addMat, buy, exch, banner, nextDay, advance: (ms: number) => (t += ms) };
}

describe('Bảo Các thật', () => {
  it('view có hàng Hằng Ngày; mua ô miễn phí một lần/ngày, sang ngày mua lại được; sổ cái khớp', () => {
    const h = setup();
    const a = h.mk();
    const v = h.svc.view(a)!;
    expect(v.shop?.items.map((i) => i.id)).toContain('d_ore_free');
    expect(h.buy(a, 'd_ore_free')?.ok).toBe(true);
    expect(h.buy(a, 'd_ore_free')).toMatchObject({ ok: false, err: 'shop_bought' });
    expect(h.buy(a, 'khong_co')).toMatchObject({ ok: false, err: 'shop_gone' });
    const ore = h.svc.view(a)!.shop!.items.find((i) => i.id === 'd_ore_free')!.ref!;
    expect(h.svc.view(a)!.ores[ore]).toBe(20);
    h.nextDay(a);
    expect(h.svc.view(a)!.shop!.items.find((i) => i.id === 'd_ore_free')!.bought).toBe(false);
    expect(h.buy(a, 'd_ore_free')).toEqual({ reqId: expect.any(Number), ok: true });
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('thiếu tiền bị từ chối không đổi gì; đủ Linh Thạch/Đạo Bài thì trừ đúng giá', () => {
    const h = setup();
    const a = h.mk();
    expect(h.buy(a, 'd_ore_50')).toMatchObject({ ok: false, err: 'linh_thach' });
    expect(h.buy(a, 'd_ore_100')).toMatchObject({ ok: false, err: 'shop_coin' });
    const price = h.svc.view(a)!.shop!.items.find((i) => i.id === 'd_ore_50')!.price;
    h.addGold(a, price + 5);
    expect(h.buy(a, 'd_ore_50')?.ok).toBe(true);
    expect(h.svc.view(a)!.linhThach).toBe(5);
    const dao = h.svc.view(a)!.shop!.items.find((i) => i.id === 'd_ore_100')!.price;
    h.addMat(a, 'dao_bai', dao + 5);
    expect(h.buy(a, 'd_ore_100')?.ok).toBe(true);
    expect(h.svc.view(a)!.bag?.dao_bai).toBe(5);
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('Đổi Khoáng: giá tăng mỗi lần, trần/ngày, reset sang ngày; Gói Đạo Hữu Mới một lần', () => {
    const h = setup();
    const a = h.mk();
    h.addGold(a, 1_000_000);
    const prices: number[] = [];
    for (let i = 0; i < SHOP_EXCHANGE.cap; i++) {
      prices.push(h.svc.view(a)!.shop!.exchange.price);
      expect(h.exch(a)?.ok).toBe(true);
    }
    expect(prices.every((p, i) => i === 0 || p > prices[i - 1]!)).toBe(true);
    expect(h.exch(a)).toMatchObject({ ok: false, err: 'shop_cap' });
    expect(h.svc.view(a)!.shop!.exchange.left).toBe(0);
    h.nextDay(a);
    expect(h.svc.view(a)!.shop!.exchange.left).toBe(SHOP_EXCHANGE.cap);
    expect(h.banner(a)?.ok).toBe(true);
    expect(h.banner(a)).toMatchObject({ ok: false, err: 'shop_have' });
    h.nextDay(a);
    expect(h.banner(a)).toMatchObject({ ok: false, err: 'shop_have' });
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('mua rồi phân giải không có lời: giá Khoáng ≥ giá phân giải × 2', () => {
    const h = setup();
    const a = h.mk();
    const v = h.svc.view(a)!;
    const it = v.shop!.items.find((i) => i.id === 'd_ore_50')!;
    const value = IDLE_DATA.ores.find((o) => o.id === it.ref)!.value;
    expect(it.price).toBeGreaterThanOrEqual(it.qty * value * 2);
    expect(v.shop!.exchange.price).toBeGreaterThanOrEqual(SHOP_EXCHANGE.ore * value * 2);
  });

  it('mọi cảnh giới: số lượng > 0, ô trả phí có giá > 0, Khoáng bằng Đạo Bài không rẻ hơn Linh Thạch quy đổi', async () => {
    const { newCharState, questGold } = await import('@dtl/shared');
    for (const level of [1, 8, 16, 24, 32, 40, 47]) {
      const st = newCharState('kiem_tu', 0);
      st.level = level;
      for (const it of shopDailyItems(st, IDLE_DATA)) {
        expect(it.qty).toBeGreaterThan(0);
        if (it.id !== 'd_ore_free') expect(it.price).toBeGreaterThan(0);
      }
      const o100 = shopDailyItems(st, IDLE_DATA).find((i) => i.id === 'd_ore_100')!;
      const val = IDLE_DATA.ores.find((o) => o.id === o100.ref)!.value;
      expect(o100.price * Math.max(1, questGold(IDLE_DATA, level, 1))).toBeGreaterThanOrEqual(100 * val);
    }
  });

  it('parse: id hợp lệ, bỏ trường thừa (giá/số lượng do client không được tin)', () => {
    expect(parseIdleMsg(IDLE_C.SHOP_BUY, { reqId: 1, id: 'd_ore_50', price: 0, qty: 999 })).toEqual({ t: IDLE_C.SHOP_BUY, reqId: 1, id: 'd_ore_50' });
    expect(parseIdleMsg(IDLE_C.SHOP_BUY, { reqId: 1, id: '../x' })).toBeNull();
    expect(parseIdleMsg(IDLE_C.SHOP_BUY, { reqId: 1 })).toBeNull();
    expect(parseIdleMsg(IDLE_C.SHOP_EXCHANGE, { reqId: 1, n: 5 })).toEqual({ t: IDLE_C.SHOP_EXCHANGE, reqId: 1 });
  });
});
