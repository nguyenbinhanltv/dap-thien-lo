// Migration 01/12 ("Bỏ hết nhân vật khác, chỉ để lại Kiếm tu + Lâm Thồn"): nhân vật đang ở 8 hướng đã gỡ
// (the_tu, dan_su, hon_tu, dao_tu, co_than, co_tu, loi_tu, cam_che_su) được ép về `kiem_tu`.
// GIỮ: cấp, Tu Vi, Linh Thạch, Khoáng, trang bị, Kinh Mạch, tiến trình Ải/Tháp, Linh Bạn, điểm Luận Đạo.
// ĐỔI: `path` → kiem_tu; Pháp Lệnh + chiêu cuối về mẫu Kiếm tu (`tactics` rỗng = dùng mẫu); công pháp Sandbox (`meta.method`) về Lạc Kiếm Quyết.
// Phòng thủ Luận Đạo đã lưu của họ bị xóa để dựng lại (cùng cấp/trang bị) ở lần vào Luận Đạo kế tiếp; mùa và Đạo Vị không đổi.
// Không đụng tiền/vật phẩm nên không cần dòng bù trừ; vẫn ghi một dòng ledger `noop` (khóa `idle:kiemtu:<id>`) làm dấu vết và chống chạy lặp.
// Chạy trong MỘT transaction của `migrate` (db.ts, user_version < 10); sao lưu DB trước khi chạy (`backupBeforeKiemTuOnly`).
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { backupDb } from './reset';

/** Hướng tu đã gỡ ngày 01/12 (khớp danh sách bỏ trong `docs/handbook/idle-design.md`). */
export const REMOVED_PATHS = ['the_tu', 'dan_su', 'hon_tu', 'dao_tu', 'co_than', 'co_tu', 'loi_tu', 'cam_che_su'] as const;
/** Công pháp Sandbox của các hướng đã gỡ. */
export const REMOVED_METHODS = [
  'bat_dong_kim_than',
  'thanh_moc_dan_kinh',
  'dan_hon_kinh',
  'liet_nhan_dao_kinh',
  'co_than_quyet',
  'duong_co_kinh',
  'cuu_tieu_loi_kinh',
  'cam_che_kinh',
] as const;

export const kiemTuOnlyKey = (charId: number): string => `idle:kiemtu:${charId}`;

const ph = (n: number): string => Array(n).fill('?').join(',');

/** Số nhân vật còn ở hướng đã gỡ (để biết có cần sao lưu/migrate không). */
export function countRemovedPathChars(sqlite: Database.Database): number {
  const cols = sqlite.prepare('PRAGMA table_info(characters)').all() as { name: string }[];
  if (!cols.some((c) => c.name === 'path')) return 0;
  const r = sqlite.prepare(`SELECT COUNT(*) AS n FROM characters WHERE path IN (${ph(REMOVED_PATHS.length)})`).get(...REMOVED_PATHS) as { n: number };
  return r.n;
}

/** Sao lưu DB (file) trước khi migrate; bỏ qua DB trong bộ nhớ. Trả đường dẫn sao lưu hoặc null. */
export function backupBeforeKiemTuOnly(sqlite: Database.Database, dbFile: string, now = Date.now()): string | null {
  if (dbFile === ':memory:' || !fs.existsSync(dbFile)) return null;
  if (countRemovedPathChars(sqlite) === 0) return null;
  const t = new Date(now).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const base = path.basename(dbFile, path.extname(dbFile));
  return backupDb(sqlite, path.join(path.dirname(dbFile), 'backup', `${base}.pre-kiemtu-${t}.db`));
}

export interface KiemTuOnlySummary {
  migrated: number;
  defensesDropped: number;
}

/** Ép nhân vật ở hướng đã gỡ về Kiếm tu. Idempotent (nhân vật đã ở kiem_tu/tuyet_thuc không bị đụng). Gọi trong transaction. */
export function migrateKiemTuOnly(sqlite: Database.Database, now = Date.now()): KiemTuOnlySummary {
  const sum: KiemTuOnlySummary = { migrated: 0, defensesDropped: 0 };
  const cols = sqlite.prepare('PRAGMA table_info(characters)').all() as { name: string }[];
  if (!cols.some((c) => c.name === 'path')) return sum;
  const rows = sqlite.prepare(`SELECT id, meta FROM characters WHERE path IN (${ph(REMOVED_PATHS.length)})`).all(...REMOVED_PATHS) as { id: number; meta: string | null }[];
  const upd = sqlite.prepare("UPDATE characters SET path = 'kiem_tu', tactics = '{}', meta = ? WHERE id = ?");
  const led = sqlite.prepare('INSERT OR IGNORE INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const hasDef = !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'pvp_defense'").get();
  const delDef = hasDef ? sqlite.prepare('DELETE FROM pvp_defense WHERE char_id = ?') : null;
  const old = sqlite.prepare('SELECT path FROM characters WHERE id = ?');
  for (const r of rows) {
    const was = (old.get(r.id) as { path: string }).path;
    let meta: Record<string, unknown> = {};
    try {
      const m = r.meta ? (JSON.parse(r.meta) as unknown) : {};
      if (m && typeof m === 'object' && !Array.isArray(m)) meta = m as Record<string, unknown>;
    } catch {
      // meta hỏng: để trống, nạp lại sẽ tự làm sạch
    }
    // Sandbox: công pháp/nhánh/chiêu của hướng đã gỡ về Lạc Kiếm Quyết (người chơi tự chọn lại nhánh).
    if (typeof meta.method === 'string' && (REMOVED_METHODS as readonly string[]).includes(meta.method)) meta.method = 'lac_kiem_quyet';
    if (Array.isArray(meta.paths)) meta.paths = (meta.paths as unknown[]).filter((p) => typeof p === 'string' && !(REMOVED_PATHS as readonly string[]).includes(p));
    delete meta.stars;
    upd.run(JSON.stringify(meta), r.id);
    led.run(r.id, 'noop', was, 0, 'idle:kiemtu', kiemTuOnlyKey(r.id), now);
    if (delDef) sum.defensesDropped += delDef.run(r.id).changes;
    sum.migrated++;
  }
  // Cột công pháp Sandbox và nhánh đã chọn của công pháp đã gỡ (mọi nhân vật, kể cả chưa vào idle).
  sqlite.prepare(`UPDATE characters SET method = 'lac_kiem_quyet' WHERE method IN (${ph(REMOVED_METHODS.length)})`).run(...REMOVED_METHODS);
  if (sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'branches'").get())
    sqlite.prepare(`DELETE FROM branches WHERE method IN (${ph(REMOVED_METHODS.length)})`).run(...REMOVED_METHODS);
  return sum;
}
