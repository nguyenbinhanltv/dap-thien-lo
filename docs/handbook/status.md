# Hiện trạng và việc còn mở

> **2026-11-30 — định vị mới: idle auto-battler + PvP bất đồng bộ (Luận Đạo).** Hệ MMORPG cũ (nhiệm vụ/chương/NPC dialog/minimap/bản đồ thế giới/Cửu Kiều/kiếp chuỗi) đã gỡ ở X1–X2; bản đầy đủ lưu ở tag và nhánh `archive/mmorpg-2026-11-30` (commit 11d901d0). Còn giữ để Sandbox/Đài Thí Luyện và idle dùng: `van_lam` (world test mặc định, HOME_LEVEL), `dien_vo`, `dien_vo_v2`, `do_kiep`/`do_kiep_bac_hoang` (dữ liệu sân độ kiếp; room và hệ độ kiếp phía server đã gỡ ở X3), `SandboxSim` (đã bớt độ kiếp, nguyên anh/phân thân/thần thức/lĩnh vực, truyền tống, tổ đội, tỉ thí) + các hệ chiến đấu/quái/loot/kinh tế, nhân vật v4, VFX, UI kit, Thủy Mặc. Các mục "Hiện trạng đã hoàn thành" dưới đây mô tả thời MMORPG (lịch sử) — chỉ phần Sandbox, nhân vật, UI, VFX còn đúng. Thiết kế game mới: `idle-design.md`, `idle-ui.md`, `idle-replay.md`. **X5 xong (30/11): bản đồ Vân Lam, NPC, cảnh Lạc Kiếm Tông và địa hình `van_lam` đã gỡ khỏi shared/client/content; chi tiết ở CLAUDE.md.**

> Tách từ CLAUDE.md (R-2), cập nhật đồng bộ ngày 2026-11-28. Sửa trang này khi đổi hiện trạng tổng thể; chi tiết từng hệ nằm ở các trang sổ tay tương ứng trong `docs/handbook/`.

## Hướng hình ảnh (SSOT)

- **Mặc định khi chạy không cờ:** bán tả thực điện ảnh sương sớm (`docs/art-bible.md` v3).
- **Hướng hình ảnh chính đang phát triển (chốt 2026-11-27):** **Dạ Họa (`?style=dahoa`)** — gộp nền vẽ tay (`FLAGS.painted`, `docs/handbook/painted.md`) và chiến đấu đêm + tô 3 bậc + viền mực (`FLAGS.da`, `docs/handbook/da-canh.md`). Kế hoạch đưa Họa Cảnh thuần (`?style=painted`) thành mặc định đã dừng; Dạ Họa sẽ thay mặc định ở bước D5.

## Hiện trạng đã hoàn thành (2026-11-28)

