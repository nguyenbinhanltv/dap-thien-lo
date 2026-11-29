# Nhiệm vụ theo chương

> Tách từ CLAUDE.md (R-2), cập nhật đồng bộ trạng thái 2026-11-28. Tổng cộng **119 nhiệm vụ** trong packages/content/data/quests.json (đã gỡ).

## Chương 1 — Vân Lam Sơn Mạch (cấp 1–15)
- 12 nhiệm vụ chính từ nhập môn (`q_nhap_mon`) tới đánh Hàn Giao (`q_han_giao`) và độ kiếp Trúc Cơ (`q_truc_co`), cùng 3 nhiệm vụ dạy hệ thống (M-5: cường hóa, bí cảnh Kiếm Trủng, tỉ thí).

## Chương 2 — Đoạn Mạch Cổ Cốc (E2-H, cấp 16–19)
- 9 chính `q2_*` + 4 phụ `s2_*`, NPC Tô Vãn Ngư / Hứa lão / Khưu Hàn Sơn (`npcs.json` có `level`; client dựng theo level, `NPC_SKINS.tint` đổi màu model dùng chung).
- Mục tiêu mở rộng `touch`/`scan`/`escort` chấm ở server (apps/server/src/game/questobj.ts (đã gỡ), hằng số packages/shared/src/questobj.ts (đã gỡ); điểm ở `pois`/`spots`, người hộ tống ở `escorts` của level; `scan` đọc bản quét thần thức `SpiritSystem.onScanned`; tin `S.ESCORT`).
- `QuestDef.unlockTele` mở Truyền Tống Trận khi nhận (`q2_thu_ha_son` mở `dm_tp_tram`). Phó bản `q2_phuc_mach` đã nối hoàn chỉnh qua `DungeonRoom` (`phuc_mach_quat`). GM: `/gm qdone <id|chuong2>`, `/gm qev <loại> <đích> [n]`. Chi tiết lịch sử: `docs/archive/e2h-quests/README.md`.

## Chương 3 — Vân Hải Phù Đảo (E3-H, cấp 20–23)
- 9 chính `q3_*` + 4 phụ `s3_*` (gồm cả `s3_do_thuyen` và `s3_guong_nuoc` đã bổ sung ở đợt 2), NPC Lâm Chiếu Dung / Tô Vãn Ngư (`npc_to_van_ngu_hai`) ở Phù Đảo Các, thẻ chương `ch3` (`game/camera/chapter.ts`).
- `q3_len_may` giao ở Tô Vãn Ngư Đoạn Mạch và mở trận `vh_tp_hub`; `q3_kinh_nguyet` đã nối hoàn chỉnh qua `DungeonRoom` (`kinh_nguyet_cung`); `q3_nguyen_anh` nối Tam Trọng Kiếp. Chi tiết lịch sử: `docs/archive/e3h-quests/README.md`, `docs/archive/e3h2-quests/README.md`.

## Chương 4 — Thiên Khuyết Cổ Thành (E4-H, cấp 24–27)
- 9 chính `q4_*` + 4 phụ `s4_*` (gồm `s4_thu_niem` sau khi E4-K vào), NPC Mặc Chiếu (`npc_mac_chieu`) và Tô Vãn Ngư (`npc_to_van_ngu_tk`) ở Ngoại Thành Trạm, tàn niệm hộ tống `npc_mac_chieu_do`, thẻ chương `ch4`.
- `q4_bac_len` nhận ở Lâm Chiếu Dung, mở trận `tk_tp_tram`; `spots`/`escorts` của `thien_khuyet.json` sinh bằng `gen-thien-khuyet.mjs`; môn phong ấn `phong_an_mon_*` chỉ chạm được khi nguyên anh xuất khiếu (`PF_SOUL`, `questobj.ts`). `DungeonRoom` phát sự kiện `dungeon` kèm đích (`phuc_mach_quat|kinh_nguyet_cung|than_tang_dien`). Chi tiết lịch sử: `docs/archive/e4h-quests/README.md`.

