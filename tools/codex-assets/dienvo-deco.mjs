#!/usr/bin/env node
// Tranh mực vẽ tay cho vỏ Diễn Võ Trường (DV2-V2): tranh Codex nền trắng → WebP trong suốt có hash + giấy xuyến lát liền mép.
// Dùng: node tools/codex-assets/dienvo-deco.mjs [id…]
//   nguồn  <dtl-asset-source>/2d/ui/dienvo/deco-<id>.png
//   ra     apps/client/public/assets/art/dienvo/<id>.<hash10>.webp + apps/client/public/assets/art/dienvo.json
// Manifest RIÊNG (không vào art.json của game): chỉ phòng tập (bản dev, trang `/dienvo`) đọc nó. Sau khi chạy: `pnpm assets:lock`,
// `pnpm assets:push --only <khóa mới>`, commit dienvo.json + assets/asset-lock.json (không commit WebP).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const sharp = createRequire(path.join(root, 'tools/asset-pipeline/package.json'))('sharp');
const git = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
const source = process.env.DTL_ASSET_SOURCE ?? path.resolve(path.dirname(git.stdout.trim()), '../dtl-asset-source');
const srcDir = path.join(source, '2d/ui/dienvo');
const outRoot = path.join(root, 'apps/client/public/assets/art');
const outDir = path.join(outRoot, 'dienvo');
const manifestPath = path.join(outRoot, 'dienvo.json');

/** Màu mực ấm tối (gần `--u-tm-ink` #262a29, kéo về nâu cho hợp giấy ngà); độ đậm nằm ở kênh alpha. */
const INK = [43, 39, 34];
/** Độ sáng ≥ WHITE coi là giấy trắng (cắt nhiễu nền), ≤ BLACK là mực đặc; giữa hai mốc giữ dải xám mềm (tuyến tính). */
const WHITE = 244;
const BLACK = 24;

/** Cỡ đích @2x (px) theo cạnh: `w` = rộng, `h` = cao, `long` = cạnh dài; `q` chất lượng WebP. */
const SPEC = {
  mountains: { w: 1600, q: 80 },
  bamboo: { h: 520, q: 82 },
  pine: { long: 480, q: 82 },
  corner: { w: 640, q: 80 },
  paper: { tile: 512, q: 84 },
};

/** Tranh nét → RGBA: alpha = 1 − độ sáng (giữ xám mềm), màu mực cố định; cắt khoảng trắng thừa; thu về cỡ hiển thị. */
async function ink(file, s) {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const ch = info.channels;
  const rgba = Buffer.alloc(W * H * 4);
  let x0 = W,
    y0 = H,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const L = data[(y * W + x) * ch];
      const a = Math.max(0, Math.min(1, (WHITE - L) / (WHITE - BLACK)));
      const o = (y * W + x) * 4;
      rgba[o] = INK[0];
      rgba[o + 1] = INK[1];
      rgba[o + 2] = INK[2];
      rgba[o + 3] = Math.round(a * 255);
      if (a > 0.03) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  if (x1 < 0) throw new Error(`${file}: không có nét mực`);
  const m = 6;
  x0 = Math.max(0, x0 - m);
  y0 = Math.max(0, y0 - m);
  x1 = Math.min(W - 1, x1 + m);
  y1 = Math.min(H - 1, y1 + m);
  const cw = x1 - x0 + 1;
  const chh = y1 - y0 + 1;
  const k = s.w ? s.w / cw : s.h ? s.h / chh : s.long / Math.max(cw, chh);
  const w = Math.round(cw * k);
  const h = Math.round(chh * k);
  const buf = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: x0, top: y0, width: cw, height: chh })
    .resize(w, h, { kernel: 'lanczos3' })
    .webp({ quality: s.q, alphaQuality: 90, effort: 6, smartSubsample: true })
    .toBuffer();
  return { buf, w, h };
}

