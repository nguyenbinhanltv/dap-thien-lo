import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { buildLibrary } from '../../../game/dienvo/library';
import { itemBench } from '../../../game/dienvo/items';
import { ItemsInspector } from './ItemsInspector';
import { ItemsPanel, tally } from './ItemsPanel';
import { TryOnPanel } from './TryOnPanel';
import { labBench } from '../../../game/dienvo/itemLab';

const css = fs.readFileSync(new URL('./items.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ctx = { lib: buildLibrary() } as unknown as DienVoCtx;
const count = (html: string, s: string): number => html.split(s).length - 1;

describe('mô-đun Vật phẩm (DV2-5a): tấm lưới + thẻ', () => {
  it('mặc định: 8 nhóm ô × 9 cảnh giới × 6 phẩm = 432 ô, mỗi ô là GearIcon thật (khung phẩm `data-q`, ấn tên ô dự phòng); có thẻ ItemCard', () => {
    const b = itemBench();
    b.set({ slot: 'all', qf: 'all', size: 'l', bg: 'light' });
    const html = renderToStaticMarkup(<ItemsPanel ctx={ctx} />);
    expect(count(html, 'data-testid="dienvo-items-cell"')).toBe(432);
    expect(count(html, 'class="gear-icon"')).toBeGreaterThanOrEqual(432);
    expect(html).toContain('data-testid="dienvo-items-count"');
    expect(html).toContain('data-total="72"');
    expect(html).toContain('data-testid="dienvo-items-card"');
    expect(html).toContain('class="idle-item"');
    expect(html).toContain('class="cu-kc"');
    expect(html).toContain('width:48px;height:48px');
  });
  it('lọc một ô + một phẩm: 9 ô; cỡ nhỏ 34 px; nền tối', () => {
    const b = itemBench();
    b.set({ slot: 'ring', qf: 3, size: 's', bg: 'dark' });
    const html = renderToStaticMarkup(<ItemsPanel ctx={ctx} />);
    expect(count(html, 'data-testid="dienvo-items-cell"')).toBe(9);
    expect(html).toContain('width:34px;height:34px');
    expect(html).toContain('data-bg="dark"');
    b.set({ slot: 'all', qf: 'all', size: 'l', bg: 'light' });
  });
  it('thẻ hiện bậc bộ theo số món (mốc thật), Thanh tra có đủ điều khiển chuẩn', () => {
    const b = itemBench();
    b.set({ set: 'set_han_giao', pieces: 2 });
    const html = renderToStaticMarkup(<ItemsPanel ctx={ctx} />);
    expect(html).toContain('data-testid="dienvo-items-set"');
    expect(count(html, 'data-on="true"')).toBeGreaterThanOrEqual(1);
    const insp = renderToStaticMarkup(<ItemsInspector ctx={ctx} />);
    for (const k of ['bp', 'q', 'ilvl', 'bpLv', 'seed', 'set', 'pieces']) expect(insp).toContain(`data-item-ctl="${k}"`);
    expect(insp).toContain(t('dienvo.items.q_seed'));
    expect(insp).toContain('data-testid="dienvo-items-roll"');
    b.set({ set: '', pieces: 0 });
  });
  it('DV2-5b: Mặc thử ở Thanh tra (điều khiển nhân vật mẫu, bảng trước/sau có thanh ngọc/mực, DPS/EHP/LC), nút So DPS', () => {
    const b = itemBench();
    b.set({ bp: 'dp_weapon_r3', q: 4, ilvl: 24, bpLv: 1 });
    const html = renderToStaticMarkup(<TryOnPanel />);
    for (const k of ['path', 'follow', 'gq', 'plus', 'gbp', 'dseed', 'dhp']) expect(html).toContain(`data-item-ctl="${k}"`);
    expect(html).toContain('data-testid="dienvo-items-diff"');
    expect(html).toContain('data-testid="dienvo-items-power"');
    expect(html).toMatch(/data-k="atk" data-trend="up"/);
    expect(html).toMatch(/data-k="lc" data-trend="up"/);
    expect(html).toContain('data-testid="dienvo-items-duel-run"');
    expect(html).toContain('data-level="24"');
  });
  it('DV2-5b: dải dưới = ô xem trước 3D (nút Bấm thử rơi) + Luyện Bảo mô phỏng (biểu đồ 6 cột, bảng theo phẩm); tắt ô xem trước = ghi chú dừng vẽ', () => {
    labBench().set({ preview: true, forgeN: 1000, forgeSeed: 738421 });
    let html = renderToStaticMarkup(<ItemsPanel ctx={ctx} />);
    expect(html).toContain('data-testid="dienvo-items-preview"');
    expect(html).toContain('data-testid="dienvo-items-drop"');
    expect(html).toContain('data-testid="dienvo-items-forge"');
    expect(html).toContain('data-n="1000"');
    expect(count(html, 'class="dv-it-bcol"')).toBe(6);
    labBench().set({ preview: false });
    html = renderToStaticMarkup(<ItemsPanel ctx={ctx} />);
    expect(html).not.toContain('data-testid="dienvo-items-preview"');
    expect(html).toContain(t('dienvo.items.pv_hold'));
    labBench().set({ preview: true });
  });
  it('đếm trạng thái icon', () => {
    expect(tally(new Map([['a', 'ok'], ['b', 'seal'], ['c', 'missing'], ['d', 'loading'], ['e', 'ok']] as const))).toEqual({ total: 5, ok: 2, seal: 1, missing: 1, loading: 1 });
  });
  it('CSS: chỉ token --u-tm-*, chữ ≥ 12 px, không bo góc, không đỏ/cam', () => {
    for (const v of css.match(/var\(--[a-z0-9-]+\)/g) ?? []) expect(v).toMatch(/^var\(--u-tm-/);
    for (const px of css.match(/font-size: (\d+)px/g) ?? []) expect(Number(px.replace(/\D/g, ''))).toBeGreaterThanOrEqual(12);
    expect(css).not.toMatch(/border-radius\s*:/);
    expect(css).not.toMatch(/--u-tm-(bad|dot)\b|#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
