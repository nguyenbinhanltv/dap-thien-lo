import { describe, expect, it } from 'vitest';
import { labAvailable } from './labGate';

describe('Đài Thí Luyện: khi nào được vào', () => {
  it('ẩn trong idle: sân khấu là room mỏng, lệnh GM không có tác dụng (dùng ?game=sandbox)', () => {
    expect(labAvailable({ debugAllowed: true, dev: true })).toBe(false);
    expect(labAvailable({ debugAllowed: false, dev: false })).toBe(false);
  });
});
