# Đạp Thiên Lộ — idle auto-battler tu tiên + PvP bất đồng bộ trên web

Game chơi riêng với bạn bè, không thương mại. Toàn bộ code, shader, script Blender và asset thủ tục do Claude làm; người dùng chạy thử, chơi và báo lỗi.

Spec đầy đủ (Claude Doc): https://claude.ai/artifact/S6ZYqLfR37PYy8NyccDjJt

## Định vị hiện tại (2026-12-01)

- **Game = idle auto-battler + PvP bất đồng bộ (Luận Đạo)**, chốt 2026-11-29 (kế hoạch Q1–Q15, GDD `docs/handbook/idle-design.md`). Mô phỏng trận xác định ở `packages/shared/src/idle` (`simulateBattle`), dữ liệu `packages/content/data` + `idle*.ts`, dịch vụ/room ở `apps/server` (`IdleService`, `rooms/idle.ts`, `idledb/`), sân khấu/HUD ở `apps/client/src/game` + `ui/idle`. Bản `pnpm build` vào thẳng idle (`VITE_DEFAULT_GAME=idle` ở `apps/client/.env.production`, `?game=sandbox` ép về game cũ); `pnpm dev` cũng mặc định vào idle từ 30/11 (`?game=sandbox` vào Sandbox/game cũ).
- **Sandbox = "Đài Thí Luyện"** (luôn v2: `?room=v1` đã bỏ ở D5 01/12; level `dien_vo_v2`, phòng tập GM, F3): nơi thử build, chiêu, boss, VFX; tiếp tục phát triển (xem `sandbox-v2.md`).
- **MMORPG cũ đã gỡ ở đợt X1–X2** (nhiệm vụ, chương, NPC dialog, minimap, bản đồ/bí cảnh Đoạn Mạch, Vân Hải, Thiên Khuyết, Bắc Hoang, Vấn Đỉnh, Cửu Kiều, kiếp chuỗi). Bản đầy đủ ở tag và nhánh `archive/mmorpg-2026-11-30` (commit `11d901d0`): `git show archive/mmorpg-2026-11-30:<đường dẫn>`; tài liệu thiết kế cũ ở `docs/archive/mmorpg/`.
- **Còn giữ vì Sandbox/idle dùng:** `dien_vo`, `dien_vo_v2`, `SandboxSim` và các hệ chiến đấu/quái/loot/kinh tế, tribulation VFX, nhân vật v4, UI kit, Thủy Mặc, hitjuice, entities. **X3 (30/11) đã xong phần server:** `WorldRoom`, level `van_lam`/`do_kiep*`, độ kiếp, bình cảnh/tâm ma, nguyên anh/phân thân/thần thức/lĩnh vực, Truyền Tống Trận, tổ đội, tỉ thí đã gỡ; `GameSim` đổi tên `SandboxSim`. Ngoài `?game=idle`, client vào thẳng Sandbox (`dien_vo`, hoặc `dien_vo_v2` với `?room=v2`; chỉ tài khoản thử/GM, `?dvt=<khóa>` để nhiều người/bot vào chung phòng). Kịch bản đo/shots dựa bản đồ thế giới đã chuyển vào thư mục lưu trữ cũ của tools/perf (đã xóa ở X-15, xem lịch sử git); đo Sandbox bằng `pnpm shots dienvo|roomperf|sbxdirect`. **X4 (30/11): AI quái theo trại (`CampSystem`, luật bãi quái ở `spawnrules.ts`) đã gỡ; `LevelDef.camps`/`campSpawns` còn cho công cụ level (`levelcheck`, fixtures). **X5 (30/11) xong: bản đồ Vân Lam đã gỡ** — địa hình `van_lam` (`VAN_LAM_TERRAIN`, `SECT`/`VALLEY`/`FOREST`/`LAKE`… , `COLLIDERS`, `OCCLUDERS`), `HOME_LEVEL`, `npcs.json` + thực thể NPC client, cảnh Lạc Kiếm Tông (`lacKiem*`, `sect.ts`, `backdrop.ts`, `arch_sect`), `props.thiencong`/`gen-thien-cong`, Truyền Tống (`TELE_PADS` rỗng), cầu treo (`cautreo`), `trails`, `tieucanh`, collider `van_lam.inst`. Test server dùng level thử `test_arena` (`apps/server/src/testArena.ts`), test shared dùng `testTerrain.ts`; `MoveCtx.terrain`/`planDash(level)`/`canFlyAt(…, terrain)`/`boltY(…, ground)` bắt buộc truyền địa hình của level (không còn mặc định Vân Lam). Asset mồ côi (arch_sect, prop_tc_* không dùng, sky/, terrain-lk/, mask) đã bỏ khỏi `assets/asset-lock.json`, chờ `pnpm assets:gc` dọn trên R2 (danh sách ở artifact phiên).
- Các bảng "Quyết định đã chốt" và "Quy tắc" bên dưới viết thời MMORPG: phần camera/chiêu/server-quyết-định vẫn đúng cho Sandbox; phần thế giới mở, chương, quy mô 50 người online chỉ là lịch sử.

