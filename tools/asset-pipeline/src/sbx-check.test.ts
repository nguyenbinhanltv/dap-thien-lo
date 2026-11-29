import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { HP_PALETTE, hexToRgb } from '@dtl/shared';
import { checkImage, checkMetaFile, listMetaFiles } from './sbx-check.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbx-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

async function png(name: string, w: number, h: number, px: (x: number, y: number) => [number, number, number, number]): Promise<string> {
  const buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) buf.set(px(x, y), (y * w + x) * 4);
  const f = path.join(tmp, name);
  await sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png().toFile(f);
  return f;
}

describe('sbx:check', () => {
  it('sàn giấy 1024² đúng palette đạt; sai kích thước/đỏ bị chặn', async () => {
    const [r, g, b] = hexToRgb(HP_PALETTE.paper);
    const ok = await png('ok.png', 1024, 1024, () => [r, g, b, 255]);
    expect(await checkImage(ok, 'ground_tile')).toEqual([]);
    const small = await png('small.png', 256, 256, () => [r, g, b, 255]);
    expect((await checkImage(small, 'ground_tile')).some((e) => e.includes('kích thước'))).toBe(true);
    const red = await png('red.png', 1024, 1024, () => [255, 31, 61, 255]);
    expect((await checkImage(red, 'ground_tile')).some((e) => e.includes('đỏ/cam'))).toBe(true);
  });

  it('meta: đọc ảnh theo `file`, thiếu ảnh là cảnh báo (lỗi khi requireFiles), tên thư mục phải trùng id', async () => {
    const dir = path.join(tmp, 'sbx_ground_giay_v01');
    fs.mkdirSync(dir);
    const [r, g, b] = hexToRgb(HP_PALETTE.paper);
    await sharp(Buffer.alloc(1024 * 1024 * 4).fill(0).map((_, i) => [r, g, b, 255][i % 4]!), { raw: { width: 1024, height: 1024, channels: 4 } }).png().toFile(path.join(dir, 'art.png'));
    const meta = { id: 'sbx_ground_giay_v01', kind: 'ground_tile', source: 'claude', license: 'dự án sở hữu', date: '2026-11-29', file: 'art.png' };
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
    const good = await checkMetaFile(path.join(dir, 'meta.json'));
    expect(good.errors).toEqual([]);
    expect(good.checkedImage).toBe(true);

    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ ...meta, file: 'khong-co.png' }));
    const missing = await checkMetaFile(path.join(dir, 'meta.json'));
    expect(missing.errors).toEqual([]);
    expect(missing.warnings.length).toBe(1);
    expect((await checkMetaFile(path.join(dir, 'meta.json'), { requireFiles: true })).errors.length).toBe(1);

    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ ...meta, id: 'sbx_ground_khac_v01' }));
    expect((await checkMetaFile(path.join(dir, 'meta.json'))).errors.some((e) => e.includes('trùng id'))).toBe(true);
    expect(listMetaFiles(tmp)).toEqual([path.join(dir, 'meta.json')]);
  });

  it('meta hỏng JSON không ném lỗi', async () => {
    const dir = path.join(tmp, 'x');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'meta.json'), '{');
    expect((await checkMetaFile(path.join(dir, 'meta.json'))).errors.length).toBe(1);
  });
});
