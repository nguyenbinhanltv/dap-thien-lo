/**
 * Hoa Trúc (bước 1, tên tệp khác HoaTruc.tsx vì Windows không phân biệt hoa/thường): hàm thuần chọn tranh vẽ cho bảng Nhân vật. Không đụng DOM, có test.
 * Quy tắc: một trang phục duy nhất (đồ đệ tử, từ 01/12); nam/nữ theo giới tính; nền theo cảnh giới;
 * kiếm theo mẫu kiếm đang mặc. Tên tệp khớp `apps/client/public/hoa-truc/<tên>.webp` (xem tools/hoa-truc/build.py).
 */
import { METHOD, pathOf } from '@dtl/content';

type RealmArt = 'nk' | 'tc' | 'kd' | 'na' | 'ht' | 'ab';
/** Đạo (theo vai trò công pháp): kiếm tu / hộ pháp / đan sư. */
export type DaoArt = 'kiem' | 'ho_phap' | 'dan_su';
type SwordArt = 'thanh_phong' | 'han_quang';

export interface PortraitPick {
  /** Tên tranh nhân vật: `de_tu_<nam|nu>`. */
  char: string;
  /** Tên tranh nền cảnh giới. */
  realm: string;
  sword: string | null;
  /** Tầng cảnh giới cao (Thiên Giai): 0 dưới Kết Đan, 1 Kết Đan, 2 Nguyên Anh, 3 Hóa Thần. */
  tier: 0 | 1 | 2 | 3 | 4;
  /** Đạo của công pháp đang tu: quyết định hào quang Nguyên Anh và pháp tướng Hóa Thần. */
  dao: DaoArt | null;
}

/** Nhóm cảnh giới → nền: Ngưng Khí ≤ 15 `nk`, Trúc Cơ 16–19 `tc`, Kết Đan 20–23 `kd`, Nguyên Anh 24–27 `na`, Hóa Thần ≥ 28 `ht`. */
export function realmArt(level: number): RealmArt {
  return level <= 15 ? 'nk' : level < 20 ? 'tc' : level < 24 ? 'kd' : level < 28 ? 'na' : level < 32 ? 'ht' : 'ab';
}

/** Tầng chồng hiệu ứng theo cảnh giới: 1 Kết Đan, 2 Nguyên Anh, 3 Hóa Thần, 4 Dị Biến (đỉnh, cấp tối đa). */
export function realmTier(level: number): 0 | 1 | 2 | 3 | 4 {
  return level >= 32 ? 4 : level >= 28 ? 3 : level >= 24 ? 2 : level >= 20 ? 1 : 0;
}

/** Mẫu kiếm 3D → lớp kiếm vẽ: nhóm kiếm lạnh (hàn) dùng kiếm băng, còn lại kiếm thanh phong. */
export function swordArt(model: string | undefined): SwordArt {
  return model && /han_/.test(model) ? 'han_quang' : 'thanh_phong';
}

export function pickPortrait(o: {
  gender: string;
  level: number;
  swordModel?: string;
  hasWeapon: boolean;
  method?: string;
}): PortraitPick {
  const g = o.gender === 'f' ? 'nu' : 'nam';
  return {
    char: `de_tu_${g}`,
    realm: `${['na', 'ht', 'ab'].includes(realmArt(o.level)) ? 'nen' : 'canh'}_${realmArt(o.level)}`,
    sword: o.hasWeapon ? `kiem_${swordArt(o.swordModel)}` : null,
    tier: realmTier(o.level),
    // VS-3: tranh đạo lấy từ hướng tu của công pháp (chỉ id công pháp có thật; chưa chọn thì không có).
    dao: (o.method && METHOD.has(o.method) && pathOf(o.method)?.art) || null,
  };
}
