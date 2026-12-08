import { describe, expect, it } from 'vitest';
import type { CharacterView, PerformOpts } from '../character/view';
import { SkillPoses, skillOfFx } from './skillPose';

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

describe('SkillPoses.onFx: lao người khi đang chạy (T3)', () => {
  const opts = (moving: boolean): PerformOpts | undefined => {
    let got: PerformOpts | undefined;
    const model = {
      perform: (_id: string, o?: PerformOpts) => ((got = o), true),
      performing: () => false,
    } as unknown as CharacterView;
    new SkillPoses().onFx('sword', model, false, 0, { n: 1, gap: 4, skill: 'skl_phi_kiem', moving });
    return got;
  };
  it('đứng: đòn thường giữ lớp lao thân và tầm lao như cũ; đang chạy: tắt cả hai (thân đã đi theo mô phỏng)', () => {
    const still = opts(false)!;
    expect(still.lunge).toBeUndefined();
    expect(still.reach).toBeGreaterThan(0);
    const run = opts(true)!;
    expect(run.lunge).toBe(false);
    expect(run.reach).toBe(0);
    expect(run.from).toBe(still.from);
  });
});
