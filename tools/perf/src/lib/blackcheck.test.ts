import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { blackVerdict, frameStats } from './blackcheck';

const solid = (v: number): Promise<Buffer> => sharp({ create: { width: 200, height: 100, channels: 3, background: { r: v, g: v, b: v } } }).png().toBuffer();

/** Nền sáng có một khối tối ở giữa: có hình. */
async function withShape(): Promise<Buffer> {
  const bg = await solid(230);
  const blob = await sharp({ create: { width: 60, height: 40, channels: 3, background: { r: 20, g: 20, b: 20 } } }).png().toBuffer();
  return sharp(bg).composite([{ input: blob, left: 70, top: 30 }]).png().toBuffer();
}

describe('frameStats / blackVerdict', () => {
  it('khung đen bị chặn', async () => {
    const s = await frameStats(await solid(5));
    expect(s.lum).toBeLessThan(25);
    expect(blackVerdict(s)).toMatch(/đen/);
  });
  it('khung sáng nhưng phẳng một màu bị chặn', async () => {
    const s = await frameStats(await solid(235));
    expect(s.std).toBeLessThan(4);
    expect(blackVerdict(s)).toMatch(/phẳng/);
  });
  it('khung sáng có hình thì đạt', async () => {
    const s = await frameStats(await withShape());
    expect(blackVerdict(s)).toBeNull();
  });
});
