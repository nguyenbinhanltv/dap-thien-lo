import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fxDrawCount, fxParticleCount, validateFxTimeline } from '@dtl/shared';
import type { FxEvent, FxTimeline } from '@dtl/shared';
import { FX_PALETTE } from '../../render/vfx/palette';

// Tuyệt Thức Kiếm Tu (Lâm Thồn), H3: 7 timeline Thủy Mặc sinh bởi tools/vfx-forge/tuyet-thuc.mjs. Chưa đăng ký ở fxRegistry (chờ H2 thêm chiêu),
// nên đọc thẳng file JSON. Kiểm: hợp lệ, ngân sách, ba pha, bảng màu không đỏ/cam.
const IDS = ['fx_basic_tuyet_thuc', 'skl_tam_anh_kiem', 'skl_sat_y_tu_loi', 'skl_mai_hoa_phong_an', 'skl_ngung_than_an', 'skl_ho_phong_hoan_vu', 'skl_co_chi_tran_the'];
const load = (id: string): FxTimeline => JSON.parse(readFileSync(new URL(`../../../../../packages/content/data/fx/${id}.json`, import.meta.url), 'utf8')) as FxTimeline;
const hue = (c: number): number => {
  const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

describe('VFX Tuyệt Thức Kiếm Tu', () => {
  it('timeline hợp lệ, trong ngân sách', () => {
    for (const id of IDS) {
      const tl = load(id);
      expect(validateFxTimeline(tl, () => true), id).toEqual([]);
      const evs = tl.events as FxEvent[];
      expect(fxDrawCount(evs), id).toBeLessThanOrEqual(14);
      expect(fxParticleCount(evs), id).toBeLessThanOrEqual(1500);
    }
  });

  it('ba pha: khởi thủ (t<0, chiêu) → bộc phát (quanh 0) → dư chấn (≥ 0,15)', () => {
    for (const id of IDS.filter((x) => x.startsWith('skl_'))) {
      const ts = (load(id).events as { t: number }[]).map((e) => e.t);
      expect(Math.min(...ts), id).toBeLessThan(0);
      expect(ts.some((t) => t >= 0 && t <= 0.1), id).toBe(true);
      expect(Math.max(...ts), id).toBeGreaterThanOrEqual(0.15);
    }
  });

  it('bảng màu tím tro, không tông nào đỏ/cam (HPL2; đỏ chỉ ở mắt model)', () => {
    const p = FX_PALETTE.tuyet_thuc_quyet!;
    expect(p).toBeDefined();
    for (const c of [p.core, p.body, p.rim, p.accent, p.shadow]) {
      const h = hue(c);
      expect(h < 5 || h > 345 || (h >= 5 && h <= 45 && c !== p.accent), `#${c.toString(16)}`).toBe(false);
    }
    for (const id of IDS) expect(load(id).palette, id).toBe('tuyet_thuc_quyet');
  });
});
