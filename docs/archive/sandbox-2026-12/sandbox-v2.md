# Sandbox v2 (Thủy Mặc Thí Luyện Đài) — khung và lộ trình

> Kế hoạch gốc đã duyệt 29/11: artifact phiên -326 `sandbox-next-plan.md` (người dùng duyệt, điều phối ghi quyết định Q1–Q14). Trang này là SSOT sống của Sandbox mới; hiện trạng Sandbox cũ và Thủy Mặc C0–C6 ở `docs/handbook/dien-vo-truong.md`, bàn cân bằng ở `docs/handbook/dien-vo-can-bang.md`. **Trọng tâm dự án từ 29/11: xây và cải thiện Sandbox liên tục làm nền cho các tính năng khác.**

## 1. Trạng thái

| Hạng mục | Trạng thái |
| --- | --- |
| Cờ `?room`, `?labui` | **30/11:** `roomV2` mặc định **bật** (`?room=v1` đã bỏ ở D5, 01/12); bảng Lab v2 luôn bật (nhánh `labuiV2` đã gỡ, `DebugPanel.tsx` không còn được gắn); `?loco=v2`, `?skills=v2` đã gỡ khỏi `readFlags` (không có chỗ dùng) |
| Quy chuẩn asset vẽ tay + `pnpm sbx:check` | xong (`docs/handbook/hand-painted-standard.md`) |
| Khung bộ chiêu mở rộng | khung (`docs/handbook/skill-design.md`) |
| M3 map: layout + collider + hình (`?room=v2`, level `dien_vo_v2`, vào bằng `/gm dvt v2`) | **xong PR1–PR2** (#966, #967); chưa đổi mặc định (cổng G3 người dùng duyệt) |
| Concept M1 (Codex), animation, UI | chưa làm; prompt M1 chuẩn bị sẵn, **chờ người dùng duyệt credit từng nhóm** |

Mọi thứ của v2 nằm sau cờ; mặc định cũ giữ nguyên tới khi người dùng duyệt đổi (Q14: v2 **thay** Sandbox cũ khi duyệt, giữ cờ lùi một thời gian).

## 2. Quyết định đã chốt (29/11)

- **Q1/Q4:** Codex vẽ ~85%; 15% (18 hình chủ đạo) Claude Code vẽ bằng code. Sprite VFX xám đơn sắc tô bằng bảng màu lúc phát; màu thật chỉ cho 18 hình chủ đạo.
- **Q2:** ảnh AI chỉ qua lò rèn, có meta nguồn gốc (`docs/art-bible.md` mục 11, `docs/handbook/hand-painted-standard.md`).
- **Q3:** sàn nới 48→56 m, dốc ≤ 20°, bậc thấp, nước nông chỉ trang trí (+ tiếng bước chân).
- **Q5:** ~222 chiêu (+107); pilot Kiếm tu trước rồi 4 sóng.
- **Q6–Q14:** P0/P1 như bộ prompt Tripo (P0 đứng thư giãn, P1 thế chiến đấu); khống chế chỉ PvE; sửa VRAM + atlas KTX2 trước khi thêm asset; không đỏ/cam ở môi trường (HPL2); trần credit từng nhóm, mỗi nhóm điều phối hỏi người dùng trước khi chạy; clip phản ứng ở M4; âm tổng hợp bằng code được phép; M2 (animation) trước, pilot song song khi đủ worker.

## 3. Phòng mới (đề xuất layout, chờ concept)

Giữ tâm (1300, 985) và `bound` 36; sàn lõi 56×56 m (nửa cạnh 28). Giữ id sáu khu cũ (`arena`, `boss`, `stage`, `props`, `light`, `fx`) để kịch bản `shots`, `scenes.json` và `dienVoZone()` không vỡ; thêm khu: **Đường Chân** (3 dốc 10/20/30° → thực tế ≤ 20° theo Q3, cầu thang, bậc thấp, ô 6 loại vật liệu bước chân, nước nông), **Đường Thước** (cọc đo 5/10/15/20/26 m), **Hố đám đông** (12 điểm gọi quái), **Tấm nền mẫu** (bốn mảng giấy dark/light/grass/snow cạnh nhau). Dốc/bậc là vật thể có collider (địa hình mượn `cuu_kieu` phẳng), không sửa `heightAt`. Chi tiết khu và sơ đồ: kế hoạch gốc mục 2.1.1.

Ngân sách: ≤ 80 draw call, ≤ 330k tam giác, texture ≤ 400 MB, CPU ≤ 3 ms/khung. **Texture hiện 289–374 MB / 512 MB**, nên M0 phải sửa giải phóng texture và đổi atlas webp → KTX2 trước khi thêm asset vẽ tay.

## 4. Lộ trình (rút gọn)

| Mốc | Nội dung |
| --- | --- |
| M0 | nền tảng: chuẩn asset + `sbx:check`, cờ, tài liệu khung (phần A, xong); baseline đo, sửa VRAM/KTX2 (phần B) |
| M1 | concept Codex đợt 1: map ≤ 36 ảnh, UI ≤ 16 ảnh; thiết kế chiêu Kiếm tu (chờ duyệt credit từng nhóm) |
| M2 | animation di chuyển v2 (`?loco=v2`): 28 clip × 2 giới của người dùng trên Tripo, máy trạng thái di chuyển v4 |
| M3 | Sandbox map v2 + UI v2 (`?room=v2`, `?labui=v2`) |
| M4–M5 | pilot Kiếm tu: cơ chế + dữ liệu, VFX/SFX vẽ tay |
| M6–M7 | nhân rộng 4 sóng, nghiệm thu, đổi mặc định |

## 5. Quy ước khi làm

Cờ + đường lùi cho mọi thay đổi hành vi; số đo trước/sau (`roomperf`, `labui`, cổng VFX `--repeat 3`); asset qua `sbx:check` rồi lò rèn; chuỗi qua i18n; tên chiêu/vật qua `glossary.json`; ảnh duyệt ở artifact phiên, không commit.

## 6. M3 map — layout v2 đã dựng (29/11, worker -330)

- **Nguồn:** `packages/shared/src/props.sandbox.ts` (khu, dốc/bậc/tường, vật Tripo, điểm gọi quái, thước, mặt sàn); hình ở `apps/client/src/game/world/sandboxRoom.ts`; test bot `packages/content/src/dienvoV2.test.ts` (stepMove đi qua dốc 10°/20°, cầu thang, bậc thấp, tường, hố đám đông, đường thước).
- **Vào phòng:** `/gm dvt v2` hoặc `/gm dvt v2-<khóa>`; dưới `?room=v2` nút vào Sandbox gửi `dvt v2`. Phòng cũ `dien_vo` không đổi.
- **Ảnh/đo:** `pnpm shots sbxv2 --out <thư mục> --query style=thuymac` (10 khu). Số đo sơ bộ (high, WebGPU, Thủy Mặc): 32–33 draw, ~67k tam giác, 0 lỗi console; số roomperf chuẩn: xem mục "Đo roomperf đợt 1" bên dưới.
- **Model Tripo đợt 1 (30/11, đã vào game):** `sbx_prop_cong_v01` (c01), `_buc_boss_` (c02), `_den_da_` (c03), `_bia_` (c04), `_tru_do_` (c05), `_coc_tap_` (c06) = asset `prop_sbx_cong|buc_boss|den_da|bia|tru_do|coc_tap` (`SBX_PROP_ASSET` ở `props.sandbox.ts`). File Tripo của người dùng chứa 2–3 bản góc nhìn của cùng một vật (dựng từ tờ concept nhiều góc) và đã chuẩn hóa về 1 m: `tools/blender/sbx_props_prep.mjs` (bảng `tools/blender/sbx_props.json`, script `sbx_prop_prep.py`) giữ cụm đúng (bản 3/4 có biển), xoay mặt trước về +Z, cắt texture, bỏ normal/ORM (albedo một texture), co giãn ĐÚNG kích thước `SBX_PROP_DEFS` (không đều theo trục: cổng giãn ×1,2 chiều rộng so chiều cao, bục boss ép dẹt, trụ đo cao thêm ~50%; cọc tập co đều theo chiều cao, chốt nhô ra), đặt gốc ở đáy; sau đó `meta.json` + `assets:build` (lớp `arch` cho cổng/bục: texture 2048, không LOD; `prop` cho phần còn lại: texture 1024, LOD 0,4/0,15). Nguồn ở `dtl-asset-source/3d/prop/prop_sbx_*/{tripo,prep,concept}` (chạy với `DTL_ASSET_SOURCE=<thư mục>` khi worktree có `../dtl-asset-source` chỉ chứa texture). Cổng giữ chiều hướng ra +Z. **Bục boss (30/11, sửa chìm 0,32 m):** quái trên server đứng theo `groundAt` (không theo collider) nên bục 0,4 m thật sẽ nuốt chân quái; model bị ÉP chiều cao về `STAGE_BUC_RISE` = 0,1 m (`SBX_PROP_ASSET.squash`, chỉ hình, không viền/bóng) và collider đi được khớp đúng mặt đó (đa giác 12 cạnh = 3 hình vuông xoay 0°/30°/60° trong `propStructs`, `fly: 'pass'`): người chơi đứng trên mặt bục, quái chìm ≤ 0,1 m. Muốn quái đứng theo collider cần đổi `y` quái ở `apps/server/src/game/monsters` (vùng khác).
- **Cách vẽ trong phòng (`SandboxRoom.loadModels`):** mỗi asset gộp mọi bản đặt thành MỘT lưới (nướng ma trận vào đỉnh), vật liệu glTF → node + `toonBandsThuymac` (hai bậc) + tự sáng nhẹ theo albedo; vật nhỏ (< 2 m) dùng LOD1 cho thân; viền mực = MỘT lưới vỏ lộn ngược gộp mọi vật (LOD thấp nhất, bề dày 0,7 × `INK_WIDTH`), trừ vật bẹt (bục: không viền, không đổ bóng). Asset không nạp được thì giữ khối tạm. Test `dienVoV2Models.test.ts` kiểm manifest khớp kích thước.
- **Đo roomperf đợt 1 (30/11, `pnpm shots roomperf --set sbx --room v2 --query "style=thuymac&room=v2" --seconds 4`, perf.lock, high, WebGPU, Vite dev; trước = khối tạm, cùng phiên):** trống 23 → 32 draw, 145k → 185k tam giác, CPU 1,42 → 1,22 ms (nhiễu, không tăng), texture 255 → 259 MB; 10 sói + boss 23 → 32 draw, 146k → 186k, 1,40 → 1,40 ms. Đạt ngân sách v2 (≤ 80 draw, ≤ 330k tam giác, ≤ 400 MB, CPU ≤ 3 ms). GPU/khung dao động 0,3–1,7 ms giữa các lượt (timestamp query nhiễu), chưa dùng làm số liệu. Ảnh `pnpm shots sbxv2` có thêm hai góc `cong` và `bia-den`.
- **Model Tripo đợt 2 (30/11, đã vào game, đủ 12/12):** `sbx_prop_cau_thang_v01` (c07, `prop_sbx_cau_thang`, chỉ trang trí Q12: đặt cạnh bục Luận Đạo `(1282, 1009,9)`, chặn đường như khối đặc 2,4 × 1,6 × 0,9 m, thêm vào `SBX_PROP_DEFS`), `_da_ngang_` (c08), `_da_dung_` (c09), `_da_cum_` (c10), `_tung_` (c11, lớp `arch` texture 2048, cao 3,1 m co đều, tán rộng hơn khối va chạm thân 1,4 m), `_bang_chien_tich_` (c12). Cụm chọn: bản 3/4 (cụm trái) của file; bảng chiến tích dùng cụm trái (mặt biển sáng). Cùng quy trình đợt 1 (`sbx_props.json`). Model GLB nhân albedo `MODEL_ALBEDO` = 0,65 vì đèn + hậu kỳ Thủy Mặc nhấc sáng cả cảnh (đá xám sáng vẫn nhợt trên sàn giấy; viền mực giữ nét). `STAGE_WAIT_TRIPO` nay rỗng.
- **Đo roomperf đợt 2 (30/11, như trên, máy đang nhiều Chromium nên CPU nhiễu):** trống 39 draw / 237k tam giác / CPU 1,9–2,2 ms / texture 264 MB (đợt 1: 32 / 185k / 1,2–1,4 ms / 259 MB; khối tạm ban đầu 23 / 145k / 1,4 ms / 255 MB). Trong ngân sách v2 (≤ 80 draw, ≤ 330k tam giác, ≤ 400 MB, CPU ≤ 3 ms).
- **Còn mở:** texture Codex d01–d07/e01–e03 qua lò rèn → KTX2 (ảnh nguồn là bảng concept 2×2/chroma, cần cắt + làm liền mí, cần toktx và `assets:push`); nối 3 preset ánh sáng buồng sáng (dữ liệu `STAGE_LIGHT_PRESETS`); đo `roomperf` + cổng VFX trên nền mới; ảnh trước/sau.

## 7. labui v2 (M3 phần UI, `?labui=v2`)

Bảng công cụ mới thay F3, ghép từ kit `ui/u2` và token `--u-*`/`--u-tm-*` (CSS ui/lab/v2/labv2.css (đã gỡ W4), `tokens.test.ts` chặn màu cứng), mã ở `apps/client/src/ui/lab/v2/` (`LabV2.tsx` gắn ở `Hud.tsx`, thay `DebugPanel`). Chuỗi `lab2.*` trong `vi.ui.json` (qua `L()`, thuộc `DYNAMIC_ALLOW` của kiểm khóa mồ côi). Luôn bật từ 30/11 (không còn `?labui=v2`).

| Màn | Tab / vị trí | Nối dữ liệu thật |
| --- | --- | --- |
| S0 Khung kiểu | tab Kiểu | mỗi thành phần kit một lần |
| S1 Trung tâm | tab Trung tâm | tìm lệnh ngay trong màn (`palEntries`/`palSearch`, lệnh cố định chạy luôn, lệnh có tham số mở palette Ctrl+K), thẻ nhóm |
| S2 Đồ · chiêu | tab Đồ · chiêu | lưới chiêu/trang phục/kiếm tìm không dấu, lọc loại chiêu, xem trước 3D (`CharPreview3D`), Áp dụng = `learn`/`outfit`/`weapon` qua `C.GM` |
| S3 Quái | tab Quái | tìm + chọn một danh sách, số lượng, `spawn`; khóa máu/đứng yên/bất tử đọc từ `GmState` của server |
| S4 HUD thử | lớp phủ mép phải (nút "HUD thử") | DPS trượt 5 s + sparkline (sát thương của mình, `labDmg` ở `onDmg`), FPS, ms khung, ping (+ giả), hồi chung (`gcdAt`), hộp vùng đánh, nhật ký điều khiển, dòng sự kiện (`labBus`) |
| S5 Thời gian | tab Thời gian | ba hàng hiệu ứng/động tác/âm thanh từ timeline thật, mốc trúng, bấm trục = `labSeek`, tốc độ, bật/tắt lớp (`FX_LAYER_OFF`), lệch tiếng (`fxAudioReport`) |
| S6 Phòng | tab Phòng | sáu nền (`labFloor`), camera mẫu, trượt phơi sáng/sương/độ sáng đêm (`labStyle`), ô nhớ A/B (cùng khóa `dtl.labStyle.*` với F3) |
| S7 Nhật ký · đo | tab Nhật ký | bảng `LabTrace`, bảng ngân sách (CPU/draw/tam giác so trần) |

Chân bảng luôn hiện FPS/ms/draw/tam giác/texture. **Hướng Idle Auto-Battler (30/11):** bỏ mọi điều khiển trực tiếp (cửa nối, né); thêm màn **Trận** (hai phe, đợt, x1/x2/x4, nhật ký) và **Build** (thử 30 s vào hình nộm bằng `preset` + `dummy` + `dps`), HUD thử có thanh hai phe; dữ liệu từ phòng hiện có, logic trận tự động thật ở P2/P3. **Chừa chỗ, chưa có API:** thời điểm sớm/trưa/chiều (S6, chờ buồng sáng 3 mốc của map v2), cổng VFX trực tiếp che/nổi/phủ (S7, hiện chỉ chạy bằng `pnpm shots dienvo --gate`), đội hình gọi quái (S3, lệnh `spawn` chưa có tham số đội hình).

**Số bước (bấm/chọn/gõ, từ lúc bảng đóng; `STEP_TASKS` ở `model.ts`, test bắt buộc v2 ít hơn cũ):** gọi quái 6 → 3; phát hiệu ứng 5 → 3; đổi nền sàn 4 → 2; mặc trang phục 5 → 3; dừng hình 4 → 2; đo DPS 5 → 2; thử build 8 → 3; xem ngân sách 2 → 1. Tổng 39 → 19.

**Kiểm:** `pnpm shots labui2 --out <dir>` (720p + 1080p, mỗi màn: bảng trong khung và không đè chat/thanh máu, HUD thử không che giữa màn, không nút 0 px, tab không tràn, tương phản chữ WCAG AA tính trên màu thật, cộng việc thật: gọi quái, đổi nền, mốc timeline, tua dừng hình). Lần chạy 30/11: 66/66 đạt, 0 lỗi console.

### Đo roomperf v2 so với phòng cũ (30/11, WebGPU, high, 720p, Thủy Mặc, Vite dev, cùng máy, `perf.lock`)

Lệnh: `pnpm shots roomperf --set sbx [--room v2 --query "style=thuymac&room=v2"] --seconds 4` (bộ cảnh chuẩn: trống, đợt 10 sói, đợt + boss). Không tìm thấy file baseline của -327 trong repo nên đo cũ và v2 cạnh nhau cùng phiên.

| Cảnh | Phòng cũ (draw / tri / CPU ms / tex MB) | v2 (draw / tri / CPU ms / tex MB) | Δ v2 |
| --- | --- | --- | --- |
| trống | 26 / 55k / 1,50 / 115,7 | 29 / 60k / 1,45 / 120 | +3 draw, +5k tri, −0,05 ms, +4 MB |
| 10 sói | 59 / 68k / 1,94 / 115,7 | 44 / 67k / 1,67 / 120 | −15 draw, −1k tri, −0,27 ms |
| 10 sói + boss | 61 / 69k / 1,85 / 115,7 | 45 / 68k / 1,73 / 120 | −16 draw, −1k tri, −0,12 ms |

Đạt ngân sách thêm (≤ +10 draw, ≤ +40k tri, CPU ≤ +0,5 ms); texture v2 +4 MB (canvas sàn 1792²). Chưa đo: WebGL2, 1080p, GPU tích hợp, cổng VFX `dienvo` trên nền v2.

### Phông núi vẽ tay e01–e03 (30/11, đã vào game dưới `?room=v2`)

`tools/sbx-tiles/make_backdrop.py` khử nền chroma xanh bảng phông Codex (e01 xa nhạt, e02 giữa, e03 vách thông gần; thứ tự theo prompt gốc) thành `sbx_backdrop_{xa,giua,gan}_v01` 4096×768 có alpha, kéo vùng giấy kem/vàng nóng về độ bão hòa HSL ≤ 0,38 (HPL2), meta ở `assets/source/hp/<id>/meta.json`, `pnpm sbx:check --require-files` ĐẠT. Nén KTX2 ETC1S (`toktx`, ~0,9 MB cả ba) ở `public/assets/sbx/<id>.ktx2`, đã `assets:push` R2 + sổ khóa. Client: `game/world/sbxBackdropLoad.ts` (chỉ nạp khi `?room=v2`, gọi ở `engine.ts` cạnh `loadForgeTextures`) → sổ `render/style/thuymac/backdropTex.ts` → `ThuyMacBackdrop` đổi ba lớp núi thủ tục sang ảnh khi file về (chân ảnh giữ nguyên chỗ chân thẻ cũ, tỉ lệ 4096:768); chưa nạp được thì giữ núi thủ tục. Ảnh: `pnpm shots sbxv2 --query "style=thuymac&room=v2"` có thêm góc `chan-troi` (nghiêng 12°). Số đo: 31 → 34 draw, 133k → 159k tam giác (cùng góc, Vite dev), 0 lỗi console, trong ngân sách v2.

### Texture sàn Codex (30/11): nguồn đã chuẩn bị, CHƯA vào game

`tools/sbx-tiles/make_tiles.py` cắt concept d01/d06 thành 4 tấm lặp 1024² (`sbx_tex_{paper,earth,slate,water}_v01.png` trong thư mục nguồn asset (2d, sandbox)), meta ở `assets/source/hp/<id>/meta.json`; `pnpm sbx:check --require-files` ĐẠT cả 4. `toktx` 4.4.2 đã có ở `dtl-asset-source/tools/KTX-Software` (không cần cài). **Chưa làm** (chờ đường KTX2/VRAM của -327 vào main, tránh làm hai bộ nạp): nén KTX2, nạp vào `SandboxRoom` thay giấy thủ tục, `assets:push` R2. Bảng phông e01–e03 và d02–d05/d07 chưa xử lý.
