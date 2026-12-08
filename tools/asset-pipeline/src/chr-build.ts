// Nhân vật người chơi (Tripo, bộ xương 78 xương kiểu Tripo): dựng GLB thô (model + thư viện clip) của ba nhân vật.
//   pnpm chr:build            → assets/build/raw/{chr_kiem_tu_nam,chr_kiem_tu_nu,chr_lam_thon,anim_kiem_tu_nam,anim_kiem_tu_nu,anim_lam_thon}.glb
//                               + apps/client/src/game/character/tripoV4Clips.json (model do chr-tripo-model.ts dựng, gọi chung ở đây)
//   pnpm chr:build -- --list  → liệt kê clip khác nhau của rig nguồn clip (gộp bản trùng bit) và gợi ý ánh xạ theo tiền tố prompt
// Sau đó: pnpm assets:optimize --only <id> (từng id trên), pnpm assets:push.
// Nguồn: <DTL_ASSET_SOURCE>/3d/nhan-vat/{chr_kiem_tu_nam,chr_kiem_tu_nu,chr_lam_thon}/tripo/rig_lp.glb; clip chung từ `chr_kiem_tu_nam/tripo/rig_v04.glb`
// (`NAM_DONOR`), ánh xạ clip theo TÊN trong tools/asset-pipeline/data/chr-v4-clips.json. Xem docs/handbook/chr-v4.md.
// 08/12: tên asset không còn số phiên bản (`chr_v4_nam_lp` → `chr_kiem_tu_nam`…), bỏ bản chi tiết `?chr=hi` (nhóm `nam`, `nu`, `lt`).
//
// Mỗi giới: model (bỏ clip, giữ lưới + skin gốc) và thư viện clip riêng: cây xương trần + clip chọn lọc đặt tên theo clip game, lấy mẫu lại
// (30 fps), chỉ quay (+ dịch của Hip), bỏ track trùng thế nghỉ, khép vòng cho clip lặp, extras {loop, fps, hitAt, refSpeed}. Không dùng clip
// của giới này cho giới kia (khung quay xương hai giới khác nhau).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Document, NodeIO, type Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { ROOT } from './config.js';
import { TRIPO_FACE_DEG, bakeFacing, yawQ } from './chr-tripo-facing.js';
import { TRIPO_MODELS, buildTripoModel } from './chr-tripo-model.js';
import { type Q, type V, type Rig, forward, qangle, qinv, qmul, qnorm, qrot, qslerp, vlerp, vsub } from './chr-v4-math.js';

/** Mở đầu prompt Tripo → tên clip game (gợi ý khi `--list`; chỉ clip game còn dùng, 07/12 gỡ nhóm không chế độ nào phát). */
export const PROMPT_PREFIX: Array<[string, string]> = [
  ['Combat ready stance, standing upright', 'base_guard'],
  ['Calm walk cycle', 'base_walk'],
  ['Fast martial artist run', 'base_run'],
  ['Start in combat stance, quick compact forward roll', 'move_dodge'],
  ['Start in combat stance, small flinch', 'react_hit'],
  ['Start in combat stance, struck fatally', 'react_death'],
];

/*
 * Tên clip game (08/12): MỘT cấu trúc `<nhóm>_<tên>` cho mọi thư viện. Thư viện theo nhân vật nên tên không chứa giới/nhân vật; clip riêng của model
 * và clip chung cùng vai MANG CÙNG TÊN, clip riêng thắng trong thư viện của model đó. Nhóm: `base_` nền (`base_idle` đứng nghỉ: dành chỗ, chưa có
 * clip; `base_guard` thủ thế, `base_walk`, `base_run`), `atk_` đòn thường, `move_` di chuyển, `skill_` chiêu,
 * `ult_` tuyệt chiêu, `react_` phản ứng, `cue_` vào sân/thắng. Bảng đổi tên: docs/handbook/chr-v4.md mục "Tên clip".
 */
/** Clip lặp (khép vòng) và clip có khoảnh khắc đánh (hitAt). */
export const LOOP_CLIPS = new Set(['base_idle', 'base_guard', 'base_walk', 'base_run', 'react_stun', 'move_run_back', 'move_strafe_l', 'move_strafe_r']);
export const HIT_CLIPS = new Set([
  // clip Tripo P1 của Kiếm tu (08/12, docs/prompts/kiem-tu-anim.md): khung trúng đo ở nhịp 1,0 phải trùng `hitAt` chiêu ± 1/30 s
  'atk_1',
  'atk_2',
  'atk_3',
  'skill_kiem_khi_tram',
  'skill_thien_kiem_vu',
  'skill_phi_kiem_truy_hon',
  'skill_hoanh_kiem',
  'skill_loi_dinh',
  'ult_van_kiem',
  // đợt T2 (08/12): 10 chiêu P2
  'skill_ho_the',
  'skill_hoi_nguyen',
  'skill_tam_diep',
  'skill_kiem_dan',
  'skill_thuan_di',
  'skill_hoa_hinh',
  'skill_ngu_kiem_tran',
  'skill_tran_kiem',
  'skill_kiem_anh_bo',
  'skill_nghich_kiem',
  // đợt T3 (08/12)
  'skill_phan_anh',
]);
/*
 * Lâm Thồn (`ltlp`; 08/12): dùng ĐÚNG bộ clip của Kiếm tu nam (clip chung + mọi clip riêng `KT_EXTRA_CLIPS`, kể cả mốc đổi kiếm), retarget từ
 * rig nam lp `KT_RIG` sang rig Lâm Thồn; chỉ model khác. Thôi xuất clip riêng cũ của Lâm Thồn (`ult_co_chi` = `co_chi.glb`; trước đó `fly_hover`,
 * `tam_anh`): file nguồn trong `3d/nhan-vat/chr_lam_thon/tripo/clips/` giữ nguyên. `clipPlan` + kiểm cuối `buildChr` (`clipSetErrors`): mọi thư
 * viện (Lâm Thồn và Kiếm tu nữ) có đúng danh sách clip của thư viện Kiếm tu nam lp.
 */
