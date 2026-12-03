import { describe, expect, it } from 'vitest';
import { boxesOverlap, fitFactor, screenWidthPx, slideClear } from './screenFit';

describe('screenFit', () => {
  it('camera sát thì nhãn bị kẹp lại, xa thì được nở ra, vừa thì giữ nguyên', () => {
    const near = fitFactor(3.6, 2, 55, 1000, 120, 240);
    expect(near).toBeLessThan(1);
    expect(screenWidthPx(3.6, 2, 55, 1000) * near).toBeCloseTo(240, 3);
    const far = fitFactor(3.6, 80, 55, 1000, 120, 240);
    expect(far).toBeGreaterThan(1);
    expect(screenWidthPx(3.6, 80, 55, 1000) * far).toBeCloseTo(120, 3);
    expect(fitFactor(3.6, 20, 55, 1000, 50, 400)).toBe(1);
  });
  it('hộp chồng nhau', () => {
    expect(boxesOverlap({ x: 0, y: 0, hw: 50, hh: 10 }, { x: 60, y: 5, hw: 50, hh: 10 })).toBe(true);
    expect(boxesOverlap({ x: 0, y: 0, hw: 50, hh: 10 }, { x: 0, y: 40, hw: 50, hh: 10 })).toBe(false);
  });
});

describe('trượt ngang gỡ chồng nhãn (slideClear)', () => {
  const b = (x: number, y = 100, hw = 50, hh = 10) => ({ x, y, hw, hh });
  it('không chồng thì 0', () => {
    expect(slideClear(b(300), [b(100)], 50)).toBe(0);
    expect(slideClear(b(100, 200), [b(100)], 50)).toBe(0);
  });
  it('chồng ít thì trượt ra xa hộp bị đè vừa đủ hết chồng, không đổi hộp gốc', () => {
    const box = b(180);
    const placed = [b(100)];
    const dx = slideClear(box, placed, 50, 2);
    expect(dx).toBeGreaterThan(0);
    expect(box.x).toBe(180);
    expect(boxesOverlap({ ...box, x: box.x + dx }, placed[0]!, 2)).toBe(false);
    expect(dx).toBeLessThan(24);
    expect(slideClear(b(20), placed, 50, 2)).toBeLessThan(0);
  });
  it('phải trượt quá giới hạn, hoặc trượt xong đè hộp khác thì NaN (nơi gọi mờ/ẩn nhãn)', () => {
    expect(slideClear(b(110), [b(100)], 50)).toBeNaN();
    expect(slideClear(b(180), [b(100), b(290)], 50)).toBeNaN();
    expect(slideClear(b(180), [b(100)], 0)).toBeNaN();
  });
});
