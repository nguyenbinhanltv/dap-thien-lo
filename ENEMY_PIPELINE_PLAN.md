# Kế hoạch pipeline quái: concept → Tripo 3D → rig/anim → game

> Trạng thái 03/12/2026: **pha 1.1 xong** (kiểm kê + kế hoạch + bộ prompt + concept cho MỘT quái mẫu). Làm cuốn chiếu: chưa gọi Tripo (credit cần người dùng duyệt), chưa nhập model, chưa đổi gameplay hay dữ liệu.
> Nguồn số liệu: `packages/content/data/monsters.json`, `packages/content/data/idle/stages.json`, `packages/content/data/idle/bosses.json`, `apps/client/src/game/character/monsterSkins.ts`, `apps/client/public/assets/manifest.json` (bản trên máy chính), `assets/source/mon/*/meta.json`, `assets/budgets.json`.

## 0. Tóm tắt

- 94 loại quái trong `monsters.json`: **47 thường, 20 tinh anh, 27 Ải Chủ**. Cả 94 đều được dùng (23 Ải, 46 trận Ải Chủ); không còn loại nào "chưa dùng". Dòng "6 quái/boss idle chưa dùng" trong `CLAUDE.md` đã lỗi thời: 48 GLB quái/boss trong manifest đều có skin tham chiếu, và các boss mở rộng trước kia chưa dùng nay đều đã là Ải Chủ.
- **29 loại vẫn vẽ bằng model khối thủ tục** (`MonsterModel`, không GLB): 16 thường (trong đó `mon_tam_ma` là bản sao người chơi), 5 tinh anh, 8 Ải Chủ. Chúng dồn ở 9 Ải cuối (Hóa Thần → Dương Thực) cộng một Ải Chủ sớm: `boss_thach_tuong` ở `ac_tc_2_b` (Trúc Cơ).
- **Lỗi hình dễ thấy nhất là ở Biển Quái**: loại lính không có model xương thì `HORDE_FALLBACK_MON` vẽ thành **Sói Xám**. 16 loại lính của 9 Ải đang hiện thành bầy sói xám.
- Kế hoạch: 18 model mới qua Tripo (tầng **T**) + 10 biến thể đổi bảng màu trên asset sẵn có (tầng **R**, 0 credit) + 1 việc code (`mon_tam_ma` trong Biển Quái).
- **Quái mẫu: `mon_sa_no` (Sa Nô)**. Đã có 4 ảnh concept (mặt trước A-pose, trái, sau, 3/4), ngoài repo.
- Credit Tripo ước tính (chưa tiêu): mẫu **≈ 65** (tối đa ≈ 130 nếu phải dựng lại một lần); cả 18 model T **≈ 1.370–3.100**.

## 1. Kiểm kê

### 1.1 Số liệu

| Lớp | Tổng | Có GLB riêng | Mượn GLB của loại khác | Model khối (chưa có GLB) |
| --- | --- | --- | --- | --- |
| Thường | 47 | 20 | 11 | 16 (gồm `mon_tam_ma`, bản sao người chơi) |
| Tinh anh | 20 | 13 | 2 | 5 |
| Ải Chủ | 27 | 15 | 4 | 8 |
| **Cộng** | **94** | **48** | **17** | **29** |

"Mượn" nghĩa là dùng lại GLB của loại khác và đổi màu ở `MONSTER_SKINS`. Ví dụ Yêu Lang và U Minh Lang dùng Sói Xám; `boss_tu_nhan_ma_tuong` dùng model tinh anh 12 nghìn tam giác, dưới ngưỡng boss 20 nghìn.

**Model đang có:**

- **Thú Tripo + clip thủ tục** (`anim_quadruped.py`, `anim_biped_extra.py`, `anim_serpent.py`, `anim_bird.py`):
  - quái thường 2,9–9 nghìn tam giác, texture màu 1024, normal/ORM 512, 14–55 xương;
  - tinh anh 11–14 nghìn tam giác;
  - Ải Chủ 19–20 nghìn tam giác, texture 1536/1024.
- **Người trên xương UE5 Mannequin** (DV-2, 74–92 xương):
  - clip lấy từ thư viện UAL `anim_ual_native`;
  - lớp ngân sách `monster_mq`, `elite_mq`, `boss_mq`;
  - Ải Chủ 24–36 nghìn tam giác, texture 2048.
- Mọi GLB đang có đều đủ ba clip mà VAT của Biển Quái cần: `run`, `attack`, `death`.

**Meta nguồn:**

- 23 trong 29 loại thiếu model có `assets/source/mon/<id>/meta.json` trạng thái `planned`.
- Năm loại chưa có meta: `boss_ve_kieu`, `boss_thach_tuong`, `boss_dao_linh`, `boss_lo_linh`, `mon_lo_anh`.
- `mon_tam_ma` cũng không có meta, vì nó dùng model người chơi.

**Màu dữ liệu ngả đỏ/cam:** `color`/`accent` của bảy loại ngả đỏ/cam: `mon_sa_no` #8e4a32, `elite_sa_tuong` #8e4a32/#f2c36b, `mon_hoa_dieu` #7a3d2a/#f2c36b, `mon_dong_giap_khoi` #6e5538/#b8893c, `mon_may_ho`, `elite_may_lang_vuong` và `mon_tam_ma` (tím chói #b04bff).

- Hai trường này chỉ tô model khối và viền yêu khí.
- Ở Thủy Mặc, `tmGlowHex` đã kéo đỏ/cam về "son đất".
- Đổi `color`/`accent` cho khớp model mới là một PR dữ liệu riêng, sau khi có model.

### 1.2 Bảng đầy đủ

Cột **Dùng ở**:

- Ải (`ai_*`): quái xuất hiện trong đợt của Ải đó.
- `(đợt tinh anh)`: đợt cuối có cờ `elite`.
- `ac_*`: trận Ải Chủ.

Đọc mã Ải theo cảnh giới:

| Tiền tố | Cảnh giới |
| --- | --- |
| `nk` | Ngưng Khí |
| `tc` | Trúc Cơ |
| `kd` | Kết Đan |
| `na` | Nguyên Anh |
| `hth` | Hóa Thần |
| `ab` | Anh Biến |
| `vd` | Vấn Đỉnh |
| `ah` | Âm Hư |
| `ds` | Dương Thực |

#### Quái thường

