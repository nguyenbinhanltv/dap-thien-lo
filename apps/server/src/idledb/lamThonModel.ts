// Migration 08/12 (v14, "Lâm Thồn dùng chung toàn bộ chiêu với Kiếm tu, chỉ khác model"): hướng tu `tuyet_thuc` (Tuyệt Thức Quyết) đã gỡ,
// Lâm Thồn chỉ còn là MODEL nhân vật (`IDLE_MODELS`, trường `model` trong `characters.idle_state`).
// Nhân vật đang ở `tuyet_thuc`:
//   GIỮ: cấp, Tu Vi, Linh Thạch, Khoáng, mảnh/cấp Đồ Phổ, trang bị, Kinh Mạch, tiến trình Ải/Ải Chủ/Tháp, Linh Bạn, Nhật Khóa, Bảo Các, điểm Đạo Vị.
//   ĐỔI: `path` → kiem_tu; `idle_state.model` = 'lam_thon' (vẫn thấy đúng hình Lâm Thồn); Pháp Lệnh + tuyệt chiêu về mẫu Kiếm tu (`tactics` rỗng = dùng mẫu,
//        vì mọi khe cũ trỏ chiêu Tuyệt Thức đã gỡ); công pháp Sandbox (`method`, `meta.method`) về Lạc Kiếm Quyết.
//   Idle không có điểm công pháp/nhánh để hoàn: Pháp Lệnh chỉ là bảng ưu tiên chiêu, không tốn tiền.
// Phòng thủ Luận Đạo đã lưu (snapshot mang build Tuyệt Thức) bị xóa; tự dựng lại (Kiếm tu + model Lâm Thồn, cùng cấp/trang bị) ở lần vào Luận Đạo kế tiếp.
// Không đụng tiền/vật phẩm nên không có dòng bù trừ; vẫn ghi một dòng ledger `noop` (khóa `idle:lamthon:<id>`) làm dấu vết và chống chạy lặp.
// Chạy trong MỘT transaction của `migrate` (db.ts, user_version < 14); sao lưu DB trước khi chạy (`backupBeforeLamThonModel`).
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { backupDb } from './reset';

/** Hướng tu đã gỡ 08/12 (Lâm Thồn thành model). */
export const LT_PATH = 'tuyet_thuc';
/** Công pháp của hướng đã gỡ. */
export const LT_METHOD = 'tuyet_thuc_quyet';

export const lamThonModelKey = (charId: number): string => `idle:lamthon:${charId}`;

const hasCol = (sqlite: Database.Database, table: string, col: string): boolean =>
  (sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);
const hasTable = (sqlite: Database.Database, name: string): boolean => !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);

/** Số nhân vật còn ở hướng `tuyet_thuc` (để biết có cần sao lưu/migrate không). */
export function countLamThonChars(sqlite: Database.Database): number {
  if (!hasCol(sqlite, 'characters', 'path')) return 0;
  return (sqlite.prepare('SELECT COUNT(*) AS n FROM characters WHERE path = ?').get(LT_PATH) as { n: number }).n;
}

/** Sao lưu DB (file) trước khi migrate; bỏ qua DB trong bộ nhớ hoặc khi không có ai ở `tuyet_thuc`. Trả đường dẫn sao lưu hoặc null. */
export function backupBeforeLamThonModel(sqlite: Database.Database, dbFile: string, now = Date.now()): string | null {
  if (dbFile === ':memory:' || !fs.existsSync(dbFile)) return null;
  if (countLamThonChars(sqlite) === 0) return null;
  const t = new Date(now).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const base = path.basename(dbFile, path.extname(dbFile));
  return backupDb(sqlite, path.join(path.dirname(dbFile), 'backup', `${base}.pre-lamthon-${t}.db`));
}

export interface LamThonModelSummary {
  migrated: number;
  /** Số nhân vật được gắn `model: 'lam_thon'` (có `idle_state` hợp lệ). */
  modeled: number;
  defensesDropped: number;
}

const parseObj = (raw: string | null): Record<string, unknown> | null => {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** Đổi nhân vật `tuyet_thuc` → Kiếm tu + model Lâm Thồn. Idempotent (không còn ai ở `tuyet_thuc` thì không làm gì). Gọi trong transaction. */
export function migrateLamThonModel(sqlite: Database.Database, now = Date.now()): LamThonModelSummary {
  const sum: LamThonModelSummary = { migrated: 0, modeled: 0, defensesDropped: 0 };
  if (!hasCol(sqlite, 'characters', 'path')) return sum;
  const withIdle = hasCol(sqlite, 'characters', 'idle_state');
  const withTac = hasCol(sqlite, 'characters', 'tactics');
  const rows = sqlite.prepare(`SELECT id, meta${withIdle ? ', idle_state' : ''} FROM characters WHERE path = ?`).all(LT_PATH) as { id: number; meta: string | null; idle_state?: string }[];
  const updPath = sqlite.prepare(`UPDATE characters SET path = 'kiem_tu'${withTac ? ", tactics = '{}'" : ''}, meta = ? WHERE id = ?`);
  const updIdle = withIdle ? sqlite.prepare('UPDATE characters SET idle_state = ? WHERE id = ?') : null;
  const led = sqlite.prepare('INSERT OR IGNORE INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const delDef = hasTable(sqlite, 'pvp_defense') ? sqlite.prepare('DELETE FROM pvp_defense WHERE char_id = ?') : null;
  for (const r of rows) {
    // Sandbox cũ: công pháp/danh sách hướng của Tuyệt Thức về Lạc Kiếm Quyết (meta hỏng: để trống, nạp lại sẽ tự làm sạch).
    const meta = parseObj(r.meta) ?? {};
    if (meta.method === LT_METHOD) meta.method = 'lac_kiem_quyet';
    if (Array.isArray(meta.paths)) meta.paths = (meta.paths as unknown[]).filter((p) => p !== LT_PATH);
    updPath.run(JSON.stringify(meta), r.id);
    // Model Lâm Thồn trong idle_state (chỉ khi có trạng thái idle đọc được; trống = chưa vào idle, không thể đã nhận Lâm Thồn).
    const st = parseObj(r.idle_state ?? null);
    if (st && updIdle) {
      st.model = 'lam_thon';
      updIdle.run(JSON.stringify(st), r.id);
      sum.modeled++;
    }
    led.run(r.id, 'noop', LT_PATH, 0, 'idle:lamthon', lamThonModelKey(r.id), now);
    if (delDef) sum.defensesDropped += delDef.run(r.id).changes;
    sum.migrated++;
  }
  // Cột công pháp Sandbox (mọi nhân vật, kể cả chưa vào idle).
  if (hasCol(sqlite, 'characters', 'method')) sqlite.prepare("UPDATE characters SET method = 'lac_kiem_quyet' WHERE method = ?").run(LT_METHOD);
  return sum;
}
