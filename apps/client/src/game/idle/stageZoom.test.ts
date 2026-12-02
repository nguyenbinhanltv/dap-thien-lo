import { describe, expect, it } from 'vitest';
import { ZOOM } from './director';
import { zoomAfterPinch, zoomAfterWheel } from './stageZoom';

describe('zoomAfterWheel', () => {
  it('lăn xuống = ra xa, lăn lên = vào gần, một nấc = ZOOM.step', () => {
    expect(zoomAfterWheel(1, 100)).toBeCloseTo(ZOOM.step, 6);
    expect(zoomAfterWheel(1, -100)).toBeCloseTo(1 / ZOOM.step, 6);
  });
  it('bàn di chuột (delta nhỏ) zoom mịn; delta khủng bị giới hạn 3 nấc', () => {
    const z = zoomAfterWheel(1, 4);
    expect(z).toBeGreaterThan(1);
    expect(z).toBeLessThan(1.01);
    expect(zoomAfterWheel(0.8, -10000)).toBeCloseTo(Math.max(ZOOM.min, 0.8 / ZOOM.step ** 3), 6);
  });
  it('đơn vị dòng (Firefox) đổi ra px', () => {
    expect(zoomAfterWheel(1, 3, 1)).toBeCloseTo(zoomAfterWheel(1, 99), 6);
  });
  it('kẹp trong khoảng cho phép', () => {
    expect(zoomAfterWheel(ZOOM.max, 300)).toBe(ZOOM.max);
    expect(zoomAfterWheel(ZOOM.min, -300)).toBe(ZOOM.min);
  });
});

describe('zoomAfterPinch', () => {
  it('dang hai ngón = vào gần, chụm lại = ra xa', () => {
    expect(zoomAfterPinch(1, 100, 125)).toBeCloseTo(0.8, 6);
    expect(zoomAfterPinch(1, 100, 80)).toBeCloseTo(1.25, 6);
  });
  it('khoảng cách suy biến giữ nguyên mức', () => {
    expect(zoomAfterPinch(0.9, 0, 50)).toBe(0.9);
  });
});