- **Thế giới, bản đồ & phó bản (7 chương, cấp 1–47):** 7 bản đồ thế giới (`van_lam`, `doan_mach`, `van_hai`, `thien_khuyet`, `bac_hoang`, `van_dinh`, `cuu_kieu`), 8 bí cảnh/phó bản (`kiem_trung`, `phuc_mach`, `kinh_nguyet`, `than_tang`, `xich_tan_khich`, `kim_da_cung`, `luyen_than`, `gioi_tri`), **đủ 9 phòng cầu Cửu Kiều** (`kieu_1..kieu_9`, `PENDING_DUNGEON_TARGET` hiện rỗng), 2 sân độ kiếp riêng (`do_kiep`, `do_kiep_bac_hoang`) và phòng tập Diễn Võ Trường (`dien_vo`). Xem docs/handbook/maps-levels.md (đã gỡ).
- **Chiến đấu & Camera:** Camera chéo khóa góc Thiên Nhãn (52°, 20 m, FOV 32°), chuột phải đi + WASD, Space né, chiêu ngắm theo con trỏ, đòn thường chuỗi 3 nhịp hành động (cận chiến chém quét đã bật cho Kiếm tu). **9 hướng tu**, **121 kỹ năng**, 14 Bản Nguyên, chọn Đạo (cấp 36), tổ đội 4 người, tỉ thí 1v1, trang bị 6 bậc × 6 phẩm chất (Phàm → Thần phẩm), Tủ ngoại trang nhuộm 3 kênh. Xem `docs/handbook/gameplay-systems.md`.
- **Nhân vật, Asset & Va chạm:** Nhân vật mặc định là **v3 UE5 Mannequin** (`MannequinCharacter`, đỗ rig LOD2, lò xo 12 chuỗi, nhuộm 3 kênh, 130 pose IK). 246 GLB nén KTX2 trên Cloudflare R2 (750 MB, khóa bằng `assets/asset-lock.json`); 65/94 quái/boss đã có GLB có xương, 29/94 (chủ yếu Chương 6–7) dùng mô hình khối thủ tục gộp lưới (`mergeRigid`). Va chạm 3D thống nhất client + server (**COL-1**: hộp, trụ, dốc, collider kiến trúc nướng sẵn). Xem `docs/handbook/assets.md`, `docs/handbook/vfx-animation.md`, `docs/handbook/monsters.md`.
- **UI & Âm thanh:** UI Kit 2.0 "Mặc Kim Giản" (`apps/client/src/ui/u2/`, khóa token qua ESLint + Stylelint, hỗ trợ **Touch Mode** U2-6, kiểm tương phản WCAG AA trên pixel thật). Âm thanh: 27 bản nhạc MIDI CC0 tự soạn (6 stem chiến đấu đồng bộ mẫu) + 45 SFX + 6 âm môi trường, đạt cả 4 quy tắc cân bằng LUFS (`pnpm audio:check`), bước chân bám xương `PlantDetector`. Xem `docs/handbook/client-ui.md`, `docs/handbook/audio.md`.
- **Mạng, AOI & Bảo mật:** Server quyết định mọi thứ; AOI `StateView` (`apps/server/src/aoi.ts`, vá tràn bộ đệm ở `viewSerializer.ts`): quái/người **120/140 m**, boss **200/230 m** (`packages/shared/src/spawnrules.ts`); `loot.json` chỉ ở server (`@dtl/content/loot`); IP token-bucket rate limiter ở `/matchmake` + WebSocket (`apps/server/src/ratelimit.ts`); 100 bot/kênh tick p95 2,0–6,5 ms, 0 `refId`, sổ cái khớp `pnpm ledger:check`.
- **Phòng tập Diễn Võ Trường:** Hàng rào chụp/khôi phục DB (`practice_snap`), 23+ cảnh mẫu, 12 nhóm con bảng F3, V3 nạp lại tức thì & chỉnh phòng F4, kênh `C.GM`/`S.GM`, bộ công cụ đo tự động (`dienvo`, `labui`, `xuong`, `roomperf`, `leash:check`, `fight:check`). Xem `docs/handbook/dien-vo-truong.md`, `docs/handbook/dien-vo-can-bang.md`.

## Khác với spec ban đầu (chấp nhận có chủ ý)

- Không dùng ECS, Rapier, VAT hay Web Worker cho vòng mô phỏng thực thể: thực thể dùng object thường (`SkinnedMesh`/`MannequinCharacter` + LOD + đỗ rig LOD2); va chạm dùng heightmap + hình khối COL-1 trong `packages/shared/src/`.
- Bảng DB quản lý bằng DDL viết tay + `DATA_VERSION` trong `apps/server/src/db.ts` (không dùng `drizzle-kit migrate`). Tổ đội sống trong bộ nhớ tiến trình, không lưu DB.
- Ngự kiếm mở sớm ở Ngưng Khí tầng 3 (spec gốc tầng 8) để người chơi sớm trải nghiệm bay.
- Nén lore có chủ ý ở Chương 7: Thiên Nhân Ngũ Suy (cầu 3) và Huyền Kiếp (cầu 7–9) lồng vào Cửu Kiều ở cấp 44–47 thay vì mốc 59→60 / 71→72 (`docs/handbook/lore-boundary.md`).

