import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { PICKABLE_PATHS, isFreshChar, mainSkillOf } from './PathPicker';

describe('chọn hướng tu', () => {
  it('danh sách lấy từ dữ liệu, không có hướng cần mở khóa; mỗi hướng có chiêu chính', () => {
    expect(PICKABLE_PATHS.map((p) => p.id)).toEqual(expect.arrayContaining(['kiem_tu', 'the_tu', 'dan_su']));
    expect(PICKABLE_PATHS.every((p) => !p.unlock)).toBe(true);
    for (const p of PICKABLE_PATHS) expect(mainSkillOf(p.id)).toBeTruthy();
  });
  it('API cục bộ: nhân vật mới đổi được hướng; sau khi cày thì bị từ chối', () => {
    const api = createLocalIdleApi();
    expect(isFreshChar(api.view())).toBe(true);
    expect(api.setPath('the_tu')).toEqual({ ok: true });
    expect(api.view().path).toBe('the_tu');
    expect(api.farmStart('ai_nk_1', 1).ok).toBe(true);
    expect(isFreshChar(api.view())).toBe(false);
    expect(api.setPath('kiem_tu').ok).toBe(false);
    expect(api.view().path).toBe('the_tu');
  });
});