| id | Tên | Dáng data | Hệ | Chiêu AI | Model đang vẽ | Tam giác LOD0 | Clip | Dùng ở |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `mon_soi_xam` | Sói Xám | wolf ×1.0 | Mộc | — | `mon_soi_xam` | 7.895 | attack, death, hit_light, idle, run | ai_nk_1 |
| `mon_thiet_boi_tru` | Thiết Bối Trư | boar ×1.15 | Thổ | — | `mon_thiet_boi_tru` | 7.862 | attack, death, hit_light, idle, run | ai_nk_2 |
| `mon_yeu_lang` | Yêu Lang | wolf ×1.3 | Thủy | combo | `mon_soi_xam` (mượn) | 7.895 | attack, death, hit_light, idle, run | ai_nk_1 |
| `mon_hoa_van_ho` | Hỏa Vân Hồ | fox ×1.1 | Hỏa | caster | `mon_hoa_van_ho` | 7.660 | attack, death, hit_light, idle, run, walk | ai_nk_2 |
| `mon_thach_vien` | Thạch Viên | ape ×1.5 | Thổ | combo | `mon_thach_vien` | 7.789 | attack, death, hit_light, idle, run | ai_nk_3 |
| `mon_u_minh_lang` | U Minh Lang | wolf ×1.45 | Thủy | caster | `mon_soi_xam` (mượn) | 7.895 | attack, death, hit_light, idle, run | ai_nk_3 |
| `mon_kiem_linh` | Kiếm Linh | fox ×1.2 | Kim | caster | `mon_hoa_van_ho` (mượn) | 7.660 | attack, death, hit_light, idle, run, walk | ai_nk_4 |
| `mon_thach_giap_te` | Thạch Giáp Tê | boar ×1 | Thổ | charge, reveal | `mon_thach_giap_te` | 7.784 | attack, death, hit_light, idle, run | ai_nk_4, ai_nk_6 |
| `mon_khai_mach_khoi_loi` | Khai Mạch Khôi Lỗi | ape ×1 | Thổ | leap | `mon_khai_mach_khoi_loi` | 7.912 | attack, death, hit_light, idle, run | ai_nk_5 |
| `mon_ngo_cong_au` | Ngô Công Ấu | serpent ×1 | Mộc | caster | `mon_ngo_cong_au` | 5.634 | attack, death, hit_light, idle, run | ai_nk_5 |
| `mon_mach_thuong_ho_ve` | Mạch Thương Hộ Vệ | ape ×1 | Kim | combo, line | `mon_mach_thuong_ho_ve` | 8.000 | attack, death, guard, hit_light, idle, run | ai_nk_6 |
| `mon_kinh_linh` | Kính Linh | ape ×1 | Kim | reflect | `mon_kinh_linh` | 7.603 | attack, death, guard, hit_light, idle, run | ai_nk_7 |
| `mon_phu_dao_thach_quy` | Phù Đảo Thạch Quy | wolf ×1.1 | Thổ | charge, reflect | `mon_phu_dao_thach_quy` | 7.473 | attack, death, hit_light, idle, run | ai_nk_7 |
| `mon_kinh_anh_gia` | Kính Nguyệt Chân Quân | ape ×1 | Kim | — | `boss_kinh_nguyet_chan_quan` (mượn) | 19.143 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ai_tc_1 (đợt tinh anh) |
| `mon_van_hac` | Vân Hạc | wolf ×1 | Thủy | caster | `mon_van_hac` | 6.587 | attack, death, hit_light, idle, run | ai_tc_1 |
| `mon_bich_ngoc_kim_thien` | Bích Ngọc Kim Thiền | serpent ×1 | Mộc | line | `mon_bich_ngoc_kim_thien` | 2.915 | attack, death, hit_light, idle, run | ai_tc_1 |
| `mon_tt_cot_ve` | Cốt Vệ Kiếm Thủ | wolf ×1 | Kim | — | `mon_cot_ve_kiem_thu` (mượn) | 8.000 | attack, death, hit_light, idle, revive, run | ai_tc_2 |
| `mon_tt_thach_tuong` | Thạch Tượng Võ Sĩ | ape ×1.15 | Thổ | leap | `mon_thach_tuong_vo_si` (mượn) | 7.450 | attack, death, guard, hit_light, idle, run | ai_tc_2 |
| `mon_tt_chien_ma` | Cổ Thành Chiến Ma | wolf ×1.1 | Hỏa | charge | `mon_co_thanh_chien_ma` (mượn) | 7.997 | attack, death, hit_light, idle, run | ai_vd_2 |
| `mon_tt_phan_than` | Phân Thân Thần Niệm | ape ×1 | Thổ | line | `boss_vo_dien_than_quan` (mượn) | 18.928 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ai_kd_1 (đợt tinh anh) |
| `mon_thach_tuong_vo_si` | Thạch Tượng Võ Sĩ | ape ×1 | Thổ | caster, reflect | `mon_thach_tuong_vo_si` | 7.450 | attack, death, guard, hit_light, idle, run | ai_kd_1 |
| `mon_da_minh_loc` | Dạ Minh Lộc | wolf ×1 | Thủy | charge, reveal | `mon_da_minh_loc` | 7.854 | attack, death, hit_light, idle, run | ai_kd_1 |
| `mon_cot_ve_kiem_thu` | Cốt Vệ Kiếm Thủ | ape ×1 | Kim | combo | `mon_cot_ve_kiem_thu` | 8.000 | attack, death, hit_light, idle, revive, run | ai_kd_2 |
| `mon_co_thanh_chien_ma` | Cổ Thành Chiến Ma | ape ×1 | Hỏa | line | `mon_co_thanh_chien_ma` | 7.997 | attack, death, hit_light, idle, run | ai_kd_2 |
| `mon_liet_hoa_ma_nguu` | Liệt Hỏa Ma Ngưu | wolf ×1 | Hỏa | charge, reveal | `mon_liet_hoa_ma_nguu` | 9.000 | attack, death, hit_light, idle, run | ai_na_1 |
| `mon_u_anh_cot_loc` | U Ảnh Cốt Lộc | wolf ×1 | Thủy | charge, reveal | `mon_u_anh_cot_loc` | 9.000 | attack, death, hit_light, idle, run | ai_na_1 |
| `mon_tan_chung` | Tẫn Chủng Cốt Khôi | ape ×1 | Mộc | combo | `mon_tan_chung` | 9.000 | UAL dùng chung | ai_na_2 |
| `mon_giac_kiem_trong_binh` | Giác Kiếm Trọng Binh | ape ×1 | Kim | combo, line | `mon_giac_kiem_trong_binh` | 8.993 | UAL dùng chung | ai_na_2 |
| `mon_kim_da_bong` | Bóng Kim Dạ | ape ×1.35 | Kim | — | `boss_kim_da_ma_hau` (mượn) | 29.999 | UAL dùng chung | ai_ab_2 |
| `mon_kd_bong_mac_ca` | Bóng Mặc Cả | ape ×1.35 | Kim | — | `boss_kim_da_ma_hau` (mượn) | 29.999 | UAL dùng chung | ai_ab_2 |
| `mon_kd_trien_bo_cham_ba` | Triền Bố Châm Bà | ape ×0.95 | Thủy | — | `mon_tan_chung` (mượn) | 9.000 | UAL dùng chung | ai_ds_2 |
| `mon_tam_ma` | Tâm Ma Ảnh | wolf ×1 | — | — | bản sao model người chơi | — | của người chơi | ai_hth_1 |
| `mon_anh_hac` | Ảnh Hạc | wolf ×1 | Thủy | charge, reveal | **khối thủ tục** | — | xoay khớp | ai_hth_1 |
| `mon_bong_re` | Bóng Rễ | ape ×1 | Mộc | line | **khối thủ tục** | — | xoay khớp | ai_hth_2 |
| `mon_hu_anh_ve` | Hư Ảnh Vệ | ape ×1 | Kim | reflect | **khối thủ tục** | — | xoay khớp | ai_hth_2 |
| `mon_quy_ho` | Quỷ Hồ | wolf ×1 | Thủy | leap, reveal | **khối thủ tục** | — | xoay khớp | ai_vd_1 |
| `mon_sa_no` | Sa Nô | ape ×1 | Thổ | line | **khối thủ tục** | — | xoay khớp | ai_ab_1 |
| `mon_dong_giap_khoi` | Đồng Giáp Khôi | ape ×1 | Kim | leap | **khối thủ tục** | — | xoay khớp | ai_ab_1 |
| `mon_kim_van_thu` | Kim Văn Thú | wolf ×1 | Kim | charge, reveal | **khối thủ tục** | — | xoay khớp | ai_vd_1 |
| `mon_hoa_dieu` | Hỏa Điểu | wolf ×1 | Hỏa | charge, line | **khối thủ tục** | — | xoay khớp | ai_vd_2 |
| `mon_lo_thach_ve` | Lộ Thạch Vệ | ape ×1 | Thổ | leap | **khối thủ tục** | — | xoay khớp | ai_ah_1 |
| `mon_may_lang` | Mây Lang | wolf ×1 | Thủy | charge, reveal | **khối thủ tục** | — | xoay khớp | ai_ah_2 |
| `mon_bia_linh` | Bia Linh | ape ×1 | Kim | reflect | **khối thủ tục** | — | xoay khớp | ai_ds_1 |
| `mon_may_ho` | Mây Hồ | fox ×1 | Hỏa | charge, line | **khối thủ tục** | — | xoay khớp | ai_ah_2 |
| `mon_lo_xa` | Lộ Xà | serpent ×1 | Mộc | line | **khối thủ tục** | — | xoay khớp | ai_ah_1 |
| `mon_thien_lo_su` | Thiên Lộ Sứ | ape ×1 | Kim | leap, line | **khối thủ tục** | — | xoay khớp | ai_ds_1 |
| `mon_lo_anh` | Lộ Ảnh | ape ×1 | Kim | — | **khối thủ tục** | — | xoay khớp | ai_ds_2 |

#### Tinh anh

