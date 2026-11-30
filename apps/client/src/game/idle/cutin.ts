// Cut-in tuyệt chiêu của nhân vật có tranh riêng (hiện: Lâm Thồn, hướng Tuyệt Thức Kiếm Tu). Lớp UI/phát lại, không đụng mô phỏng.
// Luật (người dùng chốt 30/11): bản ĐẦY ĐỦ (≤ 2 s, tranh ngang) chỉ ở tuyệt chiêu ĐẦU TIÊN mỗi trận và mọi tuyệt chiêu khi đánh Ải Chủ;
// các lần sau là bản GỌN (≈ 0,6 s, ấn triện + tên chiêu). Nút tắt ở Thiết Lập (`idleSettings.cutin`): tắt thì không hiện gì.
import { ASSET_BASE } from '../../base/assetBase';

export type CutinMode = 'full' | 'compact';

export const CUTIN_FULL_SEC = 1.8;
export const CUTIN_COMPACT_SEC = 0.6;

/** Tranh cut-in theo hướng tu (hướng không có tranh thì không có cut-in). */
export const CUTIN_ART: Readonly<Record<string, string>> = { tuyet_thuc: 'lam_thon_ult.4d4253d04d.webp' };

export const cutinArtUrl = (path: string | undefined): string | undefined => {
  const f = path ? CUTIN_ART[path] : undefined;
  return f ? `${ASSET_BASE}assets/cutin/${f}` : undefined;
};

export interface CutinCtx {
  enabled: boolean;
  /** Trận Ải Chủ. */
  boss: boolean;
  /** Số tuyệt chiêu của phe ta đã ra trong trận này (trước lần này). */
  ultsSeen: number;
}

/** Hiện cut-in kiểu nào (null = không hiện). */
export function cutinMode(c: CutinCtx): CutinMode | null {
  if (!c.enabled) return null;
  return c.boss || c.ultsSeen === 0 ? 'full' : 'compact';
}

export const cutinSeconds = (m: CutinMode): number => (m === 'full' ? CUTIN_FULL_SEC : CUTIN_COMPACT_SEC);
