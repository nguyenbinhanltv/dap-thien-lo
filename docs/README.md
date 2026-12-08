# `docs/` — Hệ thống tài liệu Đạp Thiên Lộ

Sổ tay gốc cho công việc hàng ngày là [`CLAUDE.md`](../CLAUDE.md) (ở gốc repo) và các trang sổ tay sống trong [`docs/handbook/`](handbook/).

## Cấu trúc thư mục

| Thư mục / Nhóm | Vai trò | Quy ước cập nhật |
| --- | --- | --- |
| [`handbook/`](handbook/) | **Sổ tay kỹ thuật sống (SSOT)** của 16 hệ thống (hướng hình ảnh Dạ Họa, UI, bản đồ, quái, VFX, animation, asset, âm thanh, gameplay, nhiệm vụ, lore, phòng tập, cân bằng, hiện trạng) | **Nguồn sự thật hiện hành.** PR mới sửa trực tiếp trang chủ đề, giữ ngắn gọn, không dán nhật ký phiên dài hàng chục KB |
| [`handbook/idle-design.md`](handbook/idle-design.md) | **SSOT game mới (idle auto-battler, từ 2026-11-29)**: vòng lặp, chỉ số/DPS/EHP/lực chiến, mô phỏng, rèn (Đồ Phổ + Khoáng Thạch), Ải/Ải Chủ/Tháp, offline, Luận Đạo Đài, kinh tế, nhịp; schema ở `packages/shared/src/idle/` | Chờ duyệt G1; chốt số ở P2 rồi sửa trực tiếp trang này |
| [`handbook/action-mode.md`](handbook/action-mode.md) | **Chế độ chơi tay (từ 03/12)**: `?play=action`, điều khiển, `ActionStage`/`LiveSource`/`FollowCam`, việc PR8 cần nối, số đo hiệu năng | Sống, sửa cùng PR đổi chế độ chơi tay |
| [`handbook/horde.md`](handbook/horde.md) | **Biển Quái (chế độ bầy quái)**: spike H0 vẽ bầy bằng VAT + một draw call, bảng số đo 0–1000 con (WebGPU/WebGL2, desktop/phone), kết luận cổng G1, việc của H1/H2 | Sống, sửa cùng PR của từng pha Biển Quái |
| [`handbook/idle-ui.md`](handbook/idle-ui.md) | **UI game idle (P3-UI)**: màn Nâng cấp/Trang bị/Luyện Bảo/Thí Luyện, HUD trận, Thu Hoạch; lớp `IdleApi` (local → server P4); cách xem `?ui=idle` | Sống, sửa cùng PR đổi UI idle |
| [`handbook/release.md`](handbook/release.md) | **Phát hành cho nhóm bạn (P8)**: người dùng cần chuẩn bị gì, dựng build, chạy production, mời email, đường vào idle (đề xuất), sao lưu/khôi phục, cập nhật, kết quả tải 100 bot + Firefox/WebKit | Sống, sửa khi đổi cách deploy |
| [`logs/`](logs/) | **Nhật ký thử nghiệm và đo đạc** tách khỏi `handbook/` (các lượt quét cổng VFX, `labui`, `xuong`, `roomperf`, `fight:check`, phương án what-if) | Ghi mới theo ngày `<YYYY-MM-DD>-<chủ-đề>.md`, chỉ giữ kết luận mới nhất trong `handbook/` |
| [`archive/`](archive/) | **Lưu trữ 91 thư mục ghi chép PR lịch sử** (`dun1-art`, `e2-*`…`e4-*`, `k1-*`…`k7-*`, `m1-*`…`m5-*`, `map1-art`…`map5-art`, `p2-*`, `p3-*`, `ui-*`, `vfx-v1`…`v6`…) | Chỉ đọc để tra cứu lịch sử thiết kế/quyết định; không coi là nguồn sự thật hiện hành. Ghi chép nhân vật/trang phục/skin đời cũ đã xóa 08/12 (lịch sử git) |
| [`audio/`](audio/) | Tài liệu âm thanh: `levels.md` (sinh tự động bởi `pnpm audio:levels`), `music.md`, `sfx.md`, `suno-prompts.md` (đã ngừng Suno) | Cập nhật khi đổi pipeline âm thanh/nhạc |
| [`tools/`](tools/) | Hướng dẫn công cụ kiểm thử & bản đồ (`shots.md`, `level-tools.md`) | Cập nhật khi đổi CLI công cụ |
| [`prompts/`](prompts/) | Mẫu prompt Codex và Tripo theo `art-bible.md` | Tham chiếu khi sinh asset |
| [`asset-concepts/`](asset-concepts/) | Ảnh nguồn WebP cho cỏ (`prop_co_*.webp`) dùng bởi `pnpm assets:grass-cards` | Không xóa hoặc đổi tên tùy tiện |
| [`codex-assets/`](codex-assets/) | Ghi chú sinh tranh 2D qua Codex | Tham chiếu quy trình 2D |
| [`map/`](map/) | Bản đồ tiểu cảnh Lạc Kiếm Tông (`lac-kiem-tieu-canh.md`) | Tham chiếu mỹ thuật Vân Lam |

