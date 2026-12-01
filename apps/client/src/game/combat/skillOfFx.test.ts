import { describe, expect, it } from 'vitest';
import { skillOfFx } from './skillPose';

describe('skillOfFx', () => {
  it('không có id hoặc id sai fx thì tra theo fx như cũ', () => {
    expect(skillOfFx('phananh')?.id).toBe('skl_phan_anh_kiem_anh');
    expect(skillOfFx('phananh', 'skl_khong_co')?.id).toBe('skl_phan_anh_kiem_anh');
    expect(skillOfFx('sword', 'skl_khong_co')?.fx).toBe('sword');
  });
});
