# Diễn Võ Trường: phòng tập của game idle (client-only, chỉ bản dev)

Phòng để thử VFX, nhân vật, quái/boss, animation, HUD và số đo hiệu năng cho game idle. Dựng lại từ phòng thử #1255 (02/12); bản cũ dựa Sandbox (F3/Lab v2/GM/F4, `dien_vo`) đã gỡ ở W3a/W4/W4c và lưu ở [`docs/archive/sandbox-2026-12/dien-vo-truong-sandbox.md`](../archive/sandbox-2026-12/dien-vo-truong-sandbox.md) (đọc mã cũ: `git show 39e79d18^:<đường dẫn>`).

**Nguyên tắc:** chỉ bản dev (`import.meta.env.DEV`; bản build luôn tắt cờ nên mã bị loại khỏi bundle); không gửi gì lên server và không ghi nhân vật thật (ngoại lệ có chủ đích: `?dienvo=gm`, lệnh GM đi qua server, xem mục GM); trận vẫn là mô phỏng xác định (`simulateBattle`) do client dựng rồi `IdleStage` phát lại, không đổi `packages/shared`. Khóa máu/ép pha làm ở bước dựng trận, không "ép chiêu tùy ý" lúc đang phát.

Kế hoạch 9 PR (DV-1…DV-9) ở artifact phiên -409 `dien-vo-truong-plan.md`.

## Cách mở

- `pnpm dev` rồi `/?mute=1&dienvo=1` (hoặc `?lab=dienvo`; cần đăng nhập thử `&auto=<tên>`). `?dienvo=1` ngầm bật `?idle=mock`.
- F3 thu gọn/mở bảng. Điện thoại (≤ 700 px): ngăn kéo ở đáy, mặc định thu gọn.
- Console: `__dienvo` (ngữ cảnh phòng tập), `__idle` (`IdleStage`), `__idleLab.run({...})` (đổi thử nghiệm).
- Phòng thử cũ vẫn dùng được: `/?mute=1&idle=mock&lab=<id chiêu>&path=kiem_tu|tuyet_thuc&dummies=3` hoặc `&lab=boss&stage=<Ải>&tier=<Tầng>`.

## Mã

| Đường dẫn | Việc |
| --- | --- |
| `apps/client/src/base/flags.ts` | cờ `dienvo`, `dienvoGm` (chỉ DEV) |
| `apps/client/src/game/engine/frameLoop.ts` | cổng `import.meta.env.DEV && FLAGS.dienvo` rồi `import('../dienvo/mount')` |
| `apps/client/src/game/dienvo/` | logic không React: `mount.ts` (điểm vào), `meters.ts` (số đo) |
| `apps/client/src/ui/dienvo/` | bảng React theo kit `tm`; chuỗi `dienvo.*` ở `vi.ui.json` |
| `apps/client/src/dienvoGate.test.ts` | chỉ `frameLoop.ts` được nạp phòng tập, ngay sau cổng DEV |

Kiểm bundle: `cd apps/client && npx vite build`, rồi tìm `__dienvo`, `dv-meters`, `dienvo-host` trong thư mục build của client (tên dist, sinh ra khi build) phải không có (chuỗi i18n `dienvo.*` là dữ liệu, có mặt là bình thường).

## Quái/Boss (DV-4)

Đấu trường **Quái**: tìm theo tên/id trong `monsters.json` (★ boss, ☆ tinh anh), số lượng 1–8, hàng trước/sau, **Khóa máu** (máu vô hạn) và **Đánh trả** (tắt = quái đóng băng: không đánh, không vạch báo; bật = phe ta trâu, quái dùng chiêu/vạch báo thật). Đấu trường **Ải Chủ** có ô **Cơ chế**: chọn một cơ chế (Khiên/Hồi máu/Triệu tập/…) để nó kích hoạt ngay từ đầu trận, khi "Đủ như thật" thì như game. Làm ở bước dựng trận (`mockMonster`/`mockBoss` trong `scene.ts`), KHÔNG đổi `simulateBattle`; không ép chiêu boss ở thời điểm tùy ý (mô hình phát lại).

