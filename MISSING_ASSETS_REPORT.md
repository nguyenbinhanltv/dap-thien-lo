# Báo cáo ảnh/icon còn thiếu: trang bị và UI idle (03/12/2026)

Phạm vi: giai đoạn 2.1, chỉ kiểm kê. Kèm **một bộ icon mẫu** sinh ngoài repo (6 icon trang bị Thanh Mạch). Cập nhật 03/12: 72 icon trang bị **đã tích hợp** (mục 5.3); 93 icon nội dung + chân dung (3.2–3.5), 20 sprite kit (3.6) và 36 tranh màn hình (3.7) **đã tích hợp** (mục 5.4).

## 1. Tóm tắt

- **UI idle hầu như chưa dùng ảnh nội dung riêng.** Không file nào trong `apps/client/src/ui/idle/` import `ContentIcon`, `UiIcon` hay `Portrait`. Mọi biểu tượng đi qua `TmIcon` (`apps/client/src/ui/u2/tm/icons.tsx`), gồm 25 tên:
  - 16 tên có sprite vẽ tay trong kit `tm` (`kit.json`, 51 mảnh WebP).
  - 9 tên chỉ có SVG nét đơn: `user bag seal plus close left right up down`.
- **Trang bị là chỗ hổng lớn nhất.** 72 Đồ Phổ (8 ô × 9 cảnh giới) chưa có ảnh nào.
  - Luyện Bảo vẽ icon theo ô (`ForgeScreen.tsx` dòng 21–22): vũ khí `sword`, đạo bào `user`, ngọc bội `seal`, đai lưng `bag`.
  - Bốn ô **hộ uyển, vân ngoa, giới chỉ, trang sức đầu rơi về icon `ore` (cục khoáng)**, tức đang dùng placeholder sai nghĩa.
  - Thẻ món đang mặc (`ItemCard`) chỉ có chữ, không có ảnh.
- **Atlas cũ thuộc thời MMORPG.** `assets/ui/icons.json` có 288 icon, phong cách bán tả thực khung đồng.
  - Có ảnh cho 9 viên đan, 5 chiêu Kiếm tu, `cur_linh_thach`, nhưng idle không dùng tới, và chúng **lệch phong cách** Thủy Mặc.
  - Đồ trong atlas là đồ bộ MMORPG (`itm_lk_*`, `itm_hg_*`…), không khớp ID `dp_*` của idle.
- **Không có đường dẫn hỏng.** Đã đối chiếu `kit.json`, `art.json` và hai tấm atlas với `assets/asset-lock.json` (843 mục): cả 51 mảnh kit, 44 ảnh `art` và 2 tấm atlas đều có trong sổ khóa và có trên đĩa sau `pnpm assets:pull`.
  - ID được tham chiếu nhưng thiếu trong atlas: `skl_ho_phong_hoan_vu`, `skl_ngung_than_an`, `skl_mai_hoa_phong_an`, `skl_co_chi_tran_the` (chiêu Lâm Thồn), `skl_phi_kiem_truy_hon`, cùng `skl_phong_anh_bo`, `skl_ngu_kiem_tran` (`methods.json`) và `itm_co_huyet_tinh` (`items.json`).
  - Hiện các ID này chưa làm vỡ gì, vì idle không gọi `ContentIcon`. Tuy vậy chúng sẽ rơi về emoji dự phòng nếu nối `ContentIcon` mà chưa có ảnh.
- **Ảnh có sẵn mà idle chưa dùng:**
  - 21 chân dung trong `art.json`: 7 boss, 6 tinh anh, 6 NPC, `player_m`, `player_f`. Phong cách bán tả thực cũ.
  - 17 màn tải.
  - Sprite `item_ticket` của kit.
- **Công cụ hiện có:**
  - `tools/codex-assets/gen.mjs`: khuôn prompt `icons` vẫn là phong cách bán tả thực + khung đồng, **không dùng được cho Thủy Mặc** nếu không thêm khuôn mới. Bước chép ảnh hay treo.
  - `tools/icons/sheets/codex-sheets.mjs`: tờ 3×2, tự lấy PNG ở `~/.codex/generated_images`. **Đây là đường nên dùng.**
  - `tools/icons/build.mjs`: atlas WebP 128 px, hai tấm `hud` và `items`.
  - `tools/uikit/cut.py` + `pack.py`: sprite kit `tm`, nền xanh.
  - `tools/codex-assets/pack.mjs`: ảnh lớn như chân dung và màn tải.

## 2. Quy ước đề xuất cho ảnh mới

| Loại | Nguồn (ngoài repo) | Đích trong game | Kích thước / định dạng |
| --- | --- | --- | --- |
| Icon nội dung (trang bị, vật phẩm, chiêu, huy hiệu) | `<DTL_ASSET_SOURCE>/2d/icon/tm/png256/<id>.png` | tấm atlas mới `icons-idle.<hash>.webp` trong `apps/client/public/assets/ui/`, đăng ký ở `assets/ui/icons.json` (đọc qua `ContentIcon`) | nguồn PNG RGBA 256×256 trong suốt, chủ thể chiếm ~88%; atlas ô 128×128 WebP q90; hiện ở 40–64 px CSS |
| Sprite khung/nút kit `tm` | `<DTL_ASSET_SOURCE>/2d/ui/tm/<id>.png` | `apps/client/public/assets/ui/tm/<id>.<hash>.webp` + `apps/client/src/ui/u2/tm/kit.json` (qua `tools/uikit/pack.py`) | WebP RGBA, cạnh 96–400 px theo mảnh; ngân sách kit tổng ≤ 450 KB |
| Chân dung tròn (avatar) | `<DTL_ASSET_SOURCE>/2d/chan-dung/tm/<id>.png` | atlas `icons-idle` (ô 128) hoặc `art/portraits` (qua `pack.mjs`) | PNG RGBA 256×256, khung tròn do mã vẽ |
| Băng-rôn / minh họa màn | `<DTL_ASSET_SOURCE>/2d/nen/tm/<id>.png` | `apps/client/public/assets/art/<nhóm>/<id>.<hash>.webp` + `art.json` (qua `pack.mjs`) | WebP 1200×360 (băng-rôn 10:3) hoặc 640×360 (ảnh Ải 16:9), q80 |