| id | Tên | Dáng data | Hệ | Chiêu AI | Model đang vẽ | Tam giác LOD0 | Clip | Dùng ở |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `elite_huyet_nha_lang` | Huyết Nha Lang | wolf ×1.75 | Hỏa | combo, caster | `elite_huyet_nha_lang` | 11.288 | attack, death, hit_light, idle, run | ai_nk_1 (đợt tinh anh), ai_nk_4 (đợt tinh anh) |
| `elite_xich_dien_ho` | Xích Diễm Hồ | fox ×1.5 | Hỏa | caster | `elite_xich_dien_ho` | 11.746 | attack, death, hit_light, idle, run | ai_nk_2 (đợt tinh anh) |
| `elite_cu_nham_vien` | Cự Nham Thạch Viên | ape ×2.0 | Thổ | combo, caster | `elite_cu_nham_vien` | 12.000 | attack, death, hit_light, idle, run, slam, stun, sweep | ai_nk_3 (đợt tinh anh) |
| `elite_liet_cot_bao` | Liệt Cốt Báo Vương | wolf ×1 | Kim | combo, leap, reveal | `elite_liet_cot_bao` | 11.444 | attack, death, hit_light, idle, run | ai_nk_5 (đợt tinh anh) |
| `elite_ho_mach_khoi_tuong` | Hộ Mạch Khôi Tướng | ape ×1 | Thổ | leap, reflect | `elite_ho_mach_khoi_tuong` | 12.000 | attack, death, hit_light, idle, run, slam, stun, sweep | ai_nk_6 (đợt tinh anh) |
| `elite_xich_sa_ngo_cong` | Xích Sa Ngô Công | serpent ×1 | Mộc | caster, burrow, reveal | `elite_xich_sa_ngo_cong` | 11.629 | attack, death, hit_light, idle, run | ai_nk_7 (đợt tinh anh) |
| `elite_kinh_dien_ma_quan` | Kính Diện Ma Quân | ape ×1 | Kim | reflect, line | `elite_kinh_dien_ma_quan` | 11.997 | attack, death, hit_light, idle, run, slam, stun, sweep | ai_vd_1 (đợt tinh anh) |
| `elite_van_hac_vuong` | Tuyết Vũ Vân Hạc Vương | wolf ×1 | Thủy | caster, combo | `elite_van_hac_vuong` | 11.625 | attack, death, hit_light, idle, run | ai_tc_1 (đợt tinh anh) |
| `elite_loi_van_su_vuong` | Lôi Vân Sư Vương | wolf ×1 | Hỏa | caster, leap, reveal | `elite_loi_van_su_vuong` | 11.995 | attack, death, hit_light, idle, run | ai_vd_2 (đợt tinh anh) |
| `elite_tt_cot_kiem` | Cốt Kiếm Thống Lĩnh | ape ×1.1 | Kim | charge, line | `elite_cot_kiem_thong_linh` (mượn) | 11.998 | attack, death, hit_light, idle, run, slam, stun, sweep | ai_tc_2 (đợt tinh anh) |
| `elite_thach_tuong_dai_tuong` | Thạch Tượng Đại Tướng | ape ×1 | Thổ | caster, line | `elite_thach_tuong_dai_tuong` | 11.997 | attack, death, hit_light, idle, run, slam, stun, sweep | ai_kd_1 (đợt tinh anh) |
| `elite_da_minh_loc_vuong` | Dạ Minh Lộc Vương | wolf ×1 | Thủy | caster, charge, reveal | `elite_da_minh_loc_vuong` | 11.342 | attack, death, hit_light, idle, run | ai_na_1 (đợt tinh anh) |
| `elite_cot_kiem_thong_linh` | Cốt Kiếm Thống Lĩnh | ape ×1 | Kim | combo, line, leap | `elite_cot_kiem_thong_linh` | 11.998 | attack, death, hit_light, idle, run, slam, stun, sweep | ai_kd_2 (đợt tinh anh) |
| `elite_hoi_giac_cu_thu` | Hôi Giác Cự Thú | ape ×1 | Thổ | leap, line | `elite_hoi_giac_cu_thu` | 13.999 | UAL dùng chung | ai_na_2 (đợt tinh anh) |
| `elite_kd_huyet_giac_ma_tuong` | Huyết Giác Ma Tướng | ape ×1.15 | Hỏa | charge, line | `elite_hoi_giac_cu_thu` (mượn) | 13.999 | UAL dùng chung | ai_ab_2 (đợt tinh anh) |
| `elite_anh_hac_vuong` | Ảnh Hạc Vương | wolf ×1.2 | Thủy | charge, summon | **khối thủ tục** | — | xoay khớp | ai_hth_1 (đợt tinh anh) |
| `elite_hu_anh_nhan` | Hư Ảnh Nhân | ape ×1.1 | Kim | reflect, line | **khối thủ tục** | — | xoay khớp | ai_ds_1 (đợt tinh anh), ai_hth_2 (đợt tinh anh) |
| `elite_sa_tuong` | Sa Tướng | ape ×1.15 | Thổ | leap, line | **khối thủ tục** | — | xoay khớp | ai_ab_1 (đợt tinh anh), ai_ds_2 (đợt tinh anh) |
| `elite_may_lang_vuong` | Mây Lang Vương | wolf ×1.3 | Thủy | charge, leap | **khối thủ tục** | — | xoay khớp | ai_ah_2 (đợt tinh anh) |
| `elite_lo_thach_tuong` | Lộ Thạch Tướng | ape ×1.2 | Thổ | leap, line | **khối thủ tục** | — | xoay khớp | ai_ah_1 (đợt tinh anh) |

#### Ải Chủ (boss)

| id | Tên | Dáng data | Hệ | Chiêu AI | Model đang vẽ | Tam giác LOD0 | Clip | Dùng ở |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `boss_han_giao` | Hàn Giao | serpent ×2.4 | Thủy | slam, chant | `boss_han_giao` | 19.526 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_nk_1, ac_nk_1_b |
| `boss_kiem_khoi` | Kiếm Khôi | ape ×2.0 | Kim | slam | `boss_kiem_khoi` | 19.768 | attack, death, hit_light, idle, run, slam, stun, sweep | ac_nk_2, ac_nk_2_b |
| `boss_huyet_lang_vuong` | Huyết Lang Vương | wolf ×2.3 | Hỏa | slam, combo | `boss_huyet_lang_vuong` | 19.512 | attack, death, hit_light, idle, run, slam, stun, sweep | ac_nk_3, ac_nk_3_b |
| `boss_thu_mo_tuong` | Thủ Mộ Thạch Tướng | ape ×2.8 | Thổ | slam, chant | `boss_thu_mo_tuong` | 19.221 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_nk_4, ac_nk_4_b |
| `boss_dia_mach_long` | Địa Mạch Long | serpent ×0.85 | Thổ | slam, line | `boss_dia_mach_long` | 19.966 | attack, death, hit_light, idle, run, slam, stun, sweep | ac_nk_5, ac_nk_5_b |
| `boss_thach_tam_khoi_vuong` | Thạch Tâm Khôi Vương | ape ×1.3 | Thổ | leap, line, reveal | `boss_thach_tam_khoi_vuong` | 19.039 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_nk_6, ac_nk_6_b |
| `boss_thon_mach_ngo_cong_vuong` | Thôn Mạch Ngô Công Vương | serpent ×1.0 | Mộc | slam, chant | `boss_thon_mach_ngo_cong_vuong` | 19.303 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_nk_7, ac_nk_7_b |
| `boss_kinh_nguyet_chan_quan` | Kính Nguyệt Chân Quân | ape ×1 | Kim | sweep | `boss_kinh_nguyet_chan_quan` | 19.143 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_tc_1, ac_tc_1_b |
| `boss_van_hai_kinh_vuong` | Vân Hải Kình Vương | serpent ×0.55 | Thủy | line, slam, reveal | `boss_van_hai_kinh_vuong` | 19.058 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_tc_2 |
| `boss_vo_dien_than_quan` | Vô Diện Thần Quân | ape ×1 | Thổ | sweep | `boss_vo_dien_than_quan` | 18.928 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_kd_1, ac_kd_1_b |
| `boss_thien_khuyet_thu_linh` | Thiên Khuyết Thủ Linh | ape ×1 | Thổ | line, slam, summon, reveal | `boss_thien_khuyet_thu_linh` | 18.906 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_kd_2, ac_kd_2_b |
| `boss_tam_thu_nguc_khuyen` | Tam Thủ Ngục Khuyển | wolf ×1 | Hỏa | sweep | `boss_tam_thu_nguc_khuyen` | 36.000 | attack, chant, death, hit_light, idle, run, slam, stun, walk | ac_na_1, ac_na_1_b |
| `boss_xich_tan_cu_khoi` | Xích Tẫn Cự Khôi | ape ×1.5 | Thổ | slam, reveal | `boss_thach_tam_khoi_vuong` (mượn) | 19.039 | attack, chant, death, hit_light, idle, run, slam, stun, sweep | ac_vd_1, ac_vd_1_b |
| `boss_tu_nhan_ma_tuong` | Tử Nhận Ma Tướng | ape ×1.25 | Hỏa | line, sweep, summon | `elite_cot_kiem_thong_linh` (mượn) | 11.998 | attack, death, hit_light, idle, run, slam, stun, sweep | ac_vd_2, ac_vd_2_b |
| `boss_tu_quang_duc_chu` | Tử Quang Dực Chủ | ape ×1.4 | Thủy | sweep, line | `boss_vo_dien_than_quan` (mượn) | 18.928 | UAL dùng chung | ac_ah_1 |
| `boss_tan_hoa_kiem_co` | Tẫn Hỏa Kiếm Cơ | ape ×1.2 | Hỏa | sweep, charge | `boss_tan_hoa_kiem_co` | 23.990 | UAL dùng chung | ac_na_2 |
| `boss_thu_khich_duc_chu` | Thủ Khích Dực Chủ | ape ×1.0 | Thổ | line, reflect, summon, anchor | `boss_thu_khich_duc_chu` | 35.960 | UAL dùng chung | ac_na_2_b |
| `boss_nhat_thuc_duc_chu` | Nhật Thực Dực Chủ | ape ×1.7 | Thủy | — | `boss_thu_khich_duc_chu` (mượn) | 35.960 | UAL dùng chung | ac_ah_2, ac_ah_2_b |
| `boss_kim_da_ma_hau` | Kim Dạ Ma Hậu | ape ×1.35 | Kim | slam, chant, summon | `boss_kim_da_ma_hau` | 29.999 | UAL dùng chung | ac_ab_2, ac_ab_2_b |
| `boss_hu_anh_chu` | Hư Ảnh Chủ | ape ×2.8 | Thủy | line, reflect, summon | **khối thủ tục** | — | xoay khớp | ac_hth_1 |
| `boss_dinh_linh` | Đỉnh Linh | ape ×3.2 | Kim | line, summon | **khối thủ tục** | — | xoay khớp | ac_hth_2, ac_hth_2_b |
| `boss_phu_chu` | Phủ Chủ | ape ×3.0 | Thổ | faces, line, reflect, summon | **khối thủ tục** | — | xoay khớp | ac_ab_1, ac_ab_1_b |
| `boss_kieu_thu` | Kiều Thủ | ape ×3.2 | Kim | line, summon | **khối thủ tục** | — | xoay khớp | ac_ah_1_b |
| `boss_ve_kieu` | Vệ Kiều | ape ×2.3 | Thổ | faces, line | **khối thủ tục** | — | xoay khớp | ac_ds_1, ac_ds_1_b |
| `boss_thach_tuong` | Thạch Tượng | ape ×3.6 | Thổ | armor, slam, line | **khối thủ tục** | — | xoay khớp | ac_tc_2_b |
| `boss_dao_linh` | Đạo Linh | ape ×3.2 | Thủy | resist, line | **khối thủ tục** | — | xoay khớp | ac_hth_1_b |
| `boss_lo_linh` | Lộ Linh | ape ×3.8 | Kim | resist, line, summon | **khối thủ tục** | — | xoay khớp | ac_ds_2, ac_ds_2_b |

