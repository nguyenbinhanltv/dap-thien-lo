# Diễn Võ Trường: phòng tập của game idle (client-only, chỉ bản dev)

Phòng để thử VFX, nhân vật, quái/boss, animation, HUD và số đo hiệu năng cho game idle. Dựng lại từ phòng thử #1255 (02/12); bản cũ dựa Sandbox (F3/Lab v2/GM/F4, `dien_vo`) đã gỡ ở W3a/W4/W4c và lưu ở [`docs/archive/sandbox-2026-12/dien-vo-truong-sandbox.md`](../archive/sandbox-2026-12/dien-vo-truong-sandbox.md) (đọc mã cũ: `git show 39e79d18^:<đường dẫn>`).

**Nguyên tắc:** chỉ bản dev (`import.meta.env.DEV`; bản build luôn tắt cờ nên mã bị loại khỏi bundle); không gửi gì lên server và không ghi nhân vật thật (ngoại lệ có chủ đích: `?dienvo=gm`, lệnh GM đi qua server, xem mục GM); trận vẫn là mô phỏng xác định (`simulateBattle`) do client dựng rồi `IdleStage` phát lại, không đổi `packages/shared`. Khóa máu/ép pha làm ở bước dựng trận, không "ép chiêu tùy ý" lúc đang phát.

## Cách mở

- `pnpm dev` rồi `/?mute=1&dienvo=1` (hoặc `?lab=dienvo`; cần đăng nhập thử `&auto=<tên>`). `?dienvo=1` ngầm bật `?idle=mock`.
- F3 thu gọn/mở bảng. Điện thoại (≤ 700 px): ngăn kéo ở đáy, mặc định thu gọn.
- Console: `__dienvo` (ngữ cảnh phòng tập), `__idle` (`IdleStage`), `__idleLab.run({...})` (đổi thử nghiệm).
- Phòng thử cũ vẫn dùng được: `/?mute=1&idle=mock&lab=<id chiêu>&path=kiem_tu|tuyet_thuc&dummies=3` hoặc `&lab=boss&stage=<Ải>&tier=<Tầng>`.
- Cùng các tham số đó với `?dienvo=1` (`path`, `level`, `lab=<chiêu>|boss`, `dummies`, `stage`, `tier`, `seed`) đặt trận đầu VÀ trạng thái ban đầu của bảng (`scenarioFromQuery` trong `apps/client/src/game/dienvo/scene.ts`, khớp `labOpts` của `apps/client/src/game/engine/frameLoop.ts`); chiêu URL không thuộc hướng tu/cấp thì bảng về Mặc định.
- Ctrl/⌘+K: palette tìm nhanh (xem mục Palette).
- **URL chia sẻ** (nút Chia sẻ kịch bản, Đ2) thêm `arena`, `skill`, `floor`, `monster`, `count`, `row`, `hostile=0|1`, `hplock=0|1`, `mech` (chỉ ghi trường khác mặc định; `scenarioToQuery`/`shareUrl` trong `scene.ts`). Mở URL đó là ra đúng bảng và đúng trận đầu: đấu trường khác Hình nộm thì phòng tập dựng lại trận ngay khi gắn (`needsApplyOnMount`).

## Bố cục bảng (Đ2)

- **Thanh trạng thái** luôn hiện dưới tiêu đề (kể cả khi thu gọn bảng): đấu trường · hướng tu · cấp · chiêu · hạt giống · kết quả (Đang đánh/Thắng/Bại/Hòa) · thời lượng trận (m:ss, từ `IdleStage.status()`), dòng dưới là nhãn trận đang phát (`dienvo-run`). Logic thuần ở `game/dienvo/status.ts`. `?dienvo=gm`: nhãn trận server + kết quả + thời lượng.
- **Thẻ**: Trận (Cảnh và nhân vật, hoặc GM) · Chiêu/VFX (Lớp VFX + Animation) · Thời gian/Camera · HUD. Nhớ thẻ cuối ở `localStorage` `dtl.dienvo.tab` (bọc try/catch, lỗi thì về thẻ Trận; `game/dienvo/tabs.ts`). ←/→ đổi thẻ khi đang ở thanh thẻ. Phím thời gian (Space/./,) gắn ở cấp bảng nên chạy ở mọi thẻ.
- **Chia sẻ kịch bản**: chép URL của kịch bản đang chọn (giữ `renderer`, `chr`, `fxq`, `auto`…; luôn có `dienvo=1&mute=1`); trình duyệt chặn clipboard thì hiện ô URL để tự chép (`ui/dienvo/share.ts`).
- Palette Ctrl/⌘+K có thêm nhóm **Thẻ** (mở từng thẻ) và lệnh **Chia sẻ kịch bản**.

