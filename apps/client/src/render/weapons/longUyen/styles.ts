// Bảng màu bốn phong cách của "Âm Dương Long Uyên Kiếm" (kiếm Kiếm tu, PR4 + nâng cấp vòng #22). Chỉ lấy phần màu của VŨ KHÍ + VFX;
// nền, sương, đất, đèn, bloom do sân khấu game quản lý.
//
// Đỏ trong `khackim` (chu sa) và `uminh` (huyết sát) là NGOẠI LỆ người dùng duyệt (mỹ phẩm tự chọn, HPL2 không áp cho tùy chọn này); mặc định là `thuymac`.
// PR9 (thái cực trận + tung chiêu 3 pha) và bộ VFX Kiếm tu đọc bảng màu từ đây.

export const LONG_UYEN_STYLE_KEYS = ['thuymac', 'donghua', 'khackim', 'uminh'] as const;
export type LongUyenStyleKey = (typeof LONG_UYEN_STYLE_KEYS)[number];
export const DEFAULT_LONG_UYEN_STYLE: LongUyenStyleKey = 'thuymac';

export interface LongUyenStyle {
  /** Phong cách sáng (giấy tuyên): hào quang/hạt dương trộn thường thay vì cộng sáng, rune/viền dịu hơn. */
  light: boolean;
  /** Kim loại rồng (hộ thủ, mây lửa, thân rồng cuộn, đốc) và sắc tự phát của nó. */
  metal: string;
  metalEmissive: string;
  /** Viền kim/điểm nhấn (vành trong hộ thủ, vây lưng rồng, dây tua, hạt). */
  accent: string;
  hilt: string;
  tassel: string;
  /** Lưỡi: nửa dương, nửa âm, phù văn sống lưỡi, viền lưỡi. */
  bladeYang: string;
  bladeYin: string;
  bladeRune: string;
  bladeEdge: string;
  /** Hào quang hai tấm quanh lưỡi. */
  auraYang: string;
  auraYin: string;
  /** Hào quang + hạt dương cộng sáng (phong cách tối). */
  additive: boolean;
  particleYang: string;
  particleYin: string;
  /** Sóng gợn + vòng phù văn của thái cực trận dưới đất, màu lưỡi trăng kiếm khí. */
  ripple: string;
  runeRing: string;
  slash: string;
  slashAdditive: boolean;
}

export const LONG_UYEN_STYLES: Readonly<Record<LongUyenStyleKey, Readonly<LongUyenStyle>>> = {
  thuymac: {
    light: true,
    // Bạc cổ chạm mực: đủ sáng để thấy từng vảy rồng, mây lửa, khớp chuôi trên nền sáng mà vẫn giữ hồn Thủy Mặc
    metal: '#7c8280',
    metalEmissive: '#0c0e0d',
    accent: '#ccb368',
    hilt: '#1b1f1e',
    tassel: '#202423',
    bladeYang: '#f4f0e4',
    bladeYin: '#141817',
    bladeRune: '#d6be72',
    bladeEdge: '#ffffff',
    auraYang: '#f2ead4',
    auraYin: '#161a19',
    additive: false,
    particleYang: '#d6be72',
    particleYin: '#181c1b',
    ripple: '#1e2221',
    runeRing: '#c4ab60',
    slash: '#1e2221',
    slashAdditive: false,
  },
  donghua: {
    light: false,
    metal: '#dce7f4',
    metalEmissive: '#12263a',
    accent: '#6ef2ff',
    hilt: '#0d131d',
    tassel: '#182436',
    bladeYang: '#d4f6ff',
    bladeYin: '#080e19',
    bladeRune: '#7cf4ff',
    bladeEdge: '#eefcff',
    auraYang: '#7cf4ff',
    auraYin: '#070b14',
    additive: true,
    particleYang: '#82f5ff',
    particleYin: '#0b1220',
    ripple: '#7cf4ff',
    runeRing: '#c4f6ff',
    slash: '#7cf4ff',
    slashAdditive: true,
  },
  khackim: {
    light: false,
    metal: '#e2bc52',
    metalEmissive: '#382406',
    accent: '#d93829',
    hilt: '#1a120c',
    tassel: '#8a1e15',
    bladeYang: '#f7df8a',
    bladeYin: '#120d08',
    bladeRune: '#ffd86b',
    bladeEdge: '#fff1bd',
    auraYang: '#e8c156',
    auraYin: '#160f09',
    additive: true,
    particleYang: '#ffda73',
    particleYin: '#22150b',
    ripple: '#e2bc52',
    runeRing: '#d93829',
    slash: '#e2bc52',
    slashAdditive: true,
  },
  uminh: {
    light: false,
    metal: '#643c48',
    metalEmissive: '#4d0818',
    accent: '#ff284b',
    hilt: '#17060b',
    tassel: '#780e20',
    bladeYang: '#f6edf0',
    bladeYin: '#140307',
    bladeRune: '#ff3355',
    bladeEdge: '#ff7a90',
    auraYang: '#ff2e52',
    auraYin: '#120307',
    additive: true,
    particleYang: '#ff3355',
    particleYin: '#f6edf0',
    ripple: '#ff284b',
    runeRing: '#f6edf0',
    slash: '#ff284b',
    slashAdditive: true,
  },
};

export function isLongUyenStyle(v: unknown): v is LongUyenStyleKey {
  return typeof v === 'string' && (LONG_UYEN_STYLE_KEYS as readonly string[]).includes(v);
}
