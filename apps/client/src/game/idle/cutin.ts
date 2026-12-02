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
  the_tu: 'the_tu_ult.8cc447aae2.webp',
  dan_su: 'dan_su_ult.01714f7e66.webp',
  hon_tu: 'hon_tu_ult.e792bb34f9.webp',
  dao_tu: 'dao_tu_ult.d1263ad7e2.webp',
  co_than: 'co_than_ult.258c61ccf7.webp',
  co_tu: 'co_tu_ult.f7082a1705.webp',
  loi_tu: 'loi_tu_ult.188f3865e0.webp',
  cam_che_su: 'cam_che_su_ult.2f64efdbeb.webp',
};

/**
 * Cut-in 3D của Kiếm tu theo demo v4 (camera bay tới sau lưng, nhìn vùng chiêu rồi về khung trận): thay tranh 2D. Khóa = chiêu, giá trị = thời lượng (s).
 * Phía mình mới có (Luận Đạo không chiếm camera vì đối thủ ra chiêu); nút Cut-in ở Thiết Lập tắt được.
 */
export const CUTIN_3D: Readonly<Record<string, number>> = {
  skl_van_kiem_quy_tong: 1.2,
  skl_thien_kiem_hoa_hinh: 1.1,
};
/** Camera giữa cut-in 3D: lùi sau người ra chiêu 3,8 m, lệch về phía camera 4,6 m, cao 2,2 m (demo: (−3,8; 2,2; 4,6) với địch ở +x, camera ở +z); nhìn vùng chiêu ở độ cao 6 m. */
export const CUTIN_3D_OFFSET = { back: 3.8, toCam: 4.6, up: 2.2, lookY: 6 } as const;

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

/** Bộ sinh số giả ngẫu nhiên xác định (LCG) cho hình dải mực và vảy kim: cùng seed thì cùng hình (ảnh chụp ổn định). */
function lcg(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/**
 * Mặt nạ dải mực "nét cọ khô" của cut-in (concept ns06): ảnh SVG (data URI) dùng làm `mask-image`, khung 1000×300 kéo giãn theo dải.
 * Hình nét cọ đầu thót nhọn (trái) - thân dày - đuôi xơ (phải); mép làm lởm chởm bằng `feTurbulence` + `feDisplacementMap`, tần số ngang thấp/dọc cao
 * cho các sợi xơ chạy dọc chiều nét như cọ khô. `pad` thu hình vào trong (lớp tranh nằm trong lớp mực). Xác định theo `seed`.
 */
export function brushMaskUrl(seed: number, pad = 0, rough = 46): string {
  const t = 26 + pad;
  const b = 274 - pad;
  const l = 10 + pad * 2.2;
  const r = 990 - pad * 1.6;
  const d =
    `M${l} ${150}C${l + 24} ${t + 36} ${l + 70} ${t + 8} ${220} ${t + 6}` +
    `S${r - 140} ${t - 6} ${r} ${t + 4}L${r - 30} ${150}L${r} ${b - 10}` +
    `C${r - 260} ${b} ${560} ${b + 4} ${300} ${b - 2}S${l + 40} ${b - 20} ${l} ${150}Z`;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 300' preserveAspectRatio='none'>` +
    `<filter id='f' x='-5%' y='-20%' width='110%' height='140%'><feTurbulence type='fractalNoise' baseFrequency='0.006 0.09' numOctaves='3' seed='${seed}'/>` +
    `<feDisplacementMap in='SourceGraphic' scale='${rough}' xChannelSelector='R' yChannelSelector='G'/></filter>` +
    `<path d='${d}' fill='black' filter='url(#f)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export interface CutinFlake {
  /** Vị trí xuất phát (% khung) dọc mép dải mực. */
  x: number;
  y: number;
  /** Cỡ (px), trễ (s, tỉ lệ thời lượng cut-in), hướng bay (px). */
  size: number;
  delay: number;
  dx: number;
  dy: number;
  /** true = giọt mực, false = vảy kim. */
  ink: boolean;
}

/** Vảy kim + giọt mực bắn ra từ hai mép dải (xác định theo `seed`). */
export function cutinFlakes(n: number, seed = 7): CutinFlake[] {
  const r = lcg(seed);
  const out: CutinFlake[] = [];
  for (let i = 0; i < n; i++) {
    const up = i % 2 === 0;
    const x = 8 + r() * 84;
    const ink = i % 3 === 0;
    out.push({
      x,
      y: up ? 22 + r() * 8 : 70 + r() * 8,
      size: ink ? 3 + r() * 6 : 5 + r() * 9,
      delay: 0.06 + r() * 0.22,
      dx: (r() - 0.3) * 90,
      dy: (up ? -1 : 1) * (30 + r() * 70),
      ink,
    });
  }
  return out;
}
