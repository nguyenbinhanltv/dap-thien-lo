# Biển Quái: chế độ bầy quái (horde)

Trang sống của chế độ "Biển Quái": một tu sĩ giữa hàng trăm quái lính nhỏ, camera xa, chiêu vùng rộng cả màn. **Hiện trạng (03/12): H0–H7 đã gộp; chờ G2 (người dùng chơi thử) rồi G3 (đổi mặc định).** Biển Quái nằm sau `?play=horde`; chế độ chơi tay mặc định (`play=action`) KHÔNG đổi: `ACTION_ALIVE_MAX` vẫn 40, không tải mã bầy (`hordeView.ts`, `hordeLayer.ts`, `hordeFeel*.ts`, `aoeFx.ts` nạp lười), mỗi pha đều đo lại so với `origin/main`.

Trận Biển Quái là trận chơi tay có thưởng: cùng giao thức `idle.action.start/finish` với cờ `horde: true`, server dựng kế hoạch, cấp token một lần, kiểm thời lượng theo lịch sinh, kẹp số giết và tự tính thưởng có trần (`docs/handbook/action-mode.md`). Ngoại lệ "client báo kết quả trận" không mở rộng: client chỉ báo thắng/thua + số giết.

## Chơi thử G2

Mục này dành cho người dùng chơi thử trước cổng G3. Mọi URL đều tắt tiếng (`mute=1`). Chạy `pnpm dev` (máy chính 2567/5173; worktree khác thay cổng riêng).

**1. Trận thật qua server (có thưởng):**

- `http://localhost:5173/?mute=1&auto=<đạo hiệu>&play=horde` (màn ngang). Điện thoại / màn dọc: mở cùng URL trên máy thật hoặc cửa sổ 390×844 có cảm ứng (`&touch=1`).
- Nhân vật mới là cấp 1 ở Ải đầu, đúng dòng "người mới" của bảng cân bằng. Muốn thử cấp / Ải khác trên server thật: chạy server với `IDLE_DEV_GM=1`, mở thêm `&gm=1`, rồi trong console `__idleGm('level', 22)`, `__idleGm('stage', 10, 'ai_kd_1')` và chọn Ải ở nút **Chọn Ải** (đồ vẫn là đồ người mới, nên Ải cao sẽ khó hơn bảng cân bằng).

**2. Ải trung / cao với build tham chiếu (cục bộ, không thưởng):** Diễn Võ Trường `http://localhost:5173/dienvo?mute=1&play=horde`, thẻ **Chơi tay** → **Mốc thử**: `Người mới · Ải 1` (ai_nk_1 Tầng 1 cấp 1), `Ải trung · Tầng 10` (ai_kd_1 cấp 22), `Ải cao · Tầng 20` (ai_ds_2 cấp 50). Đây là đúng các dòng của `pnpm idle:balance --horde`. Dòng phụ hiện giây, quái lính sống / đỉnh, máu thấp nhất.

**Nhìn gì:**

| # | Điều cần xem | Mong đợi (theo bảng cân bằng H5) |
| --- | --- | --- |
| 1 | Cấp 1–3, Ải đầu: có thấy bị đe dọa không | đứng yên máu còn khoảng 25–45%; chạy / thả diều gần như không mất máu. Quá dễ hay quá gắt? |
| 2 | Ải trung / cao: sân có thành "biển" không | quái lính sống chạm khoảng 300 (màn ngang) / 150 (điện thoại) ở đỉnh thủy triều |
| 3 | Tinh anh đỉnh cuối ở `ai_ds_2` | gắt (đứng yên thì thua, phải di chuyển); có công bằng không, vạch báo đỏ có kịp đọc không |
| 4 | Độ dài trận | khoảng 95–125 s; có lê thê không, ba pha thủy triều có rõ nhịp dâng / rút không |
| 5 | Thưởng | sau trận Biển Quái, dải kết quả hiện thưởng; so với một trận chơi tay thường cùng Ải / Tầng thì xấp xỉ nhau theo thời gian (Biển Quái không được nhiều hơn) |
| 6 | Nhãn "Chơi thử, chưa nhận thưởng" | KHÔNG được hiện ở trận thật qua server (có token); chỉ hiện ở trận thử cục bộ (Diễn Võ, `?idle=mock`) |
| 7 | Cảm giác | kiếm bay tự bắn, năm chiêu vùng (quạt, mưa kiếm, kiếm xoay, lưỡi trăng, cự kiếm), "Trảm ×N", khựng hình khi hạ loạt lớn; người chơi có bị bầy che không |
| 8 | Hiệu năng | có khựng hay tụt khung không, nhất là điện thoại thật (chưa ai đo máy thật) |

**Báo lại:** mỗi điều một dòng: Ải / Tầng / cấp, màn ngang hay dọc, trình duyệt / máy, điều thấy, kèm ảnh nếu có. Nếu mở console được: dán kết quả `__action.report()` lúc trận vừa xong (bản dev): có `server` (token), `sec`, `kills`/`total`, `peakMinions`, `hpMinPct`, `winner`, `reward`.

## Mở nhanh (URL và cờ)

| URL / cờ | Việc |
| --- | --- |
| `/?mute=1&auto=<tên>&play=horde` | trận thật qua server (token, thưởng) |
| `/?mute=1&idle=mock&play=horde[&model=lam_thon&level=&stage=&tier=&boss=1&seed=]` | trận thử cục bộ, build tham chiếu, không thưởng (HUD hiện "Chơi thử") |
| `/dienvo?mute=1&play=horde` | Diễn Võ Trường, núm Biển Quái + Mốc thử (`docs/handbook/dien-vo-truong.md`) |
| `&zoom=<0.5–3>` | nhân khoảng cách camera Biển Quái (26 m) |
| `&hordeFill=<1–480>` | công cụ đo: giữ sân luôn đủ n quái lính (lịch thủy triều × 12) |
| `&style=goc` | hình gốc (mặc định Thủy Mặc) |
| `&touch=1` | ép bố cục màn chạm |
| `/dienvo?mute=1&play=action&crowd=<0–1000>` | spike H0: bầy quái GIẢ vẽ bằng VAT (chỉ dev) |

Cờ khai ở `apps/client/src/base/flags.ts` (`FLAGS.horde`, `FLAGS.zoom`, `FLAGS.hordeFill`). `?play=horde` bị bỏ qua khi có `lab`, `pvp=1`, `tower`, `ui` hoặc trên trang `/dienvo?gm=1`.

Console (bản dev): `__action.report()` tóm tắt trận (server/thử, giây, hạ/tổng, quái lính sống/đỉnh, máu thấp nhất, thắng, thưởng); `__action.horde()` số đo lớp vẽ bầy; `__action.hordeLayer()` đấu trường + dấu; `__action.feel()` lớp nhịp (loạt, khựng, tiếng); `__action.state()`; `__action.autopilot(true)` tự lái (`hordeAutopilot`).

## Thiết kế hiện tại

### Ba bậc quái

- **Lính** (≈ 98% số quái): nhỏ (cỡ model × 0,62), không nhãn / thanh máu / vạch báo, lao theo tốp 8 con từ vòng 13–17 m, chạm là cắn (vung 6 bước, còn chạm mới trúng). Bỏ qua ấn / choáng; trúng mà chưa chết thì bị đánh bật.
- **Tinh anh**: 3 / 4 / 5 con tới ở 70% mỗi pha, đi đường thực thể của `ActionSim` (nhãn, thanh máu, một đòn đặc biệt có vạch báo đỏ, hồi 7 s, × 1,6).
- **Ải Chủ**: kế hoạch Ải Chủ của chơi tay, không đổi (`mode: 'boss'` với `horde` vẫn là trận Ải Chủ).

