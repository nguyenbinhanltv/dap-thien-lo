# Diễn Võ Trường: phòng tập của game idle (client-only, chỉ bản dev)

Phòng để thử VFX, nhân vật, quái/boss, animation, HUD và số đo hiệu năng cho game idle, kể cả chế độ chơi tay (đấu trường Chơi tay, Đ3). Dựng lại từ phòng thử #1255 (02/12); bản cũ dựa Sandbox (F3/Lab v2/GM/F4, `dien_vo`) đã gỡ ở W3a/W4/W4c và lưu ở [`docs/archive/sandbox-2026-12/dien-vo-truong-sandbox.md`](../archive/sandbox-2026-12/dien-vo-truong-sandbox.md) (đọc mã cũ: `git show 39e79d18^:<đường dẫn>`).

**Nguyên tắc:** chỉ bản dev (`import.meta.env.DEV`; bản build luôn tắt cờ nên mã bị loại khỏi bundle); không gửi gì lên server và không ghi nhân vật thật (ngoại lệ có chủ đích: `?dienvo=gm`, lệnh GM đi qua server, xem mục GM); trận vẫn là mô phỏng xác định (`simulateBattle`) do client dựng rồi `IdleStage` phát lại, không đổi `packages/shared`. Khóa máu/ép pha làm ở bước dựng trận, không "ép chiêu tùy ý" lúc đang phát. Đấu trường Chơi tay chạy `ActionStage` thật với kế hoạch cục bộ; núm dev chỉ chạm mô phỏng ở client qua móc `ActionStage.devPre` (không đổi luật `ActionSim`, không đụng thưởng server).

## Cách mở

- `pnpm dev` rồi `/?mute=1&dienvo=1` (hoặc `?lab=dienvo`; cần đăng nhập thử `&auto=<tên>`). `?dienvo=1` ngầm bật `?idle=mock`. Từ DV2-0c, `?dienvo=1` trơn (không tham số cảnh) mở sân ở chế độ **Soi**; URL có tham số cảnh (dưới đây), `?lab=<chiêu>|boss`, `?crowd=` mở **Phát lại** như cũ (xem mục Chế độ sân).
- F3 thu gọn/mở bảng (còn thanh mô-đun + chân số đo); 1/2/3 thu gọn/mở Thư viện/Thanh tra/Thanh thời gian (đấu trường Chơi tay: Alt+1/2/3 vì phím số là ô chiêu). Điện thoại (≤ 700 px): ngăn kéo ở đáy, mặc định thu gọn.
- Console: `__dienvo` (ngữ cảnh phòng tập; `__dienvo.select(kind, id, owner?)` chọn như bấm ở Thư viện, `__dienvo.selection` đối tượng đang chọn; `__dienvo.undo`, `__dienvo.probe`, `__dienvo.knobs`: xem mục Thanh tra; `__dienvo.tune` sổ núm: mục "Sổ núm"; `__dienvo.presets`, `__dienvo.liveJson`: mục "Bộ chỉnh A/B, xuất, ghi JSON"), `__idle` (`IdleStage`), `__idleLab.run({...})` (đổi thử nghiệm).
- Phòng thử cũ vẫn dùng được: `/?mute=1&idle=mock&lab=<id chiêu>&path=kiem_tu|tuyet_thuc&dummies=3` hoặc `&lab=boss&stage=<Ải>&tier=<Tầng>`.
- Cùng các tham số đó với `?dienvo=1` (`path`, `level`, `lab=<chiêu>|boss`, `dummies`, `stage`, `tier`, `seed`) đặt trận đầu VÀ trạng thái ban đầu của bảng (`scenarioFromQuery` trong `apps/client/src/game/dienvo/scene.ts`, khớp `labOpts` của `apps/client/src/game/engine/frameLoop.ts`); chiêu URL không thuộc hướng tu/cấp thì bảng về Mặc định.
- Ctrl/⌘+K: palette tìm nhanh (xem mục Palette).
- **Chơi tay**: `/?mute=1&dienvo=1&play=action` (URL chia sẻ ghi thêm `arena=action`; `boss=1` = trận Ải Chủ). `?dienvo=1` không có `play` chạy sân khấu phát lại (Soi hoặc Phát lại); chỉ `play=action|horde` mới đổi sân khấu sang `ActionStage` (`apps/client/src/base/flags.ts`; `?dienvo=gm` luôn phát lại). Console: `__action` (`state()`, `autopilot()`, `cast()`), `__dienvo.act` (núm dev).
- **Soi qua URL** (DV2-0c): `sel=<loại>:<id>` (loại `char|clip|skill|monster|boss|item`; Ải Chủ: `sel=boss:<Ải>:<Tầng>`) + `owner=<hướng tu>` (chủ của chiêu/clip/món đồ), hoặc `field=soi|replay` để ép chế độ (ví dụ `?dienvo=1&field=soi&level=20`). Nút Chia sẻ ở Soi ghi đúng các tham số này (`fieldUrl` trong `game/dienvo/field.ts`).
- **URL chia sẻ** (nút Chia sẻ kịch bản, Đ2) thêm `arena`, `skill`, `floor`, `monster`, `count`, `row`, `hostile=0|1`, `hplock=0|1`, `mech`, và từ Đ3 `play=action`, `boss=0|1` (Chơi tay), `opp=kiem_tu|tuyet_thuc`, `ghost=0|1`, `round=1|2` (Luận Đạo) (chỉ ghi trường khác mặc định; `scenarioToQuery`/`shareUrl` trong `scene.ts`). Mở URL đó là ra đúng bảng và đúng trận đầu: đấu trường khác Hình nộm thì phòng tập dựng lại trận ngay khi gắn (`needsApplyOnMount`).

## Bố cục: vỏ "Xưởng" (DV2-0a)

Từ DV2-0a bảng nổi Đ2 (`DienVoPanel`) được thay bằng vỏ ba cột kiểu editor (`apps/client/src/ui/dienvo/shell/`, giấy xuyến ngà, nét mực, viền kim tuyến cho mục đang chọn, chỉ token `--u-tm-*`, chữ ≥ 12 px):

- **Thanh mô-đun** trên cùng (`ModuleBar`): Trận · Chiêu · Nhân vật · Quái · Vật phẩm · Kiểm. Thư viện có cây ở mọi mô-đun trừ Kiểm (DV2-0b); Thanh tra có phần chung ở mọi mô-đun (DV2-1b: đối tượng đang chọn, Núm, Số đo, Ghi chú), các mục cũ chỉ ở Trận. Dấu "sắp có" trên thanh chỉ còn ở mô-đun chưa có cả hai (Kiểm; `moduleSoon`/`libReady`/`moduleReady` ở `modules.ts`). ←/→ đổi mô-đun khi đang ở thanh. Bên phải: nút thu gọn từng cột (kèm phím) và nút F3.
- **Thư viện** (`Library`, cột trái ~260 px): xem mục Thư viện bên dưới.
- **Sân khấu 3D** (ô giữa): ô trong suốt, không chặn chuột (camera Tự do, HUD game vẫn nhận chuột), có nét mực mảnh viền ô; mép trên ô có hàng nút **chế độ sân** (`FieldBar`, mục Chế độ sân). Canvas game vẫn phủ toàn màn hình, các cột nằm đè lên (không thu nhỏ vùng render); từ DV2-0c tâm chiếu của camera dời về tâm ô sân bằng `camera.setViewOffset` (`game/dienvo/viewOffset.ts`): tính lại khi đổi kích thước cửa sổ/ô sân (thu cột 1/2/3), bỏ khi vỏ gập (F3) hoặc màn hẹp; ngoài phòng tập không bao giờ có view offset.
- **Thanh thời gian** (`TimelineDock`, dải ~160 px dưới sân): Transport + track chỉ đọc, xem mục Thanh thời gian. Phím Space/./, vẫn chạy ở mọi mô-đun. Ở Chơi tay dải thu còn hàng Transport (cao theo nội dung) để không che hàng ô chiêu của HUD.
- **UI idle dưới vỏ** (DV2-0c): khi vỏ mở trên màn rộng, thanh trên (`.idle-top`) và dock 5 tab (`.idle-dock`) của UI idle bị ẩn (chúng là UI tài khoản/vỏ game, nằm dưới các cột và không cần trong phòng tập); ở Soi ẩn thêm HUD trận (`.hh`). F3 gập vỏ thì hiện lại đủ (thuộc tính `data-dv-shell`/`data-dv-field` trên `body`, CSS ở `shell.css`). Chọn ẩn thay vì dời vào ô sân vì các khối đó tự canh theo cửa sổ, kéo vào ô sẽ đánh nhau với bố cục riêng của chúng.
- **Thanh tra** (`Inspector`, cột phải ~340 px): mọi mô-đun mở đầu bằng tiêu đề đối tượng đang chọn + Hoàn tác/Làm lại và kết thúc bằng các mục chung Núm · Bộ chỉnh A/B · Số đo · Ghi chú (DV2-1b, DV2-1c; xem mục Thanh tra); ở mô-đun Trận giữa hai phần đó có **thanh trạng thái** (đấu trường · hướng tu · cấp · chiêu · hạt giống · kết quả Đang đánh/Thắng/Bại/Hòa · thời lượng m:ss, dòng dưới là nhãn trận `dienvo-run`; logic `game/dienvo/status.ts`; `?dienvo=gm`: nhãn trận server + kết quả + thời lượng), hàng công cụ **Chia sẻ kịch bản** + **Kiểm toàn bộ**, rồi các **mục gập** = thẻ cũ Đ2/Đ3, ruột giữ nguyên: Trận (Cảnh và nhân vật, hoặc GM) · Chơi tay · Chiêu/VFX (Lớp VFX + Phong cách kiếm + Animation) · Thời gian/Camera · HUD · Màn UI. Mở được nhiều mục cùng lúc; tiêu đề mục là nút gập (`dienvo-sec-<mục>`, ruột `dienvo-panel-<mục>`).
- **Chân** (`Footer`): một dòng số đo (xem mục Số đo) + nhắc phím.
- **Trạng thái vỏ** (`game/dienvo/modules.ts`, `DvShell` ở `__dienvo.shell`): mô-đun, mục đang mở, cột đang hiện nhớ ở `localStorage` `dtl.dienvo.shell` (bọc try/catch, hỏng thì về mặc định Trận + mục Trận + ba cột); khóa cũ `dtl.dienvo.tab` (thẻ cuối Đ2) được đọc một lần để mở đúng mục. F3 (hiện/ẩn bảng) không nhớ: màn rộng > 700 px mặc định mở. Phím (`apps/client/src/ui/dienvo/shell/keys.ts`) bỏ qua khi đang gõ trong ô nhập.
- **Điện thoại (≤ 700 px)**: ngăn kéo đáy như Đ2: thanh mô-đun + Thanh tra + chân; Thư viện, Thanh thời gian, nút thu gọn cột ẩn; mặc định thu gọn (chỉ còn thanh + chân).
- **Chia sẻ kịch bản**: chép URL của kịch bản đang chọn (giữ `renderer`, `chr`, `fxq`, `auto`…; luôn có `dienvo=1&mute=1`); trình duyệt chặn clipboard thì hiện ô URL để tự chép (`ui/dienvo/share.ts`).
- Palette Ctrl/⌘+K có nhóm **Mô-đun** (đổi mô-đun), **Mục** (mở mục của Thanh tra, về mô-đun Trận và cuộn tới), **Thư viện · <mô-đun>** (DV2-0b) và lệnh **Chia sẻ kịch bản**.

## Thư viện (DV2-0b)

Cột trái là cây đối tượng của mô-đun đang chọn, dựng từ dữ liệu THẬT, không liệt kê cứng (`apps/client/src/game/dienvo/library.ts`, `buildLibrary()`; UI `apps/client/src/ui/dienvo/shell/Library.tsx`):

