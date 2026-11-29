# Sandbox v2 (Thủy Mặc Thí Luyện Đài) — khung và lộ trình

> Kế hoạch gốc đã duyệt 29/11: artifact phiên -326 `sandbox-next-plan.md` (người dùng duyệt, điều phối ghi quyết định Q1–Q14). Trang này là SSOT sống của Sandbox mới; hiện trạng Sandbox cũ và Thủy Mặc C0–C6 ở `docs/handbook/dien-vo-truong.md`, bàn cân bằng ở `docs/handbook/dien-vo-can-bang.md`. **Trọng tâm dự án từ 29/11: xây và cải thiện Sandbox liên tục làm nền cho các tính năng khác.**

## 1. Trạng thái

| Hạng mục | Trạng thái |
| --- | --- |
| Cờ `?room=v2`, `?loco=v2`, `?skills=v2`, `?labui=v2` | **khung M0**: có trong `FLAG_DOCS`/`readFlags` (`apps/client/src/base/flags.ts`: `roomV2`, `locoV2`, `skillsV2`, `labuiV2`), mặc định **tắt**, chưa có hành vi |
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

- **Nguồn:** `packages/shared/src/props.dienvo.v2.ts` (khu, dốc/bậc/tường, vật Tripo, điểm gọi quái, thước, mặt sàn); hình ở `apps/client/src/game/world/dienVoRoomV2.ts`; test bot `packages/content/src/dienvoV2.test.ts` (stepMove đi qua dốc 10°/20°, cầu thang, bậc thấp, tường, hố đám đông, đường thước).
- **Vào phòng:** `/gm dvt v2` hoặc `/gm dvt v2-<khóa>`; dưới `?room=v2` nút vào Sandbox gửi `dvt v2`. Phòng cũ `dien_vo` không đổi.
- **Ảnh/đo:** `pnpm shots sbxv2 --out <thư mục> --query style=thuymac` (10 khu). Số đo sơ bộ (high, WebGPU, Thủy Mặc): 32–33 draw, ~67k tam giác, 0 lỗi console; **chưa** có số roomperf/ms chuẩn so baseline -327.
- **Chờ Tripo (khối tạm đang đứng thay, id ổn định):** `sbx_prop_cong_v01`, `_buc_boss_`, `_den_da_`, `_bia_`, `_tru_do_`, `_coc_tap_`, `_cau_thang_`, `_da_ngang_`, `_da_dung_`, `_da_cum_`, `_tung_`, `_bang_chien_tich_` (kích thước ở `SBX_PROP_DEFS`). Bục boss 0,4 m chưa có collider vì quái đứng theo `groundAt`.
- **Còn mở:** texture Codex d01–d07/e01–e03 qua lò rèn → KTX2 (ảnh nguồn là bảng concept 2×2/chroma, cần cắt + làm liền mí, cần toktx và `assets:push`); nối 3 preset ánh sáng buồng sáng (dữ liệu `DV2_LIGHT_PRESETS`); đo `roomperf` + cổng VFX trên nền mới; ảnh trước/sau.
