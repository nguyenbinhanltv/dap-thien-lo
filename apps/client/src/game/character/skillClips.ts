// Bảng động tác chiêu của nhân vật v4: MỌI động tác là clip Tripo (07/12: đã gỡ pose IK `pose_*`, bộ kt và dữ liệu `packages/content/data/poses`).
// Thuần dữ liệu (không three, không content) để sân khấu, Biển Quái, phòng tập và test dùng chung. SSOT: docs/handbook/chr-v4.md mục "Clip chiến đấu idle".
//
// Tên clip (08/12): một cấu trúc `<nhóm>_<tên>` (`base_`, `atk_`, `move_`, `skill_`, `ult_`, `react_`, `cue_`; docs/handbook/chr-v4.md mục "Tên clip").
// MỘT bảng clip cho mọi nhân vật (08/12): Kiếm tu nam/nữ và Lâm Thồn có CÙNG danh sách clip (pipeline `chr-v4.ts` retarget clip Tripo riêng Kiếm tu
// sang rig Lâm Thồn và kiểm danh sách bằng nhau), chỉ model khác; nên không còn đường lùi theo model hay theo hướng tu. Đã bỏ bốn clip đòn cũ
// `atk_old_1..3`, `ult_old` và clip riêng cũ của Lâm Thồn (`ult_co_chi`).
//
// Chiêu → clip ở `SKILL_CLIP_BORROW`. Khi có clip mới: đưa clip vào thư viện (docs/handbook/chr-v4.md) rồi sửa đúng MỘT dòng của bảng thành tên clip đó.

/** Đứng nghỉ (trạng thái `idle`): clip `base_idle` (mọi thư viện; nữ có bản nữ riêng cùng tên). */
export const BASE_IDLE = 'base_idle';
/** Thế thủ (trạng thái `combatIdle`), cũng là nền mà clip một lần quay về. */
export const BASE_GUARD = 'base_guard';

/**
 * Ba đòn thường (chuỗi `skl_phi_kiem`, mọi hướng tu): id động tác `perform` → clip Tripo riêng Kiếm tu `atk_*` (08/12), soạn ở nhịp thật (khung trúng
 * ≈ `BASIC_HIT` ở nhịp 1, phát nguyên clip; `tripoV4.ts#basicMoveClip`). Mọi thư viện có (Lâm Thồn từ 08/12).
 */
export const BASIC_MOVES: Readonly<Record<string, string>> = {
  phi_kiem: 'atk_1',
  phi_kiem_2: 'atk_2',
  phi_kiem_3: 'atk_3',
};
/** Id động tác `perform` của đòn thứ `n` (0, 1, 2…) trong chuỗi đòn thường. */
export const BASIC_MOVE_IDS: readonly string[] = Object.keys(BASIC_MOVES);
export const basicMoveOf = (n = 0): string => BASIC_MOVE_IDS[((n % 3) + 3) % 3]!;
/** Khung trúng (giây) mà clip đòn thường được căn vào: trùng `hitAt` các đòn của `skl_phi_kiem` (skills.json, test kiểm). */
export const BASIC_HIT = 0.26;

/**
 * Clip chạy theo hướng (T3 08/12; mọi thư viện): trạng thái nền `back` / `strafeL` / `strafeR` (`states.ts`, chọn theo hướng đi so với hướng mặt).
 * Thư viện thiếu thì lùi về clip chạy tới (`FALLBACK`; chạy lùi phát ngược, #C69).
 */
export const DIR_LOCO_CLIPS = { back: 'move_run_back', strafeL: 'move_strafe_l', strafeR: 'move_strafe_r' } as const;
/** Clip quay tại chỗ 90° (T3; đã bỏ phần quay quanh trục đứng: thân giữ hướng, chân bước xoay; tổng góc ở `tripoV4Clips.json` `turn`). Game CHƯA phát (hướng mặt do sân khấu quay). */
export const TURN_CLIPS = { left: 'move_turn_l', right: 'move_turn_r' } as const;

/** Clip lướt: chiêu `kind: 'dash'` không có dòng trong `SKILL_CLIP_BORROW`. */
export const DASH_CLIP = 'move_dodge';
/** Tuyệt chiêu (mọi hướng tu, 08/12: Lâm Thồn dùng chung clip Kiếm tu thay `ult_co_chi`). */
export const ULT_CLIP = 'ult_van_kiem';
/** Clip của chiêu lạ (không có dòng trong `SKILL_CLIP_BORROW`, không phải lướt / tuyệt chiêu): nhát chém đơn đầu chuỗi đòn thường. */
export const SKILL_CLIP_DEFAULT = 'atk_1';

/**
 * Chiêu (không phải tuyệt chiêu) → clip. Clip Tripo riêng `skill_*` (T1 + T2 + T3 08/12, plan docs/prompts/kiem-tu-anim.md) soạn ở nhịp thật (khung
 * trúng = `hitAt` mô phỏng ở nhịp 1; chiêu khác `hitAt` thì `idleClipTiming` đổi nhịp, kẹp [0,8; 2,2]). Chiêu `kind: 'dash'` không có dòng ở đây phát
 * `DASH_CLIP`. Chiêu chung (không công pháp) dùng chung cho Kiếm tu và Lâm Thồn. Chiêu Tuyệt Thức Quyết (Lâm Thồn) chưa có clip riêng: dùng clip Kiếm tu
 * gần nhất theo kiểu động tác và khung trúng (bảng ở docs/handbook/chr-v4.md mục "Lâm Thồn dùng clip Kiếm tu").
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
  // chiêu "tuyệt chiêu thứ hai": đòn nặng, khác clip tuyệt chiêu thật
  skl_thien_kiem_hoa_hinh: 'skill_hoa_hinh',
  // chiêu lướt `kind: 'dash'` có clip riêng (T2 08/12): bảng thắng `DASH_CLIP` (`idleClipFor`)
  skl_kiem_anh_bo: 'skill_kiem_anh_bo',
  skl_nghich_kiem_chuyen_phong: 'skill_nghich_kiem',
  // chiêu của tư thế Ngự Kiếm Trận: dùng lại clip của chiêu thường cùng hình (plan mục 3.3)
  skl_tran_kiem: 'skill_tran_kiem',
  skl_tran_kiem_tram: 'skill_kiem_khi_tram',
  skl_tran_kiem_vu: 'skill_thien_kiem_vu',
  // Lâm Thồn (Tuyệt Thức Quyết, 08/12): clip Kiếm tu gần nhất theo kiểu động tác + khung trúng (chiêu `hitAt` / clip `hitAt` ở nhịp 1)
  skl_mai_hoa_phong_an: 'skill_thuan_di', // phóng một nhát kiếm ảnh nhanh 0,2 / nhát chém ngang bật tới 0,2
  skl_ngung_than_an: 'skill_tran_kiem', // đóng ấn định thần một kẻ 0,25 / đâm kiếm chỉ tay trái 0,267
  skl_ho_phong_hoan_vu: 'skill_ngu_kiem_tran', // dựng trận gió mưa 0,36 / tay trái vẽ vòng trận 0,4
  skl_phong_anh_bo: 'skill_kiem_anh_bo', // lướt: cùng số liệu với Kiếm Ảnh Bộ (dist 8, stop 1,8)
};

/** Clip của một chiêu thường theo id; chiêu lạ → `SKILL_CLIP_DEFAULT`. */
export const borrowedClipOf = (skillId: string | undefined): string => (skillId && SKILL_CLIP_BORROW[skillId]) || SKILL_CLIP_DEFAULT;
