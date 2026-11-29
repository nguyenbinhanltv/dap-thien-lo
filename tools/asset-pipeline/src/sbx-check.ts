// Kiểm quy chuẩn asset VẼ TAY (môi trường Sandbox + sprite VFX): docs/handbook/hand-painted-standard.md.
//   pnpm sbx:check                      → mọi assets/source/hp/<id>/meta.json (ảnh thiếu chỉ cảnh báo)
//   pnpm sbx:check --require-files      → thiếu ảnh nguồn cũng là lỗi
//   pnpm sbx:check --meta <meta.json>   → một meta
//   pnpm sbx:check --file <ảnh.png> --kind <loại> [--color hero] [--role telegraph]  → kiểm một ảnh (không cần meta)
// Ảnh nguồn nằm ngoài repo: tìm theo `file` của meta, tương đối thư mục meta, rồi `DTL_ASSET_SOURCE` (mặc định ../dtl-asset-source).
// Logic thuần ở packages/shared/src/handpaint.ts.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { HP_KINDS, type HpKind, type HpMeta, checkDims, judgeScan, scanPixels, validateHpMeta } from '@dtl/shared';
import { ROOT } from './config.js';

export const HP_META_DIR = path.join(ROOT, 'assets/source/hp');

export interface SbxResult {
  id: string;
  errors: string[];
  warnings: string[];
  checkedImage: boolean;
}

/** Kiểm một ảnh theo loại; trả danh sách lỗi. */
export async function checkImage(file: string, kind: HpKind, meta: Pick<HpMeta, 'color' | 'role'> = {}): Promise<string[]> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const errs = checkDims(kind, info.width, info.height);
  // Ảnh sai kích thước vẫn quét tiếp (điểm ảnh) để báo hết một lượt, trừ khi ô không chia hết (padding loop cần chia hết).
  if (!errs.some((e) => e.includes('chia hết'))) errs.push(...judgeScan(kind, meta, scanPixels(data, info.width, info.height, kind)));
  return errs;
}

function sourceRoots(): string[] {
  return [process.env.DTL_ASSET_SOURCE, path.resolve(ROOT, '../dtl-asset-source')].filter(Boolean) as string[];
}

function resolveImage(metaPath: string, file: string): string | null {
  const cands = [path.resolve(path.dirname(metaPath), file), ...sourceRoots().map((r) => path.resolve(r, file))];
  return cands.find((c) => fs.existsSync(c)) ?? null;
}

export async function checkMetaFile(metaPath: string, opts: { requireFiles?: boolean } = {}): Promise<SbxResult> {
  const warnings: string[] = [];
  let meta: unknown;
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch (e) {
    return { id: path.basename(path.dirname(metaPath)), errors: [`đọc meta lỗi: ${(e as Error).message}`], warnings, checkedImage: false };
  }
  const errors = validateHpMeta(meta);
  const m = meta as HpMeta;
  const id = typeof m?.id === 'string' ? m.id : path.basename(path.dirname(metaPath));
  if (errors.length === 0 && path.basename(path.dirname(metaPath)) !== m.id) errors.push(`tên thư mục "${path.basename(path.dirname(metaPath))}" phải trùng id "${m.id}"`);
  let checkedImage = false;
  if (errors.length === 0) {
    const img = m.file ? resolveImage(metaPath, m.file) : null;
    if (!img) {
      (opts.requireFiles ? errors : warnings).push(m.file ? `không thấy ảnh nguồn "${m.file}" (đặt DTL_ASSET_SOURCE)` : 'meta chưa khai `file` (ảnh nguồn)');
    } else {
      errors.push(...(await checkImage(img, m.kind, m)));
      checkedImage = true;
    }
  }
  return { id, errors, warnings, checkedImage };
}

export function listMetaFiles(dir = HP_META_DIR): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(dir, d.name, 'meta.json')).filter((p) => fs.existsSync(p));
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const requireFiles = argv.includes('--require-files');
  let bad = 0;

  const one = arg('--file');
  if (one) {
    const kind = arg('--kind') as HpKind;
    if (!HP_KINDS.includes(kind)) { console.error(`--kind phải thuộc: ${HP_KINDS.join(', ')}`); process.exit(2); }
    const color = arg('--color') as HpMeta['color'];
    const role = arg('--role') as HpMeta['role'];
    const errs = await checkImage(one, kind, { color, role });
    console.log(`${errs.length ? 'LỖI' : 'ĐẠT'} ${one} (${kind})`);
    for (const e of errs) console.log(`  - ${e}`);
    process.exit(errs.length ? 1 : 0);
  }

  const metas = arg('--meta') ? [path.resolve(arg('--meta')!)] : listMetaFiles();
  if (metas.length === 0) console.log('sbx:check: chưa có meta nào ở assets/source/hp/ (không có gì để kiểm)');
  for (const m of metas) {
    const r = await checkMetaFile(m, { requireFiles });
    const tag = r.errors.length ? 'LỖI' : r.warnings.length ? 'CẢNH BÁO' : 'ĐẠT';
    console.log(`${tag} ${r.id}${r.checkedImage ? '' : ' (chưa kiểm ảnh)'}`);
    for (const e of r.errors) console.log(`  - ${e}`);
    for (const w of r.warnings) console.log(`  ? ${w}`);
    if (r.errors.length) bad++;
  }
  if (bad) { console.error(`sbx:check: ${bad}/${metas.length} asset lỗi`); process.exit(1); }
  console.log(`sbx:check: ${metas.length} meta, không lỗi`);
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) void main();
