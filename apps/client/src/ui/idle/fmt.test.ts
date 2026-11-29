import { describe, expect, it } from 'vitest';
import { fmt } from './common';

describe('fmt số idle', () => {
  it('thưởng nhỏ không bị làm tròn thành 0: một chữ số thập phân dưới 10', () => {
    expect(fmt(0.18)).toBe('0,2');
    expect(fmt(1.5)).toBe('1,5');
    expect(fmt(0.04)).toBe('<0,1');
    expect(fmt(0)).toBe('0');
    expect(fmt(3)).toBe('3');
  });
  it('số lớn giữ cách viết cũ', () => {
    expect(fmt(12)).toBe('12');
    expect(fmt(1234)).toBe((1234).toLocaleString('vi-VN'));
    expect(fmt(12_345)).toBe('12,3k');
    expect(fmt(2_500_000)).toBe('2,5M');
  });
});
