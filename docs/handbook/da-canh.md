# Hướng hình ảnh chính: Dạ Họa (`?style=dahoa`) & Lõi Diễn Võ Trường

> **01/12 (người dùng chốt): đã BỎ HẲN cảnh ban đêm.** Map/sân khấu chỉ còn Thủy Mặc ban ngày (`lk_day`): gỡ preset `*_night`, `?mood=`, `?night=`, `?style=dahoa`, nền `dahoa` của phòng, nhạc/âm đêm, nhuộm trăng, vũng đèn đêm. Các đoạn dưới về "đêm"/Dạ Họa là lịch sử; phần tô 3 bậc, viền mực, lớp tối quanh trận vẫn là thành phần `FLAGS.da` của Thủy Mặc.

> **SSOT về hướng hình ảnh (chốt 2026-11-27):**
> - **Mặc định khi chạy không cờ (hiện tại):** bán tả thực điện ảnh sương sớm (`docs/art-bible.md` v3).
> - **Hướng hình ảnh chính đang phát triển:** **Dạ Họa (`?style=dahoa`)** — gộp lớp nền vẽ tay của Họa Cảnh (`FLAGS.painted`, `docs/handbook/painted.md`) với chiến đấu đêm, tô 3 bậc và viền mực của Dạ Cảnh (`FLAGS.da`).
> - Kế hoạch đưa Họa Cảnh thuần (`?style=painted`) thành mặc định (P10–P11) **đã dừng**; `?style=painted` chỉ giữ làm cờ thành phần / đối chiếu (`?style=da` đứng riêng đã bỏ 2026-11-29; cờ nội bộ `FLAGS.da` còn cho dahoa/thuymac) cho tới bước D5 (khi Dạ Họa thành mặc định và nguồn cũ bị gỡ).
> - Cho tới D5, mọi hiệu ứng và thay đổi hình ảnh mới cần kiểm trên **cả hai nền** (mặc định không cờ và `?style=dahoa`).

Nhật ký thử nghiệm chi tiết ngày 27/11 (các vòng cổng VFX `gate-all1..6`, đợt sửa A1–A8 / B1–B6, thử hào quang quanh mình) đã tách sang [`docs/logs/2026-11-27-da-canh-experiments.md`](../logs/2026-11-27-da-canh-experiments.md).

---

## 1. Kiến trúc Dạ Họa (`?style=dahoa`)

Mục tiêu: trận đánh đọc rõ và đã tay ở góc camera chéo 52° — nền lùi lại (đêm, ít tương phản), nhân vật, quái và chiêu thức nổi bật.

- **Cờ thành phần (`apps/client/src/base/flags.ts`):** `style` nhận `painted | da | dahoa`. Mã rẽ nhánh theo hai cờ thành phần `FLAGS.painted` (nền vẽ tay hai tông, cỏ lá mảnh, bút Kuwahara, hậu kỳ painted) và `FLAGS.da` (mood đêm theo trận, tô 3 bậc, viền mực, lớp tối quanh trận, rung trauma, đèn lửa lạnh). `dahoa` bật cả hai.
- **Mặt nạ tách nền (`markVfxMask`):** nhân vật, quái và vỏ viền mực đi vào mặt nạ phụ `aux` của Họa Cảnh để không bị bút Kuwahara làm nhòe hay lớp trăng đêm làm tối.
- **Mood đêm theo loại trận (`apps/client/src/game/engine/daMood.ts`, gọi từ `frameLoop.ts`):** `daPreset` lấy preset đêm của level, hạ nắng trăng (`DA_SUN`), ánh trời (`DA_SKY`) và bão hòa; tinh anh trong `DA_ELITE_R` m ngả đỏ sẫm nhẹ, boss trong `DA_BOSS_R` m đỏ sẫm rõ. Ở Dạ Họa (nền painted không dùng sương đỏ), hậu kỳ thêm lớp nhuộm viền `postParams.moodW/moodTint` (`daMoodTint`).
- **Tô chia 3 bậc & Viền mực:**
  - `toonBands` (`apps/client/src/render/materials/world.ts`, uniform `toonDepth`) lượng tử hóa sáng tối thành 3 bậc (`TOON_LEVELS`, bóng không dưới 0,34 màu gốc) cho nhân vật v3 (`mannequinTemplate`) và quái (`MonsterSkins.material`, trừ quái bán trong suốt).
  - **(Đã xóa 01/12)** `InkHulls`/tô bậc trên nhân vật, quái, boss: chỉ còn nền Sandbox dùng nét mực. Xem `chr-v4.md` mục "Không Thủy Mặc trên nhân vật, quái và boss". Dòng gốc bên dưới là lịch sử:
  - `InkHulls` (`apps/client/src/game/character/inkHull.ts`, vật liệu `createInkHullMaterial`, lưới LOD1 `INK_LOD`) vẽ viền mực theo pháp tuyến với trần **`INK_HULL_MAX = 16` thể**, ưu tiên chia suất mỗi khung (`want()`/`sync()`): mình → mục tiêu đang khóa → quái/người gần nhất trong 32 m (`INK_KEEP_BIAS`). Màu đổi theo trạng thái (`inkStateOf`: lộ yếu điểm vàng, vỡ thế lam nhạt, boss pha sau đỏ thẫm); bề dày kẹp theo 7% bán kính thân (`inkWidthOf`).
