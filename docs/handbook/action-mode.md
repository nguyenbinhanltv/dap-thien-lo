# Chế độ chơi tay (action mode)

Kế hoạch duyệt 03/12: người chơi tự chạy (WASD/cần ảo), chiêu bấm tay hoặc "Tự động", đòn thường tự đánh quái gần nhất, quái theo bầy/đợt.
Trang này mô tả phần **dùng chung** (mô phỏng từng bước) và **giao thức server** (PR1–PR3). Sân khấu/điều khiển/HUD client (PR5–PR8) sẽ bổ sung sau.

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
- `reward.ts`: `checkActionClaim`, `actionFarmReward`, `actionRunLive`; hằng `ACTION_BONUS` (1,1), `ACTION_RUNS_PER_HOUR` (120), `ACTION_CLOCK_SLACK` (0,9), `ACTION_GRACE_MS` (30 s), `ACTION_PUMP_PAUSE_MS` (15 s).
- `packages/content/src/idleBuild.ts` `actionPlan(build, {mode, stage, tier, seed, low?})`: dựng kế hoạch từ dữ liệu thật (sân = tâm Đài Thí Luyện).

## Giao thức (`packages/shared/src/idle/protocol.ts`)

| Tin | Payload | Phản hồi |
| --- | --- | --- |
| `IDLE_C.ACTION_START` `idle.action.start` | `{reqId, mode:'farm'\|'boss', stage, tier, pills?, low?}` (đan chỉ với boss) | `IDLE_S.RES` + `IDLE_S.ACTION {phase:'start', reqId, token, plan, minDurMs}` |
| `IDLE_C.ACTION_FINISH` `idle.action.finish` | `{reqId, token, won, kills, elites, bossKilled, durMs}` | `IDLE_S.RES` + `IDLE_S.ACTION {phase:'finish', reqId, token, won, kills, reward}` + `IDLE_S.STATE` |

Mã lỗi mới: `run_token` (token sai/đã dùng/hết hạn), `run_fast` (ngắn hơn mức tối thiểu hoặc đồng hồ server chưa trôi đủ; giữ token, thử lại được), `run_cap` (quá 120 trận/giờ), `run_live` (đang có trận sống). Chuỗi hiển thị `idle.err.run_*` ở `packages/content/data/i18n/vi.ui.json`.

## Server (`apps/server/src/idle/action.ts`)

- `action.start`: kiểm điều kiện vào như cày (`canEnter`) hoặc thử Ải Chủ (đã mở, đủ Tầng, chưa hạ, đan hợp lệ, giãn cách `BOSS_COOLDOWN_MS`). Hạt HMAC bí mật, token `randomBytes(16)`. Cày tay cũng đặt `st.farm` để thưởng offline tiếp tục. Trận sống giữ ở `Session.action` (`apps/server/src/idle/core.ts`), chỉ trong bộ nhớ.
- `action.finish` kiểm (`checkActionClaim`):
  - token đúng, dùng một lần (mọi kết cục trừ `run_fast` đều tiêu token);
  - `kills ≤ total`, `elites ≤ tinh anh của kế hoạch`;
  - `won` chỉ khi giết hết (cày) hoặc hạ Ải Chủ (`bossKilled`);
  - `durMs ≥ actionMinDurMs(total)` và ≤ `maxSec`;
  - thời gian thực ở server ≥ 0,9 × `durMs` và trận chưa quá `maxSec` + 30 s;
  - tối đa 120 trận mở mỗi giờ (`IdleService.actionRuns`).
- Thưởng cày: `stage.reward` × `rewardScale` × `ACTION_BONUS`, rơi đồ/Khoáng theo tỉ lệ giết, có trần theo thời gian thực = thời gian trận ở server ÷ chu kỳ một trận cày idle cùng Ải/Tầng (mô phỏng lúc mở trận), nên mỗi giờ không hơn cày idle ngoài `ACTION_BONUS`; thắng thì cập nhật Tầng cao nhất, Nhật Khóa, Dược Liệu, Tự Đẩy Tầng. Ải Chủ: nhánh thắng như `runBoss` (đã hạ + thưởng đầu); đan tiêu ngay lúc mở trận (bỏ dở/hết hạn không hoàn).
- Commit kết thúc lỗi (phiên lệch DB): bỏ phiên như `runFarm`/`runBoss`, client vào lại.
- Commit kind `action` (`apps/server/src/idle/store.ts`), khóa `action:<charId>:<token>`.
- Vòng bơm cày idle (`IdleService.tick`) bỏ qua phiên có trận chơi tay đang sống và nghỉ 15 s sau mỗi trận. Client không gửi `action.start` (bot cũ, bản phát lại) vẫn được bơm như cũ.

## Kiểm

- `pnpm --filter @dtl/shared test` (`src/action/*.test.ts`), `pnpm --filter @dtl/content test` (`src/actionPlan.test.ts`, `src/idleGolden.test.ts`), `pnpm --filter @dtl/server test` (`src/idle/action.test.ts`, gồm SQLite + đối soát sổ cái).
- `pnpm --filter @dtl/bot-client security`: mục `idle(tay)` thử token giả/tái dùng, báo nhanh, giết quá kế hoạch, trường thừa.
- `pnpm bots --count 100`: cứ 4 bot có 1 bot chơi tay (chạy `ActionSim` + `autopilot` headless); 0 dòng `refId` trong log server, rồi `pnpm ledger:check`.
