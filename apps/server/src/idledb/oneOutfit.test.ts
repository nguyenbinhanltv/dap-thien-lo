import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { DATA_VERSION, openDb } from '../db';
import { backupBeforeOneOutfit, migrateOneOutfit, needsOneOutfit, oneOutfitKey } from './oneOutfit';

/** DB tối thiểu theo lược đồ trước DATA_VERSION 11 (còn bảng wardrobe, cột look, ô Skin). */
function legacyDb() {
  const sqlite = new Database(':memory:');
  sqlite.exec(`
    CREATE TABLE characters (id INTEGER PRIMARY KEY, name TEXT, gold INTEGER NOT NULL DEFAULT 0, equip TEXT NOT NULL DEFAULT '{}', appearance TEXT NOT NULL DEFAULT '', look TEXT NOT NULL DEFAULT '');
    CREATE TABLE items (char_id INTEGER NOT NULL, slot INTEGER NOT NULL, item_id TEXT NOT NULL, qty INTEGER NOT NULL, plus INTEGER NOT NULL DEFAULT 0, inst TEXT, locked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, slot));
    CREATE TABLE wardrobe (char_id INTEGER NOT NULL, item_id TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, item_id));
    CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, char_id INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', delta INTEGER NOT NULL, reason TEXT NOT NULL, idem TEXT UNIQUE, ts INTEGER NOT NULL);
  `);
  const eq = JSON.stringify({ weapon: { id: 'itm_kiem', n: 1 }, skin: { id: 'itm_skin_varkessa', n: 1 } });
  sqlite.prepare("INSERT INTO characters (id, name, equip, appearance, look) VALUES (1, 'A', ?, '{\"g\":\"f\",\"dye\":\"wood_roof\",\"hair\":\"b\"}', '{\"over\":{}}')").run(eq);
  sqlite.prepare("INSERT INTO items (char_id, slot, item_id, qty) VALUES (1, 4, 'itm_skin_shadow_wolf', 1), (1, 5, 'itm_a', 3)").run();
  sqlite.prepare("INSERT INTO wardrobe (char_id, item_id) VALUES (1, 'itm_dao_bao')").run();
  const led = sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, ts) VALUES (1, 'item', ?, ?, 'old', 1)");
  led.run('itm_kiem', 1);
  led.run('itm_skin_varkessa', 1);
  led.run('itm_skin_shadow_wolf', 1);
  led.run('itm_a', 3);
  return sqlite;
}

describe('migrateOneOutfit', () => {
  it('nhận ra DB cũ cần migrate và DB trong bộ nhớ không sao lưu', () => {
    const db = legacyDb();
    expect(needsOneOutfit(db)).toBe(true);
    expect(backupBeforeOneOutfit(db, ':memory:')).toBeNull();
  });

  it('xóa skin ở túi và ô Skin kèm ledger âm, giữ đồ có chỉ số, bỏ dye/hair/look/wardrobe', () => {
    const db = legacyDb();
    const sum = migrateOneOutfit(db, 100);
    expect(sum).toMatchObject({ itemsRemoved: 2, appearanceRewritten: 1 });
    const c = db.prepare('SELECT equip, appearance FROM characters WHERE id = 1').get() as { equip: string; appearance: string };
    expect(JSON.parse(c.equip)).toEqual({ weapon: { id: 'itm_kiem', n: 1 } });
    expect(c.appearance).toBe('{"g":"f"}');
    expect(db.prepare('SELECT item_id FROM items WHERE char_id = 1').all()).toEqual([{ item_id: 'itm_a' }]);
    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'wardrobe'").get()).toBeUndefined();
    expect((db.prepare('PRAGMA table_info(characters)').all() as { name: string }[]).some((x) => x.name === 'look')).toBe(false);
    expect(db.prepare('SELECT delta FROM ledger WHERE idem = ?').get(oneOutfitKey(1, 'itm_skin_varkessa'))).toEqual({ delta: -1 });
    // Sổ cái khớp số đang giữ: skin về 0, đồ còn lại không đổi.
    const sums = db.prepare("SELECT ref, SUM(delta) AS t FROM ledger WHERE kind = 'item' GROUP BY ref ORDER BY ref").all();
    expect(sums).toEqual([
      { ref: 'itm_a', t: 3 },
      { ref: 'itm_kiem', t: 1 },
      { ref: 'itm_skin_shadow_wolf', t: 0 },
      { ref: 'itm_skin_varkessa', t: 0 },
    ]);
    expect(needsOneOutfit(db)).toBe(false);
  });

  it('idempotent: chạy lại không đổi gì thêm', () => {
    const db = legacyDb();
    migrateOneOutfit(db, 100);
    const rows = (db.prepare('SELECT COUNT(*) n FROM ledger').get() as { n: number }).n;
    expect(migrateOneOutfit(db, 200)).toMatchObject({ itemsRemoved: 0, appearanceRewritten: 0 });
    expect((db.prepare('SELECT COUNT(*) n FROM ledger').get() as { n: number }).n).toBe(rows);
  });

  it('mở DB cũ (user_version 10, còn wardrobe + skin): sao lưu trước, rồi migrate trong openDb', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-oo-'));
    const file = path.join(dir, 'game.db');
    {
      const { sqlite } = openDb(file);
      sqlite.exec("CREATE TABLE wardrobe (char_id INTEGER NOT NULL, item_id TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, item_id)); ALTER TABLE characters ADD COLUMN look TEXT NOT NULL DEFAULT ''; ALTER TABLE characters ADD COLUMN equip TEXT NOT NULL DEFAULT '{}'; CREATE TABLE items (char_id INTEGER NOT NULL, slot INTEGER NOT NULL, item_id TEXT NOT NULL, qty INTEGER NOT NULL, plus INTEGER NOT NULL DEFAULT 0, inst TEXT, locked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, slot))");
      sqlite.prepare("INSERT INTO characters (account_id, name, level, gold, equip, appearance) VALUES (1, 'cu', 5, 7, ?, '{\"g\":\"m\",\"dye\":\"attire_ink\",\"hair\":\"a\"}')").run(JSON.stringify({ skin: { id: 'itm_skin_korvaden', n: 1 } }));
      sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, ts) VALUES (1, 'item', 'itm_skin_korvaden', 1, 'old', 1)").run();
      sqlite.pragma('user_version = 10');
      sqlite.close();
    }
    const { sqlite } = openDb(file);
    const c = sqlite.prepare('SELECT appearance, gold, level FROM characters WHERE id = 1').get() as { appearance: string; gold: number; level: number };
    expect(c).toMatchObject({ appearance: '{"g":"m"}', gold: 7, level: 5 });
    expect(sqlite.pragma('user_version', { simple: true })).toBe(DATA_VERSION);
    const baks = fs.readdirSync(path.join(dir, 'backup')).filter((f) => !f.includes('pre-drop-'));
    expect(baks).toHaveLength(1);
    const bak = new Database(path.join(dir, 'backup', baks[0]!), { readonly: true });
    expect((bak.prepare('SELECT equip FROM characters WHERE id = 1').get() as { equip: string }).equip).toContain('itm_skin_korvaden');
    bak.close();
    sqlite.close();
  });
});
