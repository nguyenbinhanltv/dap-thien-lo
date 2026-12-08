import { describe, expect, it } from 'vitest';
import { IDLE_LT_MODEL, IDLE_LT_UNLOCK_LEVEL, modelOf, modelUnlocked } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';

const NOW = 1_700_000_000_000;

describe('hình Lâm Thồn (08/12: chỉ là model, lối chơi Kiếm tu)', () => {
  it('modelUnlocked / modelOf: Lâm Thồn từ cấp mở, Kiếm tu lúc nào cũng được; không có model = Kiếm tu', () => {
    expect(modelUnlocked(IDLE_LT_UNLOCK_LEVEL - 1, IDLE_LT_MODEL)).toBe(false);
    expect(modelUnlocked(IDLE_LT_UNLOCK_LEVEL, IDLE_LT_MODEL)).toBe(true);
    expect(modelUnlocked(1, 'kiem_tu')).toBe(true);
    expect(modelOf({})).toBe('kiem_tu');
    expect(modelOf({ model: IDLE_LT_MODEL })).toBe(IDLE_LT_MODEL);
  });

  it('API cục bộ: thấp cấp bị từ chối; đủ cấp đổi được, giữ hướng tu / cấp / Pháp Lệnh; đổi lại về Kiếm tu được', () => {
    const lo = createLocalIdleApi(() => NOW, { ...demoState(NOW, 'mid'), level: 10 });
    expect(lo.setModel?.(IDLE_LT_MODEL)).toMatchObject({ ok: false, err: 'level' });
    const hi = createLocalIdleApi(() => NOW, { ...demoState(NOW, 'mid'), level: 32 });
    const before = hi.view();
    expect(hi.setModel?.('kiem_tu')).toMatchObject({ ok: false, err: 'same_model' });
    expect(hi.setModel?.(IDLE_LT_MODEL)).toMatchObject({ ok: true });
    const v = hi.view();
    expect(v).toMatchObject({ path: 'kiem_tu', model: IDLE_LT_MODEL, level: 32 });
    expect(v.tactics).toEqual(before.tactics);
    expect(v.lc.lc).toBe(before.lc.lc);
    expect(hi.setModel?.(IDLE_LT_MODEL)).toMatchObject({ ok: false, err: 'same_model' });
    expect(hi.setModel?.('kiem_tu')).toMatchObject({ ok: true });
    expect(hi.view().model).toBeUndefined();
  });
});