/**
 * Clip Tripo riêng của Kiếm tu (nhóm `lp`): Tripo text_to_motion + retarget thẳng lên rig `rig_lp.glb` (cùng rig với model, khung chưa xoay hướng nên retarget
 * sang rig đã `bakeFacing`), ở `3d/nhan-vat/chr_kiem_tu_nam/tripo/clips/<file>` (tên file nguồn giữ như lúc tải, không theo tên clip game). `from`/`to`: cắt đoạn
 * (giây); `from` âm = giữ khung đầu thêm |from| giây (đẩy khung trúng về `hitAt` của chiêu khi Tripo ra đòn sớm); `noRoot`: bỏ chuyển dịch ngang của Hip;
 * `hitMin`: chỉ tìm khung trúng từ giây này (theo trục đã cắt) khi clip có nhiều đỉnh tốc độ tay gần bằng nhau.
 * Xuất sang `lp`, Lâm Thồn `ltlp` và nhóm nữ `nulp` (retarget theo góc thế giới; nhóm nữ giữ clip nữ cùng tên nếu có); `lpOnly`: chỉ nhóm `LP_GROUPS`.
 * Clip P1 (08/12): cắt sao cho khung trúng đo = `hitAt` chiêu ± 1/30 s, độ dài = độ dài đích (+1 khung). 08/12 bỏ `kt_idle.glb` (lỗi; file nguồn giữ
 * nguyên): đứng nghỉ dùng thế thủ `base_guard` cho tới khi có `base_idle` mới.
 * `atk_2`, `skill_phi_kiem_truy_hon` dùng bản v03 (08/12, prompt ngắn): `atk_2_v03.glb` giơ kiếm qua đầu + bước dài rồi quét ngang (đỉnh tay phải 0,83 s),
 * `phi_kiem_truy_hon_v03.glb` kéo tay trái rồi đâm kiếm chỉ thẳng trước ngang vai (đỉnh 0,53 s). Bản v01 (`kt_atk_2.glb`, `kt_phi_kiem_truy_hon.glb`) và
 * v02 (bị loại) còn trong thư mục nguồn.
 * Cắt lại 08/12 sau sửa hướng rig nguồn (`loadSource(..., TRIPO_FACE_DEG)`): khung trúng đo dời nên `atk_3`, `skill_thien_kiem_vu`, `skill_loi_dinh` dời `from`/`to`
 * (giữ độ dài) để `hitAt` lại trùng chiêu ± 1/30 s.
 * Đợt T2 (08/12): 10 chiêu P2 (cắt như P1; `hitMax`: chỉ tìm khung trúng TRƯỚC giây này, cho clip nhiều nhát mà nhát chiêu căn vào không phải nhát nhanh nhất)
 * và năm vai nền/phản ứng/sân khấu MANG CÙNG TÊN clip chung (`base_idle`, `react_hit`, `react_death`, `cue_enter`, `cue_win`): thư viện Kiếm tu bỏ clip chung
 * cùng tên (`buildChr`, không có hai animation trùng tên). `base_guard` GIỮ clip chung cũ (thế chuẩn của cổng G-khớp; bản T2 dáng quyền anh, không retarget).
 * Đợt T3 (08/12, docs/handbook/chr-v4.md mục "Clip riêng T3"): `skill_phan_anh`, cặp `react_knockdown` / `react_getup` (thay clip chung cùng tên, bỏ
 * `reverse`), ba clip chạy lặp `move_run_back` / `move_strafe_l` / `move_strafe_r` và hai clip quay tại chỗ `move_turn_l` / `move_turn_r`. Trường mới:
 * `rate` (lấy mẫu nguồn nhanh `rate` lần: clip chạy ngang Tripo bước ngắn, nhịp 1 chỉ ~1 đơn vị/s nên nén để nhịp phát ở 6 m/s không vượt trần 2,2);
 * `unYaw` (bỏ phần quay quanh trục đứng của Hip theo từng khung: clip quay tại chỗ thành "thân luôn nhìn +Z, chân bước xoay", hướng mặt do game quay
 * gốc, không quay hai lần; tổng góc ghi ở `turn`); `leadFrom` + `leadSec` (chèn trước clip `leadSec` giây nội suy từ khung CUỐI của clip `leadFrom`
 * cùng thư viện tới khung đầu clip này, kể cả vị trí Hip: đứng dậy nối liền tư thế nằm của hất ngã).
 */