| Mô-đun | Nhóm | Nguồn |
| --- | --- | --- |
| Trận | Đấu trường (Hình nộm, Thí Luyện, Quái, Ải Chủ, Tháp, Luận Đạo, Chơi tay, Biển Quái) · Ải (theo cảnh giới) | `DV_ARENAS` (scene.ts), `IDLE_STAGES` |
| Chiêu | một nhóm mỗi hướng tu (Kiếm tu, Lâm Thồn): chiêu mô phỏng được tới cấp 100, tuyệt chiêu cuối; dòng phụ: Tuyệt chiêu · Biển Quái (có trong `HORDE_KITS`) · số timeline FX | `idleSkillPool`, `HORDE_KITS`, `FX_TIMELINE` qua `timelineIdsOf` (layers.ts) |
| Nhân vật | một nhóm mỗi nhân vật v4: nhân vật + mọi clip của thư viện clip đang hiển thị (low-poly mặc định, `?chr=hi` bản thường), dòng phụ thời lượng/lặp | `tripoV4Clips.json` |
| Quái | Quái thường · Tinh anh · Đầu lĩnh (cờ `elite`/`boss` của monsters.json) · Ải Chủ (dòng phụ Ải · Tầng) | `MONSTERS`, `IDLE_BOSSES` |
| Vật phẩm | Đồ Phổ theo ô (theo cảnh giới) · Phẩm chất (id `q0`–`q5`) · Bộ trang bị | `IDLE_BLUEPRINTS`, `ITEM_SYS.qualities`, `SETS` |
| Kiểm | để trống ("sắp có", DV2-6) | |

- Nhãn qua i18n/glossary (`dienvo.lib.*`, `skill.*`, `mon.*`, glossary Ải/Ải Chủ/Đồ Phổ/bộ); tên clip giữ nguyên tên trong dữ liệu. `?dienvo=gm`: cây Trận rỗng (áp cảnh sẽ ghi đè trận của server).
- **Chọn** (bấm, Enter, palette, `__dienvo.select`) = `pickItem`: đặt `dvSelection` (`game/dienvo/selection.ts`: `{ kind: 'scene'|'skill'|'char'|'clip'|'monster'|'boss'|'item', id, owner? }`, `owner` = id nhân vật của chiêu/clip), ghi "Gần đây", về đúng mô-đun; riêng `scene` áp cảnh luôn bằng hàm có sẵn: đấu trường → `Scene.set({ arena })` như nút ở nhóm Cảnh; Biển Quái → núm Biển Quái của Chơi tay (`DvAction.set({ horde })`; ở sân khấu phát lại: tải trang Chơi tay với `play=horde`); Ải → đặt Ải (Ải Chủ giữ Tầng có boss, đấu trường không dùng Ải thì sang Thí Luyện). Mục khác cảnh đưa sân sang **Soi** (DV2-0c, mục Soi; từ Chơi tay/Biển Quái thì tải trang vào Soi); mục được đánh dấu chọn (viền kim tuyến) và nhớ (`localStorage` `dtl.dienvo.sel`, khôi phục khi mở lại nếu mục còn trong Thư viện, không áp cảnh; khôi phục không tự đưa sân sang Soi, nên URL cũ vẫn mở Phát lại/Chơi tay).
- **Tìm** không dấu (dùng chung `norm`/`terms`/`matchAll` của `palette.ts`) theo nhãn, dòng phụ, id, chủ, timeline FX trong mô-đun đang chọn; đang tìm thì nhóm mở hết. ↓ từ ô tìm xuống cây, Enter chọn mục khớp đầu, Esc xóa.
- **★ Yêu thích** và **Gần đây** (8 mục) lên đầu cây, chỉ mục của mô-đun; kho chung với palette (`dtl.dienvo.fav`/`dtl.dienvo.hist`, khóa `lib:<loại>:[<chủ>:]<id>`, bọc try/catch). Nhóm đang mở nhớ ở `dtl.dienvo.lib.open` (mặc định nhóm đầu mỗi mô-đun); chọn từ ngoài (palette, `select`) thì tự mở nhóm chứa mục và cuộn tới.
- **Bàn phím** (chỉ khi tiêu điểm ở cây hoặc ô tìm; không bắt phím số, nên phím 1–4 ô chiêu của Chơi tay và 1/2/3 thu gọn cột vẫn như cũ): ↑/↓, Home/End đi dòng; →/← mở/gập nhóm (trên mục: ← về dòng nhóm); Enter chọn mục / gập-mở nhóm.
- **Palette Ctrl/⌘+K** tìm được mọi mục Thư viện (nhóm "Thư viện · <mô-đun>", cùng nguồn `ctx.lib`, chạy = `pickItem`).

## Chế độ sân (DV2-0c)

Hàng nút ở mép trên ô sân: **Soi · Phát lại · Chơi tay · Biển Quái** (`game/dienvo/field.ts`, `ui/dienvo/shell/FieldBar.tsx`, `__dienvo.field`). Soi và Phát lại cùng chạy trên `IdleStage` nên đổi tại chỗ; Chơi tay (`ActionStage`) và Biển Quái (`play=horde`) là sân khấu khác loại nên đổi sang/ra là tải lại trang với URL tương ứng (nút có chú thích). Chế độ lúc mở theo URL (`fieldFromQuery`): `?dienvo=gm` luôn Phát lại (chỉ hiện nút Phát lại), `play=horde` Biển Quái, `play=action` Chơi tay, `field=`, `sel=` Soi, tham số cảnh cũ Phát lại, còn lại Soi. Đổi đấu trường/kịch bản ở mục Trận khi đang Soi thì tự sang Phát lại (`Scene.preApply`).

## Soi (DV2-0c)

Một đối tượng trên nền trung tính sáng có lưới đo (vạch 1 m, vạch đậm 5 m, trục), ánh ngày, bóng mềm, 1–3 hình nộm (không có vòng đỏ dưới hình nộm). Lựa chọn đi qua `game/dienvo/selection.ts` (`dvSelection`, dùng chung với Thư viện DV2-0b); chọn ở Thư viện, palette hoặc `__dienvo.select(loại, id, owner?)` (mount nghe `dvSelection`: mục khác `scene` → `DvFieldCtl.set('soi')`); `sel=` trên URL thắng lựa chọn đã nhớ. Theo loại:

- **Nhân vật** (`char`, id = hướng tu): đứng idle trước hình nộm; **Clip** (`clip`, id = tên clip, `owner` = hướng tu): trình phát clip nhiều model (DV2-2a, mục dưới): nhân vật của trận ẩn, cả ba model v4 đứng cạnh nhau cùng chạy clip đó, Lặp tắt = chạy một lần rồi dừng ở cuối; **Chiêu** (`skill`): nhân vật ra chiêu vào hình nộm theo đường phòng thử `?lab=` (trận Hình nộm), Lặp bật = ra liên tục, tắt = một lần rồi đứng.
- **Quái / Ải Chủ** (`monster` id trong `monsters.json`; `boss` id `<Ải>:<Tầng>` hoặc id quái): quái đứng trên bệ đá, cạnh nó là bóng người trong suốt cao 1,75 m đúng tỉ lệ và thước dọc chia mét; nhân vật ẩn; idle clip của game, chọn clip đòn ở Thanh thời gian để lặp.
- **Món đồ** (`item`): sân trống + ghi chú "sắp có" (model món đồ là PR sau).
- Hàng Soi trong `FieldBar`: loại + tên đối tượng, số hình nộm 1–3 (nhân vật/clip/chiêu), ghi chú (lỗi dựng, sắp có, chưa chọn gì = Kiếm tu).
- **Cách dựng (spike, chọn (a))**: chạy trên chính `IdleStage` của phòng tập với trận mock "đứng yên" (`freezeRun`: chỉ giữ sự kiện vào sân, kéo dài một giờ) hoặc trận Hình nộm của chiêu (`onceRun` khi Lặp tắt); level ẩn bằng cờ `visible` mỗi khung (địa hình, đạo cụ, cỏ, mây, trời…) và vòm nền của `SoiSet` (`game/dienvo/soiSet.ts`, vật liệu TSL, lưới không qua Kuwahara nhờ `markVfxMask`). Lý do: dùng lại nạp model, presenter, đường VFX/timeline, `labAnim`, Transport và camera Tự do có sẵn, không thêm hệ thực thể thứ hai cần đồng bộ; cách (b) (dựng thực thể trực tiếp) phải viết lại nạp model + phát VFX cho chiêu. Mỗi khung (`game/dienvo/ticks.ts`: nhiều người nghe trên `Game.devTick`) giữ level ẩn, đặt bệ/bóng người/thước theo quái và khung camera lần đầu (camera Tự do, FOV 40, vừa cả đối tượng + hình nộm).

## Thanh thời gian (DV2-0c)

`ui/dienvo/shell/TimelineDock.tsx` + `game/dienvo/transport.ts`:

- **Transport**: Chạy/Dừng (Space), Bước 1 khung (`.`, đúng 1/60 s), Lặp, Phát lại, tốc độ 0,1–2× (`DV_RATES`, `labTimeScale` của frameLoop kẹp [0, 2]), **đồng hồ phòng tập** (giây + số khung, cộng theo dt đã nhân tốc độ; lúc Dừng chỉ cộng khi Bước). Dùng được ở mọi chế độ sân; ở Soi, Lặp đi qua `DvViewer` (`Transport.loopCtl`).
- **Track chỉ đọc** của đối tượng đang Soi: chiêu = mỗi sự kiện của timeline FX chính (`__aaa` trước) thành một thanh tròn đầu theo mốc/thời lượng (neo `hit` cộng độ trễ tới mốc trúng; kim = thân kiếm/vệt/sét, ngọc = vết/hạt/va chạm, mực = còn lại); clip = mỗi model một track clip A (+ một track clip B khi hòa) có mốc trúng/chạm đất (DV2-2a); quái/boss = các clip đòn (bấm tên để lặp, bấm lại thả về idle). Playhead kim tuyến kéo được: clip/quái tua tới mốc, chiêu chạy tới mốc của lần ra chiêu gần nhất bằng Bước rồi dừng. Chỉnh sự kiện là DV2-3.

## Clip nhiều model (DV2-2a)

Soi một **clip** (Thư viện mô-đun Nhân vật, palette, `sel=clip:<tên>&owner=<hướng tu>` hoặc `__dienvo.anim.pickClip(tên, hướng tu)`) dựng **hàng soi** (`game/dienvo/clipLab.ts`, `ClipLab`, giữ trong `AnimBench.lab`): ba model nhân vật v4 đứng cạnh nhau trên sân đo, cách 1,2 m, thứ tự trái → phải **Kiếm tu nam · Kiếm tu nữ · Lâm Thồn** (khóa thật do `v4KeyOf` quyết: low-poly `lp`/`flp`/`ltlp` mặc định, `?chr=hi` bản thường), cùng chạy MỘT clip theo MỘT playhead.