Phong cách chung (mọi nhóm):
- Tranh thủy mặc nét cọ khô, đầu nét thon.
- Nền ngà giấy cổ `#F0EADF`, loang xám `#A5AAA1`, xám lục `#647470`, mực `#262A29`.
- Kim tuyến `#B6A15A` chỉ làm điểm nhấn mảnh.
- Viền mực đậm, bóng đơn giản, đọc rõ ở 40 px.
- Không chữ, không khung, không quầng sáng.
- Không đỏ hoặc cam bão hòa: HPL2 dành đỏ cho vạch báo quái; Xích Luyện dùng đồng sẫm.
- Phẩm chất (6 bậc) **không vẽ vào ảnh**: mã tô viền/nền theo `data-q`, như atlas U2-I.

## 3. Bảng ảnh thiếu

Ký hiệu trạng thái:
- **THIẾU**: chưa có ảnh nào.
- **PH**: đang dùng placeholder sai nghĩa hoặc dùng chung.
- **LỆCH**: có ảnh nhưng là phong cách bán tả thực cũ.
- **GIỮ**: đã ổn, chỉ cần nối.

### 3.1 Trang bị (ưu tiên 1): 72 icon

Một icon cho mỗi Đồ Phổ `dp_<ô>_r<cảnh giới>` (ID trùng `packages/content/data/idle/blueprints.json`, tên ở `glossary.json` → `idle.blueprints`). Tám ô có Đồ Phổ (không tính Pháp bảo phụ `artifact`) của cùng một cảnh giới vẽ thành MỘT bộ (cùng chất liệu, cùng họa tiết), và độ sang tăng dần theo cảnh giới.

> **Trạng thái (03/12): ĐÃ TÍCH HỢP 72/72.** Tấm atlas trong suốt `icons-idle` (8×9 ô 128) đã lên R2 và nối vào Luyện Bảo (băng chuyền + Đồ Phổ Lục), `ItemCard` và tab Trang Bị của Tu Luyện; bốn ô từng hiện `ore` nay có icon đúng nghĩa. Cách nối ở mục 5.3.

| Asset ID / đích | Hạng mục | Kích thước & định dạng | Mô tả Thủy Mặc | Trạng thái |
| --- | --- | --- | --- | --- |
| `dp_weapon_r0…r8` → atlas `icons-idle` | Pháp kiếm (9) | PNG 256 RGBA → ô 128 WebP, 1:1 | kiếm thẳng hai lưỡi đặt chéo, chuôi quấn dây, tua ngắn; lưỡi mang mạch/chất liệu của bậc | **đã tích hợp** |
| `dp_robe_r0…r8` | Đạo bào (9) | như trên | đạo bào trải phẳng nhìn thẳng, tay rộng, đai lưng; viền áo mang họa tiết bậc | **đã tích hợp** |
| `dp_bracer_r0…r8` | Hộ uyển (9) | như trên | đôi hộ cổ tay vải quấn + phiến kim loại, đặt cạnh nhau | **đã tích hợp** |
| `dp_boots_r0…r8` | Vân ngoa (9) | như trên | đôi giày mũi mây, nhìn 3/4 | **đã tích hợp** |
| `dp_belt_r0…r8` | Đai lưng (9) | như trên | đai cuộn tròn có khóa đai làm điểm nhấn | **đã tích hợp** |
| `dp_jade_r0…r8` | Ngọc bội (9) | như trên | ngọc bội tròn/khuyết chạm khắc, dây tết + tua | **đã tích hợp** |
| `dp_ring_r0…r8` | Giới chỉ (9) | như trên | nhẫn một mặt đá, nhìn 3/4 | **đã tích hợp** |
| `dp_head_r0…r8` | Trang sức đầu (9) | như trên | phát quan búi tóc xuyên trâm dài | **đã tích hợp** |

Bản sắc từng bậc. Tên lấy từ Khoáng Thạch cùng bậc trong `glossary.json` → `idle.ores` (cột Đồ Phổ là đuôi tên Đồ Phổ, bỏ chữ "Thạch"), không đặt tên mới.

