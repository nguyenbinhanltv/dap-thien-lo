import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
// audio.ts đọc localStorage lúc nạp module: kho nhớ tạm trước mọi import
vi.hoisted(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
});
import { createLocalIdleApi, type IdleApi } from './api';
import { demoState } from './demo';
import { CultTabs } from './CultTabs';
import { CultivateScreen } from './CultivateScreen';

// render tĩnh (react-dom/server) không có getServerSnapshot: đọc thẳng trạng thái của API cục bộ
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), useIdleView: (api: IdleApi) => api.view() }));

const NOW = 1_700_000_000_000;
const css = fs.readFileSync(new URL('./cultivate.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
/** khối CSS của dải tab con (từ `.cu-tabs {` tới hết luật `.cu-tab > .tm-dot`) */
const block = rules.slice(rules.indexOf('.cu-tabs {'), rules.indexOf('.cu-tab > .tm-dot'));

describe('Tu Luyện: dải "gáy sách" tab con (vòng #C24)', () => {
  it('CultTabs: tablist có nhãn, tab aria-selected, Tab chỉ dừng ở tab đang mở, Chấm Báo có nhãn, không dùng nút kit', () => {
    const html = renderToStaticMarkup(
      <CultTabs label="Tu Luyện" dotLabel="Có việc" value="b" onChange={() => undefined} tabs={[{ id: 'a', label: 'Một' }, { id: 'b', label: 'Hai' }, { id: 'c', label: 'Ba', dot: true }]} />,
    );
    expect(html).toMatch(/role="tablist" aria-label="Tu Luyện" style="--cu-n:3"/);
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toMatch(/id="cu-tab-b"[^>]*aria-selected="true" aria-controls="cu-panel" tabindex="0" data-state="on"/);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(2);
    expect(html.match(/aria-selected="false"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Có việc"');
    expect(html).not.toContain('tm-brush');
  });

  it('trang Tu Luyện: 6 tab (API cục bộ có Linh Bạn như server, vòng #C39), testid giữ nguyên, ruột là tabpanel trỏ về tab đang mở', () => {
    const api = createLocalIdleApi(() => NOW, demoState(NOW, 'mid'));
    const html = renderToStaticMarkup(<CultivateScreen api={api} goStage={() => undefined} initial="stat" />);
    for (const id of ['stat', 'km', 'gear', 'tactic', 'comp', 'path']) expect(html).toContain(`data-testid="idle-cult-${id}"`);
    expect(html.match(/role="tab"/g)).toHaveLength(6);
    expect(html).toMatch(/data-testid="idle-stats" role="tabpanel" id="cu-panel" aria-labelledby="cu-tab-stat"/);
    for (const t of ['km', 'gear', 'tactic', 'comp', 'path'] as const) {
      const h = renderToStaticMarkup(<CultivateScreen api={api} goStage={() => undefined} initial={t} />);
      expect(h.match(/role="tabpanel"/g)).toHaveLength(1);
      expect(h).toContain(`aria-labelledby="cu-tab-${t}"`);
    }
  });

  it('CSS: chỉ token --u-tm-* / --u-font-*, không đỏ, một hàng chia đều, ô chạm ≥ 44 px, lún, giảm chuyển động', () => {
    for (const v of block.match(/var\(--[a-z0-9-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-|tm-|cu-)/);
    expect(block).not.toMatch(/u-tm-(bad|dot|root-hoa)|#[0-9a-f]{3}/i);
    expect(block).toMatch(/\.cu-tabs \{[^}]*grid-template-columns: repeat\(var\(--cu-n, 5\), minmax\(0, 1fr\)\)/);
    expect(block).toMatch(/\.cu-tab \{[^}]*min-height: 44px/);
    expect(block).toMatch(/\.cu-tab:active \{[^}]*translateY\(1\.5px\)/);
    expect(block).toMatch(/\.cu-tab\[data-state='on'\]::after \{[^}]*animation: cu-tab-draw/);
    expect(rules).toMatch(/:root:is\(\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\) \.cu-tab::after \{ animation: none; transition: none; \}/);
    expect(rules).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.cu-tab::after \{ animation: none; transition: none; \}/);
    expect(rules).not.toMatch(/\.cu-tabs \{ grid-auto-flow: row/);
    expect(block).not.toMatch(/:is\([^)]*::/);
  });
});
