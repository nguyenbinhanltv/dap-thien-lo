import { describe, expect, it } from 'vitest';
import { MONSTER } from '@dtl/content';
import { hexToHsv, hsvToHex, isWarningHue, TM_BODY_SAT_MAX, TM_BODY_VAL_MAX, TM_GLOW_SAT_MAX, TM_GLOW_VAL_MAX, TM_OCHRE_HUE, tmBodyHex, tmGlowHex, tmMonsterLinear, tmPaletteOf } from './monsterInk';

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => {
  const x = Math.min(1, Math.max(0, c));
  return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
};
/** Chạy công thức shader texture (bản JS) trên một màu hex sRGB, trả HSV sRGB. */
function shade(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  const lin = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => toLin(x / 255)) as [number, number, number];
  const [r, g, b] = tmMonsterLinear(lin).map(toSrgb) as [number, number, number];
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  let h = 0;
  if (d > 0) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: mx ? d / mx : 0, v: mx };
}

const near = (a: number, b: number, eps = 0.02) => Math.abs(a - b) <= eps;

describe('monsterInk: màu quái về bảng mực Thủy Mặc', () => {
  it('trắng/xám giữ nguyên (tint trắng = không đổi texture)', () => {
    expect(tmBodyHex('#ffffff')).toBe('#ffffff');
    expect(tmBodyHex('#FFFFFF')).toBe('#ffffff');
  });

  it('thân giữ hue nhận diện, bão hòa thấp, hơi ngả mực', () => {
    const src = hexToHsv('#b3a6dc'); // Yêu Lang: tím
    const out = hexToHsv(tmBodyHex('#b3a6dc'));
    expect(near(out.h, src.h, 3)).toBe(true);
    expect(out.s).toBeLessThan(src.s);
    expect(out.s).toBeLessThanOrEqual(TM_BODY_SAT_MAX + 0.01);
    expect(out.v).toBeLessThan(src.v);
  });

  it('viền/lõi sáng chặn bão hòa và độ sáng, giữ hue (U Minh Lang lam lạnh)', () => {
    const src = hexToHsv('#6fe3ff');
    const out = hexToHsv(tmGlowHex('#6fe3ff'));
    expect(near(out.h, src.h, 3)).toBe(true);
    expect(out.s).toBeLessThanOrEqual(TM_GLOW_SAT_MAX + 0.01);
    expect(out.v).toBeLessThanOrEqual(TM_GLOW_VAL_MAX + 0.01);
  });

  it('đỏ/cam (dành cho vạch báo) xoay về son đất', () => {
    for (const hex of ['#ff5a4a', '#c4412b', '#ff7a2e', '#c8502a', '#a8321c']) {
      for (const f of [tmBodyHex, tmGlowHex]) {
        const o = hexToHsv(f(hex));
        expect(near(o.h, TM_OCHRE_HUE, 3)).toBe(true);
      }
    }
    // vàng kim (hổ phách sáng) không bị coi là đỏ/cam
    expect(isWarningHue(hexToHsv('#e0b44a').h, hexToHsv('#e0b44a').s)).toBe(false);
  });

  it('mọi quái trong monsters.json: thân và viền ra khỏi dải đỏ/cam, bão hòa trong trần', () => {
    for (const def of MONSTER.values()) {
      for (const [hex, max] of [
        [tmBodyHex(def.color), TM_BODY_SAT_MAX],
        [tmGlowHex(def.accent), TM_GLOW_SAT_MAX],
      ] as const) {
        const o = hexToHsv(hex);
        expect(o.s).toBeLessThanOrEqual(max + 0.01);
        expect(isWarningHue(o.h, o.s), `${def.id} ${hex}`).toBe(false);
      }
    }
  });

  it('shader texture: đỏ/cam (lông son, dung nham, sói máu) ra son đất ngoài dải cảnh báo; lam/tím giữ hue', () => {
    for (const hex of ['#ff0000', '#cc261a', '#8c1414', '#c8502a', '#ff7a2e', '#a8321c', '#7a3d2a', '#ff5a4a']) {
      const o = shade(hex);
      expect(isWarningHue(o.h, o.s), `${hex} → h ${o.h.toFixed(0)} s ${o.s.toFixed(2)}`).toBe(false);
      expect(o.s).toBeLessThanOrEqual(0.35);
    }
    for (const hex of ['#3d3a4f', '#457998', '#8a9fd0']) {
      expect(near(shade(hex).h, hexToHsv(hex).h, 12)).toBe(true);
    }
  });

  it('palette: dải thân trong trần bão hòa/độ sáng (không sát màu giấy), nhớ theo đối tượng gốc', () => {
    const p = { dark: '#2c2040', light: '#f0b860', glow: '#c8a0ff' };
    const o = tmPaletteOf(p);
    expect(tmPaletteOf(p)).toBe(o);
    for (const hex of [o.dark, o.light]) {
      const c = hexToHsv(hex);
      expect(c.s).toBeLessThanOrEqual(TM_BODY_SAT_MAX + 0.01);
      expect(c.v).toBeLessThanOrEqual(TM_BODY_VAL_MAX + 0.01);
    }
    expect(hexToHsv(o.glow!).v).toBeLessThanOrEqual(TM_GLOW_VAL_MAX + 0.01);
    expect(hsvToHex(hexToHsv('#6e5a96'))).toBe('#6e5a96');
  });
});
