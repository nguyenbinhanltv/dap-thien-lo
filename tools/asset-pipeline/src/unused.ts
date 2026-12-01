// G16: liệt kê khóa trong sổ khóa asset mà KHÔNG file mã nguồn/dữ liệu nào còn nhắc tới (ví dụ atlas `.webp` cũ sau khi đổi sang `.ktx2`, tên cũ sau khi đổi hash).
// Chỉ ĐỌC: không xóa gì (không ở đĩa, không ở R2). Người quyết định xóa là điều phối; `assets:gc` (chạy thử) đối chiếu thêm phía R2.
//   pnpm assets:unused [--json <file>]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';
import { type Lock, readLock } from './r2/lock.js';

const TEXT_EXT = /\.(ts|tsx|mjs|cjs|js|json|css|html|md|py)$/;
const SKIP_DIR = new Set(['node_modules', 'dist', '.git', '.asset-cache', 'bench', 'coverage']);
/** Thư mục quét tham chiếu (không quét `docs/`: nhắc tên trong nhật ký không phải là đang dùng). */
export const SCAN_ROOTS = ['apps', 'packages', 'tools'];

/** Gom toàn bộ văn bản mã/dữ liệu thành một chuỗi (bỏ sổ khóa, file sinh khổng lồ, thư mục build). */
export function readCorpus(roots = SCAN_ROOTS, base = ROOT): string {
  const parts: string[] = [];
  const walk = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') && e.isDirectory()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIR.has(e.name)) walk(full);
      } else if (TEXT_EXT.test(e.name)) {
        if (e.name === 'asset-lock.json') continue;
        if (fs.statSync(full).size > 8 << 20) continue;
        parts.push(fs.readFileSync(full, 'utf8'));
      }
    }
  };
  for (const r of roots) walk(path.join(base, r));
  return parts.join('\n');
}

/**
 * Khóa không được nhắc: không có đường dẫn đầy đủ lẫn tên file (basename) trong `corpus`. Tên có hash thì tên file đã đủ riêng để khớp chắc chắn.
 * Khóa nhắc kiểu ghép chuỗi (ví dụ `${id}.${hash}.glb`) sẽ bị báo nhầm: danh sách chỉ là ỨNG VIÊN để người duyệt, không phải lệnh xóa.
 */
/** Khóa mà mã ghép tên lúc chạy (`de_tu_${g}`, `SBX_BACKDROP_IDS`, `ART_FILES`) nên quét chữ không thấy: luôn coi là đang dùng. */
export const DYNAMIC_KEEP: readonly RegExp[] = [/^assets\/cutin\/de_tu_/, /^assets\/sbx\/sbx_backdrop_/, /^hoa-truc\/phap_tuong_/];

export function findUnusedKeys(lock: Lock, corpus: string): { key: string; bytes: number }[] {
  const out: { key: string; bytes: number }[] = [];
  for (const [key, e] of Object.entries(lock.files)) {
    const base = key.split('/').pop()!;
    if (corpus.includes(key) || corpus.includes(base) || DYNAMIC_KEEP.some((r) => r.test(key))) continue;
    out.push({ key, bytes: e.bytes });
  }
  return out.sort((a, b) => b.bytes - a.bytes);
}

export function runUnused(jsonOut?: string): { unused: { key: string; bytes: number }[]; total: number } {
  const lock = readLock();
  const unused = findUnusedKeys(lock, readCorpus());
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ at: new Date().toISOString(), total: Object.keys(lock.files).length, unused }, null, 2));
  return { unused, total: Object.keys(lock.files).length };
}