## 2. Quy chuẩn chung cho mọi quái mới

### 2.1 Thủy Mặc: bảng màu và quy tắc đỏ/cam

Texture của model vẫn là PBR cách điệu, vẽ tay, ánh sáng trung tính. Chất Thủy Mặc là **lớp render** chứ không vẽ vào texture:

- `tmMonsterColor` / `tmPalette` hòa mực;
- `tmHurtInk` thấm mực khi trúng đòn;
- `tmBossReadable` + `tmBossGroundMark` cho Ải Chủ.

Vì vậy concept và Tripo **không** vẽ loang mực hay viền đen, nhưng **chọn màu ngay từ đầu** trong dải dưới đây để lớp hòa mực không phải bẻ hue.

| Vai trò | Màu | Hex |
| --- | --- | --- |
| Giấy Tuyên (thân sáng, vải) | ngà giấy | #E6DDCB |
| Cát / đất nhạt | be cát | #CDBFA0 (ở Biển Quái nên hạ về #A89A7C, xem 2.2) |
| Đá | xám đá / đá tối | #7D786C / #464540 |
| Mực (sắt, bóng, mắt) | đen mực | #29292C |
| Điểm linh khí | ngọc bích | #7FE3D0 (≤ 5% diện tích) |
| Điểm quý | vàng cổ / đồng | #AE8B49 (đinh tán, viền, hoa văn) |
| Tà khí | tím than ma khí | #4A2B5E (khe mắt, vết nứt, ≤ 5%) |

**Đỏ/cam/son là màu dành cho vạch báo đòn của địch.** Thân quái, viền và điểm nhấn không được đỏ/cam.

- Quái hệ Hỏa (Hỏa Điểu, Mây Hồ) dùng **vàng cổ + mực** để gợi lửa.
- Chỉ dùng lửa thật khi người dùng quyết riêng (xem mục 9).
- Ngoại lệ đã có trong game: tóc/mắt Lâm Thồn, hai kiểu kiếm `khackim` và `uminh`, bảng `rift_*` của Dị Vực (Bắc Hoang, chỉ cho thực thể và kiến trúc vùng đó).

### 2.2 Đọc hình ở hai camera

Hai camera cần đọc được:

- **Chơi tay**: `followCam` cách 12 m. Thấy dáng, vũ khí, màu nhấn.
- **Biển Quái**: 26 m, nghiêng 1,0 rad, thu phóng 18–32 m. Lính thu nhỏ còn cỡ model × 0,62, đứng trên **sân giấy sáng** 120 m (`hordeArena.ts`); lính quanh người chơi 3,4 m còn ngả màu giấy (`CROWD_FOCUS`).

Ở 26 m, một con lính chỉ còn khoảng 20–30 px. Thứ đọc được là **bóng dáng + độ sáng tối**, không phải chi tiết. Quy tắc:

1. **Một hình chữ ký** khác mọi loại khác cùng Ải, đọc từ trên xuống. Ví dụ đòn gánh ngang của Sa Nô, nón rộng vành của Thiên Lộ Sứ, phiến bia đứng của Bia Linh.
2. **Độ tương phản với nền giấy.** Thân trung bình đến tối, hoặc có ít nhất một khối lớn tối (mực/đá tối) chiếm ≥ 25% bóng dáng. Quái toàn thân màu ngà dễ chìm vào sân giấy.
3. **Không chi tiết mảnh** dưới 0,15 m (dây, tua, xích dài): ở 26 m chúng thành nhiễu, và lính Biển Quái không có xương lò xo.
4. **Phần nguy hiểm** (vuốt, nắm đá, lưỡi) sáng hơn hoặc tương phản hơn phần còn lại (art bible 2.2).
5. Kích thước, hitbox, tầm đánh lấy từ dữ liệu (`scale` trong `monsters.json`); model không được đổi cảm giác chơi.

### 2.3 Ngân sách theo lớp

Số đọc từ `assets/budgets.json`. Các dòng in nghiêng là **đề xuất**, chưa có trong JSON. Thêm vào JSON ở PR tích hợp đầu tiên, có `perf-auditor` duyệt.

| Lớp | Tam giác LOD0 | LOD1 / LOD2 | Texture màu / dữ liệu | Xương | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| `monster` (thú) | 5.000–10.000 | 0,35 (≤ 3.000) / 0,12 (≤ 1.000) | 1024 / 512 | ≤ 60 | |
| `monster_mq` (người, Mannequin) | 5.000–10.000 | 0,35 (≤ 3.500) / 0,12 (≤ 1.200) | 1024 / 512 | ≤ 96 | |
| *`monster_horde` (đề xuất cho lính mới)* | *4.000–6.000* | *0,35 (≤ 2.000) / 0,12 (≤ 700)* | *1024 / 512* | *≤ 96* | Biển Quái nướng VAT từ LOD1 (desktop) hoặc LOD2 (thấp / màn chạm) |
| `elite` / `elite_mq` | 10.000–15.000 | 0,35 (≤ 5.000) / 0,12 (≤ 1.500–1.800) | 1024 / 512 | ≤ 60 / 96 | |
| `boss` / `boss_mq` | 20.000–50.000 | 0,35–0,5 (≤ 15.000) / 0,12–0,2 (≤ 5.000–6.000) | 1536–2048 / 1024–2048 | ≤ 80 / 96 | |

**Ràng buộc VAT** cho mọi quái thường, vì loại nào xuất hiện trong đợt thường cũng thành lính Biển Quái:

- **Mỗi mức LOD đúng một `SkinnedMesh`, một material.** `bakeVat` chỉ lấy lưới đầu tiên khớp LOD; phần lưới rời như vũ khí tách mesh sẽ biến mất khỏi bầy. Vũ khí, khiên, xích phải **liền lưới** và gắn cứng vào xương.
- Có đủ clip `run` (lặp, ≤ 1,0 s), `attack` (≤ 0,8 s, chạm sớm), `death` (≤ 1,5 s, kết thúc nằm trên đất, không trôi khỏi gốc).
- VAT nướng ở 30 khung/giây lúc tải. Bộ nhớ ≈ số đỉnh × số khung × 12 B. Ví dụ LOD1 2.000 tam giác (≈ 1.200 đỉnh) × 100 khung ≈ 1,4 MB mỗi loại.
- Đích đo hiện tại (`docs/handbook/horde.md`, cổng G1): 300 lính desktop < 150 draw, CPU p95 < 8 ms, tam giác tổng ≈ 1,17 triệu. Lính mới **không được làm tăng** tam giác bầy quá 10% so với lính đang có (LOD1 hiện ≈ 2,7 nghìn).

### 2.4 Rig

**Quái hình người** (thường, tinh anh, Ải Chủ dáng người) dùng **xương UE5 Mannequin chung của dự án** + clip UAL phát thẳng. Đường này đã chạy cho DV-2, xem `docs/handbook/monsters.md`.

- Tripo **không** rig (0 credit rig).
- `tools/blender/chr_v3.py` dựng xương: `--auto` hoặc `--landmarks`, cộng `--bind` vùng cứng cho đòn gánh, khiên, vũ khí liền lưới.
- Bind ở **A-pose** (không ép T-pose). Cấu hình theo mẫu `tools/blender/skins/dv2_*.json`.
- Client đặt `MonsterSkin.mannequin: true`, ClipMap lấy từ `MQ_CLIPS` / `MQ_ZOMBIE_CLIPS` / `MQ_SHIELD_CLIPS` (`apps/client/src/game/character/mannequinMonster.ts`).

**Thú, chim, rắn, vật thể** dùng rig tối giản riêng loài:

- **Bốn chân**: rig Tripo quadruped (≈ 20 credit) rồi `tools/blender/anim_quadruped.py`; hoặc rig thủ tục `sculpt_rig.py` (0 credit).
- **Chim**: `anim_bird.py`.
- **Rắn/rết**: `anim_serpent.py` (`import.serpent.auto`, chuỗi đốt tự đo).
- **Vật thể đi/bay** (bia, đỉnh, hồn): `biped_autorig.py` hoặc `anim_creature.py`.

Số xương thấp nhất đủ dùng: thú ≤ 35, rắn ≤ 20.

### 2.5 Clip

Tên clip phải khớp bảng clip game đang dùng (`ClipMap` trong `apps/client/src/game/character/states.ts`, bảng skin ở `monsterSkins.ts`):

| Trạng thái game | Thú / vật (clip trong GLB) | Người (UAL dùng chung) | Biển Quái (VAT) | Ai cần |
| --- | --- | --- | --- | --- |
| `idle` | `idle` | `Idle_Loop` (`Zombie_Idle_Loop`, `Idle_Shield_Loop`) | — | mọi loại |
| `walk` | `walk` (tùy) | `Walk_Loop` | — | tùy |
| `run` (Move) | `run` | `Jog_Fwd_Loop` | run (lặp) | mọi loại |
| `attack` (Attack 1) | `attack` | `Sword_Attack` / `Zombie_Scratch` | bite | mọi loại |
| `hit` (Hit/Stagger) | `hit_light` | `Hit_Chest` | — | mọi loại |
| `death` | `death` | `Death01` | death | mọi loại |
| `stun` (Stagger nặng) | `stun` | `Hit_Knockback` | — | tinh anh, Ải Chủ |
| `cast` (Cast) | `chant` (hoặc `guard` cho quái khiên) | `Spell_Simple_Idle_Loop` | — | tinh anh, Ải Chủ |
| đòn lớn `slam` (Attack 2) | `slam` (chạm ≈ 1,0 s) | `Sword_Attack` (chạm 0,33 s) | — | tinh anh, Ải Chủ |
| đòn lớn `sweep` (Skill) | `sweep` (chạm 0,85–0,9 s) | `Sword_Regular_A` (chạm 0,20 s) | — | tinh anh, Ải Chủ |

