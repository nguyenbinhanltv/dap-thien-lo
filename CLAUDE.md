# Đạp Thiên Lộ — idle auto-battler tu tiên + PvP bất đồng bộ trên web

Game chơi riêng với bạn bè, không thương mại. Toàn bộ code, shader, script Blender và asset thủ tục do Claude làm; người dùng chạy thử, chơi và báo lỗi.

Spec đầy đủ (Claude Doc): https://claude.ai/artifact/S6ZYqLfR37PYy8NyccDjJt

## Định vị hiện tại (2026-12-03)

- **Game duy nhất = idle auto-battler + PvP bất đồng bộ (Luận Đạo)** (kế hoạch Q1–Q15, SSOT `docs/handbook/idle-design.md`). Một hướng tu Kiếm tu (`kiem_tu`), ba model: Kiếm tu nam/nữ và Lâm Thồn (model `lam_thon`, mở ở cấp 30, chỉ đổi hình; idle-design mục 17). `pnpm dev` và `pnpm build` đều vào thẳng idle (không còn cờ `?game=`).
- **Lõi chơi = CHẾ ĐỘ CHƠI TAY (mặc định từ 03/12)**: người chơi điều khiển nhân vật đánh Ải/Ải Chủ (`ActionSim` 30 Hz ở `packages/shared/src/action`, sân khấu `apps/client/src/game/action`, HUD `ui/idle/action`); client báo kết quả trận, server kiểm (token một lần, thời lượng tối thiểu, số giết) và tự tính thưởng có trần, ghi sổ cái. `?play=idle` về phát lại; Tháp, Luận Đạo, offline vẫn do server mô phỏng. SSOT `docs/handbook/action-mode.md`.
- **Mô phỏng trận xác định** ở `packages/shared/src/idle` (`simulateBattle`); dữ liệu `packages/content/data` + `idle*.ts`; server `apps/server` (`IdleService`, `rooms/idle.ts` = hub, `rooms/idleStage.ts` = sân khấu mỏng không tick, `idledb/`); sân khấu/HUD client `apps/client/src/game` + `ui/idle`.
- **Đã gỡ (xem tag/nhánh `archive/mmorpg-2026-11-30`: `git show archive/mmorpg-2026-11-30:<đường dẫn>`):** MMORPG thế giới mở (X1–X5), Sandbox "Đài Thí Luyện" phía server (`SandboxSim`, `GameRoom`, phòng tập, thư mục `game/` của server, lệnh `/gm` của Sandbox), HUD điều khiển tay/túi/nhân vật, Lab/F3, `?vfxlab`/`?animlab`, bí cảnh/vé, 8 hướng tu khác, hệ nhiều trang phục và các đời nhân vật cũ, cảnh đêm/Dạ Họa (W1–W4, 01/12). Bảng DB `branches`/`practice_snap` và cột `quests/tele/bk` đã bỏ ở migration v12; Bảng `items` + cột `characters.equip` (túi đồ MMORPG) đã bỏ ở migration v13 (02/12); **`materials`, `blueprints` là bảng SỐNG của idle, đừng xóa**; trang bị idle nằm trong `characters.idle_state`.
- **Phòng thử chiêu/boss thuần client** (dev, không cần server Sandbox): `/?mute=1&idle=mock&lab=<id chiêu>[&model=lam_thon]&dummies=3` hoặc `&lab=boss&stage=<Ải>&tier=<Tầng>`; console `__idleLab`. Chi tiết `docs/handbook/dien-vo-truong.md`.
- Còn giữ cho idle/công cụ: level `dien_vo_v2` (nền sân khấu) và địa hình/collider của nó, nhân vật Tripo (`docs/handbook/nhan-vat.md`), Thủy Mặc (mặc định, `?style=goc` về hình gốc), VFX timeline + shader-first, 6 quái/boss idle chưa dùng (sẽ làm Ải Chủ mới).

