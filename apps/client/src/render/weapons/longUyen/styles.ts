// Bảng màu bốn phong cách của "Âm Dương Long Uyên Kiếm" (kiếm Kiếm tu, PR4 kế hoạch chế độ hành động). Chỉ lấy phần màu của VŨ KHÍ + VFX từ bản nguồn
// WebGL của người dùng; nền, sương, đất, đèn, bloom của bản nguồn bị bỏ (sân khấu game có hậu kỳ riêng).
//
// Đỏ trong `khackim` (chu sa) và `uminh` (huyết sát) là NGOẠI LỆ người dùng duyệt (mỹ phẩm tự chọn, HPL2 không áp cho tùy chọn này); mặc định là `thuymac`.
// PR9 (thái cực trận + tung chiêu 3 pha) đọc `ripple`, `runeRing`, `slash`, `slashAdditive` từ đây.

export const LONG_UYEN_STYLE_KEYS = ['thuymac', 'donghua', 'khackim', 'uminh'] as const;
export type LongUyenStyleKey = (typeof LONG_UYEN_STYLE_KEYS)[number];
export const DEFAULT_LONG_UYEN_STYLE: LongUyenStyleKey = 'thuymac';

export interface LongUyenStyle {
  /** Phong cách sáng (giấy tuyên): hào quang/hạt dương trộn thường thay vì cộng sáng, rune/viền dịu hơn. */
  light: boolean;
  /** Kim loại rồng (hộ thủ, móng, thân rồng cuộn, đốc) và sắc tự phát của nó. */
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
  /** Cho PR9: sóng gợn + vòng phù văn của thái cực trận dưới đất, màu lưỡi trăng kiếm khí. */
  ripple: string;
  runeRing: string;
  slash: string;
  slashAdditive: boolean;
}

export const LONG_UYEN_STYLES: Readonly<Record<LongUyenStyleKey, Readonly<LongUyenStyle>>> = {
  thuymac: {
    light: true,
    metal: '#2d3130',
    metalEmissive: '#000000',
    accent: '#b6a15a',
    hilt: '#1a1d1c',
    tassel: '#1e2221',
    bladeYang: '#ece7dc',
    bladeYin: '#181c1b',
    bladeRune: '#b6a15a',
    bladeEdge: '#ffffff',
    auraYang: '#b6a15a',
    auraYin: '#1b1f1e',
    additive: false,
    particleYang: '#b6a15a',
    particleYin: '#1b1f1e',
    ripple: '#1e2221',
    runeRing: '#b6a15a',
    slash: '#1e2221',
    slashAdditive: false,
  },
  donghua: {
    light: false,
    metal: '#dce6f2',
    metalEmissive: '#112233',
    accent: '#80f5ff',
    hilt: '#0e131b',
    tassel: '#161e29',
    bladeYang: '#b8f3ff',
    bladeYin: '#090d14',
    bladeRune: '#80f5ff',
    bladeEdge: '#e0fcff',
    auraYang: '#80f5ff',
    auraYin: '#06080d',
    additive: true,
    particleYang: '#80f5ff',
    particleYin: '#080c12',
    ripple: '#80f5ff',
    runeRing: '#b8f3ff',
    slash: '#80f5ff',
    slashAdditive: true,
  },
  khackim: {
    light: false,
    metal: '#d4af37',
    metalEmissive: '#2e2005',
    accent: '#c0392b',
    hilt: '#17110d',
    tassel: '#7a1c14',
    bladeYang: '#e5c76b',
    bladeYin: '#100d0a',
    bladeRune: '#ffcf5c',
    bladeEdge: '#ffe699',
    auraYang: '#d4af37',
    auraYin: '#120d08',
    additive: true,
    particleYang: '#ffd166',
    particleYin: '#1c120b',
    ripple: '#d4af37',
    runeRing: '#c0392b',
    slash: '#d4af37',
    slashAdditive: true,
  },
  uminh: {
    light: false,
    metal: '#3a2228',
    metalEmissive: '#3b0612',
    accent: '#ff2a4b',
    hilt: '#16070b',
    tassel: '#660c1b',
    bladeYang: '#f2e9ed',
    bladeYin: '#170408',
    bladeRune: '#ff2a4b',
    bladeEdge: '#ff6b81',
    auraYang: '#ff2a4b',
    auraYin: '#0d0306',
    additive: true,
    particleYang: '#ff2a4b',
    particleYin: '#f2e9ed',
    ripple: '#ff2a4b',
    runeRing: '#f2e9ed',
    slash: '#ff2a4b',
    slashAdditive: true,
  },
};

export function isLongUyenStyle(v: unknown): v is LongUyenStyleKey {
  return typeof v === 'string' && (LONG_UYEN_STYLE_KEYS as readonly string[]).includes(v);
}
