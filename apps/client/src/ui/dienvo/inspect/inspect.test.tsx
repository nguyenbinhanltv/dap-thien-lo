import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { t } from '@dtl/content';
import { UndoStack } from '../../../game/dienvo/undo';
import { Probe, type FrameClock } from '../../../game/dienvo/probe';
import { KnobRow } from './controls';
import { KnobPanel } from './KnobPanel';
import { linePath, ProbePanel, yRange } from './ProbePanel';
import { NOTE_PREFIX, loadNote, saveNote } from './NotesPanel';
import { PALETTE, decimalsOf, fmtVal, hexOf, knobMatch, palOf, parseNum, scrubValue, snap, stepOf } from './num';
import { knobUndoCheck, nudge, probeCheck } from './selfCheck';
import { MODULE_PREFIX, demoKnobSource, editKnob, groupsFor, kindOf, memKnobSource, resetGroup, resetKnob } from './source';

const css = fs.readFileSync(new URL('./inspect.css', import.meta.url), 'utf8');

/** Nguồn giả (sổ núm DV2-1a chưa có trong main): đủ các tiền tố mô-đun. */
const fake = () =>
  memKnobSource({
    'anim.footPin': { plant: { v: 0.92, min: 0, max: 1, step: 0.01 }, release: { v: 0.1, min: 0, max: 1 } },
    'vfx.kiem': { glow: { v: 1.5, min: 0, max: 4, step: 0.05, unit: '×' }, tint: { v: 0xcff3ff, kind: 'color' }, on: { v: true } },
    'cam.follow': { dist: { v: 9, min: 4, max: 20, step: 0.5, unit: 'm' }, mode: { v: 'iso', options: ['iso', 'free'] } },
    'mon.boss': { scale: { v: [1, 1, 1], min: 0.1, max: 3, step: 0.1 } },
  });

describe('Thanh tra: phép tính điều khiển số', () => {
  it('bước mặc định theo khoảng, làm tròn theo bước, kẹp, định dạng', () => {
    expect(stepOf({ step: 0.05 })).toBe(0.05);
    expect(stepOf({ min: 0, max: 1 })).toBe(0.01);
    expect(stepOf({ min: 0, max: 400 })).toBe(1);
    expect(stepOf({})).toBe(0.01);
    expect(decimalsOf(0.05)).toBe(2);
    expect(decimalsOf(1)).toBe(0);
    expect(snap({ min: 0, max: 1, step: 0.05 }, 0.333)).toBe(0.35);
    expect(snap({ min: 0, max: 1, step: 0.05 }, 7)).toBe(1);
    expect(snap({ step: 0.1 }, 0.1 + 0.2)).toBe(0.3);
    expect(fmtVal({ step: 0.05 }, 1.5)).toBe('1.50');
    expect(parseNum('1,25')).toBe(1.25);
    expect(parseNum('abc')).toBeNull();
    expect(parseNum(' ')).toBeNull();
  });
  it('kéo nhãn: 4 px một bước, Shift = 1/10 bước, có kẹp', () => {
    const s = { min: 0, max: 10, step: 1 };
    expect(scrubValue(s, 5, 8, false)).toBe(7);
    expect(scrubValue(s, 5, -12, false)).toBe(2);
    expect(scrubValue(s, 5, 8, true)).toBe(5.2);
    expect(scrubValue(s, 5, 400, false)).toBe(10);
    expect(scrubValue(s, 5, 3, false)).toBe(5);
  });
  it('tìm núm không dấu theo nhãn/khóa/nhóm', () => {
    expect(knobMatch('', 'x', 'y', 'z')).toBe(true);
    expect(knobMatch('chan tru', 'Chân trụ', 'plant', 'anim.footPin')).toBe(true);
    expect(knobMatch('footpin plant', 'Chân trụ', 'plant', 'anim.footPin')).toBe(true);
    expect(knobMatch('glow', 'Chân trụ', 'plant', 'anim.footPin')).toBe(false);
  });
  it('màu chỉ từ bảng màu dự án (assets/palette.json)', () => {
    expect(PALETTE.length).toBe(32);
    expect(palOf(0xcff3ff)?.id).toBe('spirit_sword');
    expect(palOf(0x123456)).toBeNull();
    expect(hexOf(0xcff3ff)).toBe('#CFF3FF');
    expect(hexOf(0x0000ff)).toBe('#0000FF');
  });
});