| Bậc | Đồ Phổ | Khoáng | Chất liệu / màu chủ đạo của bộ |
| --- | --- | --- | --- |
| r0 | Thanh Mạch | `kt_thanh_mach` (Thanh Mạch Thạch) | sắt xám mực + vải ngà mộc, một đường mạch lam lục chạy qua mỗi món (**bộ mẫu đã sinh**) |
| r1 | Huyền Thiết | `kt_huyen_thiet` | thép đen huyền, viền đồng mờ, họa tiết khối vuông |
| r2 | Xích Luyện | `kt_xich_luyen` | đồng luyện sẫm, vân lửa tôi bằng nét mực (không đỏ/cam bão hòa) |
| r3 | Nguyên Quang | `kt_nguyen_quang` | ngà sáng + kim nhạt, vân hào quang tròn |
| r4 | Hư Linh | `kt_hu_linh` | bạc xám mờ ảo, mép nhòe như sương loang |
| r5 | Anh Huyền | `kt_anh_huyen` | lam huyền đậm + ngọc bích, vân vảy |
| r6 | Đỉnh Cốt | `kt_dinh_cot` | ngà xương khắc, viền mực, hình núi đỉnh |
| r7 | Huyền Minh | `kt_huyen_minh` | mực đen sâu + bạc lạnh, vân sóng tối |
| r8 | Dương Hoàng | `kt_duong_hoang` | kim tuyến ấm trên ngà, vân mặt trời; bậc sang nhất |

Không cần Codex, vẽ bằng mã:
- 8 hình bóng ô trống (`slot_empty_<ô>`), dạng SVG trong `sysGlyphs`/`TmIcon`.
- 6 viền phẩm chất `Phàm phẩm…Thần phẩm`, đã có `data-q`.

### 3.2 Vật phẩm, nguyên liệu, tài nguyên: 23 icon

| Asset ID / đích | Hạng mục | Kích thước & định dạng | Mô tả Thủy Mặc | Trạng thái |
| --- | --- | --- | --- | --- |
| `kt_thanh_mach`, `kt_huyen_thiet`, `kt_xich_luyen`, `kt_nguyen_quang`, `kt_hu_linh`, `kt_anh_huyen`, `kt_dinh_cot`, `kt_huyen_minh`, `kt_duong_hoang` → atlas `icons-idle` | Khoáng Thạch (9) | PNG 256 → ô 128 | cục khoáng thô mặt cắt lộ mạch, màu theo bậc ở bảng 3.1; khối to, nét mực dày | **đã tích hợp** |
| `dan_manh_luc_1…3`, `dan_kim_cuong_1…3`, `dan_bao_huyet_1…3` | Đan dược (9) | như trên | viên đan tròn trên đĩa nhỏ, phẩm Hạ/Trung/Thượng thêm vân kim; Mãnh Lực ánh ngà-kim, Kim Cương xám đá, Bạo Huyết mực tím than (không đỏ) | **đã tích hợp** |
| `hb_thanh_diep_thao`, `hb_ngoc_tuy_chi`, `hb_tu_ha_lien_tam` | Linh thảo (3) | như trên | nhánh cỏ lá dài / nấm linh chi ngọc / đài sen tím than, nét cọ phóng | **đã tích hợp** |
| `tin_vat` | Tín Vật (1) | như trên | thẻ ngọc dẹt có dây tết | **đã tích hợp** |
| `tu_vi` | Tu Vi (1) | như trên | luồng khí cuộn quanh đan điền, xoắn mực + kim | **đã tích hợp** |
| `ve_quet` | Vé Quét Ải (0 mới) | sprite kit `item_ticket` | đã có sẵn | GIỮ (chỉ nối) |
| `linh_thach`, `dao_bai`, mảnh Đồ Phổ | Tiền tệ / mảnh (0 mới) | sprite kit `item_stone`, `item_dao`, `item_bp` | đã đúng phong cách | GIỮ |

### 3.3 Chiêu thức: 11 icon

| Asset ID / đích | Hạng mục | Kích thước & định dạng | Mô tả Thủy Mặc | Trạng thái |
| --- | --- | --- | --- | --- |
| `skl_hoanh_kiem_pha_mach`, `skl_thien_kiem_vu`, `skl_phi_kiem_truy_hon`, `skl_kiem_khi_tram`, `skl_van_kiem_quy_tong` → atlas `icons-idle` (id `tm_skl_*` để không đè atlas cũ) | Chiêu Kiếm tu (5) | PNG 256 → ô 128 | quạt kiếm khí 140°, mưa kiếm trong vòng kim, vòng phi kiếm quỹ đạo, ba vầng trăng khuyết, cự kiếm giáng; nét mực + kim tuyến | **đã tích hợp** |
| `skl_ho_phong_hoan_vu`, `skl_ngung_than_an`, `skl_mai_hoa_phong_an`, `skl_co_chi_tran_the` | Chiêu Lâm Thồn (4) | như trên | gió hộ thân xoáy, ấn ngưng thần, ấn hoa mai, cổ chỉ trấn thế; mực + kim (đỏ chỉ ở tóc/mắt nhân vật, không ở icon) | **đã tích hợp** |
| `atk_kiem_tu`, `atk_tuyet_thuc` | Đòn thường (2) | như trên | phi kiếm tự bắn / ba lưỡi liềm mực | **đã tích hợp** vào atlas `icons-tm` (`tm_atk_*`); chưa có chỗ hiện trong UI |

Không cần ảnh: Pháp Lệnh dùng lại icon chiêu (bỏ `★`, số trong vòng).

### 3.4 Cảnh giới, tiến độ, xếp hạng: 23 icon

Chỉ 9 đại cảnh giới đầu (Ngưng Khí → Dương Thực) có Ải trong idle, nên bộ huy hiệu dừng ở Dương Thực.

