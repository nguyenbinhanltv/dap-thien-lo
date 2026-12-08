// Bảng động tác chiêu của nhân vật v4: MỌI động tác là clip Tripo (07/12: đã gỡ pose IK `pose_*`, bộ kt và dữ liệu `packages/content/data/poses`).
// Thuần dữ liệu (không three, không content) để sân khấu, Biển Quái, phòng tập và test dùng chung. SSOT: docs/handbook/chr-v4.md mục "Clip chiến đấu idle".
//
// Chiêu chưa có clip riêng MƯỢN TẠM một clip đòn của Tripo (`SKILL_CLIP_BORROW`), chờ clip riêng cho từng chiêu (đợt T1 08/12: 5 chiêu P1, ba đòn
// thường, tuyệt chiêu Kiếm tu đã có clip `kt_*`). Khi có clip mới: đưa clip vào thư viện (docs/handbook/chr-v4.md) rồi sửa đúng MỘT dòng của bảng thành
// tên clip đó; model nào thiếu clip thì tự lùi về `BORROW_FALLBACK` (xem `idleClipFor` / `castClipOf`), không phải sửa chỗ khác.

/**
 * Ba đòn thường (chuỗi `skl_phi_kiem`, mọi hướng tu): id động tác `perform` → clip Tripo. Clip Tripo riêng của Kiếm tu `kt_atk_*` (08/12) soạn ở nhịp
 * thật (khung trúng 0,26 s ở nhịp 1, phát nguyên clip); model thiếu (Lâm Thồn) lùi về clip đòn chung `BASIC_FALLBACK` (cắt + đổi nhịp,
 * `tripoV4.ts#basicAttackClip`).
 */
export const BASIC_MOVES: Readonly<Record<string, string>> = {
  phi_kiem: 'kt_atk_1',
  phi_kiem_2: 'kt_atk_2',
  phi_kiem_3: 'kt_atk_3',
};
/** Clip đòn thường chung (mọi thư viện có) thay `BASIC_MOVES` khi model thiếu clip riêng; clip chung phát cắt + đổi nhịp `V4_ATK_RATE`. */
export const BASIC_FALLBACK: Readonly<Record<string, string>> = { kt_atk_1: 'attack', kt_atk_2: 'attack_2', kt_atk_3: 'attack_3' };
/** Id động tác `perform` của đòn thứ `n` (0, 1, 2…) trong chuỗi đòn thường. */
export const BASIC_MOVE_IDS: readonly string[] = Object.keys(BASIC_MOVES);
export const basicMoveOf = (n = 0): string => BASIC_MOVE_IDS[((n % 3) + 3) % 3]!;
/** Khung trúng (giây) mà clip đòn thường được căn vào: trùng `hitAt` các đòn của `skl_phi_kiem` (skills.json, test kiểm). */
export const BASIC_HIT = 0.26;

/** Clip lướt: chiêu `kind: 'dash'` (Kiếm Ảnh Bộ, Nghịch Kiếm Chuyển Phong, Phong Ảnh Bộ) và các chiêu lướt-chém trong `SKILL_CLIP_BORROW`. */
export const DASH_CLIP = 'dodge';
/** Tuyệt chiêu theo hướng tu (clip Tripo riêng). Kiếm tu: `kt_ult_van_kiem` (08/12); model thiếu thì lùi `ULT_FALLBACK`. */
export const ULT_CLIP: Readonly<Record<string, string>> = { kiem_tu: 'kt_ult_van_kiem', tuyet_thuc: 'ult_co_chi' };
/** Clip tuyệt chiêu dự phòng khi model thiếu clip của `ULT_CLIP` (clip chung mọi thư viện có). */
export const ULT_FALLBACK = 'ult_kiem';
/** Clip mượn khi bảng không có chiêu, hoặc model thiếu clip được ghi trong bảng. */
export const BORROW_FALLBACK = 'attack';

