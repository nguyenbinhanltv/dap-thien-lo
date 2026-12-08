# Kiếm tu nam/nữ: danh mục clip animation, concept Codex, prompt Tripo (plan 07/12/2026)

Mục tiêu: liệt kê **mọi clip** Kiếm tu nam (`lp` mặc định, `m` = `?chr=hi`) và Kiếm tu nữ (`flp`, `f`) cần, rồi chuẩn bị cho mỗi clip một **tấm khung khóa Codex** (concept) và một **prompt Tripo text_to_motion**, để làm lại toàn bộ bằng Tripo thay cho clip đang mượn (`SKILL_CLIP_BORROW`, xem `docs/handbook/chr-v4.md` mục "Chỉ clip Tripo"). Plan này **không gọi Tripo**: mỗi đợt Tripo cần người dùng duyệt credit riêng.

Dữ liệu concept: `tools/codex-assets/motions.json` (một mục một clip; nữ có hậu tố `_nu`). Sinh ảnh: `node tools/codex-assets/gen.mjs motion <id…> --jobs 2` → `<DTL_ASSET_SOURCE>/2d/motion/<id>.png` (+ `.prompt.txt`, `.log`; ngoài repo, không commit). Mẫu prompt ở `gen.mjs` (`templates.motion`): một tấm ngang 3:2, 4–5 tư thế khóa trái → phải cùng một nhân vật, toàn thân, góc 3/4 trước như camera chéo, nền giấy sáng, vệt mũi kiếm mờ, đính kèm ảnh model thật (`2d/concept/kiem_tu_nu/ref_nam_lp.jpg` cho nam, `nu_c.png` cho nữ). Mỗi ảnh chỉ thử một lần; lỗi 403/hạn mức thì dừng hàng đợi.

## Tóm tắt

| | Số |
| --- | --- |
| Vai clip mỗi giới (bảng mục 3) | **33** (4 nền, 3 đòn thường, 18 chiêu, 1 tuyệt chiêu, 5 phản ứng, 2 vào sân/thắng) |
| Motion Tripo lõi cần làm | **25**: 20 **chung** (một motion, retarget sang cả hai giới) + 5 **riêng nam** (nữ đã có clip riêng cùng vai) |
| Trong đó P1 | **9** (3 đòn thường, 5 chiêu hay thấy, tuyệt chiêu) |
| Clip riêng nữ | 08/12 bỏ 6 clip nữ riêng lỗi (nữ dùng clip cùng tên như nam); T2 08/12 thêm `base_idle` nữ riêng (`NU_EXTRA_CLIPS`); làm lại phần khác là tùy chọn P3 |
| Tùy chọn (mục 4 + làm lại) | 15 motion (7 nữ + 8 chung) |
| Ảnh Codex cả bộ | **40** (25 lõi + 15 tùy chọn); PR này sinh 6 ảnh mẫu |
| Credit Tripo ước tính | lõi ~750, P1 ~270, tùy chọn ~450 (mục 8) |

## 1. Cách lập danh sách