### Số chính (`packages/shared/src/action/horde/types.ts`)

| Hằng số | Giá trị | Nghĩa |
| --- | --- | --- |
| `SEA_ALIVE_MAX` | 300 desktop / 150 thấp | trần quái lính sống |
| `SEA_MUL`, `SEA_TOTAL_CLAMP` | 60, kẹp 450–1200 | tổng lính = quái thường của đợt idle × 60 |
| `SEA_HP_OF_HIT` | 2 | lính cần 2 đòn thường của build tham chiếu |
| `SEA_BITE_MUL` | 0,4 | ATK cắn = 40% ATK gốc, cộng dồn phần lẻ (không sàn 1) |
| `SEA_TIDE_SEC`, `SEA_PHASE_SHARE`, `SEA_TIDE_RISE` | 96 s, 26/33/41%, 25% | thủy triều ba pha, mỗi pha dâng trong 25% đầu |
| `SEA_ELITES_PER_PEAK`, `SEA_ELITE_HP_MUL` | 3/4/5, × 0,8 | tinh anh mỗi đỉnh |
| `SEA_NEW` | × 34, 0,85 đòn, dâng 55%, cắn × 0,3, tinh anh × 0,5 | bộ số người mới |
| `SEA_ONBOARD_KIT` | 1 → 3 chiêu | nội suy người mới → đầy đủ theo số chiêu bầy build tham chiếu của Ải dùng (`hordeOnboard`) |
| `SEA_SWORD` | tầm 10 m, xuyên 3 | kiếm bay tự bắn (đòn thường) |
| `SEA_TARGET_MUL` | 12 | chiêu ngoài bộ chiêu bầy quét lính theo trần mục tiêu × 12 |
| `SEA_MAX_SEC`, `SEA_MIN_SLACK_MS`, `SEA_MAX_CYCLES` | 180 s, 500 ms, 5 | trần trận, độ chùng thời lượng tối thiểu, trần chu kỳ thưởng |

Kiếm tu / Lâm Thồn cấp 1–4 chỉ có Kiếm Khí Trảm trong bộ chiêu bầy, cấp 5 thêm mưa kiếm + kiếm xoay, cấp 8 thêm tuyệt chiêu.

### Bộ chiêu bầy (`packages/content/data/idle/hordeKit.json`)

Năm hình hỏi vùng (`HordeShape`, kẹp bởi `clampHordeShape`): `fan`, `rain`, `orbit`, `line`, `drop`. `cap` = số lính tối đa mỗi nhịp, lấy gần tâm trước; tinh anh / Ải Chủ trong hình ăn nhịp đầu theo đường chiêu đầy đủ (`strikeEnt`). Chiêu ngắm chỗ ĐÔNG NHẤT trong tầm (`MinionField.dense`), trừ khi dưới 4 con mà có tinh anh trong tầm.

| Hướng tu | Chiêu | Hình |
| --- | --- | --- |
| Kiếm tu | Hoành Kiếm Phá Mạch | `fan` 140°, 8 m, trần 40 |
| | Thiên Kiếm Vũ | `rain` r 6 m, 4 nhịp × 0,3 s, × 0,5, trần 32/nhịp |
| | Phi Kiếm Truy Hồn | `orbit` 7 kiếm r 4 m ± 0,9, 6 s, nhịp 0,2 s, × 0,3, trần 14/nhịp |
| | Kiếm Khí Trảm | `line` 3 lưỡi, 16 m, rộng 3 m, × 0,45, trần 32/lưỡi |
| | Vạn Kiếm Quy Tông | `drop` r 20 m, trần 300 |

Từ 08/12 Lâm Thồn chỉ là model của Kiếm tu (docs/handbook/idle-design.md mục 17): cùng bộ chiêu bầy trên. Bộ chiêu bầy riêng của Lâm Thồn (Hô Phong Hoán Vũ, Ngưng Thần Ấn, Mai Hoa Phong Ấn, Cổ Chỉ Trấn Thế) đã gỡ khỏi `hordeKit.json`.

### Server, thưởng, chống gian

- `idle.action.start {…, horde: true}`: `parseIdleMsg` chỉ nhận boolean, bỏ mọi trường lạ (`kit`, `total`, `aliveMax`, `minDurMs`). Server dựng `hordePlan(build, …)` (gồm `plan.horde.kit`), cấp token một lần.
- `idle.action.finish`: kẹp số giết theo `hordeTotals(plan)` (lính + thực thể); thời lượng tối thiểu theo lịch sinh `hordeMinDurMs(hordeSchedule(plan), kills, elites)`: báo n con thì đồng hồ server phải ≥ mốc lịch đã sinh đủ n con (− 0,5 s). Thắng trọn Ải đầu ≥ 87,9 s.
- Thưởng: `actionFarmReward(kills, total, now − startedAt, cycleMs, SEA_MAX_CYCLES)` × `ACTION_BONUS`, một transaction, khóa `action:<char>:<token>` + sổ cái. Mỗi phiên một trận sống (`run_live`), nên Biển Quái không thể vượt chơi tay theo giờ (bảng dưới: tỉ lệ 1,00).
- Client: `ActionLoop` (`apps/client/src/game/action/actionLoop.ts`) gửi `horde: true`, `settle()` chờ `hordeMinDurMs` theo số đã giết; số gửi lên lấy từ `sim.summary`. Khi có token, `actionStore.note().server` = true và HUD tắt dòng "Chơi thử" (`ActionHud.tsx`, khóa `idle.action.preview`).

### Vẽ và HUD

