import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createLocalIdleApi, type IdleApi } from './api';
import { demoState } from './demo';
import { ForgeScreen } from './ForgeScreen';

// render tĩnh (react-dom/server) không có getServerSnapshot: đọc thẳng trạng thái của API cục bộ
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), useIdleView: (api: IdleApi) => api.view() }));

const NOW = 1_700_000_000_000;
const css = fs.readFileSync(new URL('./forge.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
/** Phần CSS mới của vòng #C23 (từ khối thẻ Đồ Phổ tới hết nút Luyện) + phần giảm chuyển động cuối tệp. */
const fresh = rules.slice(rules.indexOf('.forge-card {'), rules.indexOf('@media (max-width: 700px)')) + rules.slice(rules.lastIndexOf('@media (max-width: 700px)'));

describe('Luyện Bảo: lò luyện mực (vòng #C23)', () => {
  it('dải tỉ lệ phẩm chất: nhóm có nhãn, nét cọ ẩn khỏi trình đọc, chú thích chữ đọc được (tên + %)', () => {
    const api = createLocalIdleApi(() => NOW, demoState(NOW, 'mid'));
    const html = renderToStaticMarkup(<ForgeScreen api={api} />);
    expect(html).toMatch(/class="forge-odds" role="group" aria-label="Tỉ lệ phẩm chất"/);
    expect(html).toMatch(/class="forge-odds-bar" aria-hidden="true"/);
    expect(html).not.toMatch(/forge-odds[^"]*" role="img"/);
    const key = html.match(/<ul class="forge-odds-key">([\s\S]*?)<\/ul>/)?.[1] ?? '';
    expect(key).toMatch(/<li data-q="0"><i aria-hidden="true"><\/i>Phàm phẩm (<!-- -->)?<b>\d+%<\/b><\/li>/);
    expect((key.match(/<li /g) ?? []).length).toBeGreaterThanOrEqual(3);
    // nút Luyện / testid giữ nguyên
    expect(html).toContain('data-testid="idle-forge-go"');
  });

  it('CSS mới: chỉ token --u-tm-*, không bảng phẩm chất --u-q* trên dải, không đỏ/cam, không đè nền nút kit, có lún / giảm chuyển động', () => {
    for (const v of fresh.match(/var\(--[a-z0-9-]+/g) ?? []) {
      if (/var\(--u-q[1-5]-ink/.test(v)) continue; // tên món giữ màu phẩm chất chung
      expect(v).toMatch(/^var\(--(u-tm-|u-font-|tm-|fr-)/);
    }
    const strip = fresh.slice(fresh.indexOf('.forge-odds {'), fresh.indexOf('@keyframes forge-odds-draw'));
    expect(strip).not.toMatch(/--u-q/);
    expect(fresh).not.toMatch(/u-tm-(bad|dot|root-hoa)|#[0-9a-f]{3}|rgba?\(/i);
    expect(fresh).not.toMatch(/\.tm-brush[^{]*\{[^}]*background/);
    expect(fresh).toMatch(/\.forge-go \.tm-bw:has\(> :active[^{]*\{[^}]*translateY\(2px\)/);
    expect(fresh).toMatch(/\.forge-made-i \{[^}]*animation: forge-stamp/);
    expect(fresh).toMatch(/:root:is\(\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\) :is\(\.forge-odds-bar, \.forge-result, \.forge-made-i, \.forge-dlc, \.forge-made-seal\) \{ animation: none; \}/);
    expect(fresh).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.forge-made-seal::after/);
    expect(rules).not.toMatch(/:is\([^)]*::/);
  });
});