describe('Thanh tra: nguồn núm + hoàn tác', () => {
  it('loại điều khiển suy từ giá trị gốc; lọc nhóm theo tiền tố mô-đun', () => {
    expect(kindOf({ v: 1 })).toBe('num');
    expect(kindOf({ v: true })).toBe('bool');
    expect(kindOf({ v: 'a' })).toBe('enum');
    expect(kindOf({ v: [0, 0, 0] })).toBe('vec3');
    expect(kindOf({ v: 0xffffff, kind: 'color' })).toBe('color');
    const src = fake();
    expect(groupsFor(src, 'char').map((g) => g.id)).toEqual(['anim.footPin']);
    expect(groupsFor(src, 'skill').map((g) => g.id)).toEqual(['vfx.kiem']);
    expect(groupsFor(src, 'monster').map((g) => g.id)).toEqual(['mon.boss']);
    expect(groupsFor(src, 'battle').map((g) => g.id)).toEqual(['cam.follow']);
    expect(groupsFor(src, 'item')).toEqual([]);
    expect(groupsFor(null, 'battle')).toEqual([]);
    expect(MODULE_PREFIX.battle).toEqual(['cam.', 'stage.']);
  });
  it('sửa qua editKnob: kẹp min/max, đã đổi, kéo liên tục = một bước, Ctrl+Z về gốc', () => {
    const src = fake();
    const u = new UndoStack({ now: () => 0 });
    for (const v of [0.8, 0.7, 0.6, -3]) editKnob(src, u, 'anim.footPin', 'plant', v);
    expect(src.get('anim.footPin', 'plant')).toBe(0);
    expect(src.isDirty('anim.footPin', 'plant')).toBe(true);
    expect(u.depth).toBe(1);
    u.undo();
    expect(src.get('anim.footPin', 'plant')).toBe(0.92);
    expect(src.isDirty('anim.footPin', 'plant')).toBe(false);
    u.redo();
    expect(src.get('anim.footPin', 'plant')).toBe(0);
  });
  it('đặt lại một núm và cả nhóm: mỗi lần một bước, hoàn tác trả giá trị đã chỉnh', () => {
    const src = fake();
    const u = new UndoStack({ now: () => 0 });
    editKnob(src, u, 'vfx.kiem', 'glow', 3);
    u.seal();
    editKnob(src, u, 'vfx.kiem', 'on', false);
    u.seal();
    resetKnob(src, u, 'vfx.kiem', 'glow');
    expect(src.get('vfx.kiem', 'glow')).toBe(1.5);
    u.undo();
    expect(src.get('vfx.kiem', 'glow')).toBe(3);
    const g = groupsFor(src, 'skill')[0]!;
    resetGroup(src, u, g);
    expect(src.isDirty('vfx.kiem', 'glow') || src.isDirty('vfx.kiem', 'on')).toBe(false);
    const depth = u.depth;
    u.undo();
    expect(u.depth).toBe(depth - 1);
    expect(src.get('vfx.kiem', 'glow')).toBe(3);
    expect(src.get('vfx.kiem', 'on')).toBe(false);
    // nhóm sạch: đặt lại không ghi bước
    src.reset('cam.follow');
    resetGroup(src, u, groupsFor(src, 'battle')[0]!);
    expect(u.depth).toBe(depth - 1);
  });
  it('vec3 kẹp từng thành phần; nudge cho mọi loại', () => {
    const src = fake();
    src.set('mon.boss', 'scale', [5, -1, 2]);
    expect(src.get('mon.boss', 'scale')).toEqual([3, 0.1, 2]);
    expect(nudge({ v: 1, min: 0, max: 1, step: 0.1 }, 1)).toBe(0.9);
    expect(nudge({ v: 0, min: 0, max: 1, step: 0.1 }, 0)).toBe(0.1);
    expect(nudge({ v: true }, true)).toBe(false);
    expect(nudge({ v: 'a', options: ['a', 'b'] }, 'b')).toBe('a');
    expect(nudge({ v: [0, 0, 0], step: 0.5 }, [0, 0, 0])).toEqual([0.5, 0, 0]);
  });
  it('bước Kiểm toàn bộ "Thanh tra": qua với nguồn mẫu; hỏng khi chấm đã đổi không hiện', async () => {
    const src = demoKnobSource();
    const u = new UndoStack({ now: () => 0 });
    const wait = async () => {};
    const ok = await knobUndoCheck({ src, undo: u, mod: 'battle', wait, dotShown: (g, k) => src.isDirty(g, k) });
    expect(ok).toEqual({ ok: true, why: [], knob: 'stage.mau/scale' });
    const bad = await knobUndoCheck({ src, undo: u, mod: 'battle', wait, dotShown: () => false });
    expect(bad.why).toEqual(['no-dot']);
    expect((await knobUndoCheck({ src, undo: u, mod: 'item', wait, dotShown: () => true })).why).toEqual(['no-knob']);
  });
  it('bước Kiểm toàn bộ: bộ đo có mẫu', async () => {
    let cb: ((t: number) => void) | null = null;
    let now = 0;
    const clock: FrameClock = { request: (f) => ((cb = f), 1), cancel: () => (cb = null), now: () => now };
    const p = new Probe(clock);
    p.channel('frame', (dt) => dt, 'ms');
    // kênh thưa không có số ở mô-đun này (như fx.l235 ngoài mô-đun Chiêu) không làm hỏng bước
    p.channel('fx.l250', () => NaN, '%', { sparse: true });
    const done = probeCheck(p, 50);
    for (let i = 0; i < 10 && cb; i++) {
      now += 16;
      const f: (t: number) => void = cb;
      cb = null;
      f(now);
    }
    expect(await done).toBe(true);
  });
});

