# Sân khấu trận idle — trình phát nhật ký (P3 phần sân khấu)

Trạng thái: đang chạy ở bản mặc định (idle là mặc định từ 30/11; mã đọc `!FLAGS.sandbox`, trước là `FLAGS.gameIdle`). Dòng dưới đây viết từ thời PR1 khi sân khấu còn sau cờ `?game=idle&room=v2`. Thiết kế tổng: `idle-design.md` (Q3: trận mô phỏng hai dải, 3D chỉ để trình bày). Phân vùng: worker sân khấu giữ `apps/client/src/game/idle/` + `tools/perf/src/scenarios/idlestage.ts`; bảng/HUD idle là việc của P3-UI.

> **Từ 03/12 (PR8):** cày Ải và Ải Chủ mặc định là chơi tay (`docs/handbook/action-mode.md`). Trình phát nhật ký này còn dùng cho Đạp Thiên Tháp, Luận Đạo, `?play=idle`, Diễn Võ/`?lab=`, và khi chơi tay lùi về cày idle (`run_cap`/`run_live`/lỗi mở trận).

## Nguyên tắc
- **Chỉ hiển thị.** Kết quả trận do `simulateBattle` (server P4 sẽ chạy bản chính thức); client phát lại `IdleEvent[]`. Không gửi gì lên server, không đổi dữ liệu nhân vật.
- **Dùng nguyên đường ống cũ.** Trình phát tổng hợp đúng các thông điệp server vẫn gửi (`FxMsg` cho chiêu/đòn quái, `DmgMsg` cho số sát thương/hồi máu) và một `WorldView` giả cho `EntityManager`; nhờ vậy clip chiêu Kiếm tu/Thể tu, VFX timeline, SFX, hit-stop theo `DmgMsg.tr`, rung màn hình, cái chết quái, số sát thương dùng lại không viết lại.
- Chỉ chạy khi đang ở level `dien_vo_v2` (vào bằng `/gm dvt v2`); rời level thì sân khấu tự gỡ.

## Mã (`apps/client/src/game/idle/`)
| File | Vai trò |
| --- | --- |
| `stageLayout.ts` | chỗ đứng từ `STAGE_ALLY_SLOTS`, `STAGE_WAVE_ARC` (qua `sandboxSpawnAt`), `STAGE_PVP_SLOTS`, hố boss; hàng trước tiến gần phe ta 38%, hàng sau giữ ở cung; điểm bước vào sân |
| `replay.ts` | `ReplayPlayer`: tiến theo giây thật × tốc độ (x1/x2/x4), hit-stop theo bậc, trả `Cue[]` và `StageEnt[]` (vị trí vẽ, HP, còn sống, đang bước, lao tới khi đánh). Thuần, có test |
| `director.ts` | `Director`: camera đạo diễn, thuần, có test |
| `stage.ts` | `IdleStage`: CHỦ trận phát lại: giữ `ReplayPlayer`, hàng trận/lượt Luận Đạo, tốc độ, bỏ qua, `Director`, móc Diễn Võ (`camForce`/`camOverride`/`devCutin`); `window.__idle` ở dev (`status()`, `setSpeed()`, `skip()`, `pres`) |
| `cueSource.ts` | `CueSource`: mặt giao tiếp hẹp của nguồn cue (`ents`, `ent()`, `time`, `ended`, `winner`, `wave`, `waveCount`, `resource()`, `hasResource()`, `markStacks()`, `advance(dt)`); `ReplayPlayer` thỏa (`implements`) |
| `stagePresenter.ts` | `StagePresenter`: cue + thực thể → hình (FxMsg/DmgMsg, `WorldView` giả, thanh máu/banner, cue hoãn tới lúc kiếm chạm, VFX kéo dài, dấu cơ chế Ải Chủ, cut-in 2D/3D, `clips.onCue`, Phân Ảnh); không biết nguồn là phát lại hay trận sống |
| `mock.ts` | trận thử chạy cục bộ (`refBuild` + `stageBattle`/`bossBattle` của `@dtl/content/idle-build`), nạp lười, **chỉ để hiển thị** |
| `bridge.ts` | điểm duy nhất gọi `onDmg` của engine |