- **Dựng**: `TripoV4Players` riêng (cùng đường nạp/khuôn với người chơi, kiếm Long Uyên "của mình"), KHÔNG qua `EntityManager`; nhân vật của trận ẩn (`soiPlan` → `hidePlayer`). Mỗi khung (devTick, sau `ents.update`) gọi `update` của model như game (máy trạng thái + các lớp sau mixer chạy nguyên; tắt/bật từng lớp là DV2-2b), còn mixer bị ép qua cổng `labAnim` (móc `pre`): action clip A/B đứng yên (`paused`) ở đúng mốc, mọi action khác của game tạm tắt; LOD0 + mixer mỗi khung (`setView({ self: true })`). Model nạp muộn vào hàng khi xong; model không có clip (Lâm Thồn không có `kt_*`) đứng idle của game, hàng track ghi "không có clip này". Rời clip/Soi: thả action, gỡ + hủy model, nhả asset.
- **Đồng bộ Transport**: playhead do phòng tập đẩy bằng dt của devTick (đã nhân Dừng/Bước/tốc độ), nên Dừng/Bước 1 khung/0,1–2× áp đúng cả ba model; Lặp = quấn trục (tắt: dừng ở mép); Phát lại = về đầu trục. Clip lặp quấn theo độ dài riêng của từng model, clip một lần kẹp ở cuối. Lúc Dừng vẫn cho mixer chạy một dt rất nhỏ để mốc vừa tua hiện ngay.
- **Hiện 1 hay 3**: Thanh tra mô-đun Nhân vật, mục **Clip nhiều model** (`ui/dienvo/inspect/ClipPanel.tsx`): nút Cả 3 / Kiếm tu nam / Kiếm tu nữ / Lâm Thồn (một model thì đứng giữa); trạng thái từng model (đang nạp / không có clip / mốc trong clip / trọng số B).
- **Mốc** (`game/dienvo/clipMarks.ts`): **trúng** = `hitAt` của dữ liệu clip (`tripoV4Clips.json`, sinh bởi `tools/asset-pipeline/src/chr-v4.ts`; đúng clip của model đang hiện); **chạm đất** = SUY (dữ liệu chỉ có số bước `steps`, không có mốc): lấy mẫu clip trần 30 khung/giây (chỉ action đó, không qua lớp chân/IK), đọc độ cao xương bàn chân (`l_foot`/`r_foot`, hoặc tên Mixamo) trong hệ rig, chân vào vùng thấp (≤ min + 22 % biên độ) sau khi đã nhấc (> 45 %) là một lần chạm, mốc dời tới khung đầu vận tốc dọc về ~0; biên độ < 6 % độ cao hông = không bước (đứng, vung tay). Clip lặp tính vòng kín (lần chạm ở chỗ nối cuối→đầu vòng đếm đúng một lần). Lấy mẫu một lần mỗi (model, clip), trước `update` nên không nháy. Trên Thanh thời gian: trúng = hạt kim đặc, chạm đất = vòng ngọc rỗng (chân trái viền chấm), chú giải "Trúng (dữ liệu) · Chạm đất (suy)"; **bấm mốc → tua playhead tới đó và Dừng** (kéo thước cũng tua + Dừng). Danh sách mốc cũng ở mục Clip của Thanh tra.
- **Hòa hai clip**: chọn **Hòa sang** clip B, **Thời gian hòa** (0–2 s) và **Bắt đầu hòa** (mốc trên clip A, kẹp trong độ dài A) bằng ô số chuẩn của Thanh tra. Trục = mốc bắt đầu + độ dài B; B chạy từ 0 tại mốc hòa, trọng số B tuyến tính `(t − at)/dur` (A = 1 − B), nên tua/Bước/phát ngược trên đoạn hòa đều đúng từng khung. Track mỗi model thêm hàng B (ngọc) bắt đầu ở mốc hòa, mốc của B dời theo.
- **Phát ngược**: nút Xuôi/Ngược (mục Clip). Mixer của three cho `timeScale` âm nhưng ở đây playhead do phòng tập tự đẩy (`t −= dt`), nên ngược đúng từng khung cả khi Bước, không phụ thuộc mixer; Lặp bật quấn về cuối trục.
- **Agent** (`__dienvo.anim`, `AnimBench` giữ API cũ của nhóm Animation): `pickClip(tên, hướng tu?)` (như chọn ở Thư viện), `models('all'|'m'|'f'|'lt')`, `blend({ clip, dur, at } | null)`, `seek(t)` (Dừng), `reverse(true|false)`, `marks()` (theo model: `a`/`b` = `{ kind: 'hit'|'foot', t, src: 'data'|'infer', side? }`), `seekMark('hit'|'foot', i?, model?)`, `lineup()` (trạng thái: model đã nạp, có clip, mốc từng clip, trọng số), `lab` (lớp `ClipLab`).
- **Kiểm**: bước `anim` của Kiểm toàn bộ (`labCheck`: Soi `attack`, cả ba model nạp, tua tới mốc trúng đầu → mọi model đứng đúng mốc ± 1/30 s); `pnpm shots dienvo` bước 0d (mô-đun Nhân vật, bấm mốc trúng thật trên Thanh thời gian → Dừng, mốc 0,7 s, ba model đúng mốc; clip `run` có ≥ 2 mốc chạm đất ở mỗi model; ảnh `<renderer>-anim3.png`, `<renderer>-anim-run.png`). Test: `game/dienvo/clipLab.test.ts` (mốc từ dữ liệu biết trước, chạm đất trên chuỗi tổng hợp, hòa, ngược, 1/3 model, gỡ model).

## Phát lẻ FX (DV2-3a)

Soi một chiêu có hai cách, chọn ở hàng Soi của `FieldBar` (nhớ ở `localStorage` `dtl.dienvo.fx.mode`): **Phát FX** (bàn thử, `game/dienvo/fxbench.ts`, `DvFxBench`) hoặc **Trận mô phỏng** (đường `?lab=` cũ ở trên). Phát FX không chạy trận/mô phỏng: Soi dựng trận đứng yên chỉ có người ra chiêu (`soiPlan(…, { fx: true })`), bàn thử phát MỘT timeline thẳng qua một `FxRunner` riêng (env = env của game + mục tiêu/vùng/Kiếm Ý của bàn) lên 1/3/5/30 bia dựng sẵn (hình nộm gỗ của Soi `woodDummy.ts`, ở đây là một `InstancedMesh`: 30 bia = 1 draw + bóng; bia đứng yên, FX không đẩy lùi chúng; xếp hàng ngang hoặc vòng cung, khoảng cách 1,5–14 m; quá 10 bia thì thêm hàng lùi 1,6 m), tự lặp (Lặp của Thanh thời gian, chừa 0,8 s); Dừng/Bước/tốc độ đi qua `eng.timeScale`/`stepLeft` như mọi VFX. Timeline phát = đúng bản game phát (`playedTimeline`: `__kiem` → `__aaa` nếu bật cờ → bản chính); chọn timeline khác của chiêu ở Thanh tra. Cách phát khớp game (`fxPlan`): chiêu có timing thật và không phải `__kiem`/`trigger: fx` → `FxRunner.start` (nhiều mốc trúng `skillTiming`), còn lại `startAt` (mốc 0); chiêu diện rộng của Kiếm tu (`AOE_KIEM` của `stagePresenter.ts`) có vùng tâm giữa bầy bia. Track của Thanh thời gian = mốc thật từng sự kiện (`scheduleEvents`), kéo playhead = phát lại rồi Bước tới mốc.

**Thanh tra mô-đun Chiêu** (`ui/dienvo/inspect/FxBenchPanel.tsx`, điều khiển chuẩn `KnobRow`, không phải `tunables()`: không vào bộ chỉnh A/B, không xuất bản vá): timeline, xếp bia, khoảng cách, rồi **trạng thái xem**, mỗi biến đi đúng đường game đang đọc (không đổi logic chiêu):

| Biến | Chỗ game đọc | Bàn thử đặt bằng |
| --- | --- | --- |
| Kiếm Ý (0–5), Kiếm Ấn (0–3) | `FxRunnerEnv.kiemOf` → `KiemCtx.kiemY/marks` (`apps/client/src/game/fx/kiemSkills.ts`; trần 5/3 ở Vạn Kiếm/Truy Hồn) | Phát FX: env của bàn trả thẳng; Trận mô phỏng: bật "Ghim" thì `eng.fxKiem` (sân khấu ghi theo mô phỏng lúc cast) bị bọc trả giá trị ghim |
| Cấp chiêu (1–5) | `FxMsg.lv` → `levelScale` của `methodFx.ts` (FX hướng tu cũ); timeline FX hiện tại KHÔNG đọc, sân khấu idle không gửi | Trận mô phỏng + "Ghim": bọc `eng.onFx` gắn `lv` vào FX của mình |
| Chất lượng FX | `fxQuality()` → `fxTierFor` | `setFxQuality` rồi trả lại `localStorage` (không ghi đè Cài đặt) |
| Phong cách kiếm | `setLongUyenStyle` + `setKiemSwordStyle` (như `bindLongUyenStyle`) | như trên, không ghi Thiết Lập; đóng phòng tập trả về cũ |
| Xem như FX người khác | `mine = false` (hạ một bậc, không rung/chớp/khựng, `fxHierarchy`) | chỉ ở Phát FX |

Dưới đó: thời gian làm nóng, đỉnh của lần phát (draw, lưới FX trong pool, hạt, instance bộ Kiếm tu) và nút **Chạy hết**. Kênh bộ đo (mục Số đo): `fx.mesh`, `fx.particles`, `fx.kiem`, `fx.casts`. Agent: `__dienvo.fx` (`play(id)`, `setView(k, v)`, `setOpts({count, layout, dist})`, `scrub(t)`, `runAll(lib, {quick})`, `report`, `lastWarm`, `peak`).

- **Camera Soi chiêu ở Trận mô phỏng bám mục tiêu thật**: chiêu đẩy lùi (Kiếm Khí Trảm 8–12 m) làm hình nộm ra khỏi khung khi camera canh chỗ đứng gốc; nay khung bao chỗ đứng của nhân vật + vị trí VẼ của từng mục tiêu (`skillFrame` của `viewer.ts`, mục tiêu xa hơn `FOLLOW_MAX` = 16 m tính như ở trần), camera trượt mượt tới đó (điểm nhìn + khoảng cách, giữ hướng). Người dùng xoay/kéo/lăn camera thì thôi bám tới lần dựng khung kế (nút ⌖ Căn tâm). Phát FX không cần: bia khóa tại chỗ.
- **Làm nóng shader**: mở chiêu ở Soi (cả hai cách) thì trước khi dựng sân, bàn thử chạy timeline đó một lần với runner ẩn (env tắt rung/chớp/âm, Kiếm Ý/Ấn tối đa để đi mọi nhánh hình), mỗi 0,25 s gọi `eng.post.compileScene()` (`compileAsync` với frustum culling tắt) trong lúc `eng.compiling` chặn khung, rồi xóa sạch (`kiemFx.clear`). Mỗi timeline làm nóng một lần mỗi phiên. Đo (Vạn Kiếm Quy Tông, Chrome headless WebGPU 1280×720, chờ 36 s sau khi nạp để `checkBlankFrame` của frameLoop thôi chạy): Phát FX khựng lớn nhất sau khi chọn 650 ms → 183 ms (làm nóng mất ~1,3–1,5 s, khung bị chặn trong lúc đó, ngay khi chọn). Trận mô phỏng vẫn còn khựng ~450–650 ms lúc ra chiêu đầu: hồ sơ CPU cho thấy là vật liệu trong suốt KHÁC timeline (dựng node TSL trong `_renderTransparents` của khung render), chưa xử lý ở đây.
- **Chạy hết** (`runAll`): phát lần lượt mọi timeline của Kiếm tu + Lâm Thồn lấy từ Thư viện (`fxCatalog`, `item.fx`, không liệt kê tay), mỗi timeline một lần ở Phát FX, chờ hết rồi ghi một dòng: phát được (nhật ký runner có sự kiện), lỗi console (`errlog`), draw đỉnh, lưới/hạt/kiếm đỉnh, ms làm nóng; bảng ở Thanh tra (chép được dạng markdown). Bản rút gọn (`quick`: mỗi hướng tu một timeline) là bước `fx` của Kiểm toàn bộ; bản đủ chạy trong `pnpm shots dienvo`.

## Sổ núm `tunables()` (DV2-1a)

Hằng số PHẦN HÌNH của client (animation, thân, lò xo, camera, VFX…) khai một lần bằng `tunables()` (`apps/client/src/base/tune.ts`) để chỉnh sống trong phòng tập, không cần sửa code + tải lại.

