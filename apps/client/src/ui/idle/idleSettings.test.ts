import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, createSettingsStore, effectiveFpsCap, filterDots, parseSettings, powerSaverActive } from './idleSettings';
import { ZOOM } from '../../game/idle/director';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), raw: m };
};

describe('cài đặt idle', () => {
  it('mặc định khi không có/hỏng dữ liệu; từng trường sai rơi về mặc định riêng', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{hỏng')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(JSON.stringify({ fpsCap: 45, powerSaver: 'on', dots: { km: false, forge: 'x' } }))).toEqual({
      fpsCap: 0,
      powerSaver: 'on',
      dots: { km: false, forge: true, boss: true },
      cutin: true,
      camMode: 'overview',
      camZoom: 1,
      swordStyle: 'thuymac',
      actionAuto: true,
    });
    // chế độ chơi tay: Tự động mặc định bật, sai kiểu rơi về bật, tắt thì giữ tắt
    expect(parseSettings(JSON.stringify({ actionAuto: 'x' })).actionAuto).toBe(true);
    expect(parseSettings(JSON.stringify({ actionAuto: false })).actionAuto).toBe(false);
    // phong cách kiếm Long Uyên: khóa lạ rơi về Thủy Mặc, khóa đúng giữ nguyên
    expect(parseSettings(JSON.stringify({ swordStyle: 'neon' })).swordStyle).toBe('thuymac');
    expect(parseSettings(JSON.stringify({ swordStyle: 'uminh' })).swordStyle).toBe('uminh');
    // cut-in: sai kiểu rơi về bật; tắt thì giữ tắt
    expect(parseSettings(JSON.stringify({ cutin: 'x' })).cutin).toBe(true);
    expect(parseSettings(JSON.stringify({ cutin: false })).cutin).toBe(false);
  });
  it('Góc camera: mặc định Toàn cảnh, giá trị lạ rơi về mặc định, lưu/đọc lại và báo người nghe', () => {
    expect(DEFAULT_SETTINGS.camMode).toBe('overview');
    expect(parseSettings(JSON.stringify({ camMode: 'xoay' })).camMode).toBe('overview');
    expect(parseSettings(JSON.stringify({ camMode: 'director' })).camMode).toBe('director');
    const st = mem();
    const a = createSettingsStore(st);
    const fn = vi.fn();
    a.subscribe(fn);
    a.set({ camMode: 'director' });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(createSettingsStore(st).get().camMode).toBe('director');
    a.set({ cutin: false });
    expect(createSettingsStore(st).get().camMode).toBe('director');
  });
  it('Zoom camera: mặc định 1, kẹp vào khoảng cho phép, sai kiểu về 1, lưu/đọc lại', () => {
    expect(DEFAULT_SETTINGS.camZoom).toBe(1);
    expect(parseSettings(JSON.stringify({ camZoom: 0.01 })).camZoom).toBe(ZOOM.min);
    expect(parseSettings(JSON.stringify({ camZoom: 50 })).camZoom).toBe(ZOOM.max);
    expect(parseSettings(JSON.stringify({ camZoom: 'x' })).camZoom).toBe(1);
    const st = mem();
    createSettingsStore(st).set({ camZoom: 0.75 });
    expect(createSettingsStore(st).get().camZoom).toBe(0.75);
  });
  it('lưu và đọc lại; thay đổi một phần giữ phần còn lại; thông báo cho người nghe', () => {
    const st = mem();
    const a = createSettingsStore(st);
    const fn = vi.fn();
    a.subscribe(fn);
    a.set({ fpsCap: 30, dots: { forge: false } });
    expect(a.get()).toEqual({ fpsCap: 30, powerSaver: 'auto', dots: { km: true, forge: false, boss: true }, cutin: true, camMode: 'overview', camZoom: 1, swordStyle: 'thuymac', actionAuto: true });
    a.set({ cutin: false });
    expect(createSettingsStore(st).get().cutin).toBe(false);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(createSettingsStore(st).get()).toEqual(a.get());
  });
  it('get() đổi tham chiếu chỉ khi có thay đổi', () => {
    const a = createSettingsStore(mem());
    const x = a.get();
    expect(a.get()).toBe(x);
    a.set({ fpsCap: 60 });
    expect(a.get()).not.toBe(x);
  });
  it('lưu thất bại (storage ném lỗi) vẫn dùng bản trong bộ nhớ', () => {
    const a = createSettingsStore({ getItem: () => null, setItem: () => { throw new Error('đầy'); } });
    expect(() => a.set({ powerSaver: 'on' })).not.toThrow();
    expect(a.get().powerSaver).toBe('on');
  });
});

describe('Tiết kiệm pin', () => {
  const ctx = (hidden: boolean, batteryLow: boolean) => ({ hidden, batteryLow });
  it('off không bao giờ, on luôn, auto khi tab ẩn hoặc pin yếu', () => {
    expect(powerSaverActive({ powerSaver: 'off' }, ctx(true, true))).toBe(false);
    expect(powerSaverActive({ powerSaver: 'on' }, ctx(false, false))).toBe(true);
    expect(powerSaverActive({ powerSaver: 'auto' }, ctx(false, false))).toBe(false);
    expect(powerSaverActive({ powerSaver: 'auto' }, ctx(true, false))).toBe(true);
    expect(powerSaverActive({ powerSaver: 'auto' }, ctx(false, true))).toBe(true);
  });
  it('FPS trần: Power Saver ép 30, không thì theo cài đặt', () => {
    expect(effectiveFpsCap({ ...DEFAULT_SETTINGS, fpsCap: 60 }, true)).toBe(30);
    expect(effectiveFpsCap({ ...DEFAULT_SETTINGS, fpsCap: 60 }, false)).toBe(60);
    expect(effectiveFpsCap(DEFAULT_SETTINGS, false)).toBe(0);
  });
});

describe('lọc Chấm Báo', () => {
  it('tắt loại nào thì cờ loại đó thành false, loại khác giữ nguyên', () => {
    const f = filterDots({ km: true, forge: true, boss: true }, { km: true, forge: false, boss: true });
    expect(f).toEqual({ km: true, forge: false, boss: true });
    expect(filterDots({ km: false, forge: true, boss: true }, { km: true, forge: true, boss: false })).toEqual({ km: false, forge: true, boss: false });
  });
});
