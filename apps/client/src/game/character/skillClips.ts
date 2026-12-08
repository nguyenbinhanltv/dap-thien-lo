// Bảng động tác chiêu của nhân vật v4: MỌI động tác là clip Tripo (07/12: đã gỡ pose IK `pose_*`, bộ kt và dữ liệu `packages/content/data/poses`).
// Thuần dữ liệu (không three, không content) để sân khấu, Biển Quái, phòng tập và test dùng chung. SSOT: docs/handbook/chr-v4.md mục "Clip chiến đấu idle".
//
// Tên clip (08/12): một cấu trúc `<nhóm>_<tên>` (`base_`, `atk_`, `move_`, `skill_`, `ult_`, `react_`, `cue_`; docs/handbook/chr-v4.md mục "Tên clip").
// Thư viện theo nhân vật nên clip riêng của model và clip chung cùng vai MANG CÙNG TÊN (clip riêng thắng trong thư viện của model đó): không còn bảng
// "clip riêng thay clip chung" ở client. Chỉ còn lùi khi model THIẾU hẳn một vai (Lâm Thồn chưa có đòn thường / chiêu / tuyệt chiêu Kiếm tu riêng).
//
// Chiêu chưa có clip riêng MƯỢN TẠM một clip đòn cũ (`SKILL_CLIP_BORROW`, kho `atk_old_*`), chờ clip riêng `skill_<tên>`. Khi có clip mới: đưa clip vào
// thư viện (docs/handbook/chr-v4.md) rồi sửa đúng MỘT dòng của bảng thành tên clip đó; model nào thiếu clip thì tự lùi về `BORROW_FALLBACK` (xem
// `idleClipFor` / `castClipOf`), không phải sửa chỗ khác.

/** Đứng nghỉ (trạng thái `idle`): clip `base_idle` nếu thư viện có (Kiếm tu nam/nữ từ T2 08/12), không thì thế thủ `BASE_GUARD` (Lâm Thồn). */
export const BASE_IDLE = 'base_idle';
/** Thế thủ (trạng thái `combatIdle`), cũng là nền mà clip một lần quay về. */
export const BASE_GUARD = 'base_guard';

/**
 * Ba đòn thường (chuỗi `skl_phi_kiem`, mọi hướng tu): id động tác `perform` → clip Tripo. Clip Tripo riêng của Kiếm tu `atk_*` (08/12) soạn ở nhịp
 * thật (khung trúng 0,26 s ở nhịp 1, phát nguyên clip); model thiếu (Lâm Thồn) lùi về clip đòn cũ `BASIC_FALLBACK` (cắt + đổi nhịp,
 * `tripoV4.ts#basicAttackClip`).
 */
export const BASIC_MOVES: Readonly<Record<string, string>> = {
  phi_kiem: 'atk_1',
  phi_kiem_2: 'atk_2',
  phi_kiem_3: 'atk_3',
};
/** Clip đòn cũ (mọi thư viện có) thay `BASIC_MOVES` khi model thiếu clip đòn thường; phát cắt + đổi nhịp `V4_ATK_RATE`. */
export const BASIC_FALLBACK: Readonly<Record<string, string>> = { atk_1: 'atk_old_1', atk_2: 'atk_old_2', atk_3: 'atk_old_3' };
/** Id động tác `perform` của đòn thứ `n` (0, 1, 2…) trong chuỗi đòn thường. */
export const BASIC_MOVE_IDS: readonly string[] = Object.keys(BASIC_MOVES);
export const basicMoveOf = (n = 0): string => BASIC_MOVE_IDS[((n % 3) + 3) % 3]!;
/** Khung trúng (giây) mà clip đòn thường được căn vào: trùng `hitAt` các đòn của `skl_phi_kiem` (skills.json, test kiểm). */
export const BASIC_HIT = 0.26;

/**
 * Clip chạy theo hướng (T3 08/12, riêng Kiếm tu): trạng thái nền `back` / `strafeL` / `strafeR` (`states.ts`, chọn theo hướng đi so với hướng mặt).
 * Thư viện thiếu (Lâm Thồn) thì lùi về clip chạy tới (`FALLBACK`; chạy lùi phát ngược, #C69).
 */
export const DIR_LOCO_CLIPS = { back: 'move_run_back', strafeL: 'move_strafe_l', strafeR: 'move_strafe_r' } as const;
/** Clip quay tại chỗ 90° (T3, riêng Kiếm tu; đã bỏ phần quay quanh trục đứng: thân giữ hướng, chân bước xoay; tổng góc ở `tripoV4Clips.json` `turn`). Game CHƯA phát (hướng mặt do sân khấu quay). */
export const TURN_CLIPS = { left: 'move_turn_l', right: 'move_turn_r' } as const;

/** Clip lướt: chiêu `kind: 'dash'` chưa có clip riêng trong `SKILL_CLIP_BORROW` (Phong Ảnh Bộ của Lâm Thồn), và clip lùi khi model thiếu clip riêng của chiêu lướt. */
export const DASH_CLIP = 'move_dodge';
/** Tuyệt chiêu theo hướng tu (clip Tripo riêng). Kiếm tu: `ult_van_kiem` (08/12); model thiếu thì lùi `ULT_FALLBACK`. */
export const ULT_CLIP: Readonly<Record<string, string>> = { kiem_tu: 'ult_van_kiem', tuyet_thuc: 'ult_co_chi' };
/** Clip tuyệt chiêu dự phòng khi model thiếu clip của `ULT_CLIP` (tuyệt chiêu cũ, mọi thư viện có). */
export const ULT_FALLBACK = 'ult_old';
/** Clip mượn khi bảng không có chiêu, hoặc model thiếu clip được ghi trong bảng. */
export const BORROW_FALLBACK = 'atk_old_1';

