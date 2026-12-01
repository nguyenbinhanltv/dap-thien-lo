// Migration 02/12 (B2, DATA_VERSION 13, "bỏ túi đồ MMORPG"): idle không có túi ô / ô trang bị kiểu MMORPG.
// Trang bị idle nằm trong `characters.idle_state` (JSON), nguyên liệu ở `materials`, mảnh Đồ Phổ ở `blueprints` — không ai đọc bảng `items` hay cột `characters.equip`.
// BỎ: bảng `items`, cột `characters.equip`.
// GIỮ NGUYÊN: toàn bộ `ledger` (không xóa/sửa dòng cũ). Với mỗi (nhân vật, vật phẩm) mà sổ cái `kind='item'` còn số ròng ≠ 0, thêm MỘT dòng bù trừ
//   `kind='item'`, `delta = -ròng`, `reason = 'idle:dropbag:v13'`, `idem = 'idle:dropbag:<charId>:<itemId>'`, để tổng ledger `item` của mọi nhân vật = 0 sau migration.
// Một transaction trong `migrate` (db.ts, user_version < 13); sao lưu DB thật trước (`backupBeforeDropBag`: VACUUM INTO + integrity_check); idempotent.
// Dấu vết: `idle_meta` khóa `bag_drop_v13` ghi số dòng `items`, số nhân vật còn `equip`, số dòng ledger bù.
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { backupDb } from './reset';

export const DROP_BAG_META_KEY = 'bag_drop_v13';
export const DROP_BAG_REASON = 'idle:dropbag:v13';
export const dropBagKey = (charId: number, itemId: string): string => `idle:dropbag:${charId}:${itemId}`;

const hasTable = (sqlite: Database.Database, name: string): boolean => !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
const hasColumn = (sqlite: Database.Database, table: string, col: string): boolean => (sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);

/** Còn gì để bỏ không (để biết có cần sao lưu/migrate không). */
export function hasBagLeftovers(sqlite: Database.Database): boolean {
  return hasTable(sqlite, 'items') || (hasTable(sqlite, 'characters') && hasColumn(sqlite, 'characters', 'equip'));
}

/** Sao lưu DB (file) trước khi migrate; bỏ qua DB trong bộ nhớ hoặc DB không còn gì để bỏ. Trả đường dẫn sao lưu hoặc null. */
export function backupBeforeDropBag(sqlite: Database.Database, dbFile: string, now = Date.now()): string | null {
  if (dbFile === ':memory:' || !fs.existsSync(dbFile)) return null;
  if (!hasBagLeftovers(sqlite)) return null;
  const t = new Date(now).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const base = path.basename(dbFile, path.extname(dbFile));
  return backupDb(sqlite, path.join(path.dirname(dbFile), 'backup', `${base}.pre-drop-bag-${t}.db`));
}

export interface DropBagSummary {
  itemRows: number;
  equipChars: number;
  ledgerComp: number;
}

/** Bỏ túi đồ MMORPG. Idempotent. Gọi trong transaction (sau khi đã sao lưu). */
export function migrateDropBag(sqlite: Database.Database, now = Date.now()): DropBagSummary {
  const sum: DropBagSummary = { itemRows: 0, equipChars: 0, ledgerComp: 0 };
  if (!hasBagLeftovers(sqlite)) return sum;
  if (hasTable(sqlite, 'items')) sum.itemRows = (sqlite.prepare('SELECT COUNT(*) AS n FROM items').get() as { n: number }).n;
  if (hasTable(sqlite, 'characters') && hasColumn(sqlite, 'characters', 'equip'))
    sum.equipChars = (sqlite.prepare("SELECT COUNT(*) AS n FROM characters WHERE equip NOT IN ('', '{}')").get() as { n: number }).n;

  if (hasTable(sqlite, 'ledger')) {
    const ins = sqlite.prepare('INSERT OR IGNORE INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const nets = sqlite.prepare("SELECT char_id, ref, SUM(delta) AS net FROM ledger WHERE kind = 'item' GROUP BY char_id, ref HAVING SUM(delta) != 0").all() as {
      char_id: number;
      ref: string;
      net: number;
    }[];
    for (const r of nets) sum.ledgerComp += ins.run(r.char_id, 'item', r.ref, -r.net, DROP_BAG_REASON, dropBagKey(r.char_id, r.ref), now).changes;
  }

  if (hasTable(sqlite, 'items')) sqlite.exec('DROP TABLE items');
  if (hasTable(sqlite, 'characters') && hasColumn(sqlite, 'characters', 'equip')) sqlite.exec('ALTER TABLE characters DROP COLUMN equip');
  if (hasTable(sqlite, 'idle_meta')) sqlite.prepare('INSERT OR IGNORE INTO idle_meta (key, value) VALUES (?, ?)').run(DROP_BAG_META_KEY, JSON.stringify({ ts: now, ...sum }));
  return sum;
}
