import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { PICKABLE_PATHS, isFreshChar, mainSkillOf } from './PathPicker';

describe('chọn hướng tu', () => {
  it('danh sách lấy từ dữ liệu, không có hướng cần mở khóa; mỗi hướng có chiêu chính', () => {
    expect(PICKABLE_PATHS.map((p) => p.id)).toEqual(expect.arrayContaining(['kiem_tu', 'the_tu', 'dan_su']));
    expect(PICKABLE_PATHS.every((p) => !p.unlock)).toBe(true);
    for (const p of PICKABLE_PATHS) expect(mainSkillOf(p.id)).toBeTruthy();
  });
  it('API cục bộ: nhân vật mới chọn lại được, trùng hướng/sai id bị từ chối, cày rồi thì khóa', () => {
    const api = createLocalIdleApi();
    expect(isFreshChar(api.view())).toBe(true);
    expect(api.view().pathChange.free).toBe(true);
    const gold = api.view().linhThach;
    expect(api.setPath('the_tu')).toEqual({ ok: true });
    expect(api.view().path).toBe('the_tu');
    expect(api.view().linhThach).toBe(gold);
    expect(api.view().pathLocked).toBe(false);
    expect(api.setPath('the_tu')).toEqual({ ok: false, err: 'same_path' });
    expect(api.setPath('khong_co')).toEqual({ ok: false, err: 'bad_msg' });
    expect(api.setPath('dan_su')).toEqual({ ok: true });
    expect(api.view().linhThach).toBe(gold);
    expect(api.farmStart('ai_nk_1', 1)).toEqual({ ok: true });
    expect(api.view().pathLocked).toBe(true);
    expect(api.setPath('kiem_tu')).toEqual({ ok: false, err: 'path_locked' });
    expect(api.view().path).toBe('dan_su');
  });
});
