import { describe, expect, it } from 'vitest';
import { methodSwitchCost } from '@dtl/shared';
import { PATH, t } from '@dtl/content';
import { methodPickView } from './methodPick';

// Còn lại một hướng cần lĩnh ngộ: Lâm Thồn (Tuyệt Thức Kiếm Tu, cấp 30, không tốn linh thạch).
const LT = 'tuyet_thuc_quyet';
const u = PATH.get('tuyet_thuc')!.unlock!;

describe('nút chọn công pháp (lĩnh ngộ Lâm Thồn)', () => {
  it('Kiếm tu: chọn lần đầu, đang tu, đổi (như trước)', () => {
    expect(methodPickView({ id: 'lac_kiem_quyet', level: 4, gold: 0 })).toMatchObject({ label: t('ui.method.pick'), disabled: true });
    expect(methodPickView({ id: 'lac_kiem_quyet', level: 5, gold: 0 })).toMatchObject({ label: t('ui.method.pick'), disabled: false });
    expect(methodPickView({ id: 'lac_kiem_quyet', current: 'lac_kiem_quyet', level: 9, gold: 0 }).disabled).toBe(true);
    const sw = methodPickView({ id: 'lac_kiem_quyet', current: LT, level: 9, gold: 0, learned: [] });
    expect(sw).toMatchObject({ label: t('ui.method.switch', { n: methodSwitchCost(9) }), disabled: false });
    expect(sw.note).toBeUndefined();
    expect(sw.learned).toBe(false);
  });
  it('Lâm Thồn chưa lĩnh ngộ: nút "Lĩnh ngộ" kèm điều kiện; thiếu cảnh giới thì khóa', () => {
    const low = methodPickView({ id: LT, current: 'lac_kiem_quyet', level: u.level - 1, gold: 9999 });
    expect(low.label).toBe(t('ui.method.learn', { n: u.gold }));
    expect(low.disabled).toBe(true);
    expect(low.note).toBeTruthy();
    expect(methodPickView({ id: LT, current: 'lac_kiem_quyet', level: u.level, gold: u.gold }).disabled).toBe(false);
  });
  it('đã lĩnh ngộ: trở lại nút đổi công pháp thường, có cờ đã lĩnh ngộ', () => {
    const v = methodPickView({ id: LT, current: 'lac_kiem_quyet', level: 32, gold: 0, learned: ['tuyet_thuc'] });
    expect(v).toMatchObject({ label: t('ui.method.switch', { n: methodSwitchCost(32) }), disabled: false, learned: true });
    expect(v.note).toBeUndefined();
    expect(methodPickView({ id: LT, current: LT, level: 32, gold: 0, learned: ['tuyet_thuc'] }).disabled).toBe(true);
  });
});