Móc vào engine (nhỏ): `Game.idle`/`idleLoading` (`engine.ts`); `frameLoop.ts` — `startIdleStage`, cập nhật sau khi tính `renderPos`, view giả cho `ents.update`, FOV và camera trong `updateCamera`; cờ `!FLAGS.sandbox` (trước là `FLAGS.gameIdle`) (`base/flags.ts`).

## Ánh xạ sự kiện → hình
| Sự kiện | Hiển thị |
| --- | --- |
| `spawn` | quái bước vào sân từ ngoài rìa (0,9 s); Ải Chủ: cận cảnh |
| `cast` (phe ta) | `FxMsg{t: SkillDef.fx, src: mình, dst: mục tiêu}` → động tác (đòn thường `perform`, chiêu `clipApi` clip Tripo)/VFX/SFX của chiêu |
| `hit` đòn thường (không `s`) | `FxMsg` đòn thường theo chuỗi 3 đòn (`n` = 0/1/2) rồi `DmgMsg` |
| `hit` của quái | `FxMsg{t:'bite'}` (động tác đánh) + `DmgMsg` |
| `hit` | `DmgMsg{n, crit, hv, tr}`; bậc đòn: 0 thường / 1 nặng (chí mạng hoặc ≥ 12% HP tối đa) / 2 rất nặng (chiêu cuối, ≥ 35%, kết liễu Ải Chủ) → `tr` 1/2/3 |
| `death` | quái ngã (st = MS_DEAD), tan sau 1,3 s; Ải Chủ chết: cận cảnh |
| `wave` | đợt mới; quái cũ đã tan, quái mới bước vào (không cắt cảnh) |

Hit-stop của replay (giữ đồng hồ phát lại, ms thật, `hitStopMs`): cùng thang #C31 của chơi tay (`STAGE_HOLD_MS` ở `hitTierMap.ts`, #C35): bậc 1 = 45, bậc 2 = 60 (đòn ≥ 35% máu, gần như mọi đòn hạ quái lính), chiêu cuối / đòn hạ Ải Chủ = 90 (trước: 110 cho mọi bậc 2); x2 chia đôi; x4 chỉ giữ bậc 2. Chồng lên hit-stop hình của engine (khựng thân nạn nhân) mà không nhân đôi vì đó là hai lớp khác nhau.

## Nguồn cue và lớp trình bày (03/12, PR5 chế độ chơi tay)

Tái cấu trúc không đổi hình: `apps/client/src/game/idle/stage.ts` chia thành chủ trận (`IdleStage`) và lớp trình bày (`StagePresenter`, `apps/client/src/game/idle/stagePresenter.ts`), nối qua `CueSource` (`apps/client/src/game/idle/cueSource.ts`).

