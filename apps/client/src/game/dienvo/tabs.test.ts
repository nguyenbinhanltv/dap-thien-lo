import { describe, expect, it } from 'vitest';
import { DV_TABS, DvTabs, TAB_KEY, loadTab, saveTab } from './tabs';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('thẻ của bảng Diễn Võ nhớ thẻ cuối', () => {
  it('mặc định thẻ đầu; khóa lạ cũng về thẻ đầu', () => {
    const s = mem();
    expect(loadTab(s)).toBe(DV_TABS[0]);
    s.setItem(TAB_KEY, 'khong_co');
    expect(loadTab(s)).toBe(DV_TABS[0]);
  });
  it('lưu rồi đọc lại', () => {
    const s = mem();
    saveTab('hud', s);
    expect(loadTab(s)).toBe('hud');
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
    expect(loadTab(bad)).toBe(DV_TABS[0]);
    expect(() => saveTab('fx', bad)).not.toThrow();
    expect(loadTab(null)).toBe(DV_TABS[0]);
  });
  it('DvTabs báo thay đổi và ghi bộ nhớ', () => {
    const s = mem();
    const tabs = new DvTabs(s);
    let n = 0;
    tabs.onChange(() => n++);
    tabs.set('time');
    tabs.set('time');
    expect(n).toBe(1);
    expect(s.m.get(TAB_KEY)).toBe('time');
    expect(new DvTabs(s).cur).toBe('time');
  });
});
