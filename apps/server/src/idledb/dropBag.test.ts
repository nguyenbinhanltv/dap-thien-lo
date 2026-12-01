import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { auditLedger } from './audit';
import { backupBeforeDropBag, DROP_BAG_META_KEY, DROP_BAG_REASON, dropBagKey, hasBagLeftovers, migrateDropBag } from './dropBag';

/** DB "cũ" (v12): có bảng items, cột equip, ledger item khớp với túi + trang bị. */
function legacy(file = ':memory:'): Database.Database {
  const db = new Database(file);
  db.exec(`
    CREATE TABLE characters (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL UNIQUE, name TEXT NOT NULL UNIQUE, level INTEGER NOT NULL DEFAULT 1,
      gold INTEGER NOT NULL DEFAULT 0, equip TEXT NOT NULL DEFAULT '{}', meta TEXT NOT NULL DEFAULT '{}');
    CREATE TABLE items (char_id INTEGER NOT NULL, slot INTEGER NOT NULL, item_id TEXT NOT NULL, qty INTEGER NOT NULL, plus INTEGER NOT NULL DEFAULT 0, inst TEXT, locked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, slot));
    CREATE TABLE materials (char_id INTEGER NOT NULL, mat_id TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, mat_id));
    CREATE TABLE blueprints (char_id INTEGER NOT NULL, bp_id TEXT NOT NULL, shards INTEGER NOT NULL DEFAULT 0, level INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, bp_id));
    CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, char_id INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', delta INTEGER NOT NULL, reason TEXT NOT NULL, idem TEXT UNIQUE, ts INTEGER NOT NULL);
    CREATE TABLE idle_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  db.prepare("INSERT INTO characters (account_id, name, gold, equip) VALUES (1, 'a', 500, ?), (2, 'b', 0, '{}')").run(JSON.stringify({ weapon: { id: 'itm_kiem', n: 1 }, robe: { id: 'itm_ao', n: 1 } }));
  db.prepare("INSERT INTO items (char_id, slot, item_id, qty) VALUES (1, 0, 'itm_a', 4)").run();
  db.prepare("INSERT INTO materials (char_id, mat_id, qty) VALUES (1, 'kt_x', 9)").run();
  db.prepare("INSERT INTO blueprints (char_id, bp_id, shards) VALUES (1, 'bp', 3)").run();
  const led = db.prepare('INSERT INTO ledger (char_id, kind, ref, delta, reason, ts) VALUES (1, ?, ?, ?, ?, 1)');
  led.run('gold', '', 500, 'x');
  led.run('item', 'itm_a', 6, 'buy');
  led.run('item', 'itm_a', -2, 'sell');
  led.run('item', 'itm_kiem', 1, 'drop');
  led.run('item', 'itm_ao', 1, 'drop');
  led.run('mat', 'kt_x', 9, 'x');
  led.run('shard', 'bp', 3, 'x');
  return db;
}

describe('migration v13: bỏ túi đồ MMORPG (B2)', () => {
  it('bù trừ ledger item về 0, bỏ items + equip, giữ mat/shard/gold, sổ cái khớp', () => {
    const db = legacy();
    expect(hasBagLeftovers(db)).toBe(true);
    const before = db.prepare('SELECT * FROM ledger ORDER BY id').all();
    const s = migrateDropBag(db, 123);
    expect(s).toEqual({ itemRows: 1, equipChars: 1, ledgerComp: 3 });
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    expect(names).not.toContain('items');
    expect(names).toEqual(expect.arrayContaining(['materials', 'blueprints', 'ledger']));
    expect((db.prepare('PRAGMA table_info(characters)').all() as { name: string }[]).map((c) => c.name)).not.toContain('equip');
    // Lịch sử giữ nguyên, chỉ thêm 3 dòng bù có idem + lý do.
    const after = db.prepare('SELECT * FROM ledger ORDER BY id').all();
    expect(after.slice(0, before.length)).toEqual(before);
    const comp = db.prepare('SELECT char_id, ref, delta, reason, idem FROM ledger WHERE reason = ? ORDER BY ref').all(DROP_BAG_REASON);
    expect(comp).toEqual([
      { char_id: 1, ref: 'itm_a', delta: -4, reason: DROP_BAG_REASON, idem: dropBagKey(1, 'itm_a') },
      { char_id: 1, ref: 'itm_ao', delta: -1, reason: DROP_BAG_REASON, idem: dropBagKey(1, 'itm_ao') },
      { char_id: 1, ref: 'itm_kiem', delta: -1, reason: DROP_BAG_REASON, idem: dropBagKey(1, 'itm_kiem') },
    ]);
    expect(auditLedger(db).problems).toEqual([]);
    expect(JSON.parse((db.prepare('SELECT value FROM idle_meta WHERE key = ?').get(DROP_BAG_META_KEY) as { value: string }).value)).toMatchObject({ ts: 123, itemRows: 1, equipChars: 1, ledgerComp: 3 });
  });

  it('idempotent: chạy lại không đổi gì; DB mới (không có items/equip) là no-op', () => {
    const db = legacy();
    migrateDropBag(db, 1);
    const n = (db.prepare('SELECT COUNT(*) n FROM ledger').get() as { n: number }).n;
    expect(migrateDropBag(db, 2)).toEqual({ itemRows: 0, equipChars: 0, ledgerComp: 0 });
    expect((db.prepare('SELECT COUNT(*) n FROM ledger').get() as { n: number }).n).toBe(n);
    expect((db.prepare('SELECT value FROM idle_meta WHERE key = ?').get(DROP_BAG_META_KEY) as { value: string }).value).toContain('"ts":1');
    expect(hasBagLeftovers(db)).toBe(false);
  });

  it('sao lưu VACUUM INTO trước khi bỏ; không sao lưu khi không còn gì hoặc DB bộ nhớ; bản sao còn đủ bảng cũ', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-bag-'));
    const file = path.join(dir, 'game.db');
    const db = legacy(file);
    const bak = backupBeforeDropBag(db, file, Date.UTC(2026, 11, 2, 5, 0, 0));
    expect(bak).toContain(path.join(dir, 'backup'));
    migrateDropBag(db);
    const copy = new Database(bak!, { readonly: true });
    expect((copy.prepare('SELECT COUNT(*) n FROM items').get() as { n: number }).n).toBe(1);
    expect(copy.pragma('integrity_check', { simple: true })).toBe('ok');
    copy.close();
    expect(backupBeforeDropBag(db, file)).toBeNull();
    expect(backupBeforeDropBag(db, ':memory:')).toBeNull();
    db.close();
  });
});
