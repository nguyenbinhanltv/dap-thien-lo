import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { type IdleApi, createLocalIdleApi } from './api';
import { demoState } from './demo';
import { RULE_MOVE_MS, SkillPick, SkillSeal, TacticsPanel, mistMove, sealGlyph, seekSeal } from './TacticsPanel';

// SSR không có `getServerSnapshot` cho `useSyncExternalStore` của `useIdleView`: đọc thẳng `api.view()`.
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), useIdleView: (a: IdleApi) => a.view() }));

const NOW = 1_700_000_000_000;
const base = createLocalIdleApi(() => NOW, demoState(NOW, 'far'));
const view = base.view();
const api: IdleApi = { ...base, view: () => view };

const css = fs.readFileSync(new URL('./cultivate.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** Phần CSS lệnh bài Pháp Lệnh (vòng #C16): từ chú thích "lệnh bài" tới `.cu-act`, cộng các luật giảm chuyển động / màn hẹp của nó. */
const block = css.slice(css.lastIndexOf('/*', css.indexOf('Pháp Lệnh = chồng')), css.indexOf('.cu-act {')).replace(/\/\*[\s\S]*?\*\//g, '');

describe('Pháp Lệnh "lệnh bài" (vòng #C16)', () => {
  it('mỗi khe là một lệnh bài có gáy số ưu tiên, ấn chiêu, nút ▲▼; tuyệt chiêu gáy kim không số', () => {
    const html = renderToStaticMarkup(<TacticsPanel api={api} />);
    const n = view.tactics.length;
    expect(n).toBeGreaterThan(1);
    for (let i = 0; i < n; i++) expect(html).toContain(`data-rule="${i}"`);
    expect(html).toContain('<i class="cu-rule-no">1</i>');
    expect(html).toContain(`<i class="cu-rule-no">${n}</i>`);
    if (view.ult) expect(html).toMatch(/cu-rule-ult[^>]*><i class="cu-rule-no" aria-hidden="true"><\/i>/);
    // đầu / cuối bảng: ▲ của lệnh bài 1 và ▼ của lệnh bài cuối khóa (+ nút Lưu khi chưa đổi gì)
    expect(html.split('disabled=""').length - 1).toBe(3);
  });

  it('mistMove: lệnh bài bắt đầu lệch về chỗ cũ rồi trôi về 0 qua sương; lệnh bài vừa đẩy có vệt mực loang', () => {
    const calls: { kf: Keyframe[]; o: KeyframeAnimationOptions }[] = [];
    const el = { dataset: {} as DOMStringMap, offsetWidth: 0, animate: (kf: Keyframe[], o: KeyframeAnimationOptions) => (calls.push({ kf, o }), {}) } as unknown as HTMLElement;
    mistMove(el, -86, true);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.kf[0]!.transform).toContain('translateY(-86px)');
    expect(calls[0]!.kf.at(-1)!.transform).toBe('none');
    expect(calls[0]!.o.duration).toBe(RULE_MOVE_MS);
    expect(el.dataset.moved).toBe('down');
    const other = { dataset: {} as DOMStringMap, animate: (kf: Keyframe[]) => (calls.push({ kf, o: {} }), {}) } as unknown as HTMLElement;
    mistMove(other, 86, false);
    expect(String(calls[1]!.kf[0]!.filter)).toMatch(/blur\(2px\)/);
    expect(other.dataset.moved).toBeUndefined();
    mistMove(other, 0.4, false); // không lệch: không phát
    expect(calls).toHaveLength(2);
  });

  it('CSS: chỉ token --u-tm-*, không đỏ, có luật giảm chuyển động và màn hẹp', () => {
    expect(block.length).toBeGreaterThan(1500);
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    expect(block).not.toMatch(/--u-tm-bad|--u-tm-dot/);
    for (const v of block.match(/var\(--[a-z0-9_-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-|tm-mist-ease)/);
    // nút kit vẽ bằng ảnh: không đè nền / bóng của nút (chỉ drop-shadow trên vỏ `.tm-bw`)
    expect(block).not.toMatch(/\.tm-inkbtn[^{]*\{[^}]*(background|box-shadow)/);
    expect(css).toMatch(/\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\) \.cu-rule::after/);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.cu-rule::after/);
    expect(css).toMatch(/max-width: 700px[\s\S]*\.cu-rule \{ grid-template-columns/);
  });
});

describe('Ấn chiêu + hàng "Đổi chiêu" (vòng #C19)', () => {
  const skills = view.tactics.map((r) => r.skill);
  it('sealGlyph: chữ đầu tiếng đầu + tiếng cuối (một tiếng thì một chữ)', () => {
    expect(sealGlyph('Hoành Kiếm Phá Mạch')).toBe('HM');
    expect(sealGlyph('Kiếm Khí Trảm')).toBe('KT');
    expect(sealGlyph('  Ấn  ')).toBe('Ấ');
    expect(sealGlyph('')).toBe('');
  });

  it('seekSeal: ←↑ lùi, →↓ tiến (vòng quanh), Home/End, phím khác bỏ qua', () => {
    expect(seekSeal('ArrowRight', 0, 3)).toBe(1);
    expect(seekSeal('ArrowDown', 2, 3)).toBe(0);
    expect(seekSeal('ArrowLeft', 0, 3)).toBe(2);
    expect(seekSeal('ArrowUp', 1, 3)).toBe(0);
    expect(seekSeal('Home', 2, 3)).toBe(0);
    expect(seekSeal('End', 0, 3)).toBe(2);
    expect(seekSeal('Enter', 0, 3)).toBeNull();
    expect(seekSeal('ArrowRight', 0, 0)).toBeNull();
  });

  it('ấn chiêu luôn có chữ (không vòng rỗng khi tranh chưa tải); lệnh bài dùng ấn chiêu', () => {
    const html = renderToStaticMarkup(<SkillSeal skill={skills[0]!} size={34} />);
    expect(html).toContain('class="cu-seal"');
    expect(html).toMatch(/class="cu-seal-ch" data-n="2"[^>]*><i>.<\/i><i>.<\/i>/);
    expect(html).toContain('aria-hidden="true"');
    expect(renderToStaticMarkup(<TacticsPanel api={api} />).split('class="cu-seal"').length - 1).toBe(view.tactics.length + (view.ult ? 1 : 0));
  });

  it('hàng chọn: listbox có tên, mỗi ấn là option có tên chiêu, chỉ ấn đang dùng nhận Tab, tên chiêu đang dùng hiện cạnh dải', () => {
    const html = renderToStaticMarkup(<SkillPick id="p" options={skills} current={skills[1]!} leaving={false} onPick={() => {}} onClose={() => {}} />);
    expect(html).toMatch(/role="listbox" aria-label="[^"]+" aria-orientation="horizontal"/);
    expect(html.split('role="option"').length - 1).toBe(skills.length);
    expect(html.split('aria-selected="true"').length - 1).toBe(1);
    expect(html.split('tabindex="0"').length - 1).toBe(1);
    expect(html).toMatch(/aria-selected="true" aria-label="[^"]+"[^>]*tabindex="0"/);
    expect(html).toContain('class="cu-pick tm-mist-rise"');
    expect(html).toMatch(/class="cu-pick-name" data-cur="true" aria-hidden="true">/);
    const out = renderToStaticMarkup(<SkillPick id="p" options={skills} current={skills[1]!} leaving onPick={() => {}} onClose={() => {}} />);
    expect(out).toContain('class="cu-pick tm-mist-sink"');
    expect(out).toContain('inert=""');
  });

  it('CSS: ô chạm ấn ≥ 44 px, nét cọ dưới ấn đang dùng, rê/nhấn có sức nặng, giảm chuyển động tắt hết', () => {
    expect(block).toMatch(/\.cu-pick-seal \{[^}]*width: 44px;[^}]*height: 50px;/);
    expect(block).toMatch(/\.cu-pick-seal\[aria-selected='true'\]::after \{[^}]*--u-tm-gold/);
    expect(block).toMatch(/\.cu-pick-seal:is\(:hover, :focus-visible\) > \.cu-seal \{[^}]*transform: translateY\(-3px\)/);
    expect(block).toMatch(/\.cu-pick-seal:active > \.cu-seal \{[^}]*scale\(0\.9\)/);
    expect(block).toMatch(/\.cu-seal:has\(\.tm-art__img\) > \.cu-seal-ch \{ opacity: 0; \}/);
    // giả phần tử không được nằm trong :is() (trình duyệt bỏ qua), nên `.cu-pick-seal::after` là bộ chọn riêng (vòng #C26)
    expect(css).toMatch(/\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\) :is\(\.cu-pick-seal, \.cu-pick-name[^{]*,\s*:root:is\(\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\) \.cu-pick-seal::after \{ animation: none/);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*:is\(\.cu-pick-seal, \.cu-pick-name[^{]*,\s*:root:not[^{]*\.cu-pick-seal::after \{ animation: none/);
    expect(css).not.toMatch(/:is\([^)]*::after/);
  });
});
