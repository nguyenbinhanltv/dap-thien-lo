# Chế độ chơi tay (action mode)

Kế hoạch duyệt 03/12 (PR1–PR10). Người chơi tự chạy, tự tung chiêu (hoặc bật Tự động), đòn thường tự đánh quái gần nhất; quái ra theo bầy và có vạch cảnh báo né được. Kết quả trận do client mô phỏng: đây là ngoại lệ có chủ đích với "server quyết định mọi thứ", chỉ cho kết quả trận. Server cấp thưởng có giới hạn, trong transaction, có ledger (PR3/PR8). Thưởng offline, Tháp và Luận Đạo vẫn phát lại như cũ.

## Trạng thái

| PR | Nội dung | Trạng thái |
| --- | --- | --- |
| PR1 | lõi chiến đấu dùng chung `packages/shared/src/idle/combatCore.ts` | đã merge (#1322) |
| PR2 | `ActionSim` từng bước 30 Hz ở `packages/shared/src/action/`, `actionPlan()` ở `packages/content/src/idleBuild.ts` | đã merge (#1323) |
| PR5 | `StagePresenter` + `CueSource` tách khỏi `apps/client/src/game/idle/stage.ts` | đã merge (#1324) |
| PR6 | sân khấu chơi tay `apps/client/src/game/action/`, cờ `?play=action` | trang này |
| PR7 | HUD chơi tay (thư mục `ui/idle/action` của client) | sau PR6 |
| PR8 | nối server `action.start/finish`, đổi mặc định sang chơi tay | chưa |

## Chơi thử

- Không cần server trận: `http://localhost:<cổng>/?mute=1&auto=<tên>&idle=mock&play=action`.
- Tham số: `&path=kiem_tu|tuyet_thuc`, `&level=<cấp>` (mặc định 8, Ải Chủ 12), `&stage=<Ải>`, `&tier=<Tầng>`, `&boss=1` (Ải Chủ Tầng 10), `&seed=<n>`.
- Không có `idle=mock`: build lấy từ trạng thái nhân vật ở hub idle (`buildOfState`). Trận vẫn dựng ở client và chưa có thưởng tới PR8.
- Mặc định (không có `play=action`) vẫn là phát lại trận server. Diễn Võ Trường (`?dienvo=1`, `?lab=`) luôn phát lại.
- Console (chỉ bản dev): `__action.autopilot(true|false)` bật tự lái (né vạch, áp sát), `__action.state()`, `__action.cast(<ô>)`, `__action.setAuto(<bool>)`.
- Ảnh và số đo: `pnpm shots idlestage --query "idle=mock&play=action&style=thuymac" [--renderer webgl2] [--view 390] [--every 4]`. Lệnh tự lái, chụp định kỳ và ghi `perf-action.json` (draw call, tam giác, CPU `Game.frame()`). Thêm `&touch=1` để ép chế độ cảm ứng.

## Điều khiển

- **Chạy:** WASD hoặc mũi tên; cần ảo trên màn cảm ứng (PR7). Camera hướng cố định về bắc, nên W luôn là lên màn hình. Đường chéo không nhanh hơn đường thẳng.
- **Chiêu:**
  - phím 1–4: 4 khe Pháp Lệnh (theo `slot`);
  - phím 5 hoặc R: tuyệt chiêu;
  - bấm ô chiêu thì lệnh được giữ 9 bước (0,3 s) tới khi chiêu hồi xong.
- **Tự động** (mặc định bật): chiêu tự tung khi hồi xong và qua điều kiện Pháp Lệnh. Tuyệt chiêu được xét trước.
- **Đòn thường:** luôn tự đánh quái gần nhất trong tầm.
- **Zoom:** lăn chuột, phím − / =, chụm hai ngón (`apps/client/src/game/idle/stageZoom.ts`). Kẹp ở 0,6–1,3 để bầy quái không ra khỏi khung.
- Bàn phím của idle vẫn thuộc về UI (`engineKeysActive` không đổi). Chế độ chơi tay có trình nghe riêng `ActionKeys`, chỉ sống khi sân khấu chơi tay chạy và bỏ qua khi đang gõ chữ.

## Mã (`apps/client/src/game/action/`)

- `actionStage.ts`: `ActionStage` thay `IdleStage` ở `eng.idle`, cùng mặt `StageDriver` (`apps/client/src/game/idle/stageDriver.ts`).
  - Mỗi khung: `consume(src.advance(dt))` → vạch cảnh báo → `tick` → `buildView` → camera bám theo → `updateBars` → ảnh chụp HUD + hồi chiêu vào `actionStore`.
  - `next(prev)`: xin trận kế. Mặc định dựng cục bộ cùng Ải/Tầng, đổi seed; PR8 thay bằng server.
  - `onEnd(prev)`: báo hết trận một lần. PR8 gửi `action.finish` từ đây.
  - `localPlan()`: dựng kế hoạch bằng `actionPlan()`.
- `liveSource.ts`: `LiveSource` là `CueSource` của trận sống.
  - Bước cố định `ACTION_DT` (1/30 s) bằng bộ tích lũy; tối đa 8 bước mỗi khung.
  - Hit-stop 45/110 ms (`HITSTOP_MS`) chỉ khi MÌNH đánh trúng; lấy bậc nặng nhất, không cộng dồn.
  - `ActionEnt` được chép sang `StageEnt`. `moving` luôn là 0 vì presenter hiểu cờ này là "đang bước vào sân" và sẽ ẩn thanh máu. Clip chạy của quái suy ra từ vận tốc.
  - Xác quái tan sau `CORPSE_SEC`.
  - Cue `tele` tách ra `takeTeles()`.
- `followCam.ts`: `FollowCam` dùng `followPose` (yaw π, nghiêng 0,95 rad, 15 m × zoom, nhìn trước 1,5 m khi chạy) và lò xo giảm chấn tới hạn `critSpring` (ω = 7).
  - Thỏa `StageCam`: nảy đòn bằng nửa mức của Director; lùi khi sang đợt.
  - Không có cận cảnh hay cut-in 3D vì người chơi đang điều khiển. Tranh cut-in 2D của Lâm Thồn vẫn hiện.
- `actionInput.ts`: hàm thuần `keysIntent`, `intentToWorld` (ý định màn hình → hướng thế giới theo yaw camera), `castSlotOfKey`, `mergeIntent` (cần ảo thắng bàn phím); lớp `ActionKeys`.
- `actionStore.ts`: kho không phụ thuộc React, nối sân khấu với HUD (PR7).
  - UI → sân khấu: `setStick`, `pressSlot`, `setAuto`.
  - Sân khấu → UI: `publish` ảnh chụp HUD, chỉ báo khi khác (máu làm tròn 0,5%, số quái hạ, đợt, kết quả).
  - Mỗi khung: `frame(cooldowns)` cho thanh kỹ năng ghi biến CSS, không render lại React.
- **Va chạm:** `ActionSim` gọi `collide(p, r)` = `slideOut(collisionOf('dien_vo_v2'), p, groundAt, r)` với cả người chơi lẫn quái. Sân là hình vuông `arena` của kế hoạch.
- **Vạch cảnh báo:** `eng.vfx.hazard(x, z, r, sec, 'spirit', …, danger)` là vùng báo tròn có sẵn, màu cảnh báo HPL2. Đỏ/cam chỉ dành cho vạch báo của quái.
- **Nạp lười:** `apps/client/src/game/engine/frameLoop.ts` `startActionStage` nạp `ActionStage` và bộ dữ liệu idle khi vào level sân khấu với `FLAGS.play === 'action'` (`apps/client/src/base/flags.ts`).

## PR8 cần nối

- `stg.next = async (prev) => { finish(prev.summary); return (await actionStart(...)).plan }`, kèm thử lại một lần khi lỗi. `stg.onEnd` hiện thưởng do server tính.
- Thêm `actionStart`/`actionFinish` vào `apps/client/src/ui/idle/api.ts` và `remote.ts`, kèm mock cục bộ.
- `low` (ít quái sống cùng lúc) lấy từ `lowProfile()`: chất lượng thấp hoặc máy cảm ứng.
- `?play=idle` để quay về phát lại; đổi mặc định của `FLAGS.play`.

## Hiệu năng (03/12, Vite dev, `idle=mock`, Kiếm tu cấp 8, Ải `ai_nk_1` Tầng 1, tự lái)

| Renderer | Khung | draw p95 / max | tam giác max | CPU `frame()` TB / p95 |
| --- | --- | --- | --- | --- |
| WebGPU | 1280×720 | 67 / 96 | 0,63 M | 2,1 / 2,9 ms |
| WebGL2 | 1280×720 | 65 / 74 | 0,41 M | 2,1 / 2,8 ms |
| WebGPU | 390×844 (cảm ứng) | 58 / 66 | 0,39 M | 2,0 / 2,7 ms |

Số quái sống cùng lúc bị kẹp ở `aliveMax`: 40 trên desktop, 24 ở chất lượng thấp/cảm ứng. Ở Tầng 1 bầy chết nhanh nên hiếm khi quá 10 con.
