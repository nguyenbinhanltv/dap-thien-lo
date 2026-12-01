import { describe, expect, it } from 'vitest';
import { CUTIN_ART, CUTIN_COMPACT_SEC, CUTIN_FULL_SEC, cutinArtUrl, cutinMode, cutinSeconds } from './cutin';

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
    expect(cutinArtUrl('tuyet_thuc')).toMatch(/assets\/cutin\/lam_thon_ult\.[0-9a-f]{10}\.webp$/);
    expect(cutinArtUrl('kiem_tu')).toBeUndefined(); // Kiếm tu dùng cut-in 3D (CUTIN_3D), không còn tranh 2D
    expect(cutinArtUrl('khong_co')).toBeUndefined();
    expect(cutinArtUrl(undefined)).toBeUndefined();
  });
  it('mọi tranh cut-in còn lại có tên có hash; Kiếm tu không có tranh 2D', () => {
    expect(Object.keys(CUTIN_ART)).toHaveLength(9);
    expect(CUTIN_ART.kiem_tu).toBeUndefined();
    for (const f of Object.values(CUTIN_ART)) expect(f).toMatch(/_ult\.[0-9a-f]{10}\.webp$/);
  });
});