/**
 * Chiêu (không phải tuyệt chiêu, không phải `kind: 'dash'`) → clip. Clip Tripo riêng `kt_*` (08/12, plan docs/prompts/kiem-tu-anim.md) soạn ở nhịp thật
 * (khung trúng = `hitAt` mô phỏng ở nhịp 1); model thiếu clip (Lâm Thồn không có `kt_*`) tự lùi `BORROW_FALLBACK`.
 * Phần còn lại TẠM MƯỢN, CHỜ CLIP RIÊNG: `attack` (nhát chém đơn, khung trúng 0,7 s gốc) cho chiêu đơn mục tiêu nhanh; `attack_2` (quét rộng, 1,0 s)
 * cho chiêu vùng / hộ thể / hồi / trận / nhiều nhát; `attack_3` (đòn nặng 3 s, khung trúng 1,63 s) chỉ cho chiêu chậm có `hitAt` ≥ 0,5 s (chiêu nhanh
 * phát `attack_3` thì kẹp nhịp 2,2× vẫn trúng muộn ~0,74 s). Thuấn Di Trảm (lướt-chém) dùng clip lướt. Chiêu chung (không công pháp) dùng chung cho
 * Kiếm tu và Lâm Thồn.
 */
export const SKILL_CLIP_BORROW: Readonly<Record<string, string>> = {
  // chiêu chung (Kiếm tu + Lâm Thồn)
  skl_kiem_khi_tram: 'kt_kiem_khi_tram',
  skl_loi_dinh_nhat_kiem: 'kt_loi_dinh',
  skl_linh_khi_ho_the: 'attack_2',
  skl_thien_kiem_vu: 'kt_thien_kiem_vu',
  skl_hoi_nguyen_thuat: 'attack_2',
  // Kiếm tu (Lạc Kiếm Quyết)
  skl_phi_kiem_truy_hon: 'kt_phi_kiem_truy_hon',
  skl_thuan_di_tram: DASH_CLIP,
  skl_hoanh_kiem_pha_mach: 'kt_hoanh_kiem',
  skl_kiem_vu_tam_diep: 'attack_2',
  skl_phan_anh_kiem_anh: 'attack_2',
  skl_ngu_kiem_tran: 'attack_2',
  skl_kiem_dan_ban_menh: 'attack_3',
  // chiêu "tuyệt chiêu thứ hai" (trước là kt_ult2): đòn nặng, không dùng `ult_kiem` để tuyệt chiêu thật vẫn riêng
  skl_thien_kiem_hoa_hinh: 'attack_3',
  // chiêu của tư thế Ngự Kiếm Trận: dùng lại clip của chiêu thường cùng hình (plan mục 3.3)
  skl_tran_kiem: 'attack',
  skl_tran_kiem_tram: 'kt_kiem_khi_tram',
  skl_tran_kiem_vu: 'kt_thien_kiem_vu',
  // Lâm Thồn (Tuyệt Thức Quyết)
  skl_mai_hoa_phong_an: 'attack',
  skl_ngung_than_an: 'attack_2',
  skl_ho_phong_hoan_vu: 'attack_2',
};

/** Clip đòn chung mà chiêu chưa có clip riêng mượn tạm (và `dodge` cho chiêu lướt-chém). Clip ngoài tập này là clip riêng của chiêu. */
export const BORROW_POOL: ReadonlySet<string> = new Set(['attack', 'attack_2', 'attack_3', DASH_CLIP]);

/** Clip (mượn tạm) của một chiêu thường theo id; chiêu lạ → `BORROW_FALLBACK`. */
export const borrowedClipOf = (skillId: string | undefined): string => (skillId && SKILL_CLIP_BORROW[skillId]) || BORROW_FALLBACK;
/**
 * Clip `clip` mà chiêu thường phát là clip MƯỢN (clip đòn chung / lướt), không phải clip riêng của chiêu? Tuyệt chiêu và chiêu `kind: 'dash'` không
 * tính là mượn. Model thiếu clip riêng thì nơi gọi truyền clip đã lùi (`BORROW_FALLBACK`), nên vẫn ra mượn.
 */
export const isBorrowed = (clip: string, kind?: string, ult?: boolean): boolean => !ult && kind !== 'dash' && BORROW_POOL.has(clip);

/**
 * Clip Tripo riêng của một model thay clip chung CÙNG VAI khi thư viện của model có (tên clip giữ như trong GLB: Kiếm tu nữ có `kt_*`,
 * Kiếm tu nam low-poly có `kt_idle`). Trạng thái nền (`ClipMap`) và cue sân khấu (vào sân, thắng).
 */
export const OWN_STATE_CLIPS = { idle: 'kt_idle', combatIdle: 'kt_idle_combat', hit: 'kt_hit_l', death: 'kt_death' } as const;
export const OWN_CUE_CLIPS: Readonly<Record<string, string>> = { enter_arena: 'kt_enter', victory: 'kt_win' };
