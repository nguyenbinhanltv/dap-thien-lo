import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { t } from '@dtl/content';
import { DV_MODULES, DvShell, moduleSoon } from '../../../game/dienvo/modules';
import { buildLibrary } from '../../../game/dienvo/library';
import { ModuleBar } from './ModuleBar';
import { Library } from './Library';
import { TimelineDock, minorTicks, rulerTicks, timecode } from './TimelineDock';
import { InkBamboo, InkMountains, eventIco } from './Deco';
import { Transport } from '../../../game/dienvo/transport';
import type { DienVoCtx } from '../../../game/dienvo/mount';

const css = fs.readFileSync(new URL('./shell.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('vỏ Diễn Võ (DV2-0a)', () => {
  it('thanh mô-đun hiện đủ sáu mô-đun, mô-đun chưa có cả Thư viện lẫn Thanh tra mang dấu "sắp có" (không ẩn)', () => {
    const sh = new DvShell(mem(), true);
    const html = renderToStaticMarkup(<ModuleBar shell={sh} actionMode={false} />);
    for (const m of DV_MODULES) expect(html).toContain(`data-testid="dienvo-mod-${m}"`);
    expect(DV_MODULES.filter(moduleSoon)).toEqual([]);
    // Kiểm có Thanh tra riêng từ DV2-6a (Kiểm hàng loạt): không mô-đun nào còn dấu "sắp có"
    expect(html.split(`<small>${t('dienvo.mod.soon')}</small>`).length - 1).toBe(0);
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
  it('Thư viện có cây ở mô-đun có dữ liệu, Kiểm còn "sắp có"', () => {
    const lib = buildLibrary();
    const html = renderToStaticMarkup(<Library mod="skill" lib={lib} pick={() => {}} />);
    expect(html).toContain('data-testid="dienvo-lib-search"');
    expect(html).toContain('data-testid="dienvo-lib-tree"');
    expect(html).toContain('data-testid="dienvo-lib-item"');
    expect(renderToStaticMarkup(<Library mod="check" lib={lib} pick={() => {}} />)).toContain('data-testid="dienvo-lib-soon"');
  });
  it('Thư viện Nhân vật: cây ba cấp, mặc định chỉ mở nút Kiếm tu nam (clip cấp 3 có độ dài), Lâm Thồn gập', () => {
    const html = renderToStaticMarkup(<Library mod="char" lib={buildLibrary()} pick={() => {}} />);
    expect(html).toMatch(/aria-expanded="true" aria-level="1"[^>]*data-testid="dienvo-lib-g-char:kiem_tu"/);
    expect(html).toMatch(/aria-expanded="false" aria-level="1"[^>]*data-testid="dienvo-lib-g-char:tuyet_thuc"/);
    expect(html).toContain('aria-level="3"');
    expect(html).toContain('data-sub="true"');
    expect(html).toContain('class="dv-lib-meta"');
  });
  it('Thanh thời gian (DV2-0c): Transport đủ nút + đồng hồ; Chơi tay thu còn hàng Transport; chưa soi gì thì hiện gợi ý', () => {
    const eng = { timeScale: 1, stepLeft: 0 } as unknown as ConstructorParameters<typeof Transport>[0];
    const time = new Transport(eng, null);
    const ctx = (act: boolean) => ({ time, act: act ? {} : null, viewer: null }) as unknown as DienVoCtx;
    const html = renderToStaticMarkup(<TimelineDock ctx={ctx(false)} />);
    for (const id of ['play', 'step', 'rate', 'clock', 'empty']) expect(html).toContain(`data-testid="dienvo-tl-${id}"`);
    expect(html).toContain('data-clock="0.0000"');
    const act = renderToStaticMarkup(<TimelineDock ctx={ctx(true)} />);
    expect(act).toContain('data-compact="true"');
    expect(act).not.toContain('dienvo-tl-empty');
  });
  it('vạch thước theo độ dài trục', () => {
    expect(rulerTicks(1)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
    expect(rulerTicks(2)).toEqual([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
    expect(rulerTicks(10).length).toBe(11);
  });
  it('CSS: ô sân không chặn chuột, chỉ token --u-tm-* (+ ảnh giấy của kit), chữ ≥ 12 px, bo góc chỉ qua --dv-r*', () => {
    expect(css).toMatch(/\.dienvo \{[^}]*pointer-events: none/);
    expect(css).toMatch(/\.dv-stage \{[^}]*pointer-events: none/);
    for (const v of css.match(/var\(--[a-z0-9_-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|dv-|tm-img-)/);
    // ảnh giấy của kit luôn có dự phòng (thiếu biến thì cả nền không được thành trong suốt)
    expect(css).toContain('var(--tm-img-tex_paper, none)');
    for (const px of css.match(/font-size: (\d+)px/g) ?? []) expect(Number(px.replace(/\D/g, ''))).toBeGreaterThanOrEqual(12);
    for (const r of css.match(/border-radius:\s*[^;]+/g) ?? []) expect(r).toMatch(/border-radius:\s*(var\(--dv-r(-s|-pill)?\)|0)$/);
  });
  it('DV2-V: mã thời gian, vạch nhỏ của thước, icon loại sự kiện', () => {
    expect(timecode(2.4)).toBe('00:02,400');
    expect(timecode(66)).toBe('01:06,000');
    expect(minorTicks(1)).toHaveLength(40);
    expect(minorTicks(1)).not.toContain(0.1);
    expect(eventIco('particles')).toBe('dots');
    expect(eventIco('soundAt')).toBe('sound');
    expect(eventIco('lạ')).toBe('film');
  });
  it('DV2-V: tranh mực thủ tục vẽ giống hệt nhau mỗi lần (hạt giống cố định), chỉ currentColor', () => {
    const a = renderToStaticMarkup(<InkMountains seed={3} />);
    expect(renderToStaticMarkup(<InkMountains seed={3} />).replace(/id="[^"]+"|url\(#[^)]+\)/g, '')).toBe(a.replace(/id="[^"]+"|url\(#[^)]+\)/g, ''));
    const b = renderToStaticMarkup(<InkBamboo />);
    expect(b).toContain('aria-hidden="true"');
    expect((a + b).replace(/id="[^"]+"|url\(#[^)]+\)/g, '')).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i);
  });
  it('DV2-V: thanh trên có cụm Cảnh/Bộ chỉnh/Mở/Lưu/Chạy khi có ctx; Bộ chỉnh liệt kê bộ đã lưu, chưa có thì mờ', () => {
    const sh = new DvShell(mem(), true);
    const lib = buildLibrary();
    const presets = (names: string[]) => ({ list: () => names.map((name) => ({ name })), on: () => () => undefined });
    const ctx = { lib, scene: {}, field: {}, viewer: null, presets: presets([]) } as unknown as DienVoCtx;
    const html = renderToStaticMarkup(<ModuleBar shell={sh} actionMode={false} ctx={ctx} />);
    for (const id of ['bar-tools', 'bar-preset', 'bar-open', 'bar-save', 'bar-run']) expect(html).toContain(`data-testid="dienvo-${id}"`);
    expect(html).toMatch(/<select disabled=""[^>]*data-testid="dienvo-bar-preset"/);
    const html2 = renderToStaticMarkup(<ModuleBar shell={sh} actionMode={false} ctx={{ ...ctx, presets: presets(['nhanh']) } as unknown as DienVoCtx} />);
    expect(html2).not.toMatch(/<select disabled=""[^>]*data-testid="dienvo-bar-preset"/);
    expect(html2).toContain('<option value="nhanh">nhanh</option>');
  });
});
