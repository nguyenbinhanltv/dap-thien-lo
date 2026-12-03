import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ORE_BLOOM_MS, ORE_READY_DELAY_MS, ORE_RISE_MS, ThanhKhoang, TmToasts, oreBloom, oreFill, oreRise, oreSize, oreTip, toastGone, toastRows } from './foot';
import { TOP_ROLL_MS } from './topbar';
import { INK_IN_MS } from './veil';

const css = fs.readFileSync(new URL('./foot.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tmCss = fs.readFileSync(new URL('./tm.css', import.meta.url), 'utf8');
const src = fs.readFileSync(new URL('./foot.tsx', import.meta.url), 'utf8');
const keys = (f: Keyframe[]): string[] => [...new Set(f.flatMap((k) => Object.keys(k)))].filter((p) => p !== 'offset' && p !== 'easing').sort();
const pct = (s: unknown): number => Number(/calc\((-?[\d.]+)%/.exec(String(s))?.[1]);
const tx = (s: unknown): number => Number(/translateX\((-?[\d.]+)%\)/.exec(String(s))?.[1]);

describe('chân trang sống: thanh Khoáng', () => {
  it('tỉ lệ lấp kẹp 0–1; mask-size cùng công thức với luật tĩnh (phần đặc + mép mềm)', () => {
    expect(oreFill(0, 50)).toBe(0);
    expect(oreFill(25, 50)).toBe(0.5);
    expect(oreFill(59, 50)).toBe(1);
    expect(oreFill(5, 0)).toBe(0);
    expect(oreFill(Number.NaN, 50)).toBe(0);
    expect(oreSize(0)).toBe('calc(0.00% + 0.00px) 100%');
    expect(oreSize(0.5)).toBe('calc(50.00% + 2.50px) 100%');
    expect(css).toContain('--tm-ore-soft: 5px');
    expect(css).toContain('mask-size: calc(var(--tm-ore-f, 0) * 100% + var(--tm-ore-f, 0) * var(--tm-ore-soft)) 100%');
  });

  it('nhận: nét cọ dâng quá tay rồi lắng về đúng mức; tiêu: rút một mạch; chỉ animate mask-size', () => {
    const up = oreRise('gain', 0.2, 0.6);
    expect(keys(up)).toEqual(['maskSize']);
    const p = up.map((k) => pct(k.maskSize));
    expect(p[0]).toBe(20);
    expect(p.at(-1)).toBe(60);
    expect(Math.max(...p)).toBeGreaterThan(60);
    expect(Math.max(...p)).toBeLessThanOrEqual(65); // quá tay tối đa 5% thanh
    expect(p[2]).toBeLessThan(60); // lắng: lùi nhẹ rồi về
    const down = oreRise('spend', 0.8, 0.3);
    expect(down.map((k) => pct(k.maskSize))).toEqual([80, 30]);
    // nhích một chút thì gần như không quá tay
    expect(Math.max(...oreRise('gain', 0.5, 0.51).map((k) => pct(k.maskSize)))).toBeLessThan(51.5);
  });

  it('giọt mực đầu nét: chạy cùng mốc với nét cọ, không vượt cuối thanh, đầu và cuối tắt hẳn', () => {
    const up = oreRise('gain', 0.1, 1);
    const tip = oreTip(0.1, 1);
    expect(keys(tip)).toEqual(['filter', 'opacity', 'transform']);
    expect([tip[0]?.opacity, tip.at(-1)?.opacity]).toEqual([0, 0]);
    expect(tx(tip[0]?.transform)).toBe(10);
    expect(tx(tip.at(-1)?.transform)).toBe(100);
    for (const k of tip) expect(tx(k.transform)).toBeLessThanOrEqual(100);
    expect(tip.slice(2).map((k) => k.offset)).toEqual(up.slice(1).map((k) => k.offset));
    const x = oreTip(0.2, 0.6).map((k) => tx(k.transform));
    expect(Math.max(...x)).toBeGreaterThan(60);
  });

  it('lúc vừa đủ: quầng kim nở ra rồi tan hẳn, lóe sau khi nét cọ dâng gần tới nơi; nhịp theo hàng trên cùng', () => {
    const b = oreBloom();
    expect(keys(b)).toEqual(['filter', 'opacity', 'transform']);
    expect([b[0]?.opacity, b.at(-1)?.opacity]).toEqual([0, 0]);
    expect(ORE_RISE_MS).toBe(TOP_ROLL_MS);
    expect(ORE_BLOOM_MS).toBe(INK_IN_MS * 3);
    expect(ORE_READY_DELAY_MS).toBeGreaterThan(ORE_RISE_MS * 0.4);
    expect(ORE_READY_DELAY_MS).toBeLessThan(ORE_RISE_MS);
    expect(src).toContain('full && !was.current.full');
  });

  it('SSR: thanh tiến trình cho trình đọc, mức ở biến CSS, lớp trang trí ẩn, Chấm Báo khi đủ, số ngả kim khi đủ', () => {
    const m = renderToStaticMarkup(<ThanhKhoang name="K" have={25} need={50} onClick={() => undefined} />);
    expect(m).toContain('role="progressbar" aria-label="K 25/50" aria-valuemin="0" aria-valuemax="50" aria-valuenow="25"');
    expect(m).toContain('style="--tm-ore-f:0.5000"');
    expect(m).toContain('<i class="tm-cur-glint" aria-hidden="true"><i></i></i>');
    expect(m).toContain('<em class="tm-ore-tip" aria-hidden="true"></em>');
    expect(m).toContain('<i class="tm-ore-bloom" aria-hidden="true"></i>');
    expect(m).toContain('<b class="tm-ore-v">25/50</b>');
    expect(m).toContain('<button type="button" class="tm tm-ore" title="K 25/50">');
    expect(m).not.toContain('tm-dot');
    expect(m).not.toContain('data-full');
    const full = renderToStaticMarkup(<ThanhKhoang name="K" have={59} need={50} ready readyLabel="đủ" />);
    expect(full).toContain('<div class="tm tm-ore" data-full="true">');
    expect(full).toContain('style="--tm-ore-f:1.0000"');
    expect(full).toContain('<i class="tm-dot" role="img" aria-label="đủ"></i>');
  });
});

describe('chân trang sống: toast', () => {
  const a = { key: 'a', text: 'A' };
  const b = { key: 'b', text: 'B' };
  const c = { key: 'c', text: 'C' };

  it('toastGone: cái bị gỡ ở lại chỗ cũ để chìm; hiện lại thì thôi rời; giảm chuyển động không giữ gì', () => {
    expect(toastGone([a, b, c], [a, c], [], false)).toEqual([{ key: 'b', text: 'B', at: 1 }]);
    expect(toastGone([a, c], [c], [{ key: 'b', text: 'B', at: 1 }], false)).toEqual([{ key: 'b', text: 'B', at: 1 }, { key: 'a', text: 'A', at: 0 }]);
    expect(toastGone([c], [c, b], [{ key: 'b', text: 'B', at: 1 }], false)).toEqual([]);
    expect(toastGone([a], [a, b], [], false)).toEqual([]);
    expect(toastGone([a, b], [], [], true)).toEqual([]);
  });

  it('toastRows: toast sống theo thứ tự, toast đang rời chen đúng chỗ cũ (không vượt cuối)', () => {
    expect(toastRows([a, c], [{ key: 'b', text: 'B', at: 1 }]).map((r) => r.key + (r.leaving ? '-' : ''))).toEqual(['a', 'b-', 'c']);
    expect(toastRows([], [{ key: 'b', text: 'B', at: 2 }, { key: 'a', text: 'A', at: 0 }]).map((r) => r.key + (r.leaving ? '-' : ''))).toEqual(['a-', 'b-']);
    expect(toastRows([a], [])).toEqual([{ key: 'a', text: 'A', leaving: false }]);
  });

  it('SSR: vùng aria-live, toast vào bằng lớp sương dùng chung; `off` và hết toast thì không còn phần tử nào', () => {
    const m = renderToStaticMarkup(<TmToasts items={[a, b]} onPick={() => undefined} />);
    expect(m).toContain('<div class="tm tm-toasts" role="status" aria-live="polite">');
    expect(m.match(/class="tm-toast tm-mist-rise"/g)).toHaveLength(2);
    expect(m).toContain('--tm-toast-i:1');
    expect(m).not.toContain('is-leaving');
    expect(renderToStaticMarkup(<TmToasts items={[]} onPick={() => undefined} />)).toContain('aria-live="polite"');
    expect(renderToStaticMarkup(<TmToasts items={[a]} onPick={() => undefined} off />)).toBe('');
  });

  it('một cơ chế: không còn animation toast riêng; ra bằng tm-mist-sink, gỡ khi animation xong (không hẹn giờ)', () => {
    expect(tmCss).not.toContain('tm-toast-in');
    expect(css).not.toContain('@keyframes');
    expect(src).toContain('tm-toast tm-mist-sink is-leaving');
    expect(src).toContain('onAnimationEnd');
    expect(src).not.toMatch(/setTimeout|setInterval|requestAnimationFrame/);
  });
});

describe('chân trang sống: luật chung', () => {
  it('chỉ transform/opacity/filter/mask; màu chỉ token --u-tm-*; rê chuột chỉ ở thiết bị có chuột; có luật giảm chuyển động; không đổi bố cục', () => {
    for (const m of css.matchAll(/transition: ([^;]+);/g)) for (const part of m[1]!.split(',')) expect(['transform', 'opacity', 'filter', 'none']).toContain(part.trim().split(' ')[0]);
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of body.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
    expect(body.indexOf('@media (hover: hover) and (pointer: fine)')).toBeLessThan(body.indexOf(':hover'));
    expect(css).toContain("[data-reduce-motion='true'] :is(button.tm-ore, .tm-toast):active");
    expect(css).toContain('prefers-reduced-motion: reduce');
    for (const c of ['tm-ore-tip', 'tm-ore-bloom']) expect(css).toMatch(new RegExp(`\\.${c} \\{[^}]*pointer-events: none`));
    // không khai báo cỡ/lề cho phần tử thật (lớp trang trí position: absolute dùng inset; riêng nét cọ kim dài hết thanh để mask lộ dần)
    expect(body.replace(/\.tm-ore-bar > i \{[^}]*\}/, '').replace(/\.tm-ore-tip::before \{[^}]*\}/, '')).not.toMatch(/\b(margin|padding|height|width|min-width|gap|font)[\w-]*:/);
    // Web Animations: chỉ thuộc tính rẻ, luôn sau cửa giảm chuyển động (useValuePulse / inkMotionOff)
    for (const m of src.matchAll(/\{ (?:offset: [\d.]+, )?([a-zA-Z]+): [`'\d]/g)) expect(['transform', 'opacity', 'filter', 'maskSize', 'offset']).toContain(m[1]);
    expect(src).toContain('useValuePulse');
    expect(src).toContain('inkMotionOff()');
    expect(src).not.toMatch(/useReducer|useEffect\(/);
  });
});
