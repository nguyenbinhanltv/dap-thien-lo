import { describe, expect, it } from 'vitest';
import { inkTint, PF_INK, PF_PLACES, pfByAsset, pfClear } from './stagePolyfork';

describe('vật cảnh Polyfork (?pf=1)', () => {
  it('mọi chỗ đặt nằm ngoài vùng diễn (sàn đấu, bục Ải Chủ, bục Luận Đạo)', () => {
    for (const p of PF_PLACES) expect(pfClear(p), `${p.asset} @ ${p.x},${p.z}`).toBe(true);
  });
  it('nhuộm mực chỉ khai cho asset có đặt', () => {
    const used = new Set(pfByAsset().keys());
    for (const id of Object.keys(PF_INK)) expect(used.has(id), id).toBe(true);
  });
  it('inkTint: k=1 đưa màu về thang xám, k=0 giữ nguyên, giữ alpha', () => {
    const a = [0.9, 0.8, 0.6, 1, 0.1, 0.4, 0.1, 1];
    const b = a.slice();
    expect(inkTint(b, 4, 0)).toBe(0);
    expect(b).toEqual(a);
    inkTint(b, 4, 1);
    expect(b[3]).toBe(1);
    expect(b[7]).toBe(1);
    // Sắc độ gần trung tính (chênh kênh nhỏ) và mảng sáng vẫn sáng hơn mảng tối.
    expect(Math.max(b[0]!, b[1]!, b[2]!) - Math.min(b[0]!, b[1]!, b[2]!)).toBeLessThan(0.1);
    expect(b[0]!).toBeGreaterThan(b[4]!);
  });
});
