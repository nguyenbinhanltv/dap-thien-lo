import { describe, expect, it } from 'vitest';
import { DV_UI_SCREENS, uiScreenLabel, uiScreenUrl } from './uiScreens';

describe('lối tắt màn UI (trang xem ?ui=idle)', () => {
  it('mọi màn có nhãn i18n và URL trang xem tắt tiếng', () => {
    for (const k of DV_UI_SCREENS) {
      expect(uiScreenLabel(k)).not.toMatch(/^dienvo\./);
      const u = new URL(uiScreenUrl('http://localhost:5191/dienvo?mute=1&auto=x&lab=boss', k, 60));
      expect(u.pathname).toBe('/');
      expect(u.searchParams.get('ui')).toBe('idle');
      expect(u.searchParams.get('mute')).toBe('1');
      expect(u.searchParams.has('dienvo')).toBe(false);
      expect(u.searchParams.has('auto')).toBe(false);
      expect(u.searchParams.get('tab')).toBeTruthy();
    }
  });
  it('Đột Phá theo cấp (kẹp 1–99), Thu Hoạch có offline, giữ renderer/style', () => {
    expect(new URL(uiScreenUrl('http://h/?renderer=webgl2&style=goc', 'dotpha', 150)).searchParams.get('dotpha')).toBe('99');
    const h = new URL(uiScreenUrl('http://h/?renderer=webgl2&style=goc', 'harvest', 1));
    expect(h.searchParams.get('offline')).toBe('8');
    expect(h.searchParams.get('renderer')).toBe('webgl2');
    expect(h.searchParams.get('style')).toBe('goc');
    expect(new URL(uiScreenUrl('http://h/', 'shop', 1)).searchParams.get('tab')).toBe('shop');
    expect(new URL(uiScreenUrl('http://h/', 'settings', 1)).searchParams.get('tab')).toBe('settings');
  });
});
