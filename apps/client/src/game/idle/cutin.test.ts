import { describe, expect, it } from 'vitest';
import { CUTIN_ART, CUTIN_COMPACT_SEC, CUTIN_FULL_SEC, brushMaskUrl, cutinArtUrl, cutinFlakes, cutinMode, cutinSeconds } from './cutin';

describe('cut-in tuyệt chiêu', () => {
  it('tắt ở Thiết Lập thì không hiện', () => {
    expect(cutinMode({ enabled: false, boss: true, ultsSeen: 0 })).toBeNull();
  });
  it('đầy đủ ở tuyệt chiêu đầu mỗi trận, gọn từ lần sau', () => {
    expect(cutinMode({ enabled: true, boss: false, ultsSeen: 0 })).toBe('full');
    expect(cutinMode({ enabled: true, boss: false, ultsSeen: 1 })).toBe('compact');
    expect(cutinMode({ enabled: true, boss: false, ultsSeen: 5 })).toBe('compact');
  });
  it('Ải Chủ: mọi tuyệt chiêu đầy đủ', () => {
    for (const n of [0, 1, 4]) expect(cutinMode({ enabled: true, boss: true, ultsSeen: n })).toBe('full');
  });
  it('thời lượng trong 0,5–2 s; chỉ hướng có tranh mới có đường dẫn', () => {
    expect(cutinSeconds('full')).toBe(CUTIN_FULL_SEC);
    expect(cutinSeconds('compact')).toBe(CUTIN_COMPACT_SEC);
    expect(CUTIN_FULL_SEC).toBeLessThanOrEqual(2);
    expect(CUTIN_COMPACT_SEC).toBeGreaterThanOrEqual(0.5);
    expect(cutinArtUrl('the_tu')).toMatch(/assets\/cutin\/the_tu_ult\.[0-9a-f]{10}\.webp$/);
    expect(cutinArtUrl('tuyet_thuc')).toBeUndefined(); // hướng đã gỡ 08/12: Lâm Thồn là model Kiếm tu, dùng cut-in 3D
    expect(cutinArtUrl('kiem_tu')).toBeUndefined(); // Kiếm tu dùng cut-in 3D (CUTIN_3D), không còn tranh 2D
    expect(cutinArtUrl('khong_co')).toBeUndefined();
    expect(cutinArtUrl(undefined)).toBeUndefined();
  });
  it('mọi tranh cut-in còn lại có tên có hash; Kiếm tu không có tranh 2D', () => {
    expect(Object.keys(CUTIN_ART)).toHaveLength(8);
    expect(CUTIN_ART.tuyet_thuc).toBeUndefined();
    expect(CUTIN_ART.kiem_tu).toBeUndefined();
    for (const f of Object.values(CUTIN_ART)) expect(f).toMatch(/_ult\.[0-9a-f]{10}\.webp$/);
  });
  it('dải mực + vảy kim (ns06): xác định theo seed, mặt nạ là SVG data URI có nhiễu xơ', () => {
    expect(brushMaskUrl(11)).toBe(brushMaskUrl(11));
    expect(brushMaskUrl(11)).not.toBe(brushMaskUrl(12));
    const svg = decodeURIComponent(brushMaskUrl(3).slice('url("data:image/svg+xml,'.length, -2));
    expect(svg).toContain('feTurbulence');
    expect(svg).toContain("seed='3'");
    const f = cutinFlakes(18);
    expect(f).toEqual(cutinFlakes(18));
    expect(f).toHaveLength(18);
    expect(f.some((x) => x.ink) && f.some((x) => !x.ink)).toBe(true);
    for (const x of f) expect(x.delay).toBeLessThan(0.4);
  });
});
