import { describe, expect, it } from 'vitest';
import { createFrameGate, minFrameMs } from './frameCap';

/** Mô phỏng màn `hz` trong `sec` giây, trả số khung được vẽ. */
function run(cap: number, hz: number, sec: number): number {
  const gate = createFrameGate(() => cap);
  let n = 0;
  const step = 1000 / hz;
  for (let t = 0; t < sec * 1000; t += step) if (gate(t)) n++;
  return n;
}

describe('cổng giới hạn khung hình idle', () => {
  it('khoảng tối thiểu theo trần; 0 = không giới hạn', () => {
    expect(minFrameMs(0)).toBe(0);
    expect(minFrameMs(30)).toBeCloseTo(33.333, 2);
    expect(minFrameMs(60)).toBeCloseTo(16.667, 2);
  });
  it('không giới hạn thì vẽ mọi khung', () => {
    expect(run(0, 60, 2)).toBe(120);
  });
  it('trần 30 trên màn 60 Hz ra đúng ~30 khung/giây (không tụt còn 20)', () => {
    const n = run(30, 60, 4);
    expect(n).toBeGreaterThanOrEqual(4 * 30 - 2);
    expect(n).toBeLessThanOrEqual(4 * 30 + 2);
  });
  it('trần 60 trên màn 144 Hz ra ~60 khung/giây; trần cao hơn màn thì vẽ hết', () => {
    const n = run(60, 144, 4);
    expect(n).toBeGreaterThanOrEqual(4 * 60 - 3);
    expect(n).toBeLessThanOrEqual(4 * 60 + 3);
    expect(run(144, 60, 2)).toBe(120);
  });
  it('khung đầu luôn được vẽ; đổi trần giữa chừng có hiệu lực ngay', () => {
    let cap = 0;
    const gate = createFrameGate(() => cap);
    expect(gate(0)).toBe(true);
    expect(gate(16.7)).toBe(true);
    cap = 30;
    expect(gate(33.4)).toBe(false); // mới cách khung trước 16,7 ms
    expect(gate(50.1)).toBe(true);
    expect(gate(66.8)).toBe(false);
    expect(gate(83.5)).toBe(true);
  });
  it('trễ lâu (tab nền) đặt lại mốc, khung sau lại chạy bình thường', () => {
    const gate = createFrameGate(() => 30);
    expect(gate(0)).toBe(true);
    expect(gate(5000)).toBe(true);
    expect(gate(5016)).toBe(false);
    expect(gate(5034)).toBe(true);
  });
});
