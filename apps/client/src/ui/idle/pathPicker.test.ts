import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { PICKABLE_PATHS, isFreshChar, mainSkillOf } from './PathPicker';

describe('chọn hướng tu', () => {
  it('danh sách lấy từ dữ liệu, không có hướng cần mở khóa; mỗi hướng có chiêu chính', () => {
    expect(PICKABLE_PATHS.map((p) => p.id)).toEqual(expect.arrayContaining(['kiem_tu', 'the_tu', 'dan_su']));
    expect(PICKABLE_PATHS.every((p) => !p.unlock)).toBe(true);
    for (const p of PICKABLE_PATHS) expect(mainSkillOf(p.id)).toBeTruthy();
  });
  it('API cục bộ: lần đổi đầu miễn phí, lần sau tốn Linh Thạch, trùng hướng/thiếu tiền bị từ chối', () => {
    const api = createLocalIdleApi();
    expect(isFreshChar(api.view())).toBe(true);
    expect(api.view().pathChange.free).toBe(true);
    const gold = api.view().linhThach;
    expect(api.setPath('the_tu')).toEqual({ ok: true });
    expect(api.view().path).toBe('the_tu');
    expect(api.view().linhThach).toBe(gold);
    expect(api.view().pathChange.free).toBe(false);
    expect(api.setPath('the_tu')).toEqual({ ok: false, err: 'same_path' });
    expect(api.setPath('khong_co')).toEqual({ ok: false, err: 'bad_msg' });
    const cost = api.view().pathChange.cost;
    expect(cost).toBeGreaterThan(0);
    expect(api.setPath('dan_su')).toEqual({ ok: true });
    expect(api.view().linhThach).toBe(gold - cost);
    // hết tiền
    expect(api.setPath('kiem_tu')).toEqual({ ok: false, err: 'linh_thach' });
  });
});