- **Chỉ còn hai nhân vật (01/12, người dùng chốt):** Kiếm tu (`kiem_tu`) và Lâm Thồn (`tuyet_thuc`, nhận ở cấp 30). 8 hướng tu khác đã gỡ khỏi dữ liệu, mã, test, DB (migration `apps/server/src/idledb/kiemtuOnly.ts`) và asset (gc R2 08/12, danh sách ở artifact phiên); các đoạn bên dưới nhắc Hộ pháp/Đan sư/Hồn tu/Cổ tu/Lôi tu/Đao tu/Cấm chế sư/Cổ Thần/Thể tu chỉ còn là lịch sử.

## Quyết định đã chốt (2026-11-12, thời MMORPG)

| Chủ đề | Quyết định |
| --- | --- |
| Nền tảng MVP | Chỉ desktop web (Chrome, Edge, Firefox, Safari). Mobile để sau |
| Combat + camera | Từ 2026-11-23 (Thiên Nhãn): camera chéo khóa góc mặc định (FOV 32°, nghiêng 52°, khoảng cách cố định ~20 m, hướng cố định theo bản đồ, KHÔNG xoay, KHÔNG zoom); chuột phải đi tới điểm + WASD, Space né, chiêu ngắm theo con trỏ (server kiểm), chiêu đơn tự khóa mục tiêu gần con trỏ, Tab-target giữ làm phụ; chiêu khóa GCD 1 giây; **đòn thường là chuỗi hành động** (từ 2026-11-27, Dạ Cảnh): mỗi đòn khóa theo `lock` riêng (0,42 / 0,42 / 0,6 s), server giữ một lệnh bấm sớm ≤ 250 ms (`COMBO_BUFFER_MS`), né xóa lệnh đang giữ |
| Client | TypeScript, Vite, Three.js `WebGPURenderer` (tự lùi WebGL2), shader viết bằng TSL, UI bằng React |
| Server | Một tiến trình Node.js chạy Colyseus. Mỗi bản đồ × kênh, mỗi bí cảnh, mỗi lần độ kiếp là một room |
| Đăng nhập | Chỉ Google. Server kiểm tra ID token, chỉ email trong danh sách mời mới vào được |
| CSDL | SQLite qua Drizzle ORM (chuyển PostgreSQL khi cần) |
| Hạ tầng | 1 VPS, asset tĩnh qua CDN |
| Quy mô | Tối đa 50 người online; test tải bằng 100 bot |
| Thế giới | Huyền Linh Giới. Bản đồ MVP: Vân Lam Sơn Mạch, tông môn Lạc Kiếm Tông |
| Cảnh giới | Theo thang Tiên Nghịch (Nhĩ Căn). MVP: Ngưng Khí 1–15 → Trúc Cơ |

