import { describe, expect, it } from 'vitest';
import { fold, palEntries, palSearch } from './palette';

const E = palEntries();
const top = (q: string, n = 3) => palSearch(q, E, new Set(), [], n).map((e) => e.key);

describe('palette tìm lệnh', () => {
  it('bỏ dấu, đ → d, không phân biệt hoa thường', () => {
    expect(fold('Đạo Hiệu ĐỘ Kiếp')).toBe('dao hieu do kiep');
  });
  it('tìm bằng tên Việt, không dấu và mã lệnh đều ra cùng lệnh', () => {
    expect(top('gọi quái')).toContain('spawn');
    expect(top('goi quai')).toContain('spawn');
    expect(top('spawn')[0]).toBe('spawn');
  });
  it('mọi từ phải khớp; từ vô nghĩa không ra gì', () => {
    expect(palSearch('zzzqqq', E, new Set(), [])).toEqual([]);
    expect(top('quai xoa')).not.toContain('level');
  });
  it('rỗng: yêu thích rồi gần đây, không trùng', () => {
    const r = palSearch('', E, new Set(['level', 'gold']), [{ key: 'gold', v: {} }, { key: 'heal', v: {} }]);
    expect(r.map((e) => e.key)).toEqual(['level', 'gold', 'heal']);
  });
  it('có lệnh đo cố định chạy ngay', () => {
    const q = palSearch('dung do', E, new Set(), []).find((e) => e.quick === 'dps stop');
    expect(q?.cmd).toBeNull();
  });
});
