import { describe, expect, it } from 'vitest';
import '@dtl/content';
import { allProps } from './propScatter';
import { PROP_CFG } from './props';

// Bố cục prop Vân Lam (rải tự động, kiếm gãy Kiếm Trủng, đèn tông môn) đã gỡ ở X5b; còn danh sách prop điểm nhấn theo level.
describe('bố cục prop theo level', () => {
  const all = allProps('dien_vo_v2');

  it('xác định: gọi lại trả cùng danh sách, mọi số hữu hạn', () => {
    expect(allProps('dien_vo_v2')).toBe(all);
    for (const p of all) expect([p.x, p.y, p.z, p.yaw, p.s].every(Number.isFinite)).toBe(true);
  });

  it('mọi prop có cấu hình hiển thị', () => {
    for (const id of new Set(all.map((p) => p.id))) expect(PROP_CFG[id], id).toBeDefined();
  });

  it('level chưa có bố cục thì rỗng', () => {
    expect(allProps('dien_vo_khong_co')).toEqual([]);
  });
});