export interface KtClip {
  file: string;
  from?: number;
  to?: number;
  noRoot?: boolean;
  lpOnly?: boolean;
  hitMin?: number;
  hitMax?: number;
  rate?: number;
  unYaw?: boolean;
  leadFrom?: string;
  leadSec?: number;
}
export const KT_EXTRA_CLIPS: Record<string, KtClip> = {
  // 07/12 thôi xuất `kt_run.glb` (Kiếm tu chạy bằng `base_run` từ #C54) và `kt_meditate.glb` (game idle không thiền).
  atk_1: { file: 'kt_atk_1.glb', from: -0.06, to: 0.69, noRoot: true },
  atk_2: { file: 'atk_2_v03.glb', from: 0.57, to: 1.32, noRoot: true },
  atk_3: { file: 'kt_atk_3.glb', from: 0.11, to: 1.01, noRoot: true },
  skill_kiem_khi_tram: { file: 'kt_kiem_khi_tram.glb', from: -0.06, to: 1.04, noRoot: true },
  skill_thien_kiem_vu: { file: 'kt_thien_kiem_vu.glb', from: 0.16, to: 1.31, noRoot: true },
  skill_phi_kiem_truy_hon: { file: 'phi_kiem_truy_hon_v03.glb', from: 0.23, to: 1.33, noRoot: true },
  skill_hoanh_kiem: { file: 'kt_hoanh_kiem.glb', from: -0.03, to: 1.17, noRoot: true },
  // Lôi Đình: tay phải có ba đỉnh tốc độ gần bằng nhau (~1,2 / 1,37 / 1,5 s sau cắt); nhát chém là đỉnh cuối, `hitMin` bỏ hai đỉnh đầu (nữ hi chọn nhầm 1,2 s).
  skill_loi_dinh: { file: 'kt_loi_dinh.glb', from: 0.06, to: 2.26, noRoot: true, hitMin: 1.4 },
  ult_van_kiem: { file: 'kt_ult_van_kiem.glb', from: -0.32, to: 0.88, noRoot: true },
  // ---- T2 (08/12): clip nguồn 1,97 s; khung trúng nguồn (đo tay, xem docs/handbook/chr-v4.md mục "Clip riêng T2") − `hitAt` chiêu = `from`
  // Hộ Thể: đẩy tay trái ra ~1,07 s (hai tay); tay phải có đỉnh nhỏ hơn ~0,83 s nằm trong 15% đầu cửa sổ
  skill_ho_the: { file: 'kt_skill_ho_the.glb', from: 0.69, to: 1.79, noRoot: true },
  // Hồi Nguyên: lật lòng bàn tay trái ra ~0,6 s (hai tay); đỉnh tay trái nhỏ hơn ~0,37 s bỏ bằng `hitMin`
  skill_hoi_nguyen: { file: 'kt_skill_hoi_nguyen.glb', from: 0.2, to: 1.35, noRoot: true, hitMin: 0.3 },
  // Tam Điệp: ba nhát tay phải ~0,43 / 0,87 / 1,13 s nguồn; mô phỏng trúng một lần ở `hitAt[0]` 0,2 nên căn NHÁT ĐẦU (`hitMax`), nhát 2/3 rơi 0,64 / 0,90 s
  skill_tam_diep: { file: 'kt_skill_tam_diep.glb', from: 0.23, to: 1.43, noRoot: true, hitMax: 0.35 },
  // Kiếm Đan: hất tay trái lên ~0,7 s (hai tay)
  skill_kiem_dan: { file: 'kt_skill_kiem_dan.glb', from: 0.2, to: 1.4, noRoot: true },
  // Thuấn Di: bật lao + chém ngang ~0,4 s
  skill_thuan_di: { file: 'kt_skill_thuan_di.glb', from: 0.2, to: 1.35, noRoot: true },
  // Hóa Hình: giơ kiếm qua đầu ~0,7 s, bật nhảy, đáp đất nặng + đâm kiếm xuống ~1,17 s; nhát chém giữa không trung ~0,8 s nhanh hơn nên `hitMin`
  skill_hoa_hinh: { file: 'kt_skill_hoa_hinh.glb', from: 0.57, to: 1.77, noRoot: true, hitMin: 0.5 },
  // Ngự Kiếm Trận: tay trái vẽ vòng nhanh ~0,5 s (hai tay)
  skill_ngu_kiem_tran: { file: 'kt_skill_ngu_kiem_tran.glb', from: 0.085, to: 1.285, noRoot: true },
  // Trận Kiếm: đâm kiếm chỉ tay trái ~0,73 s (hai tay); tay phải thu kiếm ~0,6 s gần bằng nên `hitMin`
  skill_tran_kiem: { file: 'kt_skill_tran_kiem.glb', from: 0.47, to: 1.42, noRoot: true, hitMin: 0.2 },
  // Kiếm Ảnh Bộ: lướt thấp (Hip nguồn trôi tới trước ~3,7 đơn vị: `noRoot` bắt buộc), đưa kiếm ra trước ~1,03 s, phanh ~1,4 s
  skill_kiem_anh_bo: { file: 'kt_skill_kiem_anh_bo.glb', from: 0.73, to: 1.83, noRoot: true },
  // Nghịch Kiếm: đâm thẳng như giáo ~0,73 s; vung ngược thu kiếm ~1,5 s (gần bằng) bỏ bằng `hitMax`
  skill_nghich_kiem: { file: 'kt_skill_nghich_kiem.glb', from: 0.415, to: 1.515, noRoot: true, hitMax: 0.6 },
  // vai nền/phản ứng/sân khấu (cùng tên clip chung, thay trong thư viện Kiếm tu; nữ: `base_idle` riêng ở `NU_EXTRA_CLIPS`)
  base_idle: { file: 'kt_base_idle.glb' },
  react_hit: { file: 'kt_react_hit.glb', noRoot: true },
  // chết: giữ dịch Hip (ngã ngửa ra sau; thân nằm cách chân), giữ khung cuối như clip chung
  react_death: { file: 'kt_react_death.glb' },
  // vào sân bản t2b (task 01a25454…): với kiếm qua vai phải ~0,25 s, vung xuống ~1,2 s, vào thế ~2,2 s
  cue_enter: { file: 'kt_cue_enter.glb', noRoot: true },
  // thắng: kiếm vòng trên đầu, tra kiếm qua vai phải (tay rời vai ~1,6 s), chào kiếm chỉ
  cue_win: { file: 'kt_cue_win.glb', noRoot: true },
  // ---- T3 (08/12): clip nguồn 1,47–1,97 s, mã task ở `t3_raw/tasks_t3.txt` cùng thư mục
  // Phân Anh Kiếm Ảnh: bước tạt sang phải, quét kiếm (đỉnh tay phải ~0,47 s nguồn; chiêu `hitAt` 0,4 → `from` 0,07), kết ở thế thấp chỉ kiếm về trước
  skill_phan_anh: { file: 'kt_skill_phan_anh.glb', from: 0.07, to: 1.27, noRoot: true },
  // hất ngã: ngã ngửa, chân hất lên, nằm yên từ ~1,5 s; cắt bớt đoạn nằm. `noRoot` (khác clip chung giữ dịch lùi ~0,5 đơn vị): nguồn đứng dậy bắt đầu
  // ngồi ĐÚNG chỗ đứng (Hip ở gốc), giữ dịch thì nằm lùi 0,5 rồi phải trượt về khi ngồi dậy
  react_knockdown: { file: 'kt_react_knockdown.glb', to: 1.6, noRoot: true },
  // đứng dậy: nguồn bắt đầu NGỒI (không nằm) → chèn 0,3 s nội suy từ khung cuối `react_knockdown` (nằm) về thế ngồi; không đảo thời gian như clip chung
  react_getup: { file: 'kt_react_getup.glb', to: 1.75, noRoot: true, leadFrom: 'react_knockdown', leadSec: 0.3 },
  // chạy lùi (bản t3b): Hip lùi đều ~1,93 đơn vị/s; cắt hai vòng bước 0,30–1,367 (tư thế đầu/cuối lệch 1,1°)
  move_run_back: { file: 'kt_move_run_back.glb', from: 0.3, to: 1.367, noRoot: true },
  // chạy ngang trái (bản t3b, bước chéo chân): một vòng 0,133–0,967 (lệch 0,7°), ~0,96 đơn vị/s → nén ×1,8
  move_strafe_l: { file: 'kt_move_strafe_l.glb', from: 0.133, to: 0.967, noRoot: true, rate: 1.8 },
  // chạy ngang phải (bản t3a): đoạn đều 1,10–1,933 (lệch 0,9°; Hip xoay ~20° về trái từ 0,7 s), ~1,04 đơn vị/s → nén ×1,7
  move_strafe_r: { file: 'kt_move_strafe_r.glb', from: 1.1, to: 1.933, noRoot: true, rate: 1.7 },
  // quay tại chỗ 90° (thân quay 0,2–1,3 s): bỏ quay quanh trục đứng, game quay gốc
  move_turn_l: { file: 'kt_move_turn_l.glb', noRoot: true, unYaw: true },
  move_turn_r: { file: 'kt_move_turn_r.glb', noRoot: true, unYaw: true },
};
/** Mốc đổi kiếm lưng ↔ tay trong clip riêng (giây, trục đã cắt; plan mục 8 bước 3): ghi vào `tripoV4Clips.json` (`swordAt`, `swordDrawn`), `TripoV4Player.playClip` đổi kiếm đúng mốc. Clip chung cùng tên (Lâm Thồn) không có mốc. */
export const KT_SWORD_CUES: Record<string, { at: number; drawn: boolean }> = {
  cue_enter: { at: 0.25, drawn: true },
  cue_win: { at: 1.6, drawn: false },
};
export const KT_RIG = '3d/nhan-vat/chr_kiem_tu_nam/tripo/rig_lp.glb';
/**
 * Clip riêng của Kiếm tu nữ: Tripo text_to_motion + retarget lên rig nữ low-poly `NU_RIG`, ở `3d/nhan-vat/chr_kiem_tu_nu/tripo/clips/<file>`; nếu có thì dùng
 * cho nhóm nữ `nulp`, THAY clip chung CÙNG TÊN (cùng vai) của thư viện VÀ clip riêng Kiếm tu cùng tên (`KT_EXTRA_CLIPS`). 08/12: người dùng
 * thấy 6 clip nữ riêng cũ lỗi, nên `base_guard`, `base_walk` dùng clip chung như nam và `react_hit`, `react_death`, `cue_enter`, `cue_win` dùng clip riêng
 * Kiếm tu (T2) retarget từ rig nam lp. File nguồn cũ (`kt_idle_combat.glb`, `walk.glb`, `kt_hit_l.glb`, `kt_death.glb`, `kt_enter.glb`, `kt_win.glb`;
 * `kt_run.glb`, `kt_idle.glb` thôi xuất trước đó) giữ nguyên trong thư mục nguồn; khai báo cũ xem lịch sử của file này.
 * T2 (08/12): đứng nghỉ `base_idle` nữ riêng (Tripo retarget lên rig nữ lp, dáng nữ: gót gần, tay chụm ở eo), thay `base_idle` nam của `KT_EXTRA_CLIPS`.
 */
export const NU_EXTRA_CLIPS: Record<string, KtClip> = {
  base_idle: { file: 'kt_base_idle_nu.glb' },
};
export const NU_RIG = '3d/nhan-vat/chr_kiem_tu_nu/tripo/rig_lp.glb';
/**
 * Clip mà khung trúng lấy theo tay nhanh nhất trong hai tay (còn lại: chỉ tay phải): đỉnh là tay trái. Phi Kiếm Truy Hồn, Kiếm Đan, Trận Kiếm (kiếm chỉ
 * tay trái); Hộ Thể, Hồi Nguyên, Ngự Kiếm Trận (T2: cử chỉ tay trái là nhịp chính, tay phải cầm kiếm gần như đứng yên).
 */
export const TWO_HAND_HITS = new Set<string>(['skill_phi_kiem_truy_hon', 'skill_kiem_dan', 'skill_tran_kiem', 'skill_ho_the', 'skill_hoi_nguyen', 'skill_ngu_kiem_tran']);
const FPS_DEFAULT = 30;
const FPS_BY_CLIP: Record<string, number> = {};
/** Track quay chỉ giữ khi lệch thế nghỉ quá ngưỡng này (độ). */
const REST_EPS_DEG = 0.02;

export interface ClipEntry {
  /** Tên đầy đủ của clip nguồn (Tripo cắt prompt ở 63 ký tự; bản trùng tên có hậu tố `.001`). */
  name: string;
  /** Giới nguồn thiếu clip này thì mượn clip cùng tên của giới kia (retarget theo quay thế giới). */
  retargetFrom?: 'nam' | 'nu';
  /** Đảo thời gian clip (Tripo trả `get_up` chạy ngược: đứng → nằm, trái prompt). */
  reverse?: boolean;
}
export interface ClipsFile {
  clips: Record<string, ClipEntry>;
  note?: string;
}

