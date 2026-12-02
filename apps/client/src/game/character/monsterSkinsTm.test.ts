import { describe, expect, it } from 'vitest';
import { MONSTER } from '@dtl/content';
import { hexToHsv, isWarningHue, TM_BODY_SAT_MAX, TM_GLOW_SAT_MAX, tmBodyHex, tmGlowHex, tmPaletteOf } from '../../render/style/thuymac/monsterInk';
import { MONSTER_SKINS } from './monsterSkins';

/** Màu hiệu lực ở Thủy Mặc của từng skin (khớp `MonsterSkins.material`): tint, palette, viền/lõi sáng. */
function tmColors(id: string): { body: string[]; glow: string[] } {
  const s = MONSTER_SKINS[id]!;
  const def = MONSTER.get(id);
  const pal = s.tmPalette ?? (s.palette && tmPaletteOf(s.palette));
  const body = [s.tmTint ?? tmBodyHex(s.tint), ...(pal ? [pal.dark, pal.light] : [])];
  const glow = [...(pal?.glow ? [pal.glow] : []), ...(s.tmRim ? [s.tmRim] : []), ...(def ? [tmGlowHex(def.accent)] : [])];
  return { body, glow };
}

describe('MONSTER_SKINS ở Thủy Mặc', () => {
  it('mọi skin: thân/viền/lõi sáng ngoài dải đỏ/cam cảnh báo và trong trần bão hòa (kể cả trường ép tay tmTint/tmPalette/tmRim)', () => {
    for (const id of Object.keys(MONSTER_SKINS)) {
      const { body, glow } = tmColors(id);
      for (const hex of body) {
        const c = hexToHsv(hex);
        expect(c.s, `${id} thân ${hex}`).toBeLessThanOrEqual(TM_BODY_SAT_MAX + 0.01);
        expect(isWarningHue(c.h, c.s), `${id} thân ${hex}`).toBe(false);
      }
      for (const hex of glow) {
        const c = hexToHsv(hex);
        expect(c.s, `${id} sáng ${hex}`).toBeLessThanOrEqual(TM_GLOW_SAT_MAX + 0.01);
        expect(isWarningHue(c.h, c.s), `${id} sáng ${hex}`).toBe(false);
      }
    }
  });
});
