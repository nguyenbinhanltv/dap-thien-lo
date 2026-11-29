// G2 (M0 phần B): đổi atlas sprite VFX `.webp` sang KTX2 ETC1S (có alpha, có mip). WebGPU giữ BC3 (1 byte/điểm ảnh, ~4× nhỏ hơn RGBA8 của webp), WebGL2 lên BC7.
// Dùng: node tools/vfx-forge/atlas-ktx2.mjs <nhóm|--all> [--qlevel 255] [--clevel 5] [--verify] [--dir <thư mục ra>]
//   Đọc `file:` của nhóm trong `apps/client/src/render/vfx/art.ts` (SPRITE_GROUPS), ghi `vfx_sprites_<nhóm>.<hash10>.ktx2` cạnh webp (R2 bất biến: tên theo hash nội dung,
//   KHÔNG đè tên cũ). In dòng `ktx2:` để dán vào art.ts. `--verify`: giải mã lại về RGBA8 bằng `ktx transcode` + so PSNR với nguồn (đo gần đúng chất lượng, kể cả kênh alpha).
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const root = path.resolve(here, '../..');
const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const qlevel = flag('--qlevel', '255');
const clevel = flag('--clevel', '5');
const verify = args.includes('--verify');
const outDir = flag('--dir', path.join(root, 'apps/client/public/hoa-truc'));

const exe = process.platform === 'win32' ? '.exe' : '';
const bin = (n) => {
  const c = [process.env.TOKTX && n === 'toktx' ? process.env.TOKTX : null, path.resolve(root, '..', 'dtl-asset-source', 'tools', 'KTX-Software', 'bin', n + exe)].filter(Boolean);
  return c.find((x) => fs.existsSync(x)) ?? n;
};

const art = fs.readFileSync(path.join(root, 'apps/client/src/render/vfx/art.ts'), 'utf8');
const groups = {};
for (const m of art.matchAll(/^\s*(\w+): \{ file: '([^']+\.webp)'/gm)) groups[m[1]] = m[2];
const want = args[0] === '--all' ? Object.keys(groups) : [args[0]];
if (!args[0] || want.some((g) => !groups[g])) {
  console.error(`nhóm: ${Object.keys(groups).join(', ')} | --all`);
  process.exit(1);
}

const psnr = (a, b) => {
  let se = 0;
  for (let i = 0; i < a.length; i++) se += (a[i] - b[i]) ** 2;
  const mse = se / a.length;
  return mse === 0 ? 99 : 10 * Math.log10(255 ** 2 / mse);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-atlas-ktx-'));
try {
  for (const g of want) {
    const src = path.join(root, 'apps/client/public', groups[g]);
    const png = path.join(tmp, `${g}.png`);
    const out = path.join(tmp, `${g}.ktx2`);
    const meta = await sharp(src).metadata();
    await sharp(src).ensureAlpha().png().toFile(png);
    const r = spawnSync(bin('toktx'), ['--t2', '--genmipmap', '--assign_oetf', 'srgb', '--encode', 'etc1s', '--clevel', clevel, '--qlevel', qlevel, out, png], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`toktx lỗi (${g}): ${r.stdout + r.stderr}`);
    const data = fs.readFileSync(out);
    const hash10 = crypto.createHash('sha256').update(data).digest('hex').slice(0, 10);
    const name = `vfx_sprites_${g}.${hash10}.ktx2`;
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, name), data);
    let note = '';
    if (verify) {
      const dec = path.join(tmp, `${g}.dec.ktx2`);
      const x = spawnSync(bin('ktx'), ['transcode', '--target', 'rgba8', out, dec], { encoding: 'utf8' });
      if (x.status === 0) {
        const ex = spawnSync(bin('ktx'), ['extract', '--level', '0', dec, path.join(tmp, `${g}.dec.png`)], { encoding: 'utf8' });
        const files = fs.readdirSync(tmp).filter((f) => f.startsWith(`${g}.dec`) && f.endsWith('.png'));
        if (ex.status === 0 && files[0]) {
          const A = await sharp(png).raw().toBuffer();
          const B = await sharp(path.join(tmp, files[0])).ensureAlpha().raw().toBuffer();
          if (A.length === B.length) {
            const ch = (buf, c) => Uint8Array.from({ length: buf.length / 4 }, (_, i) => buf[i * 4 + c]);
            note = ` PSNR rgb ${psnr(A, B).toFixed(1)} dB, alpha ${psnr(ch(A, 3), ch(B, 3)).toFixed(1)} dB`;
          } else note = ' (kích thước giải mã khác nguồn, bỏ qua PSNR)';
        } else note = ` (extract lỗi: ${(ex.stdout + ex.stderr).trim().slice(0, 120)})`;
      } else note = ` (transcode lỗi: ${(x.stdout + x.stderr).trim().slice(0, 120)})`;
    }
    console.log(`${g}: ${meta.width}x${meta.height} webp ${(fs.statSync(src).size / 1048576).toFixed(2)} MB → ${name} ${(data.length / 1048576).toFixed(2)} MB;${note}`);
    console.log(`  ktx2: 'hoa-truc/${name}'`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
