// Q1: reset tiến trình sang idle (xem idledb/reset.ts). MẶC ĐỊNH CHẠY THỬ (hoàn tác), chỉ ghi khi có --apply.
//   pnpm idle:reset --db <file.db>                       chạy thử trên bản sao lưu tạm: in thống kê, không đổi DB
//   pnpm idle:reset --db <file.db> --apply [--backup-dir <thư mục>]
// BẮT BUỘC --db tường minh (không có mặc định, tránh lỡ tay vào DB thật). Tắt server trước khi --apply.
// Quy trình --apply: (1) sao lưu `VACUUM INTO` kèm tag thời gian, kiểm file tồn tại; (2) mới mở DB bằng schema mới (migration cộng thêm);
// (3) reset trong một transaction; (4) in thống kê và nhắc chạy `pnpm ledger:check` với DB_FILE đó.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const arg = (k: string): string | undefined => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const has = (k: string): boolean => process.argv.includes(`--${k}`);

const dbArg = arg('db');
if (!dbArg) {
  console.error('Thiếu --db <file.db> (bắt buộc, không có mặc định).');
  process.exit(2);
}
const dbFile = path.resolve(dbArg);
if (!fs.existsSync(dbFile)) {
  console.error(`Không thấy file DB: ${dbFile}`);
  process.exit(2);
}
const apply = has('apply');
// Chặn reset khi server đang mở (bộ nhớ phòng còn tiến trình cũ sẽ ghi đè lại): thử khóa độc quyền DB.
if (apply) {
  const probe = new Database(dbFile);
  try {
    probe.exec('BEGIN EXCLUSIVE; ROLLBACK;');
  } catch {
    console.error('DB đang được tiến trình khác dùng (server còn chạy?). Tắt server rồi chạy lại.');
    process.exit(1);
  } finally {
    probe.close();
  }
}
const backupDir = path.resolve(arg('backup-dir') ?? path.join(path.dirname(dbFile), 'backup'));

// Sao lưu TRƯỚC khi import '../db' (module đó mở DB và chạy migration).
const { backupDb, backupName } = await import('../idledb/reset');
let work = dbFile;
if (apply) {
  const pre = new Database(dbFile, { readonly: true });
  const dest = backupDb(pre, path.join(backupDir, backupName(dbFile, Date.now())));
  pre.close();
  console.log(`Đã sao lưu: ${dest} (${fs.statSync(dest).size} byte)`);
} else {
  // Chạy thử trên BẢN SAO để migration schema cũng không chạm file gốc.
  const tmp = path.join(fs.mkdtempSync(path.join(path.dirname(dbFile), '.idle-reset-dry-')), 'dry.db');
  const pre = new Database(dbFile, { readonly: true });
  backupDb(pre, tmp);
  pre.close();
  work = tmp;
}

process.env.DB_FILE = work;
const { sqlite } = await import('../db');
const { resetIdleProgress } = await import('../idledb/reset');
let sum;
try {
  sum = resetIdleProgress(sqlite, { dryRun: !apply });
} catch (e) {
  console.error(`Reset thất bại, DB không đổi (transaction đã hoàn tác): ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  sqlite.close();
  if (!apply) fs.rmSync(path.dirname(work), { recursive: true, force: true });
}
if (!sum) process.exit(1);

console.log(JSON.stringify(sum, null, 2));
if (sum.outfitMissing) console.warn('Cảnh báo: chưa có mẫu ngoại trang "Đạo Hữu Cũ" trong content nên chưa cấp (chỉ cấp Linh Thạch/Khoáng).');
if (apply) console.log(`Xong. Kiểm tra: DB_FILE="${dbFile}" pnpm ledger:check`);
else console.log('Đây là chạy thử (không đổi gì). Thêm --apply để thực hiện.');