## Cảnh và nhân vật (DV-3)

Nhóm Cảnh: đấu trường Hình nộm / Thí Luyện (Ải + Tầng) / Quái / Ải Chủ (chỉ Tầng có boss) / Tháp (tầng 1–300) / Luận Đạo (hai lượt, Phân Ảnh); hướng tu Kiếm tu/Lâm Thồn; cấp 1–100; chiêu thử (theo `idleSkillPool` của hướng + cấp) và 1–5 hình nộm. Đổi tham số là dựng lại trận ngay (`game/dienvo/scene.ts`: `buildRuns` dùng `mockRun`/`mockLab`/`mockPvp` và `towerBattle`); Tầng không có Ải Chủ thì giữ trận cũ và hiện lỗi. Nhóm Hiển thị (tải lại trang vì là cờ URL): model low-poly/thường (`?chr=hi`), WebGPU/WebGL2 (`?renderer=`), chất lượng VFX (`?fxq=`). Kiếm Ý/Kiếm Ấn hiện theo chiêu đang chạy (do mô phỏng ghi sự kiện), chưa có công tắc riêng.

## Thời gian (DV-2)

Nhóm Thời gian: tốc độ hình 100/50/25/10 %, Dừng (Space), Bước 1 (`.`) / Bước 5 (`,`) khung 1/60 s, Lặp (`stage.loop`), Phát lại (dựng lại thử nghiệm cùng hạt giống). Dùng sẵn `eng.timeScale`/`eng.stepLeft` của `runFrame` (frameLoop) nên sân khấu, VFX, hạt và animation chậm cùng nhau; logic ở `game/dienvo/transport.ts`.

## Camera (DV-5)

Nhóm Camera ở bảng: Toàn cảnh / Đạo diễn (ép `IdleStage.camForce`, dùng Director của #1274, không đổi Cài đặt đã lưu) và Tự do (`game/dienvo/freeCam.ts` qua `IdleStage.camOverride`: kéo trái xoay, kéo phải/giữa dịch, lăn zoom; chỉ nhận chuột bắt đầu trực tiếp trên canvas). "Về gốc" đặt lại từ tư thế Director.

## Đã có (DV-1)

Khung và cổng, bảng nổi, số đo góc (fps, CPU ms, draw call, tam giác, texture, renderer; màu theo ngân sách: 300 draw, 2 triệu tam giác, 8 ms).

## Sắp tới

DV-6 animation · DV-7 HUD/khoảnh khắc · DV-8 GM idle (server) · DV-9 palette Ctrl+K + hoàn thiện docs.

### Lệnh GM idle (server thật)

`/?mute=1&dienvo=gm&auto=<đạo hiệu thử>` nối **server thật** (không `idleMock`, chỉ dev) và hiện nhóm GM thay nhóm Cảnh. Server cần `IDLE_DEV_GM=1` (tự tắt khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID`; khi tắt trả `gm_off`). UI (`game/dienvo/gm.ts`, `ui/dienvo/GmGroup.tsx`) chỉ gửi ý định `idle.gm` qua `window.__idleGm` (`ui/idle/remote.ts` gắn khi `?gm=1` hoặc `?dienvo=gm`); server (`apps/server/src/idle/gm.ts`) kiểm tham số và ghi sổ cái kind `gm` trong một transaction, không có đường nào khác ghi vào nhân vật. Lệnh: đặt cấp 1–47 (= cảnh giới), cộng Linh Thạch/Khoáng/Dược Liệu/mảnh Linh Bạn/Tín Vật, nhảy Tầng của Ải, hạ Ải Chủ, đặt tầng Tháp, đặt Đạo Vị, tạo đạo hữu thử. Test `gm.test.ts` giữ danh sách lệnh khớp giao thức. Vì sân khấu phát trận của server nên ở chế độ này nhóm Cảnh/Lớp VFX, nút Phát lại và các mục chiêu/quái/đấu trường/Phát lại của palette bị ẩn (không ghi đè trận của server). Không đổi server (các lệnh đã có sẵn).