## Các nhóm điều khiển

### Cảnh và nhân vật

Nhóm Cảnh: đấu trường Hình nộm / Thí Luyện (Ải + Tầng) / Quái / Ải Chủ (chỉ Tầng có boss) / Tháp (tầng 1–300) / Luận Đạo (hai lượt, Phân Ảnh); hướng tu Kiếm tu/Lâm Thồn; cấp 1–100; chiêu thử (theo `idleSkillPool` của hướng + cấp) và 1–5 hình nộm. Đổi tham số là dựng lại trận ngay (`game/dienvo/scene.ts`: `buildRuns` dùng `mockRun`/`mockLab`/`mockPvp` và `towerBattle`).

- **Chiêu thử** chỉ hiện và chỉ được áp ở đấu trường Hình nộm, Quái, Ải Chủ (`DV_SKILL_ARENAS`: ép phe ta chỉ còn chiêu đó); Thí Luyện/Tháp/Luận Đạo dùng build tham chiếu, không có chiêu ẩn bị ép. Đổi hướng tu hoặc hạ cấp làm chiêu đang chọn không còn thuộc hướng/cấp thì về Mặc định, dựng lại trận và hiện thông báo (tên chiêu/hướng tu đọc được, không phải id).
- **Lỗi** (Tầng không có Ải Chủ, quái không có…): giữ trận cũ, bảng quay về kịch bản đang phát (`Scene.running`), thông báo qua i18n `dienvo.err.*`. Đổi nhanh (kéo thanh cấp) chỉ lượt dựng mới nhất được đẩy lên sân khấu.
- **Dòng trận đang phát** (`dienvo-run`) đổi mỗi lần dựng trận thành công: đấu trường · hướng tu · cấp · chi tiết (`runLabel`); ở `?dienvo=gm` là nhãn trận server đẩy.
- Nhóm Hiển thị (tải lại trang vì là cờ URL): model low-poly/thường (`?chr=hi`), WebGPU/WebGL2 (`?renderer=`), chất lượng VFX (`?fxq=`). Nút đang sáng = lựa chọn ĐANG chạy (`activeDisplay` trong `apps/client/src/game/dienvo/meters.ts`: renderer thật, kể cả khi WebGPU đã tự lùi WebGL2; chất lượng VFX từ cờ hoặc Thiết Lập); bấm nút đang sáng không tải lại. Kiếm Ý/Kiếm Ấn hiện theo chiêu đang chạy (do mô phỏng ghi sự kiện), chưa có công tắc riêng.

### Quái và Ải Chủ

Đấu trường **Quái**: tìm theo tên/id trong `monsters.json` (★ boss, ☆ tinh anh), số lượng 1–8, hàng trước/sau, **Khóa máu** (máu vô hạn) và **Đánh trả** (tắt = quái đóng băng: không đánh, không vạch báo; bật = phe ta trâu, quái dùng chiêu/vạch báo thật). Đấu trường **Ải Chủ** có ô **Cơ chế**: chọn một cơ chế (Khiên/Hồi máu/Triệu tập/…) để nó kích hoạt ngay từ đầu trận, khi "Đủ như thật" thì như game. Làm ở bước dựng trận (`mockMonster`/`mockBoss` trong `scene.ts`), KHÔNG đổi `simulateBattle`; không ép chiêu boss ở thời điểm tùy ý (mô hình phát lại).

### Thời gian

Nhóm Thời gian: tốc độ hình 100/50/25/10 %, Dừng (Space), Bước 1 (`.`) / Bước 5 (`,`) khung 1/60 s, Lặp (`stage.loop`), Phát lại (dựng lại thử nghiệm cùng hạt giống). Dùng sẵn `eng.timeScale`/`eng.stepLeft` của `runFrame` (frameLoop) nên sân khấu, VFX, hạt và animation chậm cùng nhau; logic ở `game/dienvo/transport.ts`.

### Camera

