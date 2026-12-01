import { describe, expect, it } from 'vitest';
import { skillOfFx } from './skillPose';

describe('skillOfFx', () => {
  it('không có id hoặc id sai fx thì tra theo fx như cũ', () => {
    expect(skillOfFx('phananh')?.id).toBe('skl_phan_anh_kiem_anh');
    expect(skillOfFx('phananh', 'skl_khong_co')?.id).toBe('skl_phan_anh_kiem_anh');
    expect(skillOfFx('sword', 'skl_khong_co')?.fx).toBe('sword');
  });
  it('chiêu tư thế chỉ có timeline __kiem vẫn trả đúng chiêu tư thế (không rơi về chiêu nền)', () => {
    expect(skillOfFx('slash', 'skl_tran_kiem_tram')?.id).toBe('skl_tran_kiem_tram');
    expect(skillOfFx('sword', 'skl_tran_kiem')?.id).toBe('skl_tran_kiem');
    expect(skillOfFx('rain', 'skl_tran_kiem_vu')?.id).toBe('skl_tran_kiem_vu');
  });
});