Danh sách suy từ chính các bảng game dùng để phát clip (07/12, sau #1547/#1548), không từ trí nhớ:

| Nguồn | Cho ra |
| --- | --- |
| `apps/client/src/game/character/tripoV4.ts` (`V4_CLIP_MAP`, `clipMapOf`) + `skillClips.ts` (`OWN_STATE_CLIPS`) | trạng thái nền: đứng, thủ thế, đi, chạy, trúng đòn, chết, lướt, đánh |
| `apps/client/src/game/character/idleClips.ts` (`idleClipFor`, cue `enter/idle/ready/basic/skill/hurt/stun/knockdown/getUp/death/win`) + `OWN_CUE_CLIPS` | vào sân, thắng, choáng, hất ngã → đứng dậy |
| `apps/client/src/game/idle/clipApi.ts` (`castClipOf`, `castHoldSec`, dùng chung cho Chơi tay, Biển Quái, phát lại) | clip chiêu và nhịp phát (`idleClipTiming`: nhịp = khung trúng clip / `hitAt` chiêu, kẹp ×0,8–2,2) |
| `skillClips.ts` (`BASIC_MOVES`, `DASH_CLIP`, `ULT_CLIP`, `SKILL_CLIP_BORROW`) | đòn thường, lướt, tuyệt chiêu, 19 chiêu đang mượn |
| `packages/content/data/skills.json` + `methods.json` (Lạc Kiếm Quyết: `dash`, `sig`, `ult`, `branches`, tư thế Ngự Kiếm Trận `stance.swap`) | mọi chiêu Kiếm tu có thể ra trận, `windup/hitAt/recovery/cast` |
| `packages/content/src/idleBuild.ts` (`idleSkillPool`, `GENERIC_FILL`), `packages/content/data/idle/tactics.json` (Pháp Lệnh mẫu), `packages/content/data/idle/hordeKit.json` (`HORDE_KITS`) | chiêu hay thấy nhất → ưu tiên |
| `packages/shared/src/idle/adapt.ts` (`idleSkillFrom`) | khung trúng THẬT của mô phỏng: `cast > 0` thì trúng ở `cast`; khóa người `lock = max(hitAt, windup) + recovery` |
| `apps/client/src/game/dienvo/clipCatalog.ts` (danh mục clip Diễn Võ) | đối chiếu: mọi clip trong thư viện model có chỗ dùng |
| `apps/client/src/game/character/tripoV4Clips.json` | độ dài, khung trúng clip hiện tại |

Lâm Thồn (`tuyet_thuc`) nằm ngoài plan này; năm chiêu chung (Kiếm Khí Trảm, Thiên Kiếm Vũ, Lôi Đình Nhất Kiếm, Linh Khí Hộ Thể, Hồi Nguyên Thuật) có thể dùng lại motion mới cho Lâm Thồn qua retarget của pipeline (0 credit) ở bước sau.

## 2. Quy ước nhịp, tên, cắt clip

- **Khung trúng phải trùng `hitAt` của mô phỏng ở nhịp 1,0** để `castClipOf` không phải tăng tốc. Mọi số dưới đây lấy từ `idleSkillFrom` (Lôi Đình Nhất Kiếm: `cast` 1,5 → trúng 1,5 s). Đòn thường trúng ở `BASIC_HIT` 0,26 s.
- **Độ dài đích** ≈ khóa người (`lock`) + ~0,2 s đuôi về thủ thế; clip chạy hết thì `then` blend về `base_guard`.
- **Tripo text_to_motion nhận 1–5 đoạn, mỗi đoạn ≥ 1 s.** Vì vậy mỗi prompt đặt nhát chém ở CUỐI đoạn đầu (nguồn trúng ~0,8–1,0 s), rồi pipeline cắt: `from = khung trúng nguồn − hitAt chiêu`, `to = from + độ dài đích` (trường `from`/`to` của `KT_EXTRA_CLIPS` có sẵn). Pha chuẩn bị bị cắt bớt được blend thủ thế che (fade ~0,1 s).
- **Khung trúng đo tự động** (`chr-v4.ts`: tay phải nhanh nhất, bỏ 15% đầu clip; clip phải nằm trong `HIT_CLIPS`). Chiêu mà nhịp đỉnh là tay trái (kiếm chỉ) phải vào `TWO_HAND_HITS`. Chiêu nhiều nhát (Kiếm Vũ Tam Điệp) chỉ đo một đỉnh: kiểm ba nhát bằng mắt ở Diễn Võ (hoặc mở rộng pipeline đo `hits[]`).
- **Tên clip** (08/12): `<nhóm>_<tên>` (`base_`, `atk_`, `move_`, `skill_`, `ult_`, `react_`, `cue_`; `docs/handbook/chr-v4.md` mục "Tên clip"). Clip riêng mang ĐÚNG tên clip chung cùng vai (vd. thế thủ nam mới vẫn là `base_guard`) nên thay luôn trong thư viện, không sửa code client. Id concept trong `motions.json` = tên clip, bản nữ thêm `_nu`. Tên file GLB nguồn giữ như lúc tải.
- **Gốc (root)**: mọi clip tại chỗ (`noRoot` nếu Tripo cho Hip trôi ngang). Lướt/thuấn di: mô phỏng dời người tức thời ở khung trúng, clip chỉ diễn thân. Hất ngã giữ dịch Hip lùi như clip hiện tại.

## 3. Bảng toàn bộ clip

Cột "Hiện trạng": clip đang phát và nhịp LÚC LẬP PLAN (×2,2 = chạm trần tăng tốc, khung trúng vẫn trễ; lịch sử: `atk_old_1..3`, `ult_old`, `V4_ATK_RATE` gỡ 08/12, mọi thư viện kể cả Lâm Thồn có clip ở cột Clip). "Nam/nữ": **chung** = một motion cho cả hai (retarget), **riêng** = motion theo giới. Khung trúng/độ dài ở nhịp 1,0 sau khi cắt. Concept = id trong `motions.json`.

### 3.1 Trạng thái nền

| Vai | Clip | Nam/nữ | Hiện trạng | Lặp | Dài | Khung trúng | Gốc | Ưu tiên | Concept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Đứng nghỉ (`idle`) | `base_idle` (MỚI, dành chỗ) | riêng | 08/12 bỏ `idle` chung và `kt_idle` nam lp/nữ (lỗi/xấu): đứng nghỉ phát thế thủ `base_guard` | lặp | 4,0 | – | tại chỗ | P3 (cả hai giới) | `base_idle` (nam, chưa có ảnh); `base_idle_nu` |
| Thủ thế (`combatIdle`) | `base_guard` | riêng | nam: `base_guard` chung (retarget rig v4 cũ); nữ: `base_guard` riêng | lặp | 3,0 | – | tại chỗ | **P2** nam (thế chuẩn vào/ra của mọi clip đánh) | `base_guard`; `base_guard_nu` (tùy chọn) |
| Đi (`walk`) | `base_walk` (giữ) | riêng | nam: `base_walk` chung; nữ: `base_walk` riêng | lặp | 2,0 / 3,0 | – | tại chỗ | giữ | `base_walk_nu` (tùy chọn) |
| Chạy (`run`) | `base_run` (giữ) | chung | `base_run` chung, nhịp theo vận tốc (≤ ×2,2); chạy lùi = `base_run` phát ngược (#C69) | lặp | 2,0 | – | tại chỗ | giữ | – |

### 3.2 Đòn thường: Phi Kiếm Thuật `skl_phi_kiem` (mọi đòn `hitAt` 0,26; khóa 0,42 / 0,42 / 0,60)

| Vai | Clip | Nam/nữ | Hiện trạng | Lặp | Dài | Khung trúng | Gốc | Ưu tiên | Concept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Đòn 1 | `atk_1` | chung | `atk_old_1` cắt + ×1,7 (`V4_ATK_RATE`) | một lần | 0,75 | 0,26 | tại chỗ | **P1** | `atk_1` |
| Đòn 2 | `atk_2` | chung | `atk_old_2` cắt + ×1,7 | một lần | 0,75 | 0,26 | tại chỗ | **P1** | `atk_2` |
| Đòn 3 (đẩy lùi) | `atk_3` | chung | `atk_old_3` cắt + ×1,7 | một lần | 0,90 | 0,26 | tại chỗ | **P1** | `atk_3` |

### 3.3 Chiêu (Kiếm tu: chiêu chung + Lạc Kiếm Quyết + tư thế Ngự Kiếm Trận)

| Chiêu (id, `kind`, windup/hitAt/recovery, nơi gặp) | Clip | Nam/nữ | Hiện trạng | Lặp | Dài | Khung trúng | Gốc | Ưu tiên | Concept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Kiếm Khí Trảm** `skl_kiem_khi_tram` (damage, 0,28/0,28/0,62; Pháp Lệnh mẫu, `GENERIC_FILL`, Biển Quái sóng thẳng) | `skill_kiem_khi_tram` | chung | mượn `atk_old_1` ×2,2 (trúng 0,32) | một lần | 1,1 | 0,28 | tại chỗ | **P1** | `skill_kiem_khi_tram` |
| **Thiên Kiếm Vũ** `skl_thien_kiem_vu` (aoe, 0,42/0,42/0,53; mẫu, `GENERIC_FILL`, Biển Quái mưa kiếm) | `skill_thien_kiem_vu` | chung | mượn `atk_old_2` ×2,2 (trúng 0,45) | một lần | 1,15 | 0,42 | tại chỗ | **P1** | `skill_thien_kiem_vu` |
| **Phi Kiếm Truy Hồn** `skl_phi_kiem_truy_hon` (damage, chiêu đặc trưng `sig`, 0,30/0,30/0,60; mẫu, Biển Quái vòng kiếm) | `skill_phi_kiem_truy_hon` | chung | mượn `atk_old_1` ×2,2 (trúng 0,32) | một lần | 1,1 | 0,30 (kiếm chỉ tay trái) | tại chỗ | **P1** | `skill_phi_kiem_truy_hon` |
| **Hoành Kiếm Phá Mạch** `skl_hoanh_kiem_pha_mach` (line 12×3, 0,40/0,40/0,60; mẫu, Biển Quái quạt 140°; nhánh cấp 16) | `skill_hoanh_kiem` | chung | mượn `atk_old_2` ×2,2 (trúng 0,45) | một lần | 1,2 | 0,40 | tại chỗ | **P1** | `skill_hoanh_kiem` |
| **Lôi Đình Nhất Kiếm** `skl_loi_dinh_nhat_kiem` (damage finisher, `cast` 1,5 → mô phỏng trúng 1,5 s, khóa 2,0; `GENERIC_FILL`) | `skill_loi_dinh` | chung | mượn `atk_old_1` ×2,2: trúng 0,32 s, **sớm ~1,2 s** so với mô phỏng (mục 9) | một lần | 2,2 | 1,50 | tại chỗ | **P1** | `skill_loi_dinh` |
| Linh Khí Hộ Thể `skl_linh_khi_ho_the` (shield, 0,38/0,38/0,52; cấp 3) | `skill_ho_the` | chung | mượn `atk_old_2` (nhát quét, sai dáng) ×2,2 | một lần | 1,1 | 0,38 | tại chỗ | P2 | `skill_ho_the` |
| Hồi Nguyên Thuật `skl_hoi_nguyen_thuat` (heal, 0,40/0,40/0,55; cấp 7) | `skill_hoi_nguyen` | chung | mượn `atk_old_2` (sai dáng) ×2,2 | một lần | 1,15 | 0,40 | tại chỗ | P2 | `skill_hoi_nguyen` |
| Kiếm Vũ Tam Điệp `skl_kiem_vu_tam_diep` (damage 3 nhát, hitAt 0,2/0,5/0,8, recovery 0,2; nhánh cấp 16) | `skill_tam_diep` | chung | mượn `atk_old_2` ×2,2 (một nhát 0,45) | một lần | 1,2 | 0,20 / 0,50 / 0,80 | tại chỗ | P2 | `skill_tam_diep` |
| Kiếm Đan Bản Mệnh `skl_kiem_dan_ban_menh` (summon, 0,5/0,5/0,5; nhánh cấp 20) | `skill_kiem_dan` | chung | mượn `atk_old_3` ×2,2 (trúng 0,74) | một lần | 1,2 | 0,50 (tay trái) | tại chỗ | P2 | `skill_kiem_dan` |
| Phân Anh Kiếm Ảnh `skl_phan_anh_kiem_anh` (buff, 0,4/0,4/0,6; nhánh cấp 24; `kind: buff` chưa mô phỏng nên chưa ra trận) | `skill_phan_anh` | chung | **clip riêng T3 (08/12)** | một lần | 1,2 | 0,40 | tại chỗ | P3 | `skill_phan_anh` |
| Thuấn Di Trảm `skl_thuan_di_tram` (damage lướt-chém, 0,2/0,2/0,75; nhánh cấp 24) | `skill_thuan_di` | chung | mượn `move_dodge` (lăn, không khung trúng, nhịp gốc 2 s) | một lần | 1,15 | 0,20 | tại chỗ (mô phỏng dời người) | P2 | `skill_thuan_di` |
| Thiên Kiếm Hóa Hình `skl_thien_kiem_hoa_hinh` (aoe r12, 0,6/0,6/0,4; nhánh cấp 28; cut-in 3D 1,1 s nhìn từ sau lưng) | `skill_hoa_hinh` | chung | mượn `atk_old_3` ×2,2 (trúng 0,74) | một lần | 1,2 | 0,60 | tại chỗ | P2 | `skill_hoa_hinh` |
| Ngự Kiếm Trận `skl_ngu_kiem_tran` (stance 10 s, 0,4/0,4/0,6; cấp 12) | `skill_ngu_kiem_tran` | chung | mượn `atk_old_2` ×2,2 | một lần | 1,2 | 0,40 | tại chỗ | P2 | `skill_ngu_kiem_tran` |
| Trận Kiếm `skl_tran_kiem` (đòn thường TRONG tư thế, 0,26/0,26/0,54) | `skill_tran_kiem` | chung | mượn `atk_old_1` ×2,2 (trúng 0,32) | một lần | 0,95 | 0,26 (tay trái) | tại chỗ | P2 | `skill_tran_kiem` |
| Trận Kiếm Trảm `skl_tran_kiem_tram` (0,28/0,28/0,62, thay Kiếm Khí Trảm trong tư thế) | dùng lại `skill_kiem_khi_tram` | chung | mượn `atk_old_1` ×2,2 | một lần | 1,1 | 0,28 | tại chỗ | P2 (0 motion) | – |
| Trận Kiếm Vũ `skl_tran_kiem_vu` (0,42/0,42/0,53, thay Thiên Kiếm Vũ trong tư thế) | dùng lại `skill_thien_kiem_vu` | chung | mượn `atk_old_2` ×2,2 | một lần | 1,15 | 0,42 | tại chỗ | P2 (0 motion) | – |
| Kiếm Ảnh Bộ `skl_kiem_anh_bo` (dash 8 m tới mục tiêu; mô phỏng dời người ở 0,30 s, khóa 0,9; công pháp `dash`) | `skill_kiem_anh_bo` | chung | `move_dodge` (lăn) | một lần | 1,1 | 0,30 (đặt chân tới) | tại chỗ | P2 | `skill_kiem_anh_bo` |
| Nghịch Kiếm Chuyển Phong `skl_nghich_kiem_chuyen_phong` (dash 10 m xuyên; như trên; nhánh cấp 20) | `skill_nghich_kiem` | chung | `move_dodge` (lăn) | một lần | 1,1 | 0,30 | tại chỗ | P2 | `skill_nghich_kiem` |

Ghi chú: Pháp Lệnh mẫu Kiếm tu = Hoành Kiếm Phá Mạch, Thiên Kiếm Vũ, Phi Kiếm Truy Hồn, Kiếm Khí Trảm + tuyệt chiêu Vạn Kiếm Quy Tông; Biển Quái dùng đúng bộ đó; cấp thấp lấp bằng `GENERIC_FILL` (Kiếm Khí Trảm, Thiên Kiếm Vũ, Lôi Đình Nhất Kiếm). Đó là lý do năm chiêu này là P1.

### 3.4 Tuyệt chiêu

| Chiêu | Clip | Nam/nữ | Hiện trạng | Lặp | Dài | Khung trúng | Gốc | Ưu tiên | Concept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Vạn Kiếm Quy Tông** `skl_van_kiem_quy_tong` (aoe r10, 0,75/0,75/0,25; Biển Quái rơi r20; cut-in 3D 1,2 s từ sau lưng) | `ult_van_kiem` | chung | `ult_old` Tripo (khung trúng 1,333) → ×1,78 | một lần | 1,2 | 0,75 | tại chỗ | **P1** | `ult_van_kiem` |

### 3.5 Phản ứng

| Vai | Clip | Nam/nữ | Hiện trạng | Lặp | Dài | Khung trúng | Gốc | Ưu tiên | Concept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Trúng đòn (`hit`, mọi đòn kể cả chí mạng) | `react_hit` | riêng | nam: `react_hit` chung; nữ: `react_hit` | một lần | 0,8 | – | lùi nửa bước | P2 nam; nữ tùy chọn | `react_hit`; `react_hit_nu` (tùy chọn) |
| Hất ngã (Ải Chủ đánh nặng) | `react_knockdown` (giữ) → `react_knockdown` tùy chọn | chung | `react_knockdown` chung | một lần, giữ khung cuối | 2,0 | – | lùi (giữ dịch Hip) | P3 tùy chọn | `react_knockdown` |
| Đứng dậy | `react_getup` (giữ) → `react_getup` tùy chọn | chung | `react_getup` chung, đảo thời gian (`reverse`) | một lần | 2,0 | – | tại chỗ | P3 tùy chọn (làm cặp với hất ngã) | `react_getup` |
| Choáng | `react_stun` (giữ) | chung | `react_stun` chung, co nhịp theo thời gian choáng | lặp | 2,0 | – | tại chỗ | giữ | – |
| Chết | `react_death` | riêng | nam: `react_death` chung; nữ: `react_death` | một lần, giữ khung cuối | 2,5 | – | ngã tại chỗ | P2 nam; nữ tùy chọn | `react_death`; `react_death_nu` (tùy chọn) |

### 3.6 Vào sân / Thắng

| Vai | Clip | Nam/nữ | Hiện trạng | Lặp | Dài | Khung trúng | Gốc | Ưu tiên | Concept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vào sân (`spawn`) | `cue_enter` | riêng | nam: `cue_enter` chung (đi ba bước); nữ: `cue_enter` | một lần | 2,5 | rút kiếm ~1,6 s | tại chỗ (bước nhỏ) | P2 nam; nữ tùy chọn | `cue_enter`; `cue_enter_nu` (tùy chọn) |
| Thắng (`end`) | `cue_win` | riêng | nam: `cue_win` chung; nữ: `cue_win` | một lần | 3,0 | tra kiếm ~1,8 s | tại chỗ | P2 nam; nữ tùy chọn | `cue_win`; `cue_win_nu` (tùy chọn) |

## 4. Nên có thêm (TÙY CHỌN, P3)

| Clip | Lý do | Concept |
| --- | --- | --- |
| `move_run_back` | Chơi tay thả diều (kịch bản `kiteSD` ở phòng di chuyển) đang phát `base_run` ngược: chân đúng nhịp nhưng thân đổ về trước | `move_run_back` |
| `move_strafe_l`, `move_strafe_r` | chạy ngang giữ mặt về mục tiêu (`kiteD`, `castAimD`): hiện dùng `base_run` xoay hông, thân trên vặn → góc ngực/lưỡi kiếm lệch | `move_strafe_l`, `move_strafe_r` |
| `move_turn_l`, `move_turn_r` | quay tại chỗ ≥ 90° khi đứng (đổi mục tiêu): hiện xoay cả người trượt chân (`FootPin` che một phần) | `move_turn_l`, `move_turn_r` |
| `base_idle_rare` | đứng lâu (màn Tu Luyện, phát lại offline) có một động tác hiếm, thay cho `kt_idle_rare*` IK đã gỡ | `base_idle_rare` |
| `react_knockdown` + `react_getup` | làm cặp khớp nhau, bỏ clip `react_getup` đảo thời gian | như mục 3.5 |
| Biến thể "ra chiêu khi chạy" (`skill_<chiêu>_run`) cho 4 chiêu P1 | Chỉ làm nếu cổng G-ngắm (mục 8) vẫn hỏng sau khi có clip riêng: hiện game chồng clip chiêu lên chân chạy bằng `maskClip` (nửa thân); clip mới đã soạn để thân trên hướng thẳng về trước (mục 6) nên thường đủ. Không làm concept riêng (dùng tấm của chiêu gốc) | – |
| Sáu clip nữ (`base_walk`, `base_guard`, `react_hit`, `react_death`, `cue_enter`, `cue_win`; `kt_idle` nữ bỏ 08/12) | đã có từ 02/12; làm lại khi Diễn Võ chỉ ra lỗi hoặc để đồng bộ thế thủ chuẩn mục 6 | `*_nu` |

## 5. Chính sách nữ: chung hay riêng

- **Chung (một motion, hai giới)**: đòn thường, mọi chiêu, tuyệt chiêu, lướt, hất ngã/đứng dậy, choáng, chạy. Lý do: (1) cùng một chiêu thì khung trúng phải trùng cùng `hitAt`, một motion bảo đảm hai giới cùng nhịp với VFX; (2) kỹ thuật kiếm của Lạc Kiếm Quyết là của môn phái, không theo giới; (3) camera chéo xa, pha đánh nhanh nên khác biệt dáng ít thấy; (4) đã kiểm chứng: nữ đang chạy `base_run` và 9 clip chung retarget từ rig nam từ 02/12, số đo seam/trượt chân/hạ hông tương đương nam (`docs/handbook/chr-v4.md` mục "Hai giới"). Cách làm: Tripo retarget motion lên rig nam `rig_lp.glb` một lần; pipeline `chr-v4.ts` retarget theo quay thế giới sang nữ `nulp`/`nu` (và nam `nam` bản hi) không tốn credit (đường `KT_EXTRA_CLIPS` đã làm thế cho nữ).
- **Riêng theo giới**: các vai "dáng người" mà người chơi nhìn lâu hoặc cận: đứng nghỉ, thủ thế, đi, trúng đòn, chết, vào sân, thắng. Bề rộng thế đứng, độ mở vai/hông và cử chỉ tay đọc ra giới tính; motion nam retarget sang nữ trông "nam" ở các vai này. Nữ đã có đủ bảy clip riêng; nam đang dùng clip chung cũ (retarget từ rig v4 cũ) ở năm vai → làm 5 clip riêng nam để hai giới cùng chuẩn.
- **Ngưỡng chuyển một clip chung sang riêng nữ** (thêm ~30 credit): Diễn Võ đo nữ trượt chân lớn hơn nam quá 0,03 hoặc lưỡi kiếm/ngực lệch hơn nam quá 5° ở cùng kịch bản, hoặc người dùng thấy dáng nam rõ khi xem.

## 6. Hướng dẫn phong cách động tác

- **Kiếm tu tiên hiệp**: kiếm thẳng một tay (jian) ở **tay phải**; tay trái trống, làm **kiếm chỉ** (ngón trỏ + ngón giữa duỗi, ngón khác co) khi niệm, dẫn kiếm khí, điều khiển phi kiếm. Không đấm, không đá, không vung hai tay cầm kiếm, không nhảy múa hiện đại, không tư thế súng.
- **Lực đi từ hông**: chuẩn bị (cuộn thân, dồn trọng tâm chân sau) → đỉnh (bước vào, tay duỗi, GIỮ 2–4 khung) → thu (về thủ thế). Đúng chuẩn Thân Pháp (skill `character-3d` mục 12): ba tư thế khóa, giữ khung đỉnh.
- **Đọc được từ camera chéo 720p**: tay và lưỡi kiếm tách khỏi thân ở khung đỉnh; hướng chém rõ; tuyệt chiêu và Thiên Kiếm Hóa Hình còn phải đọc được **từ sau lưng** (camera cut-in 3D đứng sau người).
- **Thân trên hướng thẳng về trước ở khung đỉnh** (về hướng mặt +Z của nhân vật, không vặn quá 30°): game xoay cả người về mục tiêu và chồng nửa thân trên lên chân chạy, clip vặn thân mạnh làm lưỡi kiếm lệch mục tiêu (nguyên nhân 61–79° hiện tại).
- **Thế thủ chuẩn (bắt đầu và kết thúc MỌI clip đánh)**, chép nguyên văn vào đầu prompt Tripo: *"sword combat stance: feet shoulder-width, left foot half a step forward, knees soft, a straight sword in the right hand held low in front with the tip angled down-forward, left hand in sword-fingers near the chest"*. Clip nam `base_guard` là thế này dạng lặp; blend vào/ra sạch khi lệch tư thế trung bình ≤ 15° (clip cũ 16–34°).
- **Tông Thủy Mặc**: nhịp có "nét": nhanh – dừng – nhanh như nét bút lông (đỉnh giữ, chuyển nhanh), không lả lướt liên tục; chuyển động vạt áo/tóc để lò xo `OverlapSecondary` lo.
- **Tại chỗ**: không đi xa khỏi điểm đứng (Tripo hay cho Hip trôi: pipeline `noRoot`).

## 7. Prompt Tripo text_to_motion từng clip

Mỗi khối = danh sách đoạn `[giây] prompt` (gửi thành `segments`, `duration_seconds` = số giây). Đoạn đầu kết thúc ĐÚNG lúc nhát trúng. `STANCE` = câu thế thủ chuẩn ở mục 6. Idempotency key gợi ý: `dtl-kt-<clip>-v01` (khóa đã dùng giữ nguyên tên cũ). Concept tương ứng: cùng id trong `motions.json`.

### Thủ thế, đòn thường

```text
base_guard (nam)  [3.0] Stand in a STANCE. Alert calm breathing: chest rises and falls, weight drifts slightly onto the back foot and returns, the sword tip drifts a few centimeters in a small circle, chest and face stay forward, the sword never covers the face. Seamless loop, in place.
atk_1   [1.0] Start in a STANCE. Quick compact wind-up: sword drops back beside the right knee, torso coils slightly right; then a fast one-handed rising diagonal slash from low right to high left with a half step forward of the left foot, landing at the very end of this segment.
           [1.0] Short follow-through with the sword above the left shoulder, brief hold, then return to the same stance. In place.
atk_2   [1.0] Start in a STANCE. Pull the sword across the body to the left hip, shoulders turned left; then a fast flat horizontal slash from left to right at waist height with a step of the right foot, landing at the very end of this segment.
           [1.0] Sword out to the right side, left hand sword-fingers pointing forward for balance, brief hold, return to the stance. In place.
atk_3   [1.0] Start in a STANCE. Sink low, sword drawn back beside the right hip with the tip forward, left fingers on the flat of the blade; explode into a long forward lunge with a straight one-handed thrust at chest height, arm fully extended, at the very end of this segment.
           [1.0] Hold the lunge for an instant, then push back up into the stance. Stay near the start position.
```

### Chiêu P1

```text
skill_kiem_khi_tram  [1.0] Start in a STANCE. Coil the torso right and raise the sword behind the right shoulder while the left sword-fingers slide along the blade; step in and cut one big diagonal slash from upper right to lower left toward the front, arm fully extended, landing at the very end of this segment.
                  [1.0] Follow-through low at the left, body leaning forward, left arm back for balance, brief hold, return to the stance. In place.
skill_thien_kiem_vu  [1.0] Start in a STANCE. Thrust the sword straight up to the sky with the right arm, left sword-fingers at the forehead, rise on the toes, look up; then sweep sword and left sword-fingers down together to point at the ground a few meters ahead, knees bending, finishing at the very end of this segment.
                  [1.0] Hold the pointing pose briefly, then return to the stance. In place.
skill_phi_kiem_truy_hon [1.0] Start in a STANCE. Hold the sword back horizontally behind the right hip, draw the left sword-fingers to the right shoulder, trace a fast small circle in front of the chest, then thrust the left arm straight forward with sword-fingers pointing ahead, body square to the front, at the very end of this segment.
                  [1.0] Hold the pointing arm briefly, then return to the stance. In place.
skill_hoanh_kiem     [1.0] Start in a STANCE. Widen the stance and twist the torso far to the left with the sword low behind the left hip; uncoil into one powerful flat horizontal sweep from far left to far right across the front at waist height, weight onto the front foot, at the very end of this segment.
                  [1.0] Sword out wide to the right, body turned slightly past the front, hold briefly, return to the stance. In place.
skill_loi_dinh       [1.0] Start in a STANCE. Sink into a deep stance and raise the sword high above the head with the right hand, blade level, left sword-fingers touching the blade.
                  [1.0] Hold the charging pose, tense and coiled, knees deeper, slight tremble; at the very end of this segment explode with a leap step forward into one vertical downward cut that ends close to the ground.
                  [1.0] Low crouch after the cut, brief hold, rise back to the stance. Stay near the start position.
```

### Tuyệt chiêu

```text
ult_van_kiem   [1.0] Start in a STANCE. Raise the sword straight to the sky with the right arm, left sword-fingers at the forehead, rise on the toes, then make one quick spin on the left foot with the sword still raised; at the very end of this segment swing the sword down to point at the ground far ahead in a deep forward stance, left sword-fingers pointing the same way.
                  [1.0] Hold that pointing pose firmly, then return to the stance. In place, big clear silhouette.
```

### Chiêu P2–P3

```text
skill_ho_the         [1.0] Start in a STANCE. Plant the feet wide, bring the sword vertical in front of the face with the blade up, left sword-fingers at the chest, inhale and draw the arms slightly in with the head bowed, then open the chest and push the arms a little outward at the very end of this segment.
                  [1.0] Hold, then return to the stance. In place.
skill_hoi_nguyen     [1.0] Start in a STANCE. Lower the sword to point down at the right side, place the left palm on the lower belly, inhale slowly while the palm rises to the chest, then turn the palm outward at chest height, body upright and calm, at the very end of this segment.
                  [1.0] Hold calmly, then return to the stance. In place.
skill_tam_diep       [1.0] Start in a STANCE. Three fast connected cuts: a diagonal slash down-left with a step in at 0.2 seconds into this segment, then a full spin on the front foot into a horizontal back-slash, then a rising vertical cut finishing high at the very end of this segment.
                  [1.0] Hold the high finish briefly, return to the stance. Stay near the start position.
skill_kiem_dan       [1.0] Start in a STANCE. Raise the left sword-fingers to the forehead with the sword vertical at the right side, eyes closed; move the left hand down to the chest, then flick it up and out, left arm extended up-forward with the palm open, at the very end of this segment.
                  [1.0] Hold, then return to the stance. In place.
skill_phan_anh       [1.0] Start in a STANCE. Sweep the sword flat across in front of the chest with the left fingers on the flat of the blade, a quick side-step to the right, then snap back to the center into a low stance with the sword pointing forward at the very end of this segment.
                  [1.0] Hold, then return to the stance. In place.
skill_thuan_di       [1.0] Start in a STANCE. Crouch low with the sword held back and the left foot forward, coil, then spring into a deep forward lunge with a flat horizontal slash at the very end of this segment.
                  [1.0] Hold the lunge briefly, then rise back to the stance. Stay near the start position.
skill_hoa_hinh       [1.0] Start in a STANCE. Small hop with the sword lifted straight up overhead by the right arm, body fully stretched upward at the top; land heavily into a deep stance and drive the sword down to point at the ground ahead at the very end of this segment.
                  [1.0] Hold the pose firmly, then return to the stance. In place, clear silhouette from behind.
skill_ngu_kiem_tran  [1.0] Start in a STANCE. Hold the sword horizontally in front of the chest with the left sword-fingers on the flat, trace a wide horizontal circle around the body with the left hand, then open both arms wide with the sword pointing to the side at the very end of this segment.
                  [1.0] Settle into an upright command stance: sword low at the right side, left sword-fingers near the chest. In place.
skill_tran_kiem      [1.0] Start upright with the sword low at the right side and the left sword-fingers near the chest. Pull the left hand back to the right shoulder, then jab the sword-fingers straight forward with a small step at the very end of this segment, sword staying low.
                  [1.0] Return to the same upright pose. In place.
skill_kiem_anh_bo    [1.0] Start in a STANCE. Lean far forward and push off into a low gliding dash, body low and stretched forward, sword trailing low behind, then plant the front foot in a braking stance with the sword brought forward at the very end of this segment.
                  [1.0] Hold, then return to the stance. Keep the hips near the start position (no real travel).
skill_nghich_kiem    [1.0] Start in a STANCE. Deep crouch with the sword pulled back beside the right hip, point forward; launch forward with the sword arm fully extended like a spear, then skid to a stop at the very end of this segment.
                  [1.0] Spin the sword in a short reverse arc, return to the stance. Keep the hips near the start position.
```

### Vai nền riêng nam (và nữ tùy chọn)

```text
react_hit    [1.0] Start in a STANCE. A short sharp flinch from a blow to the chest: torso snaps back, head turns slightly away, sword arm thrown out to the side, one step back; recover into the stance. In place.
react_death    [1.0] Start in a STANCE. Struck fatally: body jerks back, arms fly up, the sword slips from the hand, knees buckle.
            [1.5] Twist and fall onto the side and back, then lie still on the ground.
cue_enter    [1.0] Walk in calmly with two short steps, the sword on the back, arms relaxed, then stop and plant the feet.
            [1.5] Reach over the right shoulder, draw the sword in a wide arc forward and down, settle into a STANCE. Stay near the start position.
cue_win      [1.5] Start in a STANCE. A slow elegant flourish: the sword circles once overhead, then is returned onto the back over the right shoulder.
            [1.5] Stand tall with the left sword-fingers raised at the chest in a calm salute, eyes forward. In place.
```

Nữ (tùy chọn): cùng khung trên, thêm *"elegant upright female posture, narrower stance, feet closer together, smaller steps"*; `base_idle` nữ: *"[4.0] Relaxed standing idle, upright elegant posture, heels close, hands loosely together at the waist, gentle breathing and a small weight shift onto the right leg, braid swaying, sword on the back. Seamless loop, in place."*; `base_walk` nữ: *"[3.0] Calm upright walk cycle in place, moderate steps, light arm swing, level shoulders, sword on the back. Seamless loop."*

### Tùy chọn chung

```text
react_knockdown  [1.0] Start in a STANCE. A heavy blow lifts the body off its feet backward, arms flung forward, land on the back. [1.0] Lie flat on the back, still.
react_getup     [1.0] Start lying flat on the back. Roll onto the left side and push up to one knee with the sword point planted. [1.0] Rise into a STANCE.
move_run_back   [2.0] Light backward running steps in place, torso upright and square to the front, sword low in front. Seamless loop.
move_strafe_l   [2.0] Side-stepping run to the character's left in place, hips and chest stay facing forward, sword low in front. Seamless loop.
move_strafe_r   [2.0] Side-stepping run to the character's right in place, hips and chest stay facing forward, sword low in front. Seamless loop.
move_turn_l     [1.0] Start in a STANCE. Two small stepping pivots rotating the whole stance 90 degrees to the left, head leading, end in the same stance.
move_turn_r     [1.0] Start in a STANCE. Two small stepping pivots rotating the whole stance 90 degrees to the right, head leading, end in the same stance.
base_idle_rare  [1.5] Relaxed standing, the right hand brings the sword over the shoulder to the front. [1.5] Hold the blade level at eye height, left fingers sliding along the flat, inspecting it. [1.0] Return the sword onto the back, relaxed standing.
```

## 8. Triển khai

### Đợt và credit

Giá tham khảo (Tripo Studio MCP, ghi 30/11, chưa kiểm trên hóa đơn): text_to_motion **20**, retarget **10**/lần. Motion chung = 20 + 10 (retarget lên rig nam lp; nữ/hi qua pipeline, 0 credit) = **30**; motion riêng nữ = 30 (retarget lên rig nữ lp); nếu retarget pipeline sang nữ lỗi thì +10 retarget Tripo lên rig nữ.

| Đợt | Nội dung | Motion | Credit ước tính |
| --- | --- | --- | --- |
| C0 (PR này) | plan + `motions.json` + 6 ảnh mẫu | – | 0 (Codex) |
| C1 | người dùng duyệt phong cách ảnh mẫu → sinh nốt 19 ảnh lõi (sau đó 15 ảnh tùy chọn nếu làm) | – | 0 (Codex) |
| T1 **xong 08/12** (đã vào game) | P1: `atk_1..3`, `skill_kiem_khi_tram`, `skill_thien_kiem_vu`, `skill_phi_kiem_truy_hon`, `skill_hoanh_kiem`, `skill_loi_dinh`, `ult_van_kiem` | 9 | ~270 (+ dự phòng làm lại ~30%: ≤ 360) |
| T2 **xong 08/12** (đã vào game, trừ `base_guard`) | P2: 10 chiêu + 5 vai nền riêng nam (`base_idle`, `react_hit`, `react_death`, `cue_enter`, `cue_win`; `base_guard` bản T2 bỏ, giữ clip chung) + `base_idle` nữ | 15 | ~450 |
| T3 **xong 08/12** (đã vào game: `skill_phan_anh`, hất ngã / đứng dậy, chạy lùi / ngang; xoay 90° chỉ trong thư viện; `base_guard` và `base_idle_rare` bỏ) | `skill_phan_anh` + `base_guard` làm lại + mục 4 (8 chung) + nữ | 16 | ~480 |

**Kết quả T1 (08/12)**: (soát hình dưới đây làm TRƯỚC khi sửa hướng rig nguồn của clip riêng, xem `docs/handbook/chr-v4.md` mục "Clip riêng P1": động tác lệch trục làm clip trông "dị tật"; cần soát lại) 9 clip đã cắt + nối vào game ở cả bốn model Kiếm tu (`docs/handbook/chr-v4.md` mục "Clip riêng P1"). Tripo ra đòn **sớm** (khung trúng 0,2–0,5 s, Lôi Đình ~1,5 s, không phải ~1,0 s như prompt) nên cắt bằng `from` nhỏ hoặc âm (giữ khung đầu). Soát hình ở Diễn Võ: `skill_kiem_khi_tram` đạt; `atk_1`, `skill_thien_kiem_vu` (giơ trời nhưng không chém xuống chỉ đất), `skill_hoanh_kiem` (kiếm dựng đứng trước mặt thay vì quét ngang), `skill_loi_dinh` (không giơ kiếm qua đầu, chỉ bật bước + hạ thấp) tạm dùng được; **nên làm lại**: `atk_2` (không có nhát chém, kiếm đứng yên; bản thử `atk_2_v02.glb` 08/12 cũng không đạt; **bản v03 `atk_2_v03.glb` đạt, đã thay 08/12**), `atk_3` (không rõ nhát đâm), `skill_phi_kiem_truy_hon` (thế đứng yên tay trái duỗi từ khung đầu, kiếm dựng xuyên vai; bản thử `phi_kiem_truy_hon_v02.glb` 08/12 cũng không đạt; **bản v03 `phi_kiem_truy_hon_v03.glb` đạt, đã thay 08/12**), `ult_van_kiem` (không giơ trời/chỉ, thân xoay ~60° không trở lại, kiếm cuối clip xuyên thân).

**Kết quả T2 (08/12)**: 10 chiêu (`skill_ho_the`, `skill_hoi_nguyen`, `skill_tam_diep`, `skill_kiem_dan`, `skill_thuan_di`, `skill_hoa_hinh`, `skill_ngu_kiem_tran`, `skill_tran_kiem`, `skill_kiem_anh_bo`, `skill_nghich_kiem`) + `base_idle` (nam; nữ có bản riêng `kt_base_idle_nu.glb`), `react_hit`, `react_death`, `cue_enter` (bản t2b), `cue_win` vào cả bốn thư viện Kiếm tu (số đo, cắt, G-khớp: `docs/handbook/chr-v4.md` mục "Clip riêng T2"). Hai chiêu lướt Kiếm Ảnh Bộ / Nghịch Kiếm Chuyển Phong phát clip riêng (bảng `SKILL_CLIP_BORROW` thắng `DASH_CLIP`); Phong Ảnh Bộ của Lâm Thồn giữ `move_dodge`. **`base_guard` giữ clip cũ** (bản T2 dáng quyền anh, bỏ). **Phân Anh Kiếm Ảnh vẫn mượn `atk_old_2` (T3; xong ở T3 bằng `skill_phan_anh`, `atk_old_*` gỡ 08/12)**. Mốc đổi kiếm trong clip: `cue_enter` rút kiếm 0,25 s, `cue_win` tra kiếm 1,6 s (prompt ghi ~1,6 / ~1,8 s; Tripo rút sớm). Soát hình dải 8 khung nam lp / nữ lp (Diễn Võ): đạt `skill_ho_the`, `skill_tam_diep` (chỉ nhát đầu khớp `hitAt`, nhát 2–3 ~0,64 / 0,90 s so với 0,5 / 0,8 s), `skill_hoa_hinh`, `skill_ngu_kiem_tran`, `base_idle` (nam thế nghiêng người như thế thủ; nữ đứng thả lỏng cầm kiếm thấp), `react_hit`, `react_death` (ngã ngửa, giữ dịch gốc), `cue_enter`, `cue_win`; **yếu / nên làm lại ở T3**: `skill_kiem_dan` (không thấy động tác kiếm, hai tay quanh mặt như đỡ đòn), `skill_hoi_nguyen` (biên độ nhỏ, tay lên mặt đầu/cuối clip), `skill_thuan_di` (lưỡi kiếm quét về SAU lưng, tay trái đẩy trước), `skill_nghich_kiem` (thế tấn dài đứng yên 0,3–0,9 s, thân ngả xa camera), `skill_kiem_anh_bo` (lưỡi kiếm ngang xuyên qua hông 0,3–0,5 s).

**Kết quả T3 (08/12)**: `skill_phan_anh` (Phân Anh Kiếm Ảnh, khung trúng 0,40 s đúng `hitAt`), `react_knockdown` + `react_getup` (cặp khớp nhau, thay clip chung; `react_getup` không còn đảo thời gian, chèn 0,3 s nằm → ngồi), `move_run_back`, `move_strafe_l`, `move_strafe_r` (vòng lặp, Chơi tay chọn theo hướng chạy so với hướng ngắm), `move_turn_l` / `move_turn_r` (bỏ quay khi dựng, CHƯA phát trong game: lý do và cách nối ở `docs/handbook/chr-v4.md` mục "Clip riêng T3") vào cả bốn thư viện Kiếm tu. **Loại**: `base_guard` t3a / t3b (tấn ngựa rộng, không giữ thế kiếm; `base_guard` vẫn là clip chung), `base_idle_rare` a / b (không có động tác ngắm lưỡi kiếm), `move_strafe_r` bản b (tay kiểu đấm bốc), `move_run_back` bản a (tay đưa lên mặt). Clip nữ riêng ở T3: không làm (nữ dùng clip chung retarget như nam).

Text_to_motion không tất định: mỗi motion một lần; không đạt (khung trúng không rõ, thân vặn, xuyên kiếm) thì báo trước khi chạy lại (một lần chạy lại = một lần trả phí mới).

### Tích hợp một clip

1. **Tripo** (Studio MCP): `tripo_text_to_motion` (segments mục 7, idempotency `dtl-kt-<clip>-v01`) → `tripo_retarget_model` lên model rig nam lp (motion riêng nữ: rig nữ lp, model `01a236a8-7aa5-7262-ac28-078f7f39f1c1` theo `lp_tasks.txt`) → tải GLB về `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/clips/<clip>.glb` (nữ: `chr_v4_nu/tripo/clips/`), ghi task id vào `clips/tasks.txt`.
2. **Pipeline** (`tools/asset-pipeline/src/chr-build.ts`): thêm vào `KT_EXTRA_CLIPS` (`file`, `from`, `to`, `noRoot`), `HIT_CLIPS` (clip có khung trúng), `TWO_HAND_HITS` (đỉnh ở tay trái: `skill_phi_kiem_truy_hon`, `skill_kiem_dan`, `skill_tran_kiem`), `LOOP_CLIPS` (clip lặp mới); mở clip `KT_EXTRA_CLIPS` cho nhóm `nam` (bản hi; hiện chỉ `lp` + nữ). Chạy `chr-v4`, đọc báo cáo `hitAt`, chỉnh `from` tới khi khung trúng = `hitAt` chiêu ± 1/30 s. `assets:optimize` sáu thư viện, `assets:push`, commit `tripoV4Clips.json` + manifest + sổ khóa (chỉ dòng của mình).
3. **Client**:
   - chiêu: sửa đúng **một dòng** `SKILL_CLIP_BORROW` thành clip mới (từ 08/12 mọi thư viện có cùng danh sách clip, pipeline dừng nếu thiếu; chiêu không có dòng phát `atk_1`);
   - đòn thường: `BASIC_MOVES` → `atk_1..3`, phát nhịp 1 (`basicMoveClip`; xong 08/12, `basicAttackClip` cắt + `V4_ATK_RATE` 1,7 gỡ cùng `atk_old_*`);
   - tuyệt chiêu: `ULT_CLIP` = `ult_van_kiem` (mọi hướng tu từ 08/12);
   - lướt: `idleClipFor` trả `DASH_CLIP` cho mọi `kind: 'dash'` TRƯỚC khi tra bảng → cho bảng thắng để Kiếm Ảnh Bộ / Nghịch Kiếm Chuyển Phong có clip riêng (từ 08/12 Phong Ảnh Bộ của Lâm Thồn phát `skill_kiem_anh_bo`);
   - vai nền nam (`base_idle`, `base_guard`, `react_hit`, `react_death`, `cue_enter`, `cue_win`): không sửa code (clip riêng mang cùng tên clip chung, thay trong thư viện; `base_idle` có thì trạng thái nghỉ tự dùng);
   - `cue_enter`/`cue_win` rút/tra kiếm: cần một mốc đổi kiếm lưng ↔ tay theo clip trong `TripoV4Player` (hiện kiếm chỉ vào tay khi clip đòn/chiêu phát);
   - sửa `clipApi.ts` lấy `hitAt` theo `idleSkillFrom` (mục 9) trước khi thay Lôi Đình Nhất Kiếm.
4. Diễn Võ Trường tự nhận clip mới trong danh mục (nhãn "(mượn tạm)" gỡ 08/12).

### Cổng nghiệm thu (mỗi PR đợt)

| Cổng | Đo | Đạt |
| --- | --- | --- |
| G-nhịp | `tripoV4Clips.json` + test `clipApi`/`idleClips` | \|khung trúng clip − `hitAt` chiêu\| ≤ 1/30 s ở mọi model; `castClipOf(...).rate` = 1,00 ± 0,05 (không còn ×2,2) |
| G-khớp | báo cáo `chr-v4` + Diễn Võ Thanh tra | lệch tư thế khung đầu/cuối so với `base_guard` trung bình ≤ 15°; clip lặp seam Hip ≤ 5° |
| G-ngắm | `pnpm shots dienvo --suite` (kịch bản `castAim`, `castAimD`, `castAimWD`, `castRing`, `kite*`) | lưỡi kiếm − mục tiêu khi chém chạy ≤ 25° (đang 61–79°, trước khi mượn 16–22°); ngực − mục tiêu không tệ hơn mốc trước #1547; trôi chân không tăng quá 0,03, độ đổ không tăng quá 1,5° (`REGRESS_TOL`) |
| G-hình | ảnh khung đỉnh ở camera chéo 720p + `pnpm shots idlestage --playclip <clip>`, so với tấm concept | đọc được tay/kiếm/hướng chém, không xuyên kiếm qua thân, không trượt chân thấy được |
| G-sạch | console, `pnpm test` vùng sửa, `pnpm typecheck`, `pnpm lint` | 0 lỗi |

## 9. Phát hiện và điểm chưa chắc

- **Lỗi nhịp Lôi Đình Nhất Kiếm**: `clipApi.ts` lấy `hitAt` từ `skills.json` (0,3) nhưng mô phỏng (`idleSkillFrom`) trúng ở `cast` = 1,5 s, khóa 2,0 s. Clip mượn trúng ~1,2 s trước sát thương. Sửa cùng lúc thay clip (mục 8).
- **Phân Anh Kiếm Ảnh** (`kind: buff`) không mô phỏng được nên chưa bao giờ ra trận; xếp P3.
- **Kiếm Vũ Tam Điệp**: mô phỏng chỉ một lần trúng (`hitAt[0]`), FX ba nhát; clip làm ba nhát theo dữ liệu, pipeline chỉ đo một đỉnh.
- **Tóc nam**: mô tả "ash-grey" đọc từ ảnh model nhỏ (`ref_nam_lp.jpg`); chưa có concept nam lp độ phân giải cao trong thư mục nguồn. Ảnh mẫu dùng ảnh model làm tham chiếu đính kèm.
- **Id model rig nam lp trên Tripo Studio** (cần cho retarget) chưa ghi trong thư mục nguồn (nữ có ở `lp_tasks.txt`); tra bằng `tripo_list_model_assets` (miễn phí) trước đợt T1.
- **Giá credit** là số tham khảo 30/11, chưa kiểm trên hóa đơn; MCP không có công cụ xem số dư: hỏi người dùng số dư trước mỗi đợt.
- **Sáu ảnh mẫu C0** (`base_guard`, `atk_1`, `skill_kiem_khi_tram`, `ult_van_kiem`, `base_idle_nu`, `react_hit_nu`): nhân vật, trang phục, tóc khớp model; bố cục 4–5 tư thế đọc được. Lệch nhỏ: hướng đánh không luôn về bên trái ảnh (tấm tuyệt chiêu chỉ sang phải ở khung đỉnh); nữ đứng nghỉ vẽ kiếm có chuôi kiểu vỏ trên lưng. Codex vẫn kẹt bước chép ở cả sáu ảnh: `gen.mjs` tự chép từ `generated_images` của phiên và giết cây tiến trình.
- **Khả năng của Tripo đặt nhát chém đúng giây**: không đảm bảo; vì vậy plan dựa vào cắt `from`/`to` của pipeline, prompt chỉ cần đỉnh rõ ở cuối đoạn đầu.