export interface Source {
  doc: Document;
  joints: GNode[];
  rig: Rig;
  /**
   * Quay Y đã nướng vào xương gốc của `rig` (`bakeFacing`). Clip Tripo riêng (GLB cùng cây xương, CHƯA nướng) có kênh quay của xương gốc
   * ghi đè thế nghỉ đã nướng, nên `samplePose` nhân trước quay này vào mẫu của xương gốc: tư thế clip nằm trong cùng khung thế giới (+Z) với rig.
   */
  yaw?: Q;
}

export function loadSource(doc: Document, faceDeg = 0): Source {
  bakeFacing(doc, faceDeg);
  const joints = doc.getRoot().listSkins()[0]!.listJoints();
  const idx = new Map(joints.map((j, i) => [j, i]));
  const rig: Rig = {
    names: joints.map((j) => j.getName()),
    parent: joints.map((j) => idx.get(j.getParentNode() as GNode) ?? -1),
    q: joints.map((j) => j.getRotation() as Q),
    t: joints.map((j) => j.getTranslation() as V),
  };
  for (let i = 0; i < joints.length; i++) {
    const s = joints[i]!.getScale();
    if (Math.abs(s[0] - 1) + Math.abs(s[1] - 1) + Math.abs(s[2] - 1) > 1e-4) throw new Error(`xương ${rig.names[i]} có scale ≠ 1`);
    if (rig.parent[i]! >= i) throw new Error(`xương ${rig.names[i]} đứng trước cha`);
  }
  return { doc, joints, rig, ...(faceDeg ? { yaw: yawQ(faceDeg) } : {}) };
}

/** Băm dữ liệu một clip (tên xương + đường + giá trị) để gộp các bản sinh lại trùng bit. */
export function clipHash(a: import('@gltf-transform/core').Animation): string {
  const h = crypto.createHash('md5');
  for (const c of a.listChannels()) {
    h.update(`${c.getTargetNode()?.getName()}|${c.getTargetPath()}`);
    const arr = c.getSampler()!.getOutput()!.getArray()!;
    h.update(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength));
  }
  return h.digest('hex');
}

function duration(a: import('@gltf-transform/core').Animation): number {
  let d = 0;
  for (const s of a.listSamplers()) d = Math.max(d, s.getInput()!.getMax([])[0]!);
  return d;
}

function sampleChannel(ch: import('@gltf-transform/core').AnimationChannel, t: number, n: number): number[] {
  const s = ch.getSampler()!;
  const inp = s.getInput()!.getArray()!;
  const out = s.getOutput()!.getArray()!;
  let i = 0;
  while (i < inp.length - 2 && inp[i + 1]! <= t) i++;
  const j = Math.min(i + 1, inp.length - 1);
  const f = inp[j]! > inp[i]! ? Math.min(1, Math.max(0, (t - inp[i]!) / (inp[j]! - inp[i]!))) : 0;
  const a = Array.from(out.slice(i * n, i * n + n));
  const b = Array.from(out.slice(j * n, j * n + n));
  if (n === 4) return qslerp(a as Q, b as Q, f);
  return vlerp(a as V, b as V, f);
}

interface Frame {
  q: Q[];
  hip: V;
}

/**
 * Lấy mẫu một clip nguồn tại t (giây): quay mọi xương + dịch Hip. `src.yaw` (rig đã `bakeFacing`): nhân trước vào quay (và dịch, nếu Hip là gốc) của
 * xương gốc lấy từ kênh clip, vì kênh clip mang khung CHƯA nướng.
 */
export function samplePose(src: Source, anim: import('@gltf-transform/core').Animation, t: number, hipIdx: number): Frame {
  const q = src.rig.q.map((x) => x) as Q[];
  let hip = src.rig.t[hipIdx];
  const isRoot = (j: number): boolean => src.rig.parent[j]! < 0;
  for (const ch of anim.listChannels()) {
    const j = src.joints.indexOf(ch.getTargetNode() as GNode);
    if (j < 0) continue;
    if (ch.getTargetPath() === 'rotation') {
      const r = sampleChannel(ch, t, 4) as Q;
      q[j] = src.yaw && isRoot(j) ? qnorm(qmul(src.yaw, r)) : r;
    } else if (ch.getTargetPath() === 'translation' && j === hipIdx) {
      const h = sampleChannel(ch, t, 3) as V;
      hip = src.yaw && isRoot(j) ? qrot(src.yaw, h) : h;
    }
  }
  return { q, hip: hip! };
}

/**
 * Retarget một khung từ rig `from` sang rig `to` (cùng tên/thứ tự xương, khác quay cục bộ): quay thế giới của xương = (lệch thế giới so với thế nghỉ của
 * `from`) × quay thế giới nghỉ của `to`, đổi lại về quay cục bộ; dịch Hip theo tỉ lệ độ cao Hip lúc nghỉ.
 */
export function retargetFrame(from: Rig, to: Rig, f: Frame, hipIdx: number, kHip?: number): Frame {
  const restFrom = forward(from, from.q, from.t).Wq;
  const restTo = forward(to, to.q, to.t).Wq;
  const pose = forward(from, f.q, from.t).Wq;
  const Wto: Q[] = [];
  const q: Q[] = [];
  for (let i = 0; i < to.names.length; i++) {
    const delta = qmul(pose[i]!, qinv(restFrom[i]!));
    Wto[i] = qnorm(qmul(delta, restTo[i]!));
    const p = to.parent[i]!;
    q[i] = p < 0 ? Wto[i]! : qnorm(qmul(qinv(Wto[p]!), Wto[i]!));
  }
  // Dịch Hip nằm trong khung xương cha (BoneRoot) vốn khác nhau giữa hai giới: đổi qua thế giới rồi về khung cha của `to`, nhân tỉ lệ độ cao Hip.
  // `kHip` (T3 08/12, clip riêng Kiếm tu): tỉ lệ độ cao Hip THẾ GIỚI lúc nghỉ đích/nguồn (`hipWorldRatio`). Mặc định cũ lấy tỉ lệ dịch CỤC BỘ của Hip,
  // nhưng ở rig Tripo độ cao nằm ở BoneRoot, Hip cục bộ chỉ ~0,001–0,003 nên tỉ lệ là nhiễu (nam lp → nữ lp 1,40, → nữ hi 1,78 thay vì ~1,09 / 1,06):
  // động tác hạ hông bị phóng to, nữ nằm / ngồi chìm xuống sàn. Clip chung (`rig_v04`) còn dùng mặc định cũ (chưa dựng lại).
  const k = kHip ?? to.t[hipIdx]![1]! / (from.t[hipIdx]![1]! || 1);
  const pf = from.parent[hipIdx]!;
  const pt = to.parent[hipIdx]!;
  const dLocal = vsub(f.hip, from.t[hipIdx]!);
  const dWorld = pf < 0 ? dLocal : qrot(forward(from, f.q, from.t).Wq[pf]!, dLocal);
  const dTo = pt < 0 ? dWorld : qrot(qinv(Wto[pt]!), dWorld);
  const hip: V = [to.t[hipIdx]![0]! + dTo[0]! * k, to.t[hipIdx]![1]! + dTo[1]! * k, to.t[hipIdx]![2]! + dTo[2]! * k];
  return { q, hip };
}

/** Tỉ lệ độ cao Hip trong thế giới lúc nghỉ của rig `to` so với `from` (cho `retargetFrame` `kHip`). */
export function hipWorldRatio(from: Rig, to: Rig, hipIdx: number): number {
  return forward(to, to.q, to.t).Wp[hipIdx]![1]! / (forward(from, from.q, from.t).Wp[hipIdx]![1]! || 1);
}

/** Khép vòng: K khung cuối trượt dần về khung 0 (khung "N" ảo = khung 0). */
export function closeLoop(frames: Frame[], k: number): Frame[] {
  const n = frames.length;
  const f0 = frames[0];
  return frames.map((f, i) => {
    if (i < n - k) return f;
    const x = (i - (n - k) + 1) / (k + 1);
    const w = x * x * (3 - 2 * x);
    return { q: f.q.map((q, b) => qslerp(q, f0!.q[b]!, w)), hip: vlerp(f.hip, f0!.hip, w) };
  });
}

