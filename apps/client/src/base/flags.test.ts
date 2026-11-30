import { describe, expect, it } from 'vitest';
import { FLAG_DOCS, readFlags } from './flags';

describe('cờ ?game và VITE_DEFAULT_GAME', () => {
  it('mặc định (không đặt biến) tắt idle; ?game=idle bật', () => {
    expect(readFlags('', undefined).gameIdle).toBe(false);
    expect(readFlags('?game=idle', undefined).gameIdle).toBe(true);
  });
  it('build đặt VITE_DEFAULT_GAME=idle: vào thẳng idle, ?game=old ép về game cũ', () => {
    expect(readFlags('', 'idle').gameIdle).toBe(true);
    expect(readFlags('?room=v2', 'idle').gameIdle).toBe(true);
    expect(readFlags('?game=old', 'idle').gameIdle).toBe(false);
    expect(readFlags('?game=', 'idle').gameIdle).toBe(false);
  });
});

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

describe('cờ Sandbox v2 (khung M0, mặc định tắt)', () => {
  it('mặc định tắt; chỉ =v2 mới bật', () => {
    for (const k of ['roomV2', 'locoV2', 'skillsV2', 'labuiV2'] as const) expect(readFlags('')[k]).toBe(false);
    const f = readFlags('?room=v2&loco=v2&skills=v2&labui=v2');
    expect([f.roomV2, f.locoV2, f.skillsV2, f.labuiV2]).toEqual([true, true, true, true]);
    expect(readFlags('?room=1&loco=v3').roomV2).toBe(false);
    expect(readFlags('?loco=v3').locoV2).toBe(false);
  });

  it('có mô tả trong FLAG_DOCS', () => {
    for (const k of ['room', 'loco', 'skills', 'labui']) expect(FLAG_DOCS[k]?.doc).toMatch(/v2/);
  });
});
