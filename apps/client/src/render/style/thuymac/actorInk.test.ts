import { describe, expect, it } from 'vitest';
import { TM_DISSOLVE_MAX, TM_ELEM_ACCENT, tmAccentOf, tmDissolveOf, tmInkBand, tmRankOf } from './actorInk';

describe('thuymac actorInk (pilot ?tmActor=2)', () => {
  it('4 bậc mực: 0..3, tăng đơn điệu theo độ sáng', () => {
    expect(tmInkBand(0)).toBeCloseTo(0, 5);
    expect(tmInkBand(1)).toBeCloseTo(3, 5);
    let prev = -1;
    for (let t = 0; t <= 1; t += 0.05) {
      const b = tmInkBand(t);
      expect(b).toBeGreaterThanOrEqual(prev);
      prev = b;
    }
  });
  it('sắc nhấn theo hệ, không đỏ/cam, hệ lạ = xám lục', () => {
    for (const hex of Object.values(TM_ELEM_ACCENT)) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      expect(r - Math.max(g, b)).toBeLessThan(40);
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(60);
    }
    expect(tmAccentOf('xyz')).toBe('#647470');
    expect(tmAccentOf(undefined)).toBe('#647470');
  });
  it('hạng quái', () => {
    expect(tmRankOf({ boss: true, elite: true })).toBe('boss');
    expect(tmRankOf({ elite: true })).toBe('elite');
    expect(tmRankOf({})).toBe('normal');
  });
  it('vào: mực tụ từ MAX về 0; chết: tan từ 0 lên MAX; dựng sẵn ở trạng thái chết = tan hết', () => {
    expect(tmDissolveOf(0, false, undefined)).toBeCloseTo(TM_DISSOLVE_MAX, 5);
    expect(tmDissolveOf(5, false, undefined)).toBe(0);
    expect(tmDissolveOf(5, true, 0)).toBe(0);
    expect(tmDissolveOf(5, true, 5)).toBeCloseTo(TM_DISSOLVE_MAX, 5);
    expect(tmDissolveOf(5, true, undefined)).toBeCloseTo(TM_DISSOLVE_MAX, 5);
  });
});
