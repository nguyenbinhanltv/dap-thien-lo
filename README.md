# Đạp Thiên Lộ

Game tu tiên 3D chạy trên trình duyệt, chơi riêng với bạn bè (phi thương mại). **Từ 2026-11-29 là idle auto-battler + PvP bất đồng bộ (Luận Đạo)**; bản MMORPG cũ lưu ở tag `archive/mmorpg-2026-11-30`. Game mới bật bằng `?game=idle`; Sandbox "Đài Thí Luyện" (`?room=v2`) để thử build/chiêu/boss. TypeScript toàn bộ: client Three.js (`WebGPURenderer`, tự lùi WebGL2) + shader TSL + React, server Colyseus + SQLite (Drizzle ORM), asset 3D dựng bằng Blender headless / Tripo và phân phối qua Cloudflare R2.

Tài liệu kỹ thuật chi tiết và sổ tay từng hệ thống nằm ở [`CLAUDE.md`](CLAUDE.md) và [`docs/README.md`](docs/README.md).

## Chạy ở máy local

Cần Node.js 24 và pnpm 10 (xem `.github/workflows/ci.yml`).

```bash
pnpm install
pnpm assets:pull   # tải asset nhị phân theo assets/asset-lock.json (cần VITE_ASSET_BASE)
pnpm dev
```

Mở `http://localhost:5173/?mute=1` (hoặc bỏ `?mute=1` nếu muốn nghe nhạc/SFX), nhập một đạo hiệu (2–14 ký tự) rồi bấm **Nhập thế**. Mỗi đạo hiệu là một nhân vật riêng, tiến độ lưu trong `apps/server/data/game.db`.