## Cấu trúc repo

```
packages/shared    địa hình (heightAt), di chuyển (stepMove), công thức, giao thức, kiểu dữ liệu
packages/content   dữ liệu game JSON trong data/ (key pose IK trong data/poses/), chuỗi tiếng Việt trong data/i18n/, check.ts, sim.ts
apps/client        Vite + Three.js + React: src/base (cờ URL, level hiện tại), src/game/{core,world,entities,combat,fx,audio,camera,net,debug}, src/game/engine.ts + engine/* (lớp Game), src/render (TSL, vật liệu, VFX), src/ui, src/viewer
apps/server        Colyseus: rooms/ (base, dungeon = phòng tập Sandbox, idle, idleStage; room thế giới và độ kiếp đã gỡ ở X3), game/sim.ts (SandboxSim = tick riêng của Sandbox, nối các hệ; X3 đã gỡ độ kiếp, bình cảnh/tâm ma, nguyên anh/phân thân/thần thức/lĩnh vực, truyền tống, tổ đội, tỉ thí), game/{gm,combat,monsters,economy,players,artifacts,death,wardrobe}/ (tách từ sim.ts ở R-7, mỗi hệ một `*System` + giao diện hẹp `*Ctx`), game/entities.ts (kiểu `PlayerEnt`/`MonEnt`/`SimHost`…, không phụ thuộc ngược để không có vòng import), game/character.ts, auth.ts, db.ts; log.ts (logger có mức, nơi duy nhất gọi console)
apps/bot-client    bot headless để test tải
tools/blender      build_sect.py (Builder + helper), thien_cong_kit.py (bộ kiến trúc mô-đun ~76 mảnh) + thien_cong_sect.py (ghép Lạc Kiếm Tông → arch_sect.glb; `-- kit <thư mục>` xuất lưới kit) + thien_cong_preview.py (ảnh 360° kit/tông môn), import_tripo.py (chuẩn hóa GLB Tripo), anim_biped_extra.py, anim_quadruped.py, anim_serpent.py, anim_bird.py, tripo_clips.py + export_anim_lib.py (clip thủ tục, thư viện `anim_human_base`), bake_impostor.py (atlas cây xa), recolor_phi_kiem.py, build_fixture_rig.py (GLB có xương cho test), run.mjs
tools/asset-pipeline  optimize.ts (gltf-transform, LOD, meshopt, KTX2, hash, manifest), `push.ts`, `pull.ts`, `gc.ts`, `r2/` (Cloudflare R2, sổ khóa `assets/asset-lock.json`), validate.ts, ktx.ts, terrain-textures.ts (texture mặt đất), impostor
tools/perf         size.ts (pnpm size), bench.ts (bench:client), load.ts (bench:load), crowd.ts (bench:crowd), compat.ts (compat), shots.ts + scenarios/ (pnpm shots <kịch bản>), lib/ (phần chung: cổng, server dev, Chrome tắt tiếng, đăng nhập thử, GM, chụp, kiểu window.__game), Playwright
tools/poses        gen-k5.mjs, report-k5.mjs: pose chiêu K-5
tools/vfx-forge    lò rèn texture VFX (Codex → KTX2 + contact sheet + manifest), prompt Codex, style-sheet.json (`pnpm vfx:forge`, `vfx:check`)
tools/vfx          gen-fx-*.py, recipes_*.py: sinh timeline VFX (data/fx/*.json)
tools/ui           contrast.mjs: kiểm WCAG AA token chữ
tools/docs         check.mjs (media docs), check-paths.mjs (đường dẫn trong CLAUDE.md/handbook/skill)
tools/codex-assets script sinh concept/tranh qua Codex (gen.mjs icons|portraits|loading|ui, cutin-gen, chr-v3-sets-gen, v3-sets-*; đã gỡ bớt script một lần ở tối ưu Đợt C; script concept một lần còn lại ở `archive/codex-assets/`, kịch bản shots ít dùng ở thư mục lưu trữ cũ của tools/perf (đã xóa ở X-15, xem lịch sử git))
tools/calli        build.mjs + groups.json: vẽ chữ thư pháp Giao Long (font ngoài repo, `CALLI_FONT`) thành PNG trong suốt ở `apps/client/public/assets/calli/` (`pnpm calli[:check]`; KHÔNG commit font)
tools/icons        build.mjs + subjects.json: icon vật phẩm/chiêu (`pnpm icons:build|check`)
tools/palette      gen_palette.mjs: bảng màu từ `assets/palette.json` (`pnpm palette[:check]`)
tools/fonts        subset.py: cắt font
tools/audio        build.mjs + sounds.json: SFX/âm môi trường CC0 → public/audio/{sfx,amb}; compose/<id>.mjs + loop.mjs + music.json: nhạc tự soạn (MIDI + soundfont) → public/audio/music; chung manifest.json
assets             README, LICENSES.md, budgets.json, palette.json, meta.schema.json, source/<loại>/<id>/meta.json
docs               README.md (chỉ mục), art-bible.md (chuẩn hình ảnh v3 + bảng SSOT), handbook/ (sổ tay sống theo chủ đề, xem dưới), logs/ (nhật ký đo đạc tách từ sổ tay), archive/ (ghi chép PR lịch sử), tripo-runbook.md, perf-report.md, compat.md, audio/, tools/, prompts/, asset-concepts/, codex-assets/, map/ (ảnh duyệt PR để ở artifact phiên, không commit)
```

