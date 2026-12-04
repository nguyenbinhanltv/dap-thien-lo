// Tranh icon thật của kit ở ô nhỏ (vòng #C48): cỡ thị giác chỉnh bằng `--tm-spr-k` (transform, không đổi bố cục), trong biên độ
// hẹp, không phóng tranh trong đĩa 26 px của nút cọ; Chấm Báo của tab bám góc icon thay vì đè lên nửa tranh.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tm = strip(readFileSync(join(__dirname, 'tm.css'), 'utf8'));
const img = strip(readFileSync(join(__dirname, 'tm.img.css'), 'utf8'));

describe('tranh icon kit ở ô nhỏ', () => {
  it('cỡ thị giác chỉ phóng 1–1,3 và chỉ qua transform', () => {
    expect(img).toMatch(/\.tm-kit \.tm-spr \{ transform: scale\(var\(--tm-spr-k, 1\)\); \}/);
    const ks = [...img.matchAll(/--tm-spr-k:\s*([\d.]+)/g)].map((m) => Number(m[1]));
    expect(ks.length).toBeGreaterThan(3);
    for (const k of ks) {
      expect(k).toBeGreaterThanOrEqual(1);
      expect(k).toBeLessThanOrEqual(1.3);
    }
  });

  it('tranh trong đĩa nút cọ giữ cỡ gốc, và luật đó đứng sau các luật phóng', () => {
    const reset = img.indexOf('.tm-kit .tm-brush-ico .tm-spr { --tm-spr-k: 1; }');
    expect(reset).toBeGreaterThan(0);
    expect(img.lastIndexOf('--tm-spr-k: 1.')).toBeLessThan(reset);
  });

  it('Chấm Báo của tab nằm ngoài mép phải icon 20 px (không đặt theo % bề rộng tab)', () => {
    const m = tm.match(/\.tm-bw-tab \.tm-dot \{([^}]*)\}/);
    expect(m).not.toBeNull();
    const body = m![1]!;
    expect(body).toMatch(/left: calc\(50% \+ (\d+)px\)/);
    expect(Number(body.match(/left: calc\(50% \+ (\d+)px\)/)![1])).toBeGreaterThanOrEqual(10);
    expect(body).not.toMatch(/right: \d+%/);
  });
});
