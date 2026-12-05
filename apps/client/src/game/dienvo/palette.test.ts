import { describe, expect, it } from 'vitest';
import { norm, order, search, type PalEntry } from './palette';
import { timelineIdsOf } from './layers';
import { FX_LAYER_OFF, scheduleEvents, setFxLayerScope } from '../fx/fxTimeline';
import { FX_TIMELINE } from '@dtl/content';

const mk = (key: string, label: string, hay = '', group = 'Chiêu'): PalEntry => ({ key, label, hay, group, run: () => {} });
const E = [mk('a', 'Kiếm Khí Trảm', 'skl_kiem_khi_tram'), mk('b', 'Phi Kiếm Thuật', 'skl_phi_kiem'), mk('c', 'Sói Xám', 'mon_soi_xam', 'Quái'), mk('d', 'Đạp Thiên Tháp', '', 'Cảnh')];

describe('palette: tìm không dấu', () => {
  it('norm bỏ dấu, đ thành d, thường hóa', () => {
    expect(norm('Đạp Thiên Tháp')).toBe('dap thien thap');
    expect(norm('KIẾM')).toBe('kiem');
  });
  it('khớp không dấu và theo id', () => {
    expect(search(E, 'kiem').map((e) => e.key)).toEqual(['a', 'b']);
    expect(search(E, 'soi xam')[0]!.key).toBe('c');
    expect(search(E, 'mon_soi')[0]!.key).toBe('c');
    expect(search(E, 'dap')[0]!.key).toBe('d');
  });
  it('khớp đầu từ xếp trước; mọi từ phải có; không khớp thì rỗng', () => {
    expect(search(E, 'phi kiem').map((e) => e.key)).toEqual(['b']);
    expect(search(E, 'zzz')).toEqual([]);
  });
  it('rỗng trả hết; yêu thích rồi lịch sử lên đầu', () => {
    expect(search(E, '').length).toBe(4);
    expect(order(E, ['d'], ['b']).map((e) => e.key)).toEqual(['d', 'b', 'a', 'c']);
  });
});

describe('lớp VFX', () => {
  it('timelineIdsOf liệt kê timeline thật của chiêu, bản __aaa trước', () => {
    const ids = timelineIdsOf('skl_kiem_khi_tram');
    expect(ids.length).toBeGreaterThan(0);
    expect(FX_TIMELINE.get(ids[0]!)?.events.length).toBeGreaterThan(0);
  });
  it('phạm vi: chỉ timeline đang soi bị lọc lớp, timeline khác phát đủ (góp ý review #1293)', () => {
    const [a, b] = [...FX_TIMELINE.values()].filter((t) => t.events.length >= 3);
    const count = (tl: typeof a) => scheduleEvents(tl!.events, [0.3], 2, tl).length;
    const nb = count(b);
    const na = count(a);
    setFxLayerScope(a!);
    FX_LAYER_OFF.add(0);
    FX_LAYER_OFF.add(1);
    expect(count(a)).toBeLessThan(na);
    expect(count(b)).toBe(nb);
    FX_LAYER_OFF.clear();
    setFxLayerScope(null);
    expect(count(a)).toBe(na);
    // không có phạm vi (hành vi cũ): lọc mọi timeline
    FX_LAYER_OFF.add(0);
    expect(count(b)).toBeLessThanOrEqual(nb);
    FX_LAYER_OFF.clear();
  });
});