Chưa có: `apps/admin`. Các gói/thư mục nhắc tới bản đồ, quest, minimap, Cửu Kiều ở sơ đồ trên là thời MMORPG: đã gỡ (xem "Định vị hiện tại"). File nguồn asset lớn nằm ở `../dtl-asset-source` (cây thư mục 3d, 2d, anim, audio, vfx, texture; xem `assets/README.md`).

## Sổ tay (docs/handbook/)

CLAUDE.md giữ phần lõi. Chi tiết từng hệ thống và lệnh nằm ở `docs/handbook/<chủ đề>.md`; **PR mới sửa trang chủ đề, không nối dòng vào CLAUDE.md**.

| Trang | Nội dung |
| --- | --- |
| `commands.md` | cổng dev, `shots`, bench, compat, security, size, assets/audio build, tham số URL kiểm thử |
| `client-ui.md` | client Sandbox: camera Thiên Nhãn, UI phóng theo màn hình, thư pháp, lùi WebGL2, hiệu năng client (các mục minimap, nhiều level là lịch sử MMORPG; UI idle ở `idle-ui.md`) |
| `idle-design.md` | **SSOT game idle**: vòng lặp, chỉ số/DPS/EHP/lực chiến, Ải, Pháp Lệnh, PvP Luận Đạo (G1) |
| `idle-ui.md` | UI game idle: vỏ 5 tab, Nâng cấp/Trang bị/Luyện Bảo/Thí Luyện, HUD trận, Thu Hoạch, chuyển cảnh, bàn phím |
| `idle-replay.md` | trình phát trận (nhật ký → sân khấu), camera, nhịp |
| `monsters.md` | quái, tinh anh, boss, kiểu chiêu quái |
| `vfx-forge.md` | quy trình Họa Pháp Lô (thẻ chiêu, vfx-forge, Codex, phòng thử `?vfxlab`) |
| `vfx-animation.md` | VFX timeline, animation K-*, nhân vật v2/v3, kiếm, pose |
| `assets.md` | pipeline asset, KTX2, cây, bướm, Dị Vực |
| `audio.md` | SFX, nhạc tự soạn, cân âm lượng |
| `gameplay-systems.md` | phần lớn là lịch sử hệ MMORPG đã gỡ (độ kiếp, thần thức, nguyên anh, Cửu Kiều); còn dùng: cân bằng ngắm tay và cấp đòn của Sandbox |
| `lore-boundary.md` | ranh giới Tiên Nghịch: được/không được dùng gì, thuật ngữ đã chốt, danh sách tên cấm (`content:check`) |
| `da-canh.md` | **Lịch sử Dạ Họa (`?style=dahoa` đã bỏ 01/12, cảnh đêm đã gỡ)** = gộp Họa Cảnh + Dạ Cảnh (nền đêm vẽ tay, tô 3 bậc, viền mực, chuỗi đòn hành động): đã có gì, lộ trình D0–D5, ngoại lệ luật mỹ thuật |
| `dien-vo-truong.md` | công cụ phòng tập Diễn Võ Trường (bảng F3 12 nhóm con, nhật ký điều khiển, V3 nạp lại tức thì/chỉnh phòng, xưởng âm thanh/animation, `pnpm shots labui2`, cửa sổ Lệnh GM) |
| `dien-vo-can-bang.md` | bàn cân bằng và sân boss của Diễn Võ Trường (V2e): `/gm dps`, `/gm dummy`, `/gm boss`, `/gm phase`, `/gm hp`, `/gm cast`, `/gm preset`, kênh `C.GM`/`S.GM`, `fight:check`, `leash:check`, việc cân bằng còn mở |
| `painted.md` | tầng nền vẽ tay Họa Cảnh (`?style=painted`, nay là thành phần nền `FLAGS.painted` của Dạ Họa; kế hoạch đưa Họa Cảnh thuần thành mặc định đã dừng ngày 2026-11-27): ranh giới giấy phép, nguyên tắc, P1–P9 |
| `chr-v4.md` | nhân vật v4 Tripo (nam/nữ 78 xương, đường duy nhất từ D6 01/12): quy trình sinh clip mới → vào game (`chr-v4`, `chr-v4-stretch`, kịch bản `chrv4`), thư viện clip riêng từng giới, đòn thường kiếm tu bằng clip Tripo, kiếm lưng/tay, phần chưa làm |
| `sandbox-v2.md` | **Sandbox v2 (Thủy Mặc Thí Luyện Đài)**: kế hoạch đã duyệt 29/11, `?room=v2` nay là mặc định (`?room=v1` lùi), bảng Lab v2 luôn bật, cờ `loco`/`skills` đã gỡ, quyết định Q1–Q14, layout, lộ trình M0–M7; **trọng tâm dự án: xây và cải thiện Sandbox liên tục** |
| `hand-painted-standard.md` | quy chuẩn asset vẽ tay dùng chung môi trường + sprite VFX: nguồn gốc ảnh AI (chỉ qua lò rèn, có meta), kích thước, palette Thủy Mặc ΔE, cấm đỏ/cam, xám đơn sắc, lề atlas, `pnpm sbx:check` |
| `skill-design.md` | khung thiết kế bộ chiêu mở rộng (chín khe, ≈ 222 chiêu, pilot Kiếm tu rồi 4 sóng, quy trình cơ chế/VFX/SFX) |
| `release.md` | phát hành cho nhóm bạn: dựng bản build, chạy production, mời bạn bè, sao lưu/khôi phục, số đo tải và soak |
| `status.md` | hiện trạng tổng hợp và việc còn mở của game idle + Sandbox (bản thời MMORPG ở `docs/archive/mmorpg/status-2026-11-28.md`) |

