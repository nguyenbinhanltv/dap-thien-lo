# Chế độ chơi tay (action mode)

Kế hoạch duyệt 03/12: người chơi tự chạy (WASD/cần ảo), chiêu bấm tay hoặc "Tự động", đòn thường tự đánh quái gần nhất, quái theo bầy/đợt.
Trang này mô tả phần **dùng chung** (mô phỏng từng bước) và **giao thức server** (PR1–PR3). Sân khấu, điều khiển và HUD client (PR5–PR7) và vòng server ở client (PR8) ở phần cuối.

## Ngoại lệ có chủ đích: kết quả trận do client quyết

- Chỉ áp cho **kết quả trận chơi tay** (game chơi với bạn bè). Mọi thứ khác giữ nguyên "server quyết định mọi thứ".
- Server **không mô phỏng lại** trận; chỉ kiểm giới hạn hợp lý rồi **tự tính thưởng** trong MỘT commit (transaction) có khóa idempotency `action:<charId>:<token>` và dòng sổ cái (`pnpm ledger:check` phải khớp).
- Giữ nguyên: thưởng offline, Tháp (phát lại), Luận Đạo (server phát lại), `pnpm idle:balance`.

## Lõi chiến đấu dùng chung

- `packages/shared/src/idle/combatCore.ts`: `rollHit`, `idleMarkCount`, `condOk`, `baseCdSec`/`cdSec`/`cdTicks(sk, cdr, tps)`, `skillMaxTargets`, `stanceOn`/`skillReady`, `bossMechDue(m, hpFrac, t, tps)`.
- `packages/shared/src/idle/sim.ts` (idle, tick 0,1 s) và `packages/shared/src/action/sim.ts` (chơi tay, 30 Hz) đều gọi các hàm này.
- Test vàng `packages/content/src/idleGolden.test.ts` khóa nhật ký `simulateBattle` (băm FNV 10 hạt × cày/Ải Chủ/Luận Đạo). Đổi cân bằng có chủ đích: in băm mới bằng `IDLE_GOLDEN_PRINT=1` rồi dán tay.

## Mô phỏng từng bước (`packages/shared/src/action/`)

- `types.ts`: `ActionPlan`, `ActionWave`, `ActionInput {mx, mz, cast: -1..4, auto}` (ô 0..3 = khe Pháp Lệnh theo `slot`, ô 4 = tuyệt chiêu), `ActionCue` (bao trùm `Cue` của `apps/client/src/game/idle/replay.ts`, thêm `tele`), `ActionEnt`, `ActionSummary`, `ActionCooldown`; hằng số `ACTION_HZ`, `HORDE_MUL` (3), `HORDE_HP_DIV` (2,4), `ACTION_PLAYER_SPEED` (6 m/s), `ACTION_SPAWN_RING` (12–16 m), `ACTION_TELE_SEC` (0,8 s), `ACTION_ALIVE_MAX` (40 desktop / 24 thấp).
- `plan.ts`: `makeActionPlan`, `actionWavesFrom` (quái thường ×3 và chia máu, tinh anh/Ải Chủ giữ nguyên), `actionTotals`, `actionMinDurMs(total) = 8000 + 150 × total`.
- `sim.ts`: `new ActionSim(plan, {collide?})`; `step(dt, inp)` tiến đúng một bước 1/30 s và trả `ActionCue[]`. Đọc: `ents`, `ent(i)`, `time`, `ended`, `winner`, `wave`, `waveCount`, `summary`, `cooldowns()`, `resource(i)`, `hasResource(i)`, `markStacks(i, id)`, `teles()`, `aliveFoes()`, `mana()`.
  - Xác định: chỉ dùng PRNG có hạt của kế hoạch. Cùng (kế hoạch, chuỗi ý định) cho cùng chuỗi cue.
  - Chiêu theo `IdleSkill.reach` (`range`, `radius`, `arc`; mô phỏng idle bỏ qua): `damage` đơn mục tiêu, `aoe` vùng tròn (đặt lên mục tiêu khi tầm đủ xa), `line` đường thẳng, `dash` lướt tới, `arc` nón. Tầm kẹp 3–12 m.
  - Quái đuổi, tách nhau bằng lưới; đánh gần có vung tay 0,3 s (chạy ra khỏi tầm là trượt); đòn đặc biệt thành vạch cảnh báo 0,8 s.
  - Số quái sống không vượt `aliveMax`; quái triệu tập của Ải Chủ không tính vào tổng.
- `ai.ts`: `autopilot(sim)` (né vạch, áp sát, lùi khi bị vây), dùng cho test, bot và công cụ đo.
- `packages/shared/src/action/horde/`: Biển Quái (`HordeSim extends ActionSim`, bầy quái lính dạng mảng phẳng + lưới, kiếm bay), xem `docs/handbook/horde.md`. `ActionSim` có các móc `protected` rỗng cho lớp con này (`preAct`, `postAct`, `fieldCleared`, `skillOnField`, `circleOnField`, `fieldStrike`, `autoFoes`, `basicAttack`, và từ H4: `skillAim`, `skillOverride`, `strikeEnt`); chế độ chơi tay thường không đổi hành vi.
- `reward.ts`: `checkActionClaim`, `actionFarmReward`, `actionRunLive`; hằng `ACTION_BONUS` (1,1), `ACTION_MAX_CYCLES` (2), `ACTION_RUNS_PER_HOUR` (120), `ACTION_CLOCK_SLACK` (0,9), `ACTION_GRACE_MS` (30 s), `ACTION_PUMP_PAUSE_MS` (15 s).
- `packages/content/src/idleBuild.ts` `actionPlan(build, {mode, stage, tier, seed, low?})`: dựng kế hoạch từ dữ liệu thật (sân = tâm Đài Thí Luyện).

