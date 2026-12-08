import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IDLE_LT_MODEL, IDLE_LT_UNLOCK_LEVEL } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { PathScrolls } from './PathScrolls';

const NOW = 1_700_000_000_000;
const css = fs.readFileSync(new URL('./cultivate.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** Phần CSS cuộn họa Hướng Tu (vòng #C18): từ chú thích "Tab Hướng Tu" tới hết tệp. */
const scrolls = css.slice(css.lastIndexOf('/*', css.indexOf('Tab Hướng Tu = các "cuộn họa"'))).replace(/\/\*[\s\S]*?\*\//g, '');

const render = (level: number, model?: typeof IDLE_LT_MODEL) => {
  const api = createLocalIdleApi(() => NOW, { ...demoState(NOW, 'mid'), level, ...(model ? { model } : {}) });
  return renderToStaticMarkup(<PathScrolls api={api} level={level} path="kiem_tu" model={model} />);
};

describe('tab Hướng Tu: cuộn họa (vòng #C18)', () => {
  it('hướng hiện tại: ấn chữ đầu tên dưới tranh, tên thư pháp, mô tả, trạng thái "now"', () => {
    const html = render(12);
    const now = html.slice(html.indexOf('data-testid="idle-pathline"'), html.indexOf('data-testid="idle-model-card"'));
    expect(html.indexOf('data-state="now"')).toBeLessThan(html.indexOf('data-testid="idle-pathline"'));
    expect(now).toContain('class="cu-scroll-seal">K<');
    expect(now.indexOf('cu-scroll-seal')).toBeLessThan(now.indexOf('tm-art'));
    expect(now).toContain('class="cu-scroll-name">Kiếm tu<');
    expect(now).toContain('Hướng tu đã định');
    expect(now).not.toContain('data-stamp');
    // tranh `path_*` tự vẽ vành: không khung tròn CSS (`is-round`) chồng thêm vòng thứ hai (vòng #C50)
    expect(now).toContain('class="tm-art"');
    expect(html).not.toContain('is-round');
  });

  it('hình Lâm Thồn khóa dưới cấp mở: dải cấp dưới ấn, nút tắt; đủ cấp: trạng thái "open", nút "Dùng hình" bật', () => {
    const lo = render(IDLE_LT_UNLOCK_LEVEL - 1);
    expect(lo).toMatch(/data-state="lock"[^>]*data-testid="idle-model-card"/);
    expect(lo).toContain(`class="cu-scroll-tag">Cấp ${IDLE_LT_UNLOCK_LEVEL}<`);
    expect(lo).toMatch(/<button[^>]*data-testid="idle-model-take"[^>]*disabled=""/);
    const hi = render(IDLE_LT_UNLOCK_LEVEL + 2);
    expect(hi).toMatch(/data-state="open"[^>]*data-testid="idle-model-card"/);
    expect(hi).not.toContain('cu-scroll-tag');
    expect(hi).not.toMatch(/<button[^>]*data-testid="idle-model-take"[^>]*disabled=""/);
    expect(hi).toContain('Dùng hình Lâm Thồn');
    expect(hi).toContain('class="cu-scroll-seal">L<');
  });

  it('đang dùng hình Lâm Thồn: hướng tu vẫn là Kiếm tu, thẻ hình ở trạng thái "now" với nút về hình Kiếm tu', () => {
    const html = render(32, IDLE_LT_MODEL);
    expect(html.match(/class="cu-scroll /g)).toHaveLength(2);
    expect(html).toContain('class="cu-scroll-name">Kiếm tu<');
    expect(html).toMatch(/data-state="now"[^>]*data-testid="idle-model-card"/);
    expect(html).toContain('Về hình Kiếm tu');
    expect(html).not.toMatch(/<button[^>]*data-testid="idle-model-take"[^>]*disabled=""/);
  });

  it('CSS: chỉ token --u-tm-*, không đỏ, tranh hiện khi đã tải, có luật giảm chuyển động, không đè nền nút kit', () => {
    expect(scrolls.length).toBeGreaterThan(1500);
    expect(scrolls).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    expect(scrolls).not.toMatch(/--u-tm-bad|--u-tm-dot|--u-tm-root-hoa/);
    for (const v of scrolls.match(/var\(--[a-z0-9_-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-|tm-mist-ease|cu-)/);
    expect(scrolls).toMatch(/\.cu-scroll-por:has\(\.tm-art__img\) > \.tm-art \{ opacity: 1; \}/);
    expect(scrolls).toMatch(/:root:is\(\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\)/);
    expect(scrolls).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(scrolls).toMatch(/\.cu-scroll-foot \.tm-bw:has\(> :active:not\(:disabled\)\) \{[^}]*translateY\(2px\)/);
    expect(scrolls).not.toMatch(/\.tm-brush[^{]*\{[^}]*(background|box-shadow):/);
  });
});
