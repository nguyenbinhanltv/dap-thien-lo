// Đối soát sổ cái: tổng biến động trong ledger phải khớp đúng số dư tiền, vật phẩm, nguyên liệu và mảnh Đồ Phổ hiện có.
// Chạy: pnpm ledger:check  (nên chạy khi server đã tắt, hoặc chấp nhận lệch nhỏ do giao dịch đang diễn ra)

import { auditLedger } from '../idledb/audit';
import { sqlite } from '../db';

const r = auditLedger(sqlite);
for (const p of r.problems) console.error(p);
console.log(`${r.chars} nhân vật, ${r.rows} dòng sổ cái, tổng linh thạch lưu hành ${r.totalGold}.`);
if (r.problems.length) {
  console.error(`${r.problems.length} chỗ lệch.`);
  process.exit(1);
}
console.log('Sổ cái khớp.');