/**
 * Bỏ quay quanh trục đứng (yaw) của Hip theo từng khung (T3 `unYaw`, clip quay tại chỗ): đo hướng trước (+Z nghỉ) của Hip trong thế giới của rig, xoay
 * ngược xương gốc (cha của mọi xương) đúng góc đó, nên thân luôn nhìn +Z còn bàn chân bước xoay ngược lại; game quay gốc nhân vật theo hướng mặt của
 * mình (không quay hai lần). Sửa `frames` tại chỗ, trả tổng góc đã bỏ (độ, + = quay sang +X = trái nhân vật), đã gỡ vòng ±180°.
 */
export function stripYaw(rig: Rig, frames: Frame[], hipIdx: number): number {
  const root = rig.parent.findIndex((p) => p < 0);
  const rest = forward(rig, rig.q, rig.t).Wq[hipIdx]!;
  let prev = 0;
  let acc = 0;
  frames.forEach((f, i) => {
    const d = qmul(forward(rig, f.q, rig.t).Wq[hipIdx]!, qinv(rest));
    const v = qrot(d, [0, 0, 1]);
    const y = (Math.atan2(v[0]!, v[2]!) * 180) / Math.PI;
    let dy = y - prev;
    if (i > 0) dy -= 360 * Math.round(dy / 360);
    acc = i === 0 ? y : acc + dy;
    prev = y;
    const q = yawQ(-acc);
    f.q[root] = qnorm(qmul(q, f.q[root]!));
    if (root === hipIdx) f.hip = qrot(q, f.hip);
  });
  return acc;
}

/** Giữ độ cao Hip nhưng bỏ chuyển dịch ngang (hệ thế giới của rig) so với khung đầu: clip chạy thành tại chỗ. */
export function lockHipHorizontal(rig: Rig, f: Frame, f0: Frame, hipIdx: number): Frame {
  const pt = rig.parent[hipIdx]!;
  if (pt < 0) return f;
  const rest = rig.t[hipIdx]!;
  const Wp = forward(rig, f.q, rig.t.map((t, i) => (i === hipIdx ? f.hip : t))).Wq[pt]!;
  const Wp0 = forward(rig, f0.q, rig.t.map((t, i) => (i === hipIdx ? f0.hip : t))).Wq[pt]!;
  const d = qrot(Wp, vsub(f.hip, rest));
  const d0 = qrot(Wp0, vsub(f0.hip, rest));
  const w: V = [d0[0]!, d[1]!, d0[2]!];
  const l = qrot(qinv(Wp), w);
  return { q: f.q, hip: [rest[0]! + l[0]!, rest[1]! + l[1]!, rest[2]! + l[2]!] };
}

export function pickMap(clipsFile: ClipsFile, names: string[]): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  for (const [game, e] of Object.entries(clipsFile.clips)) {
    const index = names.indexOf(e.name);
    if (index < 0 && e.retargetFrom) {
      out.push([game, -1]);
      continue;
    }
    if (index < 0) throw new Error(`chr-v4-clips.json: clip "${game}" không có trong file nguồn (tên "${e.name}"). Chạy --list để chọn lại.`);
    out.push([game, index]);
  }
  return out;
}

function copyTree(doc: Document, rig: Rig): GNode {
  const nodes: GNode[] = rig.names.map((name, i) => doc.createNode(name).setTranslation(rig.t[i]!).setRotation(rig.q[i]!));
  let root: GNode | null = null;
  rig.parent.forEach((p, i) => {
    if (p < 0) root = nodes[i]!;
    else nodes[p]!.addChild(nodes[i]!);
  });
  return root!;
}

/** File rig của một thư mục nguồn: bản mới nhất có mặt (`rig_v04.glb` > `rig_v03.glb` > `rig_v02.glb`; thư mục nguồn chỉ thêm, không đè). */
export function rigPath(srcRoot: string, dir: string): string {
  const d = path.join(srcRoot, '3d/nhan-vat', dir, 'tripo');
  const hit = ['rig_v04.glb', 'rig_v03.glb', 'rig_v02.glb', 'rig_v01.glb'].find((f) => fs.existsSync(path.join(d, f)));
  return path.join(d, hit ?? 'rig_v02.glb');
}

/** Rig v4 nam cũ (51 clip Tripo do người dùng sinh, ở `chr_kiem_tu_nam/tripo/`): nguồn clip chung cho mọi rig Tripo (Kiếm tu nam/nữ, Lâm Thồn), retarget theo quay thế giới. */
export const NAM_DONOR = 'rig_v04.glb';
/** Nhóm model người chơi dựng thư viện clip: khóa → file rig (tương đối `3d/nhan-vat`), góc xoay Y về +Z, thư viện clip và khóa số đo trong tripoV4Clips.json. */
export const GROUPS = {
  // Kiếm tu nam (model low-poly ~4,9k tam giác)
  lp: { file: 'chr_kiem_tu_nam/tripo/rig_lp.glb', face: TRIPO_FACE_DEG, lib: 'anim_kiem_tu_nam', retarget: true },
  // Lâm Thồn (low-poly ~5k): cùng bộ clip Kiếm tu nam
  ltlp: { file: 'chr_lam_thon/tripo/rig_lp.glb', face: TRIPO_FACE_DEG, lib: 'anim_lam_thon', retarget: true },
  // Kiếm tu nữ (low-poly, 02/12): rig Tripo 78 xương cùng tên với nam; clip retarget từ rig nam như `lp`, gồm cả clip Tripo riêng Kiếm tu (`KT_EXTRA_CLIPS`).
  nulp: { file: 'chr_kiem_tu_nu/tripo/rig_lp.glb', face: TRIPO_FACE_DEG, lib: 'anim_kiem_tu_nu', retarget: true },
  // 08/12 bỏ bản chi tiết `?chr=hi` (nhóm `nam` rig_v05, `nu` rig_hd, `lt` rig_v02; file nguồn giữ nguyên). Khóa nhóm còn lại giữ tên cũ (khóa trong tripoV4Clips.json).
} as const;

async function loadKtExtra(io: NodeIO, srcRoot: string, game: string, base: Source, nu = false): Promise<{ source: Source; anim: import('@gltf-transform/core').Animation }> {
  const doc = await io.read(path.join(srcRoot, '3d/nhan-vat', nu ? 'chr_kiem_tu_nu' : 'chr_kiem_tu_nam', 'tripo/clips', (nu ? NU_EXTRA_CLIPS : KT_EXTRA_CLIPS)[game]!.file));
  const byName = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
  const joints = base.rig.names.map((n) => byName.get(n) as GNode);
  const miss = base.rig.names.filter((_, i) => !joints[i]);
  if (miss.length) throw new Error(`clip ${game}: thiếu xương ${miss.slice(0, 4).join(', ')}`);
  const anim = doc.getRoot().listAnimations()[0];
  if (!anim) throw new Error(`clip ${game}: không có animation`);
  return { source: { doc, joints, rig: base.rig, ...(base.yaw ? { yaw: base.yaw } : {}) }, anim };
}

export type GroupKey = keyof typeof GROUPS;
/** Nhóm nhận cả clip riêng `lpOnly` của Kiếm tu (bản low-poly nam và Lâm Thồn low-poly, cùng danh sách với `lp`). */
const LP_GROUPS: ReadonlySet<GroupKey> = new Set(['lp', 'ltlp']);

