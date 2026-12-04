import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IDLE_GEAR_SLOTS, type GearItem } from '@dtl/shared';
import { ItemCard, gearName, mainStatOf } from './BuildScreen';
import { GearCards, freshSlots, resetGearSeen } from './GearCards';
import { demoState } from './demo';

const NOW = 1_700_000_000_000;
const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('./gear.css'));
const mid = demoState(NOW, 'mid');

describe('Trang bị: thẻ khí cụ (vòng #C29)', () => {
  it('tên khí cụ lấy từ tên Đồ Phổ (bỏ chữ "Đồ Phổ"), chỉ số chính theo ô', () => {
    expect(gearName('weapon', 10)).toBe('Pháp Kiếm Thanh Mạch');
    expect(gearName('nope', 10)).toBe('nope');
    expect(mainStatOf('weapon')).toBe('atk');
  });

  it('ItemCard: tầng chữ tên ô → tên thư pháp → phẩm chất · cấp Đồ Phổ → chỉ số chính đậm → phụ; ấn khí giai có nhãn, không còn "ilvl"', () => {
    const it0: GearItem = { slot: 'robe', q: 2, ilvl: 11, bp: 2, plus: 3 };
    const html = renderToStaticMarkup(<ItemCard slot="robe" it={it0} level={12} />);
    expect(html).not.toMatch(/ilvl/i);
    expect(html).toContain('<span class="idle-item-lv" role="img" aria-label="Khí giai 11" title="Khí giai 11">11</span>');
    expect(html).toMatch(/<b class="idle-item-name">Đạo Bào Thanh Mạch<em> \+3<\/em><\/b>/);
    expect(html).toContain('Huyền phẩm · Đồ Phổ cấp 2');
    expect(html).toMatch(/<span class="idle-item-main">Phòng thủ <b>[\d.,k]+<\/b><\/span>/);
    expect(html).toMatch(/<small class="idle-item-sub">Sinh lực [\d.,k]+<\/small>/);
    const order = ['idle-item-slot', 'idle-item-name', 'idle-item-q', 'idle-item-main', 'idle-item-sub'].map((c) => html.indexOf(c));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // tranh Đồ Phổ chưa tải: ấn mực khắc tên ô (trang trí, aria-hidden ở vỏ icon)
    expect(html).toMatch(/<span class="gear-icon" data-q="2"[^>]*aria-hidden="true"><span class="gear-icon__seal">Đạo bào<\/span><\/span>/);
  });

  it('lưới 8 ô giữ testid; ô trống = ấn mực khô khắc tên ô + "Còn trống"; mở tab không đóng ấn', () => {
    const html = renderToStaticMarkup(<GearCards items={mid.items} level={mid.level} />);
    for (const k of IDLE_GEAR_SLOTS) expect(html).toContain(`data-testid="idle-slot-${k}"`);
    expect(html.match(/class="cu-kc"/g)).toHaveLength(IDLE_GEAR_SLOTS.length);
    expect(html).not.toContain('data-stamp');
    const { ring: _ring, ...rest } = mid.items;
    const empty = renderToStaticMarkup(<GearCards items={rest} level={mid.level} />);
    expect(empty).toMatch(/<article class="cu-kc" data-state="empty" data-testid="idle-slot-ring"[^>]*><span class="idle-item cu-kc-empty"><span class="idle-item-seat"><span class="gear-icon"[^>]*aria-hidden="true"><span class="gear-icon__seal">Giới chỉ<\/span><\/span><\/span><span class="idle-item-txt"><small class="idle-item-slot">Giới chỉ<\/small><b class="idle-item-name">Còn trống<\/b>/);
  });

  it('ấn "Đã trang bị" chỉ cho ô vừa có món mới so với lần thấy trước (lần đầu chỉ ghi nhận; ô bị tháo không đóng ấn)', () => {
    resetGearSeen();
    const a: Record<string, GearItem | undefined> = { ...mid.items };
    expect([...freshSlots(a)]).toEqual([]);
    expect([...freshSlots({ ...a })]).toEqual([]);
    const b: Record<string, GearItem | undefined> = { ...a, weapon: { ...a.weapon!, q: 4 }, boots: { ...a.boots!, plus: 1 } };
    expect([...freshSlots(b)].sort()).toEqual(['boots', 'weapon']);
    const { ring: _r, ...c } = b;
    expect([...freshSlots(c)]).toEqual([]);
    expect([...freshSlots(b)]).toEqual(['ring']);
    resetGearSeen();
  });

  it('CSS: chỉ token (phẩm chất chỉ ở mép thẻ), không đỏ/hex, nhấn lún, giảm chuyển động, không phần tử giả trong :is()', () => {
    for (const v of css.match(/var\(--[a-z0-9-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-thuphap|tm-mist-ease|kc-|u-q[0-5]$)/);
    for (const m of css.match(/[^\n]*var\(--u-q[0-5]\)[^\n]*/g) ?? []) expect(m).toMatch(/^\.cu-kc\[data-q='[0-5]'\] \{ --kc-q: var\(--u-q[0-5]\); \}$/);
    expect(css).not.toMatch(/u-tm-(bad|dot|root-hoa)|#[0-9a-f]{3}|rgba?\(/i);
    expect(css).toMatch(/\.cu-kc:active \{ transform: translateY\(1px\)/);
    expect(css).toMatch(/@media \(hover: hover\) \{[\s\S]*\.cu-kc:hover/);
    expect(css).toContain(":root:is([data-reduce-motion='true'], [data-reduce-motion='1']) .cu-kc-stamp::after { animation: none; }");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.cu-kc::before \{ animation: none; transition: none; \}/);
    expect(css).not.toMatch(/:is\([^)]*::/);
    expect(strip(read('./idle.css'))).not.toMatch(/\.idle-item\[data-q='[0-5]'\] b \{/); // màu phẩm chất không còn tô chỉ số đậm
  });
});