## Việc còn mở

- **Lộ trình Dạ Họa (D1–D5):** hoàn thiện D1 (rim/fill đạo cụ xa, bố cục tiền cảnh, mắt phát sáng quái), **D2** (đòn thường hành động cho 8 hướng tu còn lại ngoài Kiếm tu), **D3** (mood đêm + nền vẽ tay cho Đoạn Mạch, Thiên Khuyết và các phó bản), **D4** (tinh chỉnh UI/âm thanh), **D5** (bật mặc định và dọn nguồn cũ). Xem `docs/handbook/da-canh.md`.
- **VFX shader-first (1/12): MẶC ĐỊNH BẬT**, `?fxsh=0` lùi về sprite; chiêu giữ sprite (kèm lý do) ở `tools/vfx-forge/fxsh-keep-sprite.json`, test phủ `thuymacCoverage.test.ts`. Xem `vfx-forge.md`.
- **VFX & Animation tồn đọng:** sửa lỗi tàng hình 23 kiếm cắm `skl_thien_kiem_vu`; xử lý 33/104 chiêu VFX trượt cổng `gate-all6` và 57/104 chiêu trượt nền mặc định; sửa lóa trắng nhân vật Hóa Thần trong Dạ Họa; sửa clip `boss_kinh_nguyet_chan_quan`, giật dừng chạy `PM_Sprint_To_Idle`, thay 29/94 quái mô hình khối bằng GLB thật.
- **Hiệu năng & Bộ nhớ:** giảm VRAM texture đang chạm 344–374 MB / 512 MB (thêm giải phóng texture giữa các cảnh); kéo CPU p95 đám đông 50 bot về dưới 8 ms; điều tra CPU rảnh tăng +22% ở phòng tập; đo máy mục tiêu GPU tích hợp (Iris Xe / Radeon 680M / GTX 1650).
- **Cân bằng & Nội dung:** chơi thử bằng tay Đan sư / Thể tu để giải mâu thuẫn `fight:check` vs `sim:progress`; xử lý 2 lỗi mềm `sim:progress` sau #880; bổ sung collider COL-1 cho 4 phó bản `dun1-art` còn thiếu; hoàn thiện Anh Thân (phím X), cảnh credits Cửu Kiều, hào quang Đạp Thiên đồng bộ, nhạc/VFX riêng từng cầu; 81/350 icon còn dùng emoji; hoàn thiện 5 nhóm còn lại của cửa sổ Lệnh GM (`GmLab.tsx`).
- **Thiên Nhân Ngũ Suy (TN-4) & Huyền Kiếp (TN-6) đứng độc lập:** đã chạy trong cầu 3 & cầu 7–9 Cửu Kiều và lệnh `/gm trib`, nhưng bản độc lập cho mốc 59→60 / 71→72 vẫn giữ `enabled: false` chờ mở rộng Nhị Bộ / Tam Bộ.
- **Phát hành (P2-F) & Tương thích:** chưa thử **Safari macOS/iOS thật** và **Firefox WebGPU thật**; chưa có Client ID Google OAuth thật để kiểm `pnpm invite` qua HTTPS; chưa có `apps/admin`, bang hội, giao dịch trực tiếp giữa người chơi (`tradable()` đã sẵn trong shared).
- **Kỹ thuật & Quy trình:** bật `noUncheckedIndexedAccess` cho `apps/server` (~471 lỗi còn lại); vá vòng lặp phụ thuộc ở `lab-editor` và rò import `@dtl/content/places` ở `gmCommands.ts`; cân nhắc lịch kiểm tự động định kỳ sau khi tắt CI trên PR.
