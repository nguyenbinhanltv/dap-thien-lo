// Thủy Mặc Kim Tuyến (`?style=thuymac`) — bảng màu VFX người chơi. Trên giấy xuyến sáng, VFX cộng sáng (additive) và viền trắng biến mất, nên bảng được
// đảo giá trị: THÂN = màu nguyên tố bão hòa thấp (bảng C của style-notes), VIỀN = bản đậm của thân (nét mực màu), LÕI = ngà sáng ngắn báo điểm đánh,
// ĐIỂM NHẤN = kim tuyến. Bảng của QUÁI giữ `accent` đỏ HPL2 (#FF1F3D) và không bị đổi: đỏ/cam chỉ dành cho vạch báo của địch.
import type { FxPalette } from '../../vfx/palette';

/** Mốc màu của style (concept C). */
export const TM = { paper: 0xf0eadf, wash: 0xa5aaa1, ink: 0x262a29, oxide: 0x647470, gold: 0xb6a15a } as const;
/** Nhóm atlas sprite của quái/tinh anh/boss (các nhóm còn lại là của người chơi, cảnh giới, môi trường): được bọc vành mực ở Thủy Mặc. */
export const TM_ENEMY_SPRITE_GROUPS: ReadonlySet<string> = new Set(['tinh', 'lam', 'guong', 'dong', 'kieu', 'hai']);
/** Mực dạng chuỗi hex cho `color()` của TSL. */
export const TM_INK_HEX = '#262a29';
/** Đỏ cảnh báo kẻ địch (HPL2). */
export const HPL2_RED = 0xff1f3d;
/** Lõi sáng ngắn: ngà ấm (không trắng thuần để khỏi chìm vào giấy mà vẫn sáng hơn thân). */
export const TM_CORE = 0xfff7e0;

/** Thân theo họ nguyên tố (style-notes, cột C). */
export const TM_ELEMENT = {
  kiem: 0x316a87,
  moc: 0x527658,
  thuy: 0x457998,
  hoa: 0x8b7930,
  tho: 0x786a49,
  loi: 0x6b5391,
  /** Mực thép (Đao tu): xám than, không lam (concept: mực đen/xám đậm + loang #A5AAA1). */
  kim: 0x4a5452,
  /** Hồn tu: xám lục u (tro lạnh), không lam. */
  hon: 0x5d6a64,
} as const;
export type TmElement = keyof typeof TM_ELEMENT;

const rgb = (h: number): [number, number, number] => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const pack = (r: number, g: number, b: number): number => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);

/** Hue (độ, 0–360) và độ bão hòa/giá trị HSV của màu hex. */
export function hsv(h: number): { h: number; s: number; v: number } {
  const [r, g, b] = rgb(h).map((x) => x / 255) as [number, number, number];
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  let hue = 0;
  if (d > 0) {
    if (mx === r) hue = ((g - b) / d) % 6;
    else if (mx === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return { h: hue, s: mx === 0 ? 0 : d / mx, v: mx };
}

/** Họ nguyên tố gần nhất theo hue của thân gốc: lam ngọc → kiếm, lục → mộc, lam → thủy, vàng/hổ phách/đỏ → hỏa, nâu → thổ, tím → lôi. */
export function elementOfBody(body: number): TmElement {
  const { h, s } = hsv(body);
  if (s < 0.18) return 'kim';
  if (h >= 255 && h < 335) return 'loi';
  if (h >= 75 && h < 165) return 'moc';
  if (h >= 165 && h < 195) return 'kiem';
  if (h >= 195 && h < 255) return 'thuy';
  // 335–75: đỏ, cam, vàng, nâu. Vàng sáng (v cao, s cao) là hỏa; nâu trầm là thổ.
  const x = hsv(body);
  return x.v < 0.62 || x.s < 0.5 ? 'tho' : 'hoa';
}

/** Nhân độ sáng (tuyến tính trên kênh sRGB): dùng làm nét viền đậm của thân. */
export function darken(c: number, k: number): number {
  const [r, g, b] = rgb(c);
  return pack(r * k, g * k, b * k);
}

/** Khóa bảng của VẠCH BÁO/FX kẻ địch (quái, boss, hai mặt Phủ Chủ, ải kiếp): mang accent đỏ cảnh báo, giữ nguyên. */
export function isEnemyKey(key: string | undefined): boolean {
  return !!key && /^(mon_|face_|hit_dich$|suy_|hk_|kc_)/.test(key);
}

/** Khóa bảng (công pháp) → họ nguyên tố ép tay khi suy từ hue của thân cho ra họ sai (Lôi tu thân lam điện → phải tím; Đao tu xám → thép). */
const KEY_ELEMENT: Record<string, TmElement> = { cuu_tieu_loi_kinh: 'loi', liet_nhan_dao_kinh: 'kim', bat_dong_kim_than: 'tho', co_than_quyet: 'tho', tuyet_thuc_quyet: 'loi', dan_hon_kinh: 'hon', cam_che_kinh: 'kim', tran_sat: 'kim', tran_khon: 'kim', tran_sinhtu: 'kim', thanh_moc_dan_kinh: 'moc', duong_co_kinh: 'moc' };

const cache = new WeakMap<FxPalette, FxPalette>();
/** Bảng Thủy Mặc của một bảng gốc. Hàm thuần, kết quả nhớ theo đối tượng gốc. Bảng quái: chỉ làm thân bớt chói, đỏ cảnh báo giữ nguyên. */
export function thuymacPalette(p: FxPalette, key?: string): FxPalette {
  const hit = cache.get(p);
  if (hit) return hit;
  let out: FxPalette;
  if (isEnemyKey(key)) {
    // Thân quái bớt bão hòa, viền sáng thành bản đậm của thân để đọc trên giấy; accent (đỏ) giữ để vạch báo luôn rõ.
    // Thân quái tối xuống (≈0,4) để vùng nổ/vạch của quái đọc được trên giấy sáng (bản gốc sáng, chỉ nổi trên nền tối); accent đỏ HPL2 giữ nguyên.
    const body = darken(p.body, 0.4);
    out = { core: darken(p.body, 0.2), body, rim: darken(p.body, 0.28), accent: p.accent, shadow: TM.ink };
  } else {
    const body = TM_ELEMENT[(key && KEY_ELEMENT[key]) || elementOfBody(p.body)];
    // Lõi/viền đều là bản đậm của thân: các tầng của timeline dùng `core` làm lớp nền đậm, `rim` làm nét ngoài; ngà sáng chìm vào giấy nên không dùng ở đây.
    out = { core: darken(body, 0.45), body, rim: darken(body, 0.68), accent: TM.gold, shadow: TM.ink };
  }
  cache.set(p, out);
  return out;
}
