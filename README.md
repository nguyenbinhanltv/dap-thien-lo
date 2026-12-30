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
- Vào Sandbox "Đài Thí Luyện" (thử build, chiêu, boss, VFX; chỉ tài khoản thử/GM): thêm `?game=sandbox`.
- Hình ảnh mặc định là **Thủy Mặc**; `?style=goc` xem hình gốc không style, không còn cảnh ban đêm (01/12).

## Điều khiển

**Game idle (mặc định):** chơi bằng chuột hoặc chạm; trận tự đánh. Bàn phím: `Tab` đi qua các nút, `Enter`/`Space` bấm, `Esc` đóng trang đang mở.

**Sandbox / Đài Thí Luyện (`?game=sandbox`):**

| Việc | Phím / Chuột |
| --- | --- |
| Di chuyển | Chuột phải đi tới điểm + `W A S D` theo góc nhìn camera chéo cố định |
| Camera | Camera chéo khóa góc **Thiên Nhãn** (FOV 32°, nghiêng 52°, cách ~20 m; không xoay/zoom) |
| Né | `Space` né về hướng con trỏ |
| Chiến đấu | Chiêu ngắm theo con trỏ (server kiểm); `Tab` chọn mục tiêu; phím số dùng chiêu |
| Gỡ lỗi | `F3` hoặc `?debug=1`: bảng Lab v2 (`docs/handbook/dien-vo-truong.md`) |

## Nội dung hiện có

Nguồn sự thật: [`docs/handbook/idle-design.md`](docs/handbook/idle-design.md) (thiết kế) và [`docs/handbook/status.md`](docs/handbook/status.md) (hiện trạng, việc còn mở).

- **Vòng lặp idle:** cày Ải tự động (kể cả offline, có trần giờ), Thu Hoạch, nâng Kinh Mạch, rèn trang bị từ Đồ Phổ và Khoáng, khiêu chiến Ải Chủ để đột phá cảnh giới.
- **Thang cảnh giới 47 cấp:** Ngưng Khí → Dương Thực, là trục tiến triển chính.
- **Dữ liệu:** 23 Ải, 46 Ải Chủ, 72 Đồ Phổ, 9 loại Khoáng, 10 bộ Pháp Lệnh (`packages/content/data/idle`); 10 hướng tu (`packages/content/data/paths.json`).
- **Thử thách và xã hội:** Đạp Thiên Tháp, Luận Đạo Đài (PvP bất đồng bộ), Tông Môn, quà tặng nhỏ giữa bạn bè.
- **Sandbox "Đài Thí Luyện":** phòng thử build, chiêu, boss, VFX cho tài khoản thử/GM.

Nội dung MMORPG cũ (7 bản đồ, nhiệm vụ, NPC, bí cảnh, Cửu Kiều, độ kiếp) đã gỡ; tài liệu của nó ở [`docs/archive/mmorpg/`](docs/archive/mmorpg/).

## Hướng hình ảnh

- **Mặc định (không cờ URL): Thủy Mặc Kim Tuyến**, áp cho toàn game từ 2026-11-29.
- `?style=goc`: hình gốc không style (công cụ đo và test dùng).
- Chi tiết đường ống và lịch sử các hướng hình ảnh: [`docs/handbook/da-canh.md`](docs/handbook/da-canh.md), [`docs/handbook/hand-painted-standard.md`](docs/handbook/hand-painted-standard.md), tóm tắt ở [`CLAUDE.md`](CLAUDE.md).

## Lệnh thường dùng