- **Ánh sáng, đạo cụ & phản hồi trận đánh:**
  - Đèn đá chuyển thành "lửa lạnh" (`DA_FLAME`, `DA_LAMP_K`). Vũng sáng đất ban đêm (`lampPools.ts`) đã gỡ 01/12 cùng cảnh đêm.
  - Đạo cụ qua `paintedProp` được nâng sáng (`DA_PROP_LIFT = 1,5`) + viền lam lạnh (`DA_PROP_RIM`) để không đen đặc trong nền đêm.
  - Lớp tối quanh trận (`postParams.focusDark/focus/focusAspect`, điều khiển ở `apps/client/src/game/engine/daFocus.ts`) giữ nguyên điểm ảnh sáng (chiêu, vạch báo, đèn).
  - Rung camera `CameraShake.trauma` (`apps/client/src/game/camera/shake.ts`): cộng dồn có trần `TRAUMA_MAX`, biên độ bình phương, lăn nhẹ `TRAUMA_ROLL`.
  - Số sát thương (`DamageNumbers`, `pickDmgSlot` trong `apps/client/src/game/fx/vfx.ts`): gom theo cửa sổ 0,25 s và xếp làn/hàng không chồng chữ.
  - Vật liệu sét & decal ở Dạ Họa: `DA_BOLT_GLOW = 0,35` (`vfx.ts`) và `DA_STRIKE_DECAL = 0,35` (`fxTimeline.ts`) tránh đĩa sáng/mảng mù đè mục tiêu; tấm decal phẳng nâng theo `sigilGroundY` (`apps/client/src/game/fx/groundLift.ts`).
- **Đòn thường hành động (bật cho mọi người, không sau cờ):** mỗi đòn khóa theo `ComboHit.lock`, server giữ 1 lệnh bấm sớm `COMBO_BUFFER_MS`, phòng ngự nhân theo `comboDefScale` (`packages/shared/src/skillrules.ts`, apps/server/src/game/combat/index.ts (đã gỡ W3a)), client gửi sớm theo ping (`attackLeadMs` ở `apps/client/src/game/combat/approach.ts`). Hiện chỉ **Kiếm tu** (`PathDef.basic` ở `packages/content/data/paths.json`) đã đổi sang cận chiến tầm 5 m + chém quét cung 110° bán kính 5,5 m (hệ số 0,4), tự áp sát (`approach.ts`) và vẽ vệt quạt (`Vfx.arcSlash`); 8 hướng tu còn lại làm ở bước D2. Kiểm bảo mật: `SECURITY_ONLY=combo pnpm --filter @dtl/bot-client security`.

---

## 2. Hiện trạng lát cắt D1 (Lạc Kiếm Tông)

| # | Hạng mục | Trạng thái |
| :---: | --- | --- |
| 1 | Nền lùi lại (`daPreset`, `toonBands`) | Hoàn thành |
| 2 | Đèn đá lửa lạnh (`DA_FLAME`, `lampPools`) | Hoàn thành |
| 3 | Lớp tối quanh trận (`daFocus.ts`) | Hoàn thành |
| 4 | Rim + fill cho đạo cụ và kiến trúc xa | Chưa làm |
| 5 | Bố cục tiền cảnh (vật thấp gần camera) + đốm phát sáng điểm nhấn | Chưa làm |
| 6 | Quái tô 3 bậc + mắt/điểm phát sáng nhận diện | Tô 3 bậc xong; mắt phát sáng chưa làm |

---

## 3. Lõi phòng tập Diễn Võ Trường (V0–V1)

Mọi cải thiện cho Dạ Họa được thử và duyệt trong phòng tập trước khi đưa ra bản đồ. Công cụ chi tiết (12 nhóm con F3, V2c–V4, `labui`, `xuong`, `roomperf`, cửa sổ Lệnh GM) nằm ở `docs/handbook/dien-vo-truong.md` và `docs/archive/sandbox-2026-12/dien-vo-can-bang.md`.