Thời điểm chạm của clip thủ tục phải khớp `QUAD_MOVES` / `BIPED_MOVES` / `SERPENT_MOVES` / `MQ_MOVES`. Đổi clip thì đo lại `refSpeed` bằng xưởng animation, theo chú thích trong `monsterSkins.ts`.

### 2.6 Gốc, trục, tỉ lệ

- Đơn vị 1 = 1 m, Y lên (glTF). Mặt trước nhìn +Z glTF (−Y Blender), gốc ở **giữa hai bàn chân trên mặt đất** (y = 0).
- `import_tripo.py` tự xoay theo xương đùi hoặc `import.yaw`, và tự scale theo `import.size`. Khai báo **kích thước thật ở scale 1**, ví dụ Sa Nô cao 1,7 m.
- Áp dụng hết transform trước khi xuất. Không node cha có scale. Không đặt gốc ở tâm khối.
- Quái bay (`hover` trong data) vẫn đặt gốc ở chân. Client tự nâng thân (`game/entities/hover.ts`).

### 2.7 Đặt tên, hồ sơ

- Id asset trùng id quái (`mon_`, `elite_`, `boss_`); thư mục nguồn `3d/quai/<id>/{concept,tripo,rig}` ở `dtl-asset-source`.
- Mỗi model mới: `assets/source/mon/<id>/meta.json` (`status`, `budgetClass`, `import`, mảng `concept` có prompt, mảng `tripo` có task id, báo giá và credit thật), một dòng `assets/LICENSES.md` ("Tripo gói Max + Codex, dự án sở hữu").

## 3. Các bước pipeline (cho mỗi quái)

