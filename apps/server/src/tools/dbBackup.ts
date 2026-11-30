// Sao lưu DB đang chạy (an toàn khi server đang mở, nhờ `VACUUM INTO` + kiểm integrity_check), giữ N bản mới nhất.
//   pnpm db:backup [--db <file.db>] [--dir <thư mục>] [--keep 14]
// Mặc định: --db = DB_FILE hoặc apps/server/data/game.db, --dir = <thư mục DB>/backups, --keep 14. Chỉ đọc DB gốc.
// Chạy định kỳ bằng cron/Task Scheduler (xem docs/handbook/release.md). Bản sao nên được chép ra NGOÀI máy (rclone/scp).
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { backupDb } from '../idledb/reset';

const arg = (k: string): string | undefined => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const dbFile = path.resolve(arg('db') ?? process.env.DB_FILE ?? path.join(here, '..', '..', 'data', 'game.db'));
const dir = path.resolve(arg('dir') ?? path.join(path.dirname(dbFile), 'backups'));
const keep = Math.max(1, Number(arg('keep') ?? 14));
if (!fs.existsSync(dbFile)) {
  console.error(`Không thấy file DB: ${dbFile}`);
  process.exit(2);
}
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const dest = path.join(dir, `${path.basename(dbFile, path.extname(dbFile))}.${stamp}.db`);
const src = new Database(dbFile, { readonly: true });
try {
  backupDb(src, dest);
} finally {
  src.close();
}
console.log(`Đã sao lưu: ${dest} (${(fs.statSync(dest).size / 1048576).toFixed(1)} MB)`);
const prefix = `${path.basename(dbFile, path.extname(dbFile))}.`;
const old = fs
  .readdirSync(dir)
  .filter((f) => f.startsWith(prefix) && /\.\d{8}-\d{6}\.db$/.test(f))
  .sort()
  .reverse()
  .slice(keep);
for (const f of old) {
  fs.rmSync(path.join(dir, f));
  console.log(`Xóa bản cũ: ${f}`);
}
