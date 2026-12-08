# Đạp Thiên Lộ — Thiết kế game Idle Auto-Battler (SSOT)

> Trạng thái (30/11): **đã cài đặt tới hết P5** (mô phỏng, 9 cảnh giới, 9 hướng tu, Tháp, Luận Đạo); mục 6.2 liệt kê nội dung thật và khớp code. Văn bản gốc: **bản nháp G1 (GDD)**. Nguồn: kế hoạch đổi hướng 2026-11-29 (artifact phiên -332, `idle-pivot-plan`), **Q1–Q15 đã duyệt theo đề xuất**. Mọi con số dưới đây là **giá trị khởi điểm**; P2 chốt bằng mô phỏng (`pnpm idle:balance`, `pnpm idle:progress`), sau đó sửa lại trang này. Schema và dữ liệu mẫu: `packages/shared/src/idle/` và `packages/content/data/idle/` (đã có, kiểm bằng `pnpm content:check`). Logic mô phỏng **chưa có** (việc của P2).

Game đổi từ MMORPG hành động sang **idle auto-battler + xây dựng nhân vật** cho nhóm bạn (≤ 50 người), không thương mại, desktop web. Cảnh giới Ngưng Khí → Dương Thực (cấp 1–47) giữ làm trục tiến triển. Sandbox thành **Đài Thí Luyện** (sân khấu hiển thị trận). Cốt truyện, bản đồ thế giới, bí cảnh, Cửu Kiều, nhiệm vụ, NPC, netcode di chuyển **sẽ xóa** theo đợt X1–X5 sau cổng G3 (không xóa gì ở P1).

## 1. Quyết định đã duyệt (Q1–Q15)

| # | Quyết định |
| --- | --- |
| Q1 | **Reset tiến trình**; giữ tài khoản, danh sách mời, tên, ngoại hình (giới tính; Tủ ngoại trang đã gỡ 01/12); gói "Đạo Hữu Cũ" (ngoại trang riêng + Khoáng/Linh Thạch tỉ lệ cấp cũ, trần thấp); sao lưu file DB trước khi reset |
| Q2 | Cảnh giới (cấp 1–47) là trục chính; đột phá qua Ải Chủ "Đột Phá" |
| Q3 | Trận mô phỏng **hai dải** trừu tượng (không vị trí 2D/3D); 3D chỉ để trình bày |
| Q4 | P2 chỉ có **Kiếm tu + Thể tu**; P5 mở 9 hướng; từ 01/12 chỉ còn Kiếm tu + Lâm Thồn; **từ 08/12 một hướng tu (Kiếm tu), Lâm Thồn chỉ là model** (mục 6.2, 17) |
| Q5 | Nhịp theo mục 12 (≈ 60 ngày chơi nhẹ tới cấp 47; thời gian chủ động ≈ 3–4 giờ tới Ngưng Khí 15) |
| Q6 | Đạp Thiên Tháp **reset theo mùa 14 ngày** (cùng mùa PvP), giữ kỷ lục toàn thời |
| Q7 | Offline: trần **8 giờ** (nâng tới 12 giờ bằng Tụ Linh Trận), hiệu suất 100% |
| Q8 | Đồng hành (Phân Thân/Khôi Lỗi) ở **P7**, bản đầu một nhân vật |
| Q9 | Cường hóa **không phá món**; thất bại tích lũy bảo hiểm |
| Q10 | PvP: **5 lượt/ngày**, có **Phân Ảnh** (đối thủ giả dựng từ hồ sơ cày, gắn nhãn) khi nhóm ít người |
| Q11 | Quà tặng nhỏ giữa bạn bè ở P7; không giao dịch tự do |
| Q12 | Sandbox v2: thu hẹp map (bỏ dốc/bậc/nước), loco v2 còn ~12 clip, dừng `?skills=v2` tới G2 |
| Q13 | Từ vựng mục 2 (đã soát `lore-keeper`; vài tên chưa duyệt đã đổi theo góp ý) |
| Q14 | Gắn tag/nhánh lưu trữ **sau G1**; xóa hàng loạt **sau G3** theo X1–X5 |
| Q15 | Định vị lại thành "idle xây dựng nhân vật + PvP bất đồng bộ" trong `CLAUDE.md`/README ở đợt X5 |

Cờ chạy: từ 30/11 idle là **mặc định** của cả `pnpm dev` lẫn `pnpm build`; `?game=sandbox` vào Sandbox "Đài Thí Luyện". (Trước G3 game mới nằm sau `?game=idle`, mặc định tắt.)

## 2. Từ vựng (nguồn: `glossary.json` mục `idle`)

| Khái niệm | Tên | Ghi chú |
| --- | --- | --- |
| Bản thiết kế trang bị / mảnh | **Đồ Phổ** / mảnh Đồ Phổ | Lưu theo nhân vật, lên cấp bằng mảnh trùng |
| Nguyên liệu rèn (9 hạng theo cảnh giới) | **Khoáng Thạch** | id `kt_*`, `tier = realm + 1` |
| Vùng cày theo cảnh giới / đơn vị | **Ải** / **Tầng** | Ải có nhiều Tầng |
| Trận chốt cổng | **Ải Chủ**; cuối cảnh giới = **Đột Phá** | Dùng kịch bản/VFX Độ Kiếp cũ làm trình bày |
| Chế độ cày liên tục | **Thí Luyện** | Nơi diễn: **Đài Thí Luyện** (Sandbox) |
| Tầng vô tận | **Đạp Thiên Tháp** | "Đạp Thiên" ở đây là tên tháp, không phải cảnh giới |
| PvP bất đồng bộ | **Luận Đạo Đài**; điểm **Đạo Vị**; tiền mùa **Đạo Bài** | Đối thủ giả: **Phân Ảnh** |
| Bảng ưu tiên chiêu | **Pháp Lệnh** | 4 khe chủ động + tuyệt chiêu |
| Tu luyện idle | **Bế Quan** | Thay Đả tọa |
| Cây nâng cấp | **Kinh Mạch** (Công/Thủ/Mệnh Mạch) | Mua bằng Linh Thạch |
| Rèn / tự rèn / lò | **Luyện Bảo** / **Tự Luyện Bảo** / **Lò Luyện Bảo** | Tránh "Luyện Khí" (dễ lẫn Ngưng Khí) |
| Nâng trần offline | **Tụ Linh Trận** | |
| Báo cáo offline | **Thu Hoạch** | |
| Boss tuần cả nhóm | **Tông Môn Ải Chủ** | P7 |
| Hàng đợi đan | **Luyện Đan Phòng** | P7; đã đổi từ "Đan Lô" (trùng chiêu `skl_dan_lo`, chiêu giữ tên tới đợt X) |
| Đồng hành | **Linh Bạn** (4 mẫu; mức gắn bó **Thân Cận**) | P7: Tuyết Vĩ Hồ, Mộc Giáp Khôi, Thanh Phong Kiếm Đồng, Dạ Đăng Linh |
| Boss ngày / bảng điểm tuần | **Nhật Ải Chủ** / **Công Trạng Bảng** (điểm **Công Trạng**, không phải tiền) | P7 |
| Nhiệm vụ / quà / tặng | **Nhật Khóa**, **Tuần Khóa** (**Điểm Khóa**) / **Tín Vật** / **Tặng Lễ** (đối tượng **Đạo Hữu**) | P7 |
| Nguyên liệu đan | **Dược Liệu**: Thanh Diệp Thảo, Ngọc Tủy Chi, Tử Hà Liên Tâm | P7 |
| Tiền mềm / xp | **Linh Thạch** (cột `gold`) / **Tu Vi** | |
| Lực chiến | **Lực chiến (LC)** | Chỉ để so sánh, không quyết thắng thua |

Ranh giới lore: `docs/handbook/lore-boundary.md`. Tên mới không có trong danh sách cấm (`content:check` sạch).

## 3. Vòng lặp và nhịp

> **Từ 03/12 (PR8 kế hoạch chơi tay): cày Ải và Ải Chủ mặc định là CHƠI TAY** (`docs/handbook/action-mode.md`): người chơi điều khiển nhân vật trong `ActionSim` 30 Hz ở client, client báo kết quả trận (ngoại lệ có chủ đích với "server quyết định mọi thứ", chỉ cho KẾT QUẢ TRẬN); server kiểm token/thời lượng/số giết, tự tính thưởng có trần (`actionFarmReward`, ≤ `ACTION_RUNS_PER_HOUR`) và ghi trong một transaction có khóa idempotency + sổ cái. Tháp, Luận Đạo, offline và cày idle (`?play=idle`, hoặc khi chạm trần/lỗi) vẫn do server mô phỏng bằng `simulateBattle` như dưới đây.

```
NÂNG CẤP (Cảnh giới, Kinh Mạch, công pháp, Bản Nguyên, Bế Quan)
   → TRANG BỊ (Luyện Bảo từ Đồ Phổ + Khoáng Thạch, ráp build, Pháp Lệnh)
   → CHIẾN ĐẤU (Thí Luyện / Ải Chủ / Đạp Thiên Tháp / Luận Đạo Đài)
   → thu Tu Vi, Linh Thạch, Khoáng Thạch, mảnh Đồ Phổ, trang bị rơi → quay lại
```

| Khung | Người chơi làm | Hệ thống phải có |
| --- | --- | --- |
| 3–5 phút/lượt mở | Thu Hoạch offline, rèn 1–3 món, so Δ lực chiến, thay món, đẩy Ải Chủ | Tooltip Δ DPS/EHP/LC từ chính bộ mô phỏng; mỗi lần mở ≥ 1 quyết định đáng làm |
| 30–60 phút/phiên | Cày một Ải gom nguyên liệu, chỉnh Pháp Lệnh, thử ở Xưởng Thử Build, đột phá | Xưởng Thử Build (30 s vào bù nhìn) |
| Ngày | Nhiệm vụ ngày (3 mục), 5 lượt Luận Đạo, leo Tháp (không giới hạn lượt, xem mục 6), Thu Hoạch đêm | |
| Tuần/mùa | Mùa 14 ngày, Tông Môn Ải Chủ, Ải Chủ cảnh giới mới | |

Không quảng cáo, không đồng hồ chờ ép buộc (thời gian rèn ngắn và có thể bỏ qua bằng cách chơi tiếp), không tiền thật.

## 4. Chỉ số

**Nền:** `playerBaseStats(level)` và `realmMul` trong `packages/shared/src/formulas.ts` (HP, MP, ATK, DEF theo cấp) giữ nguyên làm cơ sở. Cộng thêm: trang bị (`slots.json` main × `QUALITY_MUL` × hệ số Đồ Phổ), phụ tố (`affixes.json`), bộ (`sets.json`, mốc 2/4), ngọc, cường hóa (`enhanceMul`), Kinh Mạch, công pháp/Bản Nguyên.

**Chỉ số dùng trong trận:** `hp`, `mp` (Linh lực), `atk`, `def`, `critChance`, `critMul`, `cdr`, `dmgPct` (chung/theo loại/theo nguyên tố/theo chiêu), `resElem[5]`, `lifesteal`, `regen` (HP/s, MP/s), `shield`.

**Bỏ:** tốc chạy, né, tầm với, ngự kiếm, mọi thứ liên quan vị trí.

**Trần** (khởi điểm): `critChance` ≤ 0,75; `cdr` ≤ 0,50; `resElem` ≤ 0,70; `lifesteal` ≤ 0,25. Mặc định `critChance` 0,10, `critMul` 1,6 (`CRIT_CHANCE`, `CRIT_MULT`).

**Kinh Mạch:** ba tuyến, mỗi tuyến mua cấp liên tục bằng Linh Thạch.