| # | Bước | Ai làm | Lệnh / file | Cổng qua |
| --- | --- | --- | --- | --- |
| 1 | Concept 4 góc (trước A-pose, trái, sau, 3/4) theo bộ prompt mục 6 | Claude (Codex) | `codex exec -m gpt-6.2-astra`; ảnh lấy ở `C:\Users\PC\.codex\generated_images\<session>\` | người dùng duyệt ảnh |
| 2 | Tripo: Multiview → 3D (H3.1, PBR, `polycount` theo lớp, tam giác, không auto rig cho quái người) | người dùng duyệt credit, rồi Claude qua MCP `tripo` (hoặc người dùng bấm web) | `tripo_multiview_to_model` | không dính tay–thân, không bóng dưới chân, A-pose |
| 3 | Rig thú (nếu không làm thủ tục) | như trên | `tripo_rig_model` (quadruped/biped) | |
| 4 | Nhập: khai báo khối `import` trong `meta.json` | Claude | `tools/blender/import_tripo.py` qua `run.mjs` | chiều cao đúng ±1%, gốc ở chân |
| 5 | Rig/clip: người → `chr_v3.py` (Mannequin); thú → `anim_*.py` | Claude | `node tools/blender/run.mjs --only <id> --force` (grep `Traceback`) | 6 clip (+ `stun`/`chant`/`slam`/`sweep` cho tinh anh, Ải Chủ) |
| 6 | Tối ưu + LOD + KTX2 | Claude | `pnpm assets:build --only <id>` | trong ngân sách mục 2.3 |
| 7 | Kiểm | Claude + `asset-validator` | `pnpm assets:validate --only <id>`, `?mute=1&viewer=asset&file=…` | 0 lỗi |
| 8 | Nối game: thêm `MONSTER_SKINS[<id>]` (`lazy`, `refSpeed`, `legs`, `tmPalette`/`tmRim` nếu cần) | Claude | `apps/client/src/game/character/monsterSkins.ts` | `pnpm typecheck`, test skin |
| 9 | Chỉnh Thủy Mặc | Claude | `render/style/thuymac/monsterInk.ts` (chỉ qua khóa skin, không sửa quy tắc chung) | ảnh trước/sau ở 12 m và 26 m, cả `?style=goc` |
| 10 | Ảnh và đo | Claude | `pnpm shots asset --group <tiền tố>`, `pnpm shots idlestage --mode action`, `pnpm shots horde --mode sim` (WebGPU + `--renderer webgl2`, desktop + phone) | 0 lỗi console, không khung đen, G1 giữ nguyên |
| 11 | Đẩy R2 | Claude | `pnpm assets:push`; commit `manifest.json` + `assets/asset-lock.json` + meta (không nhị phân) | `pnpm docs:binaries` sạch |
| 12 | PR nhỏ, một quái (hoặc một nhóm R) mỗi PR | Claude | `perf-auditor` + `asset-validator` + `lore-keeper` (nếu đổi tên) | tự gộp theo quy trình |

Ghi chú quy trình:

- Codex hay kẹt ở bước chép ảnh. Brief không yêu cầu chép; đọc `session id` trong log rồi lấy ảnh ở `generated_images`. **Không chạy lại**, vì chạy lại tốn gấp đôi.
- Mọi lệnh Tripo tốn credit: báo giá trước, người dùng duyệt **từng đợt** (runbook `docs/tripo-runbook.md`: tối đa 300 credit mỗi đợt). Việc lỗi thì tra task trước, không tự chạy lại.
- Ghi task id và credit thật vào `meta.json` ngay sau mỗi bước.

## 4. Nhóm sản xuất và chỉ đạo hình từng quái

Tên nhóm A–E là tên nội bộ của kế hoạch, không đưa vào UI hay i18n. Dáng từng Ải Chủ bám theo lời dẫn và danh hiệu đã có trong `vi.json` (`mon.<id>.title`, `say.intro`).

Tầng **T** = model mới qua Tripo. Tầng **R** = biến thể bảng màu trên asset sẵn có. R tốn 0 credit: chỉ thêm `MONSTER_SKINS` với `asset` mượn + `tmPalette`. Cả tầng R gói vào một PR code và sửa ngay chỗ Biển Quái đang vẽ sói xám.

### Nhóm A: Hư Ảnh (Hóa Thần: Hư Ảnh Uyên `ai_hth_1`, Đỉnh Linh Đàn `ai_hth_2`)

Họ bóng mực: thân mực đậm, mép giấy, mắt ngọc.

| id | Tên | Tầng | Dáng / hình chữ ký | Bảng màu | Rig | Credit ước |
| --- | --- | --- | --- | --- | --- | --- |
| `mon_anh_hac` | Ảnh Hạc | R ← `mon_van_hac` | hạc bóng mực, cánh viền giấy | `tmPalette` dark #1E1D24, light #CFC9B8, glow #7FE3D0 | có sẵn | 0 |
| `elite_anh_hac_vuong` | Ảnh Hạc Vương | R ← `elite_van_hac_vuong` | hạc lớn, mào vàng cổ | dark #1A1920, light #BFB8A6, glow #AE8B49 | có sẵn | 0 |
| `mon_tam_ma` | Tâm Ma Ảnh | code | bản sao người chơi (giữ); Biển Quái cần nướng VAT từ bản sao này thay vì sói | — | của người chơi | 0 |
| `mon_bong_re` | Bóng Rễ | T | rễ mực bò bốn chi như nhện thấp, lõi rỗng như lồng đèn giấy ánh ngọc mờ | mực, gỗ tối, lõi #7FE3D0 nhỏ | bốn chân (Tripo 20 hoặc thủ tục) | 65–85 |
| `mon_hu_anh_ve` | Hư Ảnh Vệ | T | vệ binh giáp vảy xám mực không mặt, khiên gương đồng tròn liền tay trái | xám đá, mực, gương vàng cổ | Mannequin + `MQ_SHIELD_CLIPS` | 65 |
| `elite_hu_anh_nhan` | Hư Ảnh Nhân | T | kiếm khách bóng cao, áo dài bó, hai đĩa gương liền khung sau lưng như vầng hào quang | xám bạc, mực, vàng cổ | Mannequin + `MQ_CLIPS` | 65 |
| `boss_hu_anh_chu` | Hư Ảnh Chủ | T | "kẻ đứng sau mặt gương": bóng áo choàng cao (×2,8) lơ lửng, mũ trùm nhiều lớp màn giấy mỏng, mặt nạ ngọc nhạt, **một tấm gương đồng lớn bầu dục liền trước ngực**, không chân (váy chạm đất) | mực, giấy, ngọc | Mannequin (chân ẩn) + clip `Spell_*` | 65–130 |
| `boss_dao_linh` | Đạo Linh | T | linh thể ngồi thiền lơ lửng trong ba vòng mực đồng tâm (vòng liền lưới), dáng tròn | giấy trắng, mực, ngọc | thủ tục `anim_creature.py` | 65–130 |
| `boss_dinh_linh` | Đỉnh Linh | T | "hình người bằng đồng dựng lên từ cát": thân dưới là đỉnh đồng ba chân, thân trên người đồng nhô lên từ miệng đỉnh, hoa văn nổi (không chữ đọc được) | đồng cổ #4D3E2A, rỉ ngọc, vàng cổ, khói mực trong lòng | `biped_autorig.py` + thủ tục | 85–150 |

### Nhóm B: Sa / Đồng (Anh Biến: Sa Nô Hoang Nguyên `ai_ab_1`)

Họ cát và đồng: thân cát trung tính, đòn gánh đá và sắt tối.

| id | Tên | Tầng | Dáng / hình chữ ký | Bảng màu | Rig | Credit ước |
| --- | --- | --- | --- | --- | --- | --- |
| `mon_sa_no` | Sa Nô | **T (mẫu)** | nô bộc cát gầy, lưng còng, **đòn gánh đá ngang vai** (hình chữ T), băng vải giấy quấn sát, mặt nạ cát không mặt | cát, giấy, đá xám, sắt mực, đinh vàng cổ, khe mắt tím than | Mannequin + `MQ_ZOMBIE_CLIPS` | 65 |
| `mon_dong_giap_khoi` | Đồng Giáp Khôi | T | khôi lỗi rỗng giáp đồng tán đinh, thân thùng tròn, khớp cầu lộ, mũ trụ khe mắt | đồng tối #4D3E2A, rỉ ngọc nhỏ, mực | Mannequin + `MQ_CLIPS` | 65 |
| `elite_sa_tuong` | Sa Tướng | T | đốc công của Sa Nô: nửa đòn gánh làm giáp vai một bên, phiến đao đá liền tay, khăn choàng cát ghim chặt | như Sa Nô, thêm sắt tối nhiều hơn | Mannequin + `MQ_CLIPS` | 65 |
| `boss_phu_chu` | Phủ Chủ | T | "chủ nhân động phủ hai mặt": thân trên khổng lồ (×3,0) ngồi trên ngai liền cổng phủ đổ nát, **nửa người sáng (giấy) nửa người tối (mực)** chia dọc giữa thân, mặt nạ trước và sau đầu (cơ chế `faces`) | giấy, đá, mực, vàng cổ | Mannequin thân trên + khối cổng cứng | 85–150 |

### Nhóm C: Tàn Khư / Lôi Vân (Vấn Đỉnh: `ai_vd_1`, `ai_vd_2`)

| id | Tên | Tầng | Dáng / hình chữ ký | Bảng màu | Rig | Credit ước |
| --- | --- | --- | --- | --- | --- | --- |
| `mon_kim_van_thu` | Kim Văn Thú | T (phương án R ← `mon_da_minh_loc`) | thú thon dáng báo, da xám mực có vằn vàng cổ, sống mũi có gờ sừng | mực, xám, vàng cổ | Tripo quadruped 20 | 85 |
| `mon_quy_ho` | Quỷ Hồ | R ← `mon_hoa_van_ho` | cáo mực, chóp đuôi giấy, mắt tím than | dark #1E1B2E, light #B8B3A6, glow #4A2B5E | có sẵn | 0 |
| `mon_hoa_dieu` | Hỏa Điểu | R ← `mon_van_hac` | chim mực, mép cánh vàng cổ như than hồng **không đỏ** | dark #2A2620, light #CDBFA0, glow #AE8B49 | có sẵn | 0 |

### Nhóm D: Thiên Lộ (Âm Hư `ai_ah_1/2`, Dương Thực `ai_ds_1/2`, cộng `boss_thach_tuong` ở Trúc Cơ)

Họ đá đường mây: đá xám, rêu ngọc, mây giấy.

| id | Tên | Tầng | Dáng / hình chữ ký | Bảng màu | Rig | Credit ước |
| --- | --- | --- | --- | --- | --- | --- |
| `boss_thach_tuong` | Thạch Tượng | T (phương án R ← `boss_thien_khuyet_thu_linh`) | tượng đá khổng lồ (×3,6) dáng nặng, giáp đá xếp lớp (cơ chế `armor`), một tay là khối đá nện | đá xám, rêu ngọc, vàng cổ ở khe giáp | `biped_autorig.py` | 85–150 |
| `mon_lo_thach_ve` | Lộ Thạch Vệ | R ← `mon_thach_tuong_vo_si` | võ sĩ đá đường, rêu ở khe | đá xám nhạt + rêu ngọc | có sẵn | 0 |
| `elite_lo_thach_tuong` | Lộ Thạch Tướng | R ← `elite_thach_tuong_dai_tuong` | như trên, lớn hơn | đá xám + vàng cổ | có sẵn | 0 |
| `mon_lo_xa` | Lộ Xà | T | rắn dài, vảy là phiến đá lát đường, rêu ở kẽ | đá xám, rêu ngọc, mực | `anim_serpent.py` (thủ tục) | 65 |
| `boss_kieu_thu` | Kiều Thủ | T | "hình người bằng đá trắng" (×3,2) đứng chắn đầu cầu, **hai tay chống trên chuôi một thanh kiếm không lưỡi** cắm xuống đất, giáp vai hình lan can cầu đá | đá, đồng cổ, mực, giấy | Mannequin + `boss_mq` | 85–150 |
| `mon_may_lang` | Mây Lang | R ← `mon_soi_xam` | sói lông mây trắng, yên lưng xám mực | dark #5E5A52, light #E6DDCB, glow #7FE3D0 | có sẵn | 0 |
| `mon_may_ho` | Mây Hồ | R ← `mon_hoa_van_ho` | cáo mây, chóp đuôi vàng cổ (không cam) | dark #6B6458, light #E6DDCB, glow #AE8B49 | có sẵn | 0 |
| `elite_may_lang_vuong` | Mây Lang Vương | R ← `elite_huyet_nha_lang` | sói chúa lông mây, bỏ hẳn sắc đỏ của model gốc | dark #4A463F, light #E6DDCB, glow #7FE3D0 | có sẵn | 0 |
| `mon_bia_linh` | Bia Linh | T | **phiến bia đá đứng** đi bằng hai chân đá ngắn, vân mây nổi (không chữ đọc được), một mắt ngọc ở đỉnh bia | đá xám, mực, ngọc | `biped_autorig.py` (chân ngắn) | 65 |
| `mon_thien_lo_su` | Thiên Lộ Sứ | T | sứ giả đường mây, áo dài giấy bó sát, **nón rộng vành**, gậy đèn liền tay | giấy, mực, vàng cổ | Mannequin + `MQ_CLIPS` | 65 |
| `boss_ve_kieu` | Vệ Kiều | T | "người canh cầu hai mặt": mặt trước đá sáng, mặt sau đầu đá mực tối (cơ chế `faces`), kích liền tay | đá, đồng, mực | Mannequin + `boss_mq` | 85–150 |
| `mon_lo_anh` | Lộ Ảnh | R ← `mon_hu_anh_ve` (sau khi có) | ảo ảnh đường: Hư Ảnh Vệ nhạt màu | dark #6E6A60, light #E6DDCB, glow #FFF2C4 | có sẵn | 0 |
| `boss_lo_linh` | Lộ Linh | T | "con đường có một khuôn mặt" (×3,8): thân ghép từ phiến đá lát, sống lưng là bậc thang uốn, **phiến đầu khắc một khuôn mặt tĩnh**, cột đèn đá làm sừng | đá, giấy, vàng cổ | `biped_autorig.py` + `boss` | 85–150 |

### Nhóm E (tùy chọn, sau): thay model mượn của Ải Chủ

`boss_tu_nhan_ma_tuong` đang dùng model tinh anh 12 nghìn tam giác, dưới ngưỡng boss. Ngoài ra còn `boss_xich_tan_cu_khoi`, `boss_tu_quang_duc_chu` và `boss_nhat_thuc_duc_chu`.

- Nhóm này **không bắt buộc**: các skin mượn đã đổi màu có chủ ý.
- Mỗi con làm lại tốn 85–150 credit.
- Người dùng quyết sau khi xong A–D.

## 5. Thứ tự ưu tiên

1. **Mẫu `mon_sa_no`**: chạy trọn chuỗi concept → Tripo → Mannequin → VAT → Thủy Mặc, rồi đo. Chốt chuẩn trước khi làm hàng loạt.
2. **Gói R (10 biến thể bảng màu + `mon_tam_ma` trong Biển Quái)**: 0 credit, một PR code. Sửa ngay 8/16 loại lính đang hiện thành sói xám (7 lính đổi màu + Tâm Ma Ảnh).
3. **`boss_thach_tuong`**: Ải Chủ thiếu model **sớm nhất** (Trúc Cơ, `ac_tc_2_b`).
4. **Nhóm A** (Hóa Thần, cảnh giới đầu tiên có Ải toàn khối): `mon_hu_anh_ve`, `mon_bong_re`, `elite_hu_anh_nhan` (dùng cả ở `ai_ds_1`), `boss_dinh_linh`, `boss_hu_anh_chu`, `boss_dao_linh`.
5. **Nhóm B** (Anh Biến): `mon_dong_giap_khoi`, `elite_sa_tuong` (dùng cả ở `ai_ds_2`), `boss_phu_chu`.
6. **Nhóm C** (Vấn Đỉnh): `mon_kim_van_thu`.
7. **Nhóm D** (Âm Hư → Dương Thực): `mon_lo_xa`, `mon_thien_lo_su`, `mon_bia_linh`, `boss_kieu_thu`, `boss_ve_kieu`, `boss_lo_linh`.
8. Nhóm E nếu người dùng muốn.

Trong mỗi nhóm, làm lính trước, rồi tinh anh, rồi Ải Chủ:

- lính lộ diện nhiều nhất, vì 98% số quái ở Biển Quái là lính;
- Ải Chủ tốn credit nhất và cần cơ chế hình (mặt nạ `faces`, giáp `armor`) đã chốt.

### Vì sao chọn Sa Nô làm mẫu

- **Đại diện cho lớp khó nhất**: lính phải hợp VAT, rất ít tam giác, đọc được ở 26 m. Lớp này cũng có nhiều loại thiếu nhất (15 lính khối).
- **Chạy qua xương chung của dự án**: dáng người → Mannequin + UAL. Không tốn credit rig hay animation. Kiểm luôn đường lính Mannequin trong VAT (`pelvisScaledClips`), hiện mới chỉ có `mon_tan_chung` đi đường này.
- **Là quái "tên Ải"** (Sa Nô Hoang Nguyên): làm xong thấy ngay giá trị.
- Kéo theo cả họ Sa/Đồng (Sa Tướng, Đồng Giáp Khôi, Phủ Chủ), nên dùng lại được ngôn ngữ hình.
- **Chất liệu đặc, mờ** (cát, đá, vải, sắt): Tripo dựng tốt.
- **Hình chữ ký mạnh**: đòn gánh ngang khác hẳn sói, vượn, người trong game.
- **Rủi ro biết trước, có cách sửa**: đòn gánh liền lưới phải gắn cứng vào `spine_03`/`neck_01` (thử `--bind`); xích ngắn có thể rung.
- So với nhóm Hư Ảnh (đến trước trong tiến trình): nhóm đó là bóng mờ, bán trong suốt, khó cho Tripo và khó đọc trên nền giấy, nên làm sau khi chuỗi đã chạy ổn.

## 6. Bộ prompt concept đa góc (Tripo-friendly)

Mỗi quái sinh **4 ảnh**:

- (1) **trước, A-pose**, sinh từ chữ;
- (2) **trái**, (3) **sau**, (4) **3/4 trước-trái**: đều sinh **kèm ảnh (1) làm tham chiếu** (`codex exec -i`) để giữ đồng nhất.

Tripo Multiview dùng (1), (2), (3), có thể thêm phải nếu cần lật. Ảnh (4) để người dùng duyệt và để đối chiếu khi chỉnh Thủy Mặc. Khổ 1536×1024, nền xám trơn, ánh sáng phẳng.

**Lưu ý góc trái:** "Trái" là bên trái **của quái**. Quái nhìn về mép trái ảnh, thấy sườn trái của nó. Trước khi nạp Tripo, kiểm xem Tripo hiểu "left" theo phía nào. Nếu ngược, lật ngang ảnh, đừng sinh lại.

### 6.1 Khối chung (đặt sau dòng SUBJECT riêng của từng quái)

```text
STYLE: semi-realistic stylized 3D game asset concept, painterly hand-painted materials, believable anatomy, big shapes first and restrained fine detail, readable from far away.
COLOR (only these): xuan paper ivory #E6DDCB, sand beige #CDBFA0, stone grey #7D786C, dark stone #464540, iron/ink black #29292C, antique gold #AE8B49 only as tiny accents, jade #7FE3D0 or dark qi violet-black #4A2B5E only as tiny glowing accents. Large calm value blocks; at least one large dark mass.
RENDER: neutral flat even studio lighting from the front, soft diffuse light, no strong shadows, no rim light, no color cast, neutral white balance, plain light grey seamless background (#D8D8D8), no floor, no floor shadow, orthographic camera, whole figure centered and fully inside the frame with 8 percent margin on every side.
AVOID: no red, no orange, no cinnabar, no fire, no blood; no text, no letters, no calligraphy, no seal, no watermark, no logo, no signature, no frame border; no glow beyond tiny accents, no bloom, no particles, no dust, no smoke, no fog, no magic effects, no motion lines, no aura; no cel shading, no toon outlines, no black contour lines, no ink-wash blotches on the figure, no anime, no chibi, no photograph, no plastic look; no loose cloth ends, no long chains or ropes, no separate floating parts; no props on the floor, no second figure, no cropped body parts.
```

### 6.2 Khối góc nhìn

- **(1) trước:**

  ```text
  VIEW: strict orthographic FRONT VIEW, perfectly symmetrical. POSE: neutral A-pose for rigging — upright, head level, arms straight about 40 degrees away from the body with clear space between arms and torso, hands open, legs straight slightly apart, feet flat. FORMAT: landscape 1536x1024, single view only.
  ```

  Với thú bốn chân, thay POSE bằng:

  ```text
  neutral four-legged standing pose, all four legs straight and visible, head level, mouth closed, tail straight back
  ```

  Với rắn, thay bằng:

  ```text
  body laid in a gentle S on the ground, head raised slightly
  ```

- **(2) trái:**

  ```text
  Using the attached image as the exact design reference, draw the SAME <creature> in a strict orthographic LEFT SIDE PROFILE VIEW (it faces the LEFT edge of the image). Same pose, proportions, colors and materials. Same head height and foot baseline as the reference; do not enlarge to fill the frame. Nothing added or removed. FORMAT: landscape 1536x1024, single view only.
  ```

- **(3) sau:**

  ```text
  Using the attached image as the exact design reference, draw the SAME <creature> in a strict orthographic BACK VIEW, seen directly from behind, no face visible. Same pose, proportions, colors, materials; same head height and foot baseline. Nothing added or removed. FORMAT: landscape 1536x1024, single view only.
  ```

- **(4) 3/4:**

  ```text
  Using the attached image as the exact design reference, draw the SAME <creature> in a THREE-QUARTER FRONT-LEFT VIEW (turned about 45 degrees), camera slightly above eye level. Same pose, proportions, colors and materials; same scale. Nothing added or removed. FORMAT: landscape 1536x1024, single view only.
  ```

- **Lời dẫn cho Codex** (đặt đầu brief):

  ```text
  Use the built-in image generation tool to create exactly ONE image from the brief below. Do not run any shell commands and do not copy or save files: the generated image is collected automatically. After the image is generated, reply DONE and stop.
  ```

### 6.3 Dòng SUBJECT từng quái (tầng T)

Lưu ý từ soát lore: `vi.json` đang có vài cặp tên hiển thị trùng nhau (`mon_kinh_anh_gia` mang tên Kính Nguyệt Chân Quân, các bản `mon_tt_*`/`elite_tt_*` trùng tên bản ngoài trời); đó là chủ ý của dữ liệu, kế hoạch này không đổi tên.

Mỗi dòng mở đầu bằng:

```text
SUBJECT: original enemy design for a Chinese-fantasy cultivation game, ONE creature only, a 3D game asset turnaround reference image for image-to-3D modeling.
```

Kích thước ghi theo scale 1 của model; scale trong data nhân thêm ở game.

| id | Câu mô tả (tiếng Anh, dán sau SUBJECT) |
| --- | --- |
| `mon_sa_no` | (bản dùng thật, xem 7.1) a gaunt hunched humanoid sand thrall about 1.7 m tall, slightly long arms, body of dried compacted sand-clay with fine cracks, torso/forearms/shins tightly wrapped in weathered ivory cloth strips, a heavy horizontal grey stone yoke beam (1.4 m wide) across the shoulders behind the neck bound by two dark iron bands with tiny antique-gold rivets, a short rigid three-link broken chain at each yoke end, large stone-crusted empty hands, smooth faceless sand mask with two narrow dark eye slits, bare wide feet |
| `mon_hu_anh_ve` | a faceless phantom guard about 1.8 m tall in close-fitting ink-grey lamellar armor, smooth dark featureless helm, a round antique-bronze mirror shield fused to the left forearm, right hand an open armored gauntlet, armor plates large and simple, slightly thin elongated limbs |
| `mon_bong_re` | a low crawling creature about 1.6 m long made of gnarled black roots forming four spider-like limbs and a hunched body, a hollow cage-like core in the chest like a paper lantern holding a faint jade light, no face, root tips as claws |
| `elite_hu_anh_nhan` | a tall phantom duelist about 2 m tall, long fitted ink-grey coat to the knees (closed, no loose tails), faceless smooth mask of pale grey, two round antique-bronze mirror discs mounted on a rigid frame behind the shoulders like a halo, slender armored hands |
| `boss_hu_anh_chu` | a towering hooded phantom lord, upper body humanoid, many layered paper-thin ink-grey veils forming a long robe that reaches the ground (no visible legs), a pale jade porcelain mask, a large oval polished antique-bronze mirror fused to the chest, long sleeves closed around the hands, solid robe volume, calm floating posture |
| `boss_dao_linh` | a large meditating spirit figure, cross-legged, body of pale paper-white with ink-grey robe folds, enclosed by three solid concentric ink-black rings (rigid, attached to the body by short struts), serene featureless face, hands in a meditation mudra |
| `boss_dinh_linh` | a bronze guardian rising from an ancient ritual cauldron (ding): the lower body is a three-legged bronze cauldron about 1.6 m tall, from its mouth emerges a massive bronze humanoid upper body with broad arms and a plain helm-like head with a narrow eye slit, raised cloud-pattern relief (no readable characters), dark aged bronze with jade-green patina and antique-gold rims |
| `mon_dong_giap_khoi` | a hollow bronze puppet warrior about 1.8 m tall, barrel-shaped riveted bronze torso, visible spherical puppet joints at shoulders/elbows/knees, plain helm with a horizontal eye slit, simple bronze gauntlets, dark aged bronze with small jade-green patina |
| `elite_sa_tuong` | a sand overseer warrior about 2 m tall, same sand-clay body family as the sand thralls, half of a stone yoke worn as a massive pauldron on the right shoulder, a broad stone slab blade fused to the right hand, sand-colored cloth mantle pinned tight around the torso, dark iron bracers and belt |
| `boss_phu_chu` | a colossal seated lord whose throne merges into a ruined sand-buried gatehouse, upper body humanoid in layered stone-and-cloth court robes, the whole figure split vertically down the middle: left half pale xuan-paper ivory, right half ink-dark, an expressionless mask on the front of the head and a second mask on the back, antique-gold trims |
| `mon_kim_van_thu` | a lean feline beast about 1.7 m long, ink-grey hide with bold antique-gold stripe patterns, a low bony horn ridge along the nose, long tail, heavy forepaws |
| `boss_thach_tuong` | a massive stone colossus statue, heavy body of stacked carved stone armor plates with thin moss in the seams, one forearm ending in a huge stone block fist, small head sunk between broad shoulders, faint antique-gold in the armor gaps |
| `mon_lo_xa` | a long serpent about 4 m long whose back scales are flat grey paving stones with moss in the gaps, pale stone belly, blunt stone-plated head with small jade eyes |
| `boss_kieu_thu` | a giant bridge warden statue of pale white stone, broad upright humanoid, both hands resting on the pommel of a sword that has no blade (only hilt and guard planted on a stone base), shoulder guards shaped like carved stone bridge railings, ink-dark cloth wraps at the waist |
| `mon_bia_linh` | a walking stone stele spirit: a tall upright rectangular stone tablet body about 2 m tall carved with raised cloud relief (no readable characters), a rounded cap with a single jade eye, two short thick stone legs and two short stubby stone arms |
| `mon_thien_lo_su` | a road envoy about 1.8 m tall in a long fitted paper-white robe tied with a dark sash, a very wide flat conical bamboo hat hiding the face, a lantern staff fused to the right hand, ink-dark boots |
| `boss_ve_kieu` | a bridge guardian statue with two faces: a pale stone face on the front and an ink-dark stone face on the back of the head, heavy stone armor with bronze trims, a long halberd fused to both hands, broad stable stance |
| `boss_lo_linh` | an awakened road colossus built from fitted paving slabs, its spine a winding stone staircase, the head a raised slab carved with one calm serene face, two stone lantern posts as horns, arms of stacked slabs, faint antique-gold seams, solid compact silhouette |

## 7. Quái mẫu: Sa Nô (`mon_sa_no`)

### 7.1 Concept đã sinh

Bốn ảnh, Codex `gpt-6.2-astra`, ngày 03/12/2026, nằm ngoài repo, không commit. Sau khi duyệt, chép vào `dtl-asset-source/3d/quai/mon_sa_no/concept/`.

- `mon_sa_no_01_front.png`: mặt trước, A-pose.
- `mon_sa_no_02_left.png`: trái.
- `mon_sa_no_03_back.png`: sau.
- `mon_sa_no_04_three_quarter.png`: 3/4 trước-trái.

Thư mục: phiên làm việc, `scratchpad/enemy/sample/`; đường tuyệt đối ở báo cáo PR. Prompt đầy đủ và log nằm cùng thư mục: `prompts/`, `job0N.txt`, `log0N.txt`.

**Tự soát:**

- Bốn góc khớp nhau: đòn gánh, xích ba mắt, băng vải, mặt nạ.
- A-pose sạch: tay tách thân, chân tách, không bóng sàn, không chữ, không đỏ/cam.
- Hình chữ T của đòn gánh đọc rất rõ.

**Cần lưu ý:**

1. **Thân quá sáng cho sân giấy Biển Quái.** Cách sửa không tốn credit: hạ `tmTint` / `tmPalette` về be cát trung tính (#A89A7C) khi nối skin. Đòn gánh và xích tối giữ tương phản. Nếu chưa đủ thì sinh lại ảnh (1) với thân tối hơn trước khi gọi Tripo.
2. **Cơ bắp hơi chi tiết.** Ở 26 m chúng không hiện; LOD1 sẽ làm phẳng.
3. **Mắt xích là khối thủng.** Tripo có thể dính thành khối đặc. Chấp nhận được: ở xa chúng chỉ là vạch tối.
4. Ảnh trái chỉ thấy đầu đòn gánh. Đúng, vì đòn gánh nằm ngang theo vai.

### 7.2 Chuỗi dự kiến cho mẫu

1. Người dùng duyệt 4 ảnh (hoặc yêu cầu thân tối hơn).
2. Tripo `multiview_to_model` từ (1)(2)(3):
   - `polycount` 6000, tam giác, PBR, không rig;
   - báo giá trước, **≈ 65 credit** (giá web app H3.1 ghi 15/11);
   - tối đa 130 nếu phải dựng lại một lần.
3. `meta.json` khối `import`:
   - `size.height` 1,7;
   - `budgetClass` `monster_mq` (hoặc `monster_horde` nếu được duyệt);
   - `faceLimit` 6000.
4. Dựng xương: `chr_v3.py --auto --bind <vùng đòn gánh>` lên Mannequin. ClipMap `MQ_ZOMBIE_CLIPS` (dáng còng, vồ bằng `Zombie_Scratch`) hoặc `MQ_CLIPS`.
5. `pnpm assets:build --only mon_sa_no`, `assets:validate`, `asset-validator`.
6. Nối skin:
   - `MONSTER_SKINS.mon_sa_no`: `lazy`, `mannequin: true`, `tmPalette` cát trung tính;
   - **không** đổi `monsters.json`;
   - đổi `color`/`accent` #8e4a32 → tông cát là quyết định riêng.
7. Ảnh và đo:
   - `?idle=mock&stage=ai_ab_1` ở chơi tay;
   - `pnpm shots horde --mode sim` với Ải `ai_ab_1`;
   - so G1 với `origin/main`.
8. PR "quái mẫu Sa Nô", kèm ảnh trước/sau trong artifact phiên.

## 8. Credit Tripo ước tính (chưa tiêu)

Số dưới đây chỉ để tham khảo.

**Nguồn giá:** báo giá web app 15/11 (Multiview H3.1 65; Text→3D 30; rig 20) và CLI (image→3D 50). Giá qua MCP Studio **chưa kiểm**. Luôn báo giá trước (`--dry-run` hoặc nút Generate) rồi người dùng duyệt từng đợt.

| Hạng mục | Số model | Mỗi model (thường → xấu nhất) | Cộng |
| --- | --- | --- | --- |
| Mẫu `mon_sa_no` | 1 | 65 → 130 | **65–130** |
| Lính T còn lại (người: Hư Ảnh Vệ, Đồng Giáp Khôi, Thiên Lộ Sứ; vật/rắn thủ tục: Lộ Xà, Bia Linh; thú rig Tripo: Bóng Rễ, Kim Văn Thú) | 7 | 65–85 → 170 | 495–1.190 |
| Tinh anh T (Hư Ảnh Nhân, Sa Tướng) | 2 | 65 → 130 | 130–260 |
| Ải Chủ T (8 con, ≤ 20 nghìn mỗi lần dựng; con > 20 nghìn hoặc không phải người cộng thêm lần dựng/rig) | 8 | 85 → 150–200 | 680–1.600 |
| Gói R + `mon_tam_ma` | 11 | 0 | 0 |
| **Cả 18 model T** | | | **≈ 1.370–3.100** |
| Nhóm E (tùy chọn) | 4 | 85–150 | 340–600 |

Rig người: Mannequin thủ tục, 0 credit. Clip: UAL hoặc thủ tục, 0 credit.

Đề xuất chia đợt ≤ 300 credit theo runbook:

- đợt 1 = mẫu;
- đợt 2 = lính + tinh anh nhóm A;
- đợt 3 = Ải Chủ nhóm A;
- …

## 9. Quyết định cần người dùng

1. **Duyệt concept Sa Nô** (4 ảnh). Giữ bản sáng và hạ màu bằng shader, hay sinh lại ảnh (1) với thân cát tối hơn (≈ 1 lượt Codex)?
2. **Duyệt credit cho mẫu**: ≈ 65, trần 130, qua MCP `tripo` (Studio) hay người dùng tự bấm web app?
3. **Gói R** (10 biến thể đổi màu, 0 credit): đồng ý cho các loại đó dùng lại model sẵn có (hạc, cáo, sói, võ sĩ đá), hay muốn model riêng (cộng ≈ 650–850 credit)?
4. **Hệ Hỏa** (Hỏa Điểu, Mây Hồ) vẽ bằng vàng cổ + mực, không lửa đỏ/cam (đề xuất), hay cho phép ngoại lệ có phạm vi?
5. **Lớp ngân sách `monster_horde`** (4–6 nghìn LOD0, LOD1 ≤ 2 nghìn) cho lính mới: thêm vào `assets/budgets.json` ở PR mẫu?
6. **Đổi `color`/`accent` trong `monsters.json`** cho khớp model mới. Ví dụ Sa Nô #8e4a32 ngả gạch đỏ → tông cát. Làm cùng PR từng quái hay gom một PR dữ liệu?
7. **Nhóm E** (thay model mượn của Ải Chủ): làm hay không?
8. **Sửa dòng "6 quái/boss idle chưa dùng"** trong `CLAUDE.md`: cả 94 đã dùng, nên đề nghị sửa ở một PR tài liệu riêng.
