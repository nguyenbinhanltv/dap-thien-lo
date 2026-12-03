import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrushToggle, SEAT_MS, TOG_BLOOM_DELAY_MS, TOG_MS, seatDelta, seatSlide, togInk, togSettle, togSink, togWash } from './side';
import { INK_IN_MS } from './veil';

const css = fs.readFileSync(new URL('./side.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const src = fs.readFileSync(new URL('./side.tsx', import.meta.url), 'utf8');
const foot = fs.readFileSync(new URL('./foot.tsx', import.meta.url), 'utf8');
const keys = (f: Keyframe[]): string[] => [...new Set(f.flatMap((k) => Object.keys(k)))].filter((p) => p !== 'offset' && p !== 'easing').sort();

describe('cụm nút đáp lại: trượt dồn chỗ', () => {
  it('cùng nhịp + đường cong với toast dồn chỗ (foot.tsx); khung trượt từ chỗ cũ về 0', () => {
    expect(SEAT_MS).toBe(INK_IN_MS);
    expect(foot).toContain('INK_IN_MS, MIST_EASE);');
    expect(src).toContain('seatSlide(dy), SEAT_MS, MIST_EASE');
    expect(seatSlide(46)).toEqual([{ transform: 'translateY(46.0px)' }, { transform: 'translateY(0px)' }]);
    expect(keys(seatSlide(-40))).toEqual(['transform']);
  });

  it('seatDelta: dưới 1 px thì thôi; đang trượt dở thì đi tiếp từ chỗ đang đứng', () => {
    expect(seatDelta(649, 603)).toBe(46);
    expect(seatDelta(603, 649)).toBe(-46);
    expect(seatDelta(603, 603.4, 12)).toBe(0);
    expect(seatDelta(603, 649, 20)).toBe(-26); // đang trượt lên dở (còn lệch +20) thì quay đầu từ đó
  });

  it('theo cây DOM của khối neo, không hẹn giờ; panel nổi đứng ngoài; đổi cỡ cửa sổ không trượt; sau cửa giảm chuyển động', () => {
    expect(src).toContain('new MutationObserver(check)');
    expect(src).toContain('!c.matches(skip)');
    expect(src).toContain("window.addEventListener('resize', onResize)");
    expect(src).toContain('inkMotionOff() ? []');
    expect(src).not.toMatch(/setTimeout|setInterval|requestAnimationFrame|useState|useEffect\(/);
  });
});

describe('cụm nút đáp lại: nút cọ bật/tắt', () => {
  it('lớp trạng thái cũ rút hết và tan hẳn; chỉ mask-size + opacity; một nhịp đóa mực', () => {
    const w = togWash();
    expect(keys(w)).toEqual(['maskSize', 'opacity']);
    expect(w[0]?.maskSize).toBe('calc(100% + 14px) 100%');
    expect(css).toContain('--tm-tog-soft: 14px');
    expect(w.at(-1)).toEqual({ opacity: 0, maskSize: 'calc(0% + 0px) 100%' });
    expect(TOG_MS).toBe(INK_IN_MS);
    expect(TOG_BLOOM_DELAY_MS).toBeGreaterThan(0);
    expect(TOG_BLOOM_DELAY_MS).toBeLessThan(TOG_MS);
  });

  it('chữ đảo sắc quanh giữa đường rồi về nguyên; nút nhún / chìm đều về chỗ, lúc tắt không mờ đi', () => {
    const i = togInk();
    expect(keys(i)).toEqual(['filter']);
    expect(i[0]?.filter).toBe('grayscale(1) invert(1)');
    expect(i.at(-1)?.filter).toBe('grayscale(0) invert(0)');
    expect(Number(i[1]?.offset)).toBeGreaterThan(0.2);
    expect(Number(i[2]?.offset)).toBeLessThan(0.5); // vệt loang đi nhanh ở đầu đường: qua giữa nút trước nửa thời lượng
    expect(Number(i[2]?.offset)).toBeGreaterThan(Number(i[1]?.offset));
    for (const f of [togSettle(), togSink()]) {
      expect(keys(f)).toEqual(['transform']);
      expect(f[0]?.transform).toBe('translateY(0px) scale(1)');
      expect(f.at(-1)?.transform).toBe('translateY(0px) scale(1)');
    }
  });

  it('SSR: aria-pressed, hình như BrushButton selected, lớp trang trí ẩn; lớp loang mang hình trạng thái CŨ', () => {
    const on = renderToStaticMarkup(<BrushToggle on data-testid="x">A</BrushToggle>);
    expect(on).toContain('<span class="tm-bw tm-bw-s tm-tog"><i class="tm-ore-bloom" aria-hidden="true"></i>');
    expect(on).toContain('<button type="button" data-testid="x" class="tm tm-brush tm-brush-ink is-sel" aria-pressed="true">');
    expect(on).toContain('<i class="tm-tog-wash" data-was="off" aria-hidden="true"></i><span class="tm-brush-t">A</span>');
    const off = renderToStaticMarkup(<BrushToggle on={false}>A</BrushToggle>);
    expect(off).toContain('class="tm tm-brush tm-brush-ink" aria-pressed="false"');
    expect(off).toContain('data-was="on"');
  });

  it('dùng lại cơ chế có sẵn: quầng kim của thanh Khoáng, cú chìm của hàng trên, play/busy; không keyframes riêng, không màu Chấm Báo', () => {
    expect(src).toContain("import { ORE_BLOOM_MS, masked, oreBloom } from './foot'");
    expect(src).toContain("import { INK_EASE, MIST_EASE, TOP_ROLL_MS, busy, play, topBump } from './topbar'");
    expect(css).not.toContain('@keyframes');
    expect(css).not.toContain('--u-tm-dot');
  });
});

describe('cụm nút đáp lại: luật chung', () => {
  it('chỉ transform/opacity/filter/mask; màu chỉ token --u-tm-*; rê chuột chỉ ở thiết bị có chuột; có luật giảm chuyển động; không đổi bố cục', () => {
    for (const m of css.matchAll(/transition: ([^;]+);/g)) for (const part of m[1]!.split(',')) expect(['transform', 'opacity', 'filter', 'none']).toContain(part.trim().split(' ')[0]);
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of body.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
    expect(body.indexOf('@media (hover: hover) and (pointer: fine)')).toBeLessThan(body.indexOf(':hover'));
    expect(css).toContain("[data-reduce-motion='true'] .tm-weighty");
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toMatch(/\.tm-tog-wash \{[^}]*pointer-events: none/);
    expect(body).not.toMatch(/\b(margin|padding|height|width|min-width|gap|font)[\w-]*:/);
    for (const m of src.matchAll(/\{ (?:offset: [\d.]+, )?([a-zA-Z]+): [`'\d]/g)) expect(['transform', 'opacity', 'filter', 'maskSize', 'offset']).toContain(m[1]);
  });
});