| Tuyến | Thưởng mỗi cấp | Mốc 10/25/50 cấp |
| --- | --- | --- |
| Công Mạch | +0,8% ATK | +crit, +ST crit |
| Thủ Mạch | +0,8% DEF, +0,6% HP | +kháng nguyên tố |
| Mệnh Mạch | +1,0% HP, +0,5% hồi phục | +hút máu, +cdr |

Chi phí cấp k: `c0 × 1,10^k` (c0 khởi điểm 60 Linh Thạch), trần cấp theo cảnh giới (`10 × (đại cảnh giới + 1)`). P2 chỉnh để Kinh Mạch là bể hút Linh Thạch chính cùng cường hóa.

## 5. Mô phỏng trận (P2 viết, đặc tả ở đây)

**Hàm thuần** `simulateBattle(input) → { result, events[], stats }` trong `packages/shared/src/idle/`. Đầu vào: snapshot build đã tính (chỉ số, chiêu, Pháp Lệnh, cộng hưởng), định nghĩa phe địch, `seed`. Không đọc đồng hồ, không `Math.random`. Server tính kết quả chính thức; client chỉ phát lại nhật ký.

- **Tick 0,1 s**; trần trận: PvE 60 s, Ải Chủ theo `enrageSec` (≤ 120 s), PvP 90 s. Hết giờ không diệt hết địch = thua.
- **PRNG có hạt** (mulberry32). Chí mạng dùng **bộ tích lũy giả ngẫu nhiên**: mỗi đòn cộng `p` vào bộ đếm, ra crit khi bộ đếm ≥ 1 rồi trừ 1, khởi tạo bằng số rút từ PRNG (giảm phương sai; PvP phản ánh build chứ không phản ánh may rủi). Không có dao động ±10% như `computeDamage` cũ.
- Chỉ dùng `+ − × ÷`, `Math.floor/min/max/sqrt` trong đường chính thức.
- **Sân khấu hai dải:** mỗi phe có hàng trước/sau. Địch vào hàng trước theo `arriveSec` của nhóm (`WaveGroupDef`). Đòn cận chiến chỉ trúng hàng trước (còn sống); đòn xa/AoE theo `shape` của chiêu. Chiêu nhắm: một mục tiêu (hàng trước, ít HP nhất) hoặc N mục tiêu (`aoe`).
- **Đòn thường:** lịch tự động theo `combo.hits[].lock` (0,42 / 0,42 / 0,60 s, lặp), `power` 0,40/0,40/0,64 như `skills.json`. Chu kỳ 3 đòn = 1,44 s.
- **Chiêu chủ động:** mỗi tick, nếu nhân vật rảnh (hết `lock`), duyệt Pháp Lệnh theo thứ tự khe; chọn khe đầu tiên có chiêu sẵn sàng (hết hồi chiêu × (1 − cdr), đủ MP) và điều kiện đúng; không có thì đánh thường. Thời gian khóa của chiêu = `windup + recovery` trong dữ liệu chiêu.
- **Tuyệt chiêu (`ult`):** một khe riêng, mặc định điều kiện `ready`; P2 thêm trường vào schema (`TACTIC_SLOTS` hiện là 4 khe chủ động).
- **Điều kiện Pháp Lệnh** (`TacticCondKind`): `ready`, `targets_gte` (≥ N địch sống ở hàng trước), `target_elite` (mục tiêu là tinh anh/boss), `hp_below`, `mark_has` (dấu ấn trên mục tiêu), `mp_gte`.
- **Địch:** `monsterStats(level, hpMul, atkMul)` × `growth^(tầng−1)`; DEF theo cấp tầng (`enemyLevel + levelPerTier × (tầng−1)`). Mỗi quái đánh theo `attackCd` của `monsters.json`, `power` 1,0. Chiêu quái (`monskill`) chuyển thành kịch bản theo thời gian; vạch báo đỏ chỉ là trình bày.
- **Dấu ấn, nguyên tố, trạng thái:** tái dùng `marks.json`, `elements.ts` (`elemCounter`, `counterMul`), `chain.ts`/`skillrules.ts` ở phần công thức; mọi hiệu ứng khống chế tính theo tick (thay mili giây của `skillv2`).
- **Nhật ký sự kiện** nén: `spawn / cast / hit / status / death / enrage / wave`, vài KB mỗi trận.
- **Bất biến kiểm bằng fuzz:** không NaN; HP ≥ 0; kết quả không phụ thuộc thứ tự khai báo; cùng `(input, seed)` → cùng nhật ký.

**Triệu hồi, trận pháp, tư thế (P5, `sim.ts`):** `summon` = `count` hiện thân, mỗi `every` giây mỗi hiện thân đánh mục tiêu hàng trước `power × ATK` trong `duration` giây; `formation` = trận dựng `arm` giây rồi mỗi nhịp gây `power × ATK` lên ≤ 5 địch và hồi `heal` × HP tối đa cho người đặt (làm chậm `slow` chưa mô phỏng); `stance` = vào tư thế `duration` giây (giảm sát thương `reduce`), trong lúc đó chiêu có `stanceOf` = id tư thế mới ra được; `revive` bị động. Tất cả xử lý theo tick theo thứ tự thêm vào (xác định). Pháp Lệnh mẫu bỏ khe `stanceOf` nếu chiêu tư thế không có trong Pháp Lệnh (`refBuild`).

### 5.1 Công thức

```
armor(def, K)      = K / (K + def)                 // K = 40 + 12 × cấpHiệuDụng
đòn                = atk × power × (1 + Σ dmgPct) × counterMul(nguyên tố) × (crit ? critMul : 1) × armor(defMụcTiêu, K)
EHP                = hp / (1 − mitigation) × (1 + hồiPhục/shield quy đổi)     // mitigation = def / (def + K)
DPSref             = DPS đo bằng mô phỏng 30 s vào bù nhìn chuẩn của Ải hiện tại
EHPref             = EHP đo cùng điều kiện (hồi máu, hút máu, khiên tính bằng mô phỏng)
Lực chiến (LC)     = k × √(DPSref × EHPref)        // k ≈ 2,5 để nhân vật cấp 1 trần ≈ 100; P2 hiệu chỉnh
```

`computeDamage` cũ (trừ `def × 0,6`) giữ cho game cũ; game idle dùng hàm mới trong `idle/`. LC chỉ để so sánh nhanh: thắng/thua do mô phỏng quyết định (PvE, Ải Chủ, Tháp, PvP).

**Mục tiêu bảng khuyến nghị:** mỗi Tầng có "LC khuyến nghị" `LCrec(tầng)`; P2 sinh bảng này từ mô phỏng bằng cách tìm LC nhỏ nhất của build tham chiếu thắng ≥ 90% trận.

### 5.2 API đã chốt (P2 PR1)

Mã: `packages/shared/src/idle/` (`simtypes.ts` kiểu, `sim.ts` mô phỏng, `formulas.ts`, `cc.ts`, `rng.ts`; test `sim.test.ts`, bộ dựng test `testkit.ts`).

```ts
simulateBattle(input: IdleBattleInput): IdleBattleResult
// input  = { seed, maxSec?, sideA: IdleBuild, sideB: { waves, boss? } | { build }, marks?, noEvents?, startHp?, startMp? }
// result = { winner: 'A'|'B'|'timeout', ticks, seconds, waveReached, wavesCleared, stats, events }
```

- `IdleBuild` = snapshot khóa: `stats` (`IdleStatBlock`), `basic` (chuỗi đòn thường), `skills` (`IdleSkill`, giây trong dữ liệu, mô phỏng đổi sang tick), `tactics` (4 khe), `ult`. Cùng kiểu dùng cho phòng thủ Luận Đạo Đài.
- PvE: `sideB = { waves, boss? }` (quái `IdleEnemy`, Ải Chủ qua `IdleBossRules`: enrage + cơ chế `shield/heal/summon/buff_purge/enrage_dmg`). PvP: `sideB = { build }`. Hết giờ PvE không diệt hết = `timeout` (coi như thua); PvP hết giờ người gọi quyết theo `stats.hpFracA/B`.
- Mọi thời lượng là số nguyên tick (`TICKS_PER_SEC = 10`); không dùng `Math.random`, chỉ `makeRng(seed)` khởi tạo bộ tích lũy chí mạng. `hashSeed(...)` dựng seed (ví dụ `H(matchId, snapA, snapB)`).
- Khống chế: `ccStunTicks` (đã quy đổi tick từ ý tưởng `skillv2`): giảm dần hiệu lực 100/50/miễn trong 8 s, tinh anh ×0,5, Ải Chủ miễn.
- Công thức: `armorFactor`, `ehp`, `idleCombatPower` (= `LC_K × √(DPS × EHP)`), `capStats`, trần chỉ số.
- Trần trận mặc định (`MAX_SEC`): PvE 120 s cho **cả một lượt Ải-Tầng** (5–8 đợt; sửa so với 60 s ban đầu), Ải Chủ/Tháp 120 s, PvP 90 s.
- Hạn chế P2 PR1: chiêu `kind` hỗ trợ `damage/aoe/line/dash/taunt/guard/shield/heal/hot`; chưa có `stance/formation/summon/buff/revive`, tài nguyên công pháp (`res`: kiếm ý, huyết khí), chuỗi chiêu (`chain`), hồi chiêu chia sẻ; `idleSkillFrom(SkillDef)` và dữ liệu thật vào PR2.

## 6. Ải, Ải Chủ, Thí Luyện, Tháp

**Ải** (`StageDef`): một Ải thuộc một đại cảnh giới (`realm` 0–8), thứ tự `order`, `tiers` Tầng (đề xuất 10–40), mỗi tầng 5–8 đợt, đợt cuối tinh anh. Quái/ATK tăng `growth^(tầng−1)` (đề xuất `1,07`); phần thưởng tăng `rewardGrowth^(tầng−1)` (đề xuất `1,05`, thấp hơn để ép người chơi mạnh lên thay vì leo vô hạn). `requires` = Ải phải xong trước.

**Thí Luyện (cày):** chọn Ải-Tầng đã mở; lặp trận đợt 1 → cuối, hết thì vòng lại, tới khi người chơi dừng hoặc offline. Thu Tu Vi, Linh Thạch, Khoáng Thạch (khoảng `[min,max]`), mảnh Đồ Phổ (xác suất), trang bị rơi.

**Ải Chủ** (`BossDef`): ở mỗi tầng bội số 10 và tầng cuối của Ải. Trận stat-check: HP/ATK nhân `hpMul`/`atkMul`; sau `enrageSec` (60–90 s) ATK boss tăng thêm `enrageRamp` mỗi giây; có thể có cơ chế (`shield`, `heal`, `summon`, `buff_purge`, `enrage_dmg`) kích theo mốc HP hoặc thời gian. Thắng lần đầu nhận `firstClear`, các lần sau nhận `repeat` (tùy). **Đột Phá** (`breakthrough = true`) ở tầng cuối của Ải cuối mỗi đại cảnh giới: thắng thì lên đại cảnh giới, trình bày bằng VFX/âm thanh Độ Kiếp (`tribulations.json`) — không còn né sét.

**Đạp Thiên Tháp:** tầng vô hạn, mỗi tầng một đợt; sức địch tăng theo `1,05^tầng` (khởi điểm); **không hồi máu giữa tầng** (HP/MP mang sang); thua ở tầng nào thì dừng, điểm tháp = tầng cao nhất. Reset theo mùa 14 ngày (Q6), giữ kỷ lục toàn thời. Thưởng mùa theo bậc tháp, Khoáng hiếm, hạng nhóm bạn.

