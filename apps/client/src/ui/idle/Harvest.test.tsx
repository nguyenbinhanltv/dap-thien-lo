import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { INK_OUT_MS } from '../u2/tm';
import { HARVEST_OUT_MS, Harvest, harvestSeal } from './Harvest';
import type { HarvestReport } from './model';

const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('./harvest.css').replace(/\/\*[\s\S]*?\*\//g, '');

const report = (o: Partial<HarvestReport> = {}): HarvestReport => ({
  seconds: 6 * 3600,
  capped: false,
  runs: 700,
  stage: 'thach_vien_linh',
  tier: 4,
  fellBack: false,
  tuVi: 6651,
  linhThach: 6207,
  ores: { kt_thanh_mach: 1245 },
  shards: { dp_weapon_r0: 46, dp_robe_r0: 45 },
  levelsGained: 0,
  ...o,
});

describe('Thu Hoạch: ấn giờ, sổ ghi thưởng, ấn "Nhận" (vòng #C32)', () => {
  it('ấn giờ: ≥ 1 giờ ghi số giờ (một chữ số lẻ), dưới 1 giờ ghi số phút (tối thiểu 1)', () => {
    expect(harvestSeal(6 * 3600)).toEqual({ n: '6', unit: 'giờ' });
    expect(harvestSeal(5400)).toEqual({ n: '1,5', unit: 'giờ' });
    expect(harvestSeal(1800)).toEqual({ n: '30', unit: 'phút' });
    expect(harvestSeal(5)).toEqual({ n: '1', unit: 'phút' });
  });

  it('mỗi phần thưởng một dòng có thứ tự nổi; Tu Vi là dòng đầu; mảnh Đồ Phổ có tiêu đề + tên ngắn; nút Nhận nổi cuối', () => {
    const html = renderToStaticMarkup(<Harvest report={report()} onClose={() => {}} />);
    expect(html).toContain('data-testid="idle-harvest-seal"');
    expect(html).toMatch(/<b>6<\/b><small>giờ<\/small>/);
    expect(html.match(/class="hv-row"/g)).toHaveLength(3);
    expect(html.match(/data-lead="true"/g)).toHaveLength(1);
    expect(html).toMatch(/class="hv-row" data-lead="true" style="--hv-i:0"/);
    expect(html).toContain('<h4>Mảnh Đồ Phổ</h4>');
    expect(html).not.toContain('Đồ Phổ Pháp Kiếm');
    expect(html).toMatch(/class="hv-shards" style="--hv-i:3"/);
    expect(html).toMatch(/class="hv-act tm-weighty" style="--hv-i:5"/);
  });

  it('không có gì thu: không dòng thưởng, vẫn có ấn giờ', () => {
    const html = renderToStaticMarkup(<Harvest report={report({ runs: 0, tuVi: 0, linhThach: 0, ores: {}, shards: {} })} onClose={() => {}} />);
    expect(html).not.toContain('hv-row');
    expect(html).toContain('idle-harvest-seal');
  });

  it('nhịp ra: giữ hộp đủ cho ấn đóng (150 ms) + cuộn chìm (INK_OUT_MS)', () => {
    expect(css).toMatch(/\.is-leaving \.hv-act::before \{ animation: hv-ring 150ms/);
    expect(css).toMatch(/animation-delay: 150ms/);
    expect(HARVEST_OUT_MS).toBeGreaterThanOrEqual(150 + INK_OUT_MS);
  });

  it('giảm chuyển động: tắt mọi nhịp cả theo cờ app lẫn hệ điều hành, giả phần tử ngoài :is()', () => {
    const [app, os] = [css.split('@media (prefers-reduced-motion: reduce)')[0], css.split('@media (prefers-reduced-motion: reduce)')[1]];
    for (const block of [app, os]) {
      for (const sel of ['.hv-row', '.hv-seal', '.hv-act', '.hv-shards', '.hv-paper']) expect(block).toMatch(new RegExp(`:is\\([^)]*\\${sel}[,)][^{]*\\{ animation: none`));
      expect(block).toMatch(/\) \.hv-act::before \{ animation: none/);
      expect(block).toMatch(/\) \.hv-n::after \{ animation: none/);
      expect(block).toMatch(/\.hv-flakes \{ display: none/);
    }
    for (const m of css.matchAll(/:is\(([^)]*)\)/g)) expect(m[1]).not.toContain('::');
  });
});