- Quái lính: một `CrowdMesh` (VAT nướng lúc tải từ model có xương sẵn có, một draw call) mỗi loại quái + một lưới bóng; tinh anh / Ải Chủ / người chơi đi đường model có xương. LOD 1 desktop, LOD 2 preset thấp / màn chạm. Trần xác chung 96 (`capCorpses`). Màu bầy theo đúng skin của model thật: `tint`/`tmTint`, và từ gói R (04/12) cả `palette`/`tmPalette` (dải sáng tối theo texture, `CrowdMeshOpts.palette`; trước đó biến thể đổi bảng màu như Kiếm Linh vẽ màu texture gốc). Loại lính không có skin có xương mới lùi về sói xám (`HORDE_FALLBACK_MON`); sau gói R còn 7 loại (danh sách ở `docs/handbook/monsters.md`, mục Gói R).
- Camera `HORDE_FOLLOW`: 26 m, nghiêng 1,0 rad, thu phóng 18–32 m; màn dọc lùi × 1,38, FOV 54°. Đấu trường giấy 120 m (`hordeArena.ts`), ẩn phòng `dien_vo_v2`.
- Dấu người chơi + vạch báo tinh anh vẽ TRÊN bầy (`crowdMarks.ts`); lính quanh người chơi 3,4 m thành bóng mực nhạt gần phẳng (`CROWD_FOCUS`, màu `CROWD_FOCUS_WASH` = giấy pha 60% mực, mức 0,7; con đang trúng đòn nhường lại mực trúng đòn): áo trắng của nhân vật thật nổi trên nền xám, trước #C49 lính ngả màu giấy nên người chơi chìm giữa bầy cùng tông. Đỏ / cam chỉ ở vạch báo của địch.
- Nhìn xuyên bầy (#C68, `CROWD_SEE` trong `crowdMesh.ts`, ghi mỗi khung ở `hordeLayer.ts`): camera 57° làm quái lính đứng sát phía camera đè lên dáng người chơi. Bản thể có tâm trong ~1,2 m (hết hẳn ở 1,8 m) và ở nửa phía camera (cổng tính ở đỉnh theo `iPose` + uniform, qua varying; không đọc `positionLocal`) bị bỏ điểm ảnh theo ngưỡng nhiễu ô bám thân (cùng hạt với tan mực; dither như `occlusion.ts` nhưng không trượt / lấp lánh khi bầy chạy) trong một elip quanh thân người chơi (0,95 × 1,25 m ở độ sâu người chơi), lõi bỏ 92%, ô còn lại nhạt về màn mực nhạt + viền mực mảnh sát ngưỡng; con đang trúng đòn nhường 40%, con đang cắn từ phía camera vẫn bị đục. Độ mạnh lên / xuống 0,3 s (gục / hết trận). Vạch báo, tinh anh / Ải Chủ không đổi; +0 draw. Đo (300 lính, lao thẳng vào cụm đông, 30 s): tỉ lệ khung bị che > 5% dáng 15,3% → 0,6% (Kiếm tu), 18,0% → 2,0% (Lâm Thồn); phần dáng bị che trung bình 2,2% → 0,5% / 2,4% → 0,8%.
- Bóng bầy + tinh anh (#C73): bóng chạm đất (`CrowdShadow`) của con qua cổng `CROWD_SEE` nhạt 85% trong cùng elip quanh thân người chơi (`CROWD_SEE_SHADOW`, `crowdSeeShadowFade`; cổng theo bản thể ở đỉnh, phép chiếu chỉ chạy ở bóng qua cổng), hết "bóng ma" sói dưới chân người chơi. Tinh anh (model có xương) dùng lớp nhìn xuyên Ải Chủ `tmSeeThrough` (#C38) với kênh uniform riêng `'elite'`: vòng `TM_SEE_ELITE_R` 0,85 m quanh điểm giữa thân (Ải Chủ 1,35 m), co còn 0,6× lúc tinh anh có vạch báo đang đầy (thân đang báo đòn đọc được, như #C41); vạch báo đỏ là mesh riêng, không đổi. `HordeLayer` gắn lớp lên material DÙNG CHUNG của từng loại tinh anh trong kế hoạch qua bản dựng tạm (`Entities.monsterSkinProbe`) rồi biên dịch trước (`eng.warmObject`); trận giữ tới khi xong (tối đa `eliteWaitSec` 6 s) nên tinh anh không ra sân bằng material vừa đổi. Ngoài Biển Quái kênh tinh anh có độ mạnh 0. +0 draw. Đo (`occl.mts`, người chơi bất tử đứng ngay sau tinh anh gần nhất nhìn từ camera, mẫu có tinh anh trong 3,5 m): phần dáng bị che trung bình 23,1% → 5,3–7,8% (Kiếm tu), 12,1% → 6,0–6,2% (Lâm Thồn); mẫu che > 15%: 56,7% → 8–20% / 30,9% → 13–29% (phần còn lại là thân áp sát < 0,3 m, cố ý giữ).
- VFX chiêu vùng: hai draw call (`AoeDecals` + `AoeBlades`, `apps/client/src/render/crowd/aoeFx.ts`), vẽ đúng hình hỏi vùng từ sự kiện `HEV_FX`, chỉ mực + vàng.
- Động tác vung của người chơi (hook `swing`, `hordeFeelFx.ts`, #C53): chuỗi đòn thường `skl_phi_kiem` (`phi_kiem` → `_2` → `_3`, động tác clip Tripo `atk_1..3` qua `moveOf`, mọi model) bằng `perform`, cách nhau ≥ 0,42 s; đang chạy thì là lớp THÂN TRÊN chồng lên vòng chạy và không lao thân (`lunge: false`), đứng yên thì cả thân. Bỏ qua khi động tác chiêu có `timing` (hoặc perform của chiêu vừa ra) đang diễn, hoặc khi clip chiêu của cue `cast` của mình chưa tới lúc mờ ra (#C61: `castHoldSec` ở `apps/client/src/game/idle/clipApi.ts` = độ dài đúng clip `clipApi` phát ở nhịp của nó − 0,16 s mờ ra, đếm theo đồng hồ animation của mình `eng.selfAnimDt`; chiêu không có clip → 0; trước #C61 đoán cố định 1,1 s / tuyệt chiêu 2,4 s). Trước #C53 hook gọi `attack()` (clip đòn cả thân, sau đổi tên `atk_old_1`, gỡ 08/12; mỗi 0,3 s) nên người chơi trượt trong tư thế vung ở 70–74% số khung đang chạy.
- Nhịp (`hordeFeel.ts`): gộp loạt hạ (0,09 s), trần tiếng (12 lượt/s), khựng hình theo số hạ mỗi bước (50–75 ms, cách ≥ 0,45 s), sợi kim tuyến chí mạng. Từ polish #C1 lớp nhịp đọc cả `HEV_FX` của bộ chiêu bầy (`SKILL_FEEL`): ra chiêu có tiếng vút, nhịp trúng ĐẦU có tiếng chém / đập (lấy lại `soundAt` của timeline cũ `fx/<id>__kiem.json`, không asset mới), khựng hình và MỘT lần rung (`CameraShake.kick`; `HordeView` không rung riêng nữa); tuyệt chiêu chỉ dí camera lúc tung (dolly báo hiệu), không nảy lần hai lúc trúng. Giảm chuyển động bỏ khựng / rung / dí.
- Khựng hình THUẦN HÌNH (`visualStop.ts`, `VSTOP` 50–110 ms, nhân hệ số Cài đặt "Khựng hình"): `ActionStage` đưa `dt` đã trừ phần khựng cho bầy (`HordeView`), VFX chiêu vùng và sợi kim tuyến; engine chậm lớp trình diễn (`fxSlow` 0,04: animation nhân vật mình, kiếm bay Long Uyên, hạt). Từ #C53 lần chậm này có `keepMover`: mình đang chạy (`eng.speed > MOVE_MIN`) thì animation của mình vẫn đi giờ thật vì thân vẫn trượt theo mô phỏng (trước đó chân đứng hình mà người lướt); đứng yên thì vẫn khựng cùng bầy. Camera (bám người, rung) và vạch báo tinh anh chạy giờ thật. Khựng của lớp nhịp không dừng mô phỏng (trước #C1 nó gọi `LiveSource.hold` làm mô phỏng đứng; đã bỏ); riêng đòn MÌNH trúng tinh anh / Ải Chủ vẫn qua hit-stop có sẵn của chơi tay (`hitStopOf` trong `liveSource.ts`, dừng bước mô phỏng như chế độ thường). Khựng / rung chiêu vùng cách nhau ≥ 0,25 s (`FEEL.skillGapSec`), tuyệt chiêu không chờ; rung một lần mỗi bước (rung trauma của Thủy Mặc cộng dồn). Đòn trúng tinh anh của chiêu bầy không rung lần hai ở `fxMsgs.ts`. Lớp khác muốn khựng: `HordeFeelFx.stop.request(sec)`. Biết trước: lớp hình đứng nên kiếm mưa / cự kiếm rơi trễ ≤ 110 ms mỗi lần khựng so với nhịp trúng của mô phỏng.
- HUD (`HordeHud.tsx`, `horde.css`): dải trên tên | máu | "Hạ n · Còn m" + dải thủy triều ba pha, thanh máu gộp tinh anh, "Trảm ×N". Chuỗi `idle.horde.*`.

### Bản đồ mã

| Lớp | File |
| --- | --- |
| Mô phỏng (shared) | `packages/shared/src/action/horde/` (`types.ts`, `field.ts`, `plan.ts`, `sim.ts`, `ai.ts`); móc `protected` trong `packages/shared/src/action/sim.ts` |
| Dữ liệu / dựng kế hoạch | `packages/content/src/idleBuild.ts` (`hordePlan`), `packages/content/data/idle/hordeKit.json`, `packages/content/src/idleHordeBalance.ts` |
| Server | `apps/server/src/idle/action.ts` (test `apps/server/src/idle/action.test.ts` mục "Biển Quái (H5)") |
| Nối sân khấu | `apps/client/src/game/action/actionStage.ts`, `liveSource.ts`, `actionLoop.ts`, `runReport.ts` |
| Vẽ bầy | `apps/client/src/game/action/hordeView.ts`, `minionPool.ts`, `crowdKit.ts`, `crowdLod.ts`, `apps/client/src/render/crowd/` (tóe mực khi chết: `inkSplats.ts`) |
| Đấu trường / camera | `apps/client/src/game/action/hordeLayer.ts`, `hordeArena.ts`, `followCam.ts` |
| VFX / nhịp | `apps/client/src/game/action/hordeFx.ts`, `hordeFeel.ts`, `hordeFeelFx.ts`, `apps/client/src/render/crowd/critThreads.ts` |
| HUD | `apps/client/src/ui/idle/action/HordeHud.tsx`, `apps/client/src/ui/idle/action/horde.css`, `apps/client/src/game/action/hordeStore.ts` |
| Diễn Võ | `apps/client/src/game/dienvo/action.ts` (`DV_HORDE_PRESETS`), `apps/client/src/ui/dienvo/ActionGroup.tsx` |
| Đo | `tools/perf/src/scenarios/horde.ts`, `tools/perf/src/scenarios/hordeSkills.ts`, `tools/perf/src/scenarios/idlestage.ts` |

## Backlog VFX Biển Quái (polish #C)

Chuẩn: 5 nhịp AAA Thủy Mặc (Chuẩn bị → Báo hiệu mực / vàng / ngọc, KHÔNG đỏ cam → Giữ 50–110 ms thuần hình → Tấn công: sóng mực mặt đất + tia kiếm + MỘT nguồn rung → Hậu quả: tàn mực, bóng lưu, rã nhiễu), hai lớp (mực NormalBlending làm khối + lõi Additive sắc: giấy trắng / vàng cổ / ngọc), bóng 3D riêng từng chiêu đọc được từ camera 26 m, bloom chỉ ở lõi nóng nhất. Ngân sách VFX thêm ≤ 45 draw desktop / ≤ 20 phone; cả cảnh vẫn qua G1.

**Nền chung (#C1, xong):** mọi chiêu vùng có nhịp Giữ (khựng thuần hình `visualStop.ts` ở nhịp trúng đầu; tắt khi bật giảm chuyển động hoặc Cài đặt "Khựng hình" 0%), MỘT nguồn rung (`SKILL_FEEL` trong `hordeFeel.ts`), tiếng ra chiêu / trúng theo `HEV_FX`. Còn thiếu ở MỌI chiêu: (1) Chuẩn bị chỉ có tư thế nhân vật, chưa có tụ khí VFX; (2) chỉ một lớp: `AoeDecals` / `AoeBlades` (`render/crowd/aoeFx.ts`) đều trộn thường, chưa có lõi cộng; (3) lưỡi kiếm là tấm phẳng quay theo camera, chưa có khối 3D; (4) Hậu quả là rã nhiễu tại chỗ, chưa có tàn mực đọng / bóng lưu. Ô "có / thiếu" dưới đây tính SAU #C1.

**Lõi cộng dùng chung (#C4):** `AoeRibbons` (dải lụa cong dựng quanh một gốc: lớp mực trộn thường + lớp lõi cộng vàng cổ / đầu giấy trắng HDR ≤ 2,1, cùng hình học, 2 draw) và `AoeSparks` (tia lửa kéo vệt theo vận tốc / đốm tụ khí tròn, 1 draw, bloom chọn lọc). `HordeFx` nhận chúng qua tham số `CoreSinks` (tùy chọn); pool tia `FX_SPARKS` = 64 cấp sẵn, không cấp phát mỗi khung. Chiêu sau dùng lại: thêm hàm sinh tia / dải theo hình của mình, KHÔNG thêm lưới mới.

Thứ tự: yếu nhất trước (vòng sau lấy dòng đầu chưa xong).

Dòng 2–5 (bộ chiêu Lâm Thồn) là lịch sử: chiêu đã gỡ 08/12; bốn bóng `SKIN_SEAL`/`SKIN_FINGER`/`SKIN_STORM`/`SKIN_PLUM` còn trong `hordeFx.ts` (có test) nhưng `fxSkin` không gán cho chiêu nào và `HordeView` không dựng lưới `AoeSeals`/`AoeFingers`/`AoePetals` nữa.

| # | Chiêu (hình) | Nhịp có | Nhịp thiếu / yếu | Bóng 3D đích (không chiêu nào trùng) | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| 1 | Kiếm tu · Hoành Kiếm Phá Mạch (`fan` 140°, 8 m) | Báo hiệu (quạt mực + nét vàng chạy mép), Giữ, Tấn công (sóng vàng quét), Hậu quả (rã) | Chuẩn bị; KHÔNG có hình đứng nào: chỉ vết phẳng sát đất, đọc như vạch báo chứ không như nhát chém | **Vách trăng ngang**: một dải lụa mực cong 140° dựng đứng ngang ngực quét từ trái sang phải, đầu sắc, đuôi mực tưa; mép trước vàng cổ | **xong (#C4)**: `AoeRibbons` (mực + lõi cộng) + `AoeSparks` (tia / đốm cộng dùng chung) trong `render/crowd/aoeFx.ts`, nhịp ở `HordeFx` (`FAN_FX`, `FAN_SPARKS`); +3 draw khi đang vẽ |
| 2 | Lâm Thồn · Ngưng Thần Ấn (`drop` r 5 m) | Báo hiệu, Giữ, Tấn công, Hậu quả | Sai bản sắc: dùng chung cự kiếm rơi của Kiếm tu; Chuẩn bị | **Ấn vuông dập**: phiến ấn triện (mực + chữ vàng) rơi thẳng ép xuống, mặt đất lún vòng vuông, khói mực tràn bốn cạnh | **xong (#C6)**: `AoeSeals` (khối hộp 3D mực + lõi cộng nét triện ngọc / khung vàng cổ, 2 draw) + `AOE_SQUARE` (bóng ấn, vết lún, vành mực vuông) trong `render/crowd/aoeFx.ts`; tia `AoeSparks` có kênh ngọc; nhịp ở `HordeFx` (`SEAL`, `SEAL_SPARKS`, bóng riêng theo mã chiêu `fxSkin` / `SKIN_SEAL`, cự kiếm của chiêu khác không đổi); +2 draw khi đang vẽ |
| 3 | Lâm Thồn · Cổ Chỉ Trấn Thế (`drop` r 18 m, tuyệt chiêu) | như trên | Trùng bóng với Vạn Kiếm Quy Tông; Chuẩn bị, Hậu quả lớn | **Cột ngón tay cổ**: cột mực khổng lồ hình đốt ngón chỉ xuống từ mây, vân tay vàng lan thành sóng tròn r 18 m | **xong (#C9)**: `AoeFingers` (ống tiện 3D đầu ngón tròn, hai khớp, móng; trục nghiêng ra xa camera, mặt lưng quay về camera; mực trộn thường viền theo góc nhìn + lõi cộng nếp đốt vàng / viền móng ngọc / chớp giấy đầu ngón, 2 draw) + vết `AOE_WHORL` (vân tay xoắn vàng: dấu ở tâm + sóng vân rỗng lan tới mép r18) trong `render/crowd/aoeFx.ts`; rã nhiễu dùng chung `erosion` (dải lụa / phiến ấn / ngón); nhịp ở `HordeFx` (`FINGER`, `FINGER_SPARKS`, `SKIN_FINGER`; Vạn Kiếm Quy Tông giữ cự kiếm); +2 draw khi đang vẽ |
| 4 | Lâm Thồn · Hô Phong Hoán Vũ (`rain` r 6 m, 8 nhịp) | Báo hiệu, Giữ, Tấn công, Hậu quả | Trùng bóng với Thiên Kiếm Vũ (kiếm rơi thẳng); Chuẩn bị | **Lốc mưa xiên**: vệt mưa mực xiên xoáy quanh tâm (phễu gió), giọt ngọc bắn khi chạm đất | **xong (#C11)**: phễu gió = năm dải `AoeRibbons` trên mặt nón (cao ~4 m để không bị mép trên khung che) (nét xoáy nửa vòng, quay khác tốc, trục nghiêng ngang khung hình qua thuộc tính mới `iRLean` = nghiêng + ngọc; mực trộn thường + lõi cộng chỉ ngọc) + mưa ngọc xiên `AoeSparks` (kiểu vệt thẳng mới, xiên theo xoáy + gió, giọt bắn ở chỗ chạm; mỗi vệt có nét mực trộn thường `BLADE_STREAK` trên lưới lưỡi kiếm sẵn có) + gợn mực tròn mỗi nhịp (`AOE_RING`, máy yếu bỏ; dùng lại mặt khớp của vết chính); hết trận thì mưa hẹn trước bị bỏ; nhịp ở `HordeFx` (`STORM`, `STORM_SPARKS`, `SKIN_STORM`; Thiên Kiếm Vũ giữ mưa kiếm); pool tia 64 → 112, sức chứa dải 4 → 8; draw tối đa 25–26 (trước 23–24; +2 dải lụa, vệt mực đi chung lượt lưỡi kiếm). Kèm: nhánh vân tay của `AoeDecals` vào `If` (vết khác không tính atan + vân) |
| 5 | Lâm Thồn · Mai Hoa Phong Ấn (`orbit` r 3,5 m) | Báo hiệu, Giữ, Tấn công | Trùng bóng với Phi Kiếm Truy Hồn (kiếm xoay); Hậu quả chỉ nở + mờ | **Hoa mai năm cánh**: năm cánh mực-ngọc xoay quanh người như vòng hoa nghiêng, cánh rụng thành tàn mực khi hết | **xong (#C14)**: lưới cánh mới `AoePetals` (+2 draw khi đang nở: mực trộn thường + lõi cộng chỉ ngọc / gân vàng / đầu cánh trắng giấy, bloom chọn lọc, rã nhiễu chung `erosion`); nụ năm cánh hiện ở ngực (Chuẩn bị) → hé + vòng dải trúng (Báo hiệu) → khựng 50 ms sẵn có + chớp trắng đầu cánh (Giữ) → bung tới đúng mép ngoài dải trúng (gốc r 1,2 m, vượt 1,12 rồi hồi), vòng hoa nghiêng 0,24 rad xoay + lắc tuế sai, nhịp lõi theo từng nhịp trúng, phấn ngọc/vàng `AoeSparks`, gợn mực (Tấn công) → từng cánh rơi so le, nằm phẳng, rã thành tàn mực, để lại ấn hoa mai năm thùy có nhị vàng (nhánh vết mới `AOE_PLUM` của `AoeDecals`, 0 draw) (Hậu quả); nhịp ở `HordeFx` (`PLUM`, `PLUM_SPARKS`, `SKIN_PLUM`, `plumIn`; Phi Kiếm Truy Hồn giữ kiếm xoay); thiếu bồn cánh thì về kiếm xoay; draw tối đa 27 (trước 25) |
| 6 | Hai hướng · Kiếm Khí Trảm (`line` 3 lưỡi, 16 m) | Báo hiệu (dải), Giữ, Tấn công (lưỡi trăng bay), Hậu quả (rã) | Chuẩn bị; lưỡi phẳng, không vệt lưu; chiêu thấy NHIỀU nhất (cấp 1–4 chỉ có chiêu này) | **Ba trăng đứng nối đuôi**: ba lưỡi trăng dựng đứng bay thấp, để lại rãnh mực dài trên đất và bóng lưu vàng | **xong (#C17)**: bóng `SKIN_MOON` (mọi chiêu `line` tự nhận khi có bồn dải lụa; thiếu thì về lưỡi trăng phẳng) = `AoeRibbons` chế độ dựng đứng mới (`stand`, `iRLean.w`: cung ∩ trong mặt phẳng đứng vuông góc hướng bay, sừng ngả sau, mép trong vát — từ camera gần thẳng xuống vẫn đọc là trăng lưỡi liềm); bán kính theo bề rộng dải trúng (`moonR`); lưỡi trồi lên từ đất trước người (Chuẩn bị) → dải báo hiệu sẵn có → khựng 50 ms sẵn có, lưỡi đầu rời ĐÚNG chỗ đã trồi (Giữ) → ba lưỡi nối đuôi đúng tốc độ mô phỏng, hai bóng lưu vàng (máy yếu một), rãnh mực `BLADE_STREAK` trên lưới lưỡi kiếm, tia vàng ở gốc + dưới hai sừng, gợn mực ở gốc (Tấn công) → lưỡi dừng cuối tầm, lún, rã mép vàng; rãnh mực rã (Hậu quả). Hằng số `MOON`, `MOON_SPARKS` ở `HordeFx`; sức chứa dải 8 → 20 (lưỡi chính ghi trước bóng lưu). Draw: cùng 2 draw dải lụa + 1 draw tia (cấp 1–4: 23 → 26) |
| 7 | Quái lính · trúng đòn / chết | Tấn công (chớp trắng, bật lùi), Hậu quả (rã mực trên VAT) | Không có tóe mực khi chết; loạt chết lớn đọc như biến mất | **Tóe mực thấp**: chấm mực loang tròn sát đất (một lưới instanced chung, trần như xác) + vài sợi mực văng ở loạt ≥ 10 | **xong (#C21)**: `render/crowd/inkSplats.ts` (`InkSplats`, +1 draw khi còn vết, 0 lúc yên): mỗi con chết để lại chấm mực loang (trễ 0,12 s lúc xác đổ, dời theo hướng bật lùi, vành đậm, giọt vệ tinh, rã nhiễu, đời 1,9 s); loạt ≥ 10 con một bước văng 4 sợi mực (máy yếu 2) theo hướng bật lùi. Bộ đệm vòng 192 / 56, trần 48 / 14 vết mỗi bước, máy yếu một nửa số con; không ghi đè vết non (< 0,9 s). Tấm nghiêng theo dốc sân + nhấc 6 cm; vào mặt nạ Họa Cảnh chỉ ở điểm ảnh có mực (alphaTest). Mực / xám, trộn thường, không bloom; chưa có viền vàng cho tinh anh (tinh anh đi đường model có xương). **Nâng #C37** (đọc rõ dưới bầy 300 con, vẫn 1 draw): chớp mực đặc gần đen lúc chết (trễ 0,08 s, chấm gọn 45 %) rồi loang; mép sắc hai tầng thùy, dải ngoài xé lông cọ khô, gai mực văng thon + giọt; ruột tươi mực đặc ~0,3 s rồi nhạt thành tàn mực loãng, vành giữ đậm; rã kiểu xói mòn (gai / mép trước, vỡ theo hạt giấy + lông cọ). Cỡ lệch + 14 % vết to, góc lệch ±0,2 rad; loạt ≥ 5 vết hiện thành sóng từ người chơi ra (≤ 0,18 s, sợi mực theo cùng sóng), nửa sau loạt nhỏ 0,8 (bớt tô chồng); máy yếu bỏ tầng thùy nhỏ. |
| 8 | Kiếm tu · Thiên Kiếm Vũ (`rain` r 6 m) | Báo hiệu, Giữ, Tấn công (12 / 7 kiếm rơi cắm), Hậu quả (rã) | Chuẩn bị (chưa có ấn trời); kiếm cắm không tóe đất | **Kim trời từ ấn mây**: ấn tròn vàng lơ lửng 11 m, kiếm rơi thẳng như kim xuyên xuống vòng vàng | **xong (#C25)**: bóng `SKIN_SKY` theo mã chiêu `skl_thien_kiem_vu` (Hô Phong Hoán Vũ giữ lốc mưa; thiếu bồn dải lụa thì về mưa kiếm cũ) = ấn mây ba dải `AoeRibbons` NẰM NGANG (yIn = yOut): mây mực nhạt + vòng ensō vàng ngoài + vòng trong ngược chiều, mỗi vòng một nét cọ (đầu giấy trắng nóng, đuôi tưa). Ấn hạ còn 5,6 m (11 m bị mép trên khung cắt) và trượt về phía camera (+z) `lean` 0,5 m mỗi m cao, tới 0,95 khi vùng ở nửa xa khung (`skyLean`, dải nghiêng `iRLean.y`); kiếm rơi dọc đúng đường trượt (trong mặt phẳng y–z nên trên màn gần thẳng đứng) từ trong vòng ấn xuống vòng vùng trúng. Nhịp: đốm vàng bốc từ ngực xoáy lên tâm ấn + cọ vẽ từng vòng (Chuẩn bị) → vòng vùng trúng sẵn có + lõi ấn sáng dần (Báo hiệu) → khựng 50 ms sẵn có, ấn chớp + tia vàng bắn ngang từ vành (Giữ) → mỗi nhịp ấn nhún + lõi sáng lại; mỗi kiếm cắm một lần tóe mực nhỏ (`InkSplats.stamp`, chung bộ đệm vòng với vết quái chết nhưng chỉ ghi vào chỗ đã hết đời, nhường vết chết) + tia vàng (Tấn công) → ấn nhấc lên, nở, rã nhiễu (Hậu quả). Hằng số `SKY`, `SKY_SPARKS` ở `HordeFx`; hook mới `splash`. Không thêm lưới: dùng 2 draw dải lụa + 1 draw tia + lưới tóe mực sẵn có |
| 9 | Kiếm tu · Phi Kiếm Truy Hồn (`orbit` r 4 m) | Báo hiệu (vành nở), Giữ, Tấn công (7 kiếm xoay) | Không vệt lưu vòng; Hậu quả chỉ nở + mờ | **Vương miện kiếm ngang**: 7 kiếm nằm ngang xoay tạo vòng lụa vàng liền (torus mỏng) ngang hông | **xong (#C28)**: bóng `SKIN_CROWN` theo mã chiêu `skl_phi_kiem_truy_hon` (Mai Hoa Phong Ấn giữ hoa mai; thiếu bồn dải lụa thì về vòng kiếm xoay cũ): 7 kiếm 2 m nằm ngang ngang hông, mỗi kiếm kéo một vệt `AoeRibbons` NẰM NGANG (đầu nét nóng dưới thân kiếm, dài 1,3 khoảng cách hai kiếm → vòng liền; thân lụa ngả vàng cổ qua `silk` = `iRLook.w`). 5 nhịp: kiếm lần lượt rút ra từ ngực, mũi chếch ra ngoài, xoay về tiếp tuyến + lõi khí ngực → vành dải trúng + vòng lụa khép dần → khựng 50 ms sẵn có (`SKILL_FEEL.orbit`), vòng chớp, tia tóe từ bảy kiếm → mỗi nhịp lõi sáng lại + tia ở mũi 3 / 2 kiếm, gợn mực nhịp đầu (máy yếu bỏ) → kiếm quay mũi bay vút ra 3,2 m + vệt tia, vòng giãn, đứt thành vệt, về lại mực, chùng, rã. Dải lụa chừa chỗ cho vương miện (`ribRes`), sức chứa 20 → 28; lõi cộng của dải `core` = 0 (vầng mây ấn mây #C25) co về một điểm. Hằng số `CROWN`, `CROWN_SPARKS` |
| 10 | Kiếm tu · Vạn Kiếm Quy Tông (`drop` r 20 m, tuyệt chiêu) | Báo hiệu, Giữ, Tấn công, Hậu quả; Chuẩn bị chỉ có dí camera | Lõi cộng HDR; vòm xung kích; nứt đất tỏa tia | **Cự kiếm đứng + vòm**: kiếm 9 m cắm thẳng, vòm mực bán cầu nở r 20 m, vết nứt vàng tỏa tia | **xong (#C33)**: bóng `SKIN_DOME` theo mã chiêu `skl_van_kiem_quy_tong` (Cổ Chỉ Trấn Thế giữ ngón tay; thiếu bồn dải lụa thì về cự kiếm cũ; bản chơi tay của AGY không đụng): cự kiếm 9 m trên lưới lưỡi kiếm sẵn có (thân mực, mép vàng) + sống kiếm CỘNG (vệt `AoeSparks` dọc thân, đầu nóng ở mũi cắm) + quầng chắn tay; chuôi ngả về camera 0,12 → 0,32 m/m khi vùng ở nửa xa khung (`domeLean`) để không chạm băng HUD trên ở phone dọc. Vòm = dải `AoeRibbons` NẰM NGANG xếp tầng theo kinh tuyến vòm dẹt (cao 0,32·ρ, ≤ 5,5 m; desktop 3 tầng, máy yếu 2), nở r0 2,4 m → 0,85 R (máy yếu 0,55 R: không phủ kín phone) trong 0,5 s ease-out; chỉ vàng cộng chỉ ở tầng chân. Vết mới `AOE_CRACK` của `AoeDecals` (0 draw): 13 tia nứt vàng gấp khúc mọc từ chân kiếm (0,62 R, máy yếu 0,45 R). 5 nhịp: kiếm hiện bằng rã ngược lơ lửng + đốm vàng từ khắp vùng xoáy về chắn tay + ensō nhỏ cọ vẽ quanh chỗ cắm (Chuẩn bị) → vòng r20 sẵn có, kiếm nhấc lấy đà rồi lao xuống, sống nóng dần (Báo hiệu) → khựng 100 ms sẵn có `SKILL_FEEL.ult`, kiếm vừa cắm, sống + chắn tay chớp giấy trắng, vòm nhỏ (Giữ) → vòm nở, sóng vàng mặt đất nở cùng nhịp tới mép r20, nứt tỏa tia, tia vàng thấp + mảnh vọt dọc thân, tóe mực quanh chân kiếm (`InkSplats.stamp`), MỘT nguồn rung (Tấn công) → vòm rã nhiễu, kiếm lún + rã, nứt rã chậm (Hậu quả). Hằng số `DOME`, `DOME_BANDS`, `DOME_SPARKS`; +0 lưới (dải lụa / tia / lưỡi / vết sẵn có) |
| 11 | Kiếm bay tự bắn (đòn thường) | Tấn công (lưỡi trăng Long Uyên nhỏ), tiếng vút + vung (H6) | Không tia tóe ở chỗ xuyên; mượn `longUyenCast` (file của AGY) | **Phi tiêu kiếm mảnh**: thân kiếm mảnh + vệt sáng ngắn, xuyên ba con để lại ba chấm vàng | chưa (đề xuất qua "Gợi ý cho vòng sau" nếu cần đụng `longUyenCast`) |

## Đo, cân bằng, kiểm

Lệnh (chi tiết tham số ở `docs/handbook/commands.md`; luôn cổng riêng, tắt tiếng, đo ms dưới `perf.lock`):

- `PORT=27xx CLIENT_PORT=51xx pnpm shots horde --mode sim --out <thư mục> [--renderers webgpu,webgl2] [--views desktop,phone]`: trận thật ở Diễn Võ, tự lái + bất tử, `?hordeFill` giữ sân đầy; cổng G1 (desktop 300 con < 150 draw, CPU p95 < 8 ms; phone 150 con < 12 ms).
- `pnpm shots horde --mode skills --out <thư mục> [--paths kiem_tu,lam_thon] [--level 30]` (`lam_thon` = model Lâm Thồn, cùng bộ chiêu): như trên, bấm đủ năm chiêu, tách CPU theo loại VFX vùng.
- `pnpm shots idlestage --mode action --query "play=horde&style=thuymac" --out <thư mục>`: Biển Quái trong vỏ game thật (HUD), trận thử cục bộ. Thêm `--server 1`: trận THẬT qua server dev (DB tạm, nhân vật mới), ghi `__action.report()` + nhãn "Chơi thử" còn hiện không vào `perf-action.json` (`reports`).
- `pnpm shots idlestage --mode action --out <thư mục>`: chế độ chơi tay mặc định, để chứng minh không đổi so với `origin/main`.
- `pnpm idle:balance --horde [--paths=…] [--n=6] [--pilots=still,auto,kite] [--rows=new,low,mid,high] [--low] [--reward]`: bảng cân bằng.
- `pnpm --filter @dtl/shared exec vitest run src/action/horde`: mô phỏng (gồm `bench.test.ts`: 300 lính < 2 ms/bước).
- `pnpm bots --count 100` (một nửa bot chơi tay đánh Biển Quái), `pnpm --filter @dtl/bot-client security` (6 bài `idle(bầy)`), `pnpm ledger:check`.

### Số đo mới nhất (H5, i5-12400F + RTX 3060 Ti, Vite dev, Thủy Mặc)

| Lượt | renderer · khung | lính | draw | tam giác | CPU tb / p95 (ms) |
| --- | --- | --- | --- | --- | --- |
| `--mode sim` | WebGPU desktop | 300 | 23 | 1,17 tr | 2,01 / 2,6 |
| | WebGL2 desktop | 300 | 23 | 1,17 tr | 1,94 / 2,8 |
| | WebGPU phone | 150 | 23 | 0,30 tr | 2,27 / 4,1 |
| | WebGL2 phone | 150 | 23 | 0,28 tr | 2,76 / 5,0 |
| `--mode skills` cấp 30 | WebGPU desktop Kiếm tu / Lâm Thồn | 300 | 24 / 21 | 1,17 / 1,16 tr | 1,67 / 2,3 · 1,41 / 1,8 |
| | WebGL2 desktop Kiếm tu / Lâm Thồn | 300 | 24 / 21 | 1,17 / 1,16 tr | 1,46 / 1,9 · 1,38 / 1,8 |
| | WebGPU phone Kiếm tu / Lâm Thồn | 150 | 23 / 21 | 0,31 / 0,29 tr | 1,90 / 3,4 · 1,77 / 3,2 |
| | WebGL2 phone Kiếm tu / Lâm Thồn | 150 | 24 / 21 | 0,31 / 0,29 tr | 1,81 / 3,3 · 1,69 / 3,1 |

(Số đo trên có cột Lâm Thồn từ trước 08/12, khi còn bộ chiêu riêng; nay Lâm Thồn chạy đúng bộ chiêu Kiếm tu.)

G1 đạt mọi dòng, 0 lỗi console, không khung đen. Mô phỏng 300 lính + bộ chiêu: 0,14–0,16 ms/bước. Server (`pnpm bots --count 100`, 240 s): 0 dòng `refId`, bơm p95 10,7 ms, `idle.action.start` p95 5 ms. Chơi tay mặc định không đổi so với `origin/main` (1,93 / 2,6 ms so với 1,98 / 2,7 ms, draw p95 78, 0,629 tr).

### Bảng cân bằng (H5, `pnpm idle:balance --horde`, 6 hạt mỗi dòng, desktop)

`new` = nhân vật mới cấp 1–3 (đồ `newCharState`); `low/mid/high` = build tham chiếu. Lái: `still` đứng yên, `auto` = `hordeAutopilot`, `kite` = thả diều vòng tròn.

| Hướng | loại | Ải · Tầng · cấp | thắng still / auto / kite | giây (nhanh nhất) | máu min | đỉnh sống | tinh anh % st / sống |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kiếm tu | new | ai_nk_1 · 1 · 1 | 100 / 100 / 100% | 99 / 95 / 99 (94) | 25 / 86 / 98% | 115–143 | 27–86% / 6–8 s |
| Kiếm tu | low | ai_nk_2 · 5 · 4 | 17 / 100 / 100% | 93 / 96 / 99 | 0 / 86 / 97% | 116–133 | 26–70% / 6–9 s |
| Kiếm tu | mid | ai_kd_1 · 10 · 22 | 100% | 106 / 102 / 105 | 50 / 93 / 96% | 254–296 | 42–73% / 10–17 s |
| Kiếm tu | high | ai_ds_2 · 20 · 50 | 0 / 100 / 100% | 98 / 118 / 124 | 0 / 85 / 90% | 231–291 | 75–87% / 28–34 s |
| Lâm Thồn | new | ai_nk_1 · 1 · 1–3 | 100% | 94 / 94 / 98 (92) | 67–78 / 94–97 / 99% | 88–123 | 13–96% / 3–7 s |
| Lâm Thồn | mid | ai_nk_5 · 5 / ai_kd_1 · 10 | 100% | 97–105 | 38–49 / 92–93 / 96–97% | 277–300 | 8–54% / 5–17 s |
| Lâm Thồn | high | ai_ds_2 · 20 · 50 | 0 / 100 / 100% | 101 / 118 / 127 | 0 / 79 / 75% | 280–294 | 75–84% / 27–40 s |

(Ba dòng Lâm Thồn là số đo trước 08/12 với bộ chiêu Tuyệt Thức; nay Lâm Thồn là model nên trùng dòng Kiếm tu. `pnpm idle:balance --horde` mặc định chỉ chạy `kiem_tu`.)

Điện thoại (`--low`): mid/high đỉnh sống đúng 150. Thưởng mỗi giờ (`--pilots=auto --reward`): Biển Quái / chơi tay = 1,00 ở mọi dòng (ví dụ Kiếm tu new 87 / 87, high ai_ds_2 34 / 34 trận cày quy đổi), cả hai ≈ 1,1 × cày idle vì cùng bị chặn bởi thời gian server.

### Kiểm thử

- Mô phỏng: `packages/shared/src/action/horde/*.test.ts` (xác định bằng băm, hình hỏi vùng, nhập môn, bench), `packages/shared/src/action/reward.test.ts` (cờ `horde`, `hordeMinDurMs`, `SEA_MAX_CYCLES`).
- Server: `apps/server/src/idle/action.test.ts` mục "Biển Quái (H5)". Test vàng `idleGolden`, `actionPlan` không đổi.
- Client: `apps/client/src/game/action/minionPool.test.ts`, `apps/client/src/render/crowd/inkSplats.test.ts`, `hordeFx.test.ts`, `hordeFeel.test.ts`, `runReport.test.ts`, `apps/client/src/ui/idle/action/horde.test.tsx` (markup HUD chơi tay giữ nguyên).

## Rủi ro còn mở

- **Chưa đo điện thoại thật và thời gian GPU.** Mọi số phone là Chrome desktop với preset thấp; lượt bóp CPU × 4 luôn vượt 12 ms vì nền sân khấu chơi tay, không phải bầy. Trước G3 cần một máy Android tầm trung (cả WebGL2) và một lượt `?gputime=1` trên GPU tích hợp (vết r 20 m gần kín màn, shader đỉnh VAT đọc ba texel mỗi đỉnh); hướng giảm: preset medium dùng LOD 2, ô vết khít dải, bỏ bớt tầng nhiễu ở preset thấp.
- **Chưa ai nghe / xem chuyển động thật**: tiếng loạt hạ, khựng hình, chữ nảy, ba pha VFX chỉ kiểm bằng số đếm và ảnh tĩnh (G2). Tiếng ra chiêu của bộ chiêu bầy đã nối lại theo `HEV_FX` (#C1), chưa ai nghe thật.
- **Cân bằng**: nhập môn theo Ải, không theo người chơi (người cấp thấp vượt Tầng gặp bầy đầy đủ); tinh anh ở Ải cao gây 75–87% sát thương; cú cắn sượt (0) không có cue.
- **Thời lượng tối thiểu theo lịch sinh**: client gian có thể báo thắng trọn sau 87,9 s ở mọi Tầng nó vào được; thưởng vẫn chặn theo thời gian, chỉ tiến độ Tầng là "thắng không đánh" (giống chơi tay).
- **Rò có từ trước** (netcode-reviewer, chưa sửa): vòng bơm cày idle trả trước một chu kỳ, nên mở trận ngay sau một lượt bơm được hưởng chồng (ước chơi tay ~1,37×, Biển Quái ~1,22× idle/giờ so với 1,1× tài liệu hứa). Cần PR riêng.
- **Khung lẻ 40–125 ms** ở lần đầu có chiêu `orbit` / `line` (nghi biên dịch biến thể vật liệu lần đầu); p95 không ảnh hưởng, chưa truy.
- **Hình**: lính cùng độ cao mặt đất của người chơi, vật cảnh không va chạm, skin đặc biệt của quái (`palette`/`rim`/`ghost`) chỉ nhân `tint`; nhãn tên tinh anh có thể đè lên người chơi; tam giác desktop ≈ 1,17 triệu (trong ngân sách 1–2 triệu).
- **Lượng giác** (`Math.sin/cos/atan2`) không đồng nhất từng bit giữa engine JS: chỉ thành vấn đề nếu server mô phỏng lại trận.
- **Chưa kiểm bằng ảnh**: màn chạm nằm ngang 844×390, cửa sổ 701–1179 px, vạch báo trên WebGL2.

## Lịch sử các pha (tóm tắt)

Toàn văn từng pha (bảng đo H0–H6, ghi chú bàn giao) có trong git: `git show ad7ab8dd -- docs/handbook/horde.md` (bản ngay trước H7).

- **H0 (spike vẽ, cổng G1 đạt)**: `CrowdMesh` VAT một draw call, 1000 con thêm dưới 0,5 ms CPU; quái giả ở Diễn Võ (`?crowd=`).
- **H1 (mô phỏng)**: `HordeSim extends ActionSim`, `MinionField` mảng phẳng + lưới đều, kiếm bay, thủy triều ba pha, xác định 30 Hz, không cấp phát theo số quái; 300 lính 0,15–0,25 ms/bước.
- **H2 (nối sân khấu)**: `?play=horde`, `HordeView` + `MinionPool`, bóng chung một draw, nạp + nướng + biên dịch trước khi trận chạy; `?hordeFill`, `pnpm shots horde --mode sim`.
- **H3 (camera, đấu trường, đọc trận)**: `HORDE_FOLLOW` 26 m, bãi giấy 120 m, dấu người chơi + vạch báo nổi trên bầy, draw 51 → 28.
- **H4 (bộ chiêu vùng + VFX)**: `hordeKit.json`, năm hình hỏi vùng, sự kiện `HEV_FX`, `AoeDecals`/`AoeBlades` hai draw, `SEA_TARGET_MUL` 12.
- **H6 / H6b (HUD + nhịp)**: `HordeHud`, Trảm ×N, thủy triều trên HUD, loạt hạ / trần tiếng / khựng hình / sợi kim tuyến; bố cục HUD trong vỏ game, cụm điều khiển màn chạm gọn lại.
- **H5 (server + cân bằng)**: `idle.action.start {horde:true}`, kế hoạch dựng ở server, lịch sinh cho thời lượng tối thiểu, kẹp `hordeTotals`, `SEA_MAX_CYCLES`, nhập môn theo Ải, cộng dồn sát thương lẻ của cú cắn, trần xác chung; `pnpm idle:balance --horde`, bot Biển Quái.
- **H7 (công cụ + tài liệu)**: trang này viết lại thành trang sống + mục "Chơi thử G2"; `__action.report()` (`runReport.ts`); Diễn Võ thêm **Mốc thử** (ba hàng của bảng cân bằng) và dòng phụ Biển Quái (giây, lính sống / đỉnh, máu thấp nhất), tổng quái ở dòng phụ tính cả quái lính; `pnpm shots idlestage --server 1` chạy trận Biển Quái thật qua server dev và ghi nhãn "Chơi thử" còn hiện không. Kết quả kiểm nhãn ở mục "Kiểm nhãn Chơi thử (H7)".

### Kiểm nhãn Chơi thử (H7)

`PORT=2771 CLIENT_PORT=5171 pnpm shots idlestage --mode action --server 1 --query "play=horde&style=thuymac" --secs 120` (server dev thật, DB tạm, nhân vật mới cấp 1 Kiếm tu, Ải đầu Tầng 1, tự lái, WebGPU 1280×720, tắt tiếng): mọi mốc chụp đều có `server: true` và KHÔNG có thẻ `.act-preview`; trận xong ở 94,5 s, thắng 692/692 (đỉnh 102 quái lính sống, máu thấp nhất 76%), server trả thưởng (+4 Tu Vi, +8 Linh Thạch, +3 Khoáng), nhãn vẫn tắt trong lúc chờ chốt và lúc hiện thưởng, rồi vòng server mở trận kế (vẫn có token). Lượt dài hơn trước đó (150 s, qua hai trận) cũng vậy; 0 lỗi console, CPU `Game.frame()` 1,66 / 2,5 ms, draw p95 31. **Nhãn tắt đúng, không cần sửa mã.** Trận thử cục bộ (`?idle=mock`, Diễn Võ) vẫn hiện nhãn như cũ.
