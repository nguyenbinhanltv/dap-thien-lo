import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IDLE_GEAR_SLOTS } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { CodexGrid, codexGroups } from './CodexGrid';
import { bpShort } from './common';
import { demoState } from './demo';
import { codexEntries, forgeSlots } from './forge';

const NOW = 1_700_000_000_000;
const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('./codex.css'));
const view = (kind: 'new' | 'mid' | 'far') => createLocalIdleApi(() => NOW, demoState(NOW, kind)).view();

describe('Đồ Phổ Lục: lưới nhóm theo ô (vòng #C30)', () => {
  it('tên ngắn bỏ chữ "Đồ Phổ" như tên khí cụ; id lạ giữ nguyên', () => {
    expect(bpShort('dp_weapon_r0')).toBe('Pháp Kiếm Thanh Mạch');
    expect(bpShort('nope')).toBe('nope');
  });

  it('nhóm giữ thứ tự ô và mọi mục, mỗi ô một nhóm', () => {
    const e = codexEntries(view('mid'));
    const g = codexGroups(e);
    expect(g.flatMap((x) => x.list)).toEqual(e);
    const order: readonly string[] = IDLE_GEAR_SLOTS;
    expect(g.map((x) => x.slot)).toEqual(order.filter((s) => g.some((x) => x.slot === s)));
    expect(new Set(g.map((x) => x.slot)).size).toBe(g.length);
  });

  it('thẻ: đã mở / chưa mở khóa (ổ khóa + điều kiện mảnh), ấn khắc tên ô khi tranh chưa tải, Đồ Phổ đang dùng có aria-current + nhãn', () => {
    const v = view('mid');
    const e = codexEntries(v);
    const cur = forgeSlots(v).find((s) => s.bp)!.bp!.id;
    const html = renderToStaticMarkup(<CodexGrid entries={e} curId={cur} />);
    expect(html).not.toContain('Đồ Phổ Pháp Kiếm');
    expect(html.match(/class="dpl-card"/g)).toHaveLength(e.length);
    expect(html.match(/<h5 class="dpl-h"/g)).toHaveLength(codexGroups(e).length);
    expect(html).toMatch(/<h5 class="dpl-h" id="dpl-h-weapon"><span class="dpl-h-t">Pháp kiếm<\/span><span class="dpl-h-n">\d+\/\d+<\/span><\/h5>/);
    expect(html).toMatch(new RegExp(`<li class="dpl-card" data-state="have" data-cur="" aria-current="true" data-testid="idle-codex-${cur}"`));
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html).toContain('<span class="dpl-cur">Đang luyện</span>');
    expect(html).toMatch(/<span class="gear-icon"[^>]*aria-hidden="true"><span class="gear-icon__seal">Pháp kiếm<\/span><\/span>/);
    const locked = e.find((x) => !x.unlocked);
    expect(locked).toBeDefined();
    expect(html).toMatch(new RegExp(`data-state="locked" data-testid="idle-codex-${locked!.bp.id}"[^>]*>.*?<span class="dpl-lock" aria-hidden="true">.*?chưa mở khóa.*?mảnh ${locked!.progress.have} / ${locked!.progress.need}`));
  });

  it('CSS: chỉ token, không hex/đỏ, rê chỉ ở thiết bị có chuột, sương nối đuôi có trần, giảm chuyển động, không phần tử giả trong :is()', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\brgba?\(|\bhsla?\(/);
    expect(css).not.toMatch(/--u-q\d|--u-tm-(dot|bad|root-hoa)|!important/);
    for (const m of css.matchAll(/var\((--[\w-]+)/g)) expect(m[1]).toMatch(/^--(u-tm-|u-font-|u-num|tm-mist-ease|dpl-)/);
    expect(css).toMatch(/@media \(hover: hover\) \{\n {2}\.dpl-card:hover/);
    expect(css).toContain('calc(var(--dpl-i, 0) * 35ms)');
    expect(read('./CodexGrid.tsx')).toContain('STAGGER_CAP = 14');
    expect(css).toMatch(/:root:is\(\[data-reduce-motion='true'\], \[data-reduce-motion='1'\]\) :is\(\.dpl-card, \.dpl-seat > \.gear-icon\) \{ animation: none; transition: none; transform: none; \}/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.dpl-cur \{ animation: none; \}/);
    for (const m of css.matchAll(/:is\(([^)]*)\)/g)) expect(m[1]).not.toContain('::');
  });
});