Script `node tools/docs/check-paths.mjs` (`pnpm docs:paths`, chạy tay hoặc trong workflow `ci.yml`) kiểm mọi đường dẫn file nêu trong CLAUDE.md, README.md, handbook và skill đều tồn tại.

## Lệnh thường dùng

- Client: cấu trúc `src/` và tham số URL (chỉ đọc qua `src/base/flags.ts`, `FLAG_DOCS`/`FLAGS`) ở `docs/handbook/client-ui.md`; `render/` và `base/` không import `game/`.
- `pnpm dev`: server (2567) + client (5173), mở thẳng game idle (`?game=sandbox` vào Sandbox/game cũ; kịch bản shots/bench tự thêm `game=sandbox`). Đăng nhập thử bằng đạo hiệu; `?auto=<tên>` tự đăng nhập.
- Playtest **luôn tắt tiếng**: URL game/viewer có `?mute=1` (ghép tham số khác bằng `&`, ví dụ `?mute=1&auto=<tên>`), kể cả trong `ao browser`; Chromium/Playwright thêm cờ `--mute-audio`. Tab của mình đang phát tiếng thì đóng hoặc tải lại với `?mute=1` (xem skill `playtest`).
- `pnpm lint` (R-9, ESLint + typescript-eslint, `eslint.config.mjs`): chỉ luật ranh giới/an toàn — cấm import tương đối xuyên gói (dùng `@dtl/*`), `render/` và `base/` không import `game/`/`ui/`, client không import `@dtl/content/loot`. Thêm luật theo nhóm, mỗi nhóm một PR sạch lỗi.
- `pnpm typecheck`, `pnpm test`, `pnpm content:check`; game idle: `pnpm idle:gen|balance|progress|report` (bộ mô phỏng headless), `pnpm idle:reset --db <file>` (reset tiến trình, có sao lưu), `pnpm ledger:check`. (`pnpm sim:progress` đã gỡ cùng sim cân bằng MMORPG.)
- **Quy trình (cập nhật 2026-12-01):** KHÔNG có cổng CI tự chạy trên GitHub (các workflow trong `.github/workflows/` chạy tay `workflow_dispatch`, không chạy cả bộ CI ở máy). Mỗi thay đổi là một PR nhỏ từ nhánh `ao/<phiên>/<chủ đề>` vào `main`: chạy typecheck, lint và test của phần vừa sửa ở máy, kèm ảnh trước/sau nếu đổi hình, chờ reviewer duyệt rồi merge bằng `gh pr merge --merge` (không squash, không force-push; cập nhật nhánh bằng `git merge origin/main`). Commit kèm đường dẫn tường minh.