/**
 * Danh sách clip của thư viện nhóm `g`: [tên clip game, nguồn] với nguồn -1 = clip chung retarget từ `NAM_DONOR`, -3 = clip riêng Kiếm tu
 * (`KT_EXTRA_CLIPS`, retarget từ `KT_RIG`), -4 = clip riêng nữ (`NU_EXTRA_CLIPS`, từ `NU_RIG`). Clip riêng mang CÙNG TÊN clip chung cùng vai
 * (T2: `base_idle`, `react_hit`, `react_death`, `cue_enter`, `cue_win`) thay clip chung, để thư viện chỉ có MỘT animation mỗi tên. Thứ tự ưu tiên:
 * riêng nữ > riêng Kiếm tu > chung. Mọi nhóm (Kiếm tu nam/nữ, Lâm Thồn từ 08/12) nhận clip riêng Kiếm tu; `lpOnly` chỉ nhóm `LP_GROUPS`.
 */
export function clipPlan(g: GroupKey, clipsFile: ClipsFile): Array<[string, number]> {
  const cfile: ClipsFile = { ...clipsFile, clips: Object.fromEntries(Object.entries(clipsFile.clips).map(([k, v]) => [k, { ...v, retargetFrom: 'nam' as const }])) };
  const own = g === 'nulp' ? new Set(Object.keys(NU_EXTRA_CLIPS)) : new Set<string>();
  const ktOwn = new Set(Object.entries(KT_EXTRA_CLIPS).filter(([k, v]) => !own.has(k) && (LP_GROUPS.has(g) || !v.lpOnly)).map(([k]) => k));
  const chosen = pickMap(cfile, []).filter(([k]) => !own.has(k) && !ktOwn.has(k));
  for (const k of ktOwn) chosen.push([k, -3]);
  for (const k of own) chosen.push([k, -4]);
  const dup = chosen.map(([k]) => k).filter((k, i, a) => a.indexOf(k) !== i);
  if (dup.length) throw new Error(`${g}: clip trùng tên ${dup.join(', ')}`);
  return chosen;
}

/**
 * Kiểm danh sách clip giữa các thư viện: mọi nhóm có ĐÚNG danh sách của `lp` (bỏ qua clip `lpOnly`), nên bảng clip ở client (`skillClips.ts`) không
 * cần đường lùi theo model. Trả lỗi (rỗng = qua).
 */
export function clipSetErrors(sets: Partial<Record<GroupKey, readonly string[]>>): string[] {
  const ref = sets.lp;
  if (!ref) return [];
  const lpOnly = new Set(Object.entries(KT_EXTRA_CLIPS).filter(([, v]) => v.lpOnly).map(([k]) => k));
  const want = new Set(ref.filter((k) => !lpOnly.has(k)));
  const out: string[] = [];
  for (const [g, names] of Object.entries(sets) as Array<[GroupKey, readonly string[]]>) {
    const have = new Set(names.filter((k) => !lpOnly.has(k)));
    const miss = [...want].filter((k) => !have.has(k));
    const extra = [...have].filter((k) => !want.has(k));
    if (miss.length || extra.length) out.push(`${g}: thiếu [${miss.join(', ')}], thừa [${extra.join(', ')}] so với lp`);
  }
  return out;
}

export interface BuildResult {
  report: string[];
}

