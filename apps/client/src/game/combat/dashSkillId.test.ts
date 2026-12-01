import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import { dashSkillIdOf } from './skillPose';

/** Review #1249: `SKILL_BY_FX` giữ chiêu đứng sau cho cùng `fx`; chiêu lướt phải chọn theo id thật/method của người ra chiêu. */
describe('dashSkillIdOf (chiêu lướt của S.FX)', () => {
  it('id thật của tin nhắn thắng: Kiếm Ảnh Bộ dù cùng fx "dash" với chiêu khác', () => {
    expect(dashSkillIdOf('dash', 'skl_kiem_anh_bo')).toBe('skl_kiem_anh_bo');
  });
  it('thiếu id: chọn chiêu lướt có method của người ra chiêu (Kiếm tu → Kiếm Ảnh Bộ)', () => {
    expect(dashSkillIdOf('dash', undefined, 'lac_kiem_quyet')).toBe('skl_kiem_anh_bo');
  });
  it('Nghịch Kiếm Chuyển Phong (fx riêng) vẫn đúng', () => {
    expect(dashSkillIdOf('nghichkiem', 'skl_nghich_kiem_chuyen_phong')).toBe('skl_nghich_kiem_chuyen_phong');
    expect(dashSkillIdOf('nghichkiem')).toBe('skl_nghich_kiem_chuyen_phong');
  });
  it('cả hai chiêu lướt của Kiếm tu đều có timeline __kiem để phát', () => {
    for (const id of [dashSkillIdOf('dash', 'skl_kiem_anh_bo'), dashSkillIdOf('nghichkiem')]) expect(FX_TIMELINE.has(`${id}__kiem`)).toBe(true);
  });
});
