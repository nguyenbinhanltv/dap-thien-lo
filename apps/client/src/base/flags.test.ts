import { describe, expect, it } from 'vitest';
import { FLAG_DOCS, readFlags } from './flags';

describe('cờ ?game và VITE_DEFAULT_GAME', () => {
  it('mặc định (không đặt biến, cả dev) là idle; ?game=sandbox ép về Sandbox (old là bí danh)', () => {
    expect(readFlags('', undefined).sandbox).toBe(false);
    expect(readFlags('?game=idle', undefined).sandbox).toBe(false);
    expect(readFlags('?game=sandbox', undefined).sandbox).toBe(true);
    expect(readFlags('?game=old', undefined).sandbox).toBe(true);
  });
  it('VITE_DEFAULT_GAME=idle như mặc định; đặt rỗng thì giữ game cũ', () => {
    expect(readFlags('', 'idle').sandbox).toBe(false);
    expect(readFlags('?game=sandbox', 'idle').sandbox).toBe(true);
    expect(readFlags('?game=', 'idle').sandbox).toBe(true);
    expect(readFlags('', '').sandbox).toBe(true);
    expect(readFlags('?game=idle', '').sandbox).toBe(false);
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

describe('cờ Sandbox v2 (mặc định bật, ?room=v1 lùi)', () => {
  it('mặc định v2; chỉ ?room=v1 mới lùi', () => {
    expect(readFlags('').roomV2).toBe(true);
    expect(readFlags('?room=v2').roomV2).toBe(true);
    expect(readFlags('?room=v1').roomV2).toBe(false);
  });

  it('cờ chết loco/skills/labui đã gỡ; room có mô tả trong FLAG_DOCS', () => {
    const f = readFlags('?loco=v2&skills=v2&labui=v2') as unknown as Record<string, unknown>;
    for (const k of ['locoV2', 'skillsV2', 'labuiV2']) expect(k in f).toBe(false);
    for (const k of ['loco', 'skills', 'labui']) expect(FLAG_DOCS[k]).toBeUndefined();
    expect(FLAG_DOCS.room?.doc).toMatch(/v1/);
  });
});