- **Dựng presenter cho nguồn khác** (trận sống): `new StagePresenter(eng, src, match, { cam, camYaw })`; `src: CueSource`; `match: StageMatch` (`kind`, `path?`, `ultIds?`, `pvp?`); `cam: StageCam` (= `Pick<Director, 'closeup' | 'wavePull' | 'punch' | 'onCue' | 'cutin3d'>`); `camYaw()` = yaw camera đang dùng (hướng bay cut-in 3D).
- **Mỗi khung** (đúng thứ tự trong `IdleStage.update`): `consume(src.advance(dt))` → `tick(dt)` → `buildView(dt)` → camera của chủ → `updateBars()`; sau khi engine tính `renderPos`: `syncLocal()`. Engine đọc `view` cho `ents.update`.
- **Đổi trận:** `reset(src, match)`; bỏ qua/gỡ: `dropHeld()`, `dispose()`. `speed` = hệ số thời gian của nguồn (phát lại x1/x2/x4; trận sống 1). `busy` = còn cue hoãn/xác đang giữ (chủ đợi rồi mới chuyển trận).
- Phần riêng của phát lại ở lại `IdleStage`: `ReplayPlayer.setStay` (hướng pháp đứng yên), `skipToEnd`, ép người chơi gục luôn hiện (Luận Đạo đổi bên), khung `Subject` cho `Director`.
- **Chủ thứ hai (PR6):** `ActionStage` (`apps/client/src/game/action/actionStage.ts`) dùng presenter với nguồn trận sống `LiveSource` và camera `FollowCam`. `eng.idle` có kiểu `StageDriver` (`apps/client/src/game/idle/stageDriver.ts`), `mode` là `'replay'` hoặc `'action'`. Mỗi lúc chỉ một presenter sống, vì `dispose` đụng `LEGACY_FX_SKIP` toàn cục. Chi tiết ở `docs/handbook/action-mode.md`.

## Móc cho API clip nhân vật (-337)
`StagePresenter.clips: StageClipApi | null` (`apps/client/src/game/idle/stagePresenter.ts`; `IdleStage.clips` chuyển tiếp): `onCue(cue, ctx)` trả true thì sân khấu bỏ ánh xạ clip cũ cho cue đó (với `hit` vẫn gửi `DmgMsg` cho số/hit-stop). Tạm thời null = dùng clip cũ qua FxMsg.

## Camera đạo diễn
**Hai chế độ camera** (`IdleCamMode`, Thiết Lập → "Góc camera", lưu `dtl.idle.settings.camMode`; cờ `?cam=overview|director` ghi đè để test/so ảnh):

- **`overview` (Toàn cảnh, mặc định, 02/12):** camera CỐ ĐỊNH, không follow, không zoom theo đòn, không lùi theo đợt, không cận cảnh, không rung (`frameLoop` bỏ rung và nảy FOV khi `fixedCam`). Tư thế tính MỘT lần mỗi khi đổi đấu trường (thường/Tháp = `arena`, Ải Chủ, Luận Đạo), đổi kích thước/xoay màn hình hoặc vùng HUD, bằng hàm thuần `fitOverview(bounds, aspect, safeArea)` (`game/idle/director.ts`): nhìn về bắc, chúc 1,30 rad (không đặt 90° vì hướng "lên" suy biến), FOV 36°, khoảng cách nhỏ nhất sao cho cả hình trụ vùng chiến đấu (`overviewBounds` ở `stageLayout.ts`: tập điểm chỗ phe ta + cung quái + lối quái tiến vào 6 m, khu Ải Chủ, bục Luận Đạo, + lề 6% và bán kính thân; không gồm sàn trống/bệ lân cận và không theo vị trí quái từng khung; tâm dịch để cửa sổ nhìn không vượt ra ngoài mặt sàn `STAGE_FLOOR` khi vẫn lọt vùng an toàn) nằm trong VÙNG AN TOÀN = màn hình trừ dải HUD trên (≥ 10%, đo đáy `.hh` nếu có, tối đa 30%) và dưới (17%, khổ dọc 22%), khổ dọc tự fit theo bề ngang. Trang UI mở (`setPageColumn`/inset): tính lại tư thế cho phần còn thấy (`coveredSafe` ở `stageFrame.ts`: desktop chỉ còn dải bên rộng hơn, khổ hẹp chỉ còn nửa trên). Đổi chế độ/đấu trường/kích thước/mở-đóng trang chuyển mượt 0,4 s rồi đứng yên. Cut-in 3D Kiếm tu vẫn chạy nếu bật Cut-in: bay vào ~0,8 s rồi trả ĐÚNG tư thế cố định trong 0,4 s. Vòng ngọc lam dưới chân nhân vật của mình (chỉ ở chế độ này). Nhãn tên được nâng theo Y để không đè thanh máu khi nhìn gần thẳng xuống (`labelBatch.ts`).
- **`director` (Đạo diễn):** góc nhìn CỐ ĐỊNH về bắc, nghiêng 0,40 rad, FOV 40°, cách 20 m, không xoay/lắc theo đòn; chỉ tâm/khoảng cách/FOV trượt mượt với tốc độ trần (`RATE`), cận cảnh, nảy đòn, lùi đợt như trước. Khung này có từ 01/12: tia mép trên khung còn chúc xuống ~3° nên chân trời không vào khung, nhưng dải trên thấy sương và ba lớp núi mực vẽ tay sau mép bắc sân (phông `stage` của `ThuyMacBackdrop`, số đo ở `STAGE_RIDGES`, `render/style/thuymac/envPaper.ts`). Các cờ cũ `?idlecam=top` đã gỡ.
- Toàn cảnh: tâm = trọng tâm có trọng số (mình 1,2; quái 1; Ải Chủ 2,6), khoảng cách dãn theo độ rộng nhóm (13,6–27,2 m; khung ngang không có trang UI phủ: × 0,86 và trận đặt thấp xuống 0,09 NDC, xem `WIDE` ở `director.ts`).
- Cận cảnh: Ải Chủ xuất hiện/chết, tuyệt chiêu của mình; vào/ra 0,35 s, giữ 1,5 s (Ải Chủ ×1,4); chiêu cuối cách nhau ≥ 2,5 s, Ải Chủ luôn được ưu tiên.
- Rung màn hình giữ nguyên theo cài đặt "Rung màn hình" (`eng.shake`).