---

## Tài liệu thiết kế và tham chiếu cấp cao nhất

| File | Nội dung | Trạng thái |
| --- | --- | --- |
| [`art-bible.md`](art-bible.md) | Chuẩn hình ảnh v3 (bán tả thực sương sớm, mặc định runtime hiện tại) + bảng SSOT ngoại lệ **Dạ Họa (`?style=dahoa`)** | Sống (đồng bộ với `handbook/da-canh.md`) |
| [`archive/mmorpg/`](archive/mmorpg/) | **Thiết kế và báo cáo của game MMORPG cũ** (GAME_DESIGN_CORE, EXPANSION_DESIGN, DIVUC_DESIGN, AUDIT_AND_ROADMAP, e2j–e4j-balance, sổ tay nhiệm vụ và bản đồ/phó bản). Chỉ để tra cứu: code đã gỡ ở X1–X4, bản đầy đủ ở tag `archive/mmorpg-2026-11-30` | Không sửa |
| [`ASSET_CONCEPTS.md`](ASSET_CONCEPTS.md) | Danh mục 59 asset dựng trên Tripo kèm ảnh cỏ nguồn | Tham chiếu asset |
| [`tripo-runbook.md`](tripo-runbook.md) | Quy trình Tripo Web/CLI → Blender → GLB (hạn mức 300 credit/đợt) | Sống |
| [`gm-commands.md`](gm-commands.md) | Bảng đầy đủ lệnh `/gm` (cấp 1–47, bậc 1–6, phòng tập & cân bằng) | Sống |
| [`perf-report.md`](perf-report.md), [`compat.md`](compat.md) | Báo cáo hiệu năng đám đông / bản đồ và tương thích trình duyệt | Tham chiếu lịch sử đo đạc |

---

## Quy ước ảnh, video và kiểm định tự động (R-1, R-2)

- **Ảnh/video duyệt PR không commit vào repo.** Ghi ra thư mục artifact của phiên (`pnpm shots <kịch bản> --out <thư mục artifact>`).
- Không PNG trong `docs/`; không file nào vượt 400 KB; tổng dung lượng `docs/` dưới 60 MB; không nhị phân > 200 KB (`pnpm docs:binaries`).
- Ba lệnh kiểm định:
  - `pnpm docs:paths` (`tools/docs/check-paths.mjs`): kiểm mọi đường dẫn file trong `CLAUDE.md`, `README.md`, `docs/handbook/*.md`, `.claude/agents/*.md`, `.claude/skills/*/SKILL.md`.
  - `pnpm docs:check` (`tools/docs/check.mjs`): kiểm kích thước, cấm PNG và liên kết ảnh.
  - `pnpm docs:binaries` (`tools/docs/check-binaries.mjs`): chặn nhị phân > 200 KB trong `apps/client/public/` và `docs/`.
- Đợt dọn ảnh R-1 đã gỡ ~870 MB ảnh duyệt PR cũ tại commit sau `c78b50c6` (xem lại bằng `git show c78b50c6:docs/<thư mục>/<file>`).
