// `pnpm test:area [gói…]`: chạy `test` của từng gói workspace (mặc định mọi gói có script test), KHÔNG dừng ở gói đỏ đầu tiên,
// in bảng thời gian + kết quả từng gói rồi thoát 1 nếu có gói đỏ. Tên gói = thư mục (client, server, shared, content, asset-pipeline…) hoặc tên đầy đủ.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkgs = [];
for (const group of ['apps', 'packages', 'tools']) {
  const dir = path.join(root, group);
  if (!fs.existsSync(dir)) continue;
  for (const d of fs.readdirSync(dir)) {
    const f = path.join(dir, d, 'package.json');
    if (!fs.existsSync(f)) continue;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (j.scripts?.test) pkgs.push({ dir: d, name: j.name, cwd: path.join(dir, d) });
  }
}
const want = process.argv.slice(2);
const pick = want.length ? pkgs.filter((p) => want.includes(p.dir) || want.includes(p.name)) : pkgs;
if (!pick.length) {
  console.error('Không có gói nào khớp. Gói có test: ' + pkgs.map((p) => p.dir).join(', '));
  process.exit(2);
}
const rows = [];
for (const p of pick) {
  const t0 = Date.now();
  const r = spawnSync('pnpm', ['test'], { cwd: p.cwd, stdio: 'inherit', shell: true });
  rows.push({ gói: p.dir, kết_quả: r.status === 0 ? 'ĐẠT' : 'ĐỎ', giây: ((Date.now() - t0) / 1000).toFixed(1) });
}
console.log('\n=== Tổng kết test ===');
for (const r of rows) console.log(`${r.kết_quả === 'ĐẠT' ? 'ĐẠT' : 'ĐỎ '}  ${r.giây.padStart(7)} s  ${r.gói}`);
const bad = rows.filter((r) => r.kết_quả !== 'ĐẠT');
console.log(bad.length ? `\n${bad.length}/${rows.length} gói đỏ: ${bad.map((r) => r.gói).join(', ')}` : `\nTất cả ${rows.length} gói đạt.`);
process.exit(bad.length ? 1 : 0);
