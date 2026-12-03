import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { INK_IN_MS, INK_OUT_MS, InkSwap, inkMotionOff, presenceGone } from './veil';

const css = fs.readFileSync(new URL('./veil.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const CLASSES = ['tm-ink-bloom', 'tm-ink-ebb', 'tm-ink-in', 'tm-ink-out', 'tm-ink-wash', 'tm-mist-rise', 'tm-mist-sink', 'tm-mist-veil', 'tm-mist-lift'];
/** Thân của luật viết riêng cho đúng một lớp (bỏ luật nhóm có dấu phẩy phía trước). */
const rule = (sel: string): string => [...css.matchAll(new RegExp(`(?<!,)\\n\\.${sel} \\{([^}]*)\\}`, 'g'))].map((m) => m[1]).join('\n');

describe('Vân Mực: chuyển cảnh dùng chung', () => {
  it('thời lượng ở mã khớp biến CSS, mọi animation trong 180–320 ms', () => {
    expect(css).toContain(`--tm-ink-in-ms: ${INK_IN_MS}ms`);
    expect(css).toContain(`--tm-ink-out-ms: ${INK_OUT_MS}ms`);
    for (const ms of [INK_IN_MS, INK_OUT_MS]) {
      expect(ms).toBeGreaterThanOrEqual(180);
      expect(ms).toBeLessThanOrEqual(320);
    }
    for (const m of css.matchAll(/animation:[^;]*?\b(\d+)ms/g)) expect(Number(m[1])).toBeLessThanOrEqual(320);
  });

  it('mọi lớp đều có trong luật giảm chuyển động (cờ app + hệ điều hành)', () => {
    const lists = [...css.matchAll(/:is\(([^)]*)\)/g)].map((m) => m[1]!.split(',').map((x) => x.trim().replace(/^\./, '')));
    expect(lists).toHaveLength(3);
    for (const l of lists) expect([...l].sort()).toEqual([...CLASSES].sort());
    expect(css).toContain("[data-reduce-motion='true']");
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('chỉ animate transform/opacity/filter/mask/background-size; màu chỉ từ token --u-tm-*', () => {
    const frames = [...css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)].map((m) => m[1]!);
    expect(frames.length).toBeGreaterThanOrEqual(8);
    const props = new Set(frames.flatMap((f) => [...f.matchAll(/^\s+(-?[a-z-]+):/gm)].map((m) => m[1]!.replace(/^-webkit-/, ''))));
    const ok = ['opacity', 'transform', 'filter', 'mask', 'mask-image', 'mask-size', 'mask-position', 'mask-repeat', 'mask-composite', 'background-size'];
    for (const p of props) expect(ok).toContain(p);
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of body.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
  });

  it('lớp "vào" không khóa thao tác và không giữ thuộc tính sau animation; lớp "ra" và lớp trang trí không nhận chuột', () => {
    for (const c of ['tm-ink-bloom', 'tm-ink-in', 'tm-mist-rise', 'tm-mist-veil']) {
      expect(rule(c)).not.toContain('pointer-events');
      expect(rule(c)).toContain('backwards');
      expect(rule(c)).not.toMatch(/forwards|both/);
    }
    for (const c of ['tm-ink-ebb', 'tm-mist-sink', 'tm-mist-lift', 'tm-ink-wash', 'tm-ink-ghost']) expect(rule(c)).toContain('pointer-events: none');
  });

  it('presenceGone: chỉ giữ lại khi ĐÓNG (về null); đổi sang giá trị khác hay giảm chuyển động thì không', () => {
    expect(presenceGone('forge', null, false)).toBe('forge');
    expect(presenceGone('forge', 'shop', false)).toBeNull();
    expect(presenceGone(null, 'shop', false)).toBeNull();
    expect(presenceGone('forge', null, true)).toBeNull();
  });

  it('không có DOM (SSR/test) thì coi như giảm chuyển động', () => {
    expect(inkMotionOff()).toBe(true);
  });

  it('InkSwap: lần dựng đầu ruột nổi lên từ sương, kèm vành mực trang trí aria-hidden', () => {
    const html = renderToStaticMarkup(
      <InkSwap k="a" className="idle-body">
        <p>ruột</p>
      </InkSwap>,
    );
    expect(html).toContain('<div class="idle-body tm-mist-rise"><p>ruột</p></div>');
    expect(html).toContain('<i class="tm-ink-wash" aria-hidden="true"></i>');
    expect(html).not.toContain('tm-ink-in');
  });

  it('InkSwap: khóa đổi thì ruột chuyển sang lớp mực loang', () => {
    expect(InkSwap.getDerivedStateFromProps({ k: 'b' }, { k0: 'a', moved: false })).toEqual({ moved: true });
    expect(InkSwap.getDerivedStateFromProps({ k: 'a' }, { k0: 'a', moved: false })).toBeNull();
    expect(InkSwap.getDerivedStateFromProps({ k: 'a' }, { k0: 'a', moved: true })).toBeNull();
  });
});
