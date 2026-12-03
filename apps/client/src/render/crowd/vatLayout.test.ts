import { describe, expect, it } from 'vitest';
import { vatBytes, vatFrames, vatFrameTime, vatLayout, vatSample, vatTexel } from './vatLayout';

describe('bố cục VAT (Biển Quái H0)', () => {
  it('số khung: clip lặp không lặp lại khung đầu, clip một lần có khung cuối', () => {
    expect(vatFrames(0.6, 30, true)).toBe(18);
    expect(vatFrames(0.8, 30, false)).toBe(25);
    expect(vatFrames(1.4, 30, false)).toBe(43);
    expect(vatFrames(0.01, 30, true)).toBe(2);
  });

  it('thời điểm khung: lặp chia đều chu kỳ, một lần kẹp ở cuối clip', () => {
    const run = { duration: 0.6, loop: true, frames: 18 };
    expect(vatFrameTime(run, 0, 30)).toBe(0);
    expect(vatFrameTime(run, 17, 30)).toBeCloseTo(0.5667, 3);
    const die = { duration: 1.4, loop: false, frames: 43 };
    expect(vatFrameTime(die, 42, 30)).toBe(1.4);
  });

  it('lưới vừa một hàng: bề rộng = số đỉnh, cao = tổng khung', () => {
    const l = vatLayout(
      1068,
      [
        { name: 'run', duration: 0.6, loop: true },
        { name: 'death', duration: 1.4, loop: false },
      ],
      30,
    );
    expect(l).toMatchObject({ width: 1068, rows: 1, frames: 61, height: 61 });
    expect(l.clips.map((c) => [c.name, c.first, c.frames])).toEqual([
      ['run', 0, 18],
      ['death', 18, 43],
    ]);
  });

  it('lưới nhiều đỉnh hơn bề rộng tối đa: gập hàng, mọi đỉnh có texel riêng trong khung của nó', () => {
    const l = vatLayout(2419, [{ name: 'run', duration: 0.6, loop: true }], 30, 2048);
    expect(l.rows).toBe(2);
    expect(l.width).toBe(1210);
    expect(l.width * l.rows).toBeGreaterThanOrEqual(2419);
    expect(l.height).toBe(36);
    const seen = new Set<string>();
    for (const f of [0, 7, 17]) {
      for (const v of [0, 1209, 1210, 2418]) {
        const [x, y] = vatTexel(l, f, v);
        expect(x).toBeLessThan(l.width);
        expect(Math.floor(y / l.rows)).toBe(f);
        expect(y).toBeLessThan(l.height);
        seen.add(`${x},${y}`);
      }
    }
    expect(seen.size).toBe(12);
  });

  it('bộ nhớ: 8 B/texel vị trí, thêm 4 B/texel pháp tuyến', () => {
    expect(vatBytes({ width: 100, height: 10 }, false)).toBe(8000);
    expect(vatBytes({ width: 100, height: 10 }, true)).toBe(12000);
  });

  it('chọn khung: lặp quay vòng (khung cuối trộn về khung đầu), một lần giữ khung cuối', () => {
    const run = { first: 10, frames: 18, loop: true };
    expect(vatSample(run, 0, 30)).toEqual({ a: 10, b: 11, k: 0 });
    const wrap = vatSample(run, 17.5 / 30, 30);
    expect([wrap.a, wrap.b]).toEqual([27, 10]);
    expect(wrap.k).toBeCloseTo(0.5, 5);
    expect(vatSample(run, 0.6 + 1 / 30, 30).a).toBe(11);
    const die = { first: 28, frames: 43, loop: false };
    expect(vatSample(die, 99, 30)).toEqual({ a: 70, b: 70, k: 0 });
    expect(vatSample(die, -1, 30).a).toBe(28);
  });

  it('lưới rỗng thì báo lỗi', () => {
    expect(() => vatLayout(0, [], 30)).toThrow();
  });
});
