import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrushTabBar, DOCK_MS, dockDotGone, dockInk, dockSlide, type BrushTab } from './dock';
import { INK_IN_MS } from './veil';

const css = fs.readFileSync(new URL('./dock.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const src = fs.readFileSync(new URL('./dock.tsx', import.meta.url), 'utf8');
const tabs: BrushTab[] = [
  { id: 'a', label: 'A', icon: 'tu', dot: true, dotLabel: 'việc' },
  { id: 'b', label: 'B', icon: 'thu', locked: true, lockReason: 'cấp 16' },
  { id: 'c', label: 'C', icon: 'thi', sub: 'Ải 3' },
];

describe('thanh dock đáp cú bấm', () => {
  it('mảng ngà trượt cùng nhịp đóa mực; kéo dài giữa đường có trần, về đúng chỗ', () => {
    expect(DOCK_MS).toBe(INK_IN_MS);
    const f = dockSlide(-240, 120);
    expect(f[0]?.transform).toBe('translateX(-240.0px) scale(1, 1)');
    expect(f[1]?.transform).toContain('scale(1.220, 0.94)');
    expect(f.at(-1)?.transform).toBe('translateX(0px) scale(1, 1)');
    expect(dockSlide(60, 120)[1]?.transform).toContain('scale(1.055, 0.94)');
    expect(dockSlide(0, 0)[1]?.transform).toContain('scale(1.000, 0.94)');
    for (const k of f) expect(Object.keys(k).filter((p) => p !== 'offset')).toEqual(['transform']);
  });

  it('ruột tab đổi sắc đúng lúc mảng ngà tới/rời: đầu và cuối luôn về sắc thật của trạng thái mới', () => {
    const v = (k: Keyframe | undefined): number => Number(/invert\(([\d.]+)\)/.exec(String(k?.filter))?.[1]);
    const to = dockInk(1, 0.2, 'to');
    const from = dockInk(0, 0.2, 'from');
    const mid = dockInk(0.5, 0.2, 'mid');
    expect([v(to[0]), v(to.at(-1))]).toEqual([1, 0]); // tab mới: chữ mực đảo thành ngà cho tới khi mảng ngà tới
    expect([v(from[0]), v(from.at(-1))]).toEqual([1, 0]); // tab cũ: chữ ngà đảo thành mực khi mảng ngà còn ở dưới
    expect([v(mid[0]), v(mid.at(-1))]).toEqual([0, 0]); // tab giữa đường: chỉ đảo lúc mảng ngà lướt qua
    expect(Math.max(...mid.map(v))).toBe(1);
    for (const f of [to, from, mid]) {
      expect(f.map((k) => k.offset)).toEqual([...f.map((k) => k.offset)].sort((x, y) => Number(x) - Number(y)));
      for (const k of f) expect(Object.keys(k)).toEqual(['offset', 'filter']);
    }
  });

  it('Chấm Báo chỉ tan ở tab vừa mở mà trước đó có chấm', () => {
    expect(dockDotGone('a,c', 'b', 'a')).toBe('a');
    expect(dockDotGone('a,c', 'b', 'd')).toBeNull();
    expect(dockDotGone('a', 'a', 'a')).toBeNull();
    expect(dockDotGone('', 'b', 'a')).toBeNull();
  });

  it('chưa đo (SSR): tab chọn tự vẽ nền, mảng ngà trang trí ẩn khỏi trình đọc và không nhận chuột', () => {
    const m = renderToStaticMarkup(<BrushTabBar tabs={tabs} value="c" onChange={() => undefined} label="nav" />);
    expect(m).toContain('<nav class="tm tm-tabbar"');
    expect(m).not.toContain('has-plate');
    expect(m.match(/class="tm-tab-plate[^"]*" aria-hidden="true"/g)).toHaveLength(2);
    expect(m).not.toContain('is-gone');
    expect(m).toContain('aria-label="việc"');
    expect(css).toMatch(/\.tm-tab-plate \{[^}]*pointer-events: none/);
    expect(css).toContain('.tm-tabbar.has-plate .tm-tab.is-sel { background: none; box-shadow: none; }');
    expect(css).toContain('var(--tm-img-tab_sel)');
  });

  it('chỉ transform/opacity/filter; màu chỉ token --u-tm-*; rê chuột chỉ ở thiết bị có chuột; có luật giảm chuyển động', () => {
    const frames = [...css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)].map((m) => m[1]!);
    expect(frames).toHaveLength(1);
    for (const f of frames) for (const p of f.matchAll(/^\s+([a-z-]+):/gm)) expect(['opacity', 'transform', 'filter']).toContain(p[1]);
    for (const m of css.matchAll(/transition: ([a-z-]+)/g)) expect(['transform', 'opacity', 'none']).toContain(m[1]);
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of body.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
    expect(body.indexOf('@media (hover: hover) and (pointer: fine)')).toBeLessThan(body.indexOf(':hover'));
    expect(css).toContain("[data-reduce-motion='true'] .tm-dot.is-gone");
    expect(css).toContain('prefers-reduced-motion: reduce');
    // Web Animations: chỉ các thuộc tính rẻ, và luôn sau cửa giảm chuyển động
    for (const m of src.matchAll(/\{ (?:offset: [\d.]+, )?([a-z]+): [`'\d]/g)) expect(['transform', 'opacity', 'filter']).toContain(m[1]);
    expect(src).toContain('inkMotionOff()');
    expect(src).not.toMatch(/setTimeout|setInterval/);
  });
});
