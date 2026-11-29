// Thủy Mặc Kim Tuyến: tô nhân vật/quái. Hai bậc mực (bóng nhạt, sáng) thay ba bậc của Dạ Cảnh, kèm một NHẤN SÁNG mảnh ở phần vượt ngưỡng;
// bão hòa giảm để khớp giấy. Viền mực #262A29, bề dày co theo cỡ màn hình, không phát quang, không thêm draw call.
import { diffuseColor, float, luminance, mix, output, smoothstep, vec3, vec4 } from 'three/tsl';
import type * as THREE from 'three/webgpu';
import { THUYMAC } from './env';

/** Hai bậc sáng (tỉ lệ so với màu gốc) và ngưỡng chuyển; bậc bóng không xuống dưới 0,62 để thân luôn sáng hơn nét mực nền (viền không hòa vào nền). */
export const TM_LEVELS = [0.62, 1.0] as const;
export const TM_EDGE = 0.72;
export const TM_SOFT = 0.035;
/** Từ tỉ lệ sáng này trở lên cộng nguyên phần vượt (nhấn sáng mảnh ở mép đèn/rim), nhưng chặn trần để không cháy trên giấy. */
export const TM_HILITE = 1.18;
export const TM_HILITE_MAX = 1.35;
/** Mức giữ lại bão hòa của thân (1 = nguyên màu). */
export const TM_SAT = 0.78;

/** Bậc sáng (cùng công thức shader). Hàm thuần để kiểm. */
export function tmLevel(r: number): number {
  const x = Math.min(1, Math.max(0, (r - (TM_EDGE - TM_SOFT)) / (2 * TM_SOFT)));
  const s = x * x * (3 - 2 * x);
  const base = TM_LEVELS[0] + (TM_LEVELS[1] - TM_LEVELS[0]) * s;
  return base + Math.min(Math.max(0, r - TM_HILITE), TM_HILITE_MAX - TM_HILITE);
}

export function toonBandsThuymac(m: THREE.MeshStandardNodeMaterial): THREE.MeshStandardNodeMaterial {
  const lit = output.rgb;
  const base = luminance(diffuseColor.rgb).max(0.02);
  const r = luminance(lit).div(base);
  const banded = mix(float(TM_LEVELS[0]), float(TM_LEVELS[1]), smoothstep(TM_EDGE - TM_SOFT, TM_EDGE + TM_SOFT, r));
  const hi = r.sub(TM_HILITE).max(0).min(TM_HILITE_MAX - TM_HILITE);
  const k = banded.add(hi).div(r.max(0.02));
  const col = lit.mul(k);
  const l = luminance(col);
  m.outputNode = vec4(mix(vec3(l, l, l), col, TM_SAT), output.a);
  return m;
}

/** Viền mực của style. */
export const TM_INK_COLOR = parseInt(THUYMAC.ink.slice(1), 16);
/** Cỡ màn hình tham chiếu (chiều cao px) mà bề dày viền thiết kế cho; thấp hơn thì dày lên để còn đọc, cao hơn thì mảnh lại, kẹp trong [0,75; 1,6]. */
export const TM_INK_REF_H = 900;
export function tmInkScale(viewH: number): number {
  return Math.min(1.6, Math.max(0.75, TM_INK_REF_H / Math.max(1, viewH)));
}
