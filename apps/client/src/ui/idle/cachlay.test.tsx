import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CachLay, howLines } from './CachLay';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { sourcesOfOre } from './challenge';

const NOW = 1_700_000_000_000;
const v = createLocalIdleApi(() => NOW, demoState(NOW, 'mid')).view();

describe('Cách Lấy', () => {
  it('dựng tối đa 3 dòng từ nguồn Khoáng, mỗi dòng nguồn mở có hành động đi', () => {
    const go = vi.fn();
    const lines = howLines(sourcesOfOre(v, 'kt_thanh_mach'), go);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(3);
    const open = lines.find((l) => l.go);
    expect(open).toBeTruthy();
    open!.go!();
    expect(go).toHaveBeenCalledTimes(1);
    expect(typeof go.mock.calls[0]![0]).toBe('string');
  });
  it('nguồn khóa không có nút Đi; không có nguồn thì báo chưa rõ', () => {
    const locked = howLines([{ stage: { id: 'ai_nk_1' } as never, open: false }], vi.fn());
    expect(locked[0]!.go).toBeUndefined();
    expect(renderToStaticMarkup(<CachLay lines={locked} />)).toContain('idle-how');
    expect(renderToStaticMarkup(<CachLay lines={[]} />)).toContain('idle-how');
  });
  it('xác suất rơi hiện thành phần trăm tối thiểu 1', () => {
    const l = howLines([{ stage: { id: 'ai_nk_1' } as never, open: true, chance: 0.004 }], vi.fn());
    expect(l[0]!.text).toContain('1');
  });
});