| Asset ID / đích | Hạng mục | Kích thước & định dạng | Mô tả Thủy Mặc | Trạng thái |
| --- | --- | --- | --- | --- |
| `realm_ngung_khi`, `realm_truc_co`, `realm_ket_dan`, `realm_nguyen_anh`, `realm_hoa_than`, `realm_anh_bien`, `realm_van_dinh`, `realm_am_hu`, `realm_duong_thuc` → atlas `icons-idle` | Huy hiệu đại cảnh giới (9) | PNG 256 → ô 128, 1:1 | ấn tròn vẽ cọ, biểu tượng tăng dần: khí xoáy, nền móng, kim đan, hài nhi ngồi thiền, thần quang, anh biến, đỉnh núi, âm hư, mặt trời | **đã tích hợp** |
| `path_kiem_tu`, `path_tuyet_thuc` | Hướng Tu (2) | như trên | kiếm thẳng trong vòng mực / lưỡi liềm mực ba vệt | **đã tích hợp** |
| `km_cong`, `km_thu`, `km_menh` | Kinh Mạch (3) | như trên | mạch công (kiếm khí theo kinh), mạch thủ (khiên vân), mạch mệnh (tim + mạch) | **đã tích hợp** |
| `pvp_so`, `pvp_trung`, `pvp_cao`, `pvp_dai_thanh`, `pvp_tong_su` | Đạo Vị Luận Đạo (5: Sơ, Trung, Cao, Đại Thành, Tông Sư) | như trên | thẻ bài mực tăng dần viền kim: 1–3 vạch, đại thành có mây, tông sư có kim tuyến đầy | **đã tích hợp** |
| `tower_mark` | Đạp Thiên Tháp (1) | như trên | tháp chín tầng nét cọ đứng giữa mây | **đã tích hợp** |
| `chest_1`, `chest_2`, `chest_3` | Rương {n} (Nhật Khóa, Mốc Thưởng) (3) | như trên | hộp gỗ sơn mài mực, khóa đồng, bậc cao thêm kim tuyến | **đã tích hợp** |

### 3.5 Chân dung / avatar: 36 ảnh

| Asset ID / đích | Hạng mục | Kích thước & định dạng | Mô tả Thủy Mặc | Trạng thái |
| --- | --- | --- | --- | --- |
| `por_<enemy>` cho 27 quái làm Ải Chủ (`stages.json`/`bosses.json`) → atlas `icons-idle` | Avatar Ải Chủ (27) | PNG 256 RGBA, đầu + vai, khung tròn do mã | chân dung mực nét phóng, nền trong suốt, mắt/điểm đặc trưng nhấn kim | **đã tích hợp** |
| `lb_tuyet_vi_ho`, `lb_moc_giap_khoi`, `lb_thanh_phong_kiem_dong`, `lb_da_dang_linh` | Linh Bạn (4) | như trên | hồ đuôi tuyết, khôi giáp gỗ, đồng tử kiếm, linh hồn đèn đêm | **đã tích hợp** |
| `sb_hac_lan_cu_mang`, `sb_co_tuong_thiet_khoi`, `sb_vong_dang_quy_mau` | Boss Tông Môn (3) | như trên | mãng vảy đen, khôi tượng sắt cổ, quỷ mẫu đèn vong | **đã tích hợp** |
| `por_kiem_tu`, `por_tuyet_thuc` | Avatar người chơi (2) | như trên | Kiếm tu áo ngà; Lâm Thồn tóc/mắt đỏ (ngoại lệ duy nhất có đỏ) | **đã tích hợp** |

### 3.6 Khung / nút / biểu tượng hệ thống kit `tm`: 26 sprite

| Asset ID / đích | Hạng mục | Kích thước & định dạng | Mô tả Thủy Mặc | Trạng thái |
| --- | --- | --- | --- | --- |
| `ico_user`, `ico_bag`, `ico_seal`, `ico_plus`, `ico_close` (+ bản `_w` ngà) → `assets/ui/tm/` + `kit.json` | Icon hệ thống (10) | WebP RGBA ~96×96, nền xanh qua `cut.py` | cùng nét cọ với `ico_tu`/`ico_gear` hiện có | **đã tích hợp** (WebP ≤128 px, `pack.py --add`) |
| `stat_hp`, `stat_mp`, `stat_atk`, `stat_def`, `stat_crit`, `stat_critmul`, `stat_cdr`, `stat_lifesteal`, `stat_dps`, `stat_ehp` | Icon chỉ số (10) | WebP RGBA ~64×64 | giọt huyết mực, giọt linh khí, kiếm, khiên, mắt kiếm, kiếm đôi, đồng hồ cát, giọt hút, nhịp kiếm, khiên + tim | **đã tích hợp** (WebP ≤96 px; bảng Thuộc Tính Tu Luyện) |
| `frame_q0…q5` | Khung ô phẩm chất (6) | WebP 9-slice ~128×128 | khung giấy xé, viền mực → kim tuyến theo bậc | **vẽ bằng mã** (`data-q`, đã quyết ở 5.2) |

Giữ bằng mã, không cần ảnh:
- Mũi tên `left right up down`.
- Ký tự `✓ ‹ › ▲ ▼ ➜ ×`.

### 3.7 Màn hình, băng-rôn, minh họa: ~36 ảnh