- **Level & Hàng rào DB (`dien_vo`, apps/server/src/game/practice.ts (đã gỡ W3a)):** bí cảnh riêng từng người (hoặc chung tối đa 60 người qua `/gm dvt <khóa>`), mượn bãi phẳng Thiên Lộ Giới. Lúc vào chụp nguyên trạng nhân vật vào bảng `practice_snap`; lúc ra (hoặc lần vào kế tiếp nếu server ngắt giữa chừng) hoàn trả y nguyên trong 1 giao dịch kèm dòng sổ cái `practice:` bù để `pnpm ledger:check` luôn khớp.
- **Sáu khu (`packages/shared/src/props.dienvo.ts`, `apps/client/src/game/world/dienVoRoom.ts`):** sàn đấu, hố boss, bục nhân vật, hành lang đạo cụ, buồng ánh sáng, tường hiệu ứng (sàn 1 draw call, đổi 4 bảng màu nền `dark|light|grass|snow` qua `DIEN_VO_FLOORS`).
- **Cảnh mẫu (`packages/content/data/lab/scenes.json`):** 23+ cảnh `LabScene` (sàn đấu, boss, cận cảnh 9 đạo `can_*`, cảnh đang đánh `act`), gọi qua `/gm scene <id>` hoặc in JSON bằng `/gm scene save [id]`.
- **Máy quay cận & Khu Phong cách:** `Game.labCamSet(dist, pitchDeg)` cho phép soi cận trong `dien_vo`; `StyleLab` (`LAB_STYLE` trong `apps/client/src/game/engine.ts`) chỉnh trực tiếp 11 tham số (`postParams`, `INK_TUNE.width`, `toonDepth`, `nightGain`, `mistGain`) kèm 2 ô nhớ A/B `localStorage`.
- **Lệnh kiểm tự động chính (tools/perf scenario dienvo (đã gỡ W4e)):**
  - `pnpm shots dienvo --out <thư mục> --query style=dahoa [--view 720p|1080p] [--base <bộ gốc>] [--ssim 0.9] [--only ...]`: bộ ảnh chuẩn SSIM/ΔE (sàn nhiễu 0,966–0,986).
  - `pnpm shots dienvo --out <thư mục> --styles 1`: ghép bảng 4 phong cách (mặc định, `da`, `painted`, `dahoa`) trên cùng 3 khung.
  - `pnpm shots dienvo --out <thư mục> --query style=dahoa --fx "skl_*" --gate 1 [--repeat 3] [--far 8] [--floor light|grass|snow] [--layersoff i,j]`: cổng duyệt VFX tự chấm (người chơi được dời tới đứng phía nam mục tiêu 3 m, hoặc `--far N` mét, vì ở Sandbox v2 cảnh mẫu đặt hai bên cách nhau ~16 m; mục tiêu đứng ngang `/gm face 90`, phát cỡ thật `mul: 1`, chờ `vfx.pool.live` về 0, dừng hình theo khung ở 5 mốc 33/100/200/300/450 ms). Ngưỡng `FX_GATE`: che thân trung vị ≤ 45%, nổi ≥ 13%, lóa ≤ 2%, phủ ≤ 35%, lưới ≤ 120, dài ≤ 4 s.

---

## 4. Mốc hiện tại & Vấn đề đang mở

- **Cổng VFX 104 chiêu `skl_*` (mốc sạch `gate-all6`, Dạ Họa 720p):** **71/104 đạt, 33/104 hỏng** (24 che thân: 3 không neo ở mình `skl_doan_luu` 49%, `skl_thai_co_quyen` 49%, `skl_liet_dia_tram` 47% và 21 chiêu hào quang neo ở mình che mục tiêu đứng sát 2,8 m; 8 chìm nền < 13%; 4 dài quá 4 s: `huyet_cu_ho`, `kim_thien_co`, `loi_vong`, `phien_thien_an`). Lưu ý: lượt quét 28/11 trên nền **mặc định (không cờ)** còn 57/104 chiêu trượt (xem `docs/handbook/vfx-forge.md`).
- **Lỗi tàng hình `skl_thien_kiem_vu` (ĐANG MỞ):** 23 thanh kiếm cắm `blade_stuck` (vật liệu `crystal`) có tồn tại trong lô instance với alpha 1 nhưng không hiện trên cả Dạ Họa lẫn mặc định; cần kiểm hệ tọa độ gốc lô và shader `crystal`.
- **Lỗi hình ảnh khác đang mở:** nhân vật cấp Hóa Thần (cấp 30) bị rim hào quang cảnh giới làm trắng lóa khi nhìn cận; bút Kuwahara làm nhòe mây hào quang; preset Thấp trên WebGL2 còn bóng tròn lệch trên đầu và nền ngoài sàn lốm đốm.

---

## 5. Lộ trình D0–D5 & Ngoại lệ mỹ thuật

- **Lộ trình:** `D0` mood đêm & trang thử (xong) → `D1` lát cắt Lạc Kiếm Tông & phòng tập (đang hoàn thiện) → `D2` chuỗi đòn hành động cho 8 lối tu còn lại → `D3` mood đêm + nền vẽ tay cho mọi bản đồ & phó bản → `D4` tinh chỉnh UI & âm thanh → `D5` bật **Dạ Họa** làm mặc định và gỡ nguồn đồ họa cũ.
- **Ngoại lệ so với `docs/art-bible.md` v3:** Dạ Họa / Dạ Cảnh được phép dùng tô chia 3 bậc (`toonBands`) và viền mực vỏ lộn ngược (`InkHulls`, trần 16 thể) cho nhân vật và quái (không áp cho môi trường), cùng hậu kỳ Kuwahara cho nền vẽ tay.
- **Không làm:** không lấy mã hay asset của dự án tham khảo; mọi thay đổi render phải kèm số đo hiệu năng.
