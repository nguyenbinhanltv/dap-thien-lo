// Phục vụ bản build client (P8): nén gzip/brotli theo Accept-Encoding (kết quả nén giữ trong bộ nhớ) và chính sách cache.
// - File có băm trong tên (Vite: `index-BeIsyFVM.js`) → immutable 1 năm.
// - Còn lại (index.html, manifest json không băm như assets/art/art.json, font) → `no-cache` (hỏi lại bằng ETag, 304 nếu không đổi).
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import fs from 'node:fs';

const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.wasm', '.txt', '.map']);
/** File nhỏ hơn mức này không đáng nén. */
const MIN_BYTES = 1024;
/** Trên mức này không nén đồng bộ trong request (file dist thật đều nhỏ hơn nhiều): trả nguyên. */
const MAX_COMPRESS_BYTES = 16 * 1024 * 1024;
/** Tên có đoạn băm Vite/Rollup (8+ ký tự chữ-số/_/-) ngay trước đuôi. */
const HASHED = /-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/;

export type Encoding = 'br' | 'gzip' | null;

/** Chọn mã hóa nén theo Accept-Encoding (ưu tiên br), `q=0` nghĩa là từ chối. */
export function pickEncoding(accept: string | undefined, ext: string): Encoding {
  if (!accept || !COMPRESSIBLE.has(ext)) return null;
  const ok = (name: string): boolean => {
    for (const part of accept.split(',')) {
      const [n, ...params] = part.trim().toLowerCase().split(';');
      if (n !== name && n !== '*') continue;
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return !q || Number(q.slice(2)) > 0;
    }
    return false;
  };
  if (ok('br')) return 'br';
  if (ok('gzip')) return 'gzip';
  return null;
}

export function cacheControl(urlPath: string): string {
  return HASHED.test(urlPath) ? 'public, max-age=31536000, immutable' : 'no-cache';
}

interface Entry {
  mtimeMs: number;
  size: number;
  etag: string;
  data: Buffer;
  /** Dữ liệu đã nén theo mã hóa yêu cầu (file nhỏ/quá lớn thì trả nguyên, không gắn content-encoding). */
  encoded: boolean;
}
const cache = new Map<string, Entry>();
const CACHE_MAX_BYTES = 64 * 1024 * 1024;
let cacheBytes = 0;

/** Nén (hoặc trả nguyên) nội dung file; giữ trong bộ nhớ theo (đường dẫn, mã hóa, mtime). */
export function loadEncoded(file: string, enc: Encoding): Entry {
  const st = fs.statSync(file);
  const key = `${enc ?? 'id'}:${file}`;
  const hit = cache.get(key);
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit;
  const raw = fs.readFileSync(file);
  let data = raw;
  let encoded = false;
  if (enc && raw.length >= MIN_BYTES && raw.length <= MAX_COMPRESS_BYTES) {
    data = enc === 'br' ? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }) : gzipSync(raw, { level: 9 });
    encoded = true;
  }
  const e: Entry = { encoded, mtimeMs: st.mtimeMs, size: st.size, etag: `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}-${encoded ? enc : 'id'}"`, data };
  if (hit) cacheBytes -= hit.data.length;
  if (cacheBytes + data.length <= CACHE_MAX_BYTES) {
    cache.set(key, e);
    cacheBytes += data.length;
  }
  return e;
}