## Vòng cải thiện sân khấu (30/11, #1007 #1008)
- **Áp sát:** đòn thường cận chiến đưa phe ta tới cách địch `STAND_OFF` = 1,7 m (Ải Chủ: `BOSS_STAND_OFF` 6,4 m, Ải Chủ không tự bước tới), vào 0,22 s, giữ 0,9 s sau đòn cuối, lùi 0,35 s; chiêu thi pháp không nhích. Phe ta quay mặt về địch gần nhất còn sống. Hết nhật ký thời gian vẫn trôi để thân về chỗ.
- **Lớp phủ** (`overlay.ts`): thanh máu trên đầu (phe ta ngọc, địch ngà, Ải Chủ kim), banner `Đợt n/m` / `Ải Chủ` / `Thắng` / `Bại` (CSS `.idle-ov-*` ở `ui/idle/idle.css`; chuỗi `idle.banner.*`).
- **Số sát thương** to hơn trên sân khấu (lớp `.dmg-layer.idle`), chí mạng cỡ 46 px màu kim, bật nảy.
- **Camera:** `Director.punch` (kéo gần + hẹp FOV, tắt trong ~0,25 s) khi ta trúng đòn bậc ≥ 1; `wavePull` lùi 3,5 m giữa đợt; khung chừa bán kính Ải Chủ (`Subject.r`), cận cảnh Ải Chủ kéo vào ~0,82 khoảng khung. Vẫn không xoay/lắc.
- **HUD ngoài (BattleHud):** nhật ký chữ ẩn mặc định, nút "Nhật ký" mở.
- Ảnh kiểm phải đặt `--query style=thuymac` (mặc định công cụ chụp là `style=goc`, quái không có viền mực); trận Ải Chủ thử cục bộ: `--boss 1 --query "style=thuymac&idle=mock"`.
- Đo (thuymac, 720p, WebGPU): CPU TB 1,82 ms, p95 2,4 ms, draw tối đa 59, tam giác tối đa 222k.

