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
  it('mặc định thuymac; goc = không style; dahoa ép được; giá trị lạ = mặc định', () => {
    expect(readFlags('').style).toBe('thuymac');
    expect(readFlags('?style=goc').style).toBeNull();
    expect(readFlags('?style=painted').style).toBe('thuymac');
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

describe('cờ Sandbox v2 (luôn v2; ?room=v1 đã bỏ ở D5)', () => {
  it('cờ chết loco/skills/labui đã gỡ; ?room đã gỡ', () => {
    const f = readFlags('?loco=v2&skills=v2&labui=v2') as unknown as Record<string, unknown>;
    for (const k of ['locoV2', 'skillsV2', 'labuiV2']) expect(k in f).toBe(false);
    for (const k of ['loco', 'skills', 'labui']) expect(FLAG_DOCS[k]).toBeUndefined();
    expect(FLAG_DOCS.room).toBeUndefined();
  });
});

describe('bản VFX AAA (mặc định BẬT từ 01/12)', () => {
  it('mặc định bật; ?fxq=0 lùi về bản __sh/gốc; ?fxsh=0 (sprite cũ) cũng tắt; ?fxq=aaa cũ và ?fxq=high không tắt', () => {
    expect(readFlags('', undefined).fxAaa).toBe(true);
    expect(readFlags('?fxq=0', undefined).fxAaa).toBe(false);
    expect(readFlags('?fxsh=0', undefined).fxAaa).toBe(false);
    expect(readFlags('?fxq=aaa', undefined).fxAaa).toBe(true);
    expect(readFlags('?fxq=high', undefined).fxAaa).toBe(true);
  });
  it('làm mềm chạm sàn đi theo bản AAA: mặc định 1, tắt AAA thì 0, ?fxsoft ghi đè', () => {
    expect(readFlags('', undefined).fxsoft).toBe(1);
    expect(readFlags('?fxq=0', undefined).fxsoft).toBe(0);
    expect(readFlags('?fxq=0&fxsoft=2', undefined).fxsoft).toBe(2);
    expect(readFlags('?fxsoft=0', undefined).fxsoft).toBe(0);
  });
});

describe('?vkqt (Vạn Kiếm Quy Tông port Gemini, thử nghiệm)', () => {
  it('mặc định tắt (không đổi bản AAA); chỉ nhận gemini|ink', () => {
    expect(readFlags('', undefined).vkqt).toBeNull();
    expect(readFlags('?vkqt=gemini', undefined).vkqt).toBe('gemini');
    expect(readFlags('?vkqt=ink', undefined).vkqt).toBe('ink');
    expect(readFlags('?vkqt=1', undefined).vkqt).toBeNull();
    expect(FLAG_DOCS.vkqt?.scope).toBe('test');
  });
});
