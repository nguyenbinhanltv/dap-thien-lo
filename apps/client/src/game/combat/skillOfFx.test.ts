import { describe, expect, it } from 'vitest';
import { skillOfFx } from './skillPose';

describe('skillOfFx', () => {
  it('chiêu tư thế mượn fx phananh ra đúng chiêu của mình, không ra chiêu của Kiếm tu', () => {
    for (const id of ['skl_te_phien', 'skl_nuoi_co', 'skl_bo_tran']) expect(skillOfFx('phananh', id)?.id).toBe(id);
  });
  it('chiêu stanceOf không có timeline riêng vẫn tra theo fx (mượn hình chiêu nền)', () => {
    expect(skillOfFx('sword', 'skl_doan_nhan')?.id).toBe(skillOfFx('sword')?.id);
  });
  it('không có id hoặc id sai fx thì tra theo fx như cũ', () => {
    expect(skillOfFx('phananh')?.id).toBe('skl_phan_anh_kiem_anh');
    expect(skillOfFx('phananh', 'skl_khong_co')?.id).toBe('skl_phan_anh_kiem_anh');
    expect(skillOfFx('sword', 'skl_te_phien')?.fx).toBe('sword');
  });
});