| Asset ID / đích | Hạng mục | Kích thước & định dạng | Mô tả Thủy Mặc | Trạng thái |
| --- | --- | --- | --- | --- |
| `ban_tu_luyen`, `ban_thien_thu`, `ban_luyen_bao`, `ban_thi_luyen`, `ban_bao_cac`, `ban_thap`, `ban_luan_dao`, `ban_tong_mon` → `assets/art/banner/` | Băng-rôn đầu trang (8) | WebP 1200×360 (10:3), q80 | tranh cuộn ngang: tọa thiền trên đá / đài thử thách Thiên Thử / lò luyện / sơn đạo / quầy bảo các / tháp mây / đài luận đạo / sơn môn; nửa trái nhạt để đặt chữ | **đã tích hợp** (nền thanh tiêu đề trang) |
| `ai_nk_1…7`, `ai_tc_1,2`, … `ai_ds_1,2` → `assets/art/stage/` | Thẻ Ải (23) | WebP 640×360 (16:9) | phong cảnh thủy mặc theo tên Ải (Tập Khí Cốc, Thanh Mạch Hạp…), núi loang, không người | **đã tích hợp** (đầu thẻ chi tiết Chọn Ải) |
| `empty_gear`, `empty_quest`, `empty_locked`, `empty_pvp`, `empty_bag` | Minh họa trạng thái trống (5) | WebP 480×320 | nét cọ đơn: giá kiếm trống, cuộn thư cuộn kín, cửa đá khóa, bồ đoàn trống, túi gấm rỗng | **đã tích hợp** (`EmptyArt`) |

## 4. Tổng theo nhóm và ước lượng Codex

Mỗi lượt Codex sinh một ảnh. Icon và avatar vẽ dạng tờ 3×2 (6 món/lượt, như bộ mẫu). Ảnh Ải vẽ tờ 2×2 (4 ảnh/lượt). Băng-rôn và minh họa trống vẽ đơn.

| Nhóm | Ưu tiên | Số asset mới | Lượt Codex |
| --- | --- | --- | --- |
| 3.1 Trang bị (72 Đồ Phổ) | **1** | 72 | **xong: đã dùng 14** (1 mẫu + 12 tờ + 1 tờ làm lại) |
| 3.2 Vật phẩm / nguyên liệu | 2 | 23 | **xong: 4** |
| 3.3 Chiêu thức | 2 | 11 | **xong: 3** (1 tờ đổi phong cách) |
| 3.4 Cảnh giới / tiến độ / xếp hạng | 3 | 23 | **xong: 4** |
| 3.5 Chân dung / avatar | 3 | 36 | **xong: 7** (1 tờ vẽ lại Linh Bạn) |
| 3.6 Kit `tm` (icon hệ thống, chỉ số; khung phẩm chất vẽ bằng mã) | 2 | 20 | **xong: 4** |
| 3.7 Màn hình / băng-rôn / minh họa | 4 | 36 | **xong: 13** (4 tờ băng-rôn 2 dải + 6 tờ Ải 2×2 + 1 tờ minh họa trống 3×2 + 2 tờ vẽ lại tháp, gộp `tower_mark`/`km_cong`) |
| **Cộng** | | **221** | **49 đã dùng** (ước tính ban đầu 52, dự phòng 60–62) |

- Dự phòng ~20% làm lại: **khoảng 60–62 lượt Codex** cho toàn bộ.
- **Đã xong toàn bộ (03/12): 221 asset, 49 lượt Codex.** Trang bị 14 lượt; các nhóm 3.2–3.7 32 lượt, cộng 3 lượt vẽ lại sau duyệt. Không lượt nào treo; không thử lại mù. Băng-rôn và minh họa trống gộp tờ nên rẻ hơn ước tính.
- Mỗi tờ 3×2 mất khoảng 1 phút. Bộ mẫu Thanh Mạch mất 55 giây, ra ngay lần đầu, không cần sinh lại.

## 5. Ảnh đã sinh (ngoài repo)

### 5.1 Bộ mẫu Thanh Mạch

- **Bộ:** Đồ Phổ Thanh Mạch (r0), 6 ô: `dp_weapon_r0`, `dp_robe_r0`, `dp_bracer_r0`, `dp_boots_r0`, `dp_ring_r0`, `dp_head_r0`.
  - Chọn 4 ô đang dùng icon `ore` sai nghĩa, cộng vũ khí và đạo bào.
  - Còn lại `dp_belt_r0` và `dp_jade_r0` cho lượt sau.
- **Cách sinh:** 1 lượt Codex, `codex exec` với model mặc định của CLI. Dùng bản sao `codex-sheets.mjs` (tự lấy PNG ở `~/.codex/generated_images`, không bắt Codex chép).
  - Tờ 3×2, 1536×1024, nền magenta đặc `#FF00FF`.
  - Không dùng nền xanh vì sẽ ăn mất màu ngọc/lục của đồ.
  - Băm prompt (sha256, 16 ký tự): `b9771437bff0d596`.
- **Hậu kỳ** (`post.py`, pillow + numpy):
  1. Key theo độ magenta `min(R,B) − G` (ngưỡng mềm 40–130).
  2. Despill R/B ở mép.
  3. Tô mép bán trong suốt về màu mực `#262A29`, vì mọi chủ thể có viền mực, nên không còn quầng hồng trên nền tối.
  4. Bỏ alpha < 6%.
  5. Cắt theo ô 512 rồi bbox thật (percentile 0,1–99,9%).
  6. Căn giữa, lề 6%: PNG 256 làm nguồn, WebP 128 q90 làm ô atlas (3,3–6,2 KB mỗi icon).
  7. Xóa màu điểm ảnh alpha 0.