/**
 * Giấy xuyến → ô lát xám trung tính `tile`² liền mép (CSS nhân `multiply` lên màu `--u-tm-paper`, nên màu giấy vẫn theo token):
 * thu nhỏ, bỏ loang tần số thấp (ô lặp không lộ mảng sáng/tối), rồi trộn với bản dịch nửa ô bằng mặt nạ 1 ở giữa → 0 ở mép
 * (mép ô lấy từ giữa bản dịch, vốn liền), cuối cùng kéo trung bình về ~0,97 (giấy tối đi rất nhẹ, xơ sợi hiện ra).
 */
async function paper(file, s) {
  const T = s.tile;
  const { data } = await sharp(file).greyscale().resize(T, T, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const blur = await sharp(data, { raw: { width: T, height: T, channels: 1 } }).blur(24).raw().toBuffer();
  const flat = new Float32Array(T * T);
  let mean = 0;
  for (let i = 0; i < T * T; i++) mean += data[i];
  mean /= T * T;
  for (let i = 0; i < T * T; i++) flat[i] = data[i] - blur[i] + mean;
  const out = Buffer.alloc(T * T);
  const half = T / 2;
  // mặt nạ: khoảng cách tới mép theo mỗi trục, chuẩn về [0, 1] trên dải 1/4 ô, smoothstep; tích hai trục
  const ramp = (v) => {
    const d = Math.min(v, T - 1 - v) / (T * 0.25);
    const t = Math.max(0, Math.min(1, d));
    return t * t * (3 - 2 * t);
  };
  let m2 = 0;
  const mix = new Float32Array(T * T);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const w = ramp(x) * ramp(y);
      const a = flat[y * T + x];
      const b = flat[((y + half) % T) * T + ((x + half) % T)];
      // trộn hai lớp gần nhau làm giảm biên độ xơ ở vùng chuyển: bù bằng 1/sqrt(w²+(1−w)²) quanh trung bình
      const g = 1 / Math.sqrt(w * w + (1 - w) * (1 - w));
      const v = mean + ((a - mean) * w + (b - mean) * (1 - w)) * g;
      mix[y * T + x] = v;
      m2 += v;
    }
  m2 /= T * T;
  // tương phản ×2,2 rồi đặt trung bình ở 247/255
  for (let i = 0; i < T * T; i++) out[i] = Math.max(0, Math.min(255, Math.round(247 + (mix[i] - m2) * 2.2)));
  const buf = await sharp(out, { raw: { width: T, height: T, channels: 1 } })
    .webp({ quality: s.q, effort: 6 })
    .toBuffer();
  return { buf, w: T, h: T };
}

const only = process.argv.slice(2);
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { version: 1, files: {} };
fs.mkdirSync(outDir, { recursive: true });
for (const [id, s] of Object.entries(SPEC)) {
  if (only.length && !only.includes(id)) continue;
  const file = path.join(srcDir, `deco-${id}.png`);
  if (!fs.existsSync(file)) {
    if (only.includes(id)) throw new Error(`Không có nguồn ${file}`);
    console.warn(`bỏ qua ${id}: không có ${file} (giữ mục cũ trong manifest)`);
    continue;
  }
  const { buf, w, h } = s.tile ? await paper(file, s) : await ink(file, s);
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 10);
  const name = `${id}.${hash}.webp`;
  // R2 bất biến + hardlink an toàn: không ghi đè file sẵn có (cùng tên = cùng nội dung)
  if (!fs.existsSync(path.join(outDir, name))) fs.writeFileSync(path.join(outDir, name), buf);
  manifest.files[id] = { file: `dienvo/${name}`, w, h, bytes: buf.length, sourceSha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
}
const keep = new Set(Object.values(manifest.files).map((e) => path.basename(e.file)));
for (const f of fs.readdirSync(outDir)) if (!keep.has(f)) fs.unlinkSync(path.join(outDir, f));
manifest.files = Object.fromEntries(Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
let total = 0;
for (const [id, e] of Object.entries(manifest.files)) {
  total += e.bytes;
  console.log(`${id.padEnd(10)} ${String(e.w).padStart(5)}×${String(e.h).padEnd(5)} ${(e.bytes / 1024).toFixed(1)} KB`);
}
console.log(`tổng ${(total / 1024).toFixed(1)} KB → ${path.relative(root, manifestPath)}`);