- Server game chạy ở cổng `2567`, client dev ở cổng `5173`.
- Đăng nhập bằng đạo hiệu chỉ hoạt động khi `apps/server/.env.local` có `AUTH_DEV_BYPASS=1` (chỉ dùng cho máy local, không commit; tự tắt khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID`).
- Thử nhiều người: mở thêm tab với đạo hiệu khác, hoặc `http://localhost:5173/?mute=1&auto=TenKhac`.
- Xem phong cách hình ảnh chính đang phát triển (**Dạ Họa**): thêm `?style=dahoa`.

## Điều khiển (Sandbox / Đài Thí Luyện)

| Việc | Phím / Chuột |
| --- | --- |
| Di chuyển | Chuột phải đi tới điểm + `W A S D` theo góc nhìn camera chéo cố định (`R`: tự chạy) |
| Camera | Camera chéo khóa góc **Thiên Nhãn** (FOV 32°, nghiêng 52°, cách ~20 m, hướng cố định theo bản đồ; không xoay/zoom) |
| Né / Lướt | `Space` né về hướng con trỏ; `Q` lướt / thuấn di theo công pháp |
| Ngự kiếm / Ngự không | `F` (từ Ngưng Khí tầng 3; khi bay: `Space` lên, `Shift` xuống) |
| Mục tiêu & Chiến đấu | Chiêu ngắm theo con trỏ (server kiểm), chiêu đơn tự khóa mục tiêu gần con trỏ; `Tab` chọn mục tiêu phụ; phím `1` tự đánh chuỗi 3 đòn hành động |
| Thanh kỹ năng | `1`–`8` (mở thêm ô `9`, `0` ở Kết Đan / Hóa Thần), `Shift`+số cho chiêu bậc cao, `Y` đổi thế đánh |
| Cơ chế cảnh giới cao | `V` thần thức (giữ), `X` nguyên anh xuất khiếu, `T` Ngưng Đan Lô, `G` phân thân thần niệm |
| Tương tác & Đả tọa | `E` hoặc bấm chuột (NPC, hái linh thảo, cổng, bia, rương); `Z` đả tọa |
| Cửa sổ giao diện | `B` Túi trữ vật · `C` Nhân vật · `K` Công pháp · `P` Tổ đội · `O` Cài đặt · `H` Hướng dẫn |
| Chat & Gỡ lỗi | `Enter` chat · `F3` bảng thông số & phòng tập Diễn Võ Trường (bản dev / `?debug=1`) |

Chế độ cảm ứng (mobile/tablet thử nghiệm) hỗ trợ joystick nổi và giao diện chạm lớn (ép thử trên desktop bằng `?touch=1`).

## Nội dung hiện có

- **Thế giới & Bản đồ (7 chương, cấp 1–47):**
  - **7 bản đồ thế giới:** Vân Lam Sơn Mạch (1–15), Đoạn Mạch Cổ Cốc (16–19), Vân Hải Phù Đảo (20–23), Thiên Khuyết Cổ Thành (24–27), Bắc Hoang Tẫn Nguyên (28–31), Vấn Đỉnh Âm Dương Giới (32–43), Thiên Lộ Giới (44–47).
  - **8 bí cảnh / phó bản:** Kiếm Trủng, Phục Mạch Quật, Kính Nguyệt Cung, Thần Tàng Điện, Xích Tẫn Khích, Kim Dạ Cung, Luyện Thần, Giới Trì.
  - **9 phòng cầu Đạp Thiên Cửu Kiều** (`kieu_1`–`kieu_9`), **2 sân độ kiếp riêng** (`do_kiep`, `do_kiep_bac_hoang`) và **phòng tập Diễn Võ Trường** (`dien_vo`).
- **Thang cảnh giới (47 cấp):** Ngưng Khí tầng 1–15 → Trúc Cơ (16–19) → Kết Đan (20–23) → Nguyên Anh (24–27) → Hóa Thần (28–31) → Anh Biến (32–35) → Vấn Đỉnh (36–39) → Âm Hư (40–43) → Dương Thực (44–47), kèm bình cảnh tâm ma, độ kiếp đa pha, chuỗi Thiên Nhân Ngũ Suy & Huyền Kiếp (hiện mở qua cầu Cửu Kiều và lệnh GM), cùng 14 Bản Nguyên và chọn Đạo.
- **9 hướng tu & 121 kỹ năng:** 3 hướng khởi đầu (Kiếm tu, Thể tu, Đan sư) + 6 hướng mở rộng (Hồn tu, Đao tu, Cổ Thần, Cổ tu, Lôi tu, Cấm chế sư) với tài nguyên riêng, chuỗi chiêu 4 bước, 6 dấu ấn mục tiêu, biến thức A/B, nhánh mốc 16/20/24/28 và hợp kích tổ đội.
- **Nội dung & Xã hội:** 119 nhiệm vụ, 22 NPC, 94 loại quái/tinh anh/boss, 229 vật phẩm, 31 công thức luyện đan/chế tạo, trang bị 6 bậc × 6 phẩm chất (Phàm → Thần phẩm), cường hóa +10, khảm ngọc, tẩy luyện, thăng bậc, Tủ ngoại trang nhuộm 3 kênh, tổ đội 4 người (chia đồ/tu vi, cộng hưởng vai trò), tỉ thí 1v1 và bảng xếp hạng Bảng Thiên Lộ.
- **Hình ảnh & Âm thanh:** Nhân vật v3 UE5 Mannequin với 130 pose IK, 246 GLB nén KTX2 trên R2, 466 timeline VFX (lò rèn Họa Pháp Lô 2 + TSL), UI Kit 2.0 "Mặc Kim Giản", 27 bản nhạc MIDI CC0 tự soạn (gồm 6 stem chiến đấu phân lớp) + 45 SFX CC0 + 6 âm môi trường.

## Hướng hình ảnh (SSOT)

Nguồn sự thật duy nhất về định hướng đồ họa là [`docs/handbook/da-canh.md`](docs/handbook/da-canh.md) (tóm tắt đồng bộ tại [`docs/art-bible.md`](docs/art-bible.md) mục 0 và [`CLAUDE.md`](CLAUDE.md)):

- **Mặc định hiện tại (không cờ URL):** bán tả thực điện ảnh sương sớm (`docs/art-bible.md` v3).
- **Hướng hình ảnh chính đang triển khai (chốt 2026-11-27):** **Dạ Họa (`?style=dahoa`)** — gộp nền vẽ tay (`FLAGS.painted`) và chiến đấu đêm + tô 3 bậc + viền mực (`FLAGS.da`). Kế hoạch đưa Họa Cảnh thuần (`?style=painted`) thành mặc định đã dừng; Dạ Họa sẽ thay mặc định ở bước D5.

## Lệnh thường dùng

| Lệnh | Việc |
| --- | --- |
| `pnpm dev` | Chạy server (`2567`) + client (`5173`) ở chế độ phát triển |
| `pnpm build` / `pnpm start` | Build client vào `apps/client/dist` và chạy server phục vụ cả client ở cổng `2567` |
| `pnpm typecheck` | Kiểm tra kiểu TypeScript toàn bộ 10 gói workspace |
| `pnpm lint` | Kiểm tra ESLint (ranh giới gói, an toàn, token UI) + Stylelint |
| `pnpm deps:check` | Kiểm tra vòng lặp phụ thuộc (`madge` cho `shared`, `dpdm` cho `content`/`apps`) |
| `pnpm test` | Chạy toàn bộ bộ unit test Vitest (~4.070 test); `pnpm test:slow` chạy thêm test ffmpeg & pace |
| `pnpm content:check` | Kiểm tra toàn vẹn dữ liệu game, lore cấm, icon, thư pháp và manifest VFX |
| `pnpm sim:progress` | Mô phỏng nhịp lên cấp, kinh tế và Monte Carlo độ kiếp qua các chương |
| `pnpm audio:check` | Kiểm tra danh sách SFX/nhạc và 4 quy tắc cân bằng độ ồn LUFS |
| `pnpm docs:paths` / `docs:check` / `docs:binaries` | Kiểm tra đường dẫn tài liệu, giới hạn dung lượng `docs/` và chặn nhị phân > 200 KB |
| `pnpm assets:build` / `assets:validate` / `assets:push` / `assets:pull` | Build GLB/KTX2 qua Blender headless, kiểm định ngân sách và đồng bộ Cloudflare R2 |
| `pnpm bots --count 100 --duration 120` | Chạy 100 bot headless test tải (kết hợp `pnpm ledger:check` đối soát sổ cái) |
| `pnpm --filter @dtl/bot-client security` | Kiểm tra hồi quy bảo mật (cần server dev đang chạy, không bật `RATE_LIMIT_EXEMPT`) |
| `pnpm shots <kịch bản> --out <thư mục>` | Chụp ảnh / quay video kiểm thử bằng Playwright (`pnpm shots --list`) |
| `pnpm invite add ban@gmail.com` | Quản lý danh sách email được mời (`add`, `remove`, `list`) |

Xem sức khỏe server khi đang chạy: `http://localhost:2567/health`. Danh sách lệnh đầy đủ: [`docs/handbook/commands.md`](docs/handbook/commands.md).

## Cấu trúc dự án

```text
packages/shared       địa hình, di chuyển, va chạm COL-1, công thức, giao thức, kiểu dữ liệu dùng chung
packages/content      dữ liệu game JSON (levels, skills, monsters, loot, poses, fx, i18n), check.ts, sim.ts
apps/server           Colyseus: rooms/ (world, dungeon, tribulation), game/ (25+ *System), AOI, SQLite + ledger, rate limit
apps/client           Vite + Three.js (WebGPU/TSL) + React: base/, render/, game/, ui/ (UI Kit 2.0), viewer/
apps/bot-client       bot headless test tải và bộ kiểm tra hồi quy bảo mật
assets                meta.json (269 asset), budgets.json, palette.json, LICENSES.md, asset-lock.json (R2)
tools                 blender, asset-pipeline, perf/shots, audio, vfx, vfx-forge, maps, poses, icons, calli, docs
docs                  sổ tay kỹ thuật (handbook/), thiết kế, nhật ký đo (logs/), lưu trữ PR (archive/)
```

**Nguyên tắc bất biến:** Server quyết định mọi thứ (vị trí, sát thương, rơi đồ, kinh tế). Bảng rơi đồ (`packages/content/data/loot.json`) chỉ nằm phía server. Mọi thay đổi vật phẩm/linh thạch chạy trong 1 transaction SQLite có khóa chống trùng (`idem`) và ghi `ledger`. Trạng thái phòng lọc theo vùng nhìn (AOI `StateView`, kênh tối đa 50 người); `/matchmake` và WebSocket được giới hạn tần suất theo IP (`apps/server/src/ratelimit.ts`).

## Triển khai cho bạn bè qua Internet

1. Tạo OAuth Client ID loại **Web application** trong Google Cloud Console, thêm địa chỉ HTTPS của trang vào *Authorized JavaScript origins*.
2. Trên máy chủ, tạo `apps/server/.env.local`:

   ```bash
   GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
   AUTH_DEV_BYPASS=0
   TRUST_PROXY=1
   ```

3. Build client kèm Client ID + URL CDN asset (`VITE_ASSET_BASE`), rồi chạy server ở chế độ production:

   ```bash
   VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com pnpm build
   NODE_ENV=production pnpm start
   ```

4. Mời từng người bằng email Google: `pnpm invite add ban1@gmail.com ban2@gmail.com`.
5. Đặt reverse proxy có HTTPS và WebSocket (Caddy, Nginx, Cloudflare Tunnel…) trỏ về cổng `2567`.

## Lệnh GM & Diễn Võ Trường (chỉ tài khoản thử)

Gõ trong khung chat hoặc mở bảng `F3` → **Diễn Võ** / **Lệnh GM**: `/gm dvt` (vào/ra phòng tập có tự khôi phục nhân vật qua `practice_snap`), `/gm level 30`, `/gm preset kiem 16`, `/gm kit 3 kiem +10`, `/gm dps`, `/gm dummy`, `/gm boss boss_han_giao`, `/gm trib ket_dan`, `/gm help`. Bảng đầy đủ: [`docs/gm-commands.md`](docs/gm-commands.md).

## Giới hạn đã biết

- Chưa có bang hội, giao dịch trực tiếp giữa người chơi, hoặc bảng quản trị `apps/admin`.
- Đăng nhập Google OAuth thật và danh sách mời (`pnpm invite`) chưa chạy thử end-to-end với Client ID thật trên máy chủ HTTPS.
- Chưa có số đo trên GPU tích hợp mục tiêu (Iris Xe / Radeon 680M) và chưa kiểm thử trên Safari macOS/iOS thật (`docs/compat.md` mới kiểm trên Playwright WebKit Windows).
- 29/94 loại quái/boss (chủ yếu Chương 6–7) còn dùng mô hình khối thủ tục; 81/350 icon còn dùng emoji dự phòng.
- Hướng hình ảnh chính **Dạ Họa (`?style=dahoa`)** đang hoàn thiện theo lộ trình D0–D5 (đòn thường hành động mới có trên Kiếm tu; mặc định game chưa đổi).
- Các workflow GitHub Actions đã chuyển sang chạy tay (`workflow_dispatch`) từ 2026-11-27; người phát triển cần chạy kiểm cục bộ trước khi đẩy.