| Lệnh | Việc |
| --- | --- |
| `pnpm dev` | Chạy server (`2567`) + client (`5173`) ở chế độ phát triển |
| `pnpm build` / `pnpm start` | Build client vào `apps/client/dist` và chạy server phục vụ cả client ở cổng `2567` |
| `pnpm typecheck` | Kiểm tra kiểu TypeScript toàn bộ 10 gói workspace |
| `pnpm lint` | Kiểm tra ESLint (ranh giới gói, an toàn, token UI) + Stylelint |
| `pnpm deps:check` | Kiểm tra vòng lặp phụ thuộc (`madge` cho `shared`, `dpdm` cho `content`/`apps`) |
| `pnpm test` | Chạy toàn bộ unit test Vitest của mọi gói; `pnpm test:area <gói>` chạy một gói; `pnpm test:slow` chạy thêm test chậm |
| `pnpm content:check` | Kiểm tra toàn vẹn dữ liệu game, lore cấm, icon, thư pháp và manifest VFX |
| `pnpm idle:balance` / `idle:progress` / `idle:report` | Mô phỏng headless game idle: thắng/thua từng Ải, nhịp tiến, báo cáo |
| `pnpm ledger:check` | Đối soát sổ cái với trạng thái vật phẩm/tiền |
| `pnpm db:backup` | Sao lưu DB (xem `docs/handbook/release.md`) |
| `pnpm audio:check` | Kiểm tra danh sách SFX/nhạc và 4 quy tắc cân bằng độ ồn LUFS |
| `pnpm docs:paths` / `docs:check` / `docs:binaries` | Kiểm tra đường dẫn tài liệu, giới hạn dung lượng `docs/` và chặn nhị phân > 200 KB |
| `pnpm assets:build` / `assets:validate` / `assets:push` / `assets:pull` | Build GLB/KTX2 qua Blender headless, kiểm định ngân sách và đồng bộ Cloudflare R2 |
| `pnpm bots --idle --count 100 --duration 300` | Chạy 100 bot idle headless test tải (kết hợp `pnpm ledger:check`) |
| `pnpm --filter @dtl/bot-client security` | Kiểm tra hồi quy bảo mật (cần server dev đang chạy, không bật `RATE_LIMIT_EXEMPT`) |
| `pnpm shots <kịch bản> --out <thư mục>` | Chụp ảnh / quay video kiểm thử bằng Playwright (`pnpm shots --list`) |
| `pnpm invite add ban@gmail.com` | Quản lý danh sách email được mời (`add`, `remove`, `list`) |

Xem sức khỏe server khi đang chạy: `http://localhost:2567/health`. Danh sách lệnh đầy đủ: [`docs/handbook/commands.md`](docs/handbook/commands.md).

## Cấu trúc dự án

```text
packages/shared       mô phỏng trận idle (src/idle), công thức, giao thức, kiểu dữ liệu dùng chung, di chuyển/va chạm của Sandbox
packages/content      dữ liệu game JSON (idle, paths, skills, monsters, loot, fx, i18n), check.ts, bộ mô phỏng idle
apps/server           Colyseus: rooms/ (idle, idleStage, dungeon = Sandbox), idle/ (IdleService theo miền), game/ (SandboxSim), SQLite + ledger, rate limit
apps/client           Vite + Three.js (WebGPU/TSL) + React: base/, render/, game/ (idle = sân khấu), ui/ (idle = UI game, u2/tm = kit Thủy Mặc), viewer/
apps/bot-client       bot headless test tải và bộ kiểm tra hồi quy bảo mật
assets                meta.json (269 asset), budgets.json, palette.json, LICENSES.md, asset-lock.json (R2)
tools                 blender, asset-pipeline, perf/shots, audio, vfx, vfx-forge, maps, poses, icons, calli, docs
docs                  sổ tay kỹ thuật (handbook/), thiết kế, nhật ký đo (logs/), lưu trữ PR (archive/)
```

**Nguyên tắc bất biến:** Server quyết định mọi thứ (vị trí, sát thương, rơi đồ, kinh tế). Phần thưởng do server tính (idle không có bảng rơi thế giới). Mọi thay đổi vật phẩm/linh thạch chạy trong 1 transaction SQLite có khóa chống trùng (`idem`) và ghi `ledger`. Trạng thái phòng lọc theo vùng nhìn (AOI `StateView`, kênh tối đa 50 người); `/matchmake` và WebSocket được giới hạn tần suất theo IP (`apps/server/src/ratelimit.ts`).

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

## Lệnh GM (chỉ tài khoản thử)

- **Idle:** server `IDLE_DEV_GM=1`, client `?gm=1`, rồi gọi `window.__idleGm('level', 30)` trong console (danh sách lệnh ở skill `playtest`). Tự tắt ở production.
- **Sandbox:** gõ `/gm …` trong khung chat hoặc dùng bảng Lab v2 (`docs/archive/sandbox-2026-12/dien-vo-can-bang.md`).

## Giới hạn đã biết

Danh sách đầy đủ và cập nhật ở [`docs/handbook/status.md`](docs/handbook/status.md). Tóm tắt:

- Chưa deploy; đăng nhập Google thật và danh sách mời chưa chạy thử end-to-end trên máy chủ HTTPS.
- Chưa có số đo trên GPU tích hợp, điện thoại và Safari/Firefox WebGPU thật.
- Chưa có bang hội, giao dịch tự do giữa người chơi, bảng quản trị `apps/admin`.
- Các workflow GitHub Actions chạy tay (`workflow_dispatch`); kiểm cục bộ trước khi đẩy.

## Giấy phép

Mã nguồn theo [giấy phép Apache 2.0](LICENSE). Mô hình, hình ảnh, âm thanh và lời văn của game không thuộc giấy phép này và được bảo lưu mọi quyền. [NOTICE](NOTICE) ghi rõ phạm vi từng phần và phần của bên thứ ba.
