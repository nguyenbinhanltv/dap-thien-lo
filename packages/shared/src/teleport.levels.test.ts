import { describe, expect, it } from 'vitest';
import { padsOfLevel, TELE_PADS } from './teleport';

describe('padsOfLevel', () => {
  it('mỗi level chỉ có trận của chính nó', () => {
    const vl = padsOfLevel('van_lam');
    expect(vl.some((p) => p.id === 'tp_tong_mon')).toBe(true);
    expect(vl.every((p) => p.level === 'van_lam')).toBe(true);
    expect(vl.length).toBe(TELE_PADS.length);
  });
});
