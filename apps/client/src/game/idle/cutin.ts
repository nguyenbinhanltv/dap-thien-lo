// Cut-in tuyệt chiêu của nhân vật có tranh riêng (10 hướng: 9 hướng tu + Lâm Thồn/Tuyệt Thức). Lớp UI/phát lại, không đụng mô phỏng.
// Luật (người dùng chốt 30/11): bản ĐẦY ĐỦ (≤ 2 s, tranh ngang) chỉ ở tuyệt chiêu ĐẦU TIÊN mỗi trận và mọi tuyệt chiêu khi đánh Ải Chủ;
// các lần sau là bản GỌN (≈ 0,6 s, ấn triện + tên chiêu). Nút tắt ở Thiết Lập (`idleSettings.cutin`): tắt thì không hiện gì.
import { ASSET_BASE } from '../../base/assetBase';

export type CutinMode = 'full' | 'compact';

export const CUTIN_FULL_SEC = 1.8;
export const CUTIN_COMPACT_SEC = 0.6;

/** Tranh cut-in theo hướng tu (hướng không có tranh thì không có cut-in). */
export const CUTIN_ART: Readonly<Record<string, string>> = {
  tuyet_thuc: 'lam_thon_ult.4d4253d04d.webp',
  kiem_tu: 'kiem_tu_ult.1800ecae76.webp',
  the_tu: 'the_tu_ult.8cc447aae2.webp',
  dan_su: 'dan_su_ult.01714f7e66.webp',
  hon_tu: 'hon_tu_ult.e792bb34f9.webp',
  dao_tu: 'dao_tu_ult.d1263ad7e2.webp',
  co_than: 'co_than_ult.258c61ccf7.webp',
  co_tu: 'co_tu_ult.f7082a1705.webp',
  loi_tu: 'loi_tu_ult.188f3865e0.webp',
  cam_che_su: 'cam_che_su_ult.2f64efdbeb.webp',
};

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