/**
 * Chiêu (không phải tuyệt chiêu) → clip. Clip Tripo riêng `skill_*` (T1 + T2 08/12, plan docs/prompts/kiem-tu-anim.md) soạn ở nhịp thật (khung trúng =
 * `hitAt` mô phỏng ở nhịp 1); model thiếu clip (Lâm Thồn) tự lùi `BORROW_FALLBACK` (chiêu `kind: 'dash'`: lùi `DASH_CLIP`). Chiêu `kind: 'dash'` không có
 * dòng ở đây phát `DASH_CLIP`.
 * Phần còn lại TẠM MƯỢN, CHỜ CLIP RIÊNG: `atk_old_1` (nhát chém đơn, khung trúng 0,7 s gốc) cho chiêu đơn mục tiêu nhanh; `atk_old_2` (quét rộng,
 * 1,0 s) cho chiêu vùng / hộ thể / hồi / trận / nhiều nhát; `atk_old_3` (đòn nặng 3 s, khung trúng 1,63 s) chỉ cho chiêu chậm có `hitAt` ≥ 0,5 s
 * (chiêu nhanh phát `atk_old_3` thì kẹp nhịp 2,2× vẫn trúng muộn ~0,74 s). Thuấn Di Trảm (lướt-chém) dùng clip lướt. Chiêu chung (không công pháp)
 * dùng chung cho Kiếm tu và Lâm Thồn.
 */
export const SKILL_CLIP_BORROW: Readonly<Record<string, string>> = {
  // chiêu chung (Kiếm tu + Lâm Thồn)
  skl_kiem_khi_tram: 'skill_kiem_khi_tram',
  skl_loi_dinh_nhat_kiem: 'skill_loi_dinh',
  skl_linh_khi_ho_the: 'skill_ho_the',
  skl_thien_kiem_vu: 'skill_thien_kiem_vu',
  skl_hoi_nguyen_thuat: 'skill_hoi_nguyen',
  // Kiếm tu (Lạc Kiếm Quyết)
  skl_phi_kiem_truy_hon: 'skill_phi_kiem_truy_hon',
  skl_thuan_di_tram: 'skill_thuan_di',
  skl_hoanh_kiem_pha_mach: 'skill_hoanh_kiem',
  skl_kiem_vu_tam_diep: 'skill_tam_diep',
  skl_phan_anh_kiem_anh: 'skill_phan_anh', // T3 08/12 (`kind: buff` chưa mô phỏng nên hiếm ra trận; Diễn Võ / phòng thử phát được)
  skl_ngu_kiem_tran: 'skill_ngu_kiem_tran',
  skl_kiem_dan_ban_menh: 'skill_kiem_dan',
  // chiêu "tuyệt chiêu thứ hai": đòn nặng, không dùng `ult_old` để tuyệt chiêu thật vẫn riêng
  skl_thien_kiem_hoa_hinh: 'skill_hoa_hinh',
  // hai chiêu lướt `kind: 'dash'` của Kiếm tu có clip riêng (T2 08/12): bảng thắng `DASH_CLIP` (`idleClipFor`); Phong Ảnh Bộ của Lâm Thồn không có dòng → `move_dodge`
  skl_kiem_anh_bo: 'skill_kiem_anh_bo',
  skl_nghich_kiem_chuyen_phong: 'skill_nghich_kiem',
  // chiêu của tư thế Ngự Kiếm Trận: dùng lại clip của chiêu thường cùng hình (plan mục 3.3)
  skl_tran_kiem: 'skill_tran_kiem',
  skl_tran_kiem_tram: 'skill_kiem_khi_tram',
  skl_tran_kiem_vu: 'skill_thien_kiem_vu',
  // Lâm Thồn (Tuyệt Thức Quyết)
  skl_mai_hoa_phong_an: 'atk_old_1',
  skl_ngung_than_an: 'atk_old_2',
  skl_ho_phong_hoan_vu: 'atk_old_2',
};

/** Clip đòn cũ mà chiêu chưa có clip riêng mượn tạm (và `move_dodge` cho chiêu lướt-chém). Clip ngoài tập này là clip riêng của chiêu. */
export const BORROW_POOL: ReadonlySet<string> = new Set(['atk_old_1', 'atk_old_2', 'atk_old_3', DASH_CLIP]);

/** Clip (mượn tạm) của một chiêu thường theo id; chiêu lạ → `BORROW_FALLBACK`. */
export const borrowedClipOf = (skillId: string | undefined): string => (skillId && SKILL_CLIP_BORROW[skillId]) || BORROW_FALLBACK;
/**
 * Clip `clip` mà chiêu thường phát là clip MƯỢN (clip đòn cũ / lướt), không phải clip riêng của chiêu? Tuyệt chiêu và chiêu `kind: 'dash'` không
 * tính là mượn. Model thiếu clip riêng thì nơi gọi truyền clip đã lùi (`BORROW_FALLBACK`), nên vẫn ra mượn.
 */
export const isBorrowed = (clip: string, kind?: string, ult?: boolean): boolean => !ult && kind !== 'dash' && BORROW_POOL.has(clip);
