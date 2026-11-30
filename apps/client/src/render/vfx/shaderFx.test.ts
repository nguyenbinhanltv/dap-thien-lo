import { describe, expect, it } from 'vitest';
import { noiseData } from './shaderFx';

describe('texture nhiễu shader-first', () => {
  const n = 64;
  const d = noiseData(n);
  it('đủ kích thước, alpha 255, có biến thiên ở mọi kênh', () => {
    expect(d.length).toBe(n * n * 4);
    for (let c = 0; c < 3; c++) {
      const v = Array.from({ length: n * n }, (_, i) => d[i * 4 + c]!);
      expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(60);
    }
    expect(d[3]).toBe(255);
  });
  it('lát kín (kênh fbm R, B): chênh trung bình qua mép không lớn hơn 2 lần chênh giữa hai điểm kề nhau', () => {
    const at = (x: number, y: number, c: number) => d[(y * n + x) * 4 + c]!;
    for (const c of [0, 2]) {
      let seam = 0;
      let step = 0;
      for (let i = 0; i < n; i++) {
        seam += Math.abs(at(n - 1, i, c) - at(0, i, c)) + Math.abs(at(i, n - 1, c) - at(i, 0, c));
        step += Math.abs(at(5, i, c) - at(6, i, c)) + Math.abs(at(i, 5, c) - at(i, 6, c));
      }
      expect(seam).toBeLessThanOrEqual(step * 2 + n);
    }
  });
});