## Cấu trúc repo

```
packages/shared    công thức, giao thức, kiểu dữ liệu, mô phỏng trận idle (src/idle)
packages/content   dữ liệu game JSON trong data/ (poses, fx, i18n), check.ts, loaders
apps/client        Vite + Three.js (WebGPU, lùi WebGL2) + React: src/base (cờ URL), src/game (engine, entities, fx, idle stage…), src/render (TSL, VFX), src/ui (idle UI, kit u2/tm)
apps/server        Colyseus: rooms/, idle/ (IdleService), idledb/ (kho, migration, sổ cái), charStore.ts, auth.ts, db.ts, log.ts (nơi duy nhất gọi console)
apps/bot-client    bot idle (pnpm bots) + kiểm bảo mật (pnpm --filter @dtl/bot-client security)
tools/perf         shots (idlestage, idleui, asset), size, load (`pnpm bench:load`), compat, check-black (`pnpm check:black`), servergate (`pnpm perf:server`): đều đo sân khấu/server idle
tools/asset-pipeline  optimize, push/pull/gc R2, sổ khóa assets/asset-lock.json, validate
tools/blender, vfx, vfx-forge, poses, audio, icons, calli, palette, fonts, codex-assets, docs   công cụ dựng asset/VFX/âm thanh/tài liệu
assets             README, LICENSES.md, budgets.json, palette.json, source/<loại>/<id>/meta.json
docs               README.md (chỉ mục), art-bible.md, handbook/ (sổ tay sống), logs/, archive/ (lịch sử)
```

File nguồn asset lớn nằm ở `../dtl-asset-source` (xem `assets/README.md`).

## Sổ tay (docs/handbook/)

CLAUDE.md giữ phần lõi; chi tiết nằm ở `docs/handbook/<chủ đề>.md` — **PR mới sửa trang chủ đề, không nối dòng vào CLAUDE.md**.

| Trang | Nội dung |
| --- | --- |
| `idle-design.md` | **SSOT game idle**: vòng lặp, chỉ số/DPS/EHP, Ải, Pháp Lệnh, PvP Luận Đạo |
| `idle-ui.md`, `idle-replay.md` | UI idle (vỏ 5 tab, HUD trận), trình phát trận (nhật ký → sân khấu) |
| `action-mode.md` | **Chế độ chơi tay**: mô phỏng từng bước `ActionSim` dùng chung, giao thức `idle.action.*`, ngoại lệ kết quả trận do client quyết (thưởng server tính, có giới hạn) |
| `horde.md` | **Biển Quái** (`?play=horde`): bầy 300 quái lính, bộ chiêu vùng, nhánh `horde` của `idle.action.*`, số đo/cân bằng, mục "Chơi thử G2" |
| `dien-vo-truong.md` | **Diễn Võ Trường**: trang quản trị riêng `/dienvo` (chỉ `pnpm dev`, không vào bản build; cảnh, quái/boss, chiêu/VFX, animation, camera, HUD, GM `/dienvo?gm=1`) + phòng thử `?idle=mock&lab=…` |
| `commands.md`, `release.md`, `status.md` | lệnh/cổng/tham số URL, phát hành + sao lưu/khôi phục, hiện trạng |
| `client-ui.md` | camera, UI phóng theo màn hình, lùi WebGL2, hiệu năng client (nhiều mục là lịch sử) |
| `vfx-forge.md`, `vfx-animation.md`, `monsters.md`, `nhan-vat.md`, `skill-design.md` | VFX/animation/quái/nhân vật người chơi/thiết kế chiêu |
| `assets.md`, `audio.md`, `hand-painted-standard.md`, `painted.md`, `da-canh.md` | asset, âm thanh, quy chuẩn vẽ tay, hướng hình ảnh (lịch sử Dạ Họa) |
| `lore-boundary.md` | ranh giới Tiên Nghịch, thuật ngữ, tên cấm (`content:check`) |