## Giao thức (`packages/shared/src/idle/protocol.ts`)

| Tin | Payload | Phản hồi |
| --- | --- | --- |
| `IDLE_C.ACTION_START` `idle.action.start` | `{reqId, mode:'farm'\|'boss', stage, tier, pills?, low?, horde?}` (đan chỉ với boss; `horde: true` = trận Biển Quái, server dựng kế hoạch bầy, `docs/handbook/horde.md` mục H5) | `IDLE_S.RES` + `IDLE_S.ACTION {phase:'start', reqId, token, plan, minDurMs}` |
| `IDLE_C.ACTION_FINISH` `idle.action.finish` | `{reqId, token, won, kills, elites, bossKilled, durMs}` | `IDLE_S.RES` + `IDLE_S.ACTION {phase:'finish', reqId, token, won, kills, reward}` + `IDLE_S.STATE` |

Mã lỗi mới: `run_token` (token sai/đã dùng/hết hạn), `run_fast` (ngắn hơn mức tối thiểu hoặc đồng hồ server chưa trôi đủ; giữ token, thử lại được), `run_cap` (quá 120 trận/giờ), `run_live` (đang có trận sống). Chuỗi hiển thị `idle.err.run_*` ở `packages/content/data/i18n/vi.ui.json`.

## Server (`apps/server/src/idle/action.ts`)

- `action.start`: kiểm điều kiện vào như cày (`canEnter`) hoặc thử Ải Chủ (đã mở, đủ Tầng, chưa hạ, đan hợp lệ, giãn cách `BOSS_COOLDOWN_MS`). Hạt HMAC bí mật, token `randomBytes(16)`. Cày tay cũng đặt `st.farm` để thưởng offline tiếp tục. Trận sống giữ ở `Session.action` (`apps/server/src/idle/core.ts`), chỉ trong bộ nhớ.
- `action.finish` kiểm (`checkActionClaim`):
  - token đúng, dùng một lần (mọi kết cục trừ `run_fast` đều tiêu token);
  - `kills ≤ total`, `elites ≤ tinh anh của kế hoạch` (Biển Quái: `total` = `hordeTotals(plan)`, gồm cả quái lính);
  - `won` chỉ khi giết hết (cày) hoặc hạ Ải Chủ (`bossKilled`);
  - `durMs ≥ actionMinDurMs(total)` và ≤ `maxSec`; Biển Quái: `durMs ≥ hordeMinDurMs(lịch sinh, kills, elites)` (mốc lịch thủy triều đã sinh đủ số con báo hạ, trừ 0,5 s);
  - thời gian thực ở server ≥ 0,9 × `durMs` và trận chưa quá `maxSec` + 30 s;
  - tối đa 120 trận mở mỗi giờ (`IdleService.actionRuns`).
- Thưởng cày: `stage.reward` × `rewardScale` × `ACTION_BONUS`, rơi đồ/Khoáng theo tỉ lệ giết, có trần theo thời gian thực = thời gian trận ở server ÷ chu kỳ một trận cày idle cùng Ải/Tầng (mô phỏng lúc mở trận), nên mỗi giờ không hơn cày idle ngoài `ACTION_BONUS` (trần mỗi trận `ACTION_MAX_CYCLES`, Biển Quái `SEA_MAX_CYCLES` = 5 chu kỳ). Thời gian tính thưởng bắt đầu từ `actionPaidFrom` = max(lúc mở trận, mốc chốt sổ `lastSettleTs`; trận cày idle thắng đẩy mốc tới cuối chu kỳ đã trả trước, `nextSettleTs`): trận cày idle thắng trả ngay cho cả chu kỳ phía sau nên trận chơi tay mở trong chu kỳ đó không được trả lại phần ấy (trước 03/12 hai khoản chồng nhau: đo ~1,48× idle/giờ chơi tay, ~1,45× Biển Quái khi nghỉ 16 s giữa hai trận). Tầng cao nhất xét theo thời gian từ lúc mở trận; Nhật Khóa, Dược Liệu và bước thắng Tự Đẩy Tầng theo thời gian chưa trả (thắng đủ giờ mà phần lớn đã được trận cày idle trả thì Tự Đẩy Tầng không tính thắng lẫn thua); thắng thì cập nhật Tầng cao nhất, Nhật Khóa, Dược Liệu, Tự Đẩy Tầng. Ải Chủ: nhánh thắng như `runBoss` (đã hạ + thưởng đầu); đan tiêu ngay lúc mở trận (bỏ dở/hết hạn không hoàn).
- Commit kết thúc lỗi (phiên lệch DB): bỏ phiên như `runFarm`/`runBoss`, client vào lại.
- Commit kind `action` (`apps/server/src/idle/store.ts`), khóa `action:<charId>:<token>`.
- Vòng bơm cày idle (`IdleService.tick`) bỏ qua phiên có trận chơi tay đang sống và nghỉ 15 s sau mỗi trận. Client không gửi `action.start` (bot cũ, bản phát lại) vẫn được bơm như cũ.

