# `docs/` — Hệ thống tài liệu Đạp Thiên Lộ

Sổ tay gốc cho công việc hàng ngày là [`CLAUDE.md`](../CLAUDE.md) (ở gốc repo) và các trang sổ tay sống trong [`docs/handbook/`](handbook/).

## Cấu trúc thư mục

| Thư mục / Nhóm | Vai trò | Quy ước cập nhật |
| --- | --- | --- |
| [`handbook/`](handbook/) | **Sổ tay kỹ thuật sống (SSOT)** của 16 hệ thống (hướng hình ảnh Dạ Họa, UI, bản đồ, quái, VFX, animation, asset, âm thanh, gameplay, nhiệm vụ, lore, phòng tập, cân bằng, hiện trạng) | **Nguồn sự thật hiện hành.** PR mới sửa trực tiếp trang chủ đề, giữ ngắn gọn, không dán nhật ký phiên dài hàng chục KB |
| [`handbook/idle-design.md`](handbook/idle-design.md) | **SSOT game mới (idle auto-battler, từ 2026-11-29)**: vòng lặp, chỉ số/DPS/EHP/lực chiến, mô phỏng, rèn (Đồ Phổ + Khoáng Thạch), Ải/Ải Chủ/Tháp, offline, Luận Đạo Đài, kinh tế, nhịp; schema ở `packages/shared/src/idle/` | Chờ duyệt G1; chốt số ở P2 rồi sửa trực tiếp trang này |
| [`handbook/idle-ui.md`](handbook/idle-ui.md) | **UI game idle (P3-UI)**: màn Nâng cấp/Trang bị/Luyện Bảo/Thí Luyện, HUD trận, Thu Hoạch; lớp `IdleApi` (local → server P4); cách xem `?ui=idle` | Sống, sửa cùng PR đổi UI idle |
| [`logs/`](logs/) | **Nhật ký thử nghiệm và đo đạc** tách khỏi `handbook/` (các lượt quét cổng VFX, `labui`, `xuong`, `roomperf`, `fight:check`, phương án what-if) | Ghi mới theo ngày `<YYYY-MM-DD>-<chủ-đề>.md`, chỉ giữ kết luận mới nhất trong `handbook/` |
| [`archive/`](archive/) | **Lưu trữ 118 thư mục ghi chép PR lịch sử** (`chr-v2`, `chr-v3*`, `dun1-art`, `e2-*`…`e4-*`, `dv-*`, `k1-*`…`k7-*`, `m1-*`…`m5-*`, `map1-art`…`map5-art`, `p2-*`, `p3-*`, `ui-*`, `vfx-v1`…`v6`…) | Chỉ đọc để tra cứu lịch sử thiết kế/quyết định; không coi là nguồn sự thật hiện hành |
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
| [`GAME_DESIGN_CORE.md`](GAME_DESIGN_CORE.md) | Thiết kế vòng lõi, thế giới Huyền Linh Giới, Ngưng Khí → Trúc Cơ | Thiết kế gốc (v1, một số mục camera/số liệu đã chuyển sang `handbook/`) |
| [`EXPANSION_DESIGN.md`](EXPANSION_DESIGN.md) | Thiết kế mở rộng Chương 2–4 (Kết Đan / Nguyên Anh / Hóa Thần) | Thiết kế gốc (đã triển khai) |
| [`DIVUC_DESIGN.md`](DIVUC_DESIGN.md) | Thiết kế Chương 5 Bắc Hoang Dị Vực (Anh Biến, 12 quyết định chốt 2026-11-18) | Thiết kế gốc (đã triển khai) |
| [`ASSET_CONCEPTS.md`](ASSET_CONCEPTS.md) | Danh mục 59 asset dựng trên Tripo kèm ảnh cỏ nguồn | Tham chiếu asset |
| [`tripo-runbook.md`](tripo-runbook.md) | Quy trình Tripo Web/CLI → Blender → GLB (hạn mức 300 credit/đợt) | Sống |
| [`gm-commands.md`](gm-commands.md) | Bảng đầy đủ lệnh `/gm` (cấp 1–47, bậc 1–6, phòng tập & cân bằng) | Sống |
| [`inventory.md`](inventory.md) | Giao thức túi đồ 120 ô và khóa ô | Sống |
| [`perf-report.md`](perf-report.md), [`compat.md`](compat.md) | Báo cáo hiệu năng đám đông / bản đồ và tương thích trình duyệt | Tham chiếu lịch sử đo đạc |
| [`e2j-balance.md`](e2j-balance.md), [`e3j-balance.md`](e3j-balance.md), [`e4j-balance.md`](e4j-balance.md) | Báo cáo cân bằng Chương 2–4 | Tham chiếu cân bằng |
| [`AUDIT_AND_ROADMAP.md`](AUDIT_AND_ROADMAP.md) | Kiểm toán và lộ trình Sprint 2 (2026-11-16) | Lịch sử |

---

## Quy ước ảnh, video và kiểm định tự động (R-1, R-2)

- **Ảnh/video duyệt PR không commit vào repo.** Ghi ra thư mục artifact của phiên (`pnpm shots <kịch bản> --out <thư mục artifact>`).
- Không PNG trong `docs/`; không file nào vượt 400 KB; tổng dung lượng `docs/` dưới 60 MB; không nhị phân > 200 KB (`pnpm docs:binaries`).
- Ba lệnh kiểm định:
  - `pnpm docs:paths` (`tools/docs/check-paths.mjs`): kiểm mọi đường dẫn file trong `CLAUDE.md`, `README.md`, `docs/handbook/*.md`, `.claude/agents/*.md`, `.claude/skills/*/SKILL.md`.
  - `pnpm docs:check` (`tools/docs/check.mjs`): kiểm kích thước, cấm PNG và liên kết ảnh.
  - `pnpm docs:binaries` (`tools/docs/check-binaries.mjs`): chặn nhị phân > 200 KB trong `apps/client/public/` và `docs/`.
- Đợt dọn ảnh R-1 đã gỡ ~870 MB ảnh duyệt PR cũ tại commit sau `c78b50c6` (xem lại bằng `git show c78b50c6:docs/<thư mục>/<file>`).
