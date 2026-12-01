import { describe, expect, it } from 'vitest';
import { appearanceFromDb, type AppearanceData, defaultAppearance, parseAppearance } from './appearance';

const data: AppearanceData = {
  defaultGender: 'm',
  genders: [
    { id: 'm', enabled: true },
    { id: 'f', enabled: false },
  ],
};

describe('appearance', () => {
  it('chỉ nhận giới tính đang mở, sai kiểu thì null', () => {
    expect(parseAppearance(data, { g: 'm' })).toEqual({ g: 'm' });
    expect(parseAppearance(data, { g: 'f' })).toBeNull();
    expect(parseAppearance(data, { g: 'x' })).toBeNull();
    expect(parseAppearance(data, {})).toBeNull();
    expect(parseAppearance(data, 'm')).toBeNull();
    expect(parseAppearance(data, null)).toBeNull();
    expect(parseAppearance(data, [])).toBeNull();
  });

  it('bỏ trường thừa (màu áo, tóc của dữ liệu cũ)', () => {
    expect(parseAppearance(data, { g: 'm', dye: 'a', hair: 'b', extra: 1 })).toEqual({ g: 'm' });
  });

  it('cột DB trống/hỏng/không hợp lệ thì dùng mặc định; dữ liệu cũ còn dye/hair vẫn đọc được', () => {
    expect(appearanceFromDb(data, '{"g":"m","dye":"b","hair":"a"}')).toEqual({ g: 'm' });
    expect(appearanceFromDb(data, '')).toEqual(defaultAppearance(data));
    expect(appearanceFromDb(data, '{bad')).toEqual(defaultAppearance(data));
    expect(appearanceFromDb(data, '{"g":"f"}')).toEqual(defaultAppearance(data));
  });
});