export async function buildChr(opts: { srcRoot: string; outDir: string; clipsPath: string; infoPath?: string; list?: boolean }): Promise<BuildResult> {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }); // rig/clip Tripo có thể nén meshopt
  await MeshoptDecoder.ready;
  const report: string[] = [];
  const infoAll: Record<string, Record<string, Record<string, number | boolean>>> = {};
  const clipsFile = opts.list ? null : (JSON.parse(fs.readFileSync(opts.clipsPath, 'utf8')) as ClipsFile);
  fs.mkdirSync(opts.outDir, { recursive: true });
  // Mọi nhóm: rig Tripo bake xoay về +Z, clip retarget từ rig v4 nam cũ (`NAM_DONOR`) + clip riêng (Tu Tiên nam, Lâm Thồn, nữ).
  const have = (k: keyof typeof GROUPS): boolean => fs.existsSync(path.join(opts.srcRoot, '3d/nhan-vat', GROUPS[k].file));
  const donorFile = path.join(opts.srcRoot, '3d/nhan-vat/chr_kiem_tu_nam/tripo', NAM_DONOR);
  const sets: Partial<Record<GroupKey, string[]>> = {};
  for (const g of (['lp', 'ltlp', 'nulp'] as const).filter(have)) {
    const G = GROUPS[g];
    const nu = g === 'nulp'; // Kiếm tu nữ: thêm clip riêng `NU_EXTRA_CLIPS`
    const src0 = loadSource(await io.read(path.join(opts.srcRoot, '3d/nhan-vat', G.file)), G.face);
    const anims: import('@gltf-transform/core').Animation[] = [];
    if (opts.list) {
      if (g !== 'lp') continue;
      const lister = loadSource(await io.read(donorFile));
      const la = lister.doc.getRoot().listAnimations();
      const groups = new Map<string, number[]>();
      la.forEach((a, i) => {
        const h = clipHash(a);
        groups.set(h, [...(groups.get(h) ?? []), i]);
      });
      report.push(`== nam (nguồn clip): ${la.length} clip, ${groups.size} khác nhau`);
      for (const grp of groups.values()) {
        const nm = la[grp[0]!]!.getName();
        const sug = PROMPT_PREFIX.find(([p]) => nm.startsWith(p.slice(0, 63)))?.[1] ?? '?';
        report.push(`#${grp[0]}${grp.length > 1 ? ' (trùng bit với ' + grp.slice(1).map((x) => '#' + x).join(',') + ')' : ''} ${duration(la[grp[0]!]!).toFixed(2)}s → ${sug}: ${nm}`);
      }
      continue;
    }
    const donor = loadSource(await io.read(donorFile));
    const cfile: ClipsFile = { ...clipsFile!, clips: Object.fromEntries(Object.entries(clipsFile!.clips).map(([k, v]) => [k, { ...v, retargetFrom: 'nam' as const }])) };
    const chosen = clipPlan(g, clipsFile!);
    report.push(`== ${g}`);
  const hipIdx = src0.rig.names.indexOf('Hip');
  const rHand = src0.rig.names.indexOf('R_Hand');
  const lHand = src0.rig.names.indexOf('L_Hand');
  const lFoot = src0.rig.names.indexOf('L_Foot');
  const rFoot = src0.rig.names.indexOf('R_Foot');
  if (hipIdx < 0 || rHand < 0 || lFoot < 0) throw new Error('thiếu xương Hip/R_Hand/L_Foot');
  const restQ = src0.rig.q;

  // ---- thư viện clip
  const lib = new Document();
  const buf = lib.createBuffer();
  const scene = lib.createScene('scene');
  const armature = lib.createNode('Armature');
  armature.addChild(copyTree(lib, src0.rig));
  scene.addChild(armature);
  const clipInfo: Record<string, Record<string, number | boolean>> = {};
  const libNodes = new Map<string, GNode>();
  const walk = (n: GNode) => {
    libNodes.set(n.getName(), n);
    n.listChildren().forEach(walk);
  };
  walk(armature);
  /** Khung đầu/cuối từng clip: đo độ lệch tư thế vào/ra của clip Tripo riêng Kiếm tu so với thế thủ (cổng G-khớp). */
  const ends = new Map<string, [Frame, Frame]>();

  for (const [game, e] of chosen) {
    // Rig nguồn của clip riêng (Kiếm tu `KT_RIG`, nữ `NU_RIG`) là rig Tripo mới, CHƯA nướng nhìn +X: phải nướng cùng góc
    // `TRIPO_FACE_DEG` như rig đích (`src0`) để `retargetFrame` tính lệch quay thế giới trong CÙNG một khung. Trước 08/12 nạp không nướng (khung lệch 90°
    // quanh Y): mọi động tác gập/vung của clip riêng quay quanh sai trục (cúi về trước thành nghiêng ngang, tay vặn), clip chung từ `rig_v04.glb` (vốn +Z) không bị.
    const ex =
      e === -3
        ? await loadKtExtra(io, opts.srcRoot, game, loadSource(await io.read(path.join(opts.srcRoot, KT_RIG)), TRIPO_FACE_DEG))
        : e === -4
          ? await loadKtExtra(io, opts.srcRoot, game, loadSource(await io.read(path.join(opts.srcRoot, NU_RIG)), TRIPO_FACE_DEG), true)
          : undefined;
    const kt = e === -3 ? KT_EXTRA_CLIPS[game] : e === -4 ? NU_EXTRA_CLIPS[game] : undefined;
    const rt = e === -1 ? cfile.clips[game]!.retargetFrom! : undefined;
    let other: Source | undefined = ex?.source; // clip riêng: khung của rig nguồn (`KT_RIG` / `NU_RIG`) → retarget sang rig nhóm
    if (rt) other = donor;
    if (other && (other.rig.names.length !== src0.rig.names.length || other.rig.names.some((x, i) => x !== src0.rig.names[i]))) throw new Error(`retarget ${game}: bộ xương hai rig không khớp`);
    const src = ex ? ex.anim : rt ? other!.doc.getRoot().listAnimations().find((a) => a.getName() === cfile.clips[game]!.name) : anims[e];
    if (!src) throw new Error(`retarget ${game}: giới ${rt} cũng không có clip "${cfile.clips[game]?.name}"`);
    const t0 = kt?.from ?? 0;
    // `rate` (T3): lấy mẫu nguồn nhanh `rate` lần, clip ra ngắn hơn `rate` lần (D = độ dài clip ra)
    const rate = kt?.rate ?? 1;
    const Dsrc = (kt?.to ?? duration(src!)) - t0;
    const D = Dsrc / rate;
    const loop = LOOP_CLIPS.has(game);
    const fps = FPS_BY_CLIP[game] ?? FPS_DEFAULT;
    const n = Math.round(D * fps) + (loop ? 0 : 1);
    // clip riêng Kiếm tu (nam `KT_RIG`, nữ `NU_RIG`): dịch Hip theo tỉ lệ độ cao Hip thế giới (xem `retargetFrame`)
    const kHip = kt && other ? hipWorldRatio(other.rig, src0.rig, hipIdx) : undefined;
    const poseAt = (ts: number): Frame => (other ? retargetFrame(other.rig, src0.rig, samplePose(other, src!, ts, hipIdx), hipIdx, kHip) : samplePose(src0, src!, ts, hipIdx));
    let frames: Frame[] = [];
    for (let i = 0; i < n; i++) frames.push(other ? poseAt(t0 + Math.min(Dsrc, (i * rate) / fps)) : samplePose(src0, src!, Math.min(D, i / fps), hipIdx));
    // đảo thời gian chỉ cho clip chung (`react_getup` chung của Tripo chạy ngược); clip riêng cùng tên (T3) đúng chiều
    if (cfile.clips[game]?.reverse && !ex) frames.reverse();
    // quay tại chỗ (T3 `unYaw`): bỏ quay quanh trục đứng của Hip theo từng khung (xoay ngược xương gốc), trước khi khóa dịch ngang
    const turn = kt?.unYaw ? stripYaw(src0.rig, frames, hipIdx) : undefined;
    // Tốc độ gốc (T3, clip lặp `noRoot` có trôi gốc: chạy lùi/ngang): dịch ngang Hip (thế giới) trên cả đoạn cắt / độ dài clip, đo TRƯỚC khi khóa gốc
    // (đoạn cắt khép vòng nên khung "n" = nguồn ở `to`). CHỈ IN để so với tốc độ chân chạm đất (`refSpeed` giữ tốc độ chân: dùng tốc độ gốc thì bộ hồi
    // quy Diễn Võ trôi chân tệ hơn, 08/12). Đo trên rig NGUỒN rồi nhân tỉ lệ độ cao Hip thế giới lúc nghỉ đích/nguồn.
    let rootSpeed: number | undefined;
    if (loop && kt?.noRoot && ex) {
      const R = ex.source.rig;
      const hipW = (f: Frame) => forward(R, f.q, R.t.map((t, i) => (i === hipIdx ? f.hip : t))).Wp[hipIdx]!;
      const a = hipW(samplePose(ex.source, src!, t0, hipIdx));
      const b = hipW(samplePose(ex.source, src!, t0 + Dsrc, hipIdx));
      const k = forward(src0.rig, src0.rig.q, src0.rig.t).Wp[hipIdx]![1]! / forward(R, R.q, R.t).Wp[hipIdx]![1]!;
      rootSpeed = (Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) * k) / D;
    }
    // tại chỗ: khóa dịch ngang của Hip về khung ĐẦU CLIP NGUỒN (t = 0, nhân vật còn đứng ở gốc), không phải khung đầu đoạn cắt: clip cắt giữa lúc
    // đã trôi (Kiếm Ảnh Bộ cắt từ 0,73 s khi Hip đã lướt xa) sẽ lệch cả clip khỏi chỗ đứng (T2 08/12)
    if (kt?.noRoot) {
      const ref = poseAt(0);
      if (kt.unYaw) stripYaw(src0.rig, [ref], hipIdx);
      frames = frames.map((f) => lockHipHorizontal(src0.rig, f, ref, hipIdx));
    }
    // T3 `leadFrom`: chèn `leadSec` giây nội suy (smoothstep, mọi xương + dịch Hip) từ khung CUỐI của clip đã dựng `leadFrom` tới khung đầu clip này
    const lead = kt?.leadFrom ? ends.get(kt.leadFrom)?.[1] : undefined;
    if (kt?.leadFrom && !lead) throw new Error(`${game}: leadFrom ${kt.leadFrom} chưa dựng (phải đứng trước trong KT_EXTRA_CLIPS)`);
    if (lead) {
      const m = Math.round((kt!.leadSec ?? 0.3) * fps);
      const f0 = frames[0]!;
      const pre: Frame[] = [];
      for (let i = 0; i < m; i++) {
        const x = i / m;
        const w = x * x * (3 - 2 * x);
        pre.push({ q: lead.q.map((q, b) => qslerp(q, f0.q[b]!, w)), hip: vlerp(lead.hip, f0.hip, w) });
      }
      frames = [...pre, ...frames];
    }
    const N = frames.length;
    // seam (chỉ để in): góc quay THẾ GIỚI của Hip giữa khung đầu và cuối (Hip cục bộ của rig Tripo hầu như không quay, quay nằm ở xương gốc)
    const hipWq = (f: Frame) => forward(src0.rig, f.q, src0.rig.t).Wq[hipIdx]!;
    // clip riêng lặp: so với khung NGUỒN ngay sau đoạn cắt (`to`, khung kế của vòng lặp), không phải khung cuối (cách khung đầu một bước thời gian)
    const seam = qangle(hipWq(frames[0]!), hipWq(loop && ex ? poseAt(t0 + Dsrc) : frames[N - 1]!));
    if (loop) frames = closeLoop(frames, Math.max(6, Math.round(N * 0.25)));

    // số liệu từ FK: tốc độ chân chạm đất, khoảnh khắc đánh
    const W = frames.map((f) => forward(src0.rig, f.q, src0.rig.t.map((t, i) => (i === hipIdx ? f.hip : t))));
    let refSpeed = 0;
    let cnt = 0;
    const minY = Math.min(...W.flatMap((w) => [w.Wp[lFoot]![1]!, w.Wp[rFoot]![1]!]));
    for (const foot of [lFoot, rFoot])
      for (let i = 1; i < N; i++) {
        const a = W[i - 1]!.Wp[foot]!;
        const b = W[i]!.Wp[foot]!;
        if (a[1]! < minY + 0.03 && b[1]! < minY + 0.03) {
          refSpeed += Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) * fps;
          cnt++;
        }
      }
    refSpeed = cnt ? refSpeed / cnt : 0;
    // clip lặp có trôi gốc (T3): `refSpeed` vẫn là tốc độ chân chạm đất (khớp chân trụ với mặt đất, như `base_run`); tốc độ gốc chỉ in để so
    // Số lần bàn chân chạm đất mỗi vòng (clip lặp): cả hai chân, đếm chuyển từ trên sát đất xuống.
    let steps = 0;
    for (const foot of [lFoot, rFoot])
      for (let i = 0; i < N; i++) {
        const prev = W[(i + N - 1) % N]!.Wp[foot]![1]! < minY + 0.03;
        if (!prev && W[i]!.Wp[foot]![1]! < minY + 0.03) steps++;
      }
    let hitAt: number | undefined;
    if (HIT_CLIPS.has(game)) {
      const hands = TWO_HAND_HITS.has(game) ? [rHand, lHand] : [rHand];
      const lim = e === -3 ? KT_EXTRA_CLIPS[game] : undefined;
      const hitMin = lim?.hitMin ?? 0;
      const hitMax = lim?.hitMax ?? Infinity;
      let best = -1;
      for (let i = 2; i < N - 2; i++) {
        if (i / fps < D * 0.15 || i / fps < hitMin || i / fps > hitMax) continue;
        let sp = 0;
        for (const h of hands) {
          const a = W[i - 1]!.Wp[h]!;
          const b = W[i + 1]!.Wp[h]!;
          const hipA = W[i - 1]!.Wp[hipIdx]!;
          const hipB = W[i + 1]!.Wp[hipIdx]!;
          sp = Math.max(sp, Math.hypot(b[0]! - hipB[0]! - (a[0]! - hipA[0]!), b[1]! - hipB[1]! - (a[1]! - hipA[1]!), b[2]! - hipB[2]! - (a[2]! - hipA[2]!)) * fps * 0.5);
        }
        if (sp > best) {
          best = sp;
          hitAt = i / fps;
        }
      }
    }

    ends.set(game, [frames[0]!, frames[N - 1]!]);
    const anim = lib.createAnimation(game);
    const times = new Float32Array(N).map((_, i) => i / fps);
    const tin = lib.createAccessor().setArray(times).setType('SCALAR').setBuffer(buf);
    let kept = 0;
    for (let b = 0; b < src0.rig.names.length; b++) {
      const moving = frames.some((f) => qangle(f.q[b]!, restQ[b]!) > REST_EPS_DEG);
      if (moving) {
        const arr = new Float32Array(N * 4);
        frames.forEach((f, k) => arr.set(qnorm(f.q[b]!), k * 4));
        const out = lib.createAccessor().setArray(arr).setType('VEC4').setBuffer(buf);
        const s = lib.createAnimationSampler().setInput(tin).setOutput(out).setInterpolation('LINEAR');
        anim.addSampler(s);
        anim.addChannel(lib.createAnimationChannel().setTargetNode(libNodes.get(src0.rig.names[b]!)!).setTargetPath('rotation').setSampler(s));
        kept++;
      }
    }
    const harr = new Float32Array(N * 3);
    frames.forEach((f, k) => harr.set(f.hip, k * 3));
    const hout = lib.createAccessor().setArray(harr).setType('VEC3').setBuffer(buf);
    const hs = lib.createAnimationSampler().setInput(tin).setOutput(hout).setInterpolation('LINEAR');
    anim.addSampler(hs);
    anim.addChannel(lib.createAnimationChannel().setTargetNode(libNodes.get('Hip')!).setTargetPath('translation').setSampler(hs));
    const info = { duration: +(N / fps).toFixed(3), loop, fps, refSpeed: +refSpeed.toFixed(3), ...(loop && refSpeed > 0.2 ? { steps } : {}), ...(hitAt !== undefined ? { hitAt: +hitAt.toFixed(3) } : {}), ...(ex ? { own: true } : {}), ...(e === -3 && KT_SWORD_CUES[game] ? { swordAt: KT_SWORD_CUES[game].at, swordDrawn: KT_SWORD_CUES[game].drawn } : {}), ...(turn !== undefined ? { turn: Math.round(turn) } : {}) };
    clipInfo[game] = info;
    anim.setExtras(info);
    report.push(`${game}: ${rt ? `retarget từ ${rt}` : '#' + e} ${D.toFixed(2)}s ${N} khung ${fps}fps, ${kept} track quay${loop ? `, khép vòng (seam gốc ${seam.toFixed(1)}° Hip)` : ''}${hitAt !== undefined ? `, hitAt ${hitAt.toFixed(2)}s` : ''}${refSpeed ? `, refSpeed ${refSpeed.toFixed(2)}` : ''}${rootSpeed !== undefined ? ` (chân chạm đất; gốc ${rootSpeed.toFixed(2)})` : ''}${turn !== undefined ? `, bỏ quay ${turn.toFixed(0)}°` : ''}${rate !== 1 ? `, nén ×${rate}` : ''}`);
  }
  // G-khớp: độ lệch quay trung bình (độ, mọi xương) của khung đầu/cuối clip Tripo riêng Kiếm tu (đánh, nền, phản ứng, sân khấu; cả bản nữ riêng; cả trên rig Lâm Thồn) so với khung đầu thế thủ của thư viện
  const stance = ends.get('base_guard')?.[0];
  if (stance)
    for (const [game, [f0, f1]] of ends) {
      if (!clipInfo[game]?.own) continue;
      const dev = (f: Frame) => f.q.reduce((a, q, b) => a + qangle(q, stance.q[b]!), 0) / f.q.length;
      report.push(`  G-khớp ${game}: vào ${dev(f0).toFixed(1)}°, ra ${dev(f1).toFixed(1)}° so với base_guard${nu ? ' (nữ)' : ''}`);
    }
  fs.mkdirSync(opts.outDir, { recursive: true });
  await io.write(path.join(opts.outDir, `${G.lib}.glb`), lib);
    infoAll[g] = clipInfo;
    sets[g] = Object.keys(clipInfo);


    for (const a of anims) a.dispose();
    // model của mọi nhóm do chr-tripo-model.ts dựng (xoay +Z, giảm lưới)
  }
  const bad = opts.list ? [] : clipSetErrors(sets);
  if (bad.length) throw new Error(`danh sách clip giữa các thư viện lệch nhau:\n${bad.join('\n')}`);
  if (opts.infoPath && !opts.list)
    fs.writeFileSync(opts.infoPath, JSON.stringify({ _doc: 'Sinh bởi tools/asset-pipeline/src/chr-build.ts, đừng sửa tay. hitAt/refSpeed ở tỉ lệ model gốc (cao ~0,98 m).', clips: infoAll }, null, 2) + '\n');
  return { report };
}

