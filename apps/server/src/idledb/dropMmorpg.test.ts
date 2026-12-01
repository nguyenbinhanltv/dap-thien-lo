import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { auditLedger } from './audit';
import { backupBeforeDropMmorpg, DROP_META_KEY, migrateDropMmorpg } from './dropMmorpg';

/** DB "cũ" (v11): có branches, practice_snap, cột quests/tele/bk cùng các bảng idle. */
function legacy(file = ':memory:'): Database.Database {
  const db = new Database(file);
  db.exec(`
    CREATE TABLE characters (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL UNIQUE, name TEXT NOT NULL UNIQUE, level INTEGER NOT NULL DEFAULT 1,
      gold INTEGER NOT NULL DEFAULT 0, equip TEXT NOT NULL DEFAULT '{}', quests TEXT NOT NULL DEFAULT '{}', meta TEXT NOT NULL DEFAULT '{}', bk INTEGER NOT NULL DEFAULT 0, tele TEXT NOT NULL DEFAULT '');
    CREATE TABLE branches (char_id INTEGER NOT NULL, method TEXT NOT NULL, tier INTEGER NOT NULL, branch TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, method, tier));
    CREATE TABLE practice_snap (char_id INTEGER PRIMARY KEY, data TEXT NOT NULL, ts INTEGER NOT NULL);
    CREATE TABLE items (char_id INTEGER NOT NULL, slot INTEGER NOT NULL, item_id TEXT NOT NULL, qty INTEGER NOT NULL, plus INTEGER NOT NULL DEFAULT 0, inst TEXT, locked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, slot));
    CREATE TABLE materials (char_id INTEGER NOT NULL, mat_id TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, mat_id));
    CREATE TABLE blueprints (char_id INTEGER NOT NULL, bp_id TEXT NOT NULL, shards INTEGER NOT NULL DEFAULT 0, level INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, bp_id));
    CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, char_id INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', delta INTEGER NOT NULL, reason TEXT NOT NULL, idem TEXT UNIQUE, ts INTEGER NOT NULL);
    CREATE TABLE idle_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  db.prepare("INSERT INTO characters (account_id, name, gold, bk, tele) VALUES (1, 'a', 500, 5, '[]')").run();
  db.prepare("INSERT INTO branches (char_id, method, tier, branch) VALUES (1, 'm', 1, 'b')").run();
  db.prepare("INSERT INTO practice_snap (char_id, data, ts) VALUES (1, '{}', 1)").run();
  db.prepare("INSERT INTO items (char_id, slot, item_id, qty) VALUES (1, 0, 'itm_a', 4)").run();
  db.prepare("INSERT INTO materials (char_id, mat_id, qty) VALUES (1, 'kt_x', 9)").run();
  db.prepare("INSERT INTO blueprints (char_id, bp_id, shards) VALUES (1, 'bp', 3)").run();
  const led = db.prepare('INSERT INTO ledger (char_id, kind, ref, delta, reason, ts) VALUES (1, ?, ?, ?, ?, 1)');
  led.run('gold', '', 500, 'x');
  led.run('item', 'itm_a', 4, 'x');
  led.run('mat', 'kt_x', 9, 'x');
  led.run('shard', 'bp', 3, 'x');
  return db;
}

describe('migration v12: bỏ bảng/cột MMORPG (W3c)', () => {
  it('bỏ branches/practice_snap và cột quests/tele/bk; giữ items/materials/blueprints/ledger; sổ cái vẫn khớp', () => {
    const db = legacy();
    const ledBefore = db.prepare('SELECT * FROM ledger ORDER BY id').all();
    expect(auditLedger(db).problems).toEqual([]);
    const s = migrateDropMmorpg(db, 123);
    expect(s.tablesDropped).toEqual({ branches: 1, practice_snap: 1 });
    expect(s.columnsDropped).toEqual(['quests', 'tele', 'bk']);
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    expect(names).not.toContain('branches');
    expect(names).not.toContain('practice_snap');
    expect(names).toEqual(expect.arrayContaining(['items', 'materials', 'blueprints', 'ledger']));
    const cols = (db.prepare('PRAGMA table_info(characters)').all() as { name: string }[]).map((c) => c.name);
    expect(cols).not.toEqual(expect.arrayContaining(['quests']));
    expect(cols).not.toContain('tele');
    expect(cols).not.toContain('bk');
    expect(db.prepare('SELECT * FROM ledger ORDER BY id').all()).toEqual(ledBefore);
    expect(db.prepare('SELECT qty FROM items').all()).toEqual([{ qty: 4 }]);
    expect(auditLedger(db).problems).toEqual([]);
    expect(JSON.parse((db.prepare('SELECT value FROM idle_meta WHERE key = ?').get(DROP_META_KEY) as { value: string }).value)).toMatchObject({ ts: 123, columnsDropped: ['quests', 'tele', 'bk'] });
  });

  it('idempotent: chạy lại không đổi gì', () => {
    const db = legacy();
    migrateDropMmorpg(db, 1);
    const again = migrateDropMmorpg(db, 2);
    expect(again).toEqual({ tablesDropped: {}, columnsDropped: [] });
    expect((db.prepare('SELECT value FROM idle_meta WHERE key = ?').get(DROP_META_KEY) as { value: string }).value).toContain('"ts":1');
  });

  it('sao lưu file trước khi bỏ, không sao lưu khi không còn gì để bỏ; bản sao còn đủ bảng cũ', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-drop-'));
    const file = path.join(dir, 'game.db');
    const db = legacy(file);
    const bak = backupBeforeDropMmorpg(db, file, Date.UTC(2026, 11, 1, 5, 0, 0));
    expect(bak).toContain(path.join(dir, 'backup'));
    expect(fs.existsSync(bak!)).toBe(true);
    migrateDropMmorpg(db);
    const copy = new Database(bak!, { readonly: true });
    expect((copy.prepare('SELECT COUNT(*) n FROM branches').get() as { n: number }).n).toBe(1);
    expect(copy.prepare('PRAGMA table_info(characters)').all().length).toBeGreaterThan(0);
    copy.close();
    expect(backupBeforeDropMmorpg(db, file)).toBeNull();
    expect(backupBeforeDropMmorpg(db, ':memory:')).toBeNull();
    db.close();
  });
});