## Chạy thử
```
pnpm dev   # rồi mở http://localhost:5173/?room=v2&game=idle&mute=1&auto=<tên>   (thêm &boss=1 cho Ải Chủ, &path=the_tu cho Thể tu, &seed=N)
```
Vào Đài bằng `/gm dvt v2` (tài khoản thử). Phím `1`/`2`/`4` đổi tốc độ. Hết trận: nghỉ 1,6 s rồi chạy trận thử kế tiếp.
Chụp ảnh: `pnpm shots idlestage --out <thư mục> [--boss 1] [--secs 40] [--speed 1|2|4] [--dump 1]` (ảnh theo mốc: đầu đợt, cận cảnh, định kỳ).

## Ngân sách hiệu năng (30/11, WebGPU 720p, Vite dev, máy đang chạy worker khác)
Đo bằng `pnpm shots idlestage --perf 1 --boss 0|1 --speed 1|4 --secs 25` (giữ `perf.lock`; CPU = thời gian `Game.frame()`).
| Cảnh | CPU TB | CPU p95 | draw tối đa | tam giác tối đa |
| --- | --- | --- | --- | --- |
| Thí Luyện x1 (Ải 1 Tầng 1) | 2,62 ms | 3,70 ms | 85 | 92,7k |
| Ải Chủ x4 (Hàn Giao) | 2,85 ms | 3,80 ms | 67 | 97,8k |
Ngân sách: < 300 draw, ≤ 2 triệu tam giác, CPU < 8 ms: đạt dư. Đỉnh CPU ~24 ms chỉ ở khung dựng pipeline lần đầu thấy một model.

## Việc còn mở
- HUD/bảng trận idle (HP phe ta theo trận, đợt, tốc độ, "Bỏ qua") là việc của P3-UI; hiện HUD cũ vẫn hiện. Sân khấu đã có `status()`, `setSpeed()`, `skip()`.
- Chặn input game cũ (chuột phải đi, phím chiêu) khi sân khấu chạy.
- Đồng hành/PvP hai phe (`kind: 'pvp'`) đã có bố trí, chưa có trận thử.
- Thay `mock.ts` bằng trận từ server khi `IdleService` (P4 của -333) có; gán `IdleStage.next`.

## Dấu hiệu cơ chế Ải Chủ, Phân Ảnh, màn chọn hướng (30/11, P5-2)

- **Cơ chế Ải Chủ** (`mech`: `summon`, `buff_purge`, `enrage_dmg`, `shield`, `heal`; cue `enrage` dùng chung dấu hiệu `enrage_dmg`): `game/idle/mechFx.ts` phát timeline `data/fx/mon_idle_<kind>.json` (sinh bằng `tools/vfx/gen-fx-idle-mech.py`, đăng ký ở `MON_FX_TIMELINES`) qua `FxRunner.startAt` tại boss; riêng `buff_purge` phát tại phe ta (khiên vỡ). HPL2: đỏ thẫm chỉ ở dấu báo của địch (`mon_boss` cho nổi cuồng và xóa khiên), gọi quái tím mực (`mon_neutral`), khiên thép lạnh (`mon_kim`), hồi lục nhạt (`mon_moc`). Mỗi timeline có âm (`soundAt`). Xem thử: `pnpm shots idlestage --boss 1 --mech 1` (phát từng loại; mock không có boss thật nên dùng quái đang sống).
- **Phân Ảnh** (Luận Đạo): vật liệu nhân bản riêng, đục 0,38 nhấp ±0,06 (`ghostOpacity`, uniform dùng chung, `opacityNode`), nhuộm xám loang `#A5AAA1` 55%. Sau khi một bên gục, CẢ HAI người chơi ở lại trong khung tới hết banner (lượt đổi bên mình là phe B nên replay từng ẩn xác sau `CORPSE_SEC`).
- **Màn chọn hướng tu** từng liệt kê `IDLE_PATHS`; từ 01/12 đã bỏ màn chọn hướng (chỉ còn Kiếm tu; Lâm Thồn là model từ 08/12, đổi ở thẻ Hướng Tu); trước đây lọc `!unlock` làm mất thẻ Lôi tu và Đao tu. `pnpm shots idlestage --picker 1` chụp màn này.
