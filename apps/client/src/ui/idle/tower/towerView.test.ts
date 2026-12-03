import { describe, expect, it } from 'vitest';
import { TOWER_MAX_FLOOR } from '@dtl/shared';
import { TOWER_RUNGS, towerFocus, towerRungs } from './towerView';

describe('towerView: tháp mực của tab Đạp Thiên Tháp', () => {
  it('tầng sắp đánh = tầng kế của lượt, không có lượt thì trên kỷ lục mùa', () => {
    expect(towerFocus(0, 0)).toBe(1);
    expect(towerFocus(23, 0)).toBe(24);
    expect(towerFocus(23, 7)).toBe(7);
    expect(towerFocus(TOWER_MAX_FLOOR, 0)).toBe(TOWER_MAX_FLOOR);
  });

  it('cửa sổ dưới → trên, tầng sắp đánh ở bậc thứ hai, đánh dấu tinh anh / Ải Chủ', () => {
    const r = towerRungs(23, 0);
    expect(r).toHaveLength(TOWER_RUNGS);
    expect(r.map((x) => x.floor)).toEqual([23, 24, 25, 26, 27]);
    expect(r.map((x) => x.state)).toEqual(['done', 'next', 'ahead', 'ahead', 'ahead']);
    expect(r.find((x) => x.floor === 25)?.kind).toBe('elite');
    expect(towerRungs(8, 0).find((x) => x.floor === 10)?.kind).toBe('boss');
  });

  it('kẹp ở chân và đỉnh tháp', () => {
    expect(towerRungs(0, 0).map((x) => x.floor)).toEqual([1, 2, 3, 4, 5]);
    expect(towerRungs(0, 0)[0]!.state).toBe('next');
    const top = towerRungs(TOWER_MAX_FLOOR, 0);
    expect(top.at(-1)!.floor).toBe(TOWER_MAX_FLOOR);
    expect(top.at(-1)!.state).toBe('next');
  });

  it('đang leo: chỉ tầng dưới tầng kế là đã qua; dấu kỷ lục mùa ở đúng tầng', () => {
    const r = towerRungs(23, 4);
    expect(r.map((x) => x.floor)).toEqual([3, 4, 5, 6, 7]);
    expect(r.map((x) => x.state)).toEqual(['done', 'next', 'ahead', 'ahead', 'ahead']);
    expect(
      towerRungs(23, 0)
        .filter((x) => x.best)
        .map((x) => x.floor),
    ).toEqual([23]);
    expect(towerRungs(0, 0).some((x) => x.best)).toBe(false);
  });
});
