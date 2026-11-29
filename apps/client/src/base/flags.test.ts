import { describe, expect, it } from 'vitest';
import { FLAG_DOCS, readFlags } from './flags';

describe('cờ ?style (Họa Cảnh)', () => {
  it('mặc định tắt; chỉ painted bật; giá trị lạ bị bỏ qua', () => {
    expect(readFlags('').style).toBeNull();
    expect(readFlags('?style=painted').style).toBe('painted');
    expect(readFlags('?style=PAINTED').style).toBeNull();
    expect(readFlags('?style=').style).toBeNull();
  });

  it('?style=da (Dạ Cảnh đứng riêng) đã bỏ: giá trị lạ = tắt', () => {
    expect(readFlags('?style=da').style).toBeNull();
    expect(readFlags('?style=DA').style).toBeNull();
    expect(readFlags('?procfx=trial').procFx).toBe(true);
  });

  it('hai thành phần painted/da suy từ style; ?style=dahoa (Dạ Họa) bật cả hai', () => {
    const pick = (q: string) => [readFlags(q).painted, readFlags(q).da];
    expect(pick('')).toEqual([false, false]);
    expect(pick('?style=painted')).toEqual([true, false]);
    expect(pick('?style=da')).toEqual([false, false]);
    expect(pick('?style=dahoa')).toEqual([true, true]);
    expect(readFlags('?style=dahoa').style).toBe('dahoa');
    expect(readFlags('?style=thuymac').style).toBe('thuymac');
    expect(readFlags('?style=thuymac').thuymac).toBe(true);
    expect(readFlags('?style=dahoa').thuymac).toBe(false);
    expect(pick('?style=xyz')).toEqual([false, false]);
  });

  it('có mô tả trong FLAG_DOCS', () => {
    expect(FLAG_DOCS.style?.scope).toBe('diag');
  });
});
