import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createLocalIdleApi, type IdleApi } from './api';
import { demoState } from './demo';
import { stageOf } from './model';
import { defaultRealm, stageNodes } from './stagepage';
import { StageScreen } from './StageScreen';

// render tĩnh (react-dom/server) không có getServerSnapshot: đọc thẳng trạng thái của API cục bộ
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), useIdleView: (api: IdleApi) => api.view() }));

const NOW = 1_700_000_000_000;
const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('./stage.css'));
const mk = () => createLocalIdleApi(() => NOW, demoState(NOW, 'mid'));

describe('Chọn Ải: khung chi tiết Ải (vòng #C27)', () => {
  it('đầu thẻ luôn là tranh: núi mực CSS + lớp tranh + ấn số Ải + tên; trang trí aria-hidden', () => {
    const api = mk();
    const v = api.view();
    const html = renderToStaticMarkup(<StageScreen api={api} />);
    const order = stageOf(v.farm!.stage).order;
    expect(html).toMatch(/<header class="ss2-hero" style="--ss2-flip:-?1"/);
    expect(html).toContain('<span class="ss2-scape" aria-hidden="true"><i></i></span>');
    expect(html).toContain(`<span class="ss2-seal" aria-hidden="true">${order}</span>`);
    expect(html).toMatch(/<span class="ss2-title"><b>[^<]+<\/b><small>/);
    expect(html).not.toContain('has-art');
  });

  it('hàng Tầng: một nhóm có nhãn, thứ tự ‹ nét cọ › · Tầng · Cao nhất; thanh trượt đọc "Tầng n / N"', () => {
    const api = mk();
    const v = api.view();
    const html = renderToStaticMarkup(<StageScreen api={api} />);
    const tiers = stageOf(v.farm!.stage).tiers;
    const row = html.slice(html.indexOf('<div class="ss2-tier'), html.indexOf('data-testid="idle-reward"'));
    expect(row).toMatch(/^<div class="ss2-tier tm-weighty" role="group" aria-label="Tầng">/);
    expect(row).toMatch(new RegExp(`<input type="range" min="1" max="\\d+" aria-label="Tầng" aria-valuetext="Tầng ${v.farm!.tier} / ${tiers}" class="tm-range ss2-range"`));
    const order = ['aria-label="Tầng trước"', 'type="range"', 'aria-label="Tầng sau"', 'data-testid="idle-tier"', '>Cao nhất<'].map((s) => row.indexOf(s));
    for (const i of order) expect(i).toBeGreaterThan(0);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('Ải khóa: ấn khóa trên tranh nhạt, dòng điều kiện mở; không có hàng Tầng / nút Thí Luyện', () => {
    const api = mk();
    const v = api.view();
    const lock = stageNodes(v, defaultRealm(v)).find((n) => !n.open)!;
    const html = renderToStaticMarkup(<StageScreen api={api} focusStage={lock.stage.id} />);
    expect(html).toMatch(/<header class="ss2-hero"[^>]*data-lock="1">/);
    expect(html).toMatch(/<span class="ss2-seal" aria-hidden="true"><span class="tm-iw"/);
    expect(html).toContain('idle-empty is-compact');
    expect(html).not.toContain('ss2-tier');
    expect(html).not.toContain('idle-farm-go');
  });

  it('CSS: chỉ token, không đỏ, ô chạm 44 px, vòng kim tiêu điểm, màn thấp gọn, giảm chuyển động, không phần tử giả trong :is()', () => {
    for (const v of css.match(/var\(--[a-z0-9-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-thuphap|tm-v|ss2-|idle-)/);
    expect(css).not.toMatch(/u-tm-(bad|dot|root-hoa)|#[0-9a-f]{3}|rgba?\(/i);
    expect(css).toMatch(/\.ss2-tier \.ss2-range\.tm-range \{[^}]*height: 44px/);
    expect(css).toMatch(/\.ss2-range\.tm-range:focus-visible::-webkit-slider-thumb \{[^}]*var\(--u-tm-gold\)/);
    expect(css).toMatch(/\.ss2-range\.tm-range:focus-visible::-moz-range-thumb \{[^}]*var\(--u-tm-gold\)/);
    expect(css).not.toMatch(/-webkit-slider-thumb[^{]*,[^{]*-moz-range-thumb/); // gộp vendor thì trình duyệt bỏ cả luật
    expect(css).toMatch(/\.ss2-scape > i \{[^}]*var\(--ss2-art, none\)/);
    expect(css).toMatch(/@media \(min-width: 701px\) and \(max-height: 820px\) \{[\s\S]*\.ss2-chips\.idle-strip \{[^}]*flex-wrap: nowrap/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*:is\(\.ss2-scape, \.ss2-seal\) \{ animation: none; \}/);
    expect(css).toContain(":root:is([data-reduce-motion='true'], [data-reduce-motion='1']) :is(.ss2-scape, .ss2-seal) { animation: none; }");
    for (const f of ['./stage.css', './alch.css', './arena/arena.css']) expect(strip(read(f))).not.toMatch(/:is\([^)]*::/);
  });
});