- **Kiểm (QC):**
  - Không icon nào chạm mép ô.
  - 0 điểm ảnh đục còn hồng sau key.
  - Sau khi thu nhỏ còn 33–237 điểm ảnh ánh tím mờ ở mép, không thấy được ở 128 px.
  - Đỏ/cam bão hòa ≤ 5 điểm ảnh mỗi icon, dưới ngưỡng HPL2.
- **Contact sheet:** ảnh 1×, nền giấy `tex_paper` của kit. Mỗi icon hiện ở 40/48/64 px trên thẻ `card`, ở 128 px không nền, và ở 48 px trên đĩa mực `disc`.
  - Đọc rõ ở 48–64 px.
  - Ở 40 px, kiếm hơi mảnh.
  - Đồ màu ngà trên thẻ ngà nhờ viền mực mới tách được.

### 5.2 Đủ 72 icon trang bị (03/12, ngoài repo)

- **Đã duyệt** (điều phối viên, người dùng đã cấp hạn mức Codex):
  - Giữ phong cách bộ mẫu.
  - Làm 72 icon, mỗi Đồ Phổ một icon; các bậc phải phân biệt rõ.
  - Khung phẩm chất vẽ bằng mã.
  - Chưa dọn atlas cũ, chưa vẽ lại chân dung boss.
- **Bố cục tờ:** mỗi tờ là MỘT ô trang bị qua 6 bậc liền nhau, nên giữ cùng dáng và thấy rõ bậc nào sang hơn.
  - `g01` kiếm r0–r5 (vẽ lại kiếm r0 với lưỡi rộng, viền dày để đọc được ở 40 px).
  - `g02`–`g04`, `g07`, `g08`: đạo bào, hộ uyển, vân ngoa, giới chỉ, trang sức đầu, mỗi tờ r1–r6.
  - `g05`, `g06`: đai lưng r0–r5, ngọc bội r0–r5.
  - `g09`–`g12`: các bậc r6–r8 còn lại.
  - Mô tả chất liệu từng bậc trong prompt dùng đúng câu chữ của bảng 3.1. Kim tuyến tăng dần theo bậc.
- **Lượt Codex:** 14 cho cả nhóm (1 mẫu + 12 tờ + 1 tờ làm lại). Không lượt nào treo hay hỏng; ảnh tự lấy từ `~/.codex/generated_images`.
- **Làm lại:** chỉ `dp_weapon_r6`, `dp_weapon_r7`, `dp_weapon_r8`, bằng tờ `g09b`. Bản đầu ở `g09` vẽ kiếm ngược hướng (mũi xuống trái) và lưỡi kiểu đao một lưỡi, lệch dáng cả họ. Đai lưng r6–r8 của `g09` giữ nguyên.
- **Hậu kỳ:** như bộ mẫu, đổi bước cắt.
  - Không cắt theo lưới cứng nữa. Mỗi thành phần liên thông (hàm `label` của `tools/uikit/cut.py`, không nở) được gán vào ô theo trọng tâm. Lý do: kiếm r6–r8 và nút dây ngọc bội lấn qua ranh ô, cắt lưới sẽ mất mũi kiếm hoặc dính sang ô bên cạnh.
  - Ra 72 PNG 256 và 72 WebP 128 (tổng 411 KB, 3–8,6 KB mỗi icon).
- **Kiểm (QC) cả 72:**
  - 0 ô trống, 0 điểm ảnh đục còn hồng.
  - Không icon nào bị cắt. `dp_jade_r5` có đuôi tua cách mép ảnh 2–3 px nhưng vẫn trọn.
  - Đỏ/cam nhìn thấy được tối đa 7 điểm ảnh mỗi icon (`dp_head_r8`), đa số 0–1. Tiêu chí: hue ≤ 30° hoặc ≥ 345°, đủ sáng, R vượt G > 70.
  - Ngưỡng môi trường `isRedOrangeRgb` (hue ≤ 45°) bắt cả kim tuyến/vàng đất của bậc cao nên không dùng cho icon đồ.
  - Xem contact sheet: kiếm đọc được ở 40 px; mọi ô khác rõ ở 40–48 px.
- **Contact sheet theo ô** (`contact/<ô>.png`): r0–r8 cạnh nhau, ở 40 px và 48 px trên thẻ `card`, 40 px trên đĩa mực `disc`, và 128 px không nền, trên giấy `tex_paper`.

### 5.3 Nối vào game (đã tích hợp, 03/12)

Đã làm đúng kế hoạch dưới đây. Kết quả:
- Tấm `icons-idle.fa5072cd40.webp`: 1024×1152, 465 676 B (~455 KB), nền trong suốt. Đóng bằng `pnpm icons:build --only idle` (không đụng hai tấm cũ, hash `hud`/`items` giữ nguyên). Nạp lười: chỉ tải khi mở Luyện Bảo hoặc Tu Luyện → Trang Bị, không vào tải lần đầu.
- `gearIconId(slot, ilvl)` ở `packages/shared/src/idle/gear.ts` (+ `gear.test.ts`). Món đang mặc lấy icon Đồ Phổ cùng ô của đại cảnh giới lúc rèn.
- Component `apps/client/src/ui/idle/GearIcon.tsx`: `ContentIcon` (thêm prop `fallback`) với `TmIcon` theo ô làm dự phòng khi atlas chưa tải; khung phẩm chất là viền `data-q` vẽ bằng CSS (`idle.css`).
- Nguồn gốc: `assets/source/icon/icons_idle_dp/meta.json` (băm prompt từng tờ), dòng giấy phép ở `assets/LICENSES.md`; PNG + tờ gốc ở `<DTL_ASSET_SOURCE>/2d/icon/tm/`.
- `pnpm shots idleui --only forge,upgrade,gear,codex` (cảnh mới `gear`, `codex`) ở WebGPU và WebGL2.

