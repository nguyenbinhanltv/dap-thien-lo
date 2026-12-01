// Migration 01/12 ("chỉ 1 trang phục": Kiếm tu nam/nữ + Lâm Thồn nam): gỡ tủ ngoại trang, nhuộm, tóc, màu đạo bào và ô Skin.
// GIỮ: mọi chỉ số/trang bị có chỉ số (robe/bộ trang bị chỉ còn là món thường, không đổi hình), giới tính.
// BỎ: bảng `wardrobe`, cột `characters.look`, khóa `dye`/`hair` trong `characters.appearance`, vật phẩm Skin (`itm_skin_*`) ở túi/ô Skin
// (không đền), món `itm_dao_huu_cu` (robe chỉ-hình, không chỉ số).
// Vật phẩm bị xóa ghi một dòng ledger `item` âm (`idle:oneoutfit`, khóa `idle:oneoutfit:<char>:<món>`) để `ledger:check` vẫn khớp; chạy lại không nhân đôi.
// Chạy trong MỘT transaction của `migrate` (db.ts, user_version < 11); sao lưu DB trước khi chạy (`backupBeforeOneOutfit`).
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { backupDb } from './reset';

/** Vật phẩm chỉ-hình đã gỡ: toàn bộ skin `itm_skin_*` và robe ngoại trang `itm_dao_huu_cu`. */
const isRemovedItem = (id: unknown): id is string => typeof id === 'string' && (id.startsWith('itm_skin_') || id === 'itm_dao_huu_cu');

export const oneOutfitKey = (charId: number, itemId: string): string => `idle:oneoutfit:${charId}:${itemId}`;

const hasTable = (sqlite: Database.Database, name: string): boolean => !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
const hasColumn = (sqlite: Database.Database, table: string, col: string): boolean => (sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);

/** Có gì để migrate không (để biết cần sao lưu không). */
export function needsOneOutfit(sqlite: Database.Database): boolean {
  if (hasTable(sqlite, 'wardrobe') || hasColumn(sqlite, 'characters', 'look')) return true;
  if (!hasTable(sqlite, 'items')) return false; // DB mới/đã bỏ túi đồ (v13): không còn gì để gỡ
  const r = sqlite.prepare("SELECT COUNT(*) AS n FROM items WHERE item_id GLOB 'itm_skin_*' OR item_id = 'itm_dao_huu_cu'").get() as { n: number };
  return r.n > 0;
}

/** Sao lưu DB (file) trước khi migrate; bỏ qua DB trong bộ nhớ hoặc DB không có gì để đổi. Trả đường dẫn sao lưu hoặc null. */
export function backupBeforeOneOutfit(sqlite: Database.Database, dbFile: string, now = Date.now()): string | null {
  if (dbFile === ':memory:' || !fs.existsSync(dbFile)) return null;
  if (!needsOneOutfit(sqlite)) return null;
  const t = new Date(now).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const base = path.basename(dbFile, path.extname(dbFile));
  return backupDb(sqlite, path.join(path.dirname(dbFile), 'backup', `${base}.pre-oneoutfit-${t}.db`));
}

export interface OneOutfitSummary {
  itemsRemoved: number;
  appearanceRewritten: number;
}

/** Gỡ hệ trang phục nhiều bộ. Idempotent. Gọi trong transaction. */
export function migrateOneOutfit(sqlite: Database.Database, now = Date.now()): OneOutfitSummary {
  const sum: OneOutfitSummary = { itemsRemoved: 0, appearanceRewritten: 0 };
  const led = sqlite.prepare('INSERT OR IGNORE INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const removed = new Map<number, Map<string, number>>();
  const take = (charId: number, id: string, n: number): void => {
    const m = removed.get(charId) ?? new Map<string, number>();
    m.set(id, (m.get(id) ?? 0) + n);
    removed.set(charId, m);
  };

  // Túi: xóa hàng của món chỉ-hình.
  if (!hasTable(sqlite, 'items') || !hasColumn(sqlite, 'characters', 'equip')) {
    sqlite.exec('DROP TABLE IF EXISTS wardrobe');
    if (hasColumn(sqlite, 'characters', 'look')) sqlite.exec('ALTER TABLE characters DROP COLUMN look');
    return sum;
  }
  for (const r of sqlite.prepare('SELECT char_id, slot, item_id, qty FROM items').all() as { char_id: number; slot: number; item_id: string; qty: number }[]) {
    if (!isRemovedItem(r.item_id)) continue;
    sqlite.prepare('DELETE FROM items WHERE char_id = ? AND slot = ?').run(r.char_id, r.slot);
    take(r.char_id, r.item_id, r.qty);
  }

  // Trang bị (JSON) + ngoại hình (JSON `{"g":..}`).
  const upd = sqlite.prepare('UPDATE characters SET equip = ?, appearance = ? WHERE id = ?');
  for (const c of sqlite.prepare('SELECT id, equip, appearance FROM characters').all() as { id: number; equip: string; appearance: string }[]) {
    let equip = c.equip;
    try {
      const eq = JSON.parse(c.equip) as Record<string, { id?: unknown } | null>;
      if (eq && typeof eq === 'object') {
        let changed = false;
        for (const [slot, it] of Object.entries(eq)) {
          if (it && isRemovedItem(it.id)) {
            take(c.id, it.id, 1);
            delete eq[slot];
            changed = true;
          }
        }
        if (changed) equip = JSON.stringify(eq);
      }
    } catch {
      // equip hỏng: để nguyên (ledger:check báo riêng)
    }
    let appearance = c.appearance;
    try {
      const a = c.appearance ? (JSON.parse(c.appearance) as Record<string, unknown>) : null;
      if (a && typeof a === 'object' && ('dye' in a || 'hair' in a)) {
        appearance = JSON.stringify({ g: a.g });
        sum.appearanceRewritten++;
      }
    } catch {
      // appearance hỏng: đọc lại sẽ dùng mặc định
    }
    if (equip !== c.equip || appearance !== c.appearance) upd.run(equip, appearance, c.id);
  }

  for (const [charId, m] of removed)
    for (const [id, n] of m) {
      led.run(charId, 'item', id, -n, 'idle:oneoutfit', oneOutfitKey(charId, id), now);
      sum.itemsRemoved += n;
    }

  sqlite.exec('DROP TABLE IF EXISTS wardrobe');
  if (hasColumn(sqlite, 'characters', 'look')) sqlite.exec('ALTER TABLE characters DROP COLUMN look');
  return sum;
}