export function findSourceRoot(): string {
  const c = [process.env.DTL_ASSET_SOURCE, path.resolve(ROOT, '../dtl-asset-source')].filter(Boolean) as string[];
  const hit = c.find((p) => fs.existsSync(path.join(p, '3d/nhan-vat/chr_kiem_tu_nam/tripo/rig_lp.glb')));
  if (!hit) throw new Error('không thấy thư mục nguồn chứa 3d/nhan-vat/chr_kiem_tu_nam/tripo/rig_lp.glb (đặt DTL_ASSET_SOURCE)');
  return hit;
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const list = process.argv.includes('--list');
  const srcRoot = findSourceRoot();
  // model trước (chr-tripo-model.ts: xoay +Z cùng góc `bakeFacing` với thư viện clip), rồi thư viện clip
  if (!list) for (const m of TRIPO_MODELS) console.log('[chr-build] ' + (await buildTripoModel(srcRoot, m, path.join(ROOT, 'assets/build/raw'))));
  const r = await buildChr({
    srcRoot,
    outDir: path.join(ROOT, 'assets/build/raw'),
    clipsPath: path.join(ROOT, 'tools/asset-pipeline/data/chr-v4-clips.json'),
    infoPath: path.join(ROOT, 'apps/client/src/game/character/tripoV4Clips.json'),
    list,
  });
  console.log(r.report.map((l) => '[chr-build] ' + l).join('\n'));
}