Trang Sandbox đã gỡ nằm ở `docs/archive/sandbox-2026-12/`. `pnpm docs:paths` kiểm mọi đường dẫn trong CLAUDE.md/README/handbook/skill phải tồn tại.

## Lệnh thường dùng

- `pnpm dev`: server (2567) + client (5173), mở thẳng idle; đăng nhập thử bằng đạo hiệu, `?auto=<tên>` tự đăng nhập. Nhiều worktree: đặt `PORT`/`CLIENT_PORT` riêng, tự tắt server của mình khi xong (skill `playtest`).
- Playtest **luôn tắt tiếng**: mọi URL game/viewer có `?mute=1` (kể cả trong `ao browser`), Chromium/Playwright thêm `--mute-audio`.
- `pnpm typecheck`, `pnpm lint` (luật ranh giới/an toàn: không import tương đối xuyên gói, `render/` và `base/` không import `game/`/`ui/`), `pnpm test`, `pnpm content:check`, `pnpm docs:paths`.
- Idle: `pnpm idle:gen|balance|progress|report` (mô phỏng headless), `pnpm idle:reset --db <file>` (có sao lưu), `pnpm ledger:check`, `pnpm bots --count 100` (0 dòng `refId` trong log server), `pnpm --filter @dtl/bot-client security` (DB tạm, không bật `RATE_LIMIT_EXEMPT`).
- Hình: `pnpm shots idlestage|idleui|asset --out <thư mục>` (`--renderer webgl2` kiểm đường lùi; console phải sạch, khung không đen).
- Đo (sân khấu/server idle, cảnh `thiluyen|aichu|thap|pvp`): `pnpm bench:load` (MB tải lần đầu, draw/tam giác/CPU p95), `pnpm compat` (trình duyệt × preset), `pnpm check:black` (khung đen WebGPU/WebGL2), `pnpm perf:server` (50–100 bot idle: nhịp bơm, CPU/RSS, độ trễ); chi tiết `docs/handbook/commands.md`, skill `perf-budget`.
- **Quy trình:** KHÔNG có cổng CI tự chạy (workflow chỉ `workflow_dispatch`). Mỗi thay đổi là một PR nhỏ từ nhánh `ao/<phiên>/<chủ đề>` vào `main`: chạy typecheck, lint và test vùng sửa ở máy, ảnh trước/sau nếu đổi hình, chờ reviewer duyệt rồi `gh pr merge --merge` (không squash, không force-push; cập nhật nhánh bằng `git merge origin/main`). Commit kèm đường dẫn tường minh.

## Điều đã rút ra từ soát netcode (đừng làm hỏng lại)