## Chương 5 — Bắc Hoang Tẫn Nguyên (DV3-H, cấp 28–31)
- 12 chính `q5_*` + 4 phụ `s5_*`, NPC Tô Vãn Ngư / Cố Bất Dịch / bia Mặc Chiếu / Tịnh Quang Dực Sứ ở `bac_hoang` (Vọng Bắc Trạm, Trấn Giới Đài), thẻ chương `ch5`.
- `q5_bac_hanh` nhận ở Thiên Khuyết và mở `bh_tp_tram` (`content:check` ép nhiệm vụ mở trận có `minLevel` ≥ cấp vào level đích). Chi tiết lịch sử: `docs/archive/dv3h-quests/README.md`.

## Chương 6 — Vấn Đỉnh Âm Dương Giới (TN-3, cấp 32–43)
- 11 nhiệm vụ chính `q6_*`: `q6_gioi_mon` (giao ở Tịnh Quang Dực Sứ, mở `vd_tp_tram`) → Ảnh Bia (`touch`) → `q6_dao` (Đạo Sư Thạch Nghiên, tab Định Đạo) → Hư Ảnh Vệ / Hư Ảnh Chủ (mặt Âm) → `q6_chuyen_dien` (mặt Dương) → Sa Nô / Kim Văn Thú → phó bản `gioi_tri` → Đỉnh Linh → `q6_dung_thuc` (Dương Thực Kiếp). Ba kiếp mới (`itm_van_dinh_lo`, `itm_am_hu_lo`, `itm_duong_thuc_lo`, chế ở `npc_duoc_su`) đều đã bật.
- 4 nhiệm vụ phụ `s6_*` (`s6_re_chua`, `s6_guong_nhan`, `s6_cat_nong`, `s6_sa_tuong`).
- **14 nhiệm vụ nhánh theo Hướng tu** (`h6_<hướng>_1|2`, giao ở `npc_tuan_dao_nhan` cho 7 hướng mở rộng: Hồn tu, Thể tu, Đao tu, Cổ tu, Cổ Thần, Lôi tu, Cấm chế sư): trường `QuestDef.path` kiểm ở `EconomySystem.onQuest` (`questPathOk`), cấp 36 và 40, thưởng nguyên liệu bậc 6 qua `c.tx` + ledger (không tính vào `sim:progress`). Test: packages/content/src/chuong6.test.ts (đã gỡ), apps/server/src/game/quest6.test.ts (đã gỡ), apps/server/src/game/quest6path.test.ts (đã gỡ).

## Chương 7 — Đạp Thiên Cửu Kiều (TN-7, Thiên Lộ Giới `cuu_kieu`, cấp 44–47)
- 15 chính `q7_*` + 4 phụ `s7_*`, nối từ `q6_dung_thuc`, chốt ở `q7_dap_thien` (cấp 47). NPC: `npc_luong_tu_gioi_dong` (`q7_gioi_mon` mở `ck_tp_tram`) rồi `npc_dan_kieu_nhan` ở Kiều Đầu.
- Thứ tự: nhập giới → Dẫn Kiều Nhân → Đường Mây → 3 Bia Lộ (`touch`) → `q7_cau_1..3` → boss Kiều Thủ (cấp 45) → `q7_cau_4..9` (khớp `kieuMinLevel`: 1–3 ở 44, 4–6 ở 45, 7–9 ở 46) → Đạp Thiên.
- **Đủ cả 9 phòng cầu `kieu_1..kieu_9`** (gồm boss cuối `boss_lo_linh`) đã triển khai và nối vào `DUNGEON_QUEST_TARGET` (apps/server/src/game/dungeonquest.ts (đã gỡ); `PENDING_DUNGEON_TARGET` hiện rỗng). Kiểm chứng end-to-end trong apps/server/src/game/kieuroom.test.ts (đã gỡ) và `kieu.test.ts`.