**Bản đầu (P5, shared/idle/tower.ts (đã gỡ), server `runTower`):** vào từ cấp 16; mỗi tầng một đợt; tầng bội 5 là tinh anh, bội 10 là Ải Chủ; trần 300 tầng; thang địch lấy các Ải từ Trúc Cơ trở lên, hết thang thì giữ Ải cuối và tăng `growth` của Ải. Lượt leo giữ trong phiên (không lưu), HP/MP mang sang. Thưởng (Linh Thạch, Khoáng, tầng boss thêm mảnh Đồ Phổ và rơi chắc, không Tu Vi) chỉ nhận **một lần cho mỗi tầng mỗi mùa** khi vượt kỷ lục mùa.

**Thưởng mùa và bảng hạng (P5):** khi kỷ lục Tháp thuộc mùa cũ, server tự chốt một lần lúc vào hub/trước lượt Tháp: `20 × tầng` Linh Thạch + `2 × ⌈tầng/5⌉ + 10 × ⌊tầng/50⌋` Khoáng của cảnh giới nhân vật (dưới tầng 5 không thưởng), kỷ lục mùa về 0, toàn thời giữ. Bảng hạng cả nhóm: `idle.tower.board` (top 20 mùa hiện tại). Giao thức: `D:/claude-tmp/notes/idle-tower-board-proto.md` (UI bảng do -341 nối).

**Không giới hạn lượt/ngày (quyết định 30/11):** vì thưởng đã chặn theo kỷ lục mùa nên mở lượt nhiều lần không sinh thêm tài nguyên; chi phí máy chủ bị chặn bằng giãn cách 2,5 s giữa hai yêu cầu (áp cả khi mở lượt mới), cùng mức với cày (3 s). Không cần bộ đếm theo ngày (cũng tránh thêm cột DB).

### 6.1 Quy mô nội dung P5 (quyết định 30/11)

Không làm "~40 Ải mỗi cảnh giới" (≈ 360 Ải). Tổng khoảng **26 Ải** cho 9 cảnh giới (≈ một Ải mỗi hai cấp, như Ngưng Khí 7 Ải/15 cấp), mỗi Ải **20–30 Tầng** (nâng từ 10; Ải Chủ ở mỗi bội số 10 và tầng cuối). Độ dày đến từ số Tầng chứ không từ thêm mẫu quái. Mỗi Ải có hai Ải Chủ: Tầng 10 chặn cổng và mang cờ Đột Phá (nếu có), Tầng 20 là Ải Chủ phụ khó hơn, thưởng gấp đôi, không chặn tiến độ (`idleGen`, hậu tố `_b`). `idle:progress` tính cổng theo Tầng của Ải Chủ (khớp server `best >= boss.tier`), không theo Tầng cuối. Mọi đợt nâng phải giữ nhịp G2: `pnpm idle:progress` lệch ≤ 10% so với bảng G2.

**Tông Môn Ải Chủ (P7):** boss lớn cả nhóm đánh bất đồng bộ, mỗi người 3 lượt/ngày, cộng dồn sát thương, thưởng theo đóng góp.

### 6.2 Nội dung thật sau P5 (khớp code, 30/11)

**Dữ liệu** `packages/content/data/idle/` sinh bằng `pnpm idle:gen` (`packages/content/src/idleGen.ts`, SEEDS + hằng số); không sửa tay JSON.

| Cảnh giới (cấp) | Ải (cấp quái Tầng 1) | Ải Chủ Tầng 10 (cổng) | Khoáng | Đồ Phổ |
| --- | --- | --- | --- | --- |
| Ngưng Khí (1–15) | `ai_nk_1…7` (1, 3, 5, 7, 9, 11, 13) | `ac_nk_1…7`, Đột Phá `ac_nk_7` | `kt_thanh_mach` | `dp_*_r0` |
| Trúc Cơ (16–19) | `ai_tc_1,2` (16, 18) | Đột Phá `ac_tc_2` | `kt_huyen_thiet` | `dp_*_r1` |
| Kết Đan (20–23) | `ai_kd_1,2` (20, 22) | Đột Phá `ac_kd_2` | `kt_xich_luyen` | `dp_*_r2` |
| Nguyên Anh (24–27) | `ai_na_1,2` (24, 26) | Đột Phá `ac_na_2` | `kt_nguyen_quang` | `dp_*_r3` |
| Hóa Thần (28–31) | `ai_hth_1,2` (28, 30) | Đột Phá `ac_hth_2` | `kt_hu_linh` | `dp_*_r4` |
| Anh Biến (32–35) | `ai_ab_1,2` (32, 34) | Đột Phá `ac_ab_2` | `kt_anh_huyen` | `dp_*_r5` |
| Vấn Đỉnh (36–39) | `ai_vd_1,2` (36, 38) | Đột Phá `ac_vd_2` | `kt_dinh_cot` | `dp_*_r6` |
| Âm Hư (40–43) | `ai_ah_1,2` (40, 42) | Đột Phá `ac_ah_2` | `kt_huyen_minh` | `dp_*_r7` |
| Dương Thực (44–47) | `ai_ds_1,2` (44, 46) | `ac_ds_1,2` (Ải chót, không Đột Phá) | `kt_duong_hoang` | `dp_*_r8` |

Tổng **23 Ải × 20 Tầng**, **46 Ải Chủ** (mỗi Ải một Ải Chủ cổng ở Tầng 10 và một Ải Chủ phụ `…_b` ở Tầng 20: khó hơn, thưởng gấp đôi, không chặn tiến độ), **9 Khoáng**, **72 Đồ Phổ** (8 ô × 9 cảnh giới). Mỗi Ải 4 đợt thường + 1 đợt tinh anh; quái dùng lại 94 mẫu của `monsters.json`. Giá Ải: HP/ATK quái `growth^(Tầng−1)` (1,07), thưởng `rewardGrowth^(Tầng−1)` (1,05). Tu Vi mỗi trận = `idleXpNeed(cấp) / TU_VI_DIV[cảnh giới]` (`idleGen.ts`); `idleXpNeed` = `xpNeed` trừ Anh Biến 32–35 (265–286 nghìn/cấp, vì bảng cũ ~55 nghìn khiến cảnh giới này qua trong nửa ngày). Ải Chủ có `bossHp` bù `hpMul` của mẫu quái và `bossTuVi` chỉnh Tu Vi lần đầu để nhịp không tắt tốc.

**Cơ chế Ải Chủ** (`IdleBossMechanicDef`, trong `bosses.json`): `shield` (khiên % HP ở mốc HP), `heal` (hồi % HP), `summon` (gọi quái thường của Ải), `buff_purge` (xóa khiên/guard người chơi), `enrage_dmg` (tăng ATK); kích theo mốc HP hoặc giây; cộng thêm enrage chung (`enrageSec`, `enrageRamp`). Đột Phá có 3–4 cơ chế.

