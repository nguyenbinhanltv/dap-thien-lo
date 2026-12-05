import { describe, expect, it } from 'vitest';
import { DV_MODULES, DV_SECTIONS, DvShell, LEGACY_TAB_KEY, SHELL_KEY, colForKey, defaultLayout, libReady, loadLayout, moduleReady, moduleSoon, saveLayout } from './modules';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const key = (k: string, mods: Partial<{ alt: boolean; ctrl: boolean; meta: boolean; shift: boolean; code: string }> = {}) => ({
  key: k,
  code: mods.code,
  altKey: !!mods.alt,
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  shiftKey: !!mods.shift,
});

describe('vỏ Diễn Võ: mô-đun và mục', () => {
  it('đủ sáu mô-đun; Thanh tra riêng ở Trận, Vật phẩm và Kiểm (DV2-6a), Thư viện mọi mô-đun trừ Kiểm; không còn "sắp có"; mục = sáu thẻ cũ', () => {
    expect(DV_MODULES).toEqual(['battle', 'skill', 'char', 'monster', 'item', 'check']);
    expect(DV_MODULES.filter(moduleReady)).toEqual(['battle', 'item', 'check']);
    expect(DV_MODULES.filter(libReady)).toEqual(['battle', 'skill', 'char', 'monster', 'item']);
    expect(DV_MODULES.filter(moduleSoon)).toEqual([]);
    expect(DV_SECTIONS).toEqual(['scene', 'play', 'fx', 'time', 'hud', 'ui', 'cam', 'log']);
  });
});

describe('vỏ Diễn Võ nhớ bố cục', () => {
  it('mặc định: Trận, mục Trận mở, ba cột hiện; dữ liệu lạ cũng về mặc định', () => {
    const s = mem();
    expect(loadLayout(s)).toEqual(defaultLayout());
    s.setItem(SHELL_KEY, '{bad');
    expect(loadLayout(s)).toEqual(defaultLayout());
    s.setItem(SHELL_KEY, JSON.stringify({ mod: 'khong_co', open: ['hud', 'x', 'scene'], cols: { lib: false, insp: 'x' } }));
    expect(loadLayout(s)).toEqual({ mod: 'battle', open: ['scene', 'hud'], cols: { lib: false, insp: true, dock: true } });
  });
  it('lưu rồi đọc lại', () => {
    const s = mem();
    saveLayout({ mod: 'skill', open: ['fx'], cols: { lib: true, insp: false, dock: true } }, s);
    expect(loadLayout(s)).toEqual({ mod: 'skill', open: ['fx'], cols: { lib: true, insp: false, dock: true } });
  });
  it('khóa thẻ cũ (Đ2) mở đúng mục khi chưa có bố cục mới', () => {
    const s = mem();
    s.setItem(LEGACY_TAB_KEY, 'hud');
    expect(loadLayout(s).open).toEqual(['hud']);
  });
  it('bộ nhớ ném lỗi hoặc không có thì không vỡ', () => {
    const bad = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadLayout(bad)).toEqual(defaultLayout());
    expect(() => saveLayout(defaultLayout(), bad)).not.toThrow();
    expect(loadLayout(null)).toEqual(defaultLayout());
    expect(() => new DvShell(bad, true).toggleCol('lib')).not.toThrow();
  });
});

describe('DvShell', () => {
  it('báo thay đổi và ghi bộ nhớ', () => {
    const s = mem();
    const sh = new DvShell(s, true);
    let n = 0;
    sh.onChange(() => n++);
    sh.setMod('monster');
    sh.setMod('monster');
    expect(n).toBe(1);
    sh.toggleSec('hud');
    sh.toggleSec('scene');
    expect(sh.open).toEqual(['hud']);
    sh.toggleCol('dock');
    const again = new DvShell(s, true);
    expect([again.mod, again.open, again.cols.dock]).toEqual(['monster', ['hud'], false]);
  });
  it('openSec về Trận, hiện bảng + Thanh tra, mở mục và đánh dấu cuộn tới', () => {
    const sh = new DvShell(mem(), false);
    sh.setMod('item');
    sh.toggleCol('insp');
    sh.openSec('time');
    expect(sh).toMatchObject({ mod: 'battle', shown: true, focus: 'time' });
    expect(sh.cols.insp).toBe(true);
    expect(sh.open).toEqual(['scene', 'time']);
    sh.openSec('time');
    expect(sh.open).toEqual(['scene', 'time']);
  });
});

describe('phím thu gọn cột', () => {
  it('1/2/3 ở sân phát lại; bỏ qua Ctrl/⌘/Shift', () => {
    expect(colForKey(key('1'), false)).toBe('lib');
    expect(colForKey(key('2'), false)).toBe('insp');
    expect(colForKey(key('3'), false)).toBe('dock');
    expect(colForKey(key('4'), false)).toBeNull();
    expect(colForKey(key('1', { ctrl: true }), false)).toBeNull();
    expect(colForKey(key('2', { meta: true }), false)).toBeNull();
    expect(colForKey(key('!', { shift: true, code: 'Digit1' }), false)).toBeNull();
  });
  it('Chơi tay: phím số là ô chiêu, chỉ Alt+1/2/3 (đọc cả code)', () => {
    expect(colForKey(key('1'), true)).toBeNull();
    expect(colForKey(key('1', { alt: true, code: 'Digit1' }), true)).toBe('lib');
    expect(colForKey(key('¡', { alt: true, code: 'Digit1' }), true)).toBe('lib');
    expect(colForKey(key('3', { alt: true }), false)).toBe('dock');
  });
});
