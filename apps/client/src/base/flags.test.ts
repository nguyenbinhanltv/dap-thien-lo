import { describe, expect, it } from 'vitest';
import { FLAG_DOCS, readFlags } from './flags';

describe('cờ ?style (mặc định Thủy Mặc)', () => {
  it('mặc định thuymac; goc = không style; painted/dahoa ép được; giá trị lạ = mặc định', () => {
    expect(readFlags('').style).toBe('thuymac');
    expect(readFlags('?style=goc').style).toBeNull();
    expect(readFlags('?style=painted').style).toBe('painted');
    expect(readFlags('?style=PAINTED').style).toBe('thuymac');
    expect(readFlags('?style=').style).toBe('thuymac');
  });

  it('?style=da (Dạ Cảnh đứng riêng) đã bỏ: giá trị lạ = mặc định', () => {
    expect(readFlags('?style=da').style).toBe('thuymac');
    expect(readFlags('?procfx=trial').procFx).toBe(true);
  });

  it('hai thành phần painted/da suy từ style; ?style=dahoa (Dạ Họa) bật cả hai', () => {
    const pick = (q: string) => [readFlags(q).painted, readFlags(q).da];
    expect(pick('')).toEqual([true, true]);
    expect(pick('?style=goc')).toEqual([false, false]);
    expect(pick('?style=painted')).toEqual([true, false]);
    expect(pick('?style=dahoa')).toEqual([true, true]);
    expect(readFlags('?style=dahoa').style).toBe('dahoa');
    expect(readFlags('?style=thuymac').thuymac).toBe(true);
    expect(readFlags('').thuymac).toBe(true);
    expect(readFlags('?style=dahoa').thuymac).toBe(false);
    expect(readFlags('?style=goc').thuymac).toBe(false);
  });

  it('có mô tả trong FLAG_DOCS', () => {
    expect(FLAG_DOCS.style?.scope).toBe('diag');
  });
});
