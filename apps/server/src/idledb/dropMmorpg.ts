// Migration 01/12 (W3c, "dọn bảng DB MMORPG"): bỏ phần dữ liệu chỉ hệ MMORPG/Sandbox dùng, KHÔNG đụng dữ liệu idle.
// BỎ: bảng `branches` (nhánh công pháp), `practice_snap` (ảnh chụp phòng tập), cột `characters.quests`, `characters.tele`, `characters.bk`.
// GIỮ (idle dùng): `items`, `materials`, `blueprints` (kho idle, ledger kind item/mat/shard), `equip`, `meta`, toàn bộ `ledger` (không xóa, không sửa dòng nào).
// Một transaction trong `migrate` (db.ts, user_version < 12); sao lưu DB thật trước (`backupBeforeDropMmorpg`); idempotent (chạy lại không đổi gì).
// Dấu vết: `idle_meta` khóa `mmorpg_drop_v12` ghi số dòng đã bỏ mỗi bảng/cột.
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { backupDb } from './reset';

export const DROP_TABLES = ['branches', 'practice_snap'] as const;
export const DROP_COLUMNS = ['quests', 'tele', 'bk'] as const;
export const DROP_META_KEY = 'mmorpg_drop_v12';

const hasTable = (sqlite: Database.Database, name: string): boolean => !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
const hasColumn = (sqlite: Database.Database, table: string, col: string): boolean => (sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);

/** Còn gì để bỏ không (để biết có cần sao lưu/migrate không). */
export function hasMmorpgLeftovers(sqlite: Database.Database): boolean {
  return DROP_TABLES.some((t) => hasTable(sqlite, t)) || (hasTable(sqlite, 'characters') && DROP_COLUMNS.some((c) => hasColumn(sqlite, 'characters', c)));
}

/** Sao lưu DB (file) trước khi migrate; bỏ qua DB trong bộ nhớ. Trả đường dẫn sao lưu hoặc null. */
export function backupBeforeDropMmorpg(sqlite: Database.Database, dbFile: string, now = Date.now()): string | null {
  if (dbFile === ':memory:' || !fs.existsSync(dbFile)) return null;
  if (!hasMmorpgLeftovers(sqlite)) return null;
  const t = new Date(now).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const base = path.basename(dbFile, path.extname(dbFile));
  return backupDb(sqlite, path.join(path.dirname(dbFile), 'backup', `${base}.pre-drop-mmorpg-${t}.db`));
}

export interface DropMmorpgSummary {
  tablesDropped: Record<string, number>;
  columnsDropped: string[];
}

/** Bỏ bảng/cột MMORPG. Idempotent. Gọi trong transaction (sau khi đã sao lưu). */
export function migrateDropMmorpg(sqlite: Database.Database, now = Date.now()): DropMmorpgSummary {
  const sum: DropMmorpgSummary = { tablesDropped: {}, columnsDropped: [] };
  for (const t of DROP_TABLES) {
    if (!hasTable(sqlite, t)) continue;
    sum.tablesDropped[t] = (sqlite.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
    sqlite.exec(`DROP TABLE ${t}`);
  }
  if (hasTable(sqlite, 'characters')) {
    for (const c of DROP_COLUMNS) {
      if (!hasColumn(sqlite, 'characters', c)) continue;
      sqlite.exec(`ALTER TABLE characters DROP COLUMN ${c}`);
      sum.columnsDropped.push(c);
    }
  }
  if (hasTable(sqlite, 'idle_meta') && (Object.keys(sum.tablesDropped).length || sum.columnsDropped.length))
    sqlite.prepare('INSERT OR IGNORE INTO idle_meta (key, value) VALUES (?, ?)').run(DROP_META_KEY, JSON.stringify({ ts: now, ...sum }));
  return sum;
}