### Nhánh Biển Quái (`horde: true`, H5)

Cùng hai tin, cùng token, cùng transaction + sổ cái; chỉ khác ở chỗ dựng kế hoạch và các ngưỡng kiểm. Chi tiết và số: `docs/handbook/horde.md`.

- `action.start {…, horde: true}`: `parseIdleMsg` chỉ nhận boolean và bỏ mọi trường lạ (client KHÔNG gửi được `kit`, `total`, `aliveMax`, `minDurMs`). Cày: server dựng `hordePlan(build, …)` từ `packages/content` (gồm bộ chiêu bầy `plan.horde.kit`, trần sống theo `low`); Ải Chủ (`mode: 'boss'`) bỏ qua cờ, vẫn là kế hoạch Ải Chủ. Trận sống giữ thêm lịch sinh (`run.sched` = `hordeSchedule(plan)`).
- `action.finish`: `total` = `hordeTotals(plan).total` (lính + thực thể); thời lượng tối thiểu = `hordeMinDurMs(sched, kills, elites)` thay `actionMinDurMs` (không phụ thuộc tốc độ diệt; một bước mô phỏng có thể hạ trên 100 con); trần chu kỳ thưởng `SEA_MAX_CYCLES`. Các kiểm còn lại (token một lần, đồng hồ server ≥ 0,9 × `durMs`, `run_cap`, `run_live`) như trận thường.
- Client: `ActionLoop` (tham số `horde`, từ `FLAGS.horde`) gửi cờ, `settle()` chờ `hordeMinDurMs` theo số đã giết; số gửi lên lấy từ `sim.summary`, không từ `actionStore`. Có token thì `actionStore.note().server` = true, HUD tắt dòng "Chơi thử" (kiểm bằng `pnpm shots idlestage --mode action --server 1 --query play=horde`).
- Kiểm: `apps/server/src/idle/action.test.ts` mục "Biển Quái (H5)", `packages/shared/src/action/reward.test.ts`, `pnpm --filter @dtl/bot-client security` mục `idle(bầy)`, `pnpm bots` (một nửa số bot chơi tay đánh Biển Quái).

## Kiểm

- `pnpm --filter @dtl/shared test` (`src/action/*.test.ts`), `pnpm --filter @dtl/content test` (`src/actionPlan.test.ts`, `src/idleGolden.test.ts`), `pnpm --filter @dtl/server test` (`src/idle/action.test.ts`, gồm SQLite + đối soát sổ cái).
- `pnpm --filter @dtl/bot-client security`: mục `idle(tay)` thử token giả/tái dùng, báo nhanh, giết quá kế hoạch, trường thừa.
- `pnpm bots --count 100`: cứ 4 bot có 1 bot chơi tay (chạy `ActionSim` + `autopilot` headless); 0 dòng `refId` trong log server, rồi `pnpm ledger:check`.

## Sân khấu client: trạng thái các PR