- **Khai**: ở cấp module, `export const FOOT_PIN = tunables('anim.footPin', { liftOn: { v: 0.045, min: 0, max: 0.2, step: 0.005, unit: 'm', label: 'dienvo.knob.footPin.liftOn' }, … })`. `v` = giá trị gốc (đúng giá trị code đang dùng, hành vi không đổi); `min`/`max` kẹp khi sửa; `kind` suy từ `v` (`num`, `bool`, `enum` cho chuỗi + `options`, `vec3` cho bộ ba số; `color` = số 0xRRGGBB phải khai tường minh); `label` = khóa i18n `dienvo.knob.<nhóm>.<khóa>` ở `vi.ui.json` (thiếu thì UI hiện tên khóa).
- **Đọc**: nơi dùng đọc `FOOT_PIN.liftOn` mỗi khung như object thường (không cấp phát, không gọi hàm). Đừng chép giá trị ra hằng khác lúc nạp module (mất tính sống); đơn vị hiển thị khác đơn vị dùng thì đổi khi đọc, ví dụ góc khai bằng độ (`unit: '°'`) rồi nhân `Math.PI / 180` tại chỗ dùng (`ANIM_CHEST.aimMax`).
- **Cổng**: sổ (`tuneRegistry`) chỉ tồn tại khi `import.meta.env.DEV && FLAGS.dienvo`; ngoài phòng tập và ở bản build `tunables()` chỉ trả object hằng `{khóa: v}`, nhánh sổ bị loại khỏi bundle. Giá trị không bao giờ đổi ngoài phòng tập; lưu/so/xuất qua bộ chỉnh A/B (DV2-1c, mục bên dưới).
- **Nhóm theo mô-đun Thanh tra**: `anim.*` → Nhân vật, `vfx.*` → Chiêu, `mon.*` → Quái, `cam.*`/`stage.*` → Trận. Lô đầu: `anim.footPin` (khóa chân trụ + hạ hông, `game/character/ikpose.ts` `FOOT_PIN`), `anim.chest` (chỉnh ngực #C75, `ktBody.ts` `ANIM_CHEST`: `aimMax` theo độ), `anim.body` (độ đổ thân trên, `ktBody.ts` `ANIM_BODY`: `runLean` rad, `side`/`back` độ, `gain`), `anim.spring` (lọc/trần chung của lò xo cổ/lưng trên, `overlap.ts` `OVERLAP_TUNE`).
- **Quy tắc**: chỉ phần hình ở client. KHÔNG khai núm cho mô phỏng / timing / thưởng (`packages/shared`), cho hằng đi vào giao thức, hay cho hằng shader (cần uniform: làm ở DV2-3). Mỗi nhóm khai một lần; nạp lại module (HMR) thay nhóm tại chỗ và giữ núm đã chỉnh còn hợp lệ.
- **API sổ** (`tuneRegistry`, dùng cho Thanh tra): `groups()`, `get`, `set` (kẹp min/max, sai kiểu thì ném lỗi), `reset(nhóm, khóa?)`, `isDirty`, `on(fn)` (phát khi giá trị đổi). Console/agent: `__dienvo.tune` (`game/dienvo/tune.ts`): `groups('anim.')`, `list('anim.footPin')` (bảng JSON: giá trị, gốc, min/max, đơn vị, nhãn, đã sửa), `set('anim.chest', 'aimMax', 12)`, `reset`, `dirty()`, `resetAll()`.
- **Nguồn code cho bản vá** (DV2-1c): mỗi nhóm một dòng ở `apps/client/src/game/dienvo/tuneSources.ts` (`file` + tên hằng `export const TÊN = tunables('<nhóm>', …)`); `tuneSources.test.ts` quét mọi lời gọi `tunables('…')` trong `apps/client/src` và hỏng nếu thiếu/sai dòng, nên THÊM NHÓM = thêm dòng ở đó (chữ ký `tunables()` không đổi).
- **Thanh tra**: `mountPanel` (`game/dienvo/mount.ts`) gọi `knobHub.setDefault(tuneRegistry)`, nên mô-đun Nhân vật hiện bốn nhóm `anim.*` ở mục Núm (sửa qua `editKnob`, Ctrl+Z hoàn tác, chấm kim khi lệch gốc); mô-đun Trận/Chiêu/Quái còn "sắp có" tới khi có nhóm `cam.`/`stage.`/`vfx.`/`mon.`.

## Thanh tra: núm, hoàn tác, bộ đo (DV2-1b)

Phần chung của Thanh tra ở mọi mô-đun (`apps/client/src/ui/dienvo/inspect/`, giấy ngà, nét mực, kim tuyến cho trạng thái chọn/đã đổi, chỉ token `--u-tm-*`, chữ ≥ 12 px, chuỗi `dienvo.inspect.*`):

- **Tiêu đề đối tượng** (`dienvo-insp-sel`): mô-đun + tên (nhãn Thư viện) + khóa `selKey` của `dvSelection`; chưa chọn thì nhắc chọn ở Thư viện. Bên phải hai nút ↶/↷ kèm số bước hoàn tác/làm lại.
- **Các mục gập** (Núm · Bộ chỉnh A/B (DV2-1c, mục riêng bên dưới) · Số đo · Ghi chú; tiêu đề `dienvo-ib-<mục>`, ruột `dienvo-ib-panel-<mục>`; mục đang mở nhớ ở `localStorage` `dtl.dienvo.insp.blocks`, mặc định Núm + Số đo):
  - **Núm**: các nhóm của nguồn núm thuộc mô-đun đang mở, lọc theo tiền tố (`anim.*` Nhân vật, `vfx.*` Chiêu, `mon.*` Quái, `cam.*`/`stage.*` Trận; Vật phẩm/Kiểm không có). Ô tìm không dấu (dùng chung `norm`/`terms`/`matchAll` của `palette.ts`) theo nhãn, khóa, id nhóm. Mỗi nhóm: id, "n đã đổi", nút ↺ đặt lại cả nhóm. Mô-đun chưa có nhóm nào: "sắp có" (`dienvo-insp-soon`); số đo và ghi chú vẫn dùng được.
  - **Số đo**: xem Bộ đo bên dưới.
  - **Ghi chú**: ô chữ theo đối tượng đang chọn (khóa `dtl.dienvo.note.<selKey>`, chưa chọn thì `mod:<mô-đun>`), lưu khi gõ, tối đa 4000 ký tự, bọc try/catch.
- **Bộ điều khiển chuẩn** (`apps/client/src/ui/dienvo/inspect/controls.tsx`, phép tính thuần ở `apps/client/src/ui/dienvo/inspect/num.ts`), loại lấy từ `kind` hoặc suy từ giá trị gốc (`kindOf`):
  - số: thanh trượt (khi có min và max) + ô số (Enter/rời ô áp và kẹp, Esc bỏ, ↑/↓ một bước, Shift = 1/10, nhận dấu phẩy thập phân) + đơn vị; **kéo ngang trên nhãn** để chỉnh nhanh (4 px một bước, Shift = 1/10 bước). Bước mặc định = 1/100 khoảng min–max làm tròn về lũy thừa 10.
  - màu (`kind: 'color'`, số 0xRRGGBB): CHỈ chọn trong 32 ô của `assets/palette.json`, không có bảng màu tự do; giá trị gốc ngoài bảng vẫn hiện (mã hex + "ngoài bảng").
  - danh sách (`options`), bật/tắt (công tắc ngọc của kit), vec3 (ba ô X/Y/Z, nhãn trục kéo được).
  - Hàng núm (`dienvo-knob`, `data-knob="<nhóm>/<khóa>"`, `data-dirty`): đã đổi so với giá trị gốc thì viền kim bên trái + **chấm kim** (`dienvo-knob-dirty`) + nút ↺ đặt lại núm đó. Nhãn = khóa i18n `dienvo.knob.*` của spec, thiếu thì tên khóa.
- **Nguồn núm trừu tượng** (`apps/client/src/ui/dienvo/inspect/source.ts`): interface `KnobSource` (`groups/get/set/reset/isDirty/on`) khớp `tuneRegistry` của sổ núm (DV2-1a, base/tune.ts), nên Thanh tra không phụ thuộc cứng. `knobHub` (`__dienvo.knobs`) giữ nguồn đang dùng: `setDefault(src)` đặt sổ núm thật, `use(src|null)` thay tạm, `demo()` = nguồn mẫu một nhóm `stage.mau` đủ năm loại điều khiển (không gắn vào game, chỉ để kiểm Thanh tra khi sổ chưa có nhóm cho mô-đun Trận). `memKnobSource` = nguồn trong bộ nhớ cùng hành vi hợp đồng (kẹp min/max, phát sự kiện) cho test. Sửa núm luôn qua `editKnob`/`resetKnob`/`resetGroup` (sửa qua nguồn + ghi một bước hoàn tác).
- **Hoàn tác** (`apps/client/src/game/dienvo/undo.ts`, `dvUndo` = `__dienvo.undo`): mọi lần sửa núm (kể cả đặt lại) là một bước; các lần sửa liên tục cùng núm (kéo thanh trượt/nhãn, giữ ↑/↓) **gộp thành một bước** tới khi thả chuột/Enter/rời ô (`seal`) hoặc ngừng quá 800 ms; kéo đi rồi về đúng chỗ cũ thì không để lại bước rỗng; đặt lại cả nhóm = một bước. Ctrl/⌘+Z hoàn tác, Ctrl/⌘+Shift+Z hoặc Ctrl/⌘+Y làm lại (đọc cả `code` cho bố cục bàn phím khác); không bắt khi đang gõ trong ô chữ/số/ghi chú (thanh trượt, công tắc vẫn tính); ngăn rỗng thì để trình duyệt xử lý. Sâu tối đa 200 bước (bỏ bước cũ nhất); sửa mới xóa nhánh làm lại; lúc phát lại undo/redo, lần `set` do bước gây ra không ghi thành bước mới.
- **Bộ đo** (`apps/client/src/game/dienvo/probe.ts`, UI `apps/client/src/ui/dienvo/inspect/ProbePanel.tsx`, `__dienvo.probe`): đăng ký kênh theo tên (`channel(name, read(dt), unit)`), lấy mẫu mỗi khung rAF vào bộ đệm vòng `Float32Array` cấp một lần (3600 mẫu = 60 s ở 60 fps; tràn thì giữ mẫu mới nhất; khung đầu chỉ lấy mốc thời gian; không cấp phát trong khung). Gắn sẵn hai kênh mẫu từ số đo của chân: `frame` (ms giữa hai khung rAF) và `draw` (draw call của khung vừa vẽ). Nút **Đo 1 giây**, **Bắt đầu/Dừng đo**, **Ghim A**; mỗi lần dừng là một lần chạy: B = lần mới nhất, A = lần trước (hoặc lần đã ghim, để so trước/sau khi chỉnh núm). Bảng tb/p95/max của A và B (p95 hạng gần nhất), đồ thị nhỏ từng kênh (SVG, ≤ 120 điểm, max theo ô để giữ đỉnh giật khung; A nét mực, B nét ngọc; chỉ vẽ lại khi lần chạy đổi), **Chép CSV** (cột `frame`, `A:<kênh>`, `B:<kênh>`) và **Chép bảng** markdown (kèm Δ p95); clipboard bị chặn thì hiện ô chữ để tự chép. Agent: `await __dienvo.probe.run(1000)`, `summary()`, `csv()`, `markdown()`, `start()`/`stop()`, `pinA()`.

## Bộ chỉnh A/B, xuất, ghi JSON (DV2-1c)

Mục gập **Bộ chỉnh A/B** của Thanh tra (giữa Núm và Số đo, mọi mô-đun; UI `apps/client/src/ui/dienvo/inspect/PresetPanel.tsx`, logic `apps/client/src/game/dienvo/presets.ts`, `__dienvo.presets`, chuỗi `dienvo.preset.*`):

- **Bộ chỉnh** = ảnh chụp các núm ĐANG LỆCH GỐC của sổ núm (`{ k: { nhóm: { khóa: giá trị } } }`) + thay đổi JSON sống chưa lưu (`j: { đường dẫn: [[con trỏ JSON, giá trị]…] }`). Áp một bộ chỉnh: núm có trong bộ về đúng giá trị đã lưu, mọi núm khác về gốc, file JSON trong bộ = bản đĩa + đúng các thay đổi, file đang sửa mà bộ không có thì bỏ sửa; là **một bước hoàn tác** (Ctrl+Z về đúng trạng thái trước khi áp). Giá trị đã lưu mà nhóm/núm không còn, sai kiểu, ngoài min–max hoặc ngoài `options` thì **bỏ qua kèm cảnh báo** (khung "Bỏ qua n giá trị" + `console.warn`), không ném, không kẹp.
- **Bộ chỉnh có tên**: ô tên + Lưu (trùng tên thì ghi đè); mỗi dòng Áp · →A · →B (gán vào khe, chưa áp) · Nhân bản (`tên (2)`) · Đổi tên (Enter/Esc, tên trùng/rỗng bị từ chối) · Xóa. Nhớ ở `localStorage` `dtl.dienvo.presets` (bọc try/catch; dữ liệu hỏng thì bỏ phần hỏng).
- **Khe A/B** (`dtl.dienvo.ab`): Lưu vào A / Lưu vào B = chụp trạng thái hiện tại vào khe và chọn khe đó; bấm khe = áp. **Phím `\`** (cả theo `code` `Backslash`; không bắt khi đang gõ trong ô chữ/số, không kèm Ctrl/⌘/Alt) đổi sang khe kia: đang ở một khe thì sửa từ lúc vào khe được giữ vào khe đó trước khi đổi (như A/B của plugin âm thanh), khe đích trống thì không làm gì. **So A/B**: chạy bộ đo cùng kịch bản cho từng khe (áp A → chạy lại trận bằng `Transport.restart` → đo 1 s → ghim A → áp B → chạy lại → đo), bảng A/B ở mục Số đo (A = khe A, B = khe B), xong trả về trạng thái trước (không ghi hoàn tác).
- **Xuất**: **Chép bản vá hằng số** = mỗi núm lệch gốc một dòng `apps/client/src/game/character/ikpose.ts: FOOT_PIN.liftOn = 0.05` (sửa `v` của khóa đó trong spec `tunables()`; màu `0xRRGGBB`, vec3 `[x, y, z]`; nhóm chưa có dòng ở `tuneSources.ts` thì dòng bắt đầu bằng `?:`), mỗi thay đổi JSON chưa lưu một dòng `packages/content/data/fx/<id>.json: events[2].scale = 1.4`. **Chép URL kịch bản** = URL chia sẻ của `scene.ts` (giữ mọi tham số cũ) + `sel=<loại>:[<chủ>:]<id>` (đối tượng đang chọn) + `tune=<base64url của JSON núm lệch gốc>` (chỉ khi có núm lệch gốc; đọc tối đa 16 000 ký tự). URL **chỉ mang núm**: sửa JSON sống chưa lưu KHÔNG đi theo link (link chia sẻ là dữ liệu lạ; tự vá JSON khi mở link thì một cú Lưu vào JSON sau đó sẽ ghi nó xuống file thật), `j` tự chèn vào URL bị bỏ, chép URL khi đang có sửa JSON thì có dòng nhắc; muốn chuyển sửa JSON thì lưu file hoặc dùng bản vá hằng số. Mở URL đó: kịch bản dựng như cũ, núm áp lại (không ghi hoàn tác; kẹp min–max, sai kiểu bị bỏ), đối tượng được chọn (cảnh: chỉ đánh dấu, không dựng lại trận). URL cũ không có `tune`/`sel` mở như trước. Clipboard bị chặn thì hiện ô chữ để tự chép.
- **Dữ liệu lạ** (bộ chỉnh ở `localStorage`, `tune` của URL): khóa nhóm/núm và đoạn con trỏ JSON `__proto__`/`constructor`/`prototype` bị bỏ (`parseSnap`, `safePtr`), phần JSON chỉ nhận file sửa sống được; `setAt` (liveData.ts) chỉ đi qua thuộc tính riêng (`Object.hasOwn`), không tạo khóa chưa có ở file gốc (mảng: sửa chỉ số có sẵn hoặc nối cuối); `jsonDiff` bỏ qua các khóa đó. Test ở `presets.test.ts`, `liveData.test.ts`.
- **JSON sống** (`apps/client/src/game/dienvo/liveData.ts`, `__dienvo.liveJson`; `__dienvo.live()` vẫn là trạng thái trận): sửa giá trị trong file `packages/content/data/**.json` loại nạp lại tức thì được (timeline FX, pose chiêu, cảnh mẫu, i18n) ngay trên trang: `await __dienvo.liveJson.edit('packages/content/data/fx/<id>.json', '/events/0/t', 0.2)` đọc file qua cổng dev, vá dữ liệu đang chạy bằng `applyHotData` (như sửa file tay), theo dõi bản vá so với đĩa (`patches(path)`, `dirtyPaths()`), `revert(path)` bỏ sửa. Mô-đun Chiêu/Quái… của các PR sau gọi API này cho núm dữ liệu.
- **Lưu vào JSON**: dòng "JSON sống" ở đầu Thanh tra CHỈ hiện khi đối tượng đang chọn đến từ file JSON (`sourcesOf`: chiêu → các file timeline FX `data/fx/<id>.json`), mỗi file: số thay đổi chưa lưu, nút Lưu vào JSON (tắt khi không có gì để lưu), ↺ bỏ sửa. Lưu = POST qua cổng dev, xong `handleHotUpdate` của plugin gửi `dtl:data` và trang vá lại như khi sửa file tay (phòng tập nghe `dtl:data` bằng `installLiveHot`, thay bộ nghe của editor cũ đã gỡ).
- **Cổng dev `GET/POST /__dienvo/json`** (`apps/client/dtlHotData.ts`, plugin Vite `apply: 'serve'`: KHÔNG có ở `vite build`/`vite preview`): chỉ nhận khi địa chỉ socket là loopback (`127.0.0.1`/`::1`/`::ffff:127.0.0.1`, không đọc header chuyển tiếp; mở trang bằng IP LAN thì bị từ chối), Host là `localhost`/`127.0.0.1`/`[::1]` (chặn DNS rebinding), Origin (POST bắt buộc) CÙNG origin với Host (trang localhost ở cổng khác, kể cả `vite preview`/server game, bị chặn: middleware `cors` của Vite chạy trước và tự trả preflight cho mọi origin localhost nên không dựa vào preflight; phản hồi gỡ `Access-Control-Allow-Origin`), `Sec-Fetch-Site` nếu có phải `same-origin`; POST cần `x-dtl-lab: 1` + `application/json`, phương thức khác 405. Đường dẫn: chỉ ký tự `[A-Za-z0-9_./-]` (chặn `%2e%2e`, `\`, `C:`, NUL, luồng NTFS), không đoạn rỗng/`.`/`..`, chỉ file nạp lại tức thì được (`fx/*.json`, `poses/*.json`, `lab/scenes.json`, `i18n/vi(.ui).json`; dữ liệu luật chơi như `monsters.json`/`idle/*` không ghi được), sau `path.resolve` và `realpath.native` (giải symlink/junction, đúng hoa/thường trên đĩa) vẫn trong thư mục dữ liệu và trùng từng ký tự với đường gửi lên, file phải có sẵn (không tạo file mới). Thân ≤ 2 MB (vượt khi đang đọc thì 413 + cắt kết nối), lồng ≤ 64 tầng, JSON hợp lệ, giữ đúng kiểu cấp trên cùng + `id`/`skill` của file gốc, qua `hotDataError` (`packages/content/src/hot.ts`, cùng luật với `applyHotData`). File đổi trên đĩa trong lúc chờ kiểm → 409 (không đè bản sửa tay). Nội dung như cũ thì không ghi; ghi nguyên tử (file tạm cùng thư mục rồi `rename`), giữ thụt lề + dòng cuối của file gốc và số `X.0` kiểu Python ở đúng chỗ (390/396 timeline FX ghi lại y từng byte; file viết gọn tay kiểu mảng một dòng thì bị trải ra). `/__lab/layout` dùng cùng cổng loopback/Host/Origin. Đã qua soát `netcode-reviewer` (DV2-1c). Test: `apps/client/dtlHotData.test.ts`.

## Hình vỏ theo concept (DV2-V)

Vỏ được vẽ lại cho khớp concept `dv2-1-shell` / `dv2-4-monster`. Chỉ đổi phần NHÌN và nối vào chức năng đã có; chức năng chưa có hiện thành nút khóa mờ, tooltip "<tên>: sắp có" (`dienvo.bar.soon_of`).

- **Trang trí mực** (`ui/dienvo/shell/Deco.tsx`):
  - Tranh mực là SVG thủ tục (hạt giống mulberry32, `currentColor`, `aria-hidden`), không thêm file ảnh: tùng mực + núi xa trên thanh trên, trúc + núi chân cột Thư viện, núi chân Thanh tra, vệt mực sau tiêu đề cột (`TitleWash`).
  - Bộ icon nét mực `DvIco` cho thanh trên, Thư viện, công cụ sân và Thanh thời gian; `eventIco(type)` đổi loại sự kiện FX ra icon.
  - Giấy: thanh, cột và chân có vân `--tm-img-tex_paper` (đặt bởi `installTmKit`). Tiêu đề dùng chữ có chân (`--u-tm-font-head`). Mô-đun đang chọn tô kim tuyến đặc.
- **Thanh trên** (`ModuleBar`, khi có `ctx` và vỏ mở), cụm phải (testid `dienvo-bar-*`):
  - **Cảnh**: chọn mục cảnh của Thư viện Trận, áp giống bấm ở Thư viện (`pickItem`); ẩn ở `?dienvo=gm`.
  - **Bộ chỉnh**: liệt kê bộ chỉnh đã lưu (DV2-1c), chọn = Áp (một bước hoàn tác, như nút Áp ở mục Bộ chỉnh A/B); chưa có bộ nào thì mờ.
  - Icon **Mở**: mở palette Ctrl/⌘+K.
  - Icon **Lưu**: chép liên kết kịch bản, như Chia sẻ.
  - Icon **Chạy**: chạy Kiểm toàn bộ (`startCheck`/`useCheckBusy` ở `CheckButton.tsx`).
  - Nút thu gọn cột thành icon + phím.
- **Thư viện**:
  - Số đếm đặt trong ô bo; mỗi nhóm có icon của loại mục.
  - Dòng con thụt vào, có nét nối.
  - Mục đang chọn nền kim tuyến, ★ kim.
  - Ô tìm có icon kính lúp và nút xóa.
  - Ba nút Thêm/Nhân bản/Xóa khóa mờ.
- **Ô sân**:
  - Khung mực xanh thẫm `--u-tm-frame`, bo góc; phần giấy quanh ô do bóng đổ 100vmax của ô sân tô.
  - Nút chế độ sân hình viên thuốc; nút đang chọn viền kim tuyến.
  - Góc phải là **công cụ sân** (`StageTools.tsx`):
    - Dời (kéo trái = dời; `DvCamera.leftPan` → `bindFreeCam(…, leftPan)`).
    - Xoay (kéo trái = xoay, mặc định).
    - Căn tâm (`DvViewer.reframe()`).
    - Lưới (`DvViewer.setGrid`; uniform `gridK` của `SoiSet`, tắt thì còn trục mờ).
    - Dời và Xoay khóa khi không ở camera Tự do; Căn tâm và Lưới chỉ dùng ở Soi.
  - **Trục số mét** dọc mép lưới:
    - Cách tính (`game/dienvo/axes.ts`, `axisTicks`): bắn tia qua mép dưới/phải ô sân xuống sàn, chiếu các mốc chẵn trở lại màn hình.
    - Vẽ bằng 36 thẻ DOM dùng lại (0 draw), lọc số chen nhau (cách ≥ 24 px).
    - Trục sâu tới ±12 m. Số 0 nằm ngang tâm lưới (chỗ đứng nhà của đối tượng), không theo người lao tới.
- **Hình nộm gỗ** (`game/dienvo/woodDummy.ts`, chỉ ở Soi nhân vật/clip/chiêu):
  - Cọc luyện công dựng thủ tục: thân, hai tay chữ V, tay giữa, chân gập, đai dây, chân chữ X có thanh chống.
  - Một lưới gộp có màu đỉnh + một vật liệu node TSL vân gỗ, nên mỗi cái 1 draw (+ bóng).
  - Nó thay PHẦN HÌNH của quái thử: `Entities.monSwap` (null ngoài phòng tập) ẩn model, bảng tên và thanh máu; mô phỏng không đổi.
  - Hình nộm đi theo vị trí vẽ của model (bị đẩy lùi thì lùi theo) và quay mặt về nhân vật.
  - Không có vòng đỏ (đỏ chỉ dành cho vạch báo của địch). Dấu cộng dồn nhỏ trên đầu vẫn hiện vì có ích khi thử chiêu.
- **Thanh thời gian**:
  - Transport là các ô vuông mực; Chạy/Dừng gộp một nút, ô kim tuyến khi đang chạy.
  - Đồng hồ dạng `00:02,400 / 00:06,000` (`timecode`), tốc độ là ô chọn `×1,00`.
  - Thước có vạch phụ (`minorTicks`).
  - Mỗi hàng: mắt (ẩn/hiện thanh của hàng, chỉ phần nhìn), khóa (khóa mờ, DV2-3), số thứ tự, icon loại sự kiện, tên.
  - Thanh màu kim / ngọc (`--u-tm-celadon`) / xám; playhead kim tuyến có núm tam giác.
- **Thanh tra**:
  - Đầu cột có công tắc A/B (`dienvo-insp-ab-A|B`): bấm = áp khe đó (`DvPresets.use`), khe đang dùng tô kim; khe trống thì mờ (lưu khe ở mục Bộ chỉnh A/B).
  - Tiêu đề mục có icon và mũi tên gập.
  - Thanh trượt mảnh kim tuyến, núm tròn, ô số bo góc, chấm kim "đã đổi".
  - Không hiện chỉ số mô phỏng mới (ATK/HP…); nếu sau này có thì CHỈ ĐỌC.
- **Chân**:
  - Chấm tròn ngọc/hổ phách, vạch ngăn mảnh.
  - Thêm **bộ nhớ** (heap JS, `performance.memory`, chỉ Chromium; không có thì ẩn). Không có CPU% vì trình duyệt không cho đọc rẻ.
- **Token mới** (`ui/u2/tokens.css`): `--u-tm-frame`, `--u-tm-gold-soft`, `--u-tm-celadon`, `--u-tm-ok-dot`, `--u-tm-font-head`, `--u-tm-font-body`.
- **Bo góc**: CSS vỏ chỉ bo qua `--dv-r`/`--dv-r-s`/`--dv-r-pill` (test `shell.test.tsx`, `inspect.test.tsx`).
- **Màn 701–1366 px**: bỏ núi xa và nhãn chữ của ô Cảnh/Bộ chỉnh, ô chọn hẹp lại. **701–1300 px** (1280×720): bỏ thêm tùng mực; mô-đun "sắp có" chỉ mờ, chú thích ở tooltip.
- **Màn ≤ 700 px**: ẩn tranh mực và cụm công cụ thanh trên; ngăn kéo đáy giữ như cũ.
- **Khác concept, có chủ ý**:
  - Không vòng đỏ dưới hình nộm.
  - Chữ tiếng Việt qua i18n.
  - Nhân vật là model v4 thật, không phải tranh AI.
  - Sân Soi là nền trung tính, không có sân gạch, cổng hay núi.
  - Thư viện chưa có nhóm con lồng nhau, vì dữ liệu Thư viện chỉ có một cấp.

## Kiểm toàn bộ (Đ4)

Hai cách chạy cùng một trình tự: Soi mỗi loại đối tượng (nhân vật, clip, chiêu, quái, Ải Chủ, món đồ; DV2-0c) → Thanh thời gian (Dừng → Bước 1 → đồng hồ tăng đúng 1/60 s ± 0,002) → Clip ba model (DV2-2a, bước `anim`: Soi `attack`, ba model nạp, tua tới mốc trúng, mọi model đúng mốc) → các đấu trường phát lại (Hình nộm, Thí Luyện, Quái, Ải Chủ, Tháp, Luận Đạo) → mọi mục của Thanh tra (mô-đun Trận) → Thư viện của Chiêu, Nhân vật, Quái, Vật phẩm (chọn mục đầu: lựa chọn đúng mô-đun và viền chọn hiện; mục không phải cảnh đưa sân sang Soi) → Thanh tra (DV2-1b, bước `insp`: đổi núm số đầu của mô-đun Trận qua `editKnob` → đã đổi + chấm kim hiện → hoàn tác về giá trị cũ, ngăn về độ sâu cũ; bộ đo 1 s có mẫu; sổ núm chưa có nhóm `cam.`/`stage.` thì dùng tạm nguồn mẫu; logic `apps/client/src/ui/dienvo/inspect/selfCheck.ts`) → Bộ chỉnh (DV2-1c, bước `ab`: núm số đầu của sổ núm thật → Lưu vào A → đặt lại → Lưu vào B → phím `\` thật ba lần đúng giá trị từng khe → bản vá có dòng của núm → URL kịch bản đọc lại đúng bộ chỉnh; xong trả núm, khe, ngăn hoàn tác về như cũ; `abCheck`) → Phát FX (DV2-3a, bước `fx`: Chạy hết rút gọn, mọi timeline phát được và 0 lỗi console) → Chơi tay (tải lại trang) → mục Chơi tay, Thời gian/Camera, HUD ở Chơi tay.

- **Nút Kiểm toàn bộ** (hàng công cụ cạnh Chia sẻ kịch bản, đầu Thanh tra mô-đun Trận): chạy ngay trong trình duyệt, mỗi bước ghi lỗi console/trang mới (`game/dienvo/errlog.ts` bọc `console.error` + sự kiện `error`/`unhandledrejection`, chỉ phòng tập), draw call/tam giác (> 0, thay cho đo khung đen), lỗi dựng trận, đúng đấu trường, mục đã mở và thật sự hiện (bước mục gọi `DvShell.openSec`: về mô-đun Trận, mở Thanh tra, mở mục); xong thì hiện tóm tắt "n/N bước qua · k lỗi console" và từng bước hỏng. Đổi sang/ra Chơi tay phải tải lại trang: tiến độ giữ ở `sessionStorage` `dtl.dienvo.check` (bọc try/catch) và tự chạy tiếp khi vỏ gắn lại (`useCheckResume` ở `Workbench`: trang tải lại vào Soi có thể mở mô-đun khác Trận, nơi không có nút). Kết quả cũng ở `window.__dienvoCheck`. Logic thuần + test: `game/dienvo/check.ts`.
- **`pnpm shots dienvo --out <thư mục> [--renderer webgl2] [--style thuymac|goc] [--level 20] [--nocheck 1] [--nofx 1]`** (`tools/perf/src/scenarios/dienvo.ts`): tự chạy `pnpm dev` với DB tạm (cổng `PORT`/`CLIENT_PORT`, mặc định 2675/5175), mở `?dienvo=1&field=soi&mute=1` (Chrome `--mute-audio`), trước hết kiểm vỏ (bấm đủ 6 mô-đun: Thanh tra mô-đun chưa có phải hiện "sắp có", Thư viện có cây ở mọi mô-đun trừ Kiểm; phím 1/2/3 thu gọn rồi mở lại ba cột; ảnh `<renderer>-shell.png`), rồi Soi mỗi loại đối tượng (ảnh `<renderer>-soi-<loại>.png`) và bước Thanh thời gian (bấm Dừng, Bước, so `data-clock`; ảnh `<renderer>-time.png`), rồi Thư viện (mỗi mô-đun Chiêu/Nhân vật/Quái/Vật phẩm bấm mục đầu, kiểm `__dienvo.selection` + viền chọn; tìm "kiem" ở Chiêu phải ra mục; ảnh `<renderer>-lib.png`; `__dienvo.select('scene','dummy')` về Hình nộm, sân sang Phát lại), rồi Thanh tra (DV2-1b: mọi mô-đun có tiêu đề đối tượng + mục Núm; ở Trận bấm ↑ trong ô số của núm số đầu → chấm đã đổi, Ctrl+Z về gốc, Ctrl+Y làm lại, Ctrl+Z; hai lần Đo 1 giây → bảng A/B có mẫu; sổ núm chưa có nhóm Trận thì nguồn mẫu; ảnh `<renderer>-insp.png`), rồi sổ núm thật (DV2-1a: đủ bốn nhóm `anim.*`; mô-đun Nhân vật bấm ↑ ở núm `anim.footPin/liftOn` → chấm đã đổi và `FOOT_PIN.liftOn` của module game, nạp lại bằng `import()` của Vite, đổi theo → Ctrl+Z về gốc; ảnh `<renderer>-tune.png`), rồi bộ chỉnh + JSON sống (DV2-1c: mô-đun Nhân vật, đổi `anim.footPin/liftOn` → Lưu vào A → đặt lại → Lưu vào B → phím `\` ba lần, `FOOT_PIN.liftOn` của module game đúng giá trị từng khe → bản vá có dòng `FOOT_PIN.liftOn` → mở URL kịch bản (tải lại) áp lại đúng; ảnh `<renderer>-ab.png`; chọn chiêu có FX → dòng Lưu vào JSON hiện, sửa sống `/events/0/t` → hàng báo 1 thay đổi + nút Lưu bật → ↺ bỏ sửa, ảnh `<renderer>-live.png`; cổng `/__dienvo/json`: `..`, ngoài `data/`, `monsters.json` (không nạp nóng), `%2e%2e` trả 400, Origin cổng khác trả 403 (gọi bằng `page.request` để mã 4xx cố ý không thành lỗi console), ghi lại y nguyên trả `unchanged` (không ghi đĩa); rồi mở lại URL ban đầu), rồi bàn thử FX (DV2-3a, bỏ bằng `--nofx 1`: Soi chiêu → bấm Phát FX, bia 3 rồi 30, ảnh `<renderer>-fx-n3/n30.png`; ba timeline (đầu của Kiếm tu, của Lâm Thồn, một bản không `__kiem`) dừng đúng mốc trúng bằng `fx.scrub`, ảnh `<renderer>-fx-hit-<id>.png` kèm % điểm ảnh độ sáng ≥ 250 (`glarePct`, cách đo #C80) và draw; rồi Chạy hết bản đủ, bảng vào `report.md`/`report.json` (`fx`), timeline không phát hoặc có lỗi console = hỏng; ảnh `<renderer>-fx-runall.png`), rồi mỗi bước một ảnh `<renderer>-<bước>.png` (mở mục như người dùng: mô-đun Trận → bấm tiêu đề mục nếu đang gập), đo khung đen bằng ảnh thật (`tools/perf/src/lib/blackcheck.ts`), gom lỗi console theo bước, rồi bấm nút Kiểm toàn bộ (bỏ bằng `--nocheck 1`) và chụp `<renderer>-check.png`. Ghi `report.json` + `report.md`; thoát khác 0 khi có lỗi console, khung đen hoặc bước Kiểm toàn bộ hỏng. Không ghi tên kịch bản (`pnpm shots --out …`) cũng chạy kịch bản này.
====

## Chơi tay (Đ3)

Đấu trường **Chơi tay** (nút ở nhóm Cảnh, hoặc "Vào Chơi tay" ở mục Chơi tay): tải lại trang với `?play=action` vì đổi loại sân khấu (`IdleStage` ↔ `ActionStage`) cần khởi tạo lại; chọn đấu trường phát lại từ Chơi tay cũng tải lại trang (`Scene.set` → `shareUrl`). `frameLoop.ts` (`startActionLab`) dựng `ActionStage` với kế hoạch cục bộ (`localPlan`, build tham chiếu, không server, không thưởng) rồi gắn bảng qua `mountDienVoAction`; bảng dựng lại ngay trận theo kịch bản (hướng tu, cấp, Ải, Tầng, Cày Tầng/Ải Chủ, hạt giống). Trận kế lặp lại đúng kịch bản.

Núm ở mục Chơi tay (`apps/client/src/game/dienvo/action.ts`, UI `ActionGroup.tsx`), chỉ ở client:

- **Bất tử** (giữ máu mình đầy mỗi bước), **Hồi chiêu tức thì** (mỗi bước xóa hồi chiêu + đầy linh lực), **Hồi chiêu ngay** (một lần).
- **Hạ hết quái** (qua `kill` của mô phỏng: đếm số giết, cue chết; Ải Chủ chết là thắng), **Qua đợt** (bỏ quái chờ sinh của đợt hiện tại rồi hạ hết; mô phỏng tự mở đợt kế).
- **Tự động** (công tắc của HUD, chỉ kho trạng thái, không ghi Thiết Lập), **Tự lái** (`ActionStage.autopilotOn`: AI chạy né vạch, áp sát).
- **Biển Quái** (H2; cũng bật bằng `/?mute=1&dienvo=1&play=horde`): dựng lại trận bằng kế hoạch bầy quái `hordePlan()` (quái lính THẬT của `HordeSim`, vẽ bằng VAT; tinh anh/Ải Chủ như cũ). Các núm khác dùng được như thường; "Hạ hết quái" dọn cả quái lính. Bật Biển Quái thì có thêm **Mốc thử** (H7): `Người mới · Ải 1` (ai_nk_1 Tầng 1 cấp 1), `Ải trung · Tầng 10` (ai_kd_1 cấp 22), `Ải cao · Tầng 20` (ai_ds_2 cấp 50), đúng ba hàng của `pnpm idle:balance --horde`; bấm là đặt Ải/Tầng/cấp của kịch bản rồi dựng lại trận (build tham chiếu, `DV_HORDE_PRESETS`). Dòng phụ thêm giây, quái lính sống / đỉnh, máu thấp nhất (`ActionStage.report()`), và tổng quái tính cả quái lính. Console: `__action.report()`, `__action.horde()` (lớp vẽ), `__action.feel()` (lớp nhịp). Xem [`horde.md`](horde.md), mục "Chơi thử G2".
- **Mật độ quái** ×0,5/×1/×2/×3 (nhân số con mỗi nhóm và trần quái sống) và **Từ đợt** n: dựng lại kế hoạch (`densify`, `jumpWave`).
- Dòng phụ: đợt hiện tại/tổng, quái sống, số giết.

Cách làm: `ActionStage.devPre` (null ở game thật) được gọi trước mỗi bước 30 Hz; lệnh một lần (hạ hết, qua đợt, hồi chiêu ngay) xếp hàng và chạy ở bước kế (đang Dừng thì chờ tới khi bước). Trường nội bộ của `ActionSim` đọc qua `SimGuts` (chỉ phòng tập dùng); `packages/shared` không đổi.

Thời gian (tốc độ/Dừng/Bước) dùng chung `eng.timeScale`/`eng.stepLeft` nên mô phỏng 30 Hz, VFX và animation chậm/dừng cùng nhau; không có Lặp (trận kế luôn chạy), Phát lại = dựng lại kịch bản. Camera: chỉ **Tự do** (`ActionStage.camOverride`; lăn chuột zoom camera tự do thay `FollowCam`), Về gốc = camera bám theo của game; hướng chạy WASD theo góc camera đang dùng. Mục HUD: bắn số, banner, cut-in thử vẫn dùng được; cut-in thật và Tới hết trận chỉ có ở sân khấu phát lại.

## Biển Quái: bầy quái giả (spike H0)

`/?mute=1&dienvo=1&play=action&crowd=<0–1000>[&crowdMon=<id quái>][&crowdLod=0|1|2]` hoặc nhóm **Biển Quái** ở mục Chơi tay (cỡ bầy 0/150/300/500/1000, Camera xa): sinh n con quái GIẢ quanh người chơi (ở sân khấu phát lại: quanh điểm nhìn của camera), vẽ bằng texture hoạt ảnh đỉnh + một draw call (`apps/client/src/render/crowd/`), lái bằng CPU (`game/dienvo/crowdSteer.ts`), trúng đòn/chết giả theo nhịp để thấy chớp mực và tan mực. Chỉ để đo cổng G1 của kế hoạch Biển Quái: không phải thực thể của `ActionSim`, không va chạm, không sát thương. Console: `__dienvo.crowd` (`set(n, mon, lod)`, `setFar(on)`, `stats()`). Đo: `pnpm shots horde`. Chi tiết và số đo: [`horde.md`](horde.md).

## Màn UI (Đ3)

Mục Màn UI mở tab mới ở trang xem UI idle (`?ui=idle&mute=1`, API cục bộ + save mẫu, `apps/client/src/ui/idle/mount.tsx`; giữ `renderer`/`style`): Đột Phá (`dotpha=<cấp phòng tập>`), Thu Hoạch offline (`offline=8`), Tu Luyện, Linh Bạn (mở mục Linh Bạn ở Tu Luyện), Luyện Bảo, Bảo Các (`tab=shop`), Nhiệm vụ (bấm Nhiệm vụ ở màn chính), Thiết Lập (`tab=settings`), Chọn Ải, Thiên Thử/Luận Đạo, HUD trận Ải Chủ (`battle=boss`). Trang xem nhận thêm `tab=shop|settings|home` từ Đ3 (`fromLegacyTab` ở `ui/idle/shell.ts`). URL dựng ở `game/dienvo/uiScreens.ts`.

## Các nhóm điều khiển

### Cảnh và nhân vật

Nhóm Cảnh: đấu trường Hình nộm / Thí Luyện (Ải + Tầng) / Quái / Ải Chủ (chỉ Tầng có boss) / Tháp (tầng 1–300) / Luận Đạo (hai lượt, Phân Ảnh); hướng tu Kiếm tu/Lâm Thồn; cấp 1–100; chiêu thử (theo `idleSkillPool` của hướng + cấp) và 1–5 hình nộm. Đổi tham số là dựng lại trận ngay (`game/dienvo/scene.ts`: `buildRuns` dùng `mockRun`/`mockLab`/`mockPvp` và `towerBattle`).

- **Chiêu thử** chỉ hiện và chỉ được áp ở đấu trường Hình nộm, Quái, Ải Chủ (`DV_SKILL_ARENAS`: ép phe ta chỉ còn chiêu đó); Thí Luyện/Tháp/Luận Đạo dùng build tham chiếu, không có chiêu ẩn bị ép. Đổi hướng tu hoặc hạ cấp làm chiêu đang chọn không còn thuộc hướng/cấp thì về Mặc định, dựng lại trận và hiện thông báo (tên chiêu/hướng tu đọc được, không phải id).
- **Lỗi** (Tầng không có Ải Chủ, quái không có…): giữ trận cũ, bảng quay về kịch bản đang phát (`Scene.running`), thông báo qua i18n `dienvo.err.*`. Đổi nhanh (kéo thanh cấp) chỉ lượt dựng mới nhất được đẩy lên sân khấu.
- **Dòng trận đang phát** (`dienvo-run`) đổi mỗi lần dựng trận thành công: đấu trường · hướng tu · cấp · chi tiết (`runLabel`); ở `?dienvo=gm` là nhãn trận server đẩy.
- Nhóm Hiển thị (tải lại trang vì là cờ URL): model low-poly/thường (`?chr=hi`), WebGPU/WebGL2 (`?renderer=`), chất lượng VFX (`?fxq=`). Nút đang sáng = lựa chọn ĐANG chạy (`activeDisplay` trong `apps/client/src/game/dienvo/meters.ts`: renderer thật, kể cả khi WebGPU đã tự lùi WebGL2; chất lượng VFX từ cờ hoặc Thiết Lập); bấm nút đang sáng không tải lại. Kiếm Ý/Kiếm Ấn hiện theo chiêu đang chạy (do mô phỏng ghi sự kiện), chưa có công tắc riêng.

### Luận Đạo (Đ3)

Đấu trường Luận Đạo có thêm: **Đối thủ** Kiếm tu/Lâm Thồn (build tham chiếu cùng cấp), **Phân Ảnh** (đối thủ tô mờ như bóng; tắt = như người thật), **Từ lượt 1 / Nhảy lượt 2** (bỏ lượt 1, vào thẳng lượt đổi bên). Phe ta theo hướng tu đã chọn (`mockPvp` nhận `path`, `oppPath`, `ghost`). Ô **Hạt giống** (mọi đấu trường) đổi trận mà vẫn tái lập được.

### Phong cách kiếm (Đ3)

Mục Chiêu/VFX: Thủy Mặc / Ngân Long / Khắc Kim / U Minh (`setLongUyenStyle`, chỉ kiếm của mình), đổi ngay trên sân, không ghi Thiết Lập (tải lại trang thì về Cài đặt hoặc `?swordStyle=`).

### Quái và Ải Chủ

Đấu trường **Quái**: tìm theo tên/id trong `monsters.json` (★ boss, ☆ tinh anh), số lượng 1–8, hàng trước/sau, **Khóa máu** (máu vô hạn) và **Đánh trả** (tắt = quái đóng băng: không đánh, không vạch báo; bật = phe ta trâu, quái dùng chiêu/vạch báo thật). Đấu trường **Ải Chủ** có ô **Cơ chế**: chọn một cơ chế (Khiên/Hồi máu/Triệu tập/…) để nó kích hoạt ngay từ đầu trận, khi "Đủ như thật" thì như game. Làm ở bước dựng trận (`mockMonster`/`mockBoss` trong `scene.ts`), KHÔNG đổi `simulateBattle`; không ép chiêu boss ở thời điểm tùy ý (mô hình phát lại).

### Thời gian

Nhóm Thời gian: tốc độ hình 200/100/50/25/10 %, Dừng (Space), Bước 1 (`.`) / Bước 5 (`,`) khung 1/60 s, Lặp (`stage.loop`), Phát lại (dựng lại thử nghiệm cùng hạt giống). Dùng sẵn `eng.timeScale`/`eng.stepLeft` của `runFrame` (frameLoop) nên sân khấu, VFX, hạt và animation chậm cùng nhau; logic ở `game/dienvo/transport.ts`.

### Camera

Nhóm Camera (mục Thời gian/Camera): Toàn cảnh / Đạo diễn (ép `IdleStage.camForce`, dùng Director của #1274, không đổi Cài đặt đã lưu) và Tự do (`game/dienvo/freeCam.ts` qua `IdleStage.camOverride`: kéo trái xoay, kéo phải/giữa dịch, lăn zoom; chỉ nhận chuột bắt đầu trực tiếp trên canvas). "Về gốc" đặt lại từ tư thế Director.

### Animation

Nhóm Animation (`game/dienvo/anim.ts`, qua cổng `labAnim()` của model): chọn Nhân vật hoặc Quái/Boss (con đầu trên sân), lọc clip theo tên (`pose_kt_*`, `idle`, `attack`…; nhân vật có ~83 clip, pose `kt_*` nằm dưới tên `pose_kt_*`), **Diễn** (đường thật của game: `playClip`, có chuyển clip), **Giữ + lặp** (ép model đứng/lặp một clip, tắt tạm mọi action khác), tua ◀ ▶ từng khung 1/30 s, thanh tua và mốc 0/25/50/75/100 %, **Thả** trả lại cho game, **Cận cảnh** (camera tự do nhìn sát model). Danh sách clip tự làm mới khi model đổi bộ clip (đổi hướng tu, quái mới). A/B bộ clip mới và cũ bằng `?animx=0` (tải lại trang). Để soi tĩnh: bấm Dừng ở nhóm Thời gian rồi Giữ + lặp. Chưa có: đo trượt chân và nhật ký blend (bản cũ `animWorkshop.ts`, `git show 39e79d18^:apps/client/src/game/debug/animWorkshop.ts`).

### HUD và khoảnh khắc

Nhóm HUD (`game/dienvo/hud.ts` + `dmgShot.ts`): **bắn số sát thương** qua đường ống thật `applyDmgMsg` (lên quái hoặc lên mình; thường/chí mạng/hồi máu/khắc hệ; cấp đòn 0–3 quyết định cỡ số, rung, hit-stop; "Bắn 10 số" để thử chồng số), **banner** sân khấu (Đợt/Ải Chủ/Thắng/Bại), **cut-in** thử (đầy đủ/gọn, tranh của hướng tu đang chọn; Kiếm tu không có tranh nên chỉ có dải mực + tên), **Tung tuyệt kỹ thật** (`IdleStage.devCutin`, chỉ phòng tập: đúng đường cut-in của sân khấu như lúc ra tuyệt kỹ, Kiếm tu = camera 3D `CUTIN_3D`, Lâm Thồn = tranh 2D; theo nút Cut-in ở Thiết Lập, tắt thì báo), **Tới hết trận** (`stage.skip()`: cue còn lại bắn một loạt, hiện kết quả). Số đo draw call/tam giác/CPU luôn ở chân bảng (DV-1). Đột phá, rơi đồ và tổng kết Thu Hoạch là màn của UI idle cần dữ liệu tài khoản (API cục bộ không dựng được): xem bằng trang xem UI `?ui=idle&offline=<giờ>` hoặc `pnpm shots idleui`; chưa có công tắc riêng trong phòng tập.

### Lớp VFX

Nhóm Lớp VFX (`game/dienvo/layers.ts`): với chiêu đã chọn ở nhóm Cảnh (đấu trường Hình nộm), liệt kê các timeline (`<chiêu>__<họ>`, bản `__aaa` trước) và từng sự kiện (lớp) của nó; bỏ chọn để tắt từng lớp, hoặc **Tắt hiệu ứng màn hình** (camera, rung, chớp, hit-stop, slow-mo). Dùng sẵn `FX_LAYER_OFF`/`FX_SCREEN_OFF` của `fxTimeline.ts` (`scheduleEvents` đã đọc), nên có hiệu lực từ lần phát kế: bấm **Áp dụng (phát lại)**. Chỉ timeline đang soi bị lọc (`FX_LAYER_SCOPE`): đòn thường, quái/boss và timeline khác phát đủ. Đổi chiêu, timeline, đấu trường hoặc rời nhóm thì bật lại hết.

### Lệnh GM idle (server thật)

`/?mute=1&dienvo=gm&auto=<đạo hiệu thử>` nối **server thật** (không `idleMock`, chỉ dev) và hiện nhóm GM thay nhóm Cảnh. Server cần `IDLE_DEV_GM=1` (tự tắt khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID`; khi tắt trả `gm_off`). UI (`game/dienvo/gm.ts`, `ui/dienvo/GmGroup.tsx`) chỉ gửi ý định `idle.gm` qua `window.__idleGm` (`ui/idle/remote.ts` gắn khi `?gm=1` hoặc `?dienvo=gm`); server (`apps/server/src/idle/gm.ts`) kiểm tham số và ghi sổ cái kind `gm` trong một transaction, không có đường nào khác ghi vào nhân vật. Lệnh: đặt cấp 1–47 (= cảnh giới), cộng Linh Thạch/Khoáng/Dược Liệu/mảnh Linh Bạn/Tín Vật, nhảy Tầng của Ải, hạ Ải Chủ, đặt tầng Tháp, đặt Đạo Vị, tạo đạo hữu thử. Test `gm.test.ts` giữ danh sách lệnh khớp giao thức. Vì sân khấu phát trận của server nên ở chế độ này nhóm Cảnh/Lớp VFX, nút Phát lại và các mục chiêu/quái/đấu trường/Phát lại của palette bị ẩn (không ghi đè trận của server). Không đổi server (các lệnh đã có sẵn).

### Số đo

Chân vỏ (`apps/client/src/ui/dienvo/shell/Footer.tsx`, số từ `game/dienvo/meters.ts`) luôn hiện một dòng fps, CPU ms, draw call, tam giác, texture, renderer, kể cả khi F3 thu gọn; chấm ngọc = trong ngân sách, kim = gần trần, chữ cảnh báo = vượt (300 draw, 2 triệu tam giác, 8 ms).

## Palette Ctrl/⌘+K

Ô tìm không dấu (`game/dienvo/palette.ts`, UI `ui/dienvo/Palette.tsx`) cho chiêu, quái, clip của model đang soi, đấu trường, tốc độ/dừng/bước/phát lại và chế độ camera. ↑/↓ chọn, Enter chạy, Esc đóng; ★ đánh dấu yêu thích (lưu `localStorage` `dtl.dienvo.fav`, lịch sử `dtl.dienvo.hist`); khi chưa gõ thì yêu thích rồi mục gần đây lên đầu. Chạy mục chiêu/quái là đặt kịch bản tương ứng (như chọn ở nhóm Cảnh). Từ DV2-0b có thêm mọi mục Thư viện (nhóm "Thư viện · <mô-đun>"): chạy = chọn như bấm ở Thư viện; ★/gần đây dùng chung với Thư viện.

## Mã

| Đường dẫn | Việc |
| --- | --- |
| `apps/client/src/base/flags.ts` | cờ `dienvo`, `dienvoGm` (chỉ DEV) |
| `apps/client/src/base/tune.ts` | sổ núm `tunables()` / `tuneRegistry` (sổ chỉ có khi DEV + phòng tập); `__dienvo.tune` ở `game/dienvo/tune.ts` |
| `apps/client/src/game/engine/frameLoop.ts` | cổng `import.meta.env.DEV && FLAGS.dienvo` rồi `import('../dienvo/mount')` |
| `apps/client/src/game/dienvo/` | logic không React: `mount.ts` (điểm vào: `mountDienVo` phát lại, `mountDienVoAction` chơi tay), `scene.ts`, `transport.ts`, `camera.ts` + `freeCam.ts`, `anim.ts`, `hud.ts` + `dmgShot.ts`, `layers.ts`, `palette.ts`, `meters.ts`, `reload.ts`, `gm.ts`, `modules.ts` (trạng thái vỏ), `library.ts` (Thư viện) + `selection.ts` (đối tượng đang chọn), `undo.ts` (hoàn tác) + `probe.ts` (bộ đo), `presets.ts` (bộ chỉnh A/B, xuất) + `tuneSources.ts` (nguồn code của nhóm núm) + `liveData.ts` (JSON sống), `status.ts`, `action.ts` (núm Chơi tay), `uiScreens.ts` (Màn UI), `check.ts` + `errlog.ts` (Kiểm toàn bộ), `field.ts` (chế độ sân), `viewer.ts` + `soiSet.ts` (Soi) + `woodDummy.ts` (hình nộm gỗ) + `axes.ts` (trục số mét), `fxbench.ts` (bàn thử FX: Phát FX, trạng thái xem, làm nóng shader, Chạy hết; DV2-3a), `clipLab.ts` + `clipMarks.ts` (trình phát clip nhiều model, mốc trúng/chạm đất, hòa; DV2-2a), `ticks.ts` (chuỗi `devTick`), `viewOffset.ts` (căn tâm camera vào ô sân), `crowd.ts` + `crowdSteer.ts` (bầy quái giả của spike Biển Quái H0, qua móc `Game.devTick`; dựng bầy bằng `game/action/crowdKit.ts` dùng chung với sân khấu Biển Quái) |
| `apps/client/src/ui/dienvo/` | vỏ React `apps/client/src/ui/dienvo/shell/` (`Workbench`, `ModuleBar`, `FieldBar`, `StageTools`, `Library`, `Inspector`, `TimelineDock`, `Footer`, `Deco` (tranh mực + icon), `keys.ts`, `shell.css`, `clip.css` (mốc clip + mục Clip)) + phần chung của Thanh tra `apps/client/src/ui/dienvo/inspect/` (`InspectBody` tiêu đề/mục/phím hoàn tác, `controls.tsx` + `num.ts` điều khiển chuẩn, `source.ts` nguồn núm, `KnobPanel`, `PresetPanel` (bộ chỉnh A/B, phím `\`), `LivePanel` (Lưu vào JSON), `ClipPanel` (mục Clip nhiều model, DV2-2a), `FxBenchPanel` (bàn thử FX ở mô-đun Chiêu, DV2-3a), `ProbePanel`, `NotesPanel`, `selfCheck.ts`, `inspect.css`) + nhóm của Thanh tra theo kit `tm` (`StatusBar`, `ShareButton`, `TimeGroup` (Thời gian + Camera), `SceneGroup`, `AnimGroup`, `HudGroup`, `LayersGroup`, `GmGroup`, `ActionGroup`, `SwordGroup`, `UiGroup`, `CheckButton`, `Palette`, `share.ts`); chuỗi `dienvo.*` ở `vi.ui.json` |
| `apps/client/src/game/action/actionStage.ts` | điểm cắm của đấu trường Chơi tay: `devPre`, `camOverride` (null = game thường) |
| `apps/client/src/game/idle/stage.ts` | điểm cắm của phòng tập: `camForce`, `camOverride` (null = game thường), `devCutin()` (chỉ phòng tập gọi) |
| `apps/client/src/dienvoGate.test.ts` | chỉ `frameLoop.ts` được nạp phòng tập, ngay sau cổng DEV |
| `tools/perf/src/scenarios/dienvo.ts` | `pnpm shots dienvo`: kiểm vỏ, Soi mỗi loại + Thanh thời gian, bàn thử FX (ảnh mốc trúng, % chói, Chạy hết), ảnh mọi đấu trường + mục, khung đen, lỗi console, report.json/md |
| `apps/client/dtlHotData.ts` | plugin Vite chỉ dev: nạp lại JSON tức thì (`dtl:data`), cổng bố cục `/__lab/layout`, cổng JSON sống `/__dienvo/json` (DV2-1c) |

Kiểm bundle: `cd apps/client && npx vite build`, rồi tìm `__dienvo`, `dv-meters`, `dienvo-host` trong thư mục build của client (tên dist, sinh ra khi build) phải không có (chuỗi i18n `dienvo.*` là dữ liệu, có mặt là bình thường).

## Chưa có / ngoài phạm vi

- Đột phá, rơi đồ, tổng kết Thu Hoạch NGAY trên sân khấu phòng tập (màn của UI idle cần dữ liệu tài khoản; mục Màn UI mở chúng ở trang xem, tab mới); Nhiệm vụ và Linh Bạn chưa mở thẳng được (trang xem chưa có tham số, phải bấm thêm); Chơi tay: chưa có Lặp/Tới hết trận/cut-in thật, Toàn cảnh/Đạo diễn (chỉ camera Tự do), Lớp VFX (cần đấu trường Hình nộm); công tắc Kiếm Ý/Kiếm Ấn ở Chơi tay (Soi chiêu có ở bàn thử FX, DV2-3a); bật/tắt cut-in lưu trong Cài đặt (phòng tập chỉ có nút xem thử cut-in); đo trượt chân và nhật ký blend của `animWorkshop.ts` cũ; ép chiêu boss ở thời điểm tùy ý (mô hình phát lại: dùng chọn Tầng/cơ chế + tua).
- Kiểm toàn bộ trong trình duyệt không đo độ sáng ảnh (đọc pixel WebGPU từ trang không ổn định): dùng `pnpm shots dienvo` cho khung đen thật; bảng thu gọn (màn hẹp) lúc tải lại thì không tự chạy tiếp tới khi mở bảng.