**Hướng tu (từ 08/12: một hướng tu Kiếm tu, hai model).** `IDLE_PATHS = ['kiem_tu']` trong `@dtl/shared` là hướng tu duy nhất. Lâm Thồn **chỉ là model nhân vật** (mục 17): `IDLE_MODELS = ['kiem_tu', 'lam_thon']`, mở ở cấp 30 (`IDLE_LT_UNLOCK_LEVEL`), đổi qua lại tự do qua `idle.model` (thẻ ở Tu Luyện); chiêu, công pháp, tuyệt chiêu, chỉ số, Pháp Lệnh, AI và VFX như Kiếm tu. Pháp Lệnh mẫu ở `tactics.json`, hệ số chỉ số `PATH_STAT_MUL` ở `idleBuild.ts`. 8 hướng `the_tu, dan_su, hon_tu, dao_tu, co_than, co_tu, loi_tu, cam_che_su` đã gỡ (người dùng chốt 01/12; bản đầy đủ ở nhánh `archive/mmorpg-2026-11-30` và lịch sử git trước PR #1233). Nhân vật cũ được ép về `kiem_tu` bằng migration DB `apps/server/src/idledb/kiemtuOnly.ts` (user_version 10; giữ cấp/tiền/đồ, Pháp Lệnh về mẫu, có sao lưu); nhân vật Tuyệt Thức cũ chuyển sang Kiếm tu + model Lâm Thồn ở `apps/server/src/idledb/lamThonModel.ts` (user_version 14, mục 17).

| Hướng | Vai | Ult | Điểm nhấn Pháp Lệnh mẫu |
| --- | --- | --- | --- |
| Kiếm tu `kiem_tu` | dps | `skl_van_kiem_quy_tong` | AoE đa mục tiêu + đòn truy hồn |
| (model Lâm Thồn `lam_thon`) | như Kiếm tu | như Kiếm tu | chỉ đổi hình, mở ở cấp 30 |

Cơ chế chiêu mô phỏng được (mục 5): `damage`, `aoe`, `line`, `dash`, `taunt`, `guard`, `shield`, `heal`, `hot`, `revive` (bị động), `summon`, `formation`, `stance` (+ `stanceOf`). Hệ số `early` theo cấp (về 1 ở cấp 24) giữ nhịp đầu game của các hướng mạnh sớm (Hồn tu, Cổ tu, Cổ Thần, Cầm chế sư, Thể tu, Đao tu).

**Nhịp** (`pnpm idle:progress`, hồ sơ vừa; Kiếm tu cấp 15/23/35/47 = 3,9 / 8,9 / 23,3 / 35,3 ngày; mọi hướng khác lệch ≤ 9% ở bốn mốc này, bảng đầy đủ `pnpm idle:report`). Cấp 47 chăm ≈ 25 ngày, vừa ≈ 35, lười ≈ 87.

**Thang Ải U3 (Mốc Thưởng, Tự Đẩy Tầng, Quét Ải, chấm báo)** (`packages/shared/src/idle/ladder.ts`, server `IdleService`): mỗi Ải có Mốc Thưởng ở Tầng 5/10/15/20 (cắt theo `stage.tiers`) và mốc Ải Chủ (`tier` = 0, hạ Ải Chủ cuối), nhận một lần qua `idle.ms.claim {stage, tier}`; thưởng = Linh Thạch + Khoáng ≈ 10 trận cày ở Tầng mốc (không Tu Vi), Tầng 20 thêm 2 mảnh Đồ Phổ, mốc Chủ thêm 1 mảnh, kèm vé Quét (Tầng 10: 1, Tầng 20: 1, Chủ: 3). Lỗi `ms_unreached`/`ms_claimed`/`ms_bad`/`locked`. **Tự Đẩy Tầng** bật mặc định (`idle.farm.auto {on}`, view `autoPush`, `farm.streak`): đang cày, thắng 3 liên tiếp → lên Tầng (tối đa `pushCeiling` = thắng tới đâu + 1, chặn ở Tầng cổng Ải Chủ chưa hạ), thua 2 liên tiếp → lùi 1 Tầng (Tầng 1 thì dừng); đổi Tầng reset chuỗi; tắt thì giữ Tầng khi thắng và lùi ngay khi thua. Thu Hoạch offline (`farmProfile`) khi bật cũng lên Tầng tới trần nếu xác suất thắng ≥ 0,62 (điểm cân bằng của luật 3/2). **Quét Ải** `idle.scan {boss}`: chỉ Ải Chủ đã hạ, 1 vé `ve_quet` (nguyên liệu, sổ cái `mat`) = 1 lượt, thưởng = `repeat` của Ải Chủ. View thêm `stageMilestones` (Ải → các Tầng mốc đã nhận), `autoPush`, `bossLc` (`bossPower`), `tickets`, `locks` (Thiên Thử cấp 16, Bảo Các sau Ải Chủ đầu) và `badges` (nâng Kinh Mạch, Mốc nhận được, Đồ Phổ mới — tắt bằng `idle.seen`, rèn được, Thu Hoạch chờ). Trạng thái lưu trong `idle_state` JSON (`auto`, `claimed`, `bpSeen`), vé ở bảng `materials`.

**Đạp Thiên Tháp** (`packages/shared/src/idle/tower.ts`, server `IdleService.runTower`): vào từ cấp 16; mỗi tầng một đợt (tầng 5 tinh anh, tầng 10 Ải Chủ), HP/MP mang sang, thua thì dừng lượt, trần 300 tầng; thang địch lấy các Ải từ Trúc Cơ, hết thang thì tăng `growth`; thưởng một lần cho mỗi tầng mỗi mùa; không giới hạn lượt/ngày (giãn cách 2,5 s); thưởng mùa tự chốt khi sang mùa mới (`towerSeasonReward`); bảng cả nhóm `idle.tower.board`.

**Cân bằng Luận Đạo giữa các hướng** (`pnpm idle:pvp`, `packages/content/src/idlePvp.ts`): mô phỏng ma trận 9×9 ngang lực chiến; hệ số PvP `PVP_PATH_SCALE[hướng][mốc cấp][mốc trang bị]` nhân HP và ATK của build khi vào trận Luận Đạo (`pvpBuild`, nội suy theo cấp và theo lực chiến so với ba bộ trang bị mốc), không đụng nhịp cày; khớp lại bằng `pnpm idle:pvp --fit` và dán bảng vào `idlePvp.ts`. Kết quả ở trang bị q2+3: 51/54 ô (hướng × cấp) nằm trong 40–60%, cực trị 38–64%; ở trang bị yếu/mạnh (q0+0, q4+5) 46/54 và 50/54 ô, cực trị 23–71%.

### 6.3 Nhật Khóa / Tuần Khóa (P7-1, 30/11)

Kế hoạch P7 đã duyệt 30/11 (artifact phiên -359 `p7-plan.md`): Linh Bạn, Tông Môn Ải Chủ + Nhật Ải Chủ, Luyện Đan Phòng, Nhật/Tuần Khóa + Tặng Lễ, làm tuần tự P7-0 → P7-8. Đã có (P7-1):

- **Logic chung** `packages/shared/src/idle/quest.ts`: ngày/tuần UTC tính từ `PVP_EPOCH`; mỗi kỳ chọn 3 nhiệm vụ xác định theo `hash(kỳ, charId, cảnh giới)` từ `QUEST_DEFS`; tiến độ chỉ tăng bằng **sự kiện server** (`questEvent`: `farm_win`, `forge`, `km`, `tower_floor`; hệ sau thêm kind) ghi trong cùng commit với hành động; sang ngày/tuần thì reset, đồng hồ lùi không mở lại kỳ cũ.
- **Điểm Khóa** (20/nhiệm vụ ngày, 50/nhiệm vụ tuần) không phải tiền, không ledger. Rương ở 1/2/3 nhiệm vụ xong: Linh Thạch (≈ 1,5–2 phút cày mỗi rương ngày; 5/8/12 phút mỗi rương tuần), **Tín Vật** (`tin_vat`, bảng `materials`), vé Quét, Đạo Bài (rương tuần bậc 2–3). Nhận bằng `idle.quest.claim {kind, tier}`; lỗi `q_bad`/`q_unmet`/`q_claimed`.
- **Lưu**: `IdleCharState.quest` nằm trong JSON `idle_state`; nguyên liệu túi (`tin_vat`, `dao_bai`, `hb_*`, `dan_*`, `lb_*`) = `IdleCharState.bag`, ánh xạ `materials` nên `ledger:check` tự phủ. Khóa idempotency mới ở `idleKey` (P7-0).
- **UI**: nút "Nhật Khóa" ở `HomeSide` (chấm báo `badges.quest`) mở `QuestPanel` (kit `tm`). Chưa làm: chip HUD Thí Luyện riêng, hook sự kiện Luận Đạo/Nhật Ải Chủ/đan (đến cùng hệ tương ứng), kho mẫu mở rộng (~14 ngày/~8 tuần).
- Số thưởng là khởi điểm; kiểm trần ≤ 10% nguồn lực/ngày bằng `idle:progress --p7` ở cổng G7b.

### 6.4 Luyện Đan Phòng (P7-2, 30/11)

- **Logic chung** `packages/shared/src/idle/alchemy.ts`: Dược Liệu 3 bậc theo cảnh giới (`hb_thanh_diep_thao` cảnh giới 0–2, `hb_ngoc_tuy_chi` 3–5, `hb_tu_ha_lien_tam` 6–8), rơi ≈ 0,15 mỗi trận cày thắng (`HERB_DROP_RATE`, không có ở Thu Hoạch offline). 3 khe mẻ; công thức `rc_<đan>` (9 loại: Mãnh Lực/Kim Cương/Bạo Huyết × Hạ/Trung/Thượng Phẩm), mỗi mẻ 1–3 viên, 10/30/60 phút (Đan sư −20%, 15% +1 viên chốt lúc bắt đầu), tiêu Dược Liệu + Linh Thạch (≈ 2/4/8 phút cày mỗi viên) ngay khi bắt đầu; mẻ xong nằm chờ, thu bất cứ lúc nào (không hết hạn); tồn tối đa 20/loại (bắt đầu bị chặn nếu tồn + mẻ chờ vượt trần). Mở sau khi hạ Ải Chủ đầu tiên.
- **Dùng đan**: gửi kèm `pills` (≤ 2, khác chỉ số) trong `idle.boss` / `idle.tower`; server kiểm có trong túi, buff Công +3/5/6%, Thủ +6/9/12%, Chí mạng +3/5/6 điểm (đã hạ ở P7-3 theo đo G7b) (chịu `capStats`) CHỈ cho đúng trận đó, trừ 1 viên cùng commit (kể cả khi thua). Không dùng ở cày, Thu Hoạch, Luận Đạo. Không có đan Tu Vi; Tụ Khí Đan (nâng trần offline 1 lần) chưa làm.
- **Lưu**: `IdleCharState.alch` (3 khe) trong `idle_state`; Dược Liệu/đan trong `bag` → `materials` (`hb_*`, `dan_*`), ledger tự phủ. Giao thức `idle.alch.start {slot, recipe, count}` / `idle.alch.claim {slot}`; lỗi `alch_*`, `no_pill`. View `alch`, chấm báo `badges.alch`. Sự kiện nhiệm vụ mới `pill_use`, `alch_claim`.
- **UI**: biểu tượng Luyện Đan Phòng ở trang Luyện Bảo mở `AlchPanel`; `PillPicker` trước nút Khiêu Chiến Ải Chủ và Đạp Thiên Tháp.
- Chưa làm: đổi Dược Liệu bằng Linh Thạch ở Bảo Các, hệ số phòng, icon đan (sheet `p7_07`), đo `idle:progress --p7` (gộp vào cổng G7b cùng Linh Bạn).

### 6.5 Linh Bạn (P7-3, 30/11)

- **Mô hình** (`packages/shared/src/idle/companion.ts`, `sim.ts` `runCompanion`): hiện thân thường trực KHÔNG HP, không bị địch nhắm, không chết (Q3), xác định theo tick (không RNG) nên giữ bất biến "xác định theo (đầu vào, hạt)". `IdleBuild.companion` = `{ id, role, every, power, element?, guardOnLow? }`, chỉ phe A. Vai: `strike` (đánh mục tiêu hàng trước `power × ATK` mỗi `every` s, ghi `cast k:'comp'`), `guard` (khiên `power × HP` mỗi `every` s), `support` (hồi `power × HP` mỗi giây; Dạ Đăng Linh thêm −10% sát thương nhận 3 s khi chủ < 50% HP, hồi chiêu 10 s). 4 mẫu: Tuyết Vĩ Hồ (xung, thủy, 1,6 s), Mộc Giáp Khôi (hộ, 8 s), Thanh Phong Kiếm Đồng (xung, kim, 1,1 s), Dạ Đăng Linh (trợ).
- **Chỉ số suy từ chủ**, hệ số cấp Linh Bạn `1 + 0,14 × (cấp − 1)`, cấp 1..10. Mở ở cấp 24: nhận miễn phí một trong hai mẫu `free` (Tuyết Vĩ Hồ / Mộc Giáp Khôi) bằng `idle.comp.claim`; mẫu còn lại mở bằng 1 mảnh `lb_<mẫu>`; nâng cấp tốn mảnh (1,1,2,2,3,3,4,4,5) + Linh Thạch (3…30 phút cày) bằng `idle.comp.up`; `idle.comp.set` đổi bạn đi cùng, khóa 10 phút sau mỗi lần đổi. Mảnh từ Tông Môn/Nhật Ải Chủ (P7-5).
- **Không vào Luận Đạo v1** (Q1): `snapshotOf` của `pvp.ts` bỏ `companion`. Có trong Thí Luyện, Ải Chủ, Tháp, hồ sơ cày/Thu Hoạch (qua `buildOfState`). Lực chiến: bạn xung nằm trong DPS đo; bạn hộ/trợ cộng EHP `companionSustain` (hệ số giảm 0,25).
- **Cân bằng** (`pnpm idle:comp`, trung bình 9 hướng tu, Δ LC ở bạn cấp 1/5/10): Tuyết Vĩ Hồ +3,4/+5,6/+8,3%; Mộc Giáp Khôi +3,2/+5,0/+7,2%; Thanh Phong Kiếm Đồng +5,0/+7,1/+9,7% (cấp 24; thấp hơn ở cấp 47); Dạ Đăng Linh +4,5/+6,4/+8,7%. Trần `COMPANION_LC_CAP` = +8% ở cấp tối đa (bạn xung cấp 47 có hướng tu thấp ~+2%).
- **Nhịp 60 ngày** (`pnpm idle:progress --p7=all`, hồ sơ "vừa", Kiếm tu, 4 hạt; Linh Bạn xung nâng 1 cấp/3 ngày từ cấp 24, đan Công+Thủ bậc cao nhất LUÔN dùng ở mọi Ải Chủ = trường hợp xấu nhất, rương nhiệm vụ): cấp 47 trung bình ngày 36,1 (cơ sở) → 34,0 (P7), nhanh hơn ≈ 5,8% (từng hạt −1% … −12%); cấp 24 không đổi đáng kể. Hồ sơ chăm/lười lệch ≤ 2% (một hạt). Đã hạ hệ số đan (Công +3/5/6%, Thủ +6/9/12%, Chí mạng +3/5/6 điểm) vì mức đầu (Công +8–16%) làm cấp 47 nhanh hơn 13,6%.

### 6.6 Tông Môn Ải Chủ + Nhật Ải Chủ (P7-5, 30/11)

- **Logic chung** `packages/shared/src/idle/sect.ts`; **server** `apps/server/src/idle/sect.ts` (`SectService`, cùng kiểu `PvpService`, kênh `idle.sect.*` / `idle.day.hit`, phản hồi `idle.s.sect.*`). Tuần = 7 ngày UTC từ `PVP_EPOCH` tính lười (không cron); boss tuần xoay Hắc Lân Cự Mãng → Cổ Tượng Thiết Khôi → Vong Đăng Quỷ Mẫu (v1 dùng lại mô hình/cơ chế Ải Chủ Đột Phá của cảnh giới người đánh, tên boss tuần ở glossary `idle.sectBosses`).
- **Công bằng giữa cấp**: máu boss theo cảnh giới (`SECT_BOSS_HP`, hiệu chỉnh bằng `pnpm idle:sect` để người tham chiếu gây ≈ 4% máu mỗi lượt); điểm Công Trạng = `⌊1000 × sát thương / máu boss⌋` cộng dồn trong tuần. Công Trạng không phải tiền. Trận 90 s, Linh Bạn có tham gia, đan dùng được (`pills` ≤ 2).
- **Luật**: cấp ≥ 16; 3 lượt/ngày UTC, cách nhau ≥ 3 s; mục tiêu nhóm `N_hoạtĐộng(14 ngày, chốt khi tuần tạo, ≥ 3) × 21 × 0,04 × 0,55`; một lượt = MỘT transaction (`sect_try` PRIMARY KEY (tuần, nhân vật, ngày, số thứ tự) chống đồng thời, `UPDATE total = total + ?`, trừ đan + thưởng qua `applyIdleDelta`, khóa `sect:`). Thưởng lượt: ≈ 1,5 trận cày + 1 Dược Liệu. Hạ boss (cả nhóm, ≥ 3 lượt): Linh Thạch ≈ 10 phút cày + 2 Tín Vật + 3 Dược Liệu, `idle.sect.claim {what:'kill'}`. Cuối tuần (≥ 5 lượt): 3 Đạo Bài + 2 Tín Vật, nửa trên thêm Dược Liệu bậc 3, top 3 thêm mảnh Linh Bạn (`what:'week'`, tuần chưa nhận gần nhất). **Nhật Ải Chủ**: 1 lượt/ngày, máu ≈ 3% boss tuần, thưởng 2 Dược Liệu + 1 vé Quét (+1 Tín Vật khi thắng, 10% mảnh Linh Bạn).
- **DB** (`DATA_VERSION` 9): `sect_week`, `sect_hit`, `sect_try`, `day_boss`. Chưa làm: UI (P7-6), sự kiện nhiệm vụ "gây % máu Tông Môn", danh hiệu chữ cuối tuần.

### 6.7 Tặng Lễ / Đạo Hữu (P7-7, 30/11)

- `packages/shared/src/idle/gift.ts` + `apps/server/src/idle/gift.ts` (`GiftService`, kênh `idle.gift.list|send|claim`, phản hồi `idle.s.gift.*`, bảng `idle_gift`). **Đạo Hữu** = cả nhóm (tối đa 50 người đã vào idle, sắp theo hoạt động; chỉ tên, cấp, hướng tu, hoạt động 24 giờ; không email, không tài nguyên).
- **Chỉ Tín Vật** (Q14): gửi trừ NGAY 1 Tín Vật của người gửi trong một transaction (ledger khóa `gift:<id>`); người nhận bấm Nhận mới được +1 Tín Vật (khóa `giftclaim:<id>`; KHÔNG sinh Linh Thạch để tài khoản phụ vòng tặng không tạo tiền, theo soát P7-7). Hạn mức: gửi ≤ 3/ngày UTC, ≤ 1 lần/người/ngày, nhận ≤ 10/ngày; không tự tặng; giãn cách 1,5 s/lệnh; quà hết hạn sau 14 ngày (Tín Vật không hoàn). Chưa làm: 1 Điểm Khóa cho người gửi.
- UI: mục Tặng Lễ cuối trang Bảo Các (`GiftPanel`): hộp thư (Nhận, Nhận Hết) + danh sách Đạo Hữu (nút Tặng).

### 6.8 Bảo Các thật (30/11)

- `packages/shared/src/idle/shop.ts` (logic + view), lệnh `idle.shop.buy {id}` / `idle.shop.exchange` / `idle.shop.banner` trong `IdleService` (cùng commit/`reqId`/sổ cái như rèn), `view.shop`. **Chỉ tiền trong game** (Linh Thạch; Đạo Bài `dao_bai` ở `bag`): không tiền thật, không gacha trả phí. Giá do server dựng từ cảnh giới, client chỉ gửi id.
- **Hằng Ngày** (reset 00:00 UTC, mỗi ô một lần/ngày): Khoáng ×20 miễn phí; Khoáng ×50 = 50 × giá phân giải × 2,5 Linh Thạch; 1 mảnh Đồ Phổ vũ khí tốt nhất = 8 phút cày; Linh Thạch (12 phút cày) = 12 Đạo Bài; Khoáng ×100 = Đạo Bài theo tỉ giá 1 Đạo Bài ≈ 1 phút cày (giá phân giải ×1,5). **Đổi Khoáng**: 20 Khoáng giá `20 × giá phân giải × 3 × 1,2^lần`, tối đa 5 lần/ngày. **Gói Đạo Hữu Mới** (nhận một lần mỗi nhân vật): 30 Khoáng + Linh Thạch ≈ 15 phút cày. Giá Khoáng ≥ 2× giá phân giải nên mua rồi phân giải không có lời (test).
- **Lỗi**: `shop_bought`, `shop_coin` (thiếu Đạo Bài), `shop_cap`, `shop_gone`, `shop_have`; thiếu Linh Thạch trả `linh_thach`. Trạng thái `IdleCharState.shop` trong `idle_state`; tài sản vào `ores`/`shards`/`bag` nên ledger tự phủ.
- **Cân bằng** (`pnpm idle:progress --p7=comp,pills,quest,shop|shopfree`, vừa, 4 hạt, 60 ngày): cấp 47 trung bình ngày 34,0 (P7 không Bảo Các) → 34,7 (mua tham lam Linh Thạch + Đổi Khoáng + gói) / 34,7 (chỉ ô miễn phí + gói): Bảo Các không làm nhanh hơn (trong nhiễu ±1 ngày), nằm trong ngưỡng +3%. Đạo Bài (PvP) chưa mô phỏng.
- Client: `remote.ts` dùng `view.shop` thật; mock cục bộ (`?idle=mock`) giữ nguyên.

## 7. Trang bị và rèn (Luyện Bảo)

Giữ nguyên: 9 ô (`slots.json`), 6 phẩm chất (`qualities.json`, `QUALITY_MUL`), phụ tố theo phẩm (0–5 dòng), bộ, ngọc, luyện lại (`refineCost`), phân giải (`salvageYield`).

**Đồ Phổ** (`BlueprintDef`): mỗi món một Đồ Phổ, theo nhân vật. Rơi dạng mảnh; đủ `unlockShards` mở món; mảnh trùng nâng **cấp Đồ Phổ** theo `levelShards[k]` (k → k+1) tới `maxLevel` (trần theo cảnh giới). Cấp Đồ Phổ tăng chỉ số gốc (`baseMul + levelMul × (cấp − 1)`) và đẩy xác suất phẩm chất cao.

**Rèn một món:**
```
phẩm chất q ~ trọng số  w'_q = qualityWeights[q] × exp(qualityShiftPerLevel × (cấpĐồPhổ − 1) × q)
chỉ số chính      = slots[ô].main × statByIlvl(ilvl) × QUALITY_MUL[q] × (baseMul + levelMul × (cấpĐồPhổ − 1))
phụ tố            = affixes theo qualities[q].affixes, chọn theo weight trong affixes.json, giá trị × (1 + affixFrac...)
chi phí Khoáng     = ceil(oreCost.base × oreCost.growth^(bậc−1)), bậc = 1 + (ilvl − cấp đầu cảnh giới của Đồ Phổ)
chi phí Linh Thạch = ceil(linhThachCost.base × linhThachCost.growth^(bậc−1))
thời gian           = forgeSeconds (nhân 1/(1 + 0,1 × cấp lò))
```
`ilvl` = cấp Tầng nơi nhận nguyên liệu/Đồ Phổ (hoặc cấp tối đa người chơi cho phép). Xác suất và hệ số là khởi điểm.

- **Lò:** 3 lò song song tối đa (`FORGE_SLOTS_MAX`); mở/nâng lò bằng Linh Thạch.
- **Tự Luyện Bảo:** quy tắc "rèn tự động món X khi đủ nguyên liệu; giữ nếu phẩm chất ≥ ngưỡng hoặc có phụ tố trong danh sách; còn lại tự phân giải".
- **Cường hóa:** +1…+N (N theo cảnh giới) bằng Khoáng + Linh Thạch, dùng `enhanceChance(plus)` hiện có; **thất bại không phá món, giữ cấp**, mỗi lần thất bại cộng bảo hiểm `+10%` vào lần sau (reset khi thành công); bỏ Hộ Phù khỏi vòng lặp. Chống lỗ hổng mua-rồi-phân-giải: giá trị Khoáng nhận lại < chi phí (kiểm bằng `OreDef.value` trong `content:check` ở P2).
- **Phân giải:** trả Khoáng + Linh Trần (`salvageYield`) + một phần nhỏ mảnh Đồ Phổ để không thấy phí.
- **Luyện lại phụ tố:** chọn một dòng, khóa các dòng còn lại (khóa tăng giá), tiêu Linh Trần + Tẩy Luyện Thạch.
- **Túi đồ:** 60 ô, khóa món yêu thích, phân giải hàng loạt theo bộ lọc.

## 8. Idle và offline

- **Thu Hoạch khi đăng nhập:** `Δ = min(now − last_settle_ts, cap)`; `cap` 8 giờ, nâng tới 12 giờ bằng Tụ Linh Trận; hiệu suất 100%. Đăng nhập nhiều lần không cộng dồn (mốc `last_settle_ts`). Mốc là cuối phần thời gian đã trả trực tuyến (`nextSettleTs`): trận cày idle thắng trả trước cả chu kỳ phía sau nên đẩy mốc tới cuối chu kỳ (có thể ở tương lai gần), nên rời hub/khởi động lại server ngay sau đó không được Thu Hoạch lại phần ấy (trước 03/12 trùng tối đa một chu kỳ mỗi lần rời ≥ 60 s). Server ngừng/bảo trì thì cộng bù vào trần.
- **Hồ sơ cày** = `(ảiTầng, hashBuild)` → `{chuKỳTrận_s, xácSuấtThắng, kỳVọngRơi}` từ N = 16 trận mô phỏng có hạt, cache LRU. Thưởng lấy mẫu có hạt theo lô 100 trận với `seed = H(charId, lastSettleTs)`; không mô phỏng từng trận. Mục tiêu: < 10 ms/người.
- **Thua nhiều:** nếu `xácSuấtThắng` < 0,5 thì tự lùi về tầng thấp nhất còn thắng ≥ 90% và ghi lý do trong báo cáo.
- **Báo cáo Thu Hoạch:** thời gian, số trận thắng, vật phẩm, món đề xuất thay.
- **Trực tuyến:** cùng cơ chế nhịp ngắn: mỗi 20–30 s một lô trận cho người đang xem; ledger theo `batchId`.
- **Bế Quan:** đả tọa idle cộng Tu Vi cơ sở `meditateXpPerSec(level)` × hệ số; chỉ chạy khi không Thí Luyện, ngưng khi mở Thí Luyện. (P2 chốt hệ số để Bế Quan không vượt Thí Luyện.)

## 9. Luận Đạo Đài (PvP bất đồng bộ)

- **Phòng thủ:** snapshot khóa (chỉ số cuối, chiêu, Pháp Lệnh, cộng hưởng, ảnh nhân vật). Sửa phòng thủ bị khóa 10 phút.
- **Tấn công:** client chỉ gửi ý định `tấn công X`; server dựng snapshot hai bên từ DB, chạy mô phỏng (≤ 1 s), trả nhật ký. `seed = H(matchId, snapA, snapB)` lưu kèm để kiểm chứng. Trận gồm **hai lượt đổi bên**: thắng 2/2, hoặc tổng HP còn lại cao hơn.
- **Đạo Vị:** Elo giản lược, khởi điểm 1000, K = 24, hạng Sơ → Tông Sư (ngưỡng khởi điểm: < 1100 Sơ, 1100–1400 Trung, 1400–1700 Cao, 1700–2000 Đại Thành, ≥ 2000 Tông Sư). Mùa 14 ngày, cuối mùa thưởng theo hạng (Khoáng hiếm, ngoại trang, danh hiệu, Đạo Bài); thưởng mùa **không** đổi sức mạnh vĩnh viễn quá lớn.
- **Ghép:** 5 đối thủ gợi ý quanh hạng ± 1 bậc; làm mới miễn phí 1 lần/giờ; 5 lượt/ngày. Nhóm ít người thì thêm **Phân Ảnh** (snapshot bot từ hồ sơ cày, gắn nhãn).
- **Chống gian lận:** không tin dữ liệu client; seed lưu; ledger cho thưởng; rate limit theo tài khoản/IP (`ratelimit.ts`); trận ghi `pvp_match` cùng thưởng và Đạo Vị trong **một transaction**.

### 9.1 Triển khai P6 (đã có)

- Shared `packages/shared/src/idle/pvp/` (Đạo Vị, mùa từ `PVP_EPOCH` 2026-12-01 UTC, thưởng, snapshot v1, giao thức `idle.pvp.*`); server `apps/server/src/idle/pvp.ts` + `pvpdb.ts` (PvpService, bảng `pvp_*`, cột `pvp_rating.refresh_at/refresh_n`); client `apps/client/src/ui/idle/arena/` (tab Luận Đạo khi API có `arena`).
- Luật chốt: cổng cấp 16 (env `IDLE_PVP_MIN_LEVEL`), 5 lượt/ngày UTC, giãn cách 3 s, phòng thủ khóa 10 phút, làm mới 1 lần/giờ; phòng thủ nhận nửa Δ Đạo Vị ngược dấu; Phân Ảnh K=12, không cho Đạo Bài, không đẩy Đạo Vị qua hạng Sơ; thưởng trận = Đạo Bài (`dao_bai`), thưởng mùa nhận qua `idle.pvp.claim` (≥ 3 trận, khóa ledger `season:<mùa>:<char>`); reset mềm `1000 + (cũ−1000)/2`.
- Hạt trận HMAC khóa server (`IDLE_PVP_SECRET` để dựng lại sau khi khởi động); `pvp_match.seed` lưu để kiểm. Chưa làm: danh hiệu/ngoại trang mùa, cửa hàng Đạo Bài, nhật ký chữ của trận PvP.

## 10. Kinh tế

| Nguồn lực | Nguồn | Hao | Chống lạm phát |
| --- | --- | --- | --- |
| Tu Vi | Thí Luyện, Bế Quan, Ải Chủ | Đột phá tầng/cảnh giới (tự động trừ) | Đường cong `xpNeed` giữ nguyên |
| Linh Thạch | Thí Luyện, nhiệm vụ ngày | Rèn, cường hóa, Kinh Mạch, nâng lò, Tụ Linh Trận | Hao tăng theo cấp; cường hóa + Kinh Mạch là bể hút |
| Khoáng Thạch (9 hạng) | Thí Luyện theo Ải, Ải Chủ, Tháp | Rèn, cường hóa; phân giải trả một phần | Mỗi hạng gắn một Ải/cảnh giới |
| Đồ Phổ (mảnh) | Thí Luyện (xác suất thấp), Ải Chủ, thưởng mùa | Mở món, lên cấp Đồ Phổ | Trần cấp theo cảnh giới |
| Linh Trần | Phân giải | Luyện lại phụ tố, khảm ngọc | Như hiện tại |
| Đạo Bài | Thắng Luận Đạo, thưởng mùa | Cửa hàng mùa (ngoại trang, Khoáng hiếm) | Reset khi hết mùa |

**Ledger:** mọi thay đổi tiền/vật phẩm chạy trong một transaction + khóa idempotency + bản ghi `ledger` (quy tắc bất biến). Khóa idempotency: `batchId` (cày trực tuyến), `offline:<charId>:<lastSettleTs>`, `matchId`, `boss:<bossId>:<attempt>`, `forge:<slot>:<n>`, `enhance:<itemId>:<n>`, `season:<mùa>:<charId>`, `daily:<ngày>:<charId>`. `pnpm ledger:check` mở rộng thêm các `kind` mới (`farm`, `offline`, `forge`, `enhance`, `salvage`, `pvp`, `boss`, `season`, `daily`). Giao dịch giữa người chơi: không có ở bản đầu.

## 11. Dữ liệu và schema (đã có ở P1)

| Dữ liệu | Kiểu (`packages/shared/src/idle/types.ts`) | File (`packages/content/data/idle/`) |
| --- | --- | --- |
| Khoáng Thạch | `IdleOreDef` | `ores.json` |
| Đồ Phổ | `IdleBlueprintDef` | `blueprints.json` |
| Ải | `IdleStageDef`, `IdleWaveDef`, `IdleWaveGroupDef` | `stages.json` |
| Ải Chủ | `IdleBossDef`, `IdleBossMechanicDef` | `bosses.json` |
| Pháp Lệnh | `IdleTacticRule`, `IdleTacticCond`, `IdleTacticPreset` | `tactics.json` |
| Phần thưởng | `IdleRewardDef` | nhúng trong Ải/Ải Chủ |

- Đọc dữ liệu: `@dtl/content/idle` (`IDLE_DATA`). Kiểm: `idleDataErrors` (`validate.ts`) nối vào `pnpm content:check` (`checkparts/idle.ts`); test `packages/content/src/idle.test.ts`.
- Tên hiển thị ở `glossary.json` mục `idle` (ores, blueprints, stages, bosses); chuỗi giao diện mới đi qua i18n như thường lệ.
- Dữ liệu mẫu (P2): 2 Khoáng, 3 Đồ Phổ, **10 Ải** (7 Ngưng Khí, 2 Trúc Cơ, 1 Kết Đan; mỗi Ải 10 Tầng, id `ai_nk_*`, `ai_tc_*`, `ai_kd_1`), **10 Ải Chủ** (Tầng 10 của mỗi Ải; `ac_nk_7` và `ac_tc_2` là Đột Phá), 2 mẫu Pháp Lệnh (Kiếm tu, Thể tu, có khe `ult`). Ải, Ải Chủ, Pháp Lệnh sinh bằng `pnpm idle:gen` (`packages/content/src/idleGen.ts`); sửa số liệu ở đó rồi chạy lại.
- Dựng trận từ dữ liệu: `packages/content/src/idleBuild.ts` (`refBuild`, `refStatBlock`, `stageBattle`, `bossRun`); adapter `packages/shared/src/idle/adapt.ts` (`idleSkillFrom`, `idleEnemyFrom`, `idleMarkFrom`).
- Hệ số quái idle `IDLE_ENEMY_SCALE` (HP ×0,3, ATK ×0,15 khởi điểm): quái game cũ cân cho đánh có né nên không dùng nguyên số.
- `pnpm idle:balance [--paths=kiem_tu,the_tu --q=2 --plus=0 --stage=<id> --tiers=1,5,10 --n=20 --hp= --atk=]`: bảng thắng/thua, thời gian, HP còn lại, DPS/EHP/LC của build tham chiếu và **LC khuyến nghị** (`requiredScale`: hệ số HP+ATK nhỏ nhất để thắng, chia đôi theo log; trận gần như xác định nên tỉ lệ thắng là hàm bậc thang theo sức mạnh).
- `monsters.json` vào bundle client vẫn không chứa `drops`/`gold`; bảng rơi mới của idle (nếu cần tách) nằm ở data server-only theo quy tắc hiện có.

### 11.1 DB idle (P4-DB, `DATA_VERSION` 8)

Mã: `apps/server/src/idledb/` (`store.ts` giao dịch, `offline.ts` thu hoạch, `reset.ts` reset Q1, `audit.ts` đối soát) và `apps/server/src/db.ts` (bảng Drizzle + DDL).

- **Tái dùng cột cũ** thay vì đổi tên: `characters.level/xp` = cấp 1–47/Tu Vi, `gold` = Linh Thạch. Cột mới: `path, method, kinh_mach, tactics, farm_stage, last_settle_ts, offline_cap_h, forge_slots, enhance_pity`. Cột hệ cũ (`x/y/z/room/hp/mp/tele/bk/quests/meta`) **còn nguyên** tới đợt X (chỉ xóa sau G3).
- **Bảng mới:** `materials` (Khoáng, Linh Trần, Đạo Bài), `blueprints` (mảnh + cấp Đồ Phổ), `stage_progress`, `boss_clears`, `idle_tower` (kỷ lục toàn thời + mùa), `forge_jobs`, `idle_report` (báo cáo Thu Hoạch cuối), `pvp_defense/pvp_rating/pvp_match` (chỉ DDL, P6 mới ghi), `idle_meta`. Túi đồ/trang bị Luyện Bảo dùng lại `items` (`inst` JSON).
- **Cửa duy nhất đổi tiền/đồ:** `applyIdleDelta(sqlite, charId, delta, reason, idem, opts)` — một transaction `BEGIN IMMEDIATE`, kiểm không âm, ghi ledger (`gold`, `mat`, `shard`, `item`, `xp` chỉ truy vết, `noop` khi chỉ cần khóa). Khóa idem dựng bằng `idleKey.*`. `pnpm ledger:check` đối soát gold/item/mat/shard (`audit.ts`).
- **Offline** (`settleOffline`): chỉ giờ server; Δ = min(now − last, 8 h | 12 h), < 60 s bỏ qua; đồng hồ lùi → không thưởng, không kéo mốc lùi; mốc > 36 h tương lai → neo lại; cộng + dời mốc cùng transaction, khóa `offline:<charId>:<last>` và so sánh mốc (`expectSettleTs`) nên đăng nhập đồng thời chỉ tính một lần. Hồ sơ cày (`FarmProfile {stageId,tier,cycleSec,winProb}`) do IdleService truyền vào qua `OfflineDeps.profile`; thưởng lấy mẫu có hạt `hashSeed(charId, last)`. Tu Vi tự lên cấp tới cổng Đột Phá (cấp cuối đại cảnh giới).
- **Reset Q1:** `pnpm idle:reset --db <file>` (bắt buộc `--db`; mặc định chạy thử trên bản sao; `--apply` mới ghi, sao lưu `VACUUM INTO` kèm tag thời gian trước). Giữ accounts/invites/tên/ngoại hình/`root`/`wardrobe`/`practice_snap`/ledger; xóa còn lại; ghi ledger bù trừ để `ledger:check` vẫn xanh; cấp gói "Đạo Hữu Cũ" (Linh Thạch 40/cấp trần 2000, Khoáng cùng hạng 3/cấp trần 60 — số khởi điểm chờ duyệt; ngoại trang `itm_dao_huu_cu` chờ content thêm mẫu). Chạy lại bị chặn bởi `idle_meta` + khóa `idle-reset:<charId>`.

## 12. Nhịp tiến triển (mục tiêu)

Giả định: 2–3 lần mở/ngày (5 phút) + 1 phiên 30 phút; offline đêm 8 giờ. Thời gian chủ động tới Ngưng Khí 15 vẫn ≈ 3–4 giờ.

| Mốc | Thời gian | Mở ra |
| --- | --- | --- |
| Phiên đầu | 10 phút | Học Pháp Lệnh, rèn món đầu, thắng Ải 1 Tầng 1–3 |
| Giờ 1 | ≈ 60 phút | Ngưng Khí tầng 5, Tự Luyện Bảo, chọn hướng tu |
| Ngày 1–3 | ≈ 3 ngày | Ngưng Khí viên mãn (cấp 15), Ải Chủ đầu, Ải 2 |
| Tuần 1 | 7 ngày | Trúc Cơ, Luận Đạo Đài, Đạp Thiên Tháp |
| Tuần 2–3 | 14–21 ngày | Kết Đan, nhánh công pháp (tầng 16/20), bộ trang bị mốc 4 món |
| Tuần 4–6 | ≈ 35 ngày | Nguyên Anh → Hóa Thần, Bản Nguyên, đồng hành (P7) |
| Tuần 7–10 | ≈ 60 ngày | Anh Biến → Dương Thực (cấp 47); sau đó Luyện lại, Tháp, Luận Đạo, Tông Môn Ải Chủ |

`pnpm idle:progress` (P2) mô phỏng người chơi theo hồ sơ hành vi (chăm 3 lần/ngày, lười 1 lần/ngày…) và so với bảng trên, sai số cho phép ±25%.

### 12.1 Kết quả mô phỏng P2 (G2 đã duyệt, đã sửa 3 điểm)

`pnpm idle:progress [--profile=cham|vua|luoi|all --days=40 --path=kiem_tu|the_tu]` và `pnpm idle:report --out=<file.md>`. Hồ sơ: chăm (4 lần/ngày, 45 phút chủ động), vừa (2 lần, 25 phút), lười (1 lần, 5 phút); offline 8 giờ/lần đăng nhập, hiệu suất 100% (giữ, Q7).

| Mốc | Kiếm tu chăm / vừa / lười | Thể tu chăm / vừa / lười |
| --- | --- | --- |
| Ngưng Khí 15 | 2,5 / 3,9 / 9,8 ngày | 2,5 / 4,3 / 9,8 ngày |
| Trúc Cơ (cấp 19) | 4,3 / 5,9 / 15,8 ngày | 4,8 / 7,9 / 17,8 ngày |
| Kết Đan (cấp 20) | 4,8 / 6,9 / 16,8 ngày | 5,8 / 16,9 / 19,8 ngày |

Đã sửa theo G2: (1) Thể tu thêm **phản sát thương** (`reflect` 25%, trần 50%), hệ số ATK ×1,2 / HP ×1,4 / DEF ×1,4 và khe 2 dùng `skl_thiet_quyen_chan_dia` khi `ready`; trần PvE 120 s (`MAX_SEC.pve`) và enrage Ải Chủ 90/110 s (thay 75/90); (2) **trang bị rơi** mô hình hóa: mỗi trận thắng 5% rơi một món ô ngẫu nhiên (trọng số phẩm chất `[50,32,14,3.5,0.5,0]`), Ải Chủ lần đầu chắc chắn rơi (`[0,25,50,20,5,0]`), mặc nếu tốt hơn, không thì phân giải thành Khoáng; rèn Luyện Bảo vẫn tự động vào ô yếu nhất (`IdleRewardDef.drop`); (3) giữ `IDLE_ENEMY_SCALE` (HP ×0,3, ATK ×0,15). Thể tu vẫn kẹt ở Ải Chủ Kết Đan 1 (`ac_kd_1`) tới khi có thêm gear: coi là stat-check hợp lệ.

Số Tu Vi mỗi trận chia theo cảnh giới (`TU_VI_DIV_BY_REALM` ở `packages/content/src/idleGen.ts`: 500 / 1900 / 2600 trận mỗi cấp). Còn chú ý: offline 100% làm hồ sơ chăm gần như cày liên tục, chênh lệch chăm/lười chủ yếu là số lần đăng nhập.

### 12.2 P7: Linh Bạn, đan, nhiệm vụ, Tông Môn, Tặng Lễ (30/11)

- **Nhịp** (`pnpm idle:progress --p7=all`, Kiếm tu, hồ sơ vừa, 4 hạt, 60 ngày; Linh Bạn xung nâng 1 cấp/3 ngày từ cấp 24, đan Công+Thủ bậc cao nhất LUÔN dùng ở mọi Ải Chủ = xấu nhất, rương Nhật/Tuần Khóa): cấp 47 trung bình ngày 36,1 → 34,0 (nhanh hơn ≈ 5,8%, ngưỡng 10%). Chăm/lười lệch ≤ 2% (một hạt). Nhiệm vụ ≈ 8,5 phút cày tương đương/ngày, không ảnh hưởng nhịp đo được.
- **Lực chiến** (`pnpm idle:comp`): Linh Bạn cấp 10 cộng +7…+10% (trung bình 9 hướng), cấp 1 +3…+5%. **Tông Môn** (`pnpm idle:sect`): máu boss theo cảnh giới (`SECT_BOSS_HP`) để người tham chiếu gây ≈ 4%/lượt; mục tiêu nhóm 55% số lượt tối đa của nhóm hoạt động; thưởng ≤ vài phút cày/lượt (đo nguồn lực thật sau G7c).
- **Tải** (`pnpm bots --idle --count 100 --duration 90`, server dev, `RATE_LIMIT_EXEMPT=loopback`): 100 bot vào, 0 thất bại, 0 dòng `refId`, RSS 161 MB, CPU ≈ 3–9%, p95 phản hồi 2–4 ms (vào hub 424 ms), sổ cái khớp. Bot chưa gọi lệnh P7 (kiểm gian lận P7 ở bot bảo mật idle: 120 ca đạt).
- Chưa đo: thưởng Tông Môn/Tặng Lễ trong `idle:progress` (cần dữ liệu chơi thật, G7c); Linh Bạn trong Luận Đạo v2 (Q1: không ở v1).

## 13. Trình bày

- Camera Thiên Nhãn giữ (FOV 32°, nghiêng 52°, khoảng cách ~20 m, khóa góc) cộng "đạo diễn": lia theo mục tiêu bị đánh, nhích gần khi tuyệt chiêu (cut-in 0,6 s), kéo xa khi cả đợt vào. Không xoay/zoom.
- Mặc định chơi tay (camera bám theo `FollowCam`, HUD `ActionHud`, `docs/handbook/action-mode.md`); camera Thiên Nhãn đạo diễn ở trên dùng cho trận PHÁT LẠI (Tháp, Luận Đạo, `?play=idle`, lùi khi chạm trần).
- Nhân vật Tripo, quái GLB, VFX/SFX hiện có; giảm tải VFX theo số đơn vị; tốc độ ×1/×2/×4 (chỉ phát lại), nút Bỏ qua, Chế độ tiết kiệm (ẩn 3D).
- Màn: Build, Nâng Cấp, Ải, Lò Luyện Bảo, Túi đồ, Luận Đạo Đài; HUD trận Thủy Mặc. Mọi màn mở trên cùng một cảnh 3D (Đài Thí Luyện) với React UI chồng lên.
- Ngân sách cảnh sân khấu: ≤ 80 draw call, ≤ 330k tam giác (ngân sách chung `docs/handbook/commands.md`).

## 14. Kiến trúc mục tiêu

```
packages/shared/src/idle/   (đã có types + validate; P2: simulateBattle, stats, damage, tactics, forge, offline, pvp)
packages/content/data/idle/ ores, blueprints, stages, bosses, tactics (đã có mẫu)
apps/server/src/idle/       (P4) IdleService, ForgeService, OfflineService, PvpService, SeasonService, ledger, HubRoom
apps/client/src/            (P3) cảnh sân khấu, trình phát nhật ký, ui/idle/{build,forge,bag,stages,arena,hud}
```

Server: tiến trình Node chính chạy mô phỏng (vài ms/trận); một room `HubRoom` Colyseus (xác thực Google, chat, bảng vàng, phát nhật ký); các lệnh (`farm.start`, `forge`, `pvp.attack`…) đi qua tin nhắn có `reqId`. DB: thu gọn `characters` (bỏ vị trí/phòng/quest), thêm `blueprints`, `stage_progress`, `pvp_*`; `DATA_VERSION` +1; reset tiến trình có sao lưu (Q1). Chi tiết bảng ở kế hoạch gốc, mục 6.3.

### 14.1 Server idle đã có (P4 PR2)

- **Giao thức** `packages/shared/src/idle/protocol.ts`: client → server `idle.state`, `idle.farm.start {stage,tier}`, `idle.farm.stop`, `idle.tactics {tactics,ult?}`, `idle.forge {slot,count≤3}`, `idle.km {line}`, `idle.boss {stage,tier}` (mỗi tin có `reqId`); server → client `idle.s.state` (ảnh chụp đầy đủ, gồm LC), `idle.s.res {reqId,ok,err?}`, `idle.s.battle` (nhật ký + `entities` để phát lại, phần thưởng thực nhận, `nextInSec`). Mọi tin qua `parseIdleMsg` (id `[a-z0-9_]`, số nguyên trong miền, bỏ trường thừa).
- **IdleService** (`apps/server/src/idle/service.ts`): giữ phiên theo nhân vật, tick 500 ms chạy trận cày đến hạn (một trận chính thức mỗi `seconds + 3 s`), chạy Ải Chủ theo ý định (giãn cách 3 s), rèn, Kinh Mạch, đổi Pháp Lệnh (chỉ chiêu của hướng tu đã mở). Mỗi thay đổi: clone trạng thái → áp → `IdleStore.commit` (kiểm `expectSeq`, khóa `<kind>:<charId>:<seq>`, delta sổ cái); commit lệch thì hủy phiên.
- **HubRoom** `idle` (`apps/server/src/rooms/idle.ts`): xác thực bằng `GameRoom.onAuth` (cùng tài khoản/nhân vật), token bucket 20 tin dồn + 8/giây mỗi client, 30 tin hỏng thì ngắt (4001), một nhân vật một phiên (4002). Bật mặc định, `IDLE_ENABLED=0` để tắt; `/health` có `idle: {sessions, farming, battles, avgBattleMs}`.
- **Giao diện cho worker DB**: `IdleStore { load(charId), commit({charId, kind, expectSeq, state, delta, key}) }` ở `apps/server/src/idle/store.ts` (hiện `MemoryIdleStore`, mất khi khởi động lại); `settleOffline?(st, now)` truyền vào `IdleServiceDeps` để thu hoạch offline; thay `createIdleStore()` trong `apps/server/src/idle/index.ts` bằng bản SQLite (một transaction: trạng thái + sổ cái + khóa idempotency). Trạng thái lưu là `IdleCharState` (`packages/shared/src/idle/economy.ts`, JSON được, có `seq`).
- **Nối DB (P4 sync)**: `apps/server/src/idle/sqliteStore.ts` (`SqliteIdleStore`, mặc định; `IDLE_STORE=memory` để thử) ánh xạ `IdleCharState` ↔ lược đồ P4-DB: level/xp/gold, `materials` (`kt_*`), `blueprints.shards`, `stage_progress`, `boss_clears`, `farm_stage` (`<Ải>:<Tầng>`), `kinh_mach`, `tactics`, và cột mới `characters.idle_state` (JSON `{seq,lastReq,items}` = trang bị đang mặc + bộ đếm). Mọi commit đi qua `applyIdleDelta` (delta suy ra từ hai trạng thái, khóa `<kind>:<charId>:<seq>`, `expectSettleTs` = mốc chốt sổ trước; mỗi commit đặt `last_settle_ts` tăng chặt). Vào hub: `settleOffline` (idledb) với `FarmProfile` từ `IdleService.farmProfileOf` (5 trận mô phỏng chính thức, tự lùi Tầng nếu xác suất thắng < 0,5), rồi nạp trạng thái. Sửa kèm ở idledb/store.ts: tiêu nguyên liệu/mảnh dùng UPDATE trước INSERT (INSERT … ON CONFLICT với qty âm vi phạm CHECK).
- **Nhật ký sự kiện → clip** (`IdleEvent` ở `simtypes.ts`; `entities[].path` = hướng tu): `spawn` của thực thể phe người chơi = `cue_enter`, của quái = quái vào sân; `cast` với `k:'basic'` + `n` (0,1,2) = đòn thường thứ `n` của chuỗi (`atk_1..3`), `k:'skill'` + `s` = chiêu (`skill_*` hoặc clip mượn), `k:'ult'` = tuyệt chiêu (`ult_van_kiem`, mọi hướng tu từ 08/12); `hit` (`c:1` chí mạng, `s:'reflect'` phản sát thương) = trúng đòn `react_hit`; `stun` (`b` = bị choáng, `v` = số tick) = `react_stun`; `death` = ngã; `end` với `s:'A'|'B'|'timeout'` = `cue_win`/thua (tên clip: `docs/handbook/nhan-vat.md` mục "Tên clip"); `wave`, `enrage`, `mech` cho nhịp trận.
- **Rèn/thưởng**: `forgeQualityOdds(bp, lv)` (shared) cho xác suất phẩm chất để client hiển thị; mọi số dư (Tu Vi, Linh Thạch, Khoáng) là số nguyên, thưởng lẻ làm tròn ngẫu nhiên có hạt (`stochRound`).
- **Nối client (`?game=idle`)**: `apps/client/src/ui/idle/IdleRoot.tsx` vào room `idle` bằng `Game.join(ROOM_IDLE, {path})` rồi dựng `IdleApp` với `remote.ts` (`connectRemoteIdle`: lệnh trả `Promise`, `reqId` từ `lastReq + 1`, chờ `RES` rồi `STATE`; Ải Chủ trả nhật ký đến sau `RES`). `IdleApi` nhận cả bản đồng bộ (cục bộ/mock) lẫn `Promise`; `?idle=mock` giữ API cục bộ + trận thử. Sân khấu 3D (`game/idle/feed.ts`): `runFromBattle` đổi `IdleBattleMsg` thành `IdleRun`, `IdleStage.next = nextFromServer(idleApi)` chờ trận kế do server đẩy. Giao thức thêm `idle.harvest` (nhận báo cáo Thu Hoạch một lần), `IdleRes.made` (món vừa rèn), `IdleViewState.lastReq`.
- **Vào game (`?game=idle`)**: client KHÔNG vào room `world` cũ: `Game.connect` vào room **`idle_stage`** (`apps/server/src/rooms/idleStage.ts`, level `dien_vo_v2`, tên room trong `S.INIT` là `dungeon-dien_vo_v2` để client suy ra level) — **Stage-lite (W2a, 01/12): room Colyseus thuần, không còn `SandboxSim`**: chỉ `joinAuth` + một `PlayerS` + `S.INIT`, không tick/quái/lưu; không vé, KHÔNG chụp/khôi phục nhân vật kiểu phòng tập (`practiceBegin/End` sẽ ghi đè cấp/Tu Vi/Linh Thạch khi rời). `prepareChar` đặt nhân vật ở điểm vào của Đài Thí Luyện (nhân vật mới còn lưu `van_lam`). `IdleRoot` tự cày Ải 1 Tầng 1 cho người mới (chưa cày, cấp 1, chưa thắng trận nào). Sân khấu 3D mở bằng trận đầu server đẩy (`waitFirstBattle`) và nhảy sang trận Ải Chủ ngay khi người chơi bấm (`watchBossBattles`). Cờ `?room=v2` không còn cần cho `?game=idle`.
- **Nhân vật idle và hệ cũ**: `Character.save()`/`tx()` của game cũ KHÔNG ghi `level`/`xp`/`gold` khi `characters.idle_state` đã có (`Character.idleOwned()`), nếu không Sandbox (room `world`) sẽ ghi đè cấp/Tu Vi/Linh Thạch của idle bằng số trong bộ nhớ.
- **Kiểm**: `apps/server/src/idle/service.test.ts` (11 test), `packages/shared/src/idle/protocol.test.ts`, bot bảo mật `SECURITY_ONLY=idle pnpm --filter @dtl/bot-client security http://localhost:<cổng>` (29 mục: ý định sai, trường thừa, reqId lặp, mạo danh, hai phiên, dồn dập, tin rác).

## 15. Lộ trình và cổng

| Phase | Nội dung | Cổng |
| --- | --- | --- |
| P1 (đang làm) | Trang này, schema + dữ liệu mẫu, glossary + soát lore, X0, soát PR #965 | **G1: duyệt GDD** (sau đó gắn tag lưu trữ) |
| P2 | Mô phỏng headless, `idle:balance`, `idle:progress`, golden test, Kiếm tu + Thể tu, 10 Ải + 1 Ải Chủ | G2: duyệt số liệu |
| P3 | Vertical Slice trong Đài Thí Luyện (`?game=idle`, server mock cục bộ) | G3: chơi thử (sau G3 mới xóa hàng loạt X1+) |
| P4 | Server/DB thật, ledger, `netcode-reviewer`, bot 100 | cùng G3 |
| P5 | Nội dung 9 hướng tu, 9 cảnh giới, Tháp | G4a |
| P6 | Luận Đạo Đài | G4 |
| P7 | Tông Môn Ải Chủ, Linh Bạn, Luyện Đan Phòng, Tặng Lễ, Nhật/Tuần Khóa (kế hoạch đã duyệt 30/11, GĐ P7-0…P7-8) | G7a qua; G7b cân bằng; G7c chơi thử |
| P8 | Xóa X1–X5, dọn docs, tải 100 bot | G5: phát hành |

**Xóa an toàn:** gắn tag annotated + nhánh lưu trữ ngay sau G1 (không viết lại lịch sử); X1 UI cốt truyện/quest/NPC/minimap, X2 bản đồ/bí cảnh/Cửu Kiều/level, X3 netcode thế giới, X4 AI quái theo vị trí/party/duel/death, X5 docs/`CLAUDE.md`/asset GC (duyệt riêng). Đồ thị phụ thuộc và thứ tự: tài liệu X0 (artifact phiên -333). Sandbox (`dien_vo`, `practice`) và địa hình mượn của `cuu_kieu` phải giữ cho tới khi Đài Thí Luyện độc lập.

## 16. Còn mở cho P2

1. Hệ số `K` của `armor`, `k` của LC, bảng `LCrec(tầng)`, đường cong `growth`/`rewardGrowth` — chốt bằng `idle:balance` (đã có bản khởi điểm, xem 12.1; G2 duyệt).
2. Khe `ult` trong Pháp Lệnh và cách bị động chọn (xem `skillv2` ở PR #965): giảm dần hiệu lực khống chế đã chép sang `idle/cc.ts` (quy đổi tick, P2 PR1); bị động chọn theo bậc 12/20/28 chưa cần ở P2, sẽ chép từ nhánh của #965 khi làm bị động ở P5; nạp/giữ, phản đòn, cửa nối không dùng.
3. ~~Đan Lô~~ **đã chốt (30/11, P7-0): Luyện Đan Phòng**; chiêu `skl_dan_lo` giữ tên tới đợt X.
4. Danh sách chỉ số bỏ/giữ cuối cùng và tên i18n tương ứng.

## 17. Lâm Thồn: model nhân vật (08/12; trước là hướng tu Tuyệt Thức Kiếm Tu, H2 30/11)

Người dùng chốt 08/12: **"Tất cả giống nhau chỉ khác model nhân vật."** Lâm Thồn dùng chung toàn bộ clip (PR #1560) và toàn bộ bộ chiêu của Kiếm tu; chỉ model 3D khác (`chr_lam_thon`, mắt đỏ, kiếm jian thủ tục).

- **Một hướng tu:** `IDLE_PATHS = ['kiem_tu']`. Model là trường hình thuần: `IdleCharState.model?: 'lam_thon'` (lưu trong `characters.idle_state`; không có = Kiếm tu), `IdleViewState.model`, `IdleBuild.model` → `IdleEntityInfo.model` (nhật ký trận, phát lại, Luận Đạo), `PvpSnapshot.model` / `PvpOpponent.model` / `PvpBattleMsg.opp.model` (trường tùy chọn, snapshot vẫn v1). Mô phỏng (`simulateBattle`, `ActionSim`, `HordeSim`) **không đọc** `model`: cùng build cho ra cùng nhật ký (test `idleBuild.test.ts` "Lâm Thồn chỉ là model").
- **Mở khóa:** cấp 30 (`IDLE_LT_UNLOCK_LEVEL`, `modelUnlocked`). Giao thức `idle.model { model: 'kiem_tu' | 'lam_thon' }` (thay `idle.path`), server `forge.ts#changeModel`: lỗi `same_model` / `level` / `busy` (hai lần đổi thành công cách nhau ≥ `MODEL_COOLDOWN_MS` = 3 s, sống qua vào/ra hub); đổi qua lại không tốn gì, giữ Pháp Lệnh / tuyệt chiêu / tiến trình; ghi qua `applyIdleDelta` (kind `model`, dòng `noop` trong sổ cái).
- **Client:** `StageMatch.model` (trận server: model của thực thể idx 0; chơi tay: `plan.build.model`; trận thử: `IdleRun.model`/`build.model`), hub `myModel`; presenter chọn khóa model `lt` (`gOf`). Trận chơi tay của hub: `ActionLoop` gắn `pres.liveModel` (theo view hub, thắng `match.model`) nên đổi hình ở Tu Luyện giữa trận thì nhân vật đổi ngay (lớp thực thể dựng lại model khi `ps.g` đổi). Trận thử/Diễn Võ: `path=lam_thon` = Kiếm tu + model Lâm Thồn (`startActionLab`, `mockLab`). Cut-in tuyệt chiêu là cut-in 3D của Kiếm tu. Thẻ "Hình nhân vật" ở tab Hướng Tu (`PathScrolls.tsx`, khóa `idle.cult.model.*`). Luận Đạo: chân dung theo `PvpOpponent.model`. Phân Ảnh cấp ≥ 30 mang model Lâm Thồn.
- **Đã gỡ (08/12):** hướng `tuyet_thuc`, công pháp `tuyet_thuc_quyet` (cờ `MethodDef.special`), 5 chiêu `skl_phong_anh_bo`, `skl_mai_hoa_phong_an`, `skl_co_chi_tran_the`, `skl_ngung_than_an`, `skl_ho_phong_hoan_vu`, đòn thường Tam Ảnh Kiếm + nội tại Sát Ý Tụ Lôi (`IdleBuild.passive`), tài nguyên `sat_y`, ấn `mai_an` (`IDLE_ONLY_MARKS`), Pháp Lệnh `pl_tuyet_thuc_mac_dinh`, bộ chiêu Biển Quái `tuyet_thuc`, 11 timeline VFX + bộ sinh tuyet-thuc.mjs của vfx-forge, tranh cut-in 2D `lam_thon_ult`, dòng `SKILL_CLIP_BORROW` mượn clip. Cơ chế chung `applyMark.n`, `breakStance` (Đoạn Thế) giữ lại trong mô phỏng. Ô atlas `path_tuyet_thuc` / `por_tuyet_thuc` giữ tên cũ làm tranh của model Lâm Thồn; ô `tm_skl_*` của 4 chiêu đã gỡ còn trong atlas đã dựng (không dựng lại nhị phân), không chiêu nào trỏ tới.
- **Migration DB** `apps/server/src/idledb/lamThonModel.ts` (`user_version` 14, sao lưu `backup/<db>.pre-lamthon-<t>.db` trước khi chạy): mỗi nhân vật `path = 'tuyet_thuc'` → `kiem_tu` + `idle_state.model = 'lam_thon'` (nếu `idle_state` đọc được), Pháp Lệnh về mẫu Kiếm tu (`tactics = '{}'`, bỏ `meta.method`/`meta.paths`), phòng thủ Luận Đạo cũ bị xóa (dựng lại lần tấn công/đặt phòng thủ kế; snapshot `tuyet_thuc` cũ không còn hợp lệ); giữ cấp, tu vi, Linh Thạch, Khoáng, mảnh, trang bị, Ải/Tháp/Linh Bạn/Luyện Đan. Mỗi nhân vật một dòng sổ cái `noop` (khóa `idle:lamthon:<id>`, `INSERT OR IGNORE`: chạy lại không ghi đôi), tất cả trong một transaction; log server in số nhân vật đã chuyển/giữ model/bỏ phòng thủ (cảnh báo nếu có nhân vật không giữ được model vì `idle_state` trống/hỏng). Nhân vật cấp < 30 cũ vẫn giữ model (đã nhận trước đây). `pnpm idle:reset` bỏ `model` khỏi `idle_state` khi đưa nhân vật về cấp 1. Test `apps/server/src/idledb/lamThonModel.test.ts`.