Nhóm Camera ở bảng: Toàn cảnh / Đạo diễn (ép `IdleStage.camForce`, dùng Director của #1274, không đổi Cài đặt đã lưu) và Tự do (`game/dienvo/freeCam.ts` qua `IdleStage.camOverride`: kéo trái xoay, kéo phải/giữa dịch, lăn zoom; chỉ nhận chuột bắt đầu trực tiếp trên canvas). "Về gốc" đặt lại từ tư thế Director.

### Animation

Nhóm Animation (`game/dienvo/anim.ts`, qua cổng `labAnim()` của model): chọn Nhân vật hoặc Quái/Boss (con đầu trên sân), lọc clip theo tên (`pose_kt_*`, `idle`, `attack`…; nhân vật có ~83 clip, pose `kt_*` nằm dưới tên `pose_kt_*`), **Diễn** (đường thật của game: `playClip`, có chuyển clip), **Giữ + lặp** (ép model đứng/lặp một clip, tắt tạm mọi action khác), tua ◀ ▶ từng khung 1/30 s, thanh tua và mốc 0/25/50/75/100 %, **Thả** trả lại cho game, **Cận cảnh** (camera tự do nhìn sát model). Danh sách clip tự làm mới khi model đổi bộ clip (đổi hướng tu, quái mới). A/B bộ clip mới và cũ bằng `?animx=0` (tải lại trang). Để soi tĩnh: bấm Dừng ở nhóm Thời gian rồi Giữ + lặp. Chưa có: đo trượt chân và nhật ký blend (bản cũ `animWorkshop.ts`, `git show 39e79d18^:apps/client/src/game/debug/animWorkshop.ts`).

### HUD và khoảnh khắc

Nhóm HUD (`game/dienvo/hud.ts` + `dmgShot.ts`): **bắn số sát thương** qua đường ống thật `applyDmgMsg` (lên quái hoặc lên mình; thường/chí mạng/hồi máu/khắc hệ; cấp đòn 0–3 quyết định cỡ số, rung, hit-stop; "Bắn 10 số" để thử chồng số), **banner** sân khấu (Đợt/Ải Chủ/Thắng/Bại), **cut-in** thử (đầy đủ/gọn, tranh của hướng tu đang chọn; Kiếm tu không có tranh nên chỉ có dải mực + tên), **Tung tuyệt kỹ thật** (`IdleStage.devCutin`, chỉ phòng tập: đúng đường cut-in của sân khấu như lúc ra tuyệt kỹ, Kiếm tu = camera 3D `CUTIN_3D`, Lâm Thồn = tranh 2D; theo nút Cut-in ở Thiết Lập, tắt thì báo), **Tới hết trận** (`stage.skip()`: cue còn lại bắn một loạt, hiện kết quả). Số đo draw call/tam giác/CPU luôn ở chân bảng (DV-1). Đột phá, rơi đồ và tổng kết Thu Hoạch là màn của UI idle cần dữ liệu tài khoản (API cục bộ không dựng được): xem bằng trang xem UI `?ui=idle&offline=<giờ>` hoặc `pnpm shots idleui`; chưa có công tắc riêng trong phòng tập.

### Lớp VFX

Nhóm Lớp VFX (`game/dienvo/layers.ts`): với chiêu đã chọn ở nhóm Cảnh (đấu trường Hình nộm), liệt kê các timeline (`<chiêu>__<họ>`, bản `__aaa` trước) và từng sự kiện (lớp) của nó; bỏ chọn để tắt từng lớp, hoặc **Tắt hiệu ứng màn hình** (camera, rung, chớp, hit-stop, slow-mo). Dùng sẵn `FX_LAYER_OFF`/`FX_SCREEN_OFF` của `fxTimeline.ts` (`scheduleEvents` đã đọc), nên có hiệu lực từ lần phát kế: bấm **Áp dụng (phát lại)**. Chỉ timeline đang soi bị lọc (`FX_LAYER_SCOPE`): đòn thường, quái/boss và timeline khác phát đủ. Đổi chiêu, timeline, đấu trường hoặc rời nhóm thì bật lại hết.

### Lệnh GM idle (server thật)

`/?mute=1&dienvo=gm&auto=<đạo hiệu thử>` nối **server thật** (không `idleMock`, chỉ dev) và hiện nhóm GM thay nhóm Cảnh. Server cần `IDLE_DEV_GM=1` (tự tắt khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID`; khi tắt trả `gm_off`). UI (`game/dienvo/gm.ts`, `ui/dienvo/GmGroup.tsx`) chỉ gửi ý định `idle.gm` qua `window.__idleGm` (`ui/idle/remote.ts` gắn khi `?gm=1` hoặc `?dienvo=gm`); server (`apps/server/src/idle/gm.ts`) kiểm tham số và ghi sổ cái kind `gm` trong một transaction, không có đường nào khác ghi vào nhân vật. Lệnh: đặt cấp 1–47 (= cảnh giới), cộng Linh Thạch/Khoáng/Dược Liệu/mảnh Linh Bạn/Tín Vật, nhảy Tầng của Ải, hạ Ải Chủ, đặt tầng Tháp, đặt Đạo Vị, tạo đạo hữu thử. Test `gm.test.ts` giữ danh sách lệnh khớp giao thức. Vì sân khấu phát trận của server nên ở chế độ này nhóm Cảnh/Lớp VFX, nút Phát lại và các mục chiêu/quái/đấu trường/Phát lại của palette bị ẩn (không ghi đè trận của server). Không đổi server (các lệnh đã có sẵn).

### Số đo

Chân bảng luôn hiện fps, CPU ms, draw call, tam giác, texture, renderer; màu theo ngân sách (300 draw, 2 triệu tam giác, 8 ms).

## Palette Ctrl/⌘+K

Ô tìm không dấu (`game/dienvo/palette.ts`, UI `ui/dienvo/Palette.tsx`) cho chiêu, quái, clip của model đang soi, đấu trường, tốc độ/dừng/bước/phát lại và chế độ camera. ↑/↓ chọn, Enter chạy, Esc đóng; ★ đánh dấu yêu thích (lưu `localStorage` `dtl.dienvo.fav`, lịch sử `dtl.dienvo.hist`); khi chưa gõ thì yêu thích rồi mục gần đây lên đầu. Chạy mục chiêu/quái là đặt kịch bản tương ứng (như chọn ở nhóm Cảnh).

## Mã

| Đường dẫn | Việc |
| --- | --- |
| `apps/client/src/base/flags.ts` | cờ `dienvo`, `dienvoGm` (chỉ DEV) |
| `apps/client/src/game/engine/frameLoop.ts` | cổng `import.meta.env.DEV && FLAGS.dienvo` rồi `import('../dienvo/mount')` |
| `apps/client/src/game/dienvo/` | logic không React: `mount.ts` (điểm vào), `scene.ts`, `transport.ts`, `camera.ts` + `freeCam.ts`, `anim.ts`, `hud.ts` + `dmgShot.ts`, `layers.ts`, `palette.ts`, `meters.ts`, `reload.ts`, `gm.ts`, `tabs.ts`, `status.ts` |
| `apps/client/src/ui/dienvo/` | bảng React theo kit `tm` (`DienVoPanel`, `SceneGroup`, `AnimGroup`, `HudGroup`, `LayersGroup`, `GmGroup`, `Palette`, `share.ts`); chuỗi `dienvo.*` ở `vi.ui.json` |
| `apps/client/src/game/idle/stage.ts` | điểm cắm của phòng tập: `camForce`, `camOverride` (null = game thường), `devCutin()` (chỉ phòng tập gọi) |
| `apps/client/src/dienvoGate.test.ts` | chỉ `frameLoop.ts` được nạp phòng tập, ngay sau cổng DEV |

Kiểm bundle: `cd apps/client && npx vite build`, rồi tìm `__dienvo`, `dv-meters`, `dienvo-host` trong thư mục build của client (tên dist, sinh ra khi build) phải không có (chuỗi i18n `dienvo.*` là dữ liệu, có mặt là bình thường).

## Chưa có / ngoài phạm vi

- Đột phá, rơi đồ, tổng kết Thu Hoạch trong phòng tập (màn của UI idle cần dữ liệu tài khoản); công tắc riêng Kiếm Ý/Kiếm Ấn (hiện theo chiêu đang chạy); bật/tắt cut-in lưu trong Cài đặt (phòng tập chỉ có nút xem thử cut-in); đo trượt chân và nhật ký blend của `animWorkshop.ts` cũ; ép chiêu boss ở thời điểm tùy ý (mô hình phát lại: dùng chọn Tầng/cơ chế + tua).
- Chưa chụp WebGPU thật (đã kiểm WebGL2 trong trình duyệt tự động).
