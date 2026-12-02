import { describe, expect, it } from 'vitest';
import { actionSlotRules } from './plan';

describe('actionSlotRules', () => {
  it('dồn luật về ô đầu theo thứ tự khe (khe đầu chưa mở không để lỗ ở phím 1)', () => {
    const r = actionSlotRules([
      { slot: 3, skill: 'c' },
      { slot: 1, skill: 'a' },
      { slot: 2, skill: 'b' },
    ]);
    expect(r.map((x) => x.skill)).toEqual(['a', 'b', 'c']);
  });
  it('luật lấp ở khe ≥ 4 vẫn vào ô; tối đa 4 ô; bỏ khe âm', () => {
    const r = actionSlotRules([
      { slot: 4, skill: 'e' },
      { slot: -1, skill: 'x' },
      { slot: 1, skill: 'a' },
      { slot: 2, skill: 'b' },
      { slot: 3, skill: 'c' },
      { slot: 5, skill: 'f' },
    ]);
    expect(r.map((x) => x.skill)).toEqual(['a', 'b', 'c', 'e']);
  });
});
