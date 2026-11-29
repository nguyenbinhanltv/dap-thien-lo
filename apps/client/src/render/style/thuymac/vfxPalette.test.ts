import { describe, expect, it } from 'vitest';
import { FX_PALETTE } from '../../vfx/palette';
import { elementOfBody, HPL2_RED, isEnemyKey, TM_ELEMENT, thuymacPalette } from './vfxPalette';

describe('thuymacPalette', () => {
  it('bảng người chơi: thân theo họ nguyên tố, lõi/viền đậm hơn thân, viền đậm hơn thân', () => {
    const p = thuymacPalette(FX_PALETTE.loi!);
    expect(p.body).toBe(TM_ELEMENT.loi);
    expect(p.core).not.toBe(p.body);
    expect(p.rim).not.toBe(p.body);
  });
  it('bảng quái giữ accent đỏ HPL2', () => {
    for (const k of ['mon_kim', 'mon_boss', 'mon_a6_guong']) {
      const src = FX_PALETTE[k]!;
      expect(isEnemyKey(k)).toBe(true);
      expect(thuymacPalette(src, k).accent).toBe(src.accent);
    }
    expect(thuymacPalette(FX_PALETTE.mon_boss_kim!, 'mon_boss_kim').accent).toBe(HPL2_RED);
  });
  it('bảng người chơi không có thân đỏ/cam sau đổi', () => {
    for (const [k, p] of Object.entries(FX_PALETTE)) {
      if (isEnemyKey(k)) continue;
      const t = thuymacPalette(p, k);
      expect(Object.values(TM_ELEMENT)).toContain(t.body);
      expect(t.accent, k).not.toBe(HPL2_RED);
    }
  });
  it('họ nguyên tố theo hue', () => {
    expect(elementOfBody(0x58cdb0)).toBe('kiem');
    expect(elementOfBody(0x6fbf3a)).toBe('moc');
    expect(elementOfBody(0x9a63ff)).toBe('loi');
    expect(elementOfBody(0x3a8cf0)).toBe('thuy');
  });
});
