import { describe, expect, it } from 'vitest';
import { motionAt } from './hoaMotion';
import { pickPortrait, realmArt, realmTier, swordArt } from './portraitPick';

const base = { gender: 'm', level: 5, hasWeapon: false };

describe('Hoa Trúc: chọn tranh', () => {
  it('một trang phục duy nhất (đồ đệ tử), theo giới tính', () => {
    expect(pickPortrait({ ...base }).char).toBe('de_tu_nam');
    expect(pickPortrait({ ...base, gender: 'f' }).char).toBe('de_tu_nu');
  });
  it('nền theo cảnh giới, kiếm theo mẫu', () => {
    expect(realmArt(15)).toBe('nk');
    expect(realmArt(16)).toBe('tc');
    expect(pickPortrait({ ...base, level: 18 }).realm).toBe('canh_tc');
    expect(swordArt('prop_kiem_han_quang')).toBe('han_quang');
    expect(swordArt('prop_kiem_thanh_phong')).toBe('thanh_phong');
    expect(pickPortrait({ ...base }).sword).toBeNull();
    expect(pickPortrait({ ...base, hasWeapon: true, swordModel: 'prop_kiem_han_giao' }).sword).toBe('kiem_han_quang');
  });
});

describe('Thiên Giai: tầng cảnh giới', () => {
  it('nền và tầng theo cấp: Kết Đan 20, Nguyên Anh 24, Hóa Thần 28', () => {
    expect([15, 16, 20, 24, 28, 32].map(realmArt)).toEqual(['nk', 'tc', 'kd', 'na', 'ht', 'ab']);
    expect([19, 20, 23, 24, 27, 28, 31, 32].map(realmTier)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  });
});

describe('Hoa Trúc: bản đồ chuyển động', () => {
  it('đầu (v nhỏ, giữa ngang) gần như đứng yên; vạt dưới và mép đung đưa nhiều hơn', () => {
    const head = Math.abs(motionAt(0.5, 0.05, 1.3)[0]);
    const hem = Math.max(...[0, 1, 2, 3, 4, 5].map((i) => Math.abs(motionAt(0.9, 0.95, i * 0.7)[0])));
    expect(head).toBeLessThan(0.2);
    expect(hem).toBeGreaterThan(1);
  });
  it('độ lệch có giới hạn (không rách tranh)', () => {
    for (let t = 0; t < 8; t += 0.37)
      for (let v = 0; v <= 1; v += 0.1) for (let u = 0; u <= 1; u += 0.1) expect(Math.hypot(...motionAt(u, v, t))).toBeLessThan(6);
  });
});
