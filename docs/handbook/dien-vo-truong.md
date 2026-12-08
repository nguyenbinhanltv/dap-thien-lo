# Diễn Võ Trường: phòng tập của game idle

Xưởng tinh chỉnh chỉ có ở bản dev: chọn một đối tượng (chiêu, nhân vật, clip, quái, Ải Chủ, món đồ, đấu trường) trong **Thư viện** → nó chạy trên **sân** → chỉnh số ở **Thanh tra** → đo → lưu / so A/B / xuất bản vá. Thay cho các harness lẻ ở scratchpad của các vòng polish #C60–#C80. Lịch sử từng PR nằm trong git (`git log --grep "dv2("`); bản phòng tập cũ dựa Sandbox lưu ở [`docs/archive/sandbox-2026-12/dien-vo-truong-sandbox.md`](../archive/sandbox-2026-12/dien-vo-truong-sandbox.md).

**Mục lục:** [Nguyên tắc](#nguyên-tắc) · [Mở phòng tập](#mở-phòng-tập) · [Vỏ "Xưởng"](#vỏ-xưởng) · [Chế độ sân](#chế-độ-sân) · [Dịch vụ chung](#dịch-vụ-chung) · [Mô-đun Trận](#mô-đun-trận) · [Mô-đun Chiêu](#mô-đun-chiêu) · [Mô-đun Nhân vật](#mô-đun-nhân-vật) · [Mô-đun Quái](#mô-đun-quái) · [Mô-đun Vật phẩm](#mô-đun-vật-phẩm) · [Mô-đun Kiểm](#mô-đun-kiểm-kiểm-toàn-bộ-và-bộ-hồi-quy) · [API agent `__dienvo`](#api-agent-__dienvo) · [Polish dùng phòng tập](#polish-dùng-phòng-tập) · [Giới hạn đã biết](#giới-hạn-đã-biết-và-việc-nên-làm-tiếp) · [Mã](#mã)

## Nguyên tắc

- **Trang riêng, chỉ bản dev.** Phòng tập là TRANG QUẢN TRỊ riêng `/dienvo` (entry Vite `apps/client/dienvo.html` → `apps/client/src/dienvo/main.tsx` → `boot.tsx`), không còn nằm trong trang game. Plugin `dienvoPage` (`apps/client/dienvoPage.ts`, `apply: 'serve'`) phục vụ `/dienvo` và `/dienvo/` bằng `dienvo.html` (Vite tự phục vụ `/dienvo.html`); `vite build` chỉ có input `index.html` nên trang và mã phòng tập không bao giờ vào dist. Mã game KHÔNG import phòng tập: entry gắn vỏ Xưởng qua móc sân khấu `apps/client/src/game/engine/stageHooks.ts` (`setStageHooks({ localLab, onIdleStage, onActionStage })`, game chỉ đọc móc sau `import.meta.env.DEV`) và bật sổ núm bằng `enableTuneRegistry()` (`base/tune.ts`) TRƯỚC khi nạp mã game. `apps/client/src/dienvoGate.test.ts` giữ các điều đó. Sau `cd apps/client && npx vite build`, dist chỉ có `index.html`, không chứa `__dienvo`, `dv-meters`, `dienvo-host`, `mountDienVo`, `src/dienvo` (chuỗi i18n `dienvo.*` là dữ liệu, có mặt là bình thường; `assets/art/dienvo*` là asset public chép nguyên), và bundle game không lớn hơn (08/12: index 3 643 049 B so với 3 643 063 B trước khi tách).
- **Không gửi gì lên server, không ghi nhân vật thật.** Ngoại lệ có chủ đích: `/dienvo?gm=1` (lệnh GM đi qua server, mục [GM](#lệnh-gm-idle-server-thật)). Trận vẫn là mô phỏng xác định (`simulateBattle`) do client dựng rồi `IdleStage` phát lại; Chơi tay chạy `ActionStage` thật với kế hoạch cục bộ. **Không đổi `packages/shared`** (mô phỏng, timing, thưởng); núm chỉ chạm PHẦN HÌNH ở client, chỗ chạm mô phỏng cục bộ đi qua móc dev (`ActionStage.devPre`, `SimGuts`) không đổi luật `ActionSim`.
- **Quy ước như game:** chuỗi hiển thị qua i18n `dienvo.*` (`packages/content/data/i18n/vi.ui.json`), CSS chỉ token `--u-tm-*` (stylelint chặn), shader TSL, đỏ/cam chỉ cho vạch báo của địch (không vòng đỏ dưới hình nộm), không commit nhị phân. Ngân sách game không được lùi vì phòng tập: phần vẽ riêng của phòng tập (lớp vẽ kiểm tra, khung nhỏ bên hông, đọc điểm ảnh) được trừ khỏi số đo game.
- **Playtest luôn tắt tiếng** (`?mute=1`, Chromium `--mute-audio`) và chạy trên cặp cổng riêng (skill `playtest`).

## Mở phòng tập

Trang `/dienvo` (sau `pnpm dev`; `/dienvo.html` cũng được) không có màn tiêu đề, khung đăng nhập hay vỏ idle 5 tab: tự đăng nhập tài khoản thử (`?auto=<tên>` nếu muốn tên riêng; không thì tên nhớ ở `localStorage` `dtl.dienvo.name`, mặc định `DienVo<4 số>`, khác `dtl.devName` của trang game nên hai tab không đá nhau; nhân vật nữ: `dtl.look` = `{"g":"f"}`), rồi dựng ĐÚNG engine/renderer/sân khấu của game (cùng mã, hình giống hệt) + HUD sân khấu (HUD phát lại / HUD chơi tay, `StageHud` của `boot.tsx`) + vỏ Xưởng. Vẫn cần server dev (`pnpm dev` chạy cả hai) vì sân khấu vào room `idle_stage`; trận và dữ liệu idle là giả cục bộ (`FLAGS.idleMock`, mặc định của trang). Cờ `FLAGS.dienvo`/`dienvoGm`/`crowd*` chỉ bật theo ĐƯỜNG DẪN trang (`isDienvoPath`, `base/flags.ts`).

| URL (sau `pnpm dev`) | Mở ra |
| --- | --- |
| `/dienvo?mute=1` | vỏ Xưởng, sân **Soi** |
| `/dienvo?mute=1&sel=<loại>:<id>&owner=<hướng tu>` | Soi đúng đối tượng (`char\|clip\|skill\|monster\|boss\|item`; Ải Chủ `sel=boss:<Ải>:<Tầng>`); `field=soi\|replay` ép chế độ |
| `/dienvo?mute=1&play=action` (`boss=1` = trận Ải Chủ) | sân **Chơi tay** (`ActionStage`, kế hoạch cục bộ) |
| `/dienvo?mute=1&play=horde` | sân **Biển Quái** (`HordeSim` thật, kế hoạch cục bộ) |
| `/dienvo?mute=1&gm=1` | **server thật** + nhóm GM (luôn Phát lại); server cần `IDLE_DEV_GM=1` |
| `/dienvo?mute=1&path=…&level=…&lab=<chiêu>\|boss&dummies=…&stage=…&tier=…&seed=…` | tham số cảnh cũ: mở **Phát lại** với trận đầu + bảng đúng kịch bản (`scenarioFromQuery` của `game/dienvo/scene.ts`, khớp `labOpts` của frameLoop) |
| `/dienvo?mute=1&play=action&crowd=<0–1000>[&crowdMon=<id>][&crowdLod=0\|1\|2]` | bầy quái giả đo G1 (spike H0, `docs/handbook/horde.md`) |
| `/?mute=1&idle=mock&lab=<id chiêu>[&model=lam_thon]&dummies=3`, `&lab=boss&stage=<Ải>&tier=<Tầng>` | phòng thử cũ trên trang game, KHÔNG có vỏ (console `__idleLab.run({...})`, `__idleLab.skills(path)`) |

- **URL cũ** trên trang game (`/?dienvo=1…`, `/?lab=dienvo…`, `/?dienvo=gm…`): bản dev trả 302 sang `/dienvo` giữ các tham số còn lại (`dienvo=gm` thành `gm=1`; `legacyDienvoRedirect` của `apps/client/dienvoPage.ts`). Trang game không còn bật gì theo các tham số đó.

- **Chế độ lúc mở** (`fieldFromQuery`): `?gm=1` → Phát lại; `play=horde` → Biển Quái; `play=action` → Chơi tay; có `field=` hoặc `sel=` → Soi; có tham số cảnh cũ (`?lab=`, `?crowd=`…) → Phát lại; còn lại Soi. Chiêu trên URL không thuộc hướng tu/cấp thì bảng về Mặc định.
- **URL chia sẻ** (nút Chia sẻ kịch bản, `scenarioToQuery`/`shareUrl` của `scene.ts`; chỉ ghi trường khác mặc định, luôn ở trang `/dienvo` với `mute=1` (`onDvPage` đổi URL cũ `?dienvo=1|gm` về trang này), giữ `renderer`, `chr`, `fxq`, `auto`): `arena`, `skill`, `floor`, `monster`, `count`, `row`, `hostile=0|1`, `hplock=0|1`, `mech`, `play=action`, `boss=0|1`, `opp=kiem_tu|tuyet_thuc`, `ghost=0|1`, `round=1|2`; ở Soi ghi `sel`/`owner`/`field` (`fieldUrl` của `game/dienvo/field.ts`); **Chép URL kịch bản** của Bộ chỉnh thêm `sel` + `tune` (mục [Bộ chỉnh](#bộ-chỉnh-ab-xuất)). Đấu trường khác Hình nộm thì phòng tập dựng lại trận ngay khi gắn (`needsApplyOnMount`). Trình duyệt chặn clipboard thì hiện ô URL để tự chép (`ui/dienvo/share.ts`).
- Lâm Thồn: `path=lam_thon` (nhân vật soi = model Lâm Thồn, lối chơi Kiếm tu: `dvPathOf` luôn `kiem_tu`, `dvBuild` gắn `IdleBuild.model`; URL cũ `path=tuyet_thuc` về Kiếm tu); model thường thay low-poly: `?chr=hi`; WebGL2: `?renderer=webgl2`.
- **Console**: `__dienvo` (ngữ cảnh phòng tập + [API agent](#api-agent-__dienvo); bắt đầu bằng `__dienvo.help()`), `__idle` (`IdleStage`), `__action` (Chơi tay: `state()`, `report()`, `autopilot()`, `cast()`, `horde()`, `feel()`), `__idleLab`.

## Vỏ "Xưởng"

Vỏ ba cột kiểu editor (`apps/client/src/ui/dienvo/shell/`, `Workbench.tsx`): giấy xuyến ngà, nét mực, viền kim tuyến cho mục đang chọn, ngọc cho số đạt, chữ ≥ 12 px. Canvas game vẫn phủ toàn màn hình, các cột nằm đè lên; tâm chiếu camera dời về tâm ô sân bằng `camera.setViewOffset` (`game/dienvo/viewOffset.ts`, tính lại khi đổi cỡ cửa sổ/ô sân, bỏ khi vỏ gập hoặc màn hẹp; ngoài phòng tập không bao giờ có view offset).

- **Thanh mô-đun** (`ModuleBar`): **Trận · Chiêu · Nhân vật · Quái · Vật phẩm · Kiểm** (←/→ đổi khi tiêu điểm ở thanh). Cụm phải: ô **Cảnh** (chọn mục cảnh của Thư viện Trận; ẩn ở `/dienvo?gm=1`), ô **Bộ chỉnh** (chọn = Áp bộ chỉnh đã lưu), icon Mở (palette), Lưu (chép liên kết kịch bản), Chạy (Kiểm toàn bộ theo ô Bản đủ), nút thu gọn từng cột, nút F3. Chức năng chưa có hiện thành nút khóa mờ, tooltip "…: sắp có" (`dienvo.bar.soon_of`).
- **Thư viện** (cột trái ~260 px): cây đối tượng của mô-đun, mục [Thư viện](#thư-viện).
- **Sân khấu** (ô giữa): ô trong suốt không chặn chuột, khung mực `--u-tm-frame`; mép trên có hàng **chế độ sân** (`FieldBar`) và hàng Soi (loại + tên đối tượng, số hình nộm 1–3 khi soi chiêu, chọn Phát FX / Trận mô phỏng, ghi chú); góc phải là **công cụ sân** (`StageTools.tsx`: Dời, Xoay — khóa khi không ở camera Tự do —, Căn tâm `DvViewer.reframe()`, Lưới `DvViewer.setGrid`; hai nút cuối chỉ ở Soi); trục số mét dọc mép lưới (`game/dienvo/axes.ts`, 36 thẻ DOM dùng lại, 0 draw, số 0 ở tâm lưới).
- **Thanh thời gian** (dải ~160 px dưới sân, `TimelineDock`): mục [Thanh thời gian](#thanh-thời-gian). Không có ở mô-đun Vật phẩm; ở Chơi tay chỉ còn hàng Transport để không che ô chiêu của HUD.
- **Thanh tra** (cột phải ~340 px, `Inspector`): đầu cột là tiêu đề đối tượng (mô-đun + nhãn Thư viện + `selKey`) + ↶/↷ kèm số bước + công tắc khe A/B; phần riêng của mô-đun; cuối là các mục chung **Núm · Bộ chỉnh A/B · Số đo · Ghi chú** (mục [Dịch vụ chung](#dịch-vụ-chung)). Mỗi mục gập được (tiêu đề `dienvo-ib-<mục>`; mục mô-đun Trận `dienvo-sec-<mục>`, ruột `dienvo-panel-<mục>`), mở nhiều mục cùng lúc.
- **Chân** (`Footer.tsx`, số từ `game/dienvo/meters.ts`): luôn một dòng fps, CPU ms, draw call, tam giác, texture, bộ nhớ heap (chỉ Chromium), renderer, kể cả khi F3 gập; chấm ngọc = trong ngân sách, hổ phách/kim = gần trần, chữ cảnh báo = vượt (300 draw, 2 triệu tam giác, 8 ms). Không có CPU% (trình duyệt không cho đọc rẻ).
- **UI idle dưới vỏ**: khi vỏ mở trên màn rộng, thanh trên (`.idle-top`) và dock 5 tab (`.idle-dock`) bị ẩn; ở Soi ẩn thêm HUD trận (`.hh`). F3 gập vỏ thì hiện lại đủ (thuộc tính `data-dv-shell`/`data-dv-field` trên `body`, CSS ở `shell.css`).

**Phím tắt** (`apps/client/src/ui/dienvo/shell/keys.ts`; bỏ qua khi đang gõ trong ô nhập):

| Phím | Việc |
| --- | --- |
| F3 | gập/mở vỏ (còn chân số đo) |
| 1 / 2 / 3 | thu gọn/mở Thư viện / Thanh tra / Thanh thời gian (Chơi tay: Alt+1/2/3 vì phím số là ô chiêu) |
| Space · `.` · `,` | Chạy/Dừng · Bước 1 khung (1/60 s) · Bước 5 khung, ở mọi mô-đun |
| Ctrl/⌘+Z · Ctrl/⌘+Shift+Z hoặc Ctrl/⌘+Y | hoàn tác · làm lại (đọc cả `code` cho bố cục bàn phím khác) |
| `\` | đổi khe A ↔ B của Bộ chỉnh |
| Ctrl/⌘+K | palette tìm nhanh |
| ↑/↓, Home/End, →/←, Enter, Esc | đi cây Thư viện / ô tìm (chỉ khi tiêu điểm ở đó) |

- **Trạng thái nhớ** (`game/dienvo/modules.ts`, `__dienvo.shell`): mô-đun, mục đang mở, cột đang hiện ở `localStorage` `dtl.dienvo.shell` (hỏng thì về Trận + ba cột); khóa cũ `dtl.dienvo.tab` đọc một lần. F3 không nhớ (màn > 700 px mặc định mở). Các khóa khác: `dtl.dienvo.sel` (lựa chọn), `dtl.dienvo.fav`/`dtl.dienvo.hist` (★, gần đây), `dtl.dienvo.lib.open`, `dtl.dienvo.insp.blocks`, `dtl.dienvo.note.<selKey>`, `dtl.dienvo.presets`, `dtl.dienvo.ab`, `dtl.dienvo.fx.mode`; tiến độ Kiểm toàn bộ ở `sessionStorage` `dtl.dienvo.check`. Mọi đọc/ghi bọc try/catch.
- **Màn hẹp**: 701–1366 px bỏ núi xa và nhãn chữ ô Cảnh/Bộ chỉnh; 701–1300 px (1280×720) bỏ thêm tùng mực. **Điện thoại ≤ 700 px**: ngăn kéo đáy (thanh mô-đun + Thanh tra + chân), Thư viện, Thanh thời gian, tranh mực và cụm công cụ thanh trên ẩn; mặc định thu gọn; mô-đun Vật phẩm chỉ còn Thanh tra.
- **Palette Ctrl/⌘+K** (`game/dienvo/palette.ts`, `ui/dienvo/Palette.tsx`): tìm không dấu chiêu, quái, clip của model đang soi, đấu trường, tốc độ/Dừng/Bước/Phát lại, chế độ camera, nhóm **Mô-đun**, **Mục** (mở mục Thanh tra mô-đun Trận), **Thư viện · <mô-đun>** (chạy = chọn như bấm Thư viện) và **Chia sẻ kịch bản**; ↑/↓ chọn, Enter chạy, Esc đóng, ★ yêu thích; chưa gõ thì yêu thích rồi gần đây lên đầu.

### Hình vỏ

- **Thanh cuộn** (shell.css): mọi vùng cuộn trong gốc `.dienvo` (Thư viện, Thanh tra, dock, bảng, palette) dùng thanh mảnh 6 px mực trên giấy (`--u-tm-ink` 30%, rê chuột sẫm pha kim `--u-tm-gold-deep`) qua `::-webkit-scrollbar`; trình duyệt không có thì `scrollbar-width: thin` + `scrollbar-color` (trong `@supports not selector(::-webkit-scrollbar)` để Chromium ≥ 121 không bỏ qua bản webkit). Thanh mô-đun `.dv-mods` vẫn ẩn thanh cuộn ngang.
- **Tranh mực vẽ tay** (`ui/dienvo/shell/DecoArt.tsx`, mặc định): tùng (góc trái thanh trên), dải núi (giữa thanh trên; chân Thư viện), cụm trúc (góc dưới Thư viện), góc núi + trúc (góc dưới Thanh tra), giấy xuyến lát liền mép (`data-paper='art'` trên `.dienvo`, ô xám trung tính 512² nhân lên `--u-tm-paper`). Ảnh WebP trên R2 (`apps/client/public/assets/art/dienvo/`, không vào git), manifest RIÊNG `apps/client/public/assets/art/dienvo.json` (game không đọc; `art.json` của game không có mục nào của phòng tập, test chặn); chỉ vỏ phòng tập tải, `loading="lazy"`, `mix-blend-mode: multiply`. Thiếu manifest/ảnh hoặc đang tải → tranh SVG thủ tục (`Deco.tsx`: `InkPine`, `InkMountains`, `InkBamboo`). Bộ icon nét mực `DvIco`, `eventIco(type)` cho loại sự kiện FX.
- **Thay tranh**: PNG nền trắng ở `<dtl-asset-source>/2d/ui/dienvo/deco-<id>.png` (`id` = `mountains|bamboo|pine|corner|paper`; lời nhắc Codex ở `briefs.json` cùng thư mục) → `node tools/codex-assets/dienvo-deco.mjs [id…]` (alpha = 1 − độ sáng, mực ấm `#2b2722`, thu về @2x; giấy thu 512², bỏ loang, làm liền mép) → `pnpm assets:lock`, `pnpm assets:push --only <khóa mới>`, commit `dienvo.json` + `assets/asset-lock.json`; sau merge chạy `pnpm assets:push --only assets/art/dienvo.json --mutable` trên main. Vị trí/độ đậm: lớp `.dv-*-art` (`--dv-art-op`) ở `shell.css`; tổng dung lượng ≤ 400 KB (test `DecoArt.test.tsx`).
- **Token riêng** (`ui/u2/tokens.css`): `--u-tm-frame`, `--u-tm-gold-soft`, `--u-tm-celadon`, `--u-tm-ok-dot`, `--u-tm-font-head`, `--u-tm-font-body`; bo góc vỏ chỉ qua `--dv-r`/`--dv-r-s`/`--dv-r-pill` (test `shell.test.tsx`, `inspect.test.tsx`).
- **Khác concept có chủ ý**: không vòng đỏ dưới hình nộm, chữ tiếng Việt qua i18n, nhân vật là model v4 thật, sân Soi là nền trung tính (không sân gạch/cổng/núi), Thư viện chỉ lồng nhóm ở mô-đun Nhân vật (nhân vật → nhóm clip), chỉ số mô phỏng (ATK/HP…) nếu có thì CHỈ ĐỌC.

### Thư viện

Cây dựng từ dữ liệu THẬT (`apps/client/src/game/dienvo/library.ts` `buildLibrary()`, UI `ui/dienvo/shell/Library.tsx`):

| Mô-đun | Nhóm | Nguồn |
| --- | --- | --- |
| Trận | Đấu trường (Hình nộm, Thí Luyện, Quái, Ải Chủ, Tháp, Luận Đạo, Chơi tay, Biển Quái) · Ải theo cảnh giới | `DV_ARENAS`, `IDLE_STAGES` |
| Chiêu | mỗi hướng tu một nhóm: chiêu mô phỏng được tới cấp 100 + tuyệt chiêu; dòng phụ Tuyệt chiêu · Biển Quái · số timeline FX | `idleSkillPool`, `HORDE_KITS`, `timelineIdsOf` (layers.ts) |
| Nhân vật | nhóm **Nhân vật** (Kiếm tu, Lâm Thồn: Soi trận thử) rồi **cây ba cấp** MỌI clip của ba model: nút nhân vật `char:<chủ>` (Kiếm tu nam / Kiếm tu nữ / Lâm Thồn) → nhóm danh mục `char:<chủ>:<nhóm>` (Trạng thái nền, Đòn thường…) → clip (tên + độ dài canh phải, `↻` = lặp; dòng phụ: chỗ game dùng); số đếm ở mỗi cấp | `clipCatalog.ts` (`tripoV4Clips.json` + bảng vai trò của game, chỉ clip Tripo) |
| Quái | Quái thường · Tinh anh · Đầu lĩnh · Ải Chủ (dòng phụ Ải · Tầng) | `MONSTERS`, `IDLE_BOSSES` |
| Vật phẩm | Đồ Phổ theo ô/cảnh giới · Phẩm chất `q0`–`q5` · Bộ trang bị | `IDLE_BLUEPRINTS`, `ITEM_SYS.qualities`, `SETS` |
| Kiểm | trống (mô-đun Kiểm chỉ có Thanh tra) | |

- **Chọn** (bấm, Enter, palette, `__dienvo.pick.*`) = `pickItem`: đặt `dvSelection` (`game/dienvo/selection.ts`: `{ kind, id, owner? }`, `owner` = hướng tu của chiêu/clip/món đồ), ghi Gần đây, về đúng mô-đun. Mục `scene` áp cảnh ngay (đấu trường → `Scene.set({ arena })`; Biển Quái → núm Biển Quái của Chơi tay hoặc tải trang `play=horde`; Ải → đặt Ải, Ải Chủ giữ Tầng có boss). Mục khác đưa sân sang **Soi** (từ Chơi tay/Biển Quái thì tải trang vào Soi). Lựa chọn nhớ ở `dtl.dienvo.sel` và khôi phục khi mở lại (không tự sang Soi, nên URL cũ vẫn mở đúng chế độ); `sel=` trên URL thắng lựa chọn đã nhớ.
- **Cây nhiều cấp** (07/12, `LibGroup.groups`; hiện chỉ mô-đun Nhân vật dùng, mô-đun khác vẫn một cấp): nhóm gập ẩn cả nhánh; số đếm của nút = mọi mục trong nhánh. Mặc định chỉ mở nút của nhân vật đang chọn (clip theo chủ, nhân vật Kiếm tu → Kiếm tu nam; chưa chọn gì → Kiếm tu nam), nhóm clip bên trong mở sẵn; chọn từ ngoài (palette, `__dienvo.pick.*`) mở mọi nhóm tổ tiên của mục, chọn một nhân vật mở luôn nút clip của nó. Bàn phím: ↑/↓ đi dòng; → mở nhóm, đã mở thì xuống dòng con đầu; ← gập nhóm, đã gập (hoặc đang ở mục) thì lên nhóm cha.
- **Nhớ nhóm mở** `dtl.dienvo.lib.open` (`loadOpen`/`saveOpen` của library.ts): khóa nhóm cũ của Thư viện phẳng `char:<chủ>:<nhóm>` giữ nguyên nghĩa (nay là nhóm con). Tập cũ chưa có dấu `~tree` được chuyển một lần: mở thêm nút nhân vật chứa nhóm đã mở (không có thì nút của nhân vật đang chọn) rồi ghi dấu, nên gập hết nút thì lần tải sau vẫn gập.
- **Tìm** không dấu (chung `norm`/`terms`/`matchAll` của `palette.ts`) theo nhãn, dòng phụ, id, chủ, timeline FX và nhãn các nhóm tổ tiên ("lam thon attack" chỉ ra clip đòn của Lâm Thồn); nhánh có mục khớp tự mở hết, số đếm = số mục khớp. **★ / Gần đây** (8 mục) lên đầu cây, kho chung với palette (khóa `lib:<loại>:[<chủ>:]<id>`). Ba nút Thêm/Nhân bản/Xóa đang khóa mờ. `/dienvo?gm=1`: cây Trận rỗng (áp cảnh sẽ ghi đè trận của server).

### Thanh thời gian

`ui/dienvo/shell/TimelineDock.tsx` + `game/dienvo/transport.ts`:

- **Transport**: Chạy/Dừng, Bước 1 khung (đúng 1/60 s), Lặp, Phát lại, tốc độ 0,1–2× (`DV_RATES`; `labTimeScale` của frameLoop kẹp [0, 2]), đồng hồ phòng tập `00:02,400 / 00:06,000` (cộng theo dt đã nhân tốc độ; lúc Dừng chỉ cộng khi Bước). Dùng chung `eng.timeScale`/`eng.stepLeft` nên mô phỏng 30 Hz, VFX, hạt và animation chậm/dừng cùng nhau; **đồng hồ shader** (`time` TSL) đứng khi Dừng và cộng đúng dt mỗi Bước (`game/dienvo/shaderClock.ts`; tốc độ < 100 % không làm chậm shader). Ở Soi, Lặp đi qua `DvViewer` (`Transport.loopCtl`).
- **Track** của đối tượng đang Soi: chiêu = mỗi sự kiện của timeline FX (Phát FX: sửa được, mục [Sự kiện FX](#sự-kiện-fx-track-và-chỉnh-tham-số); Trận mô phỏng: chỉ đọc); clip = mỗi model một track (+ track B khi hòa) có mốc trúng/chạm đất; quái = clip đang phát + mốc trúng, hoặc "chưa có mốc"; đòn quái = hàng clip / mô phỏng / vạch báo / lệch. Mỗi hàng: mắt, khóa, số thứ tự, icon loại, tên; thanh kim / ngọc / xám. Playhead kim tuyến kéo được: clip/quái tua tới mốc, chiêu chạy tới mốc của lần ra chiêu gần nhất bằng Bước rồi Dừng; bấm mốc = tua + Dừng.

## Chế độ sân

Hàng nút **Soi · Phát lại · Chơi tay · Biển Quái** (`game/dienvo/field.ts`, `ui/dienvo/shell/FieldBar.tsx`, `__dienvo.pick.field`). Soi và Phát lại cùng chạy trên `IdleStage` nên đổi tại chỗ; Chơi tay (`ActionStage`) và Biển Quái (`play=horde`) là sân khấu khác loại nên đổi sang/ra là **tải lại trang** (API trả `'reload'`). Đổi đấu trường/kịch bản ở mục Trận khi đang Soi thì tự sang Phát lại (`Scene.preApply`).

- **Soi** (mặc định): một đối tượng trên nền trung tính sáng có lưới đo (vạch 1 m, đậm 5 m, trục), ánh ngày, bóng mềm; nắng đặt phía trước-chếch so với camera của khung mỗi lần căn khung (`DvViewer.frame`) nên mặt không ngược sáng. Chạy trên chính `IdleStage` với trận mock "đứng yên" (`freezeRun`) hoặc trận Hình nộm của chiêu (`onceRun` khi Lặp tắt); level ẩn bằng cờ `visible` mỗi khung, vòm nền + lưới của `SoiSet` (`game/dienvo/soiSet.ts`, TSL, `markVfxMask`). Theo loại: **nhân vật** đứng idle trước hình nộm gỗ; **clip** = hàng ba model ([ClipLab](#clip-nhiều-model-cliplab)); **chiêu** = Phát FX hoặc Trận mô phỏng ([mô-đun Chiêu](#mô-đun-chiêu)); **quái/Ải Chủ** = bệ đá + bóng người 1,75 m + thước ([mô-đun Quái](#mô-đun-quái)); **món đồ** = sân trống, nhân vật ẩn (mô-đun Vật phẩm thay ô sân bằng tấm lưới). Chưa chọn gì = Kiếm tu.
- **Hình nộm gỗ** (`game/dienvo/woodDummy.ts`, chỉ Soi nhân vật/clip/chiêu): cọc luyện công thủ tục, một lưới gộp + vật liệu node vân gỗ (1 draw + bóng), thay PHẦN HÌNH của quái thử qua `Entities.monSwap` (null ngoài phòng tập); đi theo vị trí vẽ (bị đẩy lùi thì lùi theo), quay mặt về nhân vật; dấu cộng dồn nhỏ trên đầu vẫn hiện.
- **Phát lại**: đấu trường cũ (mục [Cảnh và nhân vật](#cảnh-và-nhân-vật)), trận mô phỏng xác định do client dựng.
- **Chơi tay**: `ActionStage` thật, kế hoạch cục bộ (`localPlan`, build tham chiếu, không server, không thưởng), mục [Chơi tay](#chơi-tay).
- **Biển Quái**: kế hoạch bầy `hordePlan()` (quái lính thật của `HordeSim`, vẽ bằng VAT), mục [Chơi tay](#chơi-tay) và `docs/handbook/horde.md`.

## Dịch vụ chung

### Sổ núm `tunables()`

Hằng số PHẦN HÌNH của client (animation, thân, lò xo, camera, VFX, phản ứng trúng đòn) khai một lần bằng `tunables()` (`apps/client/src/base/tune.ts`) để chỉnh sống trong phòng tập.

- **Khai** ở cấp module: `export const FOOT_PIN = tunables('anim.footPin', { liftOn: { v: 0.045, min: 0, max: 0.2, step: 0.005, unit: 'm', label: 'dienvo.knob.footPin.liftOn' }, … })`. `v` = giá trị code đang dùng (hành vi không đổi); `min`/`max` kẹp; `kind` suy từ `v` (`num`, `bool`, `enum` = chuỗi + `options`, `vec3`; `color` 0xRRGGBB phải khai tường minh); `label` = khóa i18n `dienvo.knob.<nhóm>.<khóa>` (thiếu thì UI hiện tên khóa).
- **Đọc** `FOOT_PIN.liftOn` mỗi khung như object thường. Đừng chép ra hằng khác lúc nạp module (mất tính sống); đơn vị hiển thị khác đơn vị dùng thì đổi khi đọc (`ANIM_CHEST.aimMax` khai bằng độ, nhân `Math.PI / 180` tại chỗ). Chỗ cần object có hình cố định (vd. `FOLLOW`, `HORDE_FOLLOW`, `DIRECTOR_DEFAULT`) đọc núm qua getter.
- **Cổng**: sổ (`tuneRegistry`) chỉ tồn tại sau khi entry trang `/dienvo` gọi `enableTuneRegistry()` (bản dev, trước khi nạp mã game); ngoài đó và ở bản build `tunables()` trả **object hằng** `{khóa: v}`, nhánh sổ bị loại khỏi bundle, giá trị không bao giờ đổi. Đã soát: núm không tốn CPU ở game (Biển Quái 300 lính đo xen kẽ, khác biệt nằm trong nhiễu).
- **Hằng shader** khai qua `knobNode` (`render/vfx/tuneNode.ts`): trong phòng tập mỗi núm là MỘT `uniform` dùng chung (`dvKnob_<nhóm>_<khóa>`, `renderGroup`), kéo núm thấy ngay không dựng lại vật liệu; ngoài phòng tập trả chính con số nên đồ thị node y hệt hằng cũ (test `tuneNode.test.ts`).
- **Thêm nhóm mới** = khai `tunables('<nhóm>', …)` + nhãn i18n + MỘT dòng ở `apps/client/src/game/dienvo/tuneSources.ts` (`file` + tên hằng, để Chép bản vá ra đúng dòng). `tuneSources.test.ts` quét mọi lời gọi `tunables('…')` trong `apps/client/src` và hỏng nếu thiếu/sai dòng. HMR thay nhóm tại chỗ, giữ núm đã chỉnh còn hợp lệ.
- **Quy tắc**: KHÔNG khai núm cho mô phỏng / timing / thưởng (`packages/shared`, vd. `HIT_TIER`) hay hằng đi vào giao thức.

**Nhóm hiện có** (tiền tố quyết định mô-đun hiện ở mục Núm: `anim.*` Nhân vật, `vfx.*` Chiêu, `mon.*` Quái, `cam.*`/`stage.*` Trận):

| Nhóm | Hằng · file | Nội dung |
| --- | --- | --- |
| `anim.footPin` | `FOOT_PIN` · `game/character/ikpose.ts` | khóa chân trụ (nhấc/thả `liftOn`/`liftOff`, dời, `shiftFade`, quay…) + hạ hông (`reach`, `drop*`, `dropMax`) |
| `anim.backRun` | `BACK_RUN` · ikpose.ts | ngưỡng chạy lùi bật/tắt (độ) |
| `anim.body`, `anim.chest`, `anim.ult`, `anim.lunge` | `ANIM_BODY`, `ANIM_CHEST`, `ULT_BODY`, `ANIM_LUNGE` · `game/character/ktBody.ts` | độ đổ thân (`runLean` rad, `side`/`back` độ, `gain`, `rate`), chỉnh ngực #C75 (`aimMax` độ), lớp thân tuyệt kỹ, độ lao theo chiêu |
| `anim.spring`, `anim.springKt`, `anim.springLt` | `OVERLAP_TUNE`, `KT_SPRING`, `LT_SPRING` · `game/character/overlap.ts` | lò xo cổ/lưng trên chung + từng xương của Kiếm tu / Lâm Thồn (`K`, `C`, `Gain`, `Accel`, `Max`, `Drag`) |
| `anim.layers` | `ANIM_LAYERS` · `game/character/animLayers.ts` | bật/tắt lớp sau mixer (mục riêng [Lớp xử lý](#lớp-xử-lý-và-lớp-vẽ-kiểm-tra), không hiện ở mục Núm) |
| `vfx.kiem` | `KIEM_TUNE` · `render/vfx/kiemFx.ts` | hằng #C80 qua `knobNode`: `litBody` 0,55, `ringCore` 1,6, `slashCore` 1,55, `planeCore` 1,45, `capKnee` 1,18 / `capSlope` 0,85 (`softCapHDR`) |
| `mon.hitReact` | `HIT_REACT` · `game/combat/hitreact.ts` | chớp, giật lùi (đỉnh/tắt dần/biên độ thường + chí mạng), rung |
| `mon.minion` | `MINION_FX` · `game/action/minionPool.ts` | bể quái lính Biển Quái: chớp, hiện dần, chết, tan mực, bật lùi xác (nhóm hiện khi bể đã nạp) |
| `cam.action`, `cam.horde` | `CAM_ACTION`, `CAM_HORDE` · `game/action/followCam.ts` | `dist`/`pitch`/`fov` của camera Chơi tay (12 m) / Biển Quái (26 m) |
| `cam.replay` | `CAM_REPLAY` · `game/idle/director.ts` | camera đạo diễn Phát lại (20 m) |
| `cam.bossFrame` | `BOSS_FRAME` · `game/camera/bossFrame.ts` | khung boss: `on`, `minTop` 4 m, `pad`, `edge`, `lift`, `maxMul` 1,8… (`docs/handbook/action-mode.md`) |

### Thanh tra: núm, hoàn tác, ghi chú

Phần chung ở `apps/client/src/ui/dienvo/inspect/` (chuỗi `dienvo.inspect.*`):

- **Núm**: các nhóm của mô-đun đang mở (Vật phẩm và Kiểm không có mục Núm), ô tìm không dấu theo nhãn/khóa/nhóm; mỗi nhóm có "n đã đổi" + ↺ đặt lại cả nhóm. Lọc theo một lớp từ mục Lớp xử lý (chip "Đang lọc", `ui/dienvo/inspect/focus.ts`).
- **Điều khiển chuẩn** (`controls.tsx`, phép tính thuần `num.ts`): số = thanh trượt (khi có min và max) + ô số (Enter/rời ô áp và kẹp, Esc bỏ, ↑/↓ một bước, Shift = 1/10, nhận dấu phẩy) + đơn vị, **kéo ngang trên nhãn** (4 px một bước); màu = CHỈ 32 ô của `assets/palette.json` (gốc ngoài bảng hiện hex + "ngoài bảng"); danh sách; công tắc; vec3. Hàng núm (`data-knob="<nhóm>/<khóa>"`, `data-dirty`) lệch gốc thì viền kim + **chấm kim** + ↺.
- **Nguồn núm** (`source.ts`, interface `KnobSource` = `groups/get/set/reset/isDirty/on`): `knobHub` (`__dienvo.knobs`) giữ nguồn đang dùng, `setDefault(tuneRegistry)` khi gắn, `use(src|null)` thay tạm, `demo()` = nhóm mẫu `stage.mau` đủ năm loại điều khiển; `memKnobSource` cho test. Sửa luôn qua `editKnob`/`resetKnob`/`resetGroup`.
- **Hoàn tác** (`game/dienvo/undo.ts`, `__dienvo.undo`): mỗi lần sửa núm là một bước; sửa liên tục cùng núm (kéo, giữ ↑/↓) gộp thành một bước tới khi thả/Enter/rời ô hoặc ngừng 800 ms; đặt lại cả nhóm, áp bộ chỉnh, bật/tắt lớp, kéo sự kiện FX = một bước. Không bắt phím khi đang gõ ô chữ/số; ngăn rỗng thì để trình duyệt xử lý; sâu 200 bước.
- **Ghi chú**: ô chữ theo đối tượng (`dtl.dienvo.note.<selKey>`, chưa chọn thì `mod:<mô-đun>`), tối đa 4000 ký tự.

### Bộ đo

`apps/client/src/game/dienvo/probe.ts` (UI `ProbePanel.tsx`, mục Số đo, `__dienvo.probe`): kênh đăng ký theo tên (`channel(name, read(dt), unit)`), lấy mẫu mỗi khung rAF vào bộ đệm vòng `Float32Array` cấp một lần (3600 mẫu = 60 s), không cấp phát trong khung; kênh thưa ghi bằng `Probe.put` (NaN = không áp dụng, không vẽ, không tính).

- Nút **Đo 1 giây**, **Bắt đầu/Dừng đo**, **Ghim A**: mỗi lần dừng là một lần chạy; B = lần mới nhất, A = lần trước hoặc lần đã ghim. Bảng tb/p95/max A | B, đồ thị nhỏ (A mực, B ngọc), **Chép CSV**, **Chép bảng** markdown kèm Δ p95.
- Kênh có sẵn: `frame` (ms giữa hai khung), `draw`, `tris`, `cpu` (ms CPU của `Game.frame()`, đã trừ chi phí đọc điểm ảnh của phòng tập), `crowd` (số quái bầy), `fx.mesh`/`fx.particles`/`fx.kiem`/`fx.casts`, `fx.l235`/`fx.l250`/`fx.kfBusy`/`fx.kfJobs`/`fx.kfDrop` (đo FX), `loco.slip/lean/pop/reach/hip` (phòng di chuyển).

### Bộ chỉnh A/B, xuất

Mục **Bộ chỉnh A/B** (`apps/client/src/game/dienvo/presets.ts`, UI `PresetPanel.tsx`, `__dienvo.presets`, chuỗi `dienvo.preset.*`):

- **Bộ chỉnh** = ảnh chụp các núm ĐANG LỆCH GỐC (`{ k: { nhóm: { khóa: v } } }`) + thay đổi JSON sống chưa lưu (`j: { đường dẫn: [[con trỏ, giá trị]…] }`). Áp = núm trong bộ về giá trị đã lưu, mọi núm khác về gốc, JSON = bản đĩa + đúng các thay đổi; một bước hoàn tác. Giá trị không còn hợp lệ (nhóm/núm mất, sai kiểu, ngoài min–max/options) bị **bỏ qua kèm cảnh báo**, không kẹp, không ném.
- **Bộ có tên**: Lưu (trùng tên ghi đè) · Áp · →A · →B · Nhân bản · Đổi tên · Xóa; nhớ ở `dtl.dienvo.presets`.
- **Khe A/B**: Lưu vào A / B chụp trạng thái hiện tại; bấm khe (hoặc công tắc đầu Thanh tra) = áp; phím `\` đổi khe (sửa từ lúc vào khe được giữ vào khe đó trước khi đổi). **So A/B**: áp A → `Transport.restart` → đo 1 s → ghim A → áp B → chạy lại → đo; xong trả về trạng thái trước.
- **Chép bản vá hằng số**: mỗi núm lệch gốc một dòng `apps/client/src/game/character/ikpose.ts: FOOT_PIN.liftOn = 0.05` (màu `0xRRGGBB`, vec3 `[x, y, z]`; nhóm thiếu dòng ở `tuneSources.ts` bắt đầu bằng `?:`), mỗi sửa JSON chưa lưu một dòng `packages/content/data/fx/<id>.json: events[2].scale = 1.4`. Phòng tập KHÔNG ghi code: dán tay vào `v` của khóa.
- **Chép URL kịch bản** = URL chia sẻ + `sel=<loại>:[<chủ>:]<id>` + `tune=<base64url JSON núm lệch gốc>` (đọc tối đa 16 000 ký tự). URL **chỉ mang núm**, không mang sửa JSON (link là dữ liệu lạ; tự vá JSON khi mở link thì một lần Lưu sau đó sẽ ghi nó xuống file thật). Mở URL: kịch bản dựng như cũ, núm áp lại (không ghi hoàn tác), đối tượng được chọn.
- **Dữ liệu lạ** (`localStorage`, `tune` của URL): khóa `__proto__`/`constructor`/`prototype` bị bỏ (`parseSnap`, `safePtr`), JSON chỉ nhận file sửa sống được (test `presets.test.ts`, `liveData.test.ts`).

### Dữ liệu sống và ghi JSON

- **JSON sống** (`apps/client/src/game/dienvo/liveData.ts`, `__dienvo.liveJson`): sửa giá trị trong file `packages/content/data/**.json` loại nạp lại tức thì được (timeline FX, cảnh mẫu, i18n) ngay trên trang: `await __dienvo.liveJson.edit('packages/content/data/fx/<id>.json', '/events/0/t', 0.2)` vá dữ liệu đang chạy bằng `applyHotData` (`packages/content/src/hot.ts`), theo dõi so với đĩa (`patches(path)`, `dirtyPaths()`), `revert(path)`. `setAt` chỉ đi qua thuộc tính riêng (`Object.hasOwn`), không tạo khóa mới (mảng: sửa chỉ số có sẵn hoặc nối cuối).
- **Lưu vào JSON**: dòng "JSON sống" đầu Thanh tra chỉ hiện khi đối tượng đến từ file JSON (`sourcesOf`: chiêu → timeline FX `data/fx/<id>.json`): số thay đổi, Lưu (tắt khi không có gì), ↺. Lưu = POST qua cổng dev; plugin gửi `dtl:data`, trang vá lại như sửa file tay (`installLiveHot`).
- **Cổng dev `GET/POST /__dienvo/json`** (`apps/client/dtlHotData.ts`, plugin Vite `apply: 'serve'`, KHÔNG có ở `vite build`/`vite preview`; đã qua soát `netcode-reviewer`):
  - chỉ nhận socket loopback (không đọc header chuyển tiếp), Host `localhost`/`127.0.0.1`/`[::1]`, Origin (POST bắt buộc) cùng origin với Host, `Sec-Fetch-Site` nếu có phải `same-origin`; POST cần `x-dtl-lab: 1` + `application/json`; phương thức khác 405;
  - đường dẫn chỉ `[A-Za-z0-9_./-]`, không đoạn rỗng/`.`/`..`, chỉ `fx/*.json`, `lab/scenes.json`, `i18n/vi(.ui).json` (dữ liệu luật chơi như `monsters.json`/`idle/*` không ghi được), sau `realpath.native` vẫn trong thư mục dữ liệu và trùng từng ký tự, file phải có sẵn;
  - thân ≤ 2 MB (vượt thì 413), lồng ≤ 64 tầng, giữ kiểu cấp trên + `id`/`skill`, qua `hotDataError`; file đổi trên đĩa trong lúc chờ → 409; nội dung như cũ thì không ghi; ghi nguyên tử, giữ thụt lề, dòng cuối và số `X.0` (sửa một trường → `git diff` đúng một dòng). `/__lab/layout` dùng cùng cổng. Test `apps/client/dtlHotData.test.ts`.

## Mô-đun Trận

Thanh tra mô-đun Trận: **thanh trạng thái** (đấu trường · hướng tu · cấp · chiêu · hạt giống · Đang đánh/Thắng/Bại/Hòa · m:ss, dòng nhãn trận `dienvo-run`; `game/dienvo/status.ts`), hàng **Chia sẻ kịch bản** + **Kiểm toàn bộ** (+ ô Bản đủ), rồi các mục gập (`DV_SECTIONS`): **Trận** (Cảnh và nhân vật, hoặc GM) · **Chơi tay** · **Chiêu/VFX** (Phong cách kiếm + Animation) · **Thời gian/Camera** · **HUD** · **Màn UI** · **Camera game** · **Nhật ký trận**; dưới là phần chung (Núm = các nhóm `cam.*`).

### Cảnh và nhân vật

Đấu trường **Hình nộm / Thí Luyện** (Ải + Tầng) / **Quái** / **Ải Chủ** (chỉ Tầng có boss) / **Tháp** (1–300) / **Luận Đạo**; nhân vật Kiếm tu/Lâm Thồn (Lâm Thồn = model, cùng bộ chiêu Kiếm tu); cấp 1–100; chiêu thử; 1–5 hình nộm; ô **Hạt giống** (đổi trận mà vẫn tái lập được). Đổi tham số là dựng lại trận ngay (`game/dienvo/scene.ts`: `buildRuns` qua `mockRun`/`mockLab`/`mockPvp`/`towerBattle`); đổi nhanh (kéo thanh cấp) chỉ lượt mới nhất lên sân.

- **Chiêu thử** chỉ ở Hình nộm, Quái, Ải Chủ (`DV_SKILL_ARENAS`: ép phe ta chỉ còn chiêu đó); đổi hướng/hạ cấp làm chiêu không còn hợp lệ thì về Mặc định + thông báo. **Lỗi** dựng (Tầng không có Ải Chủ…): giữ trận cũ, bảng về kịch bản đang phát (`Scene.running`), thông báo `dienvo.err.*`.
- **Luận Đạo**: Đối thủ Kiếm tu/Lâm Thồn (build tham chiếu Kiếm tu cùng cấp; Lâm Thồn = `PvpOpponent.model`), **Phân Ảnh** (đối thủ tô mờ), Từ lượt 1 / Nhảy lượt 2.
- **Quái**: tìm theo tên/id (★ boss, ☆ tinh anh), số lượng 1–8, hàng trước/sau, **Khóa máu**, **Đánh trả** (tắt = quái đóng băng, không vạch báo). **Ải Chủ**: ô **Cơ chế** (Khiên/Hồi máu/Triệu tập/… kích hoạt từ đầu trận; "Đủ như thật" = như game). Làm ở bước dựng trận (`mockMonster`/`mockBoss`), không ép chiêu boss ở thời điểm tùy ý (mô hình phát lại: chọn Tầng/cơ chế + tua).
- **Hiển thị** (tải lại trang vì là cờ URL): model low-poly/thường (`?chr=hi`), WebGPU/WebGL2 (`?renderer=`), chất lượng VFX (`?fxq=`); nút sáng = lựa chọn ĐANG chạy (`activeDisplay` của `meters.ts`, kể cả khi WebGPU đã tự lùi WebGL2).

### Chơi tay

Vào bằng đấu trường Chơi tay, "Vào Chơi tay" ở mục Chơi tay hoặc `?play=action` (tải lại trang; chọn đấu trường phát lại từ Chơi tay cũng tải lại). `frameLoop.ts` (`startActionLab`) dựng `ActionStage` với `localPlan` rồi gắn bảng qua `mountDienVoAction`; trận kế lặp đúng kịch bản. Núm (`apps/client/src/game/dienvo/action.ts`, UI `ActionGroup.tsx`, `__dienvo.act`), chạy qua `ActionStage.devPre` trước mỗi bước 30 Hz (lệnh một lần xếp hàng tới bước kế; đang Dừng thì chờ Bước):

- **Bất tử**, **Hồi chiêu tức thì**, **Hồi chiêu ngay**; **Hạ hết quái** (qua `kill` của mô phỏng: đếm số giết, Ải Chủ chết là thắng), **Qua đợt**; **Tự động** (công tắc HUD, không ghi Thiết Lập), **Tự lái** (`ActionStage.autopilotOn`); **Mật độ quái** ×0,5–×3 và **Từ đợt** n (`densify`, `jumpWave`).
- **Biển Quái** (cũng `?play=horde`): dựng lại bằng `hordePlan()`; **Mốc thử** `Người mới · Ải 1` / `Ải trung · Tầng 10` / `Ải cao · Tầng 20` = ba hàng của `pnpm idle:balance --horde` (`DV_HORDE_PRESETS`). Dòng phụ: giây, quái lính sống/đỉnh, máu thấp nhất (`ActionStage.report()`), tổng quái. Chi tiết `docs/handbook/horde.md` mục "Chơi thử G2".
- **Bầy giả (spike H0)**: nhóm Biển Quái ở mục Chơi tay (cỡ 0/150/300/500/1000, Camera xa) hoặc `?crowd=`: quái GIẢ vẽ bằng VAT + 1 draw (`apps/client/src/render/crowd/`), lái bằng CPU (`game/dienvo/crowdSteer.ts`), chỉ để đo G1 (không phải thực thể của `ActionSim`). Console `__dienvo.crowd` (`set(n, mon, lod)`, `setFar(on)`, `stats()`); đo `pnpm shots horde`.
- Thời gian dùng chung Transport (không có Lặp: trận kế luôn chạy; Phát lại = dựng lại kịch bản). Camera chỉ **Tự do** (`ActionStage.camOverride`, lăn chuột zoom), Về gốc = camera bám của game; WASD theo góc camera đang dùng.

### Thời gian/Camera, HUD, phong cách kiếm, Animation

- **Thời gian**: tốc độ 200/100/50/25/10 %, Dừng, Bước 1/Bước 5, Lặp (`stage.loop`), Phát lại (cùng hạt giống) — cùng Transport với Thanh thời gian.
- **Camera** (sân khấu phát lại): Toàn cảnh / Đạo diễn (`IdleStage.camForce`, không đổi Cài đặt) và **Tự do** (`game/dienvo/freeCam.ts` qua `IdleStage.camOverride`: kéo trái xoay — hoặc dời khi chọn công cụ Dời —, kéo phải/giữa dịch, lăn zoom; chỉ nhận chuột bắt đầu trên canvas); Về gốc = tư thế Director. `__dienvo.cam` là điều khiển này (KHÔNG phải phòng camera).
- **HUD** (`game/dienvo/hud.ts` + `dmgShot.ts`): bắn số sát thương qua `applyDmgMsg` thật (lên quái/mình; thường/chí mạng/hồi/khắc hệ; cấp đòn 0–3; "Bắn 10 số"), banner (Đợt/Ải Chủ/Thắng/Bại), cut-in thử (đầy đủ/gọn), **Tung tuyệt kỹ thật** (`IdleStage.devCutin`: Kiếm tu camera 3D `CUTIN_3D`, Lâm Thồn tranh 2D; theo nút Cut-in ở Thiết Lập), **Tới hết trận** (`stage.skip()`; chỉ sân khấu phát lại).
- **Phong cách kiếm** (mục Chiêu/VFX): Thủy Mặc / Ngân Long / Khắc Kim / U Minh (`setLongUyenStyle`, chỉ kiếm của mình), không ghi Thiết Lập (tải lại thì về Cài đặt hoặc `?swordStyle=`).
- **Animation** (mục Chiêu/VFX, `game/dienvo/anim.ts`, cổng `labAnim()`): chọn Nhân vật hoặc Quái/Boss trên sân, lọc clip, **Diễn** (`playClip` thật), **Giữ + lặp**, tua từng khung 1/30 s, mốc 0–100 %, **Thả**, **Cận cảnh**. Soi clip ở mô-đun Nhân vật đầy đủ hơn.

### Màn UI

Mở tab mới ở trang xem UI idle (`?ui=idle&mute=1`, API cục bộ + save mẫu, `apps/client/src/ui/idle/mount.tsx`; giữ `renderer`/`style`; URL dựng ở `game/dienvo/uiScreens.ts`): Đột Phá (`dotpha=<cấp>`), Thu Hoạch offline (`offline=8`), Tu Luyện, Linh Bạn, Luyện Bảo, Bảo Các (`tab=shop`), Nhiệm vụ, Thiết Lập (`tab=settings`), Chọn Ải, Thiên Thử/Luận Đạo, HUD trận Ải Chủ (`battle=boss`).

### Lệnh GM idle (server thật)

`/dienvo?mute=1&gm=1[&auto=<đạo hiệu thử>]` nối server thật (không `idleMock`, chỉ dev), nhóm GM thay nhóm Cảnh. Server cần `IDLE_DEV_GM=1` (tự tắt khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID`; tắt thì trả `gm_off`). UI (`game/dienvo/gm.ts`, `ui/dienvo/GmGroup.tsx`) chỉ gửi ý định `idle.gm` qua `window.__idleGm` (`ui/idle/remote.ts`); server (`apps/server/src/idle/gm.ts`) kiểm tham số và ghi sổ cái kind `gm` trong một transaction. Lệnh: đặt cấp 1–47, cộng Linh Thạch/Khoáng/Dược Liệu/mảnh Linh Bạn/Tín Vật, nhảy Tầng, hạ Ải Chủ, đặt tầng Tháp, đặt Đạo Vị, tạo đạo hữu thử (test `gm.test.ts`). Ở chế độ này nhóm Cảnh, Phát lại, các mục chiêu/quái/đấu trường của palette bị ẩn.

### Phòng camera

Mục **Camera game** (`apps/client/src/game/dienvo/camRoom.ts`, UI `CamRoomPanel.tsx`, `__dienvo.camRoom`): camera Soi đứng ĐÚNG tư thế camera trận thật — **Chơi tay** (`FOLLOW`, 12 m) và **Biển Quái** (`HORDE_FOLLOW`, 26 m) qua `followPose` của `game/action/followCam.ts`; **Phát lại** (`DIRECTOR_DEFAULT` của `game/idle/director.ts`, 20 m) — ô sân vẽ khung 16:9 (FOV Soi rộng hơn, `soiFrameFov`). Soi quái/Ải Chủ: tâm khung là quái, khung boss áp như game, **Boss lệch xa** đặt quái xa tâm 0–20 m theo hướng nhìn; Soi nhân vật/chiêu: tâm là nhân vật. Bảng số gốc (xa / nghiêng / FOV) và **lọt/tràn khung** từng camera đo bằng `frameFit` của mô-đun Quái (`MonBench.fits/dists`). **Xem trước khung boss** soi Ải Chủ mẫu (hoặc quái đang soi), bật khung, chờ đo. Đổi núm `cam.*` thì camera game thật trong phòng tập đổi theo và Soi thử khung lại ngay (`MonBench.refit`).

- **Khung boss** (`apps/client/src/game/camera/bossFrame.ts`, núm `cam.bossFrame`): camera Chơi tay / Biển Quái / đạo diễn Phát lại lùi xa + nâng tâm nhìn khi Ải Chủ/tinh anh cao (đỉnh ≥ `minTop`) giao chiến, trần `maxMul` 1,8×. Lần chạy tất cả quái (140 mục, WebGPU): tràn khung Chơi tay 37 → 2, Biển Quái 2 → 2, Phát lại 4 → 0 (còn lại: `boss_van_hai_kinh_vuong` + `ac_tc_2`, xem [Giới hạn](#giới-hạn-đã-biết-và-việc-nên-làm-tiếp)).

### Nhật ký trận

Mục **Nhật ký trận** (`apps/client/src/game/dienvo/eventLog.ts`, UI `EventLogPanel.tsx`, `__dienvo.events`; có cả ở Chơi tay): cue của trận (chiêu, vung, trúng, hồi, choáng, ngã, đợt, cơ chế, kết thúc) kèm giây + khung 60 Hz, lọc nhóm (Chiêu / Trúng / Ngã / Đợt / Khác) và chữ. **Bấm dòng = tua tới khung đó rồi Dừng.** Phát lại/Soi: mốc lấy bằng trình phát không hình (`IdleStage.devCueTimes`), tua = dựng lại cùng nhật ký, tua không hình tới 2 khung trước mốc (`IdleStage.devSeek`) rồi Bước 2 khung để cue bắn thật. Chơi tay/Biển Quái: ghi cue mỗi khung qua `ActionStage.devCues` (dùng chung với Phòng di chuyển, nối chuỗi); tua lùi = dựng lại cùng hạt giống, chạy ×2 tới gần mốc, Dừng, Bước từng khung — khớp khi không lái tay.

## Mô-đun Chiêu

Soi một chiêu có hai cách, chọn ở hàng Soi hoặc `__dienvo.viewer.setFxMode('fx'|'sim')` (nhớ ở `dtl.dienvo.fx.mode`; `pick.skill` giữ chế độ đang nhớ, `__dienvo.fx.openTimeline(skill, owner, id)` luôn sang Phát FX):

- **Trận mô phỏng**: nhân vật ra chiêu vào hình nộm theo đường `?lab=` (trận Hình nộm; Lặp bật = ra liên tục). Camera bám chỗ đứng + vị trí VẼ của từng mục tiêu (`skillFrame` của `viewer.ts`, mục tiêu xa hơn 16 m tính như ở trần), người dùng xoay/kéo thì thôi bám tới lần căn khung kế. Track chỉ đọc.
- **Phát FX** (bàn thử, `game/dienvo/fxbench.ts` + `fxbenchData.ts`, `__dienvo.fx`): không chạy mô phỏng; phát MỘT timeline qua một `FxRunner` riêng lên 1/3/5/30 bia (hình nộm gỗ dạng `InstancedMesh`: 30 bia = 1 draw + bóng; hàng ngang hoặc vòng cung, 1,5–14 m; bia đứng yên). Timeline phát = đúng bản game phát (`playedTimeline`: `__kiem` → `__aaa` nếu bật cờ → bản chính); cách phát khớp game (`fxPlan`: chiêu có timing thật và không `__kiem`/`trigger: fx` → `FxRunner.start` theo nhiều mốc trúng `skillTiming`, còn lại `startAt`); chiêu diện rộng của Kiếm tu (`AOE_KIEM`) có vùng tâm giữa bầy bia. Tự lặp (chừa 0,8 s). `fireAt` bỏ cast cũ, bơm VFX 4 s để dọn hình còn sống rồi đặt lại số lượt (`FxRunner.setSerial`) để hai lần phát cùng mốc ra cùng ảnh.
- **Làm nóng shader**: mở chiêu ở Soi thì bàn thử chạy timeline đó một lần với runner ẩn (Kiếm Ý/Ấn tối đa, tắt rung/chớp/âm), gọi `eng.post.compileScene()` mỗi 0,25 s trong lúc chặn khung, rồi dọn; mỗi timeline một lần mỗi phiên. Khựng lần ra chiêu đầu ở Phát FX 650 → ~180 ms (làm nóng ~1,3–1,5 s ngay lúc chọn).

**Thanh tra mô-đun Chiêu** (`FxBenchPanel.tsx`, điều khiển chuẩn nhưng là trạng thái xem, không vào bộ chỉnh A/B): timeline, xếp bia, khoảng cách và **trạng thái xem**, mỗi biến đi đúng đường game đọc:

| Biến | Chỗ game đọc | Bàn thử đặt bằng |
| --- | --- | --- |
| Kiếm Ý (0–5), Kiếm Ấn (0–3) | `FxRunnerEnv.kiemOf` → `KiemCtx.kiemY/marks` (`apps/client/src/game/fx/kiemSkills.ts`) | Phát FX: env của bàn; Trận mô phỏng: "Ghim" bọc `eng.fxKiem` |
| Cấp chiêu (1–5) | `FxMsg.lv` → `levelScale` của `methodFx.ts` (timeline hiện tại KHÔNG đọc) | Trận mô phỏng + "Ghim": bọc `eng.onFx` |
| Chất lượng FX | `fxQuality()` → `fxTierFor` | `setFxQuality` rồi trả lại `localStorage` |
| Phong cách kiếm | `setLongUyenStyle` + `setKiemSwordStyle` | không ghi Thiết Lập; đóng phòng tập trả về cũ |
| Xem như FX người khác | `mine = false` (hạ một bậc, không rung/chớp/khựng) | chỉ Phát FX |

Dưới đó: thời gian làm nóng, đỉnh của lần phát (draw, lưới FX trong pool, hạt, instance Kiếm tu), mục **Đo FX**, nút **Chạy tất cả chiêu**, mục **Đòn quái**. Mục Núm có nhóm `vfx.kiem`.

### Sự kiện FX: track và chỉnh tham số

Ở Phát FX, Thanh thời gian thành bộ chỉnh timeline (`game/dienvo/fxEditData.ts` thuần + `fxEdit.ts` `DvFxEdit`; UI `ui/dienvo/shell/FxLane.tsx`, `ui/dienvo/inspect/FxEventPanel.tsx`, `fxedit.css`; `__dienvo.fxEdit`):

- **Track = mỗi sự kiện thật** theo chỉ số `events[i]` (con trỏ `/events/<i>`), mốc như runner (neo `hit` × mỗi mốc trúng: lần đầu thanh chính, sau là bóng mờ); sự kiện bậc chất lượng hiện tại không phát thì gạch tên. Mỗi hàng: **mắt** (tắt/bật thật qua `FX_LAYER_OFF`, phạm vi `FX_LAYER_SCOPE` = timeline này), **Solo**, **khóa**. Ô góc **Tắt hiệu ứng màn hình** (`FX_SCREEN_OFF`: rung, chớp, khựng, camera, slow-mo, tối viền, khung va chạm). Đổi timeline/rời Phát FX thì bật lại hết.
- **Kéo**: thân = dời `t`, mép phải = thời lượng (`dur`/`life`/`ms`), mép trái = dời mốc giữ điểm tắt; hít khung 1/60 s, kẹp biên; thả = một bước hoàn tác.
- **Mục Sự kiện** của Thanh tra: ‹ › đi qua sự kiện; thanh **Cỡ · Thời điểm · Thời lượng · Cường độ** (vai theo loại: `mesh` scale/t/dur/alpha, `particles` size/life/n, `decal` r/dur/alpha, `flash` amount, `shake` level, `hitstop` ms, `camera` pull, `slowmo` scale, `vignette` amount…), trường phụ (scaleTo, sweep, spin, offset, rot…), **Màu** = năm tầng bảng màu nhánh (`core/body/rim/accent/shadow` của `render/vfx/palette.ts`, không màu tự do), **Tùy chọn** (billboard, follow, shadow, ink…), **Xem trước đoạn** (lặp riêng từ 0,4 s trước mốc tới 0,4 s sau khi tắt; rung/chớp/khựng/âm của phần tua bị nuốt). Chỉ trường ĐÃ CÓ trong file hiện ra; biên = luật `validateFxTimeline` (hit-stop 40–80 ms, rung ≤ 0,6, chớp ≤ 0,3, decal ≤ 8 s…).
- **Áp sống** qua JSON sống (lần lặp kế dùng giá trị mới; chấm kim = khác đĩa; ↺ từng trường = về đĩa). **Lưu vào JSON** qua cổng dev (một trường → một dòng diff); có cảnh báo `validateFxTimeline` thì nút Lưu tắt và `save()` từ chối. Timeline sinh từ `tools/vfx/gen-fx-*.py` sẽ bị script ghi đè: sửa script nguồn nếu cần giữ.

### Đo FX theo thời gian

Thay harness `loidinh.mjs` (#C79/#C80). Phần thuần ở `game/dienvo/fxMeterData.ts`, bộ đọc điểm ảnh + pool ở `game/dienvo/fxMeter.ts` (`DvFxMeter`, `__dienvo.fxMeter`, có ở mọi sân khấu), UI `FxMeterPanel.tsx`.

- **Độ chói** = % điểm ảnh của vùng đo có luma ≥ 235 và ≥ 250 (Rec.709 trên sRGB 8 bit của khung đã vẽ: 0,2126 R + 0,7152 G + 0,0722 B), đúng định nghĩa #C80. Vùng đo: **Ô sân** (mặc định; vỏ gập thì cả canvas) hoặc **Cả khung**.
- **Đọc có kiểm soát**: chỉ khi có bên cần (bộ đo ở mô-đun Chiêu mỗi 100 ms, ảnh mẫu ≤ 640 điểm; lần đo FX MỖI khung, ≤ 480 điểm, để không lỡ chớp 1–2 khung), ngay sau khi cảnh chính vẽ (`Game.devPostRender`). Đường chính `drawImage` → `getImageData` (WebGPU lẫn WebGL2), dự phòng `createImageBitmap`. Mỗi lần đọc ~3 ms (ghi ở `readMs`), được trừ khỏi kênh `cpu`; lần đo giữ mức đồ họa cố định (`holdQuality`). Không có khung nào vẽ trong 2 s thì trả null.
- **Pool `KF`** (`render/vfx/kiemFx.ts`, chỉ đọc): ô `KF.planes` bận, job bận, số lần xin chỗ bị từ chối (`drops`). **Draw/tam giác**: đỉnh từng khung + mốc trước khi phát. Cấp phát mỗi khung: không đo (`performance.memory` không tin cậy).
- **Đo một lần phát** (Thanh tra): hai đồ thị theo giây (≥ 235, ≥ 250, ngưỡng cờ nét đứt, chấm kim ở đỉnh), chip tb / p95 / đỉnh, nền, ảnh thu nhỏ mẫu chói nhất, pool, draw mốc → đỉnh, cờ.
- **Cờ** (`fxFlags`, xét phần FX THÊM = đỉnh − **nền**; nền = mẫu đầu, vì sân Soi sáng và khung tự canh của Lâm Thồn đặt sẵn 60–70 % điểm ≥ 235): **chói** ≥ 250 thêm > 0,5 % (mức #C80), **nóng** ≥ 235 thêm > 6 % (cảnh báo), **pool bỏ ô** `drops` > 0, **vượt draw** > 300, **không đọc được**. Cờ để xem, không làm hỏng Kiểm toàn bộ.
- **Chạy tất cả chiêu** (`runAll`/`sweep`): phát lần lượt mọi timeline của bộ chiêu Kiếm tu (Lâm Thồn dùng chung từ 08/12) lấy từ Thư viện (`fxCatalog`), mỗi timeline đo suốt lần phát → bảng (ảnh chói nhất, ≥ 235 / ≥ 250 đỉnh, pool, draw, cờ, chú thích lưới/hạt/kiếm/làm nóng), dòng tóm tắt, **Chép bảng** markdown. Bản rút gọn (`quick`: mỗi hướng tu một timeline) là bước `fx` của Kiểm toàn bộ.
- **Lưu ý đại lượng**: khung Soi chiêu tự canh cho FX chiếm nhiều khung hơn camera game, nên % ở bảng Chạy tất cả chiêu KHÔNG cùng đại lượng với số #C80 (đo ở camera game). Số #C80 tái lập bằng bước 3c của `pnpm shots dienvo` (dưới).
- **Kiểm khớp #C80** (bước 3c, `--noc80 1` bỏ): dựng lại đúng điều kiện harness (trang `?idle=mock&play=action&path=kiem_tu&level=60&stage=ai_nk_1&tier=1&style=thuymac&seed=7&swordStyle=donghua`, 1280×720, bước tay 60 Hz, `loi_dinh_nhat_kiem` Kiếm Ý 5 lên điểm lệch 4 m ngang / 1 m về camera, mốc 0,2–0,7 s), đọc bằng `DvFxMeter` và bằng ảnh chụp trang; **hỏng** khi bộ đọc lệch ảnh chụp của chính khung đó quá ±0,1 (≥ 250) / ±0,8 (≥ 235) điểm % (kiểm dụng cụ đo); lệch số #C80 cũ chỉ **cảnh báo** (chỉnh FX sau này hợp lệ làm số đổi).

### Đòn quái ở mô-đun Chiêu

FX của địch trong game idle hiện chỉ là vạch báo `vfx.hazard` của sân khấu chơi tay (timeline `mon_warn*`/`mon_boom*` không còn được gọi). Mục **Đòn quái: vạch báo + vùng thật** dưới bàn thử dùng lại khối "Đánh" của mô-đun Quái khi Soi đang có quái/Ải Chủ, kèm **Đánh + đo** (đo chói như một lần phát); chưa soi quái thì nút **Soi Ải Chủ mẫu có đặc chiêu**.

## Mô-đun Nhân vật

### Clip nhiều model (ClipLab)

Soi một clip (`sel=clip:<tên>&owner=<hướng tu>`, `__dienvo.pick.clip(tên, owner)`) dựng hàng soi (`game/dienvo/clipLab.ts`, `ClipLab`, giữ trong `AnimBench.lab`): **Kiếm tu nam · Kiếm tu nữ · Lâm Thồn** đứng cách 1,2 m (khóa do `v4KeyOf` quyết: low-poly mặc định, `?chr=hi` bản thường), cùng chạy MỘT clip theo MỘT playhead.

- **Dựng**: `TripoV4Players` riêng (cùng đường nạp với người chơi), không qua `EntityManager`; nhân vật của trận ẩn. Mỗi khung gọi `update` của model như game (máy trạng thái + lớp sau mixer chạy nguyên), còn mixer bị ép qua cổng `labAnim` (action A/B `paused` ở đúng mốc, action khác tạm tắt; LOD0). Model không có clip đứng idle, track ghi "không có clip này" (từ 08/12 ba model có cùng danh sách clip nên chỉ gặp với clip lạ).
- **Transport**: playhead do phòng tập đẩy bằng dt (Dừng/Bước/tốc độ áp đúng cả ba); Lặp quấn trục; lúc Dừng playhead vẫn nhích một dt rất nhỏ (`LAB_PAUSE_SCALE`) vì `PropertyMixer.apply` của three chỉ ghi xương khi giá trị đổi — đứng yên hẳn thì lớp sau mixer cộng dồn lên tư thế khung trước.
- **Hiện 1 hay 3** (mục Clip nhiều model, `ClipPanel.tsx`): Cả 3 / từng model; trạng thái từng model.
- **Mốc** (`game/dienvo/clipMarks.ts`): **trúng** = `hitAt` của `tripoV4Clips.json` (sinh bởi `tools/asset-pipeline/src/chr-build.ts`); **chạm đất** = SUY từ độ cao xương bàn chân, lấy mẫu clip trần 30 Hz (vào vùng thấp ≤ min + 22 % biên độ sau khi đã nhấc > 45 %; biên độ < 6 % độ cao hông = không bước; clip lặp tính vòng kín). Trên Thanh thời gian: trúng = hạt kim đặc, chạm đất = vòng ngọc rỗng (chân trái viền chấm); bấm mốc = tua + Dừng.
- **Hòa hai clip**: Hòa sang clip B, Thời gian hòa (0–2 s), Bắt đầu hòa (mốc trên A); trọng số B tuyến tính, tua/Bước/ngược trên đoạn hòa đúng từng khung. **Phát ngược**: playhead tự đẩy `t −= dt`.
- Agent `__dienvo.anim`: `pickClip`, `models('all'|'m'|'f'|'lt')`, `blend({ clip, dur, at } | null)`, `seek(t)`, `reverse(bool)`, `marks()`, `seekMark('hit'|'foot', i?, model?)`, `lineup()`, `lab`, `tour`.
- Mọi clip soi được là clip Tripo trong thư viện của model (`ClipLab.clipsOf` = bảng clip của cổng `labAnim`); pose IK `pose_*` đã gỡ 07/12.

### Danh mục clip (07/12)

Mục cuối Thanh tra mô-đun Nhân vật (`ui/dienvo/inspect/ClipCatalog.tsx`, hiện cả khi chưa soi clip) và Thư viện Nhân vật liệt kê **MỌI clip** của Kiếm tu nam (24), Kiếm tu nữ (24), Lâm Thồn (16), số đếm ở bản low-poly mặc định (08/12: tên `<nhóm>_<tên>`, clip riêng và clip chung cùng vai gộp một tên, bỏ `idle`/`kt_idle`; `docs/handbook/chr-v4.md` mục "Tên clip"). Từ 07/12 mọi clip là clip Tripo (đã gỡ pose IK `pose_*` và bộ kt, `docs/handbook/chr-v4.md` mục "Chỉ clip Tripo"). Danh sách không viết tay: `game/dienvo/clipCatalog.ts` lấy đúng thư viện Tripo của model như `templateOf`. Test `clipCatalog.test.ts` đối chiếu với `templateOf` trên asset thật; Thanh tra dùng bảng clip thật của model đã nạp.

- **Nhóm**: Trạng thái nền · Đòn thường · Chiêu · Tuyệt chiêu · Phản ứng · Vào sân – Thắng (nhóm rỗng thì ẩn). Từ 08/12 nhóm đi theo tiền tố tên clip: `base_` Nền, `atk_` Đòn thường, `skill_` Chiêu, `ult_` Tuyệt chiêu, `react_`/`move_` Phản ứng, `cue_` Vào sân – Thắng (vai trò chỉ quyết nhóm cho tên lạ). Nhóm Chiêu có 5 clip riêng P1 `skill_*` của Kiếm tu, Lâm Thồn vẫn rỗng vì mọi chiêu mượn clip đòn.
- **Mỗi dòng**: tên (bấm = soi trên hàng soi), nguồn (clip Tripo / clip Tripo riêng model, theo cờ `own` của `tripoV4Clips.json`), độ dài, lặp hay một lần, cột Nam/Nữ/LT, và chỗ game dùng.
  - Cột Nam/Nữ/LT: gạch = không có, viền đứt = có nhưng game không phát.
  - Dòng mờ = game không phát trên model này.
  - Chiêu → clip theo bảng `SKILL_CLIP_BORROW` của `apps/client/src/game/character/skillClips.ts` (một bảng cho mọi model; từ 08/12 Lâm Thồn dùng đúng bộ chiêu Kiếm tu nên bảng không còn dòng mượn clip cho chiêu Tuyệt Thức); nhãn "(mượn tạm)" và `isBorrowed` gỡ 08/12.
- **Vai trò suy từ chính đường phát của sân khấu**, không ghi tay:
  - **Đòn thường**: FxMsg → `perform('phi_kiem*')` = `atk_1..3` nhịp 1 (mọi model).
  - **Chiêu / tuyệt chiêu / lướt**: `clipApi` → `playClip(castClipOf(...))` (Kiếm tu và Lâm Thồn; tuyệt chiêu mọi hướng tu = `ult_van_kiem`).
  - Các nguồn còn lại: `clipMapOf` (trạng thái nền), `idleClipFor` (vào sân, thắng, choáng, hất ngã, đứng dậy).
- Soi clip có `hitAt` (clip đòn/chiêu) thì nhân vật cầm kiếm trên tay (`holdSword`, `clipLab.ts`), như lúc ra chiêu trong game.
- **Phát lần lượt** (`game/dienvo/clipTour.ts`): soi lần lượt mọi clip của nhân vật đang chọn, mỗi clip chạy hết một lượt theo playhead của phòng tập (Dừng/tốc độ vẫn áp). Clip model không có thì bỏ qua sau 0,5 s. Hàng soi chỉ hiện model đó, xong trả về chế độ hiện cũ.
- Agent: `__dienvo.read.clips('m'|'f'|'lt')`, `__dienvo.run.clipTour('lt', { names? })`.
- Đã thấy khi dựng danh mục:
  - (Trước 08/12 `ult_co_chi`, `ult_old`, `cue_enter` của Lâm Thồn có trong thư viện nhưng sân khấu không phát; nay Lâm Thồn dùng bộ clip Kiếm tu, vào sân `cue_enter`, tuyệt chiêu `ult_van_kiem`.)
  - (Trước 08/12 thư viện nữ còn giữ clip chung cùng vai với clip riêng của nữ; nay clip riêng mang cùng tên nên thay hẳn.)
  - Ghi chú, ★/gần đây và lựa chọn đã lưu theo tên clip cũ được chuyển một lần sang tên mới khi mở trang (`game/dienvo/clipRename.ts`).

### Lớp xử lý và lớp vẽ kiểm tra

Sau mixer, mỗi khung nhân vật v4 (`SkinnedCharacter.update` → `TripoV4Player.update`) chạy chuỗi lớp chỉnh xương, theo đúng thứ tự (`game/character/animLayers.ts`, `ANIM_LAYER_IDS`): bám đất `ground` → khóa chân trụ `footPin` (#C66) → hạ hông `hipDrop` (#C78) → vặn ngực `twist` (#C60) → lò xo cổ/lưng `spring` (`overlap.ts`) → lớp thân `body` (lao người ở đòn thường, `ktBody.ts`) → độ đổ khi chạy `lean` (#C59/#C72) → chỉnh ngực `chest` (#C75).

- **Cổng** = nhóm núm `anim.layers` (mọi lớp `true`; ngoài phòng tập là hằng). Tắt lớp chỉ bỏ PHẦN ÁP lên xương; trạng thái bên trong vẫn chạy, nên bật lại ở cùng khung về đúng hình cũ. Áp cho nhân vật của trận (mọi sân) và cả ba model ClipLab. Đổi núm `anim.*` lúc Dừng thì khung kế chạy lại mixer + mọi lớp ở đúng mốc (`DvLayers.repose`).
- **Mục "Lớp xử lý"** (`LayersPanel.tsx`, `layers.css`): chọn nhân vật đọc (Tự chọn / từng model); mỗi lớp: công tắc, thanh trọng số động `w ∈ [0,1]` + giá trị `v` (cm, °, s; làm mới 100 ms; `labAnim().layers(out)`); bấm tên → mục Núm chỉ hiện núm của lớp đó (`game/dienvo/layerCtl.ts` `LAYER_KNOBS`: khóa chân/hạ hông → `anim.footPin`, lò xo → `anim.spring*`, lớp thân → `anim.ult` + `anim.lunge`, độ đổ → `anim.body`, chỉnh ngực → `anim.chest`; bám đất và vặn ngực chưa có núm); **Bật lại hết**. Khi soi clip có **Chạy tại chỗ** (`ClipLab.setDrive`: trạng thái chạy 4,5 m/s + vặn ngắm 0,5 rad) để các lớp chỉ chạy khi di chuyển có trọng số.
- **Lớp vẽ kiểm tra** (`game/dienvo/debugDraw.ts`, `DvDebugDraw`): xương (ngà), mũi tên hông (ngọc), ngực (kim), hướng ngắm (mực), lưỡi kiếm (bạc), vết chân trên sàn (16 vết gần nhất, ghi lúc chân khóa; nút Xóa), vòng điểm ghim (kim). Không đỏ/cam. MỘT `LineSegments` cấp sẵn 4096 đoạn, ghi tại chỗ mỗi khung, không thử độ sâu, vẽ sau cùng: tắt hết = 0 draw, bật = đúng 1 draw và được trừ khỏi số đo (`cost()`).
- Agent: `__dienvo.layers` (`list()`, `on/off(lớp)`, `allOn()`, `weights(ai?)`, `who`, `snapshot(ai?)`, `repose()`), `__dienvo.debugDraw` (`set(loại|'all', bật)`, `stats()`, `clearSteps()`), `__dienvo.anim.lab.setDrive(bool)`.

### Phòng di chuyển

Mục "Phòng di chuyển" (chỉ ở Chơi tay / Biển Quái, cần `ActionSim` cục bộ). Lái nhân vật bằng kịch bản như người chơi bấm phím rồi đo dáng đi mỗi khung. Thay harness `drive.mjs`, `stance.mjs`, `reach.mjs`, `lean.mjs`, `cast60.mjs`, `sheet.py`.

- **Kịch bản** (`game/dienvo/locomotion.ts`, `LOCO_SCRIPTS`, đúng thứ tự/thời lượng của `drive.mjs` #C78): `straight`, `turn180`, `circle` (8 hướng), `zigzag`, `fight` (quái thật), `castAim`/`castAimD`/`castAimWD` (chém khi chạy tới/ngang/chéo, hình nộm cách 3,5 m), `kiteD`/`kiteSD`/`kiteW`/`kiteWD`, `castRing`. Chơi tay 13 kịch bản, Biển Quái 9 (bỏ `castAim*`, `castRing`).
- **Lái không sửa mô phỏng**: ý định đi qua cần ảo `actionStore.setStick` (cùng `keysIntent` của bàn phím), chiêu qua `pressSlot`; móc `DvAction.drive` giữ máu đầy, kéo về giữa sân, giấu quái hoặc giữ một quái làm hình nộm. Cue `cast` vào qua `ActionStage.devCues`.
- **Xác định**: mỗi kịch bản dựng lại trận cùng hạt giống, thay tạm `Math.random` bằng PRNG có hạt giống, chờ 2,5 s rồi mỗi khung chạy đúng 1/60 s bằng `Transport.step`; hai lần chạy trùng tới 4–5 chữ số. `runAll({ harness: true })` nối tiếp các kịch bản như `drive.mjs` để đối chiếu nhật ký polish cũ.
- **Số đo** (`game/dienvo/gait.ts`, hàm thuần chép đúng định nghĩa harness; đọc qua `labAnim().gait(out)` vào `GaitLog` dạng cột cấp một lần): trôi chân đứng R | L + tỉ lệ đứng (`stance.mjs`); số khung duỗi hết tầm + hạ hông tb/p95/max cm (`reach.mjs`); nhún chậu khi chạy thẳng; độ đổ tới/lùi + giật đổ p99/max (`lean.mjs`); |ngực − mục tiêu| và |lưỡi kiếm − mục tiêu| ở khung chém (`cast60.mjs`; phòng tập tính mọi chiêu có `hitAt`, harness cũ chỉ tính đòn thường).
- **Kết quả**: bảng A | B (**Chép bảng** markdown), năm kênh `loco.*` vào bộ đo, dải đồ thị dưới ô sân (trượt chân mm, độ đổ °; A mực, B ngọc). **A/B** chạy cùng kịch bản với khe A rồi khe B của Bộ chỉnh, xong trả núm về cũ.
- **Khung nhỏ nhìn bên hông** (`game/dienvo/sideView.ts`): camera trực giao vuông góc hướng nhân vật, chỉ lớp 5 (nhân vật + thước sàn 0,5 m cố định theo thế giới), vẽ vào RenderTarget rồi quad ở góc trên phải ô sân, SAU khi số đo đã chốt (`Game.devPostRender`) nên không vào số đo game (chi phí ở `__dienvo.side.stats()`). **Tờ ảnh bên hông** (`loco.sheet` / `shot.side`): chép khung nhỏ mỗi `every` khung vào lưới ô có số khung → PNG data URL.
- **Soát cộng dồn** (`loco.stillCheck()`): đọc vùng đệm đôi của từng `PropertyMixer` để biết kênh nào mixer bỏ ghi, đo trôi dần của xương qua các chuỗi bỏ ghi trong chơi thật (đứng 10 s, 5 chiêu tại chỗ, chạy, chém khi chạy). Kết quả 05/12 cả ba model: **không cộng dồn** (trôi dần 0); hiện tượng chỉ có ở Soi (đã xử lý bằng `LAB_PAUSE_SCALE`).
- Agent `__dienvo.loco`: `run(id)`, `runAll({ ids?, harness? })`, `ab(id|'all')`, `a`/`b` (`digest`, `summary`, `per`, `series`), `digestOf(ids)`, `markdown()`, `pip(on)`, `sheet(id, o)`, `stillCheck()`, `scripts()`; `__dienvo.side` (`set(on)`, `stats()`).

## Mô-đun Quái

### Soi quái

Soi một quái (`monster`, id trong `monsters.json`) hoặc Ải Chủ (`boss`, id `ac_*`): hàng soi một model (`game/dienvo/monLab.ts`, `MonBench`; dùng lại `ClipLab<'mon'>`) dựng từ skin CỦA GAME (`EntityManager.monsterSkinProbe`) hoặc `MonsterModel` khối khi chưa có GLB (05/12: cả 94 loại đều có skin có xương). Model, bảng tên, thanh máu của trận ẩn (`Entities.monSwap`, `body[data-dv-soi='foe']`). Quái đứng trên bệ đá đúng chỗ quái của trận (quái bay giữ `hover`), cạnh bóng người trong suốt 1,75 m (`GHOST_OPACITY` 0,58) và thước dọc chia mét cao tới đỉnh THẬT của model.

- **Số đo** (`measureView`): hộp bao THẬT sau scale, duyệt đỉnh mọi lưới đang hiện (`getVertexPosition` áp xương như GPU) ở tư thế đang hiện: đỉnh so với đất, cao thân, rộng × sâu, bán kính dấu chân, bán kính thân của game (`bodyRadiusOf`, chỉ đọc). **Đo lại** = đo tư thế hiện tại (dừng ở khung đòn vươn cao nhất rồi đo).
- **Danh sách clip**: clip THẬT của model, sắp idle → di chuyển → đòn → niệm → trúng → chết; mỗi hàng: tên, vai trong `ClipMap`, ▶, ⟳ (lặp), độ dài, ◆ khi có mốc trúng; "Thiếu clip chuẩn" khi `idle`/`attack`/`hit`/`death` không có. Dưới là phần chung với clip nhân vật (`LabControls.tsx`: Xuôi/Ngược, Hòa sang, mốc). Mốc trúng = `moves` của `monsterSkins.ts` (qua `movesOf`) + `strike` của đòn thường (`STRIKE_IMPACT`).
- **Khung camera game**: như [Phòng camera](#phòng-camera) với tâm khung là quái; thử khung (`frameFit`) chiếu ≤ 4096 đỉnh mẫu của tư thế đã đo (không dùng 8 góc hộp bao: quái có đuôi dài bị báo tràn oan) qua camera game thật; tràn thì viền đặc + cờ "TRÀN KHUNG" (không tô đỏ). Tâm khung đặt vào quái là trường hợp TỐT nhất; Ải Chủ/tinh anh cao đã áp khung boss.

### Đòn, vạch báo, vùng sát thương

Nút **Đánh** (`game/dienvo/monStrike.ts`, mô phỏng ở `monAttack.ts`): chọn Đòn thường / Đặc chiêu, quái tung đòn lên hình nộm gỗ trên `ActionSim` THẬT chạy CỤC BỘ (kế hoạch một quái `atkPlan`, bia đứng yên giữ máu đầy, ép đòn sẵn sàng; luật không đổi). Hình nộm đứng chếch `STRIKE_SIDE` (0,75 rad) khỏi trục camera; camera tự đóng khung quái + hình nộm + vùng.

- **Vạch báo** = đúng `vfx.hazard` của sân khấu chơi tay (đỏ/cam của địch, thời gian theo `foeMoveDelay`). Trong game chỉ đặc chiêu có vạch.
- **Vùng sát thương THẬT** dò bằng chính mô phỏng (`probeZone`: đặt bia ở khoảng cách/góc khác nhau, chia đôi bán kính tới ~5 mm, 8 hướng), vẽ viền nét đứt ngà (`DashZone`, 1 draw) đè lên vạch báo.
- **Ba mốc** (giây sau cue): (a) khung trúng của clip như sân khấu chơi tay hẹn (`gameClipPlan`: Ải Chủ/tinh anh `bossMove` qua `moveTiming`, quái thường `attack()`), (b) khung sát thương của sim (cue `hit`), (c) vạch báo kín. Lệch a − b, c − b; quá `HIT_SKEW_MS` (50 ms) tô kim đậm. Thanh thời gian có hàng clip / mô phỏng / vạch báo / lệch; đánh xong kéo playhead tua động tác.
- Số đo 05/12: đòn thường mọi quái sát thương sau 9 bước = 0,3 s (`BOSS_SWING_SEC`), đặc chiêu 0,8 s (`ACTION_TELE_SEC`, vạch kín trùng khung sát thương); vùng đòn thường r 2,65 / 3,10 / 4,25 m (thường / tinh anh / đầu lĩnh, tính cho tâm bia), đặc chiêu r 2,83 / 3,43 / 4,73 m (= `TELE_R` 2,6 / 3,2 / 4,5 m + bán kính thân người, nên viền nét đứt nằm ngoài vạch đỏ). Mốc lệch: `Zombie_Scratch` +170 ms, `mon_tt_phan_than` +150 ms.

### Cảm giác trúng đòn, bầy Biển Quái

- **Cảm giác trúng đòn** (`monFeel.ts`): đích Quái / Hình nộm; Khựng · Rung · Đẩy lùi · Tan mực · Cả bộ; giá trị khựng, hệ số giật lùi, đòn nặng, chí mạng. Đi đúng lớp `HitReact` (`game/combat/hitreact.ts`); núm `mon.hitReact`, `mon.minion`. KHÔNG có núm cho khựng thật / sát thương của sim.
- **Bầy Biển Quái** (`monHorde.ts`): Sinh bầy 150 / 300 / Tắt = bầy của CHÍNH quái đang soi (`DvCrowd`, dựng bằng `crowdKit` dùng chung với sân khấu Biển Quái); **Đo G1 (3 s)**: kênh `cpu` + `crowd` qua bộ đo; G1 = số quái ≥ 300, draw p95 < 150, CPU p95 < 8 ms (ô ≤ 700 px: 150 con, < 12 ms). Số nhanh của bầy giả; cổng thật vẫn là `pnpm shots horde --mode sim`. **Mở Biển Quái thật** tải trang sang sân Biển Quái.

### Chạy tất cả quái

`game/dienvo/monSweep.ts` + `monApi.ts`: Soi lần lượt MỌI quái (94) rồi MỌI Ải Chủ (46); mỗi mục chờ model hiện + đo (≤ 20 s), tung từng đòn trên mô phỏng cục bộ (`sweepAttack`, không vẽ, ~1–2 ms), ghi: tải được, có xương/khối, lỗi console mới (`errMark`/`errSince`), đỉnh/cao/bán kính, lọt khung từng camera, số clip, clip thiếu, sát thương / khung trúng / lệch. Quái mồi không ra đòn (`mon_kinh_anh_gia`, `mon_kim_da_bong`, `mon_kd_bong_mac_ca`) ghi "không ra đòn".

- **Cờ** (`flagRows`): **thiếu clip** chuẩn, **cỡ lạ** (đỉnh ngoài [median ÷ 2, median × 2] của nhóm cùng hạng thân ≥ 3 mục; vd. `boss_huyet_lang_vuong` 2,2 m so với median đầu lĩnh 5,0 m, `mon_van_hac` 4,5 m so với 1,8 m), **lệch > 50 ms** (05/12: `mon_tan_chung`, `mon_kd_trien_bo_cham_ba`, `mon_sa_no` +170 ms, `mon_tt_phan_than` +150 ms), danh sách tràn khung Biển Quái / Chơi tay. Thanh tra hiện tiến độ + Dừng, tóm tắt, bảng ngắn; **Chép bảng** markdown đầy đủ.
- Agent `__dienvo.mon`: `pick(id, kind?)`, `state()`, `clips()`, `play(clip?)`, `seek(t)`, `blend(b)`, `marks()`, `frame(on?, cam?)`, `measure()`, `sweep({ sample?, ids?, timeout? })`, `stop()`, `rows`, `summary()`, `markdown()`, `strike()`, `attack(kind?)`, `hitfeel(target?, part?, opts?)`, `horde(n?, { measure?, mon? })`, `hordeCtl`.

## Mô-đun Vật phẩm

Không có sân 3D lớn, không có Thanh thời gian: ô sân là tấm giấy (`apps/client/src/ui/dienvo/items/ItemsPanel.tsx`, `items.css`, chuỗi `dienvo.items.*`). Logic thuần `apps/client/src/game/dienvo/items.ts` + `itemLab.ts`. CHỈ gọi công thức thật ở client, không gửi server, không ghi gì; điều khiển là trạng thái xem (`ItemBench`, `LabBench`), KHÔNG phải núm (không chấm "đã đổi", không hoàn tác, mục Núm ẩn).

- **Lưới icon**: 72 Đồ Phổ (8 ô × 9 cảnh giới, `IDLE_BLUEPRINTS`) × 6 phẩm = 432 ô, mỗi ô là `GearIcon` THẬT của UI idle; lọc theo ô/phẩm, ba cỡ dùng thật (34 / 40 / 48 px), nền sáng/tối. Đánh dấu icon (`contentIconStatus` + `onContentIcons` của `ContentIcon.tsx`): có tranh · rơi về ấn (viền đứt kim) · thiếu (viền đứt mực + ✕) · đang tải; đầu tấm đếm tổng (`data-total/ok/seal/missing`; hiện đủ 72/72, test khóa).
- **Bấm ô** = chọn món (`pickItem`) + đặt phẩm cho thẻ; chọn ở Thư viện thì lưới/thẻ theo (`ItemBench.follow`).
- **Thẻ món đồ**: `ItemCard` THẬT của tab Trang bị trong tờ khí cụ `.cu-kc`; dưới thẻ: id Đồ Phổ · id icon (`gearIconId`, báo "icon lệch mẫu"), bảng chỉ số chỉ đọc (`itemPoints`), **bậc bộ** từ `sets.json` (`tiers[].n`, vd. Hàn Giao Lân 2/3) bật theo `setStatuses`.
- **Thanh tra** (`ItemsInspector.tsx`): Mẫu · Phẩm (q0–q5 hoặc "Rèn theo hạt giống") · Khí giai · Cấp Đồ Phổ · Hạt giống · Bộ · Số món; phẩm rút được (`pickForgeQuality` + `makeRng`) và bảng tỉ lệ rèn (`forgeQualityOdds`).
- **Mặc thử** (`TryOnPanel.tsx`): nhân vật mẫu = build tham chiếu của `pnpm idle:balance` (`refBuild`, mặc định q2 +0 Đồ Phổ cấp 1); món đang xem thay vào đúng ô → bảng trước / sau / chênh (Công kích, Phòng thủ, Sinh lực, Linh lực, Chí mạng, Sát thương chí mạng, Giảm hồi chiêu, Tăng sát thương) và **DPS · EHP · Lực chiến** (`lcOf`). Số tham chiếu khóa trong test (`ITEM_CHECK_REF`: Kiếm tu cấp 24 q2 +0 bp1 LC 13439 · DPS 1468 · EHP 19688; Lâm Thồn cấp 36 q3 +2 bp2 77706 · 6204 · 155721) — đổi công thức/dữ liệu cân bằng thì chạy lại lệnh ghi trong test và cập nhật.
- **So DPS**: hai trận Hình nộm 30 s (`simulateBattle` cục bộ) trước/sau, cùng hạt giống, bù nhìn chuẩn của `dpsRef` (HP 0 = vô tận: hạt 1 trùng DPS của `idle:balance`).
- **Luyện Bảo mô phỏng** (`ItemsLab.tsx`): rèn N = 100 / 1000 / 10000 lần với hạt giống → bảng theo phẩm (rèn được vs lý thuyết, lần đầu ra ≥ q, số lần / chi phí `forgeCost` trung bình cho một món ≥ q, thời gian lò `forgeSeconds`). Idle không có bước cường hóa riêng.
- **Ô xem trước 3D + Bấm thử rơi** (góc dưới trái): cửa sổ nhìn xuống canvas (`ctx.view.attach`), nút phát `Vfx.lootDrop` theo bậc phẩm. **Tắt ô xem trước** → `Game.devHoldRender = true` (frameLoop bỏ `post.render()`, draw về 0); rời mô-đun/F3/gỡ bảng thì vẽ lại (`holdRender`).

## Mô-đun Kiểm: Kiểm toàn bộ và bộ hồi quy

### Kiểm toàn bộ

Nút **Kiểm toàn bộ** (đầu Thanh tra mô-đun Trận, icon Chạy ở thanh trên, mục **Kiểm hàng loạt** của mô-đun Kiểm, `__dienvo.run.check()`): chạy ngay trong trình duyệt (`game/dienvo/check.ts`, `checkSteps`); mỗi bước ghi lỗi console/trang mới (`game/dienvo/errlog.ts` bọc `console.error` + `error`/`unhandledrejection`, chỉ phòng tập), draw/tam giác > 0, lỗi dựng trận, đúng đấu trường, mục thật sự hiện. Xong hiện "n/N bước qua · k lỗi console" + bước hỏng; kết quả ở `window.__dienvoCheck` (`__dienvo.read.check()`). Đổi sang Chơi tay phải tải lại trang: tiến độ giữ ở `sessionStorage` và tự chạy tiếp khi vỏ gắn lại (`useCheckResume`).

Trình tự cả bộ (39 bước, 06/12):

1. Soi mỗi loại: nhân vật, clip, chiêu, quái, Ải Chủ, món đồ.
2. `time`: Dừng → Bước 1 → đồng hồ tăng đúng 1/60 s ± 0,002.
3. `anim`: Soi `atk_1` (`CHECK_CLIP`), ba model nạp, tua tới mốc trúng đầu (0,233 s; Lâm Thồn 0,267 s) → mọi model đúng mốc ± 1/30 s.
4. `layers`: Soi `base_run` một model, Chạy tại chỗ, Dừng; mỗi lớp đang áp: tắt → một xương dời ≥ 2 mm, bật lại → về trong 0,5 mm (+ độ trôi lúc Dừng); cần ≥ 3 lớp đang áp; lớp vẽ có nét.
5. `mon`: mẫu `sweepSample` (quái thường, tinh anh, đầu lĩnh đầu tiên + Ải Chủ đầu/cuối) tải được, đo được chiều cao, đo được đòn thường, 0 lỗi console.
6. Sáu đấu trường phát lại (Hình nộm, Thí Luyện, Quái, Ải Chủ, Tháp, Luận Đạo), rồi tám mục của mô-đun Trận (mở như người dùng).
7. Thư viện Chiêu / Nhân vật / Quái / Vật phẩm: chọn mục đầu → lựa chọn đúng mô-đun, viền chọn, sân sang Soi (Vật phẩm: tấm + thẻ đúng món).
8. `insp`: đổi núm số đầu (nhóm `cam.*`) qua `editKnob` → chấm kim → hoàn tác về giá trị cũ; bộ đo 1 s có mẫu (`apps/client/src/ui/dienvo/inspect/selfCheck.ts`).
9. `ab`: Lưu vào A → đặt lại → Lưu vào B → phím `\` ba lần đúng giá trị từng khe → bản vá có dòng → URL kịch bản đọc lại đúng; trả mọi thứ về cũ.
10. `fx`: Chạy tất cả chiêu (rút gọn/đủ): mọi timeline phát được, đọc được điểm ảnh, 0 lỗi console.
11. `fxedit` (`fxEditCheck.ts`): chọn sự kiện `mesh` có `alpha` → đổi cường độ → dữ liệu đổi → lặp đoạn → Ctrl+Z thật về gốc → lưu thử trả `unchanged` (Ctrl+Z hỏng thì bỏ lưu thử, không bao giờ ghi giá trị đã sửa).
12. `item` (`itemCheck`): Mặc thử khớp `idle:balance`, So DPS hạt 1 = DPS tham chiếu, Luyện Bảo hai lượt cùng hạt trùng nhau.
13. Chơi tay (tải lại trang) → `loco` (chạy thẳng đủ khung, có bước mô phỏng, trôi chân/nhún chậu là số) → mục Chơi tay, Thời gian/Camera, HUD, Nhật ký trận ở Chơi tay.

- **Nhóm hàng loạt** (`BATCH_GROUPS`/`GROUP_STEPS`): **Chiêu** (`fx` + `fxedit`), **Quái** (`mon`), **Clip** (`anim` + `layers`), **Phòng di chuyển** (`loco`), **Vật phẩm** (`item`); mỗi nhóm **đạt / cảnh báo / hỏng / chưa chạy**. Cảnh báo = mã + số mục (`glare:2`, i18n `dienvo.check.warn_*`): cờ của Chạy tất cả chiêu, cờ của Chạy tất cả quái + số mục tràn khung, kịch bản phòng di chuyển không ra số. Cờ không làm hỏng bước.
- **Bản ngắn (mặc định) / Bản đủ** (ô "Bản đủ", `CheckRun.full`, giữ qua lần tải lại): đủ = Chạy tất cả chiêu + tất cả quái, clip `base_run` có ≥ 2 mốc chạm đất ở cả ba model (`labFeetCheck`), cả bộ kịch bản di chuyển (`locoAllCheck`), Mặc thử hai build + Luyện Bảo 10000 lần.
- **Chạy hàng loạt** (`scope: 'batch'`, mục Kiểm hàng loạt `BatchPanel.tsx`): Vật phẩm → clip → lớp → quái → chiêu → Sự kiện FX → Chơi tay → phòng di chuyển. `__dienvoCheck.summary` có `warned`, `groups[]`, `full`, `scope`.
- Kiểm toàn bộ trong trình duyệt KHÔNG kiểm khung đen (đọc điểm ảnh ngoài lượt vẽ không ổn định): dùng `pnpm shots dienvo`.

### `pnpm shots dienvo`

`pnpm shots dienvo --out <thư mục> [--renderer webgl2] [--style thuymac|goc] [--level 20] [--nocheck 1] [--nofx 1] [--noloco 1] [--noc80 1]` (`tools/perf/src/scenarios/dienvo.ts`; không ghi tên kịch bản cũng chạy kịch bản này). Tự chạy `pnpm dev` với DB tạm trên `PORT`/`CLIENT_PORT` (mặc định 2675/5175; đặt cặp riêng khi có worktree khác), mở `/dienvo?field=soi&mute=1` (`dienvoUrl` của `tools/perf/src/lib/browser.ts`) ở 1280×720 (Chrome `--mute-audio`), rồi đi qua — mỗi bước một ảnh `<renderer>-<bước>.png`, đo khung đen bằng ảnh thật (`tools/perf/src/lib/blackcheck.ts`), gom lỗi console theo bước:

- vỏ (6 mô-đun, phím 1/2/3; `-shell.png`), Soi mỗi loại (`-soi-<loại>.png`), Thanh thời gian (`-time.png`), Thư viện (`-lib.png`), Thanh tra + hoàn tác + bộ đo (`-insp.png`), sổ núm thật (`anim.footPin/liftOn` đổi theo trong module game; `-tune.png`), bộ chỉnh A/B + URL + JSON sống + cổng `/__dienvo/json` từ chối `..`/`%2e%2e`/ngoài `data/`/`monsters.json`/Origin lạ (`-ab.png`, `-live.png`);
- bàn thử FX (bỏ bằng `--nofx 1`): bia 3/30, ba timeline dừng đúng mốc trúng (`-fx-hit-<id>.png` + % chói), Chạy tất cả chiêu bản đủ (`-fx-sweep.md`, `-fxthumb/<timeline>.jpg`), Sự kiện FX (ảnh A/A'/B lệch hơn 3× nhiễu, Ctrl+Z, Xem trước đoạn, lưu thật một dòng rồi trả file y từng byte — kể cả khi bị ngắt), Đo một lần phát, đòn quái ở mô-đun Chiêu, kiểm khớp #C80 (bước 3c, `--noc80 1`);
- ClipLab (0d: mốc trúng 0,7 s, clip `base_run` ≥ 2 mốc chạm đất; `-anim3.png`, `-anim-run.png`), Lớp xử lý (0d′: `-layers.png`, `-layers-off-<lớp>.png`, lớp vẽ đúng 1 draw; `-draw.png`);
- mô-đun Quái (0e: Chạy tất cả quái 140 mục → `-mon-sweep.json` + bảng; ba boss cao nhất `-mon-<id>.png`; đòn thường + đặc chiêu `-mon-attack-<đòn>(-mid).png`; cảm giác trúng `-mon-feel.png`; bầy 300 + G1 `-mon-horde.png`);
- Vật phẩm (`items`: 72 icon / 432 ô, ba cỡ, thẻ, bộ; `items-lab`: Mặc thử/So DPS/Luyện Bảo/Bấm thử rơi/dừng vẽ, không lời gọi mạng mới; `-items.png`, `-items-lab.png`, `-items-hold.png`);
- phòng di chuyển (3b, bỏ bằng `--noloco 1`: cả bộ `-loco.md`, `-loco-strip.png`, `-loco-pip.png`, `-loco-sheet.png`);
- bước `api` (chuỗi pick → knob → run → read → shot không qua UI, tua nhật ký, khung boss; `-api-shot.png`); mọi đấu trường + mục; cuối cùng nút Kiểm toàn bộ (bỏ bằng `--nocheck 1`; `-check.png`).

Ghi `report.json` + `report.md`; thoát khác 0 khi có lỗi console, khung đen hoặc bước Kiểm toàn bộ hỏng. Lần chạy đủ mất vài phút mỗi renderer.

### Bộ hồi quy `--suite`

`pnpm shots dienvo --suite --out <thư mục> [--renderer webgl2] [--full] [--baseline <file>] [--allow-regress] [--update-baseline] [--note <chữ>]`: chạy đúng kịch bản trên (`--full` bấm ô Bản đủ trước), thêm đo draw/CPU **sân khấu chơi tay** đúng cách `shots idlestage --mode action` (Kiếm tu cấp 8 Ải 1 Tầng 1, preset high, Thủy Mặc, tự lái; 20 s, `--full` 40 s), rồi gom **mốc** (`DvBaseline`, `tools/perf/src/lib/dvBaseline.ts`):

- chiêu (`owner:timeline` → ≥ 235 / ≥ 250 đỉnh, draw đỉnh + mốc, pool ô/job/bỏ), #C80 (bộ đọc của phòng tập), quái (`kind:id` → lệch khung trúng lớn nhất, cờ) + danh sách tràn khung Biển Quái / Chơi tay, phòng di chuyển (kịch bản → trôi chân max R/L, độ đổ max tới/lùi, ngực − mục tiêu khi chém chạy), sân khấu chơi tay (draw p95/max, CPU tb/p95).
- **Mốc nằm NGOÀI repo**: `--baseline <file>`, không thì `DV_BASELINE_DIR/<renderer>.json`, mặc định `D:\claude-tmp\dv2-baseline\<renderer>.json` (Windows; máy khác: thư mục tạm của hệ). Chưa có mốc thì ghi mốc đầu; có thì so (`compareBaseline`) và ghi `<out>/<renderer>-baseline.md` + mục "Bộ hồi quy" đầu `report.md` (kèm bảng trạng thái nhóm); số lần này luôn ở `<out>/<renderer>-baseline-run.json`; `--update-baseline` ghi đè mốc.
- **Thoát khác 0** khi lỗi console, khung đen, bước hỏng **hoặc chỉ số lùi**; `--allow-regress` chỉ cảnh báo phần lùi. `--suite` tự đặt `SHOT_GOTO_MS=180000` nếu chưa có (`openGame` và các `goto` đọc `SHOT_GOTO_MS` qua `gotoMs()` ở `tools/perf/src/lib/env.ts`; không đặt = 30 s).
- **Ngưỡng lùi** (`REGRESS_TOL`, "hiện tại − mốc >"; cao hơn = tệ hơn): chói ≥ 250 +0,3 điểm % + 40 % giá trị mốc, ≥ 235 +3 điểm % + 20 % giá trị mốc; draw đỉnh chiêu +6; pool bỏ ô +0; #C80 ≥ 250 +0,15 / ≥ 235 +1 điểm %; lệch khung trúng +25 ms; cờ quái mới; mục tràn khung mới; trôi chân +0,03; độ đổ +1,5°; ngực +3°; sân khấu draw p95 +10, CPU p95 +2,5 ms. Tốt lên quá ngưỡng ghi "tốt lên"; mục chỉ có một bên ghi "mới"/"mất"; khác renderer / bản ngắn-đủ thì ghi chú. Hiệu chỉnh từ sáu lượt WebGPU liền nhau (05–06/12): chiêu chói nhiều dao động lớn giữa các lượt (Vạn Kiếm Quy Tông ≥ 250 19,9–26,5 %), draw ±2, quái và phòng di chuyển tất định; so chéo 36 cặp lượt: 0 lùi giả.

## API agent `__dienvo`

Mặt API có kiểu cho agent/Playwright (`apps/client/src/game/dienvo/api.ts`, kiểu ở `apps/client/src/game/dienvo/apiTypes.ts`, test `api.test.ts`). `__dienvo.version` = `1.1.0` (07/12 thêm `read.clips`, `run.clipTour`) (semver: đổi tên/bỏ lệnh tăng số chính, thêm lệnh tăng số phụ); `__dienvo.help(lọc?)` in vào log `dienvo` và trả bảng lệnh (`HELP`; ⧗ = trả Promise). Năm nhóm chuẩn gắn thẳng lên `__dienvo` (cũng ở `__dienvo.api`): `pick`, `knob`, `run`, `read`, `shot`, thêm `camRoom`, `events`. Không gửi gì lên server. Playwright: `await page.evaluate(() => window.__dienvo.pick.skill('skl_kiem_khi_tram'))`; kiểu cho script: `import type { DvApi } from '…/apiTypes'`.

**Quy ước lỗi**: lệnh bất đồng bộ trả Promise; mọi lỗi là `DvApiError` có `code`, `cmd` (lệnh gây lỗi) và lời bắt đầu bằng `[__dienvo.<lệnh>]`; không trả null im lặng thay cho lỗi.

| `code` | Khi nào |
| --- | --- |
| `unavailable` | không có ở sân khấu / chế độ này (Phòng di chuyển ngoài Chơi tay, sổ núm khi tắt phòng tập, đòn quái khi chưa soi quái) |
| `not_found` | không có đối tượng / nhóm / núm / bộ chỉnh / khe đó |
| `bad_arg` | tham số sai kiểu / ngoài miền (khe không phải A/B, `run.probe` ms ngoài (0, 60000]) |
| `busy` | đang chạy việc khác cùng loại |
| `timeout` | chờ quá hạn (Soi dựng, đo khung) |
| `failed` | việc chạy nhưng hỏng (lời gốc trong `message`) |

**Bảng lệnh** (khớp `HELP` của `api.ts`; cột cuối = tên cũ còn chạy):

| Lệnh | Việc | Tên cũ |
| --- | --- | --- |
| `pick.select(kind, id, owner?, { wait?, timeoutMs? })` ⧗ | chọn như bấm Thư viện, chờ Soi dựng xong; trả `{ sel, field, module, reload }` (`reload` = trang sẽ tải lại) | `select` |
| `pick.skill(id, owner?)` ⧗ | soi chiêu (owner `kiem_tu` mặc định / `lam_thon` = ra chiêu trên model Lâm Thồn) | |
| `pick.char(path)` · `pick.clip(name, owner?)` ⧗ | soi nhân vật · clip ba model | `anim.pickClip` |
| `pick.monster(id)` · `pick.boss(id)` ⧗ | soi quái (`monsters.json`) · Ải Chủ (`ac_*`) | `mon.pick` |
| `pick.item(id)` · `pick.scene(id)` ⧗ | chọn món đồ (Đồ Phổ `dp_*`, `q0`–`q5`, bộ) · áp cảnh (`dummy`, `trial`, `monster`, `boss`, `tower`, `pvp`, `action`, `horde`, Ải) | |
| `pick.field(soi\|replay\|action\|horde)` ⧗ | đổi chế độ sân (`'reload'` = trang tải lại) | `field.set` |
| `pick.module(battle\|skill\|char\|monster\|item\|check)` | đổi mô-đun | `shell.setMod` |
| `pick.current()` · `pick.list(kind?, q?, max?)` | lựa chọn + chế độ sân + mô-đun · mục Thư viện | `selection`, `lib` |
| `knob.groups(prefix?)` · `knob.list(group)` · `knob.get(group, key)` | nhóm sổ núm · bảng núm (giá trị, gốc, min/max, đã đổi) · đọc một núm | `tune.groups/list/get` |
| `knob.set(group, key, v)` · `knob.setMany({ nhóm: { khóa: v } })` | đặt (kẹp min/max), trả giá trị SAU kẹp; không ghi hoàn tác | `tune.set` |
| `knob.reset(group?, key?)` · `knob.dirty()` | về gốc (không đối số = mọi nhóm) · mọi núm lệch gốc | `tune.reset/resetAll/dirty` |
| `knob.preset.save(name)` · `apply(name)` ⧗ · `list()` | bộ chỉnh có tên | `presets.save/apply` |
| `knob.preset.capture(A\|B)` · `use(A\|B)` ⧗ · `toggle()` ⧗ | khe A/B | `presets.capture/use/toggle` |
| `knob.preset.patch()` · `url()` · `snapshot()` | bản vá hằng số · URL kịch bản · ảnh chụp núm | `presets.patchText` |
| `run.loco(id)` · `run.locoAll({ ids?, harness? })` · `run.locoAb(id?)` ⧗ | Phòng di chuyển (Chơi tay / Biển Quái); `locoAb` mặc định `'all'` | `loco.run/runAll/ab` |
| `run.skills({ quick?, ids? })` · `run.skill(id?)` ⧗ | Chạy tất cả chiêu · đo một lần phát timeline (mặc định timeline đang mở; cần `pick.skill` + Phát FX) | `fx.sweep`, `fx.measure` |
| `run.monsters({ sample?, ids? })` · `run.monAttack(basic\|special)` · `run.horde(n?, { measure? })` ⧗ | Chạy tất cả quái · quái đang soi tung đòn (ba mốc, vùng) · bầy + G1 | `mon.sweep/attack/horde` |
| `run.probe(ms?)` · `run.restart()` · `run.check()` ⧗ | bộ đo (lần chạy thành B) · phát lại · bắt đầu Kiểm toàn bộ (tải lại trang giữa chừng) | `probe.run`, `time.restart` |
| `run.clipTour(m\|f\|lt?, { names? })` ⧗ | Phát lần lượt mọi clip (hoặc `names`) của một nhân vật trên hàng soi (Soi), trả `[{ name, played, sec }]` | `anim.tour` |
| `read.state()` · `read.meters()` · `read.probe()` | trạng thái gộp (sân, mô-đun, lựa chọn, trận, Transport) · số đo chân · tb/p95/max A\|B | `meters()`, `probe.summary` |
| `read.markdown(probe\|loco\|monsters\|skills)` · `read.last()` | bảng markdown lần gần nhất · kết quả gần nhất mọi việc | |
| `read.mon()` · `read.check()` | quái đang soi · Kiểm toàn bộ gần nhất | `mon.state`, `window.__dienvoCheck` |
| `read.clips(m\|f\|lt?)` | danh mục clip của nhân vật: `{ model, owner, live, clips: [{ name, cat, src, of?, dur, loop, uses, fallbackOnly, unused }] }` | |
| `shot.cell({ scale?, type?, quality? })` · `shot.full(o?)` · `shot.blob(o?)` ⧗ | ảnh ô sân / cả canvas → `{ dataUrl, w, h }` (chép ngay sau lượt vẽ ở `devPostRender`, `shot.ts`) · Blob | |
| `shot.side(id?, o?)` ⧗ | tờ ảnh bên hông của kịch bản (PNG data URL) | `loco.sheet` |
| `camRoom.state()` · `camRoom.frame(on, action\|horde\|replay?)` · `camRoom.ahead(m)` | phòng camera: camera, số gốc, tràn khung · bật khung camera game trên Soi · quái lệch xa tâm m mét | `mon.frame` |
| `camRoom.previewBoss({ id?, cam?, ahead? })` · `camRoom.fit(timeoutMs?)` ⧗ | soi Ải Chủ + khung boss, chờ đo · chờ đo khung xong | |
| `events.list({ groups?, q?, max? })` · `events.seek(i \| { t })` ⧗ · `events.source()` · `now()` · `clear()` | nhật ký trận (nhóm `cast\|hit\|death\|wave\|other`) · tua tới dòng/giây rồi Dừng | |

**Nhánh cũ** (`tune`, `anim`, `layers`, `debugDraw`, `fx`, `fxEdit`, `fxMeter`, `mon`, `loco`, `side`, `presets`, `probe`, `liveJson`, `knobs`, `undo`, `shell`, `field`, `time`, `cam`, `viewer`, `act`, `crowd`, `meters`, `select`, `selection`…) giữ nguyên tên và hành vi; mặt mới chỉ bọc chúng, và lệnh chi tiết chưa có ở mặt mới (vd. `fxEdit.set`, `layers.off`, `liveJson.edit`) vẫn gọi qua nhánh cũ. Lưu ý `__dienvo.cam` = chế độ camera của phòng tập; phòng camera game là `__dienvo.camRoom`.

## Polish dùng phòng tập

Một vòng polish hình (FX, dáng đi, camera) làm trong phòng tập thay cho harness lẻ ở scratchpad (#C60–#C80):

1. **Chọn đối tượng**: mở đúng sân (Soi cho chiêu/quái/camera, Chơi tay cho dáng đi), `pick.*` đối tượng, ghi trạng thái gốc vào khe A (`knob.preset.capture('A')`).
2. **Chỉnh**: núm (`knob.set`, mục Núm) cho hằng hình ở client; JSON sống (mục Sự kiện FX, `liveJson.edit`) cho timeline FX. Không có núm cho mô phỏng/timing/thưởng — việc đó không phải polish hình.
3. **Đo A/B**: lưu khe B, chạy cùng phép đo cho hai khe (`run.locoAb`, `run.skill` sau `knob.preset.use('A'|'B')`, `camRoom.fit`), đọc bảng (`read.markdown`) và nhìn bằng mắt (`shot.cell`, Nhìn bên hông, tờ ảnh).
4. **Đưa vào code**: `knob.preset.patch()` → dán từng dòng vào `v` của khóa trong spec `tunables()` (phòng tập không ghi code); sửa JSON thì bấm **Lưu vào JSON** (một dòng diff).
5. **So mốc**: trước khi sửa, có mốc trên main (`pnpm shots dienvo --suite --out <thư mục>` lần đầu tự ghi mốc; mốc cũ thì `--update-baseline` trên main); sau khi sửa chạy lại `--suite` trên nhánh: chỉ số chủ đích tốt lên ghi "tốt lên", chỉ số khác không được lùi. Lùi có chủ đích (vd. chói tăng vì đổi phong cách) thì giải thích trong PR và chạy với `--allow-regress`.
6. **PR**: kèm bảng A | B, bảng `-baseline.md`, ảnh trước/sau (ở thư mục phiên, không commit); nếu đụng code game chạy thêm `pnpm shots idlestage --mode action` (draw p95 ~79 / max ~109).

Ví dụ dưới chạy trong console của trang (hoặc `page.evaluate` của Playwright), URL luôn có `?mute=1`.

**(a) FX chói** — Lôi Đình Nhất Kiếm ở Kiếm Ý 5 quá chói. Mở `/dienvo?mute=1`, rồi:

```js
__dienvo.viewer.setFxMode('fx')                                // Soi chiêu ở chế độ Phát FX (= nút ở hàng Soi; pick.skill giữ chế độ đang nhớ)
await __dienvo.pick.skill('skl_loi_dinh_nhat_kiem')
__dienvo.pick.module('skill')
__dienvo.fx.setView('kiemY', 5)                                // trạng thái xem: Kiếm Ý tối đa (không phải núm)
const a = await __dienvo.run.skill()                           // một lần phát: a.peak = { l235, l250, b235, b250 (nền), draw, busy, jobs, drops… }, a.flags
__dienvo.knob.set('vfx.kiem', 'slashCore', 1.3)               // uniform: thấy ngay, không dựng lại vật liệu
const b = await __dienvo.run.skill()
__dienvo.knob.preset.patch()                                   // "apps/client/src/render/vfx/kiemFx.ts: KIEM_TUNE.slashCore = 1.3"
```

Lần thử 06/12 (WebGPU headless 1280×720): đỉnh ≥ 235 4,99 % → 3,01 %, ≥ 250 0,025 % → 0,011 %, draw 20, không cờ. `run.skill` khi chưa ở Phát FX ném `DvApiError` `failed` ("bàn thử chưa mở chiêu").

Số ở Soi là khung tự canh (không cùng đại lượng với #C80); số ở camera game lấy từ bước #C80 của `--suite`. Sửa một sự kiện cụ thể (cỡ, cường độ, thời lượng) thì dùng mục Sự kiện FX (`__dienvo.fxEdit.select(i)`, `fxEdit.set(i, 'alpha', 0.8)`, rồi Lưu vào JSON).

**(b) Dáng đi / ghim chân** — chân trượt khi chạy thẳng. Mở `/dienvo?mute=1&play=action&path=kiem_tu&style=thuymac&level=30&stage=ai_nk_1&tier=1&seed=7` (Biển Quái: `play=horde`; Lâm Thồn: `path=lam_thon`), mô-đun Nhân vật:

```js
__dienvo.knob.preset.capture('A')                              // gốc
__dienvo.knob.set('anim.footPin', 'liftOn', 0.06)
__dienvo.knob.preset.capture('B')
const { a, b } = await __dienvo.run.locoAb('straight')         // cùng hạt giống, khe A rồi khe B; xong trả núm như cũ
__dienvo.read.markdown('loco')                                 // bảng A | B: trôi chân R | L, tỉ lệ đứng, nhún chậu, độ đổ…
const sheet = await __dienvo.shot.side('straight')             // tờ ảnh bên hông (PNG data URL), lưu ra ngoài repo
```

Lần thử 06/12 (`liftOn` 0,045 → 0,06, 222 khung): trôi chân đứng R 0,115 → 0,043, L 0,166 → 0,149, hạ hông max 2,6 → 4,0 cm. Sau `locoAb` núm trở về trạng thái ngay trước khi gọi (ở đây là khe B); `knob.reset('anim.footPin')` để về gốc.

Lọc núm theo lớp ở mục Lớp xử lý (bấm tên lớp); đối chiếu nhật ký polish cũ bằng `__dienvo.loco.runAll({ harness: true })` + `__dienvo.loco.digestOf([...8 kịch bản của stance.mjs])` (`straight`, `turn180`, `circle`, `zigzag`, `fight`, `castAim`, `castAimD`, `castAimWD`).

**(c) Camera / khung boss** — Ải Chủ cao tràn khung Chơi tay. Mở `/dienvo?mute=1`, rồi:

```js
let s = await __dienvo.camRoom.previewBoss({ id: 'ac_tc_2', cam: 'action' })  // soi Ải Chủ, bật khung camera Chơi tay, chờ đo
s.fits                                                                         // từng camera: { fits, fill, over (> 0 = tràn, phần khung), dist (m) }
__dienvo.knob.set('cam.bossFrame', 'maxMul', 2.2)                              // trần hệ số lùi (gốc 1,8)
s = await __dienvo.camRoom.fit()                                               // thử khung lại ngay theo núm mới
__dienvo.camRoom.ahead(8)                                                      // trường hợp xấu hơn: boss lệch 8 m khỏi tâm
await __dienvo.run.monsters()                                                  // Chạy tất cả quái: danh sách tràn khung toàn bộ
```

Lần thử 06/12: camera Chơi tay tràn `over` 0,329 (21,6 m, chạm trần 1,8×) → 0,087 (25,1 m) với `maxMul` 2,2; lệch 8 m tràn lại 0,468. Rồi kiểm trong trận thật: `pnpm shots idlestage --mode action --boss 1 --query "stage=ai_tc_2&tier=10&level=19"` (số `framing.boss[].head` / `framing.dist`).

## Giới hạn đã biết và việc nên làm tiếp

- **Tua lùi Chơi tay sau khi lái tay lệch**: nhật ký trận tua lùi bằng cách dựng lại cùng hạt giống, nhưng phím của người chơi không được ghi; chỉ khớp khi Tự lái, Tự động hoặc kịch bản Phòng di chuyển. Nên làm: ghi ý định bàn phím theo bước 30 Hz để phát lại.
- **Khung nhỏ bên hông che HUD "Đã hạ/Đợt"** ở góc trên phải ô sân khi bật Nhìn bên hông ở Chơi tay/Biển Quái. Nên làm: cho dời góc hoặc tự né HUD.
- **`boss_van_hai_kinh_vuong` (+ `ac_tc_2`) vẫn tràn khung ở hướng soi xấu nhất**: đuôi cá voi lệch ~5 m sau thân, cần > 2× khoảng cách (vượt trần `maxMul` 1,8×); trong trận thật nó quay về người chơi và lọt khung. Ở 1,8× đỉnh đầu boss có thể nằm sau dải tên Ải phía trên; camera Toàn cảnh (mặc định Phát lại) không áp khung boss. Nên làm: đo điểm cao nhất của từng model lúc nạp template, hoặc giảm tỉ lệ model (`boss_van_hai_kinh_vuong` 9,6 m, `boss_tu_quang_duc_chu` 8,9 m).
- **Đỉnh chói nhạy khung lẻ**: đỉnh là max của các mẫu từng khung, một khung chớp làm số nhảy (vd. Trận Kiếm Vũ ≥ 235 có lượt 4,28 so với 1,55–1,64); ngưỡng lùi vì thế có phần tỉ lệ. Đọc thêm p95 trước khi kết luận.
- **Khựng lần ra chiêu đầu ở Trận mô phỏng** (~450–650 ms): vật liệu trong suốt KHÁC timeline dựng node TSL lúc vẽ, làm nóng timeline không chạm tới; vật đọc lại khung hình (FX `lietKhongFx` của chiêu Thuấn Di Trảm) không làm nóng được bằng `compileAsync`.
- **Pool KiemFx**: chỉ `KF.planes` + job có bộ đếm; trận đồ, vết chém, cự kiếm, vết tối hết chỗ thì lặng lẽ bỏ.
- **Bốn quái lệch khung trúng > 50 ms** (`mon_tan_chung`, `mon_kd_trien_bo_cham_ba`, `mon_sa_no`, `mon_tt_phan_than`): chỉnh mốc trúng clip ở PR nội dung riêng.
- **Sự kiện FX**: chưa có cảnh báo `beforeunload` khi còn sửa chưa lưu, ô màu chỉ theo năm tầng của bảng nhánh; Solo với combo/biến thể có giới hạn; Cấp chiêu chỉ đổi FX hướng tu cũ (`methodFx.ts`).
- **Chưa có trong phòng tập**: đột phá / rơi đồ / tổng kết Thu Hoạch ngay trên sân (mở ở trang xem UI qua Màn UI; Nhiệm vụ, Linh Bạn còn phải bấm thêm); ở Chơi tay: Lặp, Tới hết trận, cut-in thật, Toàn cảnh/Đạo diễn, công tắc Kiếm Ý/Kiếm Ấn, chỉnh sự kiện FX; ép chiêu boss ở thời điểm tùy ý; nhật ký blend; model vũ khí theo Đồ Phổ (Soi món đồ là sân trống); Thư viện Kiểm; nút Thêm/Nhân bản/Xóa ở Thư viện; cấp phát mỗi khung; kiểm khung đen trong trình duyệt (dùng `pnpm shots dienvo`).

## Mã

| Đường dẫn | Việc |
| --- | --- |
| `apps/client/dienvo.html`, `apps/client/src/dienvo/` | entry trang `/dienvo` (chỉ dev): `main.tsx` bật sổ núm rồi nạp `boot.tsx` (móc sân khấu, `#stage`, tự đăng nhập thử, `StageHud`, ô chờ `page.css`) |
| `apps/client/dienvoPage.ts` | plugin Vite `apply: 'serve'`: `/dienvo` → `dienvo.html`, 302 URL cũ `/?dienvo=…` → `/dienvo` |
| `apps/client/src/game/engine/stageHooks.ts` | móc sân khấu: `localLab` (luôn trận thử cục bộ), `onIdleStage`, `onActionStage`; game đọc sau cổng DEV |
| `apps/client/src/base/flags.ts` | cờ `dienvo`, `dienvoGm`, `crowd*` chỉ bật trên trang `/dienvo` (`isDienvoPath`, chỉ DEV); `play=action\|horde` đổi sân khấu |
| `apps/client/src/base/tune.ts` | sổ núm `tunables()` / `tuneRegistry` / `enableTuneRegistry()`; `__dienvo.tune` ở `game/dienvo/tune.ts` |
| `apps/client/src/render/vfx/tuneNode.ts` | `knobNode`: núm shader = uniform chỉ trong phòng tập |
| `apps/client/src/game/engine/frameLoop.ts` | đọc móc sân khấu (sau `import.meta.env.DEV`): `localLab` → `mockLab`/`startActionLab`; gọi `onIdleStage`/`onActionStage` |
| `apps/client/src/game/engine.ts` | móc `devTick`, `devPostRender` (sau vẽ + chốt số đo: đọc điểm ảnh, chụp, khung nhỏ), `devHoldRender` (null/false = game thường) |
| `apps/client/src/game/idle/stage.ts` | `camForce`, `camOverride`, `devCutin()`, `devCueTimes()` + `devSeek()` |
| `apps/client/src/game/action/actionStage.ts` | `devPre`, `devCues`, `camOverride` (null = game thường) |
| `apps/client/src/game/action/followCam.ts`, `apps/client/src/game/idle/director.ts`, `apps/client/src/game/camera/bossFrame.ts` | núm `cam.*` (getter; bản build là hằng) |
| `apps/client/src/game/dienvo/` | logic không React. Lõi: `mount.ts` (điểm vào `mountDienVo` / `mountDienVoAction`, `DienVoCtx`), `modules.ts` (vỏ), `library.ts` + `selection.ts`, `field.ts`, `viewer.ts` + `soiSet.ts` + `woodDummy.ts` + `axes.ts` + `viewOffset.ts` (Soi), `transport.ts` + `shaderClock.ts`, `ticks.ts`, `palette.ts`, `meters.ts`, `status.ts`, `reload.ts`. Dịch vụ: `tune.ts`, `tuneSources.ts`, `undo.ts`, `probe.ts`, `presets.ts`, `liveData.ts`. Trận: `scene.ts`, `action.ts`, `camera.ts` + `freeCam.ts`, `anim.ts`, `hud.ts` + `dmgShot.ts`, `uiScreens.ts`, `gm.ts`, `camRoom.ts`, `eventLog.ts`, `crowd.ts` + `crowdSteer.ts`. Chiêu: `fxbench.ts` + `fxbenchData.ts`, `fxEditData.ts` + `fxEdit.ts` + `fxEditCheck.ts`, `fxMeterData.ts` + `fxMeter.ts`, `layers.ts` (`timelineIdsOf`). Nhân vật: `clipLab.ts` + `clipMarks.ts`, `clipCatalog.ts` + `clipTour.ts`, `layerCtl.ts` + `debugDraw.ts`, `locomotion.ts` + `gait.ts` + `sideView.ts`. Quái: `monLab.ts`, `monSweep.ts`, `monApi.ts`, `monAttack.ts`, `monStrike.ts`, `monFeel.ts`, `monHorde.ts`. Vật phẩm: `items.ts`, `itemLab.ts`. Kiểm: `check.ts` + `errlog.ts`. API: `api.ts` + `apiTypes.ts`, `shot.ts` |
| `apps/client/src/ui/dienvo/` | React: vỏ `apps/client/src/ui/dienvo/shell/` (`Workbench`, `ModuleBar`, `FieldBar`, `StageTools`, `Library`, `Inspector`, `TimelineDock`, `FxLane`, `Footer`, `Deco`/`DecoArt`, `keys.ts`, `shell.css`, `clip.css`, `fxedit.css`); Thanh tra `apps/client/src/ui/dienvo/inspect/` (`InspectBody`, `controls.tsx` + `num.ts`, `source.ts`, `KnobPanel`, `PresetPanel`, `LivePanel`, `ProbePanel`, `NotesPanel`, `ClipPanel`, `LayersPanel` + `focus.ts`, `LocoPanel` + `LocoStage`, `FxBenchPanel`, `FxEventPanel`, `FxMeterPanel`, `MonPanel`, `CamRoomPanel`, `EventLogPanel`, `BatchPanel`, `LabControls`, `selfCheck.ts`); Vật phẩm `apps/client/src/ui/dienvo/items/` (`ItemsPanel`, `ItemsInspector`, `TryOnPanel`, `ItemsLab`, `hooks.ts`); nhóm mô-đun Trận (`StatusBar`, `ShareButton`, `SceneGroup`, `ActionGroup`, `TimeGroup`, `HudGroup`, `SwordGroup`, `AnimGroup`, `UiGroup`, `GmGroup`, `CheckButton`, `Palette`, `share.ts`) |
| `apps/client/dtlHotData.ts` | plugin Vite chỉ dev: nạp lại JSON tức thì (`dtl:data`), `/__lab/layout`, cổng JSON sống `/__dienvo/json` |
| `apps/client/src/dienvoGate.test.ts` | không file game import `dienvo/`; chỉ `src/dienvo/boot.tsx` gắn móc, chỉ `src/dienvo/main.tsx` bật sổ núm; `index.html` không nhắc phòng tập; `vite build` chỉ input `index.html`, plugin trang chỉ ở serve |
| `tools/perf/src/scenarios/dienvo.ts`, `tools/perf/src/lib/dvBaseline.ts` | `pnpm shots dienvo` (+ `--suite`), mốc và so mốc |
