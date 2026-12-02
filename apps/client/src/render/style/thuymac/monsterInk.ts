// Thủy Mặc: màu QUÁI/BOSS về bảng mực trên giấy xuyến. Trước đây tint/viền yêu khí/lõi sáng của quái dùng thẳng màu thiết kế (`tint`, `accent`
// của monsters.json): tím đặc, lam điện, đỏ máu… đọc như mảng màu bão hòa lấn tông giấy. Quy tắc chung (một chỗ, mọi quái như nhau):
// - giữ HUE nhận diện, hạ bão hòa (hòa mực), viền/lõi sáng chặn cả độ sáng (cộng sáng trên giấy sáng dễ chói);
// - hue đỏ/cam (dành cho vạch báo của địch, HPL2) xoay về son đất/hổ phách mực (ochre/umber): hàm hex xoay hẳn về `TM_OCHRE_HUE`; nút TSL
//   cho texture (`tmMonsterColor`, bản JS `tmMonsterLinear` để kiểm) đẩy phần đỏ trội sang lục rồi bớt bão hòa theo độ đỏ (ra hue ~30–40°).
// Hàm hex gọi một lần lúc dựng material (không chạy mỗi khung). `?style=goc` không gọi tới.
import { float, luminance, max, mix, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** Bão hòa còn lại của texture màu quái (shader trộn về độ sáng): 1 = nguyên màu. */
export const TM_MON_SAT = 0.62;
/** Phần đỏ trội (đỏ − max(lục, lam), tuyến tính) chuyển sang kênh lục: đỏ → son đất/hổ phách, nâu ấm → nâu mực. */
export const TM_MON_OCHRE = 0.45;
/** Bớt bão hòa thêm theo độ đỏ tương đối (đỏ trội / đỏ): đỏ thuần trộn thêm chừng ấy về độ sáng (đỏ máu tối cũng hết chói). */
export const TM_MON_RED_DESAT = 0.6;
/** Thân (tint nhân texture, màu khối, bảng palette): nhân bão hòa và trần bão hòa (HSV). */
export const TM_BODY_SAT_MUL = 0.55;
export const TM_BODY_SAT_MAX = 0.3;
/** Thân hơi ngả mực: nhân giá trị (HSV), và trần giá trị để thân có màu không sát màu giấy (#F0EADF). */
export const TM_BODY_VAL = 0.94;
export const TM_BODY_VAL_MAX = 0.86;
/** Viền yêu khí/lõi sáng/màu nhấn: trần bão hòa và trần giá trị (cộng sáng trên giấy). */
export const TM_GLOW_SAT_MAX = 0.4;
export const TM_GLOW_VAL_MAX = 0.62;
/** Hue son đất (độ) mà mọi hue đỏ/cam xoay về. */
export const TM_OCHRE_HUE = 36;

/** Hue (độ) có thuộc dải đỏ/cam dành cho vạch báo không: đỏ thắm/đỏ cam mọi bão hòa, cam đậm khi bão hòa cao. */
export function isWarningHue(h: number, s: number): boolean {
  if (s < 0.12) return false;
  return h < 24 || h >= 330 || (h < 34 && s > 0.5);
}

interface Hsv {
  h: number;
  s: number;
  v: number;
}

function parse(hex: string): [number, number, number] {
  let x = hex.replace('#', '');
  if (x.length === 3) x = [...x].map((c) => c + c).join('');
  const n = parseInt(x, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = parse(hex);
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: mx === 0 ? 0 : d / mx, v: mx };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const to = (x: number) =>
    Math.round(Math.min(1, Math.max(0, x)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${to(f(5))}${to(f(3))}${to(f(1))}`;
}

function ochre(c: Hsv): Hsv {
  return isWarningHue(c.h, c.s) ? { ...c, h: TM_OCHRE_HUE } : c;
}

/** Màu THÂN của quái ở Thủy Mặc (tint nhân texture, màu model khối, dải palette): bão hòa thấp, hơi ngả mực, đỏ/cam → son đất. Trắng giữ trắng. */
export function tmBodyHex(hex: string): string {
  const c = ochre(hexToHsv(hex));
  if (c.s < 0.02) return hex.toLowerCase();
  return hsvToHex({ h: c.h, s: Math.min(c.s * TM_BODY_SAT_MUL, TM_BODY_SAT_MAX), v: Math.min(c.v * TM_BODY_VAL, TM_BODY_VAL_MAX) });
}

/** Màu PHÁT SÁNG của quái ở Thủy Mặc (viền yêu khí, lõi sáng, ánh palette, màu nhấn khối): chặn bão hòa + độ sáng, đỏ/cam → hổ phách mực. */
export function tmGlowHex(hex: string): string {
  const c = ochre(hexToHsv(hex));
  return hsvToHex({ h: c.h, s: Math.min(c.s, TM_GLOW_SAT_MAX), v: Math.min(c.v, TM_GLOW_VAL_MAX) });
}

/** Bảng palette của skin quái (dải độ sáng `dark` → `light`, ánh `glow`). */
export interface TmPalette {
  dark: string;
  light: string;
  glow?: string;
}
const palettes = new WeakMap<TmPalette, TmPalette>();
/** Bảng palette ở Thủy Mặc theo quy tắc chung: dải thân `tmBodyHex`, ánh `tmGlowHex` (nhớ theo đối tượng gốc). */
export function tmPaletteOf(p: TmPalette): TmPalette {
  let o = palettes.get(p);
  if (!o) {
    o = { dark: tmBodyHex(p.dark), light: tmBodyHex(p.light), ...(p.glow ? { glow: tmGlowHex(p.glow) } : {}) };
    palettes.set(p, o);
  }
  return o;
}

const LUM = [0.2126, 0.7152, 0.0722] as const;
const lum3 = (r: number, g: number, b: number) => LUM[0] * r + LUM[1] * g + LUM[2] * b;

/** Bản JS của `tmMonsterColor` (màu tuyến tính 0..1), cùng công thức, để kiểm bằng test. */
export function tmMonsterLinear(rgb: readonly [number, number, number]): [number, number, number] {
  const l = lum3(...rgb);
  let [r, g, b] = rgb.map((x) => l + (x - l) * TM_MON_SAT) as [number, number, number];
  const red = Math.max(r - Math.max(g, b), 0);
  const t = Math.min(1, (red / Math.max(r, 1e-3)) * TM_MON_RED_DESAT);
  g += red * TM_MON_OCHRE;
  const l2 = lum3(r, g, b);
  [r, g, b] = [r, g, b].map((x) => x + (l2 - x) * t) as [number, number, number];
  return [r, g, b];
}

/**
 * Nút TSL: texture màu (đã nhân tint, tuyến tính) của quái ở Thủy Mặc. Trộn bão hòa về độ sáng (`TM_MON_SAT`); phần đỏ trội còn lại chuyển sang
 * kênh lục (`TM_MON_OCHRE`) rồi bớt bão hòa thêm theo độ đỏ tương đối (`TM_MON_RED_DESAT`), nên đỏ/cam của texture (lông cáo son, dung nham,
 * lông sói máu) thành son đất/nâu mực; lam/tím/lục/xám không có đỏ trội nên chỉ bị trộn bão hòa.
 */
export function tmMonsterColor(c: Node): Node {
  const rgb = c as ReturnType<typeof vec3>;
  const d = mix(vec3(luminance(rgb)), rgb, TM_MON_SAT);
  const red = max(d.x.sub(max(d.y, d.z)), float(0));
  const t = red.div(max(d.x, float(1e-3))).mul(TM_MON_RED_DESAT).min(1);
  const o = vec3(d.x, d.y.add(red.mul(TM_MON_OCHRE)), d.z);
  return mix(o, vec3(luminance(o)), t);
}