Kế hoạch gốc:

1. **Nguồn ảnh:** chép 72 PNG 256 vào `<DTL_ASSET_SOURCE>/2d/icon/tm/png256/` (thư mục nguồn chung, ngoài repo).
2. **Atlas:** `tools/icons/build.mjs` thêm tấm thứ ba `idle`.
   - Đọc các ID `dp_*` từ `blueprints.json`, lấy ảnh ở `2d/icon/tm/png256`.
   - Nền **trong suốt**. Hai tấm cũ tô nền `#123B45`, không hợp giấy ngà.
   - 8 cột × 9 hàng, ô 128, tức 1024×1152 WebP q90 (ước ~420 KB), ra `apps/client/public/assets/ui/icons-idle.<hash>.webp`.
   - `apps/client/public/assets/ui/icons.json` thêm `sheets.idle`. `pnpm icons:check` cũng kiểm tấm mới.
3. **Client:** `ContentIcon` đã nạp lười mọi tấm ngoài `hud`, và regex tên tệp đã nhận `icons-idle.*`, nên không phải sửa tầng nạp.
   - Món đang mặc không lưu ID Đồ Phổ, chỉ có ô + `ilvl`. Cần thêm hàm `gearIconId(slot, ilvl)` trả `dp_<ô>_r<majorRealmOf>` (đặt ở `packages/shared/src/idle/gear.ts`, có test).
   - Thay `TmIcon` theo ô bằng `ContentIcon` ở ba chỗ: băng chuyền và Đồ Phổ Lục của `ForgeScreen.tsx` (ID Đồ Phổ có sẵn), `ItemCard` ở `BuildScreen.tsx`, và tab Trang Bị của `CultivateScreen.tsx`.
   - Giữ `TmIcon` làm dự phòng khi atlas chưa tải. Khung phẩm chất giữ `data-q` vẽ bằng mã.
4. **Phát hành:** `pnpm assets:push --only assets/ui --no-lock`, thêm mục vào `assets/asset-lock.json`, ghi meta nguồn gốc (`promptHash`) cho mỗi tờ. Kiểm bằng `pnpm shots idleui --only forge,upgrade` ở WebGPU và WebGL2.

### 5.4 Các nhóm ngoài trang bị (03/12, ngoài repo)

Làm cuốn chiếu: mỗi nhóm (và mỗi kiểu ảnh màn hình) sinh MỘT tờ thử trước, tự soi theo phong cách bộ trang bị, rồi mới sinh phần còn lại.

| Nhóm | Asset | Lượt Codex | Đầu ra (mỗi id) | Ghi chú QC |
| --- | --- | --- | --- | --- |
| 3.2 Vật phẩm | 9 Khoáng, 9 đan, 3 linh thảo, `tin_vat`, `tu_vi` | 4 | PNG 256 + WebP 128 | cùng họ trang bị; Khoáng theo đúng bảng bậc của 3.1 |
| 3.3 Chiêu | 9 chiêu + 2 đòn thường | 3 | PNG 256 + WebP 128 | tờ thử `s1` vẽ vệt khí mảnh, trong suốt nên lọt nền và khó đọc ở 48 px; đổi sang ấn tròn giấy ngà nét đậm (cùng họ huy hiệu) rồi sinh lại `s1` và `s2` |
| 3.4 Huy hiệu | 9 đại cảnh giới, 2 Hướng Tu, 3 Kinh Mạch, 5 Đạo Vị, tháp, 3 rương | 4 | PNG 256 + WebP 128 | `km_cong` vẽ lại thành đĩa viền vàng (cùng họ `km_thu`); `tower_mark` vẽ lại 9 tầng (dáng mảnh, ở 40 px hơi nhỏ) |
| 3.5 Chân dung | 27 Ải Chủ, 3 boss Tông Môn, 4 Linh Bạn, 2 người chơi | 7 | PNG 256 + WebP 128, cắt tròn bằng mã | Lâm Thồn: đỏ CHỈ ở mắt (20 điểm ảnh, ngoại lệ đã duyệt); 4 Linh Bạn vẽ lại nét cứng cùng họ boss; khói của `lb_da_dang_linh` ra tím, đã khử về xám mực bằng mã |
| 3.6 Kit `tm` | `ico_user/bag/seal/plus/close` + bản `_w`, 10 `stat_*` | 4 | PNG 256 + WebP 192 | cùng kiểu hình nhân mực của `ico_*` hiện có; bản mực dùng trên nền sáng, bản `_w` trên nền tối |
| 3.7 Màn hình | 8 băng-rôn, 23 thẻ Ải, 5 minh họa trống | 13 | băng-rôn PNG + WebP 1200×360; thẻ Ải 640×360; minh họa trống 480×320 trong suốt | tranh full-bleed tách theo rãnh magenta; nửa trái băng-rôn để trống cho chữ; `ban_thap` vẽ lại 9 tầng |

