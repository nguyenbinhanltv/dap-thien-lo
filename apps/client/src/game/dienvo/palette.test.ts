import { describe, expect, it } from 'vitest';
import { norm, order, search, type PalEntry } from './palette';
import { layersOf, setLayerOff, isLayerOff, setScreenOff, isScreenOff, clearLayers, timelineIdsOf } from './layers';
import { FX_LAYER_OFF } from '../fx/fxTimeline';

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
  it('liệt kê sự kiện của timeline thật và bật/tắt từng lớp trong FX_LAYER_OFF', () => {
    const ids = timelineIdsOf('skl_kiem_khi_tram');
    expect(ids.length).toBeGreaterThan(0);
    const rows = layersOf(ids[0]!);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]!.type).toBeTruthy();
    setLayerOff(0, true);
    expect(isLayerOff(0)).toBe(true);
    expect(FX_LAYER_OFF.has(0)).toBe(true);
    setScreenOff(true);
    expect(isScreenOff()).toBe(true);
    clearLayers();
    expect(FX_LAYER_OFF.size).toBe(0);
  });
});
