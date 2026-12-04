import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createLocalIdleApi, type IdleApi } from './api';
import { demoState } from './demo';
import { ShopScreen } from './ShopScreen';

// render tĩnh (react-dom/server) không có getServerSnapshot: đọc thẳng trạng thái của API cục bộ
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), useIdleView: (api: IdleApi) => api.view() }));

const NOW = 1_700_000_000_000;
const css = fs.readFileSync(new URL('./shop.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
const mk = () => createLocalIdleApi(() => NOW, demoState(NOW, 'mid'));

describe('Bảo Các: sạp hàng giấy (vòng #C22)', () => {
  it('thẻ hàng: ấn giá có nhãn đọc được, nút Mua/Nhận, trạng thái open / short; testid giữ nguyên', () => {
    const api = mk();
    const html = renderToStaticMarkup(<ShopScreen api={api} />);
    for (const id of ['idle-shop', 'idle-shop-banner', 'idle-shop-claim', 'idle-shop-timer', 'idle-shop-exchange', 'idle-shop-d_ore_free', 'idle-buy-d_ore_free', 'idle-buy-d_ore_50']) expect(html).toContain(`data-testid="${id}"`);
    expect(html).toMatch(/class="shp-price"[^>]*role="img"[^>]*aria-label="450 Linh Thạch"/);
    expect(html).toMatch(/class="shp-price" data-free="true"[^>]*aria-label="Miễn phí"/);
    expect(html).toMatch(/data-state="open"[^>]*data-testid="idle-shop-d_ore_50"/);
    // save mid: 12 Đạo Bài, món 20 Đạo Bài → chưa đủ tiền (nút khóa, dòng nhắc)
    expect(html).toMatch(/data-state="short"[^>]*data-testid="idle-shop-d_ore_100"/);
    expect(html).toContain('class="shp-short">Chưa đủ tiền<');
    expect(html).toMatch(/data-testid="idle-buy-d_ore_100" class="[^"]*is-lock" aria-disabled="true"/);
    expect(html).toContain('>Mua<');
    expect(html).not.toContain('data-stamp');
    expect(html).toContain('--shp-i:2');
  });

  it('đã mua / đã nhận (mở trang khi đã có sẵn): ấn thay nút, không đóng ấn lại', () => {
    const api = mk();
    void api.shop!.buy('d_ore_free');
    void api.shop!.claimBanner();
    const html = renderToStaticMarkup(<ShopScreen api={api} />);
    expect(html).toMatch(/data-state="sold"[^>]*data-testid="idle-shop-d_ore_free"/);
    expect(html).toMatch(/<span class="shp-stamp" data-testid="idle-buy-d_ore_free">Đã mua<\/span>/);
    expect(html).toMatch(/data-state="sold"[^>]*data-testid="idle-shop-banner"/);
    expect(html).toMatch(/<span class="shp-stamp" data-testid="idle-shop-claim">Đã nhận<\/span>/);
    expect(html).not.toContain('data-stamp');
  });

  it('CSS: chỉ token --u-tm-* / --u-font-*, không đỏ, không đè nền nút kit, có lún / nhịp ấn / giảm chuyển động', () => {
    for (const v of rules.match(/var\(--[a-z0-9-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-|tm-|shp-)/);
    expect(rules).not.toMatch(/u-tm-(bad|dot|root-hoa)|#[0-9a-f]{3}|rgba?\(/i);
    expect(rules).not.toMatch(/\.tm-brush[^{]*\{[^}]*background/);
    expect(rules).toMatch(/\.shp \.tm-bw:has\(> :active[^{]*\{[^}]*translateY\(2px\)/);
    expect(rules).toMatch(/\.shp \.tm-bw:has\(> :is\(:hover, :focus-visible\)/);
    expect(rules).toMatch(/\[data-stamp\] \.shp-stamp \{[^}]*animation: shp-stamp/);
    expect(rules).toMatch(/\.shp-stamp \{[^}]*min-height: 34px/);
    expect(rules).toMatch(/:root:is\(\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\) :is\(\.shp-banner, \.shp-awning, \.shp-item, \.shp-ex, \.shp-stamp\) \{ animation: none; \}/);
    expect(rules).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.shp-stamp::after/);
    expect(rules).not.toMatch(/:is\([^)]*::/);
  });
});
