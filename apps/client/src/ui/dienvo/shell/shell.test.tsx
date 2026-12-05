import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { t } from '@dtl/content';
import { DV_MODULES, DvShell } from '../../../game/dienvo/modules';
import { ModuleBar } from './ModuleBar';
import { Library } from './Library';
import { TimelineDock } from './TimelineDock';

const css = fs.readFileSync(new URL('./shell.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('vỏ Diễn Võ (DV2-0a)', () => {
  it('thanh mô-đun hiện đủ sáu mô-đun, mô-đun chưa có nội dung mang dấu "sắp có" (không ẩn)', () => {
    const sh = new DvShell(mem(), true);
    const html = renderToStaticMarkup(<ModuleBar shell={sh} actionMode={false} />);
    for (const m of DV_MODULES) expect(html).toContain(`data-testid="dienvo-mod-${m}"`);
    expect(html.split(`<small>${t('dienvo.mod.soon')}</small>`).length - 1).toBe(DV_MODULES.length - 1);
    expect(html).toMatch(/aria-selected="true"[^>]*data-testid="dienvo-mod-battle"/);
    // ba nút cột + F3
    expect(html).toContain('data-testid="dienvo-col-lib"');
    expect(html).toContain('data-testid="dienvo-toggle"');
  });
  it('Chơi tay ghi Alt+1/2/3 trên nút cột; bảng thu gọn thì ẩn nút cột, còn F3', () => {
    const sh = new DvShell(mem(), true);
    expect(renderToStaticMarkup(<ModuleBar shell={sh} actionMode />)).toContain('<kbd>Alt+1</kbd>');
    sh.setShown(false);
    const html = renderToStaticMarkup(<ModuleBar shell={sh} actionMode={false} />);
    expect(html).not.toContain('dienvo-col-lib');
    expect(html).toContain('aria-expanded="false"');
  });
  it('Thư viện và Thanh thời gian là khung rỗng có chữ "sắp có" qua i18n', () => {
    expect(renderToStaticMarkup(<Library mod="skill" />)).toContain('data-testid="dienvo-lib-search"');
    expect(renderToStaticMarkup(<TimelineDock />)).toContain(t('dienvo.dock.soon').slice(0, 10));
  });
  it('CSS: ô sân không chặn chuột, chỉ token --u-tm-*, chữ ≥ 12 px, không bo góc', () => {
    expect(css).toMatch(/\.dienvo \{[^}]*pointer-events: none/);
    expect(css).toMatch(/\.dv-stage \{[^}]*pointer-events: none/);
    for (const v of css.match(/var\(--[a-z0-9-]+\)/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|dv-)/);
    for (const px of css.match(/font-size: (\d+)px/g) ?? []) expect(Number(px.replace(/\D/g, ''))).toBeGreaterThanOrEqual(12);
    expect(css).not.toMatch(/border-radius\s*:/);
  });
});