Điều đã rút ra từ lần soát netcode (đừng làm hỏng lại):

- Xác thực nằm ở `static onAuth` của room để chạy trước khi Colyseus giữ chỗ/tạo room; client không được gọi `create` (xem `matchMaker.controller.exposedMethods` trong `index.ts`).
- Không cho ra chiêu khi `airborne()`; quái bỏ đuổi mục tiêu không với tới thì hồi đầy và miễn sát thương (`evadeUntil`).
- Request listener HTTP phải bọc try/catch; `AUTH_DEV_BYPASS` tự tắt khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID`.
- Bảng rơi đồ và linh thạch rơi nằm ở `packages/content/data/loot.json`, chỉ import qua `@dtl/content/loot` (server, check, sim). `monsters.json` vào bundle client nên không được chứa `drops`/`gold` (`content:check` và `apps/client/src/no-server-data.test.ts` chặn). Client chỉ biết món đã rơi qua tin nhắn `sys.loot`.
- Đạn đánh xa của quái (`caster.shape: 'bolt'`): server mô phỏng trong `tickBolts` bằng công thức chung `packages/shared/src/projectile.ts` (quét đoạn, chặn vật cản trên cả đoạn, đạn nâng theo độ cao mục tiêu lúc bắn để ngự kiếm sát đất không né được bằng cách lơ lửng), đi chung cửa sổ miễn `hazardHit` với vùng nổ; quái chết/bỏ đuổi thì đạn tan. Client chỉ nội suy từ `S.BOLT` và vẽ khi có `S.BOLT_END`.
- Gói state có `StateView` (AOI): `SchemaSerializer.applyPatches` của Colyseus 0.16 dồn byte view của mọi client vào chung một bộ đệm; tràn thì gói bị cắt và client báo `"refId" not found: undefined`. `apps/server/src/viewSerializer.ts` vá prototype để mỗi client mã hóa từ cùng offset (đừng thay serializer của room bằng lớp con: dựng Encoder lần hai làm hỏng đồng bộ). Kiểm: `pnpm bots --count 100` phải 0 dòng `refId`.
- POST `/matchmake` và bắt tay WebSocket giới hạn theo IP bằng token bucket (`apps/server/src/ratelimit.ts`, bọc ngoài listener của Colyseus, trả 429 + `Retry-After`). Env: `RATE_LIMIT_BURST` (40), `RATE_LIMIT_PER_MIN` (20), `TRUST_PROXY=1` mới đọc `X-Forwarded-For` (lấy phần tử cuối), `RATE_LIMIT_EXEMPT=loopback` cho bot ở máy dev (bị bỏ qua khi production).


## Quy tắc bất biến

- **Server quyết định mọi thứ.** Client chỉ gửi ý định (input, "dùng skill X lên Y"). Không bao giờ nhận sát thương, vị trí cuối cùng, phần thưởng từ client.
- **Mọi thay đổi vật phẩm/tiền** chạy trong một transaction, có idempotency key và ghi vào `ledger`.
- **Logic chung** (công thức, hằng số, schema) chỉ nằm trong `packages/shared`, không copy sang client/server.
- **Ngân sách hiệu năng** (desktop): dưới 300 draw call, 1–2 triệu tam giác, 512MB texture, tải lần đầu dưới 30MB, CPU dưới 8ms/khung. Thay đổi render phải kiểm tra lại.
- **Không commit nhị phân.** Asset game (GLB/KTX2/WebP/PNG/âm thanh) nằm trên Cloudflare R2, `apps/client/public` chỉ giữ manifest json + font; git theo dõi sổ khóa `assets/asset-lock.json`. Sau `assets:build`: `pnpm assets:push`; máy mới/sau merge: `pnpm assets:pull`; client đọc qua `VITE_ASSET_BASE`. Nhị phân > 200 KB trong `apps/client/public` và `docs/` bị `pnpm docs:binaries` (CI, hook `pnpm hooks:install`) chặn; ảnh duyệt PR để ở artifact phiên.
- **Chuỗi hiển thị** đi qua i18n key, không viết cứng tiếng Việt trong component.
- **Tên cảnh giới, vật phẩm, địa danh** lấy từ bảng thuật ngữ trong `packages/content/data/glossary.json`.

## Hướng hình ảnh (SSOT: `docs/handbook/da-canh.md`)

- **Mặc định khi chạy không `?style=` (từ 2026-11-29, người dùng chốt): Thủy Mặc Kim Tuyến (`?style=thuymac`, đường ống như Dạ Họa)** cho TOÀN game; phần ngoài Sandbox còn lỗi hình, sửa dần. `?style=goc` về hình gốc không style (bán tả thực sương sớm, `docs/art-bible.md` v3); **KHÔNG có cảnh ban đêm (người dùng chốt 01/12: "bỏ luôn cảnh ban đêm, chỉ để cảnh thủy mặc ban ngày làm mặc định cho map")**: mood level luôn `lk_day`, không còn `?mood=`/`?night=`/preset `*_night`. Công cụ đo/cổng (`tools/perf`) luôn đặt style tường minh (`gameUrl` thêm `style=goc` nếu không đặt), test node chạy với `?style=goc`. Thay đổi hình ảnh/VFX mới kiểm trên mặc định (Thủy Mặc).
- **Dạ Họa**: giá trị URL `?style=dahoa` và cảnh đêm đã gỡ hẳn ngày 01/12 (người dùng quyết). Hai cờ thành phần `FLAGS.painted` (nền vẽ tay, `docs/handbook/painted.md`) và `FLAGS.da` (nhân vật/quái tô 3 bậc `toonBands`, viền mực `InkHulls` trần 16 thể, lớp tối quanh trận, rung trauma) vẫn là đường ống của Thủy Mặc, không gỡ.
- **Họa Cảnh (`?style=painted` (đã gỡ ở D5, 01/12))**: giữ lại làm cờ thành phần / đối chiếu (Dạ Cảnh đứng riêng `?style=da` đã bỏ 2026-11-29; cờ nội bộ `FLAGS.da` còn cho dahoa/thuymac); kế hoạch đưa Họa Cảnh thuần thành mặc định (P10–P11) **đã dừng** từ 2026-11-27. Nguyên tắc nền vẽ tay (ít tông, không nhiễu ảnh chụp, cảnh xa vẽ một lần, cỏ vòng gần, Kuwahara, đo khớp SSIM/ΔE bằng `tools/painted-compare`, ghi công MIT © 2026 Patch ở `assets/LICENSES.md`, không dùng âm thanh Sonniss hay ảnh tham khảo) nằm ở `docs/handbook/painted.md`.

## Skill và subagent

Skill trong `.claude/skills/`, subagent trong `.claude/agents/`. Dùng skill tương ứng trước khi làm việc trong khu vực đó:

- `threejs-client`: code render, streaming thế giới, input, UI trên canvas
- `tsl-shaders-vfx`: shader TSL, VFX chiêu theo timeline JSON (phong cách, ngân sách, cách thêm hiệu ứng, checklist kiểm), vết mực, mây, độ kiếp, grading
- `procedural-assets`: sinh địa hình, cây, đá, kiến trúc bằng code hoặc bpy
- `blender-pipeline`: script Blender headless, xuất GLB, tối ưu, kiểm tra asset
- `character-3d`: nhân vật v4 Tripo; quy trình bộ v3 (mã client v3 đã gỡ ở D6; `chr_v3.py` còn dựng quái) (giữ lưới gốc, rig bind A-pose, tách lưới voan/vạt/chân, clip áo bào, đo rigstretch, bảng lỗi, hướng tới mức wow)
- `colyseus-server`: rooms, schema, xác thực input, AOI, lưu DB
- `game-content`: thêm quái, skill, vật phẩm, nhiệm vụ, cảnh giới, cân bằng
- `perf-budget`: đo và giữ ngân sách hiệu năng
- `threejs-aaa-vfx-builder`, `threejs-aaa-graphics-builder`, `threejs-debug-profiler` (bên ngoài, MIT, `majidmanzarpour/threejs-game-skills`, tiếng Anh; chép 28/11 bỏ phần gọi API ngoài): kỹ thuật VFX (5 nhịp, SDF vòng/chớp, khói fbm, ruy-băng, hậu kỳ quang học), kỹ thuật vật liệu/chấm điểm hình ảnh, gỡ lỗi + đo hiệu năng. Mã GLSL trong `vfx-kit` chỉ tham khảo, port sang TSL; khi xung đột quy ước dự án thắng (mỗi SKILL.md có mục "Áp dụng cho Đạp Thiên Lộ")
- `playtest`: chạy cả stack local, bot, kiểm tra trong trình duyệt
- `guizang-game-skill` (bên ngoài, AGPL-3.0, tiếng Trung): chỉ để tham khảo khi làm cảm giác đòn đánh, animation IK, VFX, camera, lỗi input. Viết cho game offline một file HTML nên khi xung đột thì quy ước dự án thắng (WebGPU/TSL, server quyết định, i18n, ngân sách). Không chép code từ repo gốc
- MCP `blender` (`.mcp.json`, `uvx mcp-for-blender`): điều khiển Blender đang mở để xem và thử dựng. Pipeline chính vẫn là script headless `tools/blender/` (xem `blender-pipeline`)

Subagent: `netcode-reviewer`, `perf-auditor`, `asset-validator`, `lore-keeper`, `vfx-reviewer` (soát PR VFX: độ đọc, chống lóa, phong cách, pool, dọn sạch, ngân sách).