- Xác thực ở `static onAuth` của room (qua `rooms/joinAuth.ts`) để chạy trước khi Colyseus giữ chỗ; client không được gọi `create` (`matchMaker.controller.exposedMethods` ở `index.ts`).
- Request listener HTTP phải bọc try/catch; `AUTH_DEV_BYPASS` tự tắt khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID`.
- `StateView` (AOI): `apps/server/src/viewSerializer.ts` vá `SchemaSerializer.applyPatches` để mỗi client mã hóa từ cùng offset (đừng thay serializer của room bằng lớp con). Kiểm: `pnpm bots --count 100` phải 0 dòng `refId`.
- POST `/matchmake` và bắt tay WebSocket giới hạn theo IP bằng token bucket (`apps/server/src/ratelimit.ts`, 429 + `Retry-After`). Env: `RATE_LIMIT_BURST` (40), `RATE_LIMIT_PER_MIN` (20), `TRUST_PROXY=1` mới đọc `X-Forwarded-For`, `RATE_LIMIT_EXEMPT=loopback` cho bot ở máy dev (bị bỏ qua khi production).
- `monsters.json` vào bundle client nên không được chứa `drops`/`gold` (`content:check` và `apps/client/src/no-server-data.test.ts` chặn); idle không còn bảng rơi thế giới (đã bỏ `loot.json`).

## Quy tắc bất biến

- **Server quyết định mọi thứ.** Client chỉ gửi ý định; không bao giờ nhận phần thưởng hay thời gian từ client. Sân khấu phát lại chỉ phát nhật ký trận do server tạo.
  - **Ngoại lệ duy nhất: KẾT QUẢ TRẬN chơi tay** (thắng/thua, số giết) do client báo qua `idle.action.finish`. Server vẫn cấp token một lần, kiểm thời lượng bằng đồng hồ của mình, kẹp số giết theo kế hoạch, TỰ tính thưởng có trần (`actionFarmReward`, `ACTION_RUNS_PER_HOUR`) và ghi trong một transaction có khóa idempotency + sổ cái (`docs/handbook/action-mode.md`). Không mở rộng ngoại lệ sang phần thưởng, tiền, vật phẩm hay chế độ khác.
- **Mọi thay đổi vật phẩm/tiền** chạy trong một transaction, có idempotency key và ghi vào `ledger` (`pnpm ledger:check` phải khớp).
- **Logic chung** (công thức, hằng số, schema) chỉ nằm trong `packages/shared`.
- **Ngân sách hiệu năng** (desktop): dưới 300 draw call, 1–2 triệu tam giác, 512MB texture, tải lần đầu dưới 30MB, CPU dưới 8ms/khung. Thay đổi render phải kiểm tra lại (cả WebGL2).
- **Không commit nhị phân.** Asset game nằm trên Cloudflare R2; `apps/client/public` chỉ giữ manifest json + font; git theo dõi `assets/asset-lock.json`. Sau `assets:build`: `pnpm assets:push`; máy mới/sau merge: `pnpm assets:pull`. Nhị phân > 200 KB trong `apps/client/public` và `docs/` bị `pnpm docs:binaries` chặn; ảnh duyệt PR để ở artifact phiên.
- **Chuỗi hiển thị** đi qua i18n key (`packages/content/data/i18n`), không viết cứng tiếng Việt trong component; `content:check` bắt khóa mồ côi.
- **Tên cảnh giới, vật phẩm, địa danh** lấy từ `packages/content/data/glossary.json`; ranh giới Tiên Nghịch ở `docs/handbook/lore-boundary.md`.

## Hướng hình ảnh

- **Mặc định: Thủy Mặc Kim Tuyến (`?style=thuymac`)**, chỉ cảnh ban ngày (không có cảnh đêm); `?style=goc` về hình gốc bán tả thực. Công cụ đo luôn đặt style tường minh. Hai cờ thành phần `FLAGS.painted` (nền vẽ tay, `docs/handbook/painted.md`) và `FLAGS.da` (tô 3 bậc, rung trauma) là đường ống của Thủy Mặc. Quái/boss dùng texture gốc (đã bỏ viền mực/`InkHulls` ở #1261). SSOT lịch sử `docs/handbook/da-canh.md`.

## Skill và subagent

Skill trong `.claude/skills/`, subagent trong `.claude/agents/` (tiếng Anh). Dùng skill tương ứng trước khi làm việc trong khu vực đó: `threejs-client`, `tsl-shaders-vfx`, `procedural-assets`, `blender-pipeline`, `character-3d` (nhân vật Tripo), `colyseus-server`, `game-content`, `perf-budget`, `playtest`; bên ngoài (chỉ tham khảo, quy ước dự án thắng): `threejs-aaa-vfx-builder`, `threejs-aaa-graphics-builder`, `threejs-debug-profiler`, `guizang-game-skill`. MCP `blender` (`.mcp.json`) điều khiển Blender đang mở; pipeline chính là script headless `tools/blender/`.

Subagent: `netcode-reviewer`, `perf-auditor`, `asset-validator`, `lore-keeper`, `vfx-reviewer`.
