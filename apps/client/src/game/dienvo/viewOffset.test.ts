import { describe, expect, it } from 'vitest';
import { viewShift } from './viewOffset';

describe('căn tâm camera vào ô sân', () => {
  const canvas = { left: 0, top: 0, width: 1280, height: 720 };
  it('dời tâm chiếu về tâm ô sân', () => {
    // ô sân: cột trái 300 px, cột phải 100 px, dải dưới 160 px, mép trên 40 px → tâm (740, 300)
    expect(viewShift(canvas, { left: 300, top: 40, width: 880, height: 520 })).toEqual({ x: 640 - 740, y: 360 - 300 });
  });
  it('ô trùng tâm / ô quá nhỏ / không có ô = không dời', () => {
    expect(viewShift(canvas, { left: 100, top: 60, width: 1080, height: 600 })).toBeNull();
    expect(viewShift(canvas, { left: 0, top: 0, width: 60, height: 400 })).toBeNull();
    expect(viewShift(canvas, null)).toBeNull();
  });
});