| PR | Nội dung | Trạng thái |
| --- | --- | --- |
| PR1 | lõi chiến đấu dùng chung `packages/shared/src/idle/combatCore.ts` | đã merge (#1322) |
| PR2 | `ActionSim` từng bước 30 Hz ở `packages/shared/src/action/`, `actionPlan()` ở `packages/content/src/idleBuild.ts` | đã merge (#1323) |
| PR3 | giao thức server `action.start/finish` (phần trên) | đã merge (#1326) |
| PR4 | kiếm Âm Dương Long Uyên (TSL) | đã merge (#1325) |
| PR5 | `StagePresenter` + `CueSource` tách khỏi `apps/client/src/game/idle/stage.ts` | đã merge (#1324) |
| PR6 | sân khấu chơi tay `apps/client/src/game/action/`, cờ `?play=action` | đã merge (#1328) |
| PR7 | HUD chơi tay `apps/client/src/ui/idle/action/` | đã merge (#1329) |
| PR8 | nối server `action.start/finish`, đổi mặc định sang chơi tay (phần "Vòng server ở client") | đã merge (#1330) |
| PR9 | VFX chiến đấu Long Uyên cho Kiếm tu | đã merge (#1331) |
| PR10 | công cụ đo (cảnh `hanhdao`, `shots idlestage --mode action`, `idle:balance --action`) + tài liệu | phần "Công cụ đo" |

## Chơi thử

- Mặc định (`http://localhost:<cổng>/?mute=1&auto=<tên>`) là chơi tay với server; `?play=idle` về phát lại. Không cần server: `?idle=mock`.
- Tham số: `&model=lam_thon` (model Lâm Thồn, cùng lối chơi Kiếm tu), `&level=<cấp>` (mặc định 8, Ải Chủ 12), `&stage=<Ải>`, `&tier=<Tầng>`, `&boss=1` (Ải Chủ Tầng 10), `&seed=<n>`.
- `?idle=mock` kèm một trong các tham số trên: kế hoạch dựng cục bộ bằng build tham chiếu, không thưởng (công cụ đo/ảnh).
- Diễn Võ Trường (trang `/dienvo`; Chơi tay ở `/dienvo?play=action`), phòng thử `?lab=`, trận thử `?pvp=1` / `?tower=` và trang xem UI `?ui=` luôn phát lại.
- `?play=horde`: Biển Quái (bầy quái lính + kiếm bay tự bắn) chạy trên cùng sân khấu này; từ H5 đi cùng vòng server (`idle.action.start` với `horde: true`, thưởng như chơi tay), xem mục "Nhánh Biển Quái" bên dưới và `docs/handbook/horde.md` (trang sống, có mục "Chơi thử G2"). `&zoom=<0.5–3>` nhân khoảng cách camera Biển Quái.
- Console (chỉ bản dev): `__action.autopilot(true|false)` bật tự lái (né vạch, áp sát), `__action.state()`, `__action.cast(<ô>)`, `__action.setAuto(<bool>)`, `__action.report()` (tóm tắt trận: có token server không, giây, hạ/tổng, quái lính sống/đỉnh, máu thấp nhất, thắng, thưởng; `apps/client/src/game/action/runReport.ts`).
- Ảnh và số đo: `pnpm shots idlestage --query "idle=mock&play=action&style=thuymac" [--renderer webgl2] [--view 390] [--every 4]`. Lệnh tự lái, chụp định kỳ và ghi `perf-action.json` (draw call, tam giác, CPU `Game.frame()`). Thêm `&touch=1` để ép chế độ cảm ứng.

## Điều khiển

- **Chạy:** WASD hoặc mũi tên; cần ảo bên trái trên màn cảm ứng. Camera hướng cố định về bắc, nên W luôn là lên màn hình. Đường chéo không nhanh hơn đường thẳng.
- **Chiêu:**
  - phím 1–4: 4 khe Pháp Lệnh (theo `slot`);
  - phím 5 hoặc R: tuyệt chiêu;
  - bấm ô chiêu thì lệnh được giữ 9 bước (0,3 s) tới khi chiêu hồi xong.
- **Tự động** (mặc định bật, công tắc ở HUD, nhớ trong `idleSettings.actionAuto`): chiêu tự tung khi hồi xong và qua điều kiện Pháp Lệnh. Tuyệt chiêu được xét trước.
- **Đòn thường:** luôn tự đánh quái gần nhất trong tầm.
- **Zoom:** lăn chuột, phím − / =, chụm hai ngón (`apps/client/src/game/idle/stageZoom.ts`). Kẹp ở 0,6–1,3 để bầy quái không ra khỏi khung.
- Bàn phím của idle vẫn thuộc về UI (`engineKeysActive` không đổi). Chế độ chơi tay có trình nghe riêng `ActionKeys`, chỉ sống khi sân khấu chơi tay chạy và bỏ qua khi đang gõ chữ.

## Mã (`apps/client/src/game/action/`)

- `actionStage.ts`: `ActionStage` thay `IdleStage` ở `eng.idle`, cùng mặt `StageDriver` (`apps/client/src/game/idle/stageDriver.ts`).
  - Mỗi khung: `consume(src.advance(dt))` → vạch cảnh báo → `tick` → `buildView` → camera bám theo → `updateBars` → ảnh chụp HUD + hồi chiêu vào `actionStore`.
  - `next(prev)`: xin trận kế (vòng server `ActionLoop`; phòng thử cục bộ: cùng Ải/Tầng, đổi seed).
  - `onEnd(prev)`: báo hết trận một lần (`ActionLoop` gửi `action.finish` từ đây). `abort()` chốt sớm trận đang đánh (vào Ải Chủ, chuyển sang phát lại).
  - `localPlan()`: dựng kế hoạch bằng `actionPlan()` (hoặc `hordePlan()` khi `horde: true`).
  - Biển Quái: `LiveSource` chạy `HordeSim` khi kế hoạch có phần bầy quái; `hordeView.ts` + `minionPool.ts` vẽ quái lính bằng `render/crowd` (chi tiết ở `docs/handbook/horde.md`). Kế hoạch chơi tay thường không đi qua các đường này.
- `liveSource.ts`: `LiveSource` là `CueSource` của trận sống.
  - Bước cố định `ACTION_DT` (1/30 s) bằng bộ tích lũy; tối đa 8 bước mỗi khung.
  - Hit-stop toàn sân khấu chỉ khi MÌNH đánh trúng, lấy cấp nặng nhất, không cộng dồn, theo thang cấp đòn `game/idle/hitTierMap.ts` (#C31): `STAGE_HOLD_MS` 0 / 45 / 60 / 90 ms cho đòn nhẹ / vừa / nặng (gồm đòn hạ quái lính) / chiêu cuối hoặc hạ Ải Chủ.
  - Cùng thang ấy (`stageHitTr`) cho `StagePresenter` chọn `DmgMsg.tr`: khựng, rung, ngã, nảy camera (`STAGE_PUNCH`) của từng thực thể. Mô phỏng chấm bậc 2 cho mọi đòn ≥ 35% máu nên đòn hạ quái lính là "nặng" chứ không phải "chiêu cuối"; đòn của chiêu tối thiểu "vừa". Chỉ là lớp hình.
  - `ActionEnt` được chép sang `StageEnt`. `moving` luôn là 0 vì presenter hiểu cờ này là "đang bước vào sân" và sẽ ẩn thanh máu. Clip chạy của quái suy ra từ vận tốc.
  - Xác quái tan sau `CORPSE_SEC`.
  - Cue `tele` tách ra `takeTeles()`.
- `followCam.ts`: `FollowCam` dùng `followPose` (yaw π, nghiêng 0,95 rad, 12 m × zoom, nhìn trước 1,5 m khi chạy) và lò xo giảm chấn tới hạn `critSpring` (ω = 7).
  - Khung (#C35): tâm nhìn dời về phía camera `drop` 1,1 m (+ `portraitDrop` 0,4 m khi màn dọc hẳn) để ngực người chơi ở ~42% chiều cao khung 1280×720 (~40% ở 390×844 / 360×800) thay vì giữa khung: thanh chiêu + Thanh Khoáng + dock che ~31% dưới màn ngang (~36–38% màn dọc), nên quái lao tới từ phía camera và số sát thương của chúng giờ nằm trên HUD.
  - Trận Ải Chủ: `FollowTarget.focus` = Ải Chủ còn sống (`ActionStage.bossFocus`); tâm nhìn kéo `focusW` 0,4 khoảng cách về phía nó, kẹp 2 m về phía xa / 1,2 m về phía camera / 2,5 m ngang, khoảng cách lùi ×1,1. Ải Chủ phía camera không còn nằm dưới thanh chiêu, Ải Chủ phía xa không cụt đầu ở mép trên; người chơi luôn trên mép HUD.
  - Nhìn xuyên Ải Chủ (#C38, Thủy Mặc): Ải Chủ to (Hàn Giao) đứng giữa camera và người chơi thì phần thân nằm trước người chơi ≥ 0,3 m (ăn hết từ 1 m) trong vòng 1,35 m quanh ngực (đo ở độ sâu người chơi, tròn theo điểm ảnh) bị "đốt thủng": mép rách theo nhiễu bám thân, viền mực cháy + sợi kim tuyến mảnh (`apps/client/src/render/style/thuymac/seeThrough.ts`, gắn vào material Ải Chủ ở `monsterSkins.ts` / `blockInk.ts`). `ActionStage` ghi vị trí ngực + độ mạnh (hiện / tắt 0,3 s khi có / hết Ải Chủ sống) vào một uniform mỗi khung; Tháp / Luận Đạo / phát lại độ mạnh 0, hai nhánh `If` bỏ cả phép chiếu lẫn nhiễu. `Discard` nằm trong `outputNode` (lượt bóng dùng material bóng riêng nên bóng Ải Chủ nguyên vẹn; vạch báo là mesh riêng, không đổi). 0 draw call thêm. `?style=goc` không gắn.
  - Ải Chủ gồng đòn (#C41): từ cue `swing` (đòn thường, trúng sau 0,3 s = `BOSS_SWING_SEC`, `game/action/bossWind.ts`, test đo lại trên `ActionSim`) / `tele` (đặc chiêu, nổ sau `ACTION_TELE_SEC` 0,8 s) của Ải Chủ tới khung sát thương (đồng hồ mô phỏng, đứng cùng khựng), vòng nhìn xuyên co còn `TM_SEE_WIND` 0,6× bán kính trong `TM_SEE_WIND_EASE` 0,15 s (smoothstep) để đầu / vuốt đang báo đòn không bị lỗ ăn. Cùng lúc động tác được hẹn cho khung chạm trùng khung sát thương: đặc chiêu phát `slam` (khung chạm 1,0 s, chạy 1,25×) thay cú đớp `attack` (0,38 s, sớm ~420 ms); đòn thường của Giao phát `attack` 1,26× (`BossMoveKind` `strike`, chỉ skin có số đo khung đớp: `SERPENT_MOVES`). Đòn lớn đã qua khung chạm thì đòn kế / đi lại được cắt vào (`SkinnedCharacter.moveHeld`). `__action.see()` + `pnpm shots idlestage --mode action --boss 1 --windup <N>`.
  - Đồng hồ trận cho lớp hình của quái (#C47): khựng đòn của người chơi (`LiveSource.freeze`, 45–90 ms) dừng `ActionSim`, nên vạch báo của quái và animation quái chạy theo `LiveSource.clock` (= `sim.time` + phần tích lũy, đứng yên khi khựng): `ActionStage` đặt mỗi khung `Vfx.simDt` (mục VFX cờ `sim`, `vfx.hazard(..., sim)`: vòng đầy / nổ) và `EntityManager.foeClockLag` (`AnimState.clockLag`; undefined ngoài chế độ chơi tay). Đòn đã hẹn (`playMove` chờ / chưa qua khung chạm) chỉ theo đồng hồ trận, bỏ khựng trúng đòn riêng của chính con quái; còn lại lấy `min`. Trận chờ nạp / đã xong thì giờ thật. Cue `tele` / `swing` mang `at` (giây mô phỏng của bước phát), hẹn vạch / động tác tính từ đồng hồ ĐẦU khung (`foeMoveDelay`). Tinh anh có đặc chiêu: cú `strike` (clip `attack` chậm lại) chạm đúng lúc vạch nổ thay cú đớp 1× lúc cast; đòn thường của tinh anh / mọi Ải Chủ cũng hẹn `strike` trúng ở 0,3 s. Khung chạm clip `attack` ở `STRIKE_IMPACT` (`apps/client/src/game/character/monsterSkins.ts`, kiểm trên GLB ở `strikeImpact.test.ts`); clip dài (Kiếm Khôi 1,17 s) thì `moveTiming` vào clip muộn (`from`). Đo trong trang: `pnpm shots idlestage --mode action --sync 1 [--syncstop 0.25,0.5|none] [--impacts json]` (`tools/perf/src/lib/syncProbe.ts`, ép hai lần khựng 90 ms trong cửa sổ vạch báo).
  - Khung boss (05/12, `apps/client/src/game/camera/bossFrame.ts`): Ải Chủ / tinh anh CAO đang giao chiến (`TallTracker` ở `ActionStage`: phe B còn sống, `def.boss`/`def.elite`, đỉnh ≥ `minTop` 4 m, cách người chơi ≤ `engageR` 12 m, thôi ở > `releaseR` 16 m) làm camera lùi xa và nâng tâm nhìn chút ít để đỉnh đầu nằm dưới mép trên khung. Quái lính thường không bao giờ làm camera đổi. Đỉnh = `MonsterView.height` (hộp bao LOD0 của model đã nạp × scale) + độ bay lơ lửng đang hiển thị (`MonVis.hover`). Hệ số lùi giải đúng hình học (góc nghiêng, FOV, chỗ đứng quái so với tâm nhìn, điểm cao nhất giả định lệch về phía xa `reach` 0,2 × đỉnh; công thức ở đầu `bossFrame.ts`), kẹp [1, `maxMul` 1,8] trên khoảng cách zoom 1 (zoom của người chơi giữ tỉ lệ); quái thấp tự ra 1 nên không có bậc thang ở ngưỡng. Hệ số trượt riêng: ra `rise` 2,5/s, vào `fall` 0,8/s (boss chết / rời xa thì camera vào lại chậm, không "thở" theo bước chạy), rồi mới qua lò xo khoảng cách. Đầu trận (`start` → `snap`) nhảy thẳng tới hệ số đích. Núm `cam.bossFrame` (Diễn Võ, mô-đun Trận). Đo (05/12, `pnpm shots idlestage --mode action --boss 1`, số `framing.boss[].head` = đỉnh thật trên màn, `framing.dist`): Vân Hải Kình Vương đỉnh −66% → +10–13% khung (13,2 → 23,8 m), Tử Quang Dực Chủ −50% → +12–17% (13,2 → 23,5 m), Hàn Giao −3% → +16–19% (13,2 → ~17,5 m); ngực người chơi 41% → 40–49% khung, vẫn trên mép HUD 69%. Phép đo tràn khung của Diễn Võ: `docs/handbook/dien-vo-truong.md` mục Khung boss. Biển Quái dùng cùng hàm (26 m nên chỉ quái > ~9 m lệch xa mới lùi); Phát lại khung đạo diễn cũng vậy (`Director`, `Subject.top`).
  - Biển Quái (`HORDE_FOLLOW`) giữ bộ số H3: `drop` 0, `focusW` 0.
  - Thỏa `StageCam`: nảy đòn bằng nửa mức của Director; lùi khi sang đợt.
  - Không có cận cảnh hay cut-in 3D vì người chơi đang điều khiển (Lâm Thồn là model Kiếm tu từ 08/12: không còn tranh cut-in 2D riêng).
- `actionInput.ts`: hàm thuần `keysIntent`, `intentToWorld` (ý định màn hình → hướng thế giới theo yaw camera), `castSlotOfKey`, `mergeIntent` (cần ảo thắng bàn phím); lớp `ActionKeys`.
- `actionStore.ts`: kho không phụ thuộc React, nối sân khấu với HUD (PR7).
  - UI → sân khấu: `setStick`, `pressSlot`, `setAuto`.
  - Sân khấu → UI: `publish` ảnh chụp HUD, chỉ báo khi khác (máu làm tròn 0,5%, số quái hạ, đợt, kết quả).
  - Mỗi khung: `frame(cooldowns)` cho thanh kỹ năng ghi biến CSS, không render lại React.
- **Va chạm:** `ActionSim` gọi `collide(p, r)` = `slideOut(collisionOf('dien_vo_v2'), p, groundAt, r)` với cả người chơi lẫn quái. Sân là hình vuông `arena` của kế hoạch.
- **Vạch cảnh báo:** `eng.vfx.hazard(x, z, r, sec, 'spirit', …, danger)` là vùng báo tròn có sẵn, màu cảnh báo HPL2. Đỏ/cam chỉ dành cho vạch báo của quái.
- **Nạp lười:** `apps/client/src/game/engine/frameLoop.ts` `startActionStage` nạp `ActionStage` và bộ dữ liệu idle khi vào level sân khấu với `FLAGS.play === 'action'` (`apps/client/src/base/flags.ts`).

## HUD (`apps/client/src/ui/idle/action/`)

- `ActionHud.tsx` thay `BattleHud` trong `apps/client/src/ui/idle/IdleApp.tsx` khi `FLAGS.play === 'action'`: không có tốc độ ×1/×2/×4 hay Bỏ qua.
  - Dải trên: tên Ải (hoặc Ải Chủ) + Tầng, máu của mình (`BrushBar`), số quái đã hạ `kills/total`, đợt, kết quả khi hết trận, dòng "Chơi thử, chưa nhận thưởng" khi trận không có token server, dòng thưởng server tính.
  - Dải dưới: công tắc "Tự động" (`JadeSwitch`) + `SkillBar`. Desktop đặt giữa, trên dock; cảm ứng dồn sang phải (2 × 2 + tuyệt chiêu), nút ≥ 44 px.
- `SkillBar.tsx`: 4 ô Pháp Lệnh + ô tuyệt chiêu (vòng kim tuyến `tm-ring-gold`), nhãn phím 1–5 chỉ khi có bàn phím. Vòng hồi chiêu là `conic-gradient` theo biến `--cd`; `actionStore.onFrame` ghi `--cd`, `data-state` (`empty`/`cd`/`mp`/`ready`) và số giây thẳng vào DOM mỗi khung, không render lại React. Bấm ô → `actionStore.pressSlot`.
- `Joystick.tsx`: cần ảo 132 px (chỉ màn chạm, `useTouchMode`), giữ con trỏ bằng pointer capture, `joystick()` của `apps/client/src/input/touchMode.ts` → `actionStore.setStick`.
- `cooldown.ts`: toán thuần `cdFrac`, `cdText`, `slotState`, `slotKey`. `action.css`: chỉ token `--u-*`/`--u-tm-*`, hình tròn dùng vòng mực của kit.
- Chuỗi hiển thị: khóa `idle.action.*` trong `packages/content/data/i18n/vi.ui.json`.
- Kiểm: `pnpm --filter @dtl/client exec vitest run src/ui/idle/action src/game/action`.

## Vòng server ở client (PR8)

- `apps/client/src/game/action/actionLoop.ts` `ActionLoop` (dựng ở `startActionStage`, `apps/client/src/game/engine/frameLoop.ts`):
  - mở trận `IdleApi.actionStart({mode, stage, tier, pills?, low: lowProfile()})` (Ải/Tầng = mục tiêu cày của nhân vật, mặc định Ải 1 Tầng 1);
  - hết trận (`ActionStage.onEnd`): chờ tới `minDurMs` + 250 ms kể từ lúc mở (banner kết quả đứng yên, không khai gian thời lượng), rồi `actionFinish` với `durMs` = thời gian thật kể từ lúc mở (hoặc thời lượng mô phỏng nếu lớn hơn, kẹp trần trận) (`apps/client/src/game/action/actionClaim.ts`);
  - lỗi tạm thời (`internal`/`rate`) và `run_fast` thử lại; lỗi khác hiện ở HUD (`idle.err.*`);
  - trận kế: `ActionStage.next` → `actionStart` (Ải Chủ đang chờ trước).
- Ải Chủ: nút ở trang chủ / Thử Thách / Chọn Ải gọi `apps/client/src/ui/idle/bossGo.ts` → `actionBoss.handler` (vòng đăng ký) chốt sớm trận cày (`ActionStage.abort`, vẫn báo kết quả khi đủ giờ) rồi mở trận `boss`.
- Tháp và Luận Đạo vẫn PHÁT LẠI: trận mới tới thì sân khấu đổi sang `IdleStage`, phát xong quay về chơi tay. HUD theo sân khấu (`PlayHud` trong `apps/client/src/ui/idle/action/ActionHud.tsx`).
- `run_cap` / `run_live` / không mở được trận: phát lại cày idle do server đẩy (dòng lý do trên HUD), thử chơi tay lại sau 5 phút (`run_cap`) hoặc 20 s.
- HUD: dòng "Thu được: …" là thưởng server tính (`actionStore.note()`); dòng "Chơi thử, chưa nhận thưởng" chỉ còn với trận không có token (phòng thử `?idle=mock` + tham số).
- `?idle=mock` không tham số thử: cùng vòng với API cục bộ (`createLocalIdleApi().actionStart/actionFinish`, thưởng bằng `actionFarmReward` của shared, không kiểm đồng hồ).
- Ô chiêu 1–4 = luật Pháp Lệnh DỒN theo thứ tự khe (`actionSlotRules`, `packages/shared/src/action/plan.ts`), dùng chung cho `ActionSim` và HUD: chiêu ở khe đầu chưa mở theo cấp không để lỗ ở phím 1, luật lấp khe ≥ 4 vẫn bấm được. Ô trống có chú thích (`idle.action.empty.tip` / `.ult`).
- Camera bám theo 12 m (người chơi ~15% chiều cao khung 1280×720, ngực ở ~42% từ mép trên, #C35), màn dọc lùi thêm tối đa 1,25 lần (`portraitMul`). Quái thường không mang bảng tên ở chế độ này (`EntityManager.labelsEliteOnly`).

## Hiệu năng (03/12, Vite dev, `idle=mock`, Kiếm tu cấp 8, Ải `ai_nk_1` Tầng 1, tự lái)

| Renderer | Khung | draw p95 / max | tam giác max | CPU `frame()` TB / p95 |
| --- | --- | --- | --- | --- |
| WebGPU | 1280×720 | 67 / 96 | 0,63 M | 2,1 / 2,9 ms |
| WebGL2 | 1280×720 | 65 / 74 | 0,41 M | 2,1 / 2,8 ms |
| WebGPU | 390×844 (cảm ứng) | 58 / 66 | 0,39 M | 2,0 / 2,7 ms |

Số quái sống cùng lúc bị kẹp ở `aliveMax`: 40 trên desktop, 24 ở chất lượng thấp/cảm ứng. Ở Tầng 1 bầy chết nhanh nên hiếm khi quá 10 con.

### HUD (PR7, cùng điều kiện, có HUD React)

| Renderer | Khung | draw p95 / max | tam giác max | CPU `frame()` TB / p95 |
| --- | --- | --- | --- | --- |
| WebGPU | 1280×720 | 65 / 73 | 0,41 M | 2,25 / 3,1 ms |
| WebGL2 | 1280×720 | 67 / 77 | 0,42 M | 2,3 / 3,3 ms |
| WebGPU | 390×844 (cảm ứng) | 61 / 69 | 0,40 M | 2,0 / 2,7 ms |
| WebGL2 | 390×844 (cảm ứng) | 63 / 69 | 0,40 M | 2,3 / 3,2 ms |

## Công cụ đo (PR10)

- `pnpm shots idlestage --mode action [--boss 1] [--view 390 --query touch=1] [--renderer webgl2] --out <thư mục>`: trận thử cục bộ (`idle=mock&play=action`, Kiếm tu cấp 8 Ải `ai_nk_1` Tầng 1; `--boss 1` cấp 12 Tầng 10), tự lái, ghi `perf-action.json`. Không có `--mode action` thì đo chế độ phát lại.
- Cảnh `hanhdao` (`tools/perf/src/lib/idleScenes.ts`) cho `pnpm bench:load`, `pnpm compat`, `pnpm check:black` (mặc định của `check:black`): chờ `__action.state().steps > 15` rồi bật tự lái. Các cảnh phát lại (`thiluyen`, `aichu`, `thap`, `pvp`) ghi `play=idle` tường minh.
- `pnpm idle:balance --action [--paths=kiem_tu] [--stage=<Ải>] [--tiers=1,5,10] [--n=8]` (`packages/content/src/idleActionBalance.ts`): tự lái `ActionSim` so với cày idle cùng Ải/Tầng, thưởng/giờ quy ra "trận cày idle thắng" theo đúng luật server (`actionFarmReward`, trần `ACTION_RUNS_PER_HOUR`).

### Số đo 03/12 (Vite dev, Thủy Mặc)

| Công cụ | Cảnh | Kết quả |
| --- | --- | --- |
| `check:black` | `hanhdao` WebGPU / WebGL2 | đạt cả hai; 52 / 75 draw, 0,22 M / 0,33 M tam giác |
| `bench:load` (20 Mbps, trung vị 2 lần, WebGPU) | `hanhdao` | 13,1 MB tới sân khấu, 16,7 MB tổng; CPU p95 3,1 ms; draw max 82; 0,45 M tam giác |
| `bench:load` (cùng điều kiện) | `thiluyen` (so sánh) | 11,7 MB / 17,7 MB; CPU p95 2,6 ms |
| `shots idlestage --mode action` | WebGPU 1280×720 | CPU TB 2,2 / p95 2,9 ms; draw p95 68 / max 77; 0,39 M tam giác; 0 lỗi console |
| `shots idlestage --mode action` | WebGL2 390×844 cảm ứng | CPU p95 2,9 ms; draw p95 66 / max 70; 0,23 M tam giác; 0 lỗi console |

### Cân bằng (`idle:balance --action`, Kiếm tu Ải `ai_nk_1`, Tầng 1/5/10, n=4)

Tự lái thắng 100%, trận ~65–95 s trong khi chu kỳ cày idle 37–50 s. Từ 03/12 `times` = tỉ lệ giết × số chu kỳ idle đã trôi theo đồng hồ server (trần `ACTION_MAX_CYCLES` = 2): thưởng/giờ chơi tay = 1,10 lần cày idle ở mọi Ải/Tầng đo được (đúng `ACTION_BONUS`); kéo dài trận không lợi hơn vì thưởng tăng đúng theo thời gian thật. Trước đó trần 1 chu kỳ/trận làm chơi tay chỉ được ~0,70–0,75 lần idle.