describe('Thanh tra: điều khiển (render)', () => {
  const row = (spec: Parameters<typeof KnobRow>[0]['spec'], value: Parameters<typeof KnobRow>[0]['value'], dirty = false) =>
    renderToStaticMarkup(<KnobRow group="vfx.kiem" k="x" spec={spec} value={value} dirty={dirty} onEdit={() => {}} onCommit={() => {}} onReset={() => {}} />);
  it('số: thanh trượt + ô số + nhãn kéo được + đơn vị; chưa đổi thì không có chấm/đặt lại', () => {
    const h = row({ v: 1.5, min: 0, max: 4, step: 0.05, unit: '×' }, 1.5);
    expect(h).toContain('type="range"');
    expect(h).toContain('value="1.50"');
    expect(h).toContain('data-scrub="true"');
    expect(h).toContain('×');
    expect(h).toContain('data-dirty="false"');
    expect(h).not.toContain('dienvo-knob-dirty');
  });
  it('đã đổi: chấm kim + nút đặt lại; không có min/max thì không thanh trượt', () => {
    const h = row({ v: 2 }, 3, true);
    expect(h).toContain('data-testid="dienvo-knob-dirty"');
    expect(h).toContain('data-testid="dienvo-knob-reset"');
    expect(h).not.toContain('type="range"');
  });
  it('bật/tắt, danh sách, màu, vec3', () => {
    expect(row({ v: true }, true)).toContain('role="switch"');
    const e = row({ v: 'iso', options: ['iso', 'free'] }, 'free');
    expect(e).toContain('<select');
    expect(e).toContain('<option value="free" selected="">free</option>');
    const c = row({ v: 0xcff3ff, kind: 'color' }, 0xcff3ff);
    expect(c).toContain('spirit_sword');
    expect(row({ v: 0x123456, kind: 'color' }, 0x123456)).toContain(t('dienvo.inspect.color_off'));
    const v = row({ v: [1, 2, 3], step: 0.1 }, [1, 2, 3]);
    expect(v.match(/data-testid="dienvo-knob-num"/g)?.length).toBe(3);
  });
  it('mục Núm: nhóm của mô-đun + ô tìm; mô-đun không có núm (hoặc chưa có nguồn) báo "sắp có"', () => {
    const src = fake();
    const u = new UndoStack();
    const h = renderToStaticMarkup(<KnobPanel mod="skill" src={src} undo={u} />);
    expect(h).toContain('data-testid="dienvo-knobs"');
    expect(h).toContain('data-testid="dienvo-knob-search"');
    expect(h).toContain('data-group="vfx.kiem"');
    expect(h).not.toContain('anim.footPin');
    expect(h.match(/data-testid="dienvo-knob"/g)?.length).toBe(3);
    expect(renderToStaticMarkup(<KnobPanel mod="item" src={src} undo={u} />)).toContain('data-testid="dienvo-insp-soon"');
    expect(renderToStaticMarkup(<KnobPanel mod="battle" src={null} undo={u} />)).toContain('data-testid="dienvo-insp-soon"');
  });
  it('mục Số đo: chưa đo thì gợi ý; có A/B thì bảng + đồ thị mỗi kênh', () => {
    const clock: FrameClock = { request: () => 1, cancel: () => {}, now: () => 0 };
    const p = new Probe(clock);
    p.channel('frame', () => 16, 'ms');
    p.channel('draw', () => 80);
    expect(renderToStaticMarkup(<ProbePanel probe={p} />)).toContain(t('dienvo.inspect.probe_empty'));
    p.start();
    p.sample(16);
    p.stop();
    p.start();
    p.sample(16);
    p.stop();
    const h = renderToStaticMarkup(<ProbePanel probe={p} />);
    expect(h).toContain('data-testid="dienvo-probe-sum"');
    expect(h.match(/data-testid="dienvo-probe-chart"/g)?.length).toBe(2);
    expect(h.match(/<path class="dv-pr-[ab]"/g)?.length).toBe(4);
    // trục dọc min → max (nới 10%), dãy phẳng nới ±1; mẫu NaN (kênh thưa DV2-2c) bị bỏ
    expect(yRange([8, 10])).toEqual([7.8, 10.2]);
    expect(yRange([5, 5])).toEqual([4, 6]);
    expect(yRange([NaN, 8, NaN, 10])).toEqual([7.8, 10.2]);
    expect(yRange([NaN])).toEqual([0, 1]);
    // NaN ngắt nét: hai đoạn M…L / M
    expect(linePath([0, 1, NaN, 1], 0, 1, 30, 10)).toBe('M0.0,8.0L10.0,2.0M30.0,2.0');
    expect(yRange([])).toEqual([0, 1]);
  });
  it('ghi chú: lưu theo khóa, rỗng thì xóa, kho ném lỗi không vỡ', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    saveNote('skill:kiem_tu:x', 'chém chậm', s);
    expect(m.get(NOTE_PREFIX + 'skill:kiem_tu:x')).toBe('chém chậm');
    expect(loadNote('skill:kiem_tu:x', s)).toBe('chém chậm');
    saveNote('skill:kiem_tu:x', '  ', s);
    expect(m.size).toBe(0);
    const boom = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(loadNote('a', boom)).toBe('');
    expect(() => saveNote('a', 'b', boom)).not.toThrow();
  });
  it('CSS: chỉ token --u-tm-* (+ bán kính --dv-r* của vỏ), chữ ≥ 12 px, bo góc chỉ qua --dv-r*', () => {
    for (const v of css.match(/var\(--[a-z0-9-]+\)/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|dv-r)/);
    for (const px of css.match(/font-size: (\d+)px/g) ?? []) expect(Number(px.replace(/\D/g, ''))).toBeGreaterThanOrEqual(12);
    for (const r of css.match(/border-radius:\s*[^;]+/g) ?? []) expect(r).toMatch(/border-radius:\s*var\(--dv-r(-s|-pill)?\)$/);
  });
});