- **Kiểm (QC) cả 149 ảnh:**
  - 0 ô trống, 0 điểm ảnh đục còn hồng, không icon nào chạm mép ảnh.
  - Đỏ/cam nhìn thấy được chỉ ở mắt Lâm Thồn (20 điểm ảnh) và vệt sáng viên kim đan `realm_ket_dan` (13 điểm ảnh màu vàng ấm, không đỏ). Mọi ảnh khác ≤ 8.
- **Làm lại:**
  - Tờ chiêu `s1`: đổi phong cách sau tờ thử.
  - Sau duyệt 03/12, tờ `r1`: 4 Linh Bạn vẽ lại nét cứng (bản cũ tròn trịa, dễ thương).
  - Sau duyệt 03/12, tờ `t1` và `t2`: băng-rôn tháp + `tower_mark` + `km_cong` gộp chung một tờ.
    - Cả hai lượt Codex đều vẽ tháp 8 mái, nên tầng thứ 9 được thêm bằng mã: nhân một dải tầng giữa, chỉ hòa trong bóng tháp.
  - Bản cũ lưu ở `raw/v1` của từng nhóm.
- **Nối vào game:**
  - **Đã tích hợp** icon nội dung (3.2–3.5), 03/12: hai tấm mới thay vì nhồi vào `icons-idle`. `icons-tm.<hash>.webp` (57 ô, 1024×1024, ~355 KB; khóa chiêu `tm_skl_*`/`tm_atk_*`) và `icons-por.<hash>.webp` (36 chân dung, 1024×640, ~318 KB), nền trong suốt, thứ tự ô ở `tools/icons/tm-sheets.json`, đóng bằng `pnpm icons:build --only tm,por`. Mọi tấm (kể cả `hud`) giờ nạp lười.
    - Client: `apps/client/src/ui/idle/TmArt.tsx` (`TmArt`, `SkillArt`, `PortraitArt`; `ContentIcon` + `TmIcon` dự phòng; chân dung khung tròn bằng CSS).
    - Thay placeholder: thanh kỹ năng (`sword`/`seal` → icon chiêu), Pháp Lệnh (`★`/vòng số → icon chiêu + số ở góc), thẻ cảnh giới Tu Luyện + `RealmChip` (huy hiệu đại cảnh giới), Kinh Mạch (`sword`/`seal`/`user` → `km_*`), Hướng Tu (`path_*`), thanh Khoáng / Luyện Bảo / Bảo Các (`ore` → Khoáng đúng bậc), Luyện Đan (`elixir` → đan, linh thảo), chọn đan, thu hoạch offline (Tu Vi, Khoáng), Linh Bạn (`user` → `lb_*`), Tông Môn (`boss` → `sb_*`), Thiên Thử + Ải Chủ trang chủ (`boss` → chân dung Ải Chủ), Luận Đạo (chữ cái → Đạo Vị + chân dung người chơi), Tháp (`tower_mark`), Nhật Khóa (rương, Tín Vật).
    - Nguồn gốc `assets/source/icon/icons_idle_tm/meta.json`, `icons_idle_por/meta.json`; giấy phép ở `assets/LICENSES.md`.
  - **Đã tích hợp** sprite kit (3.6), 04/12: `python tools/uikit/pack.py --add` (chế độ mới, không mã hóa lại 51 mảnh cũ) → 20 WebP: `ico_*` ≤128 px (53 KB), `stat_*` ≤96 px (37 KB). Kit 313 → 405 KB (ngân sách 450 KB), preload giữ 160 KB. WebP 192 sẽ vượt ngân sách nên thu nhỏ; ảnh hiện ở 14–40 px.
    - `TmIcon` dùng sprite cho `user/bag/seal/plus/close` (bản `_w` trong nút mực, dải tab, viên tiền, toast) và `stat_*` (bảng Thuộc Tính thay `sword/seal/user/elixir` mượn). Nút ＋ tiền tệ dùng đĩa `plus_disc` đã vẽ sẵn dấu cộng.
  - **Đã tích hợp** ảnh màn hình (3.7), 04/12: `tools/codex-assets/pack.mjs` nhóm `banner` (8, 337 KB), `stage` (23, 715 KB), `empty` (5, 129 KB, nền trong suốt); nạp lười qua `art.json`.
    - `apps/client/src/ui/idle/ScreenArt.tsx`: băng-rôn làm nền thanh tiêu đề trang (Thiên Thử đổi theo tab con Tháp / Luận Đạo / Tông Môn); tranh Ải ở đầu thẻ chi tiết Chọn Ải (Ải khóa nhạt màu); `EmptyArt` thay dòng chữ trống: `build.hint` (gear), `quest.none` (quest), khóa Linh Bạn / Luyện Đan / Luận Đạo / Tông Môn / Ải / Luyện Bảo (locked), bảng Luận Đạo / bảng Tháp / `chal.noarena` (pvp), `shop.soon` / `harvest.none` / `chal.none` (bag).
    - Nguồn gốc `assets/source/icon/kit_tm_sys/meta.json`, `art_tm_screens/meta.json`; giấy phép ở `assets/LICENSES.md`.

## 6. Việc cần người dùng quyết

Đã chốt (03/12):
- phong cách giữ như bộ mẫu;
- 72 icon trang bị, mỗi Đồ Phổ một icon;
- khung phẩm chất vẽ bằng mã;
- giữ atlas cũ và chân dung boss cũ.

- icon hệ thống vào kit `tm`;
- hạn mức Codex cho các nhóm còn lại.

Còn mở:
1. **Thời điểm nối vào game và đẩy R2:** chờ worker đánh bóng `ui/idle` xong.
