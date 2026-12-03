# Biển Quái: chế độ bầy quái (horde)

Kế hoạch "Biển Quái" đưa chế độ chơi tay lên 300 quái sống trên desktop, 150 trên điện thoại, camera xa. Trang này ghi kết quả từng pha: **H0 (03/12): spike vẽ bầy** (cổng G1, đạt), **H1 (03/12): mô phỏng bầy quái ở `packages/shared`** (mục "H1" bên dưới), **H2: nối sân khấu**, **H3: camera, đấu trường, đọc trận** (cuối trang). Chế độ chơi tay mặc định KHÔNG đổi: `ACTION_ALIVE_MAX` vẫn 40, hằng số thưởng và server giữ nguyên; Biển Quái nằm sau `?play=horde` tới cổng G3. Từ **H5** (mục "H5" cuối trang) server dựng kế hoạch bầy qua cùng `idle.action.start/finish` (cờ `horde: true`) và trả thưởng như chơi tay, có trần theo thời gian thực.

## H0 đã dựng gì

Chỉ bản dev, sau cổng `import.meta.env.DEV && FLAGS.dienvo` (bundle production không có).

| Đường dẫn | Việc |
| --- | --- |
| `apps/client/src/render/crowd/vatLayout.ts` | bố cục texture hoạt ảnh đỉnh (VAT): mỗi khung một dải hàng texel, gập hàng khi lưới nhiều đỉnh hơn 2048; hàm thuần + test |
| `apps/client/src/render/crowd/vatBake.ts` | nướng VAT lúc tải bằng CPU từ model có xương ĐANG CÓ (sao chép cảnh GLB, tự skinning từng khung 30 fps): vị trí RGBA16F, pháp tuyến RGBA8. Không thêm file asset, không đụng R2 |
| `apps/client/src/render/crowd/crowdMesh.ts` | một `Mesh` vẽ cả bầy (`mesh.count`), material TSL đọc VAT bằng `textureLoad` theo thuộc tính từng con: tư thế (x, y, z, yaw), hoạt ảnh (khung đầu, số khung, mốc bắt đầu, tốc độ), hiệu ứng (chớp trúng đòn, tan mực, cỡ, hạt giống). Thủy Mặc dùng `tmMonsterColor` + bản gọn của mực trúng đòn; `?style=goc` chớp sáng. Bộ đệm cấp sẵn 1000 con, mỗi khung chỉ ghi mảng rồi `needsUpdate` |
| `apps/client/src/game/dienvo/crowdSteer.ts` | lái bầy bằng CPU: chạy về mục tiêu, tới vành thì lượn, tách nhau qua lưới đều (sắp xếp đếm, không cấp phát mỗi khung); hàm thuần + test |
| `apps/client/src/game/dienvo/crowd.ts` | `DvCrowd`: nạp asset, nướng, sinh/hồi sinh, trúng đòn và chết giả theo nhịp cố định (2% bầy mỗi 0,1 s, 35% trong đó chết → clip chết → tan mực), camera xa ×1,7. Chạy trong `Game.frame()` qua móc `Game.devTick` nên số CPU gồm cả lái + ghi/tải bộ đệm |
| `apps/client/src/ui/dienvo/CrowdGroup.tsx` | núm ở thẻ Chơi tay: cỡ bầy 0/150/300/500/1000, Camera xa, dòng số đo |
| `tools/perf/src/scenarios/horde.ts`, `tools/perf/src/lib/horde.ts` | `pnpm shots horde`: đo và xét ngưỡng G1 |

Mở tay: `/?mute=1&dienvo=1&play=action&crowd=300[&crowdMon=<id quái>][&crowdLod=0|1|2]` (mặc định sói xám `mon_soi_xam`, LOD 1). Đã thử thêm Hỏa Vân Hồ, Thiết Bối Trư, sân khấu phát lại và `?style=goc`; bật/tắt/đổi loại nhiều lần không rò geometry/texture.

Clip nướng: chạy (lặp), cắn, chết = 86 khung ở 30 fps.

| Lưới | Đỉnh | Tam giác | Texture VAT | Bộ nhớ GPU | Nướng (CPU chính) |
| --- | --- | --- | --- | --- | --- |
| Sói LOD 1 (desktop) | 2419 | 2761 | 1210×172 | 2,38 MB | 49–61 ms |
| Sói LOD 2 (phone) | 1068 | 947 | 1068×86 | 1,05 MB | 18 ms |

## Số đo (03/12)

`pnpm shots horde --secs 8`, style Thủy Mặc, đấu trường Chơi tay của Diễn Võ (trận thật vẫn chạy bên dưới với tự lái, tối đa 40 quái có xương), camera xa. Máy: i5-12400F, RTX 3060 Ti, Chrome headless (fps khóa 120 Hz). CPU = thời gian `Game.frame()`. Cột "bầy" là riêng phần lái + ghi bộ đệm. Draw call dao động ±15 theo diễn biến trận (VFX), không theo cỡ bầy: cả bầy luôn là 1 draw.

Desktop 1280×720, preset medium, LOD 1:

| Bầy | WebGPU draw | WebGPU tam giác | WebGPU CPU tb / p95 (ms) | WebGL2 draw | WebGL2 CPU tb / p95 (ms) | Bầy (ms/khung) | fps |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 58 | 0,20 M | 2,35 / 3,3 | 58 | 2,05 / 2,7 | 0 | 117–119 |
| 150 | 80 | 0,85 M | 2,71 / 4,0 | 80 | 3,01 / 3,2 | 0,07–0,08 | 111–115 |
| 300 | 67 | 1,05 M | 2,60 / 3,5 | 66 | 2,29 / 2,9 | 0,12–0,14 | 120 |
| 500 | 57 | 1,58 M | 2,62 / 3,5 | 57 | 2,07 / 2,8 | 0,20–0,24 | 120 |
| 1000 | 58 | 3,14 M | 2,38 / 3,3 | 58 | 2,20 / 2,8 | 0,41–0,45 | 116–119 |

Khung phone 390×844 (cảm ứng, preset low, LOD 2), cùng máy desktop; cột cuối là CPU p95 khi Chrome bóp CPU ×4:

| Bầy | WebGPU draw | Tam giác | WebGPU CPU tb / p95 (ms) | WebGL2 CPU tb / p95 (ms) | Bầy (ms/khung) | p95 bóp ×4 WebGPU / WebGL2 (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 52 | 0,14 M | 2,46 / 4,1 | 2,36 / 4,0 | 0 | 22,8 / 26,1 |
| 150 | 64 | 0,30 M | 2,71 / 4,2 | 2,62 / 4,1 | 0,07 | 19,4 / 19,9 |
| 300 | 58 | 0,65 M | 2,15 / 3,4 | 2,41 / 3,9 | 0,12 | 22,2 / 39,0 |
| 500 | 74 | 0,84 M | 2,46 / 3,9 | 2,47 / 4,0 | 0,19 | 20,5 / 31,5 |
| 1000 | 64 | 1,12 M | 2,66 / 4,1 | 3,22 / 5,0 | 0,40–0,42 | 24,2 / 33,6 |

Mọi ảnh: không khung đen, 0 lỗi console, backend thật đúng backend yêu cầu.

## Kết luận cổng G1

| Renderer / thiết bị | Ngưỡng | Đo được | Kết luận |
| --- | --- | --- | --- |
| WebGPU desktop | 300 con, < 150 draw, CPU p95 < 8 ms | 67 draw, 3,5 ms | **Đạt** |
| WebGL2 desktop | như trên | 66 draw, 2,9 ms | **Đạt** |
| WebGPU khung phone (preset) | 150 con, CPU p95 < 12 ms | 4,2 ms, 64 draw | **Đạt trên preset, CHƯA xác nhận trên máy thật** |
| WebGL2 khung phone (preset) | như trên | 4,1 ms, 64 draw | **Đạt trên preset, CHƯA xác nhận trên máy thật** |

Vẽ bầy không còn là nút cổ chai: 1000 con cộng thêm chưa tới 0,5 ms CPU và 1 draw call trên cả hai renderer.

Điều số đo này CHƯA chứng minh:

- **Điện thoại thật.** Khung phone chạy trên CPU/GPU desktop. Khi bóp CPU ×4, p95 là 19–26 ms ngay cả với 0 con, tức sân khấu chơi tay sẵn có (trận 40 quái có xương, HUD, VFX) đã vượt 12 ms; số bóp dao động theo diễn biến trận nhiều hơn theo cỡ bầy (dòng 150 con còn thấp hơn dòng 0 con), nên không tách được phần của bầy từ nó. Phần riêng của bầy đo trực tiếp là 0,07 ms (≈ 0,3 ms nếu ×4). Cần đo trên một máy Android tầm trung trước khi chốt 150 con.
- **GPU.** Chỉ có fps bị khóa 120 Hz trên RTX 3060 Ti làm chứng; không đo thời gian GPU. 1000 con LOD 1 là 3,1 triệu tam giác (vượt ngân sách 1–2 triệu), 300 con là 1,05 triệu (trong ngân sách). Khung phone: 150 con LOD 2 = 0,30 triệu (trong ngân sách 300–500 nghìn), 300 con = 0,65 triệu (vượt).
- **Luật chơi.** Bầy là quái giả: chưa có chi phí của `ActionSim` cho 300 thực thể (AI, va chạm, sát thương, vạch báo), thanh máu/nhãn, số sát thương, VFX trúng đòn của 300 con.

## Rủi ro thấy được

- Khựng lần đầu: nướng 50–60 ms trên luồng chính + biên dịch shader của bầy khi mesh hiện lần đầu (đồng hồ CPU của bảng nhảy trên 100 ms một lần ở WebGL2).
- Đọc hình: bầy không đổ bóng, không có bóng tiếp xúc; đã thêm viền sáng màu giấy + lệch sáng theo từng con để khỏi thành một mảng, nhưng 500+ con dồn sát vẫn rối.
- Tan mực dùng nhiễu ô theo UV (rẻ) nên hạt vuông, chưa đẹp bằng `tmHurtInk` thật; chớp trúng đòn là bản gọn không có sợi kim tuyến chí mạng.
- Chưa hỗ trợ: skin có `palette`/`rim`/`coreGlow`/`ghost` (bầy chỉ nhân `tint`), quái dùng model khối, vũ khí rời, cánh lò xo. Quái Mannequin có đường mã (clip UAL) nhưng chưa thử.
- Mọi con cùng độ cao mặt đất của mục tiêu (sân phẳng); không va chạm với vật cản của sân.
- Nửa float cho vị trí: sai số cỡ 1 mm ở model 1,5 m, chấp nhận được; model lớn hơn 8 m nên nướng theo độ lệch so với tư thế gốc.
- Lái bầy đơn giản làm bầy nén chặt quanh người chơi; không phải hành vi đích.

## H1/H2 nên làm gì (ghi lúc H0; phần mô phỏng đã làm ở mục "H1", phần nối sân khấu ở mục "H2" cuối trang)

- **H1 (mô phỏng):** đưa lái + lưới đều vào `ActionSim` ở `packages/shared` (xác định, 30 Hz, dùng số nguyên/thứ tự cố định), nâng `ACTION_ALIVE_MAX` theo thiết bị, và đo lại bằng `pnpm shots horde` với quái THẬT. Ngân sách CPU còn trống khoảng 4 ms trên desktop là cho phần này, không phải cho vẽ.
- **H1 (vẽ):** nối `CrowdMesh` vào `StagePresenter` thay `SkinnedMonster` cho quái thường (tinh anh/Ải Chủ giữ model có xương); nướng VAT ở màn tải và biên dịch trước qua `MonsterSkins.warm`; thêm clip đứng/trúng đòn; chọn LOD theo preset (medium LOD 1, low LOD 2) và trần tam giác (desktop ≤ 500 con LOD 1 hoặc chuyển LOD 2 khi > 400 con).
- **H2 (hình):** bóng tiếp xúc bằng một draw instanced nữa, tan mực bằng texture nhiễu dùng chung, sợi kim tuyến chí mạng, palette/viền yêu khí theo skin, thanh máu gộp một draw, gộp số sát thương.
- **Trước khi chốt 150 con trên điện thoại:** đo máy thật (cả WebGL2), và giảm chi phí nền của sân khấu chơi tay trên preset low, vì nền chứ không phải bầy mới là phần vượt ngưỡng khi CPU chậm.

## Đo lại

```
PORT=2751 CLIENT_PORT=5151 pnpm shots horde --out <thư mục> --secs 8
```

Tham số ở `docs/handbook/commands.md`. Kịch bản tự giữ `perf.lock`, tự chạy và tắt server dev với DB tạm.

## H1 (03/12): mô phỏng bầy quái (`packages/shared/src/action/horde/`)

Ba bậc quái: **lính** (≈ 98% số quái, nhỏ, một đòn thường là chết ở build tham chiếu, không vạch báo/nhãn/thanh máu, lao vào người chơi theo tốp, chạm là cắn), **tinh anh** (3–5 con ở đỉnh mỗi pha, đi đường thực thể sẵn có của `ActionSim`: nhãn, thanh máu, một đòn đặc biệt có vạch báo) và **Ải Chủ** (không đổi). Đòn thường của người chơi là kiếm bay tự bắn vào địch gần nhất, xuyên 3 con.

| Đường dẫn | Việc |
| --- | --- |
| `packages/shared/src/action/horde/types.ts` | hằng `SEA_*` (trần sống 300 desktop / 150 thấp, `SEA_MUL` 45, ba pha, kiếm bay), `HordePlan` = `ActionPlan` + `horde: HordeSpec` (thuần JSON), bộ đệm sự kiện phẳng `HordeEvents` (`HEV_SPAWN/HIT/BITE/SHOT/SHOT_END/AIM`) |
| `packages/shared/src/action/horde/field.ts` | `MinionField`: quái lính dạng mảng phẳng (x, z, vận tốc, đánh bật, yaw, máu, loại, nhịp cắn…), ô nhớ trống thấp nhất, lưới đều 1,5 m xếp bằng sắp xếp đếm; lái (lao tới + tỏa ngang + tách nhau 3×3 ô + sửa chồng thân + xếp sau khi bị chặn); hỏi vùng `circle` / `ring` (quỹ đạo) / `fan` (quạt) / `line` / `nearest`, `sortOut` gần trước |
| `packages/shared/src/action/horde/plan.ts` | `makeHordePlan` từ CÙNG đợt quái idle của Ải: quái thường × 45 (kẹp 450–1200) thành lính, máu = 85% một đòn thường yếu nhất của build tham chiếu (`hordeRefHit`), ATK cắn = 40% ATK gốc; thủy triều 96 s chia ba pha (26/33/41%), mỗi pha dâng dồn trong 45% đầu rồi rút; tinh anh của Ải (máu × 0,5, luôn có đòn đặc biệt) tới ở 70% mỗi pha, 3/4/5 con; Ải Chủ giữ nguyên kế hoạch chơi tay |
| `packages/shared/src/action/horde/sim.ts` | `HordeSim extends ActionSim`: sinh tốp 8 con trên vòng 13–17 m, cắn (chạm → vung 6 bước → còn chạm thì trúng), chiêu quét lính qua lưới (trần mục tiêu × 8), ngắm cả lính (`HEV_AIM`), kiếm bay, thắng khi hết lính + hết tinh anh |
| `packages/shared/src/action/horde/ai.ts` | `hordeAutopilot`: né vạch, thả diều khi bị vây, áp sát khi hết mục tiêu trong tầm (test, công cụ đo) |
| `packages/shared/src/action/sim.ts` | `ActionSim` thêm các móc `protected` rỗng (`preAct`, `postAct`, `fieldCleared`, `skillOnField`, `circleOnField`, `fieldStrike`, `autoFoes`, `basicAttack`, `aimFrom`); chế độ chơi tay thường chạy y như cũ |
| `packages/content/src/idleBuild.ts` | `hordePlan(build, {mode, stage, tier, seed, low?})`: build tham chiếu = `refBuild(hướng tu, cấp quái của Tầng, HORDE_REF_GEAR)` |

Luật và giới hạn của H1:

- **Xác định, 30 Hz:** chỉ PRNG có hạt của kế hoạch, duyệt theo chỉ số ô nhớ; cùng (kế hoạch, chuỗi ý định) cho cùng tổng kết, cùng chuỗi cue và cùng chuỗi sự kiện lính (test băm).
- **Không cấp phát theo số quái trong bước:** di chuyển, lưới, cắn, kiếm bay, sự kiện lính đều ghi mảng cấp sẵn (512 ô lính, 24 ô kiếm, 1024 sự kiện/bước). Còn cấp phát nhỏ theo SỰ KIỆN như lớp cha: cue của thực thể (ra chiêu, trúng đòn lên người chơi/tinh anh), đối tượng kết quả của `rollHit` mỗi đòn.
- **Cắn mang `src = −1`** trong cue `hit` lên người chơi (không có thực thể tương ứng); phản đòn của người chơi trừ vào con vừa cắn.
- **Chưa có thưởng (tới H5):** kế hoạch dựng ở client, không gọi `idle.action.finish`. H5 đã đưa việc dựng kế hoạch, hằng số và kiểm vào server (mục "H5").
- Quái lính bỏ qua ấn/choáng (trúng mà chưa chết thì bị đánh bật). Vật cản của sân kiểm so le (mỗi con 1 lần / 4 bước).

### Số đo H1 (vitest, i5-12400F)

`pnpm --filter @dtl/shared exec vitest run src/action/horde/bench.test.ts`: sân LUÔN đầy (lính không chết), 5 tinh anh, người chơi chạy vòng và tung chiêu vùng liên tục, 900 bước sau 300 bước làm nóng.

| Lính sống | ms/bước trung bình | p95 | Ghi chú |
| --- | --- | --- | --- |
| 300 | 0,15–0,25 | 0,20–0,51 | ngưỡng test: trung bình < 2 ms |
| 300 + `collide` giả | 0,15–0,23 | 0,20–0,41 | chưa gồm chi phí `slideOut` thật (đo ở H2) |
| 150 | 0,06–0,10 | 0,09–0,16 | ngưỡng test: < 1 ms |

Khoảng số là giữa lần chạy riêng và lần chạy cùng cả bộ test. Ở 30 bước/giây và khung 60 fps, 300 lính tốn trung bình khoảng 0,1 ms CPU mỗi khung.

Trận thật (`packages/content/src/hordePlan.test.ts`, Kiếm tu build tham chiếu, Ải `ai_nk_1`, tự lái): 900 lính + 12 tinh anh.

| Cấp / Tầng | Kết quả | Thời lượng | Lính sống nhiều nhất | Máu thấp nhất |
| --- | --- | --- | --- | --- |
| 8 / 1 | thắng | 120 s | 254 | 43% |
| 8 / 1, bản thấp | thắng | 119 s | 150 (trần) | 43% |
| 12 / 5 | thắng | 123 s | 282 | 38% |
| 20 / 10 | thắng | 102 s | 215 | 96% |
| 3 / 1 | thua ở giây 72 | | 300 (trần) | |
| 1 / 1 | thua ở giây 54 | | 292 | |

### Rủi ro H1

- **Cân bằng cấp thấp:** `rollHit` có sàn 1 sát thương, nên ở Ải đầu mỗi cú cắn luôn là 1 dù ATK quái nhỏ; chục con cắn cùng lúc làm nhân vật cấp 1–3 (282–437 máu) thua khi tự lái đứng yên. Người chơi thả diều tốt hơn tự lái, nhưng H5 phải cân lại (giãn nhịp cắn theo cấp hoặc cộng dồn sát thương lẻ) trước khi mở cho người mới.
- **Tự lái còn thô:** chỉ chạy khi đã bị vây; số "máu thấp nhất" ở bảng là của tự lái, không phải của người.
- **Chiêu đơn mục tiêu** chỉ hạ 1 lính; chiêu nhiều mục tiêu trần × 8 (vùng tròn 40 con). H4 cần thiết kế lại bộ chiêu cho bầy.
- **H5 (server):** `actionTotals(plan)` trên `HordePlan` chỉ đếm tinh anh; server phải dùng `hordeTotals` cho tổng quái và `actionMinDurMs`, nếu không thời lượng tối thiểu tụt về mức 12 quái. Lượng giác (`Math.sin/cos/atan2`) không đồng nhất từng bit giữa các engine JS: chỉ thành vấn đề nếu server mô phỏng lại.
- **Thời lượng** do lịch thủy triều (96 s) và tốc độ diệt quyết định; build yếu hơn tham chiếu có thể chạm trần 180 s (hòa).

## H2 (03/12): nối vào sân khấu (`?play=horde`)

Mở: `/?mute=1&auto=<tên>&play=horde` (thêm `&idle=mock` để không cần server; `&path=`, `&level=`, `&stage=`, `&tier=`, `&boss=1`, `&seed=` như chơi tay; `&zoom=<0.5–3>` nhân khoảng cách camera để thử khung xa). Ở Diễn Võ: `/?mute=1&dienvo=1&play=horde` hoặc núm **Biển Quái** ở thẻ Chơi tay. Chế độ chơi tay mặc định (`play=action`) không đổi; Biển Quái nằm sau cờ tới cổng G3.

**Chưa nhận thưởng.** `?play=horde` luôn đi đường trận cục bộ (`startActionLab` trong `apps/client/src/game/engine/frameLoop.ts`): kế hoạch `hordePlan()` dựng ở client bằng build tham chiếu, không tạo `ActionLoop`, không bao giờ gọi `idle.action.start/finish` kể cả khi nối server thật (lúc đó chỉ đọc hướng tu và cấp của nhân vật). HUD hiện dòng "Chơi thử, chưa nhận thưởng" (khóa i18n sẵn có `idle.action.preview`).

### Đã dựng gì

| File | Vai trò |
| --- | --- |
| `apps/client/src/base/flags.ts` | `FLAGS.horde` (`?play=horde`, ép `play` = `action`), `FLAGS.zoom` (`?zoom=`), `FLAGS.hordeFill` (`?hordeFill=<n>`, công cụ đo) |
| `apps/client/src/game/action/liveSource.ts` | kế hoạch có phần bầy quái thì chạy `HordeSim`; `onHordeStep` báo sự kiện từng bước; `tagCastAim` gắn điểm ngắm vào cue ra chiêu nhắm quái lính (`target` = −1); `foldBites` gộp mọi cú cắn của một khung thành một cue trúng đòn; `fillHorde` (đo) |
| `apps/client/src/game/action/hordeView.ts` | `HordeView`: nạp + nướng VAT + biên dịch trước, đọc `HordeEvents`, bóng, số chí mạng, lưỡi kiếm bay, số đo `__action.horde()` |
| `apps/client/src/game/action/minionPool.ts` | `MinionPool` (thuần, có test): bể bản thể dồn kín của một loại quái, bám vị trí mô phỏng có làm mượt, hiện dần lúc sinh, chớp trúng đòn, xác bật lùi + tan mực rồi trả ô |
| `apps/client/src/game/action/crowdKit.ts`, `crowdLod.ts` | bộ dựng bầy dùng chung với spike H0 (`game/dienvo/crowd.ts`): nạp skin, nướng ba clip, dựng `CrowdMesh`; LOD theo preset |
| `apps/client/src/render/crowd/crowdShadow.ts` | bóng chạm đất của cả bầy, MỘT draw call cho mọi loại quái |
| `apps/client/src/game/action/actionStage.ts` | nạp lười `hordeView.ts` (chế độ chơi tay mặc định không tải mã bầy), giữ trận tới khi bầy nạp xong, gọi `HordeView` mỗi bước/khung, tự lái `hordeAutopilot`, `localPlan({ horde })` |
| `apps/client/src/game/idle/stagePresenter.ts` | cue ra chiêu nhắm quái lính: VFX Long Uyên và vùng Vạn Kiếm hướng tới điểm ngắm |
| `apps/client/src/game/dienvo/action.ts`, `apps/client/src/ui/dienvo/ActionGroup.tsx` | núm **Biển Quái** (dựng lại trận bằng kế hoạch bầy quái); "Hạ hết quái" dọn cả quái lính |

Cách vẽ:

- **Quái lính**: một `CrowdMesh` (một draw call) cho mỗi LOẠI QUÁI của Ải (Ải đầu: sói xám + yêu lang = 2 draw) cộng một lưới bóng = 3 draw cho cả bầy. Loại chưa có model có xương thì vẽ bằng sói xám. Cỡ vẽ = cỡ model × 0,62 (bậc "lính" nhỏ hơn quái thường). Không nhãn, không thanh máu, không vạch báo.
- **Tinh anh, Ải Chủ, người chơi**: nguyên đường model có xương của `StagePresenter` (nhãn, thanh máu, vạch báo đỏ/cam chỉ ở đây).
- **Đường nạp**: `HordeView` nạp asset, nướng VAT rồi `eng.warmObject` (cùng hàng đợi biên dịch trước của `MonsterSkins.warm`) cho lưới bầy + bóng; `ActionStage` chưa cho mô phỏng chạy tới khi `ready` (trần chờ biên dịch 8 s). Con quái đầu tiên xuất hiện không còn phải biên dịch pipeline. Trận kế cùng Ải dùng lại bầy đã nướng (`fits`/`reset`).
- **Trúng đòn / chết**: chớp mực theo bản thể; chết thì xác tách khỏi mô phỏng, bật lùi theo hướng đòn (6,5 m/s, hãm dần), phát clip chết nhanh và tan mực bằng nhiễu trong 0,62 s rồi trả ô. Lúc sinh hiện dần từ mực trong 0,3 s.
- **LOD**: preset thấp / máy cảm ứng hoặc trần sống trên 400 dùng LOD 2, còn lại LOD 1 (`hordeLod`).
- **Số sát thương**: quái lính chỉ hiện số khi CHÍ MẠNG, có trần (10 số/giây, dồn tối đa 4) (từ H4: quái lính không sinh số nào nữa, xem mục H4). Tinh anh/Ải Chủ như cũ. Cú cắn lên người chơi gộp một số mỗi khung.
- **Kiếm bay** (đòn thường tự bắn): mỗi phát là một lưỡi trăng Long Uyên (`longUyenCast().spawnCrescent`, bể instanced sẵn có) bay hết tầm với đúng tốc độ của mô phỏng. Chưa có tiếng và chưa có động tác vung (H6).
- "Trảm ×N" chờ H6; số "Đã hạ" của HUD đếm cả quái lính.

### Số đo H2 (`pnpm shots horde --mode sim`, i5-12400F + RTX 3060 Ti, Vite dev, Thủy Mặc, camera ×1,5)

Trận THẬT (`HordeSim` + `HordeView`, tự lái + bất tử, `?hordeFill=<n>` giữ sân luôn đủ n quái lính, vẫn đánh và hạ quái trong lúc đo). CPU là `Game.frame()` gồm cả mô phỏng 30 Hz; desktop 1280×720 preset medium LOD 1, phone 390×844 cảm ứng preset low LOD 2.

| Renderer | Khung | Lính sống (nhỏ nhất / tb) | Draw (max) | Tam giác (max) | CPU tb / p95 (ms) | fps | CPU p95 bóp ×4 (ms) | Lớp vẽ bầy (ms/khung) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| webgpu | desktop 1280×720 | 147 / 150 (trần 150) | 48 | 0,65 M | 2,28 / 3,1 | 120 |  | 0,038 |
| webgpu | desktop 1280×720 | 300 / 300 (trần 300) | 51 | 1,10 M | 2,25 / 3,1 | 120 |  | 0,044 |
| webgpu | phone 390×844 | 147 / 150 (trần 150) | 48 | 0,33 M | 3,12 / 5 | 120 | 31,2 | 0,038 |
| webgl2 | desktop 1280×720 | 147 / 150 (trần 150) | 51 | 0,69 M | 2,46 / 3,4 | 120 |  | 0,041 |
| webgl2 | desktop 1280×720 | 297 / 300 (trần 300) | 51 | 1,10 M | 2,75 / 4,3 | 119 |  | 0,036 |
| webgl2 | phone 390×844 | 147 / 150 (trần 150) | 48 | 0,33 M | 3,35 / 5,6 | 120 | 51,9 | 0,048 |

- Draw call của bầy: 3 (2 loại quái + bóng). Tam giác: LOD 1 = 2761/con, LOD 2 = 947/con.
- Lớp vẽ bầy (`HordeView.update` + đọc sự kiện): 0,03–0,05 ms mỗi khung. Mô phỏng: xem bảng H1 (0,15–0,25 ms/bước).
- Nạp + nướng VAT + biên dịch trước (hai loại quái): 1,9–6,5 s ở Vite dev (nướng chỉ ~0,1 s mỗi loại; phần còn lại là tải asset và chờ hàng đợi biên dịch lúc rảnh), trận chờ xong mới chạy.
- 0 lỗi console, không khung đen, backend thật khớp ở cả sáu dòng. Cổng G1 đạt lại với trận thật (desktop 300 con < 150 draw, CPU p95 < 8 ms; phone preset 150 con CPU p95 < 12 ms).
- Dòng bóp CPU ×4 vẫn là số tham khảo và vẫn vượt 12 ms, như H0: phần vượt là nền của sân khấu chơi tay trên preset thấp, không phải bầy.

Chế độ chơi tay mặc định sau H2 (`pnpm shots idlestage --mode action`): WebGPU 1280×720 CPU tb 2,68 / p95 3,8 ms, draw p95 79 / max 109, 0,62 M tam giác; WebGL2 2,56 / 3,7 ms, draw p95 79 / max 108; `origin/main` đo cùng lệnh ngay trước đó: 2,54 / 3,8 ms, draw p95 79 / max 108, 0,62 M. Không đổi (0 lỗi console).

### Rủi ro H2

- **Người chơi bị bầy che** khi 300 con vây kín (camera 12 m, nghiêng 0,95 rad). H3 phải dời camera và thêm lớp nhận ra người chơi.
- **Chưa đo máy điện thoại thật**; số phone là trình duyệt desktop với preset thấp.
- **1,1 triệu tam giác** ở 300 con LOD 1 (trong ngân sách 1–2 triệu, nhưng bầy chiếm 0,83 triệu; tệ nhất khoảng 1,37 triệu khi có thêm 96 xác đang tan). Luật "trên 400 con dùng LOD 2" không bao giờ chạm trong trận thật (trần desktop 300). **Chưa đo thời gian GPU** (fps bị khóa trên RTX 3060 Ti; shader đỉnh đọc ba texel mỗi đỉnh): trước G3 cần một lượt `?gputime=1` trên GPU tích hợp, nếu vượt thì cho preset medium dùng LOD 2 (0,28 triệu).
- **Một khung lẻ** 10–30 ms (CPU max) xuất hiện ở vài dòng đo; p95 không bị ảnh hưởng, chưa truy nguyên nhân (nghi GC hoặc pipeline của VFX chiêu lần đầu).
- **Lưỡi kiếm bay** luôn bay hết tầm dù mô phỏng đã hết lượt xuyên (hình dài hơn đòn thật tối đa vài mét).
- **Mọi con cùng độ cao mặt đất** của người chơi (sân phẳng), như H0.
- **Quái lính có skin đặc biệt** (`palette`/`rim`/`ghost`) vẫn chỉ nhân `tint`.
- Chiêu Kiếm tu nhắm quái lính dùng điểm ngắm thay thực thể; VFX bám mục tiêu (Kiếm Ấn, Truy Hồn) không có gì để bám.

### H3/H4/H6 cần gì

- **H3 (camera + đọc trận)**: `FollowCam.far` đã có (cờ `?zoom=`), cần chốt khoảng cách/góc cho bầy, viền hoặc quầng nhận ra người chơi, vạch báo tinh anh nổi trên bầy.
- **H4 (bộ chiêu cho bầy)**: `HEV_HIT` đã mang vị trí + hướng + cờ chiêu; cần VFX vùng theo đúng hình hỏi vùng (quạt, tròn, đường, quỹ đạo) và chỉnh trần mục tiêu `SEA_TARGET_MUL`.
- **H6 (nhịp sướng tay)**: "Trảm ×N", tiếng kiếm bay/tiếng chết gộp, hit-stop cho loạt hạ lớn (hiện chỉ đòn lên tinh anh mới khựng), sợi kim tuyến chí mạng, động tác vung khi bắn. Móc sẵn có: `HordeView.onStep` và `sim.events`.
- **H5 (server)** không đổi so với ghi chú H1: `hordeTotals`, hằng số, kiểm thời lượng.

## H3 (03/12): camera, đấu trường, đọc trận

Chỉ có hiệu lực ở `?play=horde`. Chế độ chơi tay mặc định không tải file nào của H3 (`hordeLayer.ts` nạp lười cùng lúc với `hordeView.ts`) và giữ nguyên camera `FOLLOW`.

### Đã dựng gì

- **Camera bầy** (`apps/client/src/game/action/followCam.ts`): `FollowCam` nhận một hồ sơ. `FOLLOW` (mặc định, không đổi số nào) và `HORDE_FOLLOW`: khoảng cách 26 m, nghiêng 1,0 rad, thu phóng 18–32 m (`?zoom=` giờ nhân với 26 m), dẫn hướng 2,5 m. Màn dọc ngang hàng với màn ngang: lùi ×1,38 (35,9 m), FOV 54°, điểm ngắm dời 4,5 m về phía camera để người chơi nằm ở phần trên của vùng không bị HUD che. Tầm nhìn mặt đất (`followGroundSpan`, có test): ngang 1280×720 nửa bề rộng > 16,5 m, phía bắc > 15 m, phía nam > 8 m; dọc 390×844 nửa bề rộng > 8 m, bắc > 20 m, nam > 15 m. Vòng sinh 13–17 m nằm trong khung ở cả hai.
- **Đấu trường** (`hordeArena.ts`): bãi giấy 120 m (một lưới, `thuyMacFloorMaterial`, canvas 2048² / 1024² ở chất lượng thấp, lớp loang vẽ ở lưới 320² rồi phóng lên), vành loang mực quanh mép bãi vuông bo góc (nửa cạnh 22 m theo `plan.arena`), rặng trúc / tùng / đá Thái Hồ quanh mép gộp theo loại (3 draw, phía nam chỉ có đá thưa để không che người chơi). Trong lúc Biển Quái chạy, phòng `dien_vo_v2` và địa hình nền bị ẩn (hiện lại khi `dispose`). Mặt giấy + lưới dấu được biên dịch trước (`eng.warmObject`, trần chờ 8 s) rồi mới vào cảnh; `ActionStage` giữ trận tới khi `HordeLayer.ready`.
- **Nhận ra người chơi** (`hordeLayer.ts` + `render/crowd/crowdMarks.ts`): vòng mực cọ khô + vòng kim tuyến quay chậm dưới chân, vẽ TRÊN bầy (`depthTest: false`, một draw instanced cho mọi dấu); uniform `CROWD_FOCUS` trong `crowdMesh.ts` làm quái lính trong 3,4 m quanh người chơi ngả 45% về màu giấy. Không tốn gì theo từng con.
- **Vạch báo nổi trên bầy**: cùng lưới `CrowdMarks`. Vòng đỏ `HPL2_RED` + mặt loang theo tiến độ (mép loang ngả cam), chớp ≈ 2,5 Hz ở 18% cuối; vòng đỏ đứt khúc dưới chân con đang ra đòn. Chạy theo đồng hồ mô phỏng (đứng khi khựng đòn), tắt nốt bằng giây thật khi trận xong, tắt ngay ở tiến độ đang có khi con ra đòn chết, mờ dần khi chồng nhau (`1/√(1+n)`, sàn 0,35). Ở Biển Quái engine không vẽ vòng sát đất nữa (`hazard(..., noRing)`), chỉ còn một vạch báo. Đỏ/cam chỉ ở hai dấu này.
- Móc trong file dùng chung: `actionStage.ts` (chọn hồ sơ camera, tạo/giữ/huỷ `HordeLayer`, chuyển `tele`, bỏ `collide` của phòng cho trận bầy), `crowdMesh.ts` (`CROWD_FOCUS`). `pnpm shots horde --mode sim` đổi `--zoom` mặc định 1,5 → 1.

### Số đo H3 (`pnpm shots horde --mode sim --secs 8`, i5-12400F + RTX 3060 Ti, Vite dev, Thủy Mặc, camera ×1, dưới `perf.lock`)

| Renderer | Khung | Lính sống (nhỏ nhất / trần) | Draw (max) | Tam giác (max) | CPU tb / p95 (ms) | fps | CPU p95 bóp ×4 (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| webgpu | desktop 1280×720 | 147 / 150 | 26 | 0,56 M | 2,54 / 4,5 | 118 |  |
| webgpu | desktop 1280×720 | 297 / 300 | 28 | 1,01 M | 2,32 / 3,7 | 120 |  |
| webgpu | phone 390×844 | 147 / 150 | 26 | 0,24 M | 2,65 / 4,5 | 120 | 32,2 |
| webgl2 | desktop 1280×720 | 147 / 150 | 26 | 0,56 M | 1,83 / 2,6 | 121 |  |
| webgl2 | desktop 1280×720 | 300 / 300 | 28 | 1,01 M | 2,00 / 3,0 | 121 |  |
| webgl2 | phone 390×844 | 148 / 150 | 28 | 0,25 M | 2,92 / 5,1 | 121 | 44,1 |

- Cổng G1 đạt ở cả bốn dòng tính điểm; 0 lỗi console, không khung đen. Draw giảm 51 → 28 so với H2 vì phòng và địa hình nền ẩn đi; lớp H3 tự nó là 5 draw (mặt giấy, 3 loại vật cảnh, dấu), 47 nghìn tam giác.
- Dòng bóp CPU ×4 vẫn là số tham khảo và vẫn vượt 12 ms như H0/H2.
- Chế độ chơi tay mặc định (`pnpm shots idlestage --mode action --secs 30`, 1280×720): nhánh H3 WebGPU CPU tb 2,86 / p95 4,3 ms, draw p95 79 / max 109, 0,62 M; WebGL2 2,69 / 4,0 ms, draw 79 / 108. `main` (21067b2c) đo cùng lượt: WebGPU 2,93 / 4,2 ms, draw 80 / 108; WebGL2 2,71 / 3,7 ms, draw 79 / 108. Không đổi.

### Rủi ro H3

- **Chưa đo máy điện thoại thật** và chưa đo thời gian GPU (như H2). Mặt giấy 2048² là một texture 16 MB trên desktop.
- **Vạch báo thật hiếm khi thấy**: ở cấp cao tinh anh chết trước khi ra đòn; ảnh có vạch báo chụp ở `level=6` màn dọc WebGPU. Vạch báo trên WebGL2, vạch tắt lúc trận xong và vạch bị hủy khi con ra đòn chết chỉ kiểm bằng đọc code, chưa có ảnh.
- **Hàng đợi biên dịch kẹt quá 8 s** (tab nền): trận chạy trên sân cũ tới khi lượt biên dịch xong rồi mới đổi nền.
- **Ẩn địa hình nền** dựa vào việc camera bầy không bao giờ thấy quá mặt giấy 120 m; camera tự do của Diễn Võ nhìn ngang sẽ thấy mép giấy.
- **Bật/tắt Biển Quái trong Diễn Võ Trường** (dựng lại lớp khi đổi bãi hay mức chất lượng) chưa chạy thử bằng tay.
- Vật cảnh không có va chạm: bãi chặn bằng `plan.arena` của mô phỏng, không bằng collider.

### Ghi chú cho H4/H5/H6

- **H4**: VFX vùng nên vẽ dưới `renderOrder` 4 hoặc chấp nhận dấu đè lên; `CROWD_FOCUS` là uniform dùng chung, đừng ghi từ nơi khác.
- **H5 (server)**: H3 chỉ là hình, không đổi mô phỏng, giao thức hay phần thưởng. `plan.arena` (tâm + nửa cạnh) là nguồn duy nhất cho kích thước bãi; server đổi nửa cạnh thì bãi vẽ theo.
- **H6**: dấu người chơi mờ còn 35% khi người chơi chết; hit-stop làm vạch báo đứng theo (đúng với đòn thật).

## H6 (03/12): HUD Biển Quái + nhịp sướng tay

Chỉ chạy khi kế hoạch là Biển Quái (`?play=horde` hoặc núm Biển Quái ở Diễn Võ). Chế độ chơi tay mặc định không tải lớp nhịp và sợi kim tuyến (`hordeFeel.ts`, `hordeFeelFx.ts`, `critThreads.ts` nạp lười); phần HUD (`HordeHud.tsx`, `horde.css`, `hordeStore.ts`, vài KB) nằm trong bundle chung nhưng chỉ dựng khi `hordeStore` báo `live`, và markup HUD chơi tay giữ nguyên (test `apps/client/src/ui/idle/action/horde.test.tsx`). Trận Biển Quái kế tiếp dùng lại lớp đã nạp (`HordeFeelFx.reset`). Mọi thứ ở đây là trình bày ở máy mình: không đổi mô phỏng, không gửi gì lên server.

| File | Vai trò |
| --- | --- |
| `apps/client/src/game/action/hordeFeel.ts` | `HordeFeel` (thuần, có test): đọc `sim.events` mỗi bước + cue mỗi khung; gộp loạt hạ, trần tiếng, khựng hình, nảy camera, chuỗi Trảm, thủy triều/tinh anh cho HUD. Mọi tác động ra ngoài đi qua `FeelHooks` |
| `apps/client/src/game/action/hordeFeelFx.ts` | nối engine: `sfx()`, `model.attack()` (động tác vung), `CritThreads`, cờ giảm chuyển động. `ActionStage.setFeel` nạp lười |
| `apps/client/src/game/action/hordeStore.ts` | kho HUD hai kênh: `snap` (thủy triều + tinh anh, đã lượng tử, chỉ báo khi khác) và `tram` (chuỗi Trảm) |
| `apps/client/src/render/crowd/critThreads.ts` | sợi kim tuyến chí mạng: một draw call cho bể 32 sợi, ẩn hẳn khi không có sợi sống, biên dịch trước lúc nạp |
| `apps/client/src/ui/idle/action/HordeHud.tsx`, `apps/client/src/ui/idle/action/horde.css` | `HordeTop` (máu, "Hạ n · Còn m", dải thủy triều ba pha, thanh máu gộp của tinh anh) và `HordeTram` ("Trảm ×N") |
| `apps/client/src/game/action/actionStage.ts`, `apps/client/src/game/action/liveSource.ts`, `apps/client/src/ui/idle/action/ActionHud.tsx` | móc thêm: `feel`, `LiveSource.hold(sec)`, ảnh chụp HUD tối đa 8 lần/giây ở Biển Quái, `data-horde` + `HordeTop`/`HordeTram` khi `hordeStore.snap().live` |

Luật của lớp nhịp (hằng số ở `FEEL`):

- **Loạt hạ**: mọi cú hạ trong 0,09 s gộp thành một loạt. Mỗi loạt một tiếng nhiều lớp (`hit`; từ 6 con thêm `slash`; từ 18 con thêm `impact`), âm lượng theo log của cỡ loạt, cao độ hạ dần khi loạt lớn. Không có tiếng theo từng con.
- **Trần tiếng**: thùng 5 lượt, nạp 12 lượt/giây cho mọi tiếng của lớp nhịp (loạt hạ + kiếm bay); hết lượt thì cắt lớp nhẹ trước. Tiếng kiếm bay (`sword`, cao độ 1,18–1,40) giãn 0,12 s.
- **Khựng hình**: theo số quái hạ trong MỘT bước mô phỏng: 10 con 30 ms, 20 con 50 ms, 36 con 75 ms; cách nhau ít nhất 0,45 s; `LiveSource.hold` lấy lớn nhất với lần khựng đang chạy (không cộng) và kẹp 120 ms. Tệ nhất 17% thời gian (test kiểm).
- **Nảy camera**: lúc tung tuyệt chiêu (0,7) và một lần khi tuyệt chiêu quét trúng từ 8 con (1,5), qua `FollowCam.punch` sẵn có.
- **Trảm ×N**: cộng dồn theo loạt, tắt sau 3 s không hạ; loạt từ 4 con thì chữ nảy; số ngả kim ở 50 và 150.
- **Chí mạng**: tối đa 3 sợi kim tuyến mỗi bước, đời 0,26 s, dọc hướng đòn. Vàng kim + ngà, không đỏ/cam.
- **Vung**: mỗi phát kiếm bay gọi clip đánh thường của model, giãn 0,3 s; model đang diễn chiêu thì tự bỏ qua.
- **Giảm chuyển động** (`data-reduce-motion` hoặc hệ điều hành): bỏ khựng hình, nảy camera, chữ nảy và chuyển tiếp của dải thủy triều; tiếng, chuỗi Trảm và sợi kim tuyến vẫn có.

HUD:

- Dải trên (sau H6b, xem mục "H6b" bên dưới): khung ngang là MỘT hàng tên | máu | "Hạ n · Còn m" rồi dải thủy triều, cao khoảng 50 px, rộng 480 px; khung dọc giữ ba hàng (khoảng 84 px) trải gần hết bề ngang; có tinh anh thì thêm 16 px. "Trảm ×N" ở lề phải: màn từ 1180 px đứng ngang hàng dải trên, hẹp hơn thì nằm dưới dải.
- Dải thủy triều: mỗi pha một đoạn, pha hiện tại dâng theo tiến độ, hạt thoi là mốc tinh anh tới (sáng kim khi đã qua); nhãn `Triều dâng` / `Triều rút` / `Tinh anh tới` / `Ải Chủ tới`. Trận Ải Chủ (không có thủy triều) không vẽ dải này.
- Số "Trảm" ghi thẳng vào DOM qua `hordeStore.subscribeTram`, không qua React. Phần còn lại vẽ bằng React nhưng ảnh chụp đã lượng tử: `HordeTop` tự nghe kho (gốc `ActionHud` chỉ nghe cờ `live`); đo 455 lần vẽ lại trong 87 s (khoảng 5 lần/giây, trong khi khung chạy 60–120 fps).
- Chuỗi hiển thị: `idle.horde.*` trong `packages/content/data/i18n/vi.ui.json`. CSS chỉ dùng token `--u-tm-*`.

Dev: `__action.feel()` trả số loạt, số lần và tổng giây khựng, số tiếng đã phát / bị trần cắt, số sợi kim tuyến.

### Số đo H6 (i5-12400F + RTX 3060 Ti, Vite dev, Thủy Mặc, giữ `perf.lock`)

`pnpm shots horde --mode sim` (như H2: Diễn Võ, tự lái + bất tử, `?hordeFill`), H6 và `origin/main` (60d66f54) đo cùng buổi; ba pha chạy song song trên cùng máy nên số tuyệt đối cao hơn bảng H2:

| Renderer | Khung | Lính | H6 draw (max) | H6 tam giác | H6 CPU tb / p95 (ms) | main CPU tb / p95 (ms) | H6 p95 bóp ×4 | main p95 bóp ×4 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| webgpu | desktop 1280×720 | 150 | 51 | 0,69 M | 2,79 / 4,1 | 3,30 / 5,6 |  |  |
| webgpu | desktop 1280×720 | 300 | 51 | 1,10 M | 3,32 / 5,0 | 4,02 / 7,6 |  |  |
| webgpu | phone 390×844 | 150 | 50 | 0,34 M | 4,70 / 7,4 | 4,34 / 7,8 | 181,3 | 166,8 |
| webgl2 | desktop 1280×720 | 150 | 49 | 0,65 M | 3,02 / 4,3 | 3,06 / 4,6 |  |  |
| webgl2 | desktop 1280×720 | 300 | 51 | 1,10 M | 3,51 / 5,6 | 3,10 / 5,0 |  |  |
| webgl2 | phone 390×844 | 150 | 49 | 0,34 M | 3,96 / 6,7 | 4,30 / 7,5 | 86,5 | 229,6 |

- Cổng: desktop 300 con dưới 150 draw và CPU p95 dưới 8 ms đạt trên cả hai renderer; phone preset 150 con dưới 12 ms đạt. 0 lỗi console, không khung đen, backend thật khớp ở cả sáu dòng.
- Chênh lệch H6 so với main nằm trong nhiễu của buổi đo (dấu đổi chiều giữa các dòng). Lớp nhịp không đo riêng: mỗi khung chỉ là vài bộ đếm + một vòng qua tối đa 32 sợi.
- Dòng bóp CPU ×4 dao động rất mạnh trong buổi đo này (86–230 ms ở cả hai nhánh, H2 đo 31–52 ms); không dùng để so sánh.
- Sợi kim tuyến thêm 1 draw call chỉ trong lúc có sợi sống (vật liệu `forceSinglePass`; suy từ mã, không tách được trong số draw max của bảng).
- Đo lại sau khi sửa theo `perf-auditor` (desktop 300 con, máy rảnh hơn): WebGPU 51 draw, CPU 2,33 / 3,3 ms; WebGL2 51 draw, CPU 2,28 / 3,3 ms; 0 lỗi console.

Trận Biển Quái trong vỏ game thật (`pnpm shots idlestage --query "play=horde&style=thuymac"`, tự lái, khoảng 87 s mỗi lượt, 0 lỗi console ở cả ba):

| Renderer | Khung | CPU tb / p95 (ms) | Draw p95 / max | Tam giác max | HUD vẽ lại (React) |
| --- | --- | --- | --- | --- | --- |
| webgpu | 1280×720 | 2,50 / 3,6 | 70 / 83 | 1,07 M | 455 |
| webgpu | 390×844 cảm ứng | 2,57 / 3,8 | 68 / 78 | 0,63 M | 427 |
| webgl2 | 1280×720 (79 s) | 2,72 / 3,8 | 70 / 82 | 1,06 M | 394 |

Lớp nhịp trong lượt WebGPU 1280×720: 165 loạt (lớn nhất 40 con), 296 tiếng (3,4 tiếng/giây, 0 bị trần cắt), 9 lần khựng tổng 0,585 s (0,7% thời gian), 114 phát vung, 71 sợi chí mạng.

Chế độ chơi tay mặc định (`pnpm shots idlestage --mode action --query style=thuymac`, 1280×720, 40 s, cùng buổi):

| Renderer | Nhánh | CPU tb / p95 (ms) | Draw p95 / max | Tam giác max | Texture | Lỗi console |
| --- | --- | --- | --- | --- | --- | --- |
| webgpu | H6 | 2,91 / 4,5 | 78 / 116 | 0,659 M | 75 | 0 |
| webgpu | main | 3,01 / 4,6 | 78 / 115 | 0,658 M | 75 | 0 |
| webgl2 | H6 | 3,07 / 4,5 | 78 / 116 | 0,658 M | 74 | 0 |
| webgl2 | main | 3,68 / 6,1 | 78 / 115 | 0,658 M | 74 | 0 |

Không đổi (chênh 1 draw ở max là diễn biến trận; cùng số texture, mã Biển Quái không được nạp).

### Rủi ro H6

- **Chưa nghe bằng tai.** Mọi lượt chạy đều tắt tiếng; mật độ và trần tiếng kiểm bằng số đếm và test, còn độ hay của lớp tiếng (cao độ, âm lượng tương đối) chưa ai nghe.
- **Chưa xem chuyển động thật.** Chữ nảy, khựng hình và sợi kim tuyến chỉ xem qua ảnh tĩnh; cảm giác nhịp cần người chơi thử.
- **Động tác vung** dùng clip đánh thường của model; chưa có clip "phóng kiếm" riêng.
- **Số chí mạng của quái lính** (H2) và "Trảm" có thể chồng nhau ở lề phải khi bầy dồn về phía đó; tấm giấy mờ sau chữ giữ cho chữ đọc được.
- **Chưa đo điện thoại thật**, như H0–H2.
- **Thanh máu tinh anh** là tổng của đợt tinh anh đang sống; quái triệu tập của Ải Chủ không tính.

### H5 cần biết (từ H6)

- Lớp nhịp và HUD không đọc gì từ server. Khi trận Biển Quái có token (`note.server`), dòng "Chơi thử" tự tắt như HUD chơi tay; dải kết quả / thưởng dùng chung phần cũ của `ActionHud`.
- Khựng hình làm trận thật dài hơn giờ mô phỏng tối đa 17% (đo 0,7%). Server kiểm thời lượng TỐI THIỂU bằng đồng hồ của mình nên khựng hình chỉ làm trận dài thêm, không ngắn đi.
- `ActionStage.publish` ở Biển Quái báo `kills` cho HUD tối đa 8 lần/giây; số gửi `idle.action.finish` phải lấy từ `sim.summary`, không lấy từ `actionStore`.

### H6b (03/12): bố cục HUD Biển Quái trong vỏ game

Sửa bốn điều thấy ở ảnh H6/H3 chụp trong vỏ game thật (`pnpm shots idlestage --mode action --query "play=horde&style=thuymac"`, 1280×720 và 390×844 cảm ứng). Chỉ CSS trong `apps/client/src/ui/idle/action/horde.css` + một thuộc tính ở `apps/client/src/ui/idle/action/ActionHud.tsx`: gốc HUD mang `data-run="live"` khi trận Biển Quái đang chạy (mất khi trận xong; trận chơi tay thường không có, test `apps/client/src/ui/idle/action/horde.test.tsx`). Mọi luật đều nằm dưới `[data-horde='1']` / `[data-run='live']` nên HUD chơi tay mặc định không đổi.

- **Cụm điều khiển màn chạm**: công tắc Tự động xuống cùng hàng với nút chiêu (trước là một tầng riêng phía trên), nút chiêu 46 px, tuyệt chiêu 56 px, cần ảo 112 px (bằng hành trình `JOY_RADIUS`). Trận đang chạy thì cả cụm neo sát dock (`--idle-dock-h` + 10 px). Ở 390×844 cụm chiếm khoảng y 660–760 (trước là 480–770).
- **Vỏ trang chủ lúc trận đang chạy**: thanh Khoáng (`.tm-bw-ore`) cất đi ở mọi cỡ màn, dock về 82 px; màn hẹp (≤ 700 px) hoặc thấp (≤ 520 px) cất thêm hàng nút Chọn Ải / Tự Đẩy Tầng / Nhật Khóa / Mốc Thưởng (`.hh-side`, giữ lại nếu panel Nhật Khóa đang mở). Màn rộng giữ cột nút ở góc phải trên. Trận xong là hiện lại, cụm điều khiển lùi về chỗ cũ.
- **Số chí mạng**: số kim 50 px (`.dmg.crit`, `hordeView.ts` sinh cho quái lính) rơi ngay trên người chơi và tranh chỗ với "Trảm ×N", nên ẩn ở Biển Quái (`display: none`); chí mạng vẫn có sợi kim tuyến, tổng kết là "Trảm ×N". Số thường của tinh anh / Ải Chủ nhỏ lại (20 px, đòn nặng 26 px). (H4 đã bỏ lệnh sinh số chí mạng của quái lính ở `hordeView.ts` và đổi dòng ẩn thành cỡ 30 px: chí mạng lên tinh anh / Ải Chủ hiện số trở lại.)
- **Dải trên khung ngang**: một hàng tên | máu | "Hạ n · Còn m" + dải thủy triều, khoảng 50 px (trước khoảng 72 px + dòng chơi thử), nền giấy 88%. Dòng "Chơi thử, chưa nhận thưởng" thành thẻ giấy nhỏ treo dưới mép trái dải (cả hai khung). "Trảm ×N" ở màn ≥ 1180 px đứng ngang hàng dải trên, giữa dải và cột nút.

Kiểm khựng khung WebGL2 màn dọc (`pnpm shots horde --mode sim --renderers webgl2 --views phone --sizes 150 --secs 8`, ba lượt): không bóp CPU thì CPU `Game.frame()` tb 2,4–3,1 ms, p95 4,0–5,7 ms, khung dài nhất 7,4 / 11,3 / 22,1 ms (một khung trong khoảng 940, không lặp lại), 115–119 fps. Con số khoảng 50 ms trong bảng dev của tờ ảnh phone khớp với lượt bóp CPU ×4 (p95 35–43 ms, 25–31 fps): kịch bản chụp ảnh ngay sau lượt đó. Không thấy khựng lặp lại nên không sửa gì (chưa tách riêng nguyên nhân của khung 22,1 ms đơn lẻ).

Chưa kiểm: điện thoại thật, màn chạm nằm ngang (844×390, chỉ suy từ CSS), cửa sổ 701–1179 px, lúc trận xong (nút trang chủ hiện lại) chỉ có test markup chứ chưa có ảnh. Nhãn tên tinh anh (chữ thư pháp lớn) vẫn có thể đè lên người chơi: thuộc lớp nhãn của engine, ngoài phạm vi H6b.

## H4 (03/12): bộ chiêu vùng cho bầy + VFX đúng hình

Ở Biển Quái, chiêu của người chơi không còn dùng hình `reach` của chế độ chơi tay (một mục tiêu / vòng tròn quanh mục tiêu, trần × 8) mà dùng **hình hỏi vùng riêng cho bầy**, khai bằng dữ liệu. Chỉ áp dụng khi kế hoạch có `horde.kit` (trận Cày Tầng của `?play=horde`); chế độ chơi tay mặc định, `simulateBattle`, server và trận Ải Chủ của Biển Quái không đổi.

### Dữ liệu và luật

- `packages/content/data/idle/hordeKit.json` (`HORDE_KITS` trong `packages/content/src/idle.ts`): mỗi hướng tu một bảng `{ skill, shape }`. `hordePlan()` gắn bảng của hướng tu vào `plan.horde.kit` (kế hoạch thuần JSON; H5 dựng ở server thì chỉ cần dựng cùng bảng).
- Năm loại hình (`HordeShape` ở `packages/shared/src/action/horde/types.ts`, mọi số bị kẹp bởi `clampHordeShape`; mục hỏng hoặc trùng chiêu bị bỏ qua, chiêu đó về lại hình chơi tay):

| Hình | Vùng trúng (đúng bằng hình VFX) | Nhịp |
| --- | --- | --- |
| `fan` | quạt góc `arc`, tầm `range` trước mặt | một nhịp, đủ `power`, đánh bật `knock` |
| `rain` | vòng tròn bán kính `radius`, tâm chốt lúc ra chiêu (trong tầm `range`) | `ticks` nhịp cách nhau `every` giây, mỗi nhịp `power × mul` |
| `orbit` | vành `[radius − width, radius + width]` bám người chơi, `swords` thanh kiếm xoay `spin` rad/s | `dur` giây, quét mỗi `every` giây, `power × mul`; tinh anh / Ải Chủ chỉ ăn mỗi `entEvery` nhịp |
| `line` | dải dài `len`, nửa rộng `half`, `waves` lưỡi bay nối nhau cách `gap` giây với tốc độ `speed` | mỗi lưỡi trúng mỗi con một lần, `power × mul`, xuyên hết |
| `drop` | vòng tròn bán kính `radius` tại điểm ngắm (trong tầm `range`) | một nhịp, đủ `power` |

- `cap` = số quái lính tối đa mỗi nhịp, lấy **gần tâm trước** (xác định). Tinh anh / Ải Chủ trong hình không tính vào `cap`: nhịp đầu đi NGUYÊN đường chiêu của `ActionSim` (`strikeEnt`: ấn, choáng, tiêu ấn, chí mạng), các nhịp sau chỉ là sát thương `power × mul`.
- **Ngắm:** chiêu trong bộ chiêu ngắm vào chỗ ĐÔNG NHẤT trong tầm (`MinionField.dense`: tổng số con CÒN SỐNG theo khối ô lưới, lấy trọng tâm), trừ khi chỗ đông nhất dưới 4 con mà có tinh anh / Ải Chủ trong tầm thì ngắm thực thể như cũ.
- Vùng kéo dài (`rain`, `orbit`, từng lưỡi của `line`) chạy trong 12 ô vùng cấp sẵn (`SEA_ZONES`); hết ô thì chiêu vẫn đánh nhịp đầu rồi thôi. Không cấp phát theo số quái.
- `SEA_TARGET_MUL` 8 → 12 (chiêu NGOÀI bộ chiêu vẫn quét lính theo trần mục tiêu × 12); tầm kiếm bay 9,5 → 10 m.

Bộ chiêu hiện có:

| Hướng tu | Chiêu | Hình |
| --- | --- | --- |
| Kiếm tu | Hoành Kiếm Phá Mạch | `fan` 140°, tầm 8 m, trần 40 |
| | Thiên Kiếm Vũ | `rain` r 6 m, 4 nhịp × 0,3 s, × 0,5, trần 32/nhịp |
| | Phi Kiếm Truy Hồn | `orbit` 7 kiếm r 4 m ± 0,9, 6 s, nhịp 0,2 s, × 0,3, trần 14/nhịp |
| | Kiếm Khí Trảm | `line` 3 lưỡi, dài 16 m, rộng 3 m, × 0,45, trần 32/lưỡi |
| | Vạn Kiếm Quy Tông | `drop` r 20 m, trần 300 |
| Lâm Thồn | Hô Phong Hoán Vũ | `rain` r 6 m, 8 nhịp × 0,5 s, × 1, trần 20/nhịp |
| | Ngưng Thần Ấn | `drop` r 5 m, trần 40 |
| | Mai Hoa Phong Ấn | `orbit` 6 kiếm r 3,5 m ± 0,9, 5 s, × 0,35, trần 12/nhịp |
| | Kiếm Khí Trảm | như Kiếm tu |
| | Cổ Chỉ Trấn Thế | `drop` r 18 m, trần 300 |

Đòn thường vẫn là kiếm bay tự bắn (tầm 10 m, xuyên 3).

### Sự kiện `HEV_FX` (H6 đọc được)

Thêm MỘT loại sự kiện vào `HordeEvents` (các loại cũ không đổi hình): `kind = HEV_FX (7)`, `type` = chỉ số mục trong `spec.kit` (`sim.kitShape(type)` trả hình đã kẹp), `flags` = pha, `slot` = ô vùng (−1 = hình một nhịp), (x, z) = tâm / gốc ĐÚNG của lần hỏi vùng, (dx, dz) = hướng.

- `HFX_CAST (0)`: vừa ra chiêu, `v` = giây tới nhịp đầu.
- `HFX_HIT (1)`: một nhịp trúng, `v` = thứ tự nhịp / lưỡi. `orbit`: (dx, dz) = hướng thanh kiếm số 0.
- `HFX_END (2)`: vùng kéo dài kết thúc. Người chơi gục hoặc trận kết thúc thì KHÔNG có `HFX_END` (mô phỏng dừng ngay trong bước đó): lớp vẽ tự dọn khi `sim.ended`.

Cú trúng từng con vẫn là `HEV_HIT` như H1 (H6 đếm "Trảm ×N" từ đó).

### VFX (`apps/client/src/render/crowd/aoeFx.ts`, `apps/client/src/game/action/hordeFx.ts`)

- **Hai draw call cho mọi chiêu vùng**: `AoeDecals` (vết sát đất, tối đa 24, mỗi vết một tấm lưới 8 × 8 ô) và `AoeBlades` (lưỡi kiếm / lưỡi trăng luôn quay mặt về camera quanh trục của nó, tối đa 128). Cấp bộ đệm một lần, biên dịch trước cùng bầy (`eng.warmObject`), không cấp phát mỗi khung. `HordeFx` là lớp thuần (không import Three.js), ghi vào hai "bồn" nên test được không cần GPU.
- **Thấy gì trúng nấy**: vết vẽ đúng hình hỏi vùng theo mét thế giới (tròn, quạt, vành, dải) với tâm / hướng lấy từ chính sự kiện `HEV_FX`; `apps/client/src/game/action/hordeFx.test.ts` so hình ghi ra bồn với hình của mô phỏng, `packages/shared/src/action/horde/kit.test.ts` so tập quái trúng với hình.
- **Ba pha**: báo trước (nét mực mép có chỉ vàng chạy giữa hiện dần từ gốc ra, mực loang nhạt bên trong; từ lúc ra chiêu tới nhịp đầu) → trúng (sóng vàng quét từ gốc ra mép, mực tóe sau sóng; mưa kiếm rơi cắm đúng lúc mỗi nhịp, cự kiếm cắm đúng lúc trúng, lưỡi trăng bay đúng tốc độ mô phỏng, rung camera theo cỡ vùng) → tan bằng nhiễu (mực rã từng mảng, mép rã ánh vàng).
- **Lưỡi trăng của `line`** vẽ bằng chính `AoeBlades` (`BLADE_CRESCENT`), KHÔNG gọi Long Uyên: H4 không sửa file nào trong `render/weapons/longUyen/`, `render/vfx/kiemFx.ts`, `render/vfx/vanKiemFx.ts`, `render/vfx/longUyenCast.ts`, `game/fx/longUyenFx.ts`.
- **Màu**: chỉ mực `THUYMAC.ink` + vàng `THUYMAC.gold` (không đỏ / cam: hai màu đó dành cho vạch báo của địch). Vàng không vượt 1.0 nên không kích bloom. Vùng càng lớn mực nền càng nhạt (`washFor`): cự kiếm r 20 m không che sân. Vết nằm DƯỚI bầy quái (renderOrder −4, không vào mặt nạ VFX), lưỡi kiếm trên bầy, dấu người chơi / vạch báo của H3 (renderOrder 4) đè lên trên.
- **Bám mặt sân**: sân không phẳng (dốc khoảng 3 cm/m), tấm phẳng cỡ lớn sẽ chìm một nửa dưới đất. `HordeFx.put` lấy 9 mẫu `groundAt` (tâm, bốn cạnh, bốn góc) rồi uốn tấm theo mặt bậc hai (`AoeDecals.fit`); vết đứng yên chỉ lấy mẫu một lần, vết bám người chơi lấy lại khi dời quá 0,35 m. Vết nằm trên mặt đất 0,12 m (+ 0,4 cm mỗi mét bán kính), tức trên bóng bầy (0,04 m) và mặt giấy H3 (0,06 m). Kiếm mưa, cự kiếm và lưỡi trăng lấy độ cao tại chỗ của chúng.
- **Nhiễu tính theo tọa độ từ tâm vết**, không theo tọa độ thế giới: sân ở quanh (1300, 985), hash `sin()` trên số lớn mất độ chính xác float32 thành ô bàn cờ. Bình phương viết bằng phép nhân (`pow(x, 2)` với x âm ra NaN ở WGSL/GLSL).
- Khi `HordeView` đã dựng xong, các chiêu trong bộ chiêu được ghi vào `claimedSkillFx` (`apps/client/src/game/fx/fxClaim.ts`): VFX timeline / Long Uyên mặc định của CHÍNH người chơi cho các chiêu đó bị bỏ (hình cũ vẽ theo mục tiêu đơn, không khớp vùng trúng). Hệ quả: tiếng ra chiêu / trúng gắn trong timeline cũ cũng không phát; tiếng hiện có là tiếng loạt hạ của H6.
- Lâm Thồn dùng chung hình kiếm với Kiếm tu (chưa có hình riêng cho ấn / chỉ).
- **Số sát thương**: `HordeView` không còn sinh số cho chí mạng lên quái lính (đã có sợi kim tuyến H6 và "Trảm ×N"); số của tinh anh / Ải Chủ giữ nguyên, kể cả chí mạng (`apps/client/src/ui/idle/action/horde.css`: dòng ẩn `.dmg.crit` đổi thành cỡ 30 px).

### Số đo H4

Mô phỏng (`pnpm --filter @dtl/shared exec vitest run src/action/horde/bench.test.ts`, i5-12400F, sân luôn đầy, 5 tinh anh, bộ chiêu đủ năm hình hồi ngắn nên mưa kiếm, quỹ đạo và lưỡi trăng gần như luôn chạy cùng lúc, cự kiếm r 20 m mỗi 4 giây):

| Lính sống | ms/bước trung bình | p95 | Ghi chú |
| --- | --- | --- | --- |
| 300, không bộ chiêu (như H1) | 0,16–0,22 | 0,22–0,39 | cùng khoảng với bảng H1 |
| 300 + bộ chiêu vùng (trung bình 1,9 ô vùng chạy cùng lúc) | 0,14–0,16 | 0,20–0,24 | ngưỡng test: trung bình < 2 ms |

Trận thật (`pnpm shots horde --mode skills --secs 20`, i5-12400F + RTX 3060 Ti, Vite dev, Thủy Mặc, camera Biển Quái của H3 ×1, cấp 30, tự lái + bất tử, sân luôn đầy, bấm lần lượt cả năm ô chiêu; dưới `perf.lock`; đo SAU khi gộp H3 + H6). CPU = `Game.frame()` trung bình / p95 ms; các cột "lúc …" chỉ tính những khung có VFX của hình đó đang vẽ; cột "không chiêu" là đối chứng trong cùng lượt.

| Renderer | Khung | Hướng tu | Lính | Draw (max) | Tam giác (max) | Mọi khung | Không chiêu | Lúc cự kiếm (`drop`) | Lúc mưa kiếm (`rain`) | Lúc kiếm xoay | Lúc lưỡi trăng | Lúc quạt | Vết / kiếm (max) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| webgpu | desktop 1280×720 | Kiếm tu | 300 | 24 | 1,56 M | 2,87 / 4,3 | 2,28 / 3,4 | 2,81 / 4,6 | 2,77 / 4,1 | 3,01 / 4,4 | 3,06 / 4,5 | 3,16 / 4,6 | 3 / 42 |
| webgpu | desktop 1280×720 | Lâm Thồn | 300 | 21 | 1,72 M | 2,90 / 4,1 | 2,44 / 3,5 | 3,00 / 4,3 | 3,24 / 4,2 | 3,05 / 4,1 | 3,09 / 4,1 |  | 3 / 33 |
| webgpu | phone 390×844 | Kiếm tu | 150 | 24 | 0,30 M | 4,76 / 7,8 | 3,35 / 5,5 | 5,00 / 8,8 | 4,81 / 7,9 | 4,99 / 8,0 | 5,43 / 8,5 | 4,93 / 7,9 | 3 / 28 |
| webgpu | phone 390×844 | Lâm Thồn | 150 | 20 | 0,29 M | 4,90 / 7,8 | 3,90 / 6,1 | 4,78 / 7,6 | 5,38 / 8,3 | 5,31 / 8,7 | 5,46 / 8,5 |  | 3 / 23 |
| webgl2 | desktop 1280×720 | Kiếm tu | 300 | 24 | 1,56 M | 3,40 / 5,1 | 2,49 / 3,4 | 3,70 / 5,9 | 3,54 / 5,4 | 3,56 / 5,3 | 3,84 / 5,8 | 3,15 / 4,4 | 3 / 43 |
| webgl2 | desktop 1280×720 | Lâm Thồn | 300 | 21 | 1,72 M | 3,71 / 6,3 | 3,12 / 5,2 | 4,12 / 7,4 | 4,21 / 7,7 | 3,78 / 6,2 | 3,86 / 6,7 |  | 3 / 33 |
| webgl2 | phone 390×844 | Kiếm tu | 150 | 23 | 0,30 M | 4,71 / 7,3 | 3,67 / 6,6 | 4,82 / 7,1 | 4,47 / 6,5 | 4,93 / 7,5 | 5,33 / 8,1 | 4,94 / 6,7 | 3 / 25 |
| webgl2 | phone 390×844 | Lâm Thồn | 150 | 21 | 0,29 M | 3,54 / 5,7 | 2,55 / 4,8 | 3,29 / 5,5 | 3,72 / 5,7 | 3,85 / 5,8 | 4,10 / 6,2 |  | 3 / 23 |

- Cổng G1 đạt ở cả tám dòng, kể cả riêng các khung có cự kiếm và mưa kiếm (desktop 300 con < 150 draw, CPU p95 < 8 ms; phone 150 con p95 < 12 ms). 0 lỗi console, không khung đen, backend thật khớp. VFX chiêu vùng thêm đúng 2 draw; lớp vẽ bầy (`HordeView.update` + đọc sự kiện + `HordeFx`) 0,05–0,12 ms mỗi khung.
- Máy đo có tải ngoài (các phiên khác chạy cùng lúc): cùng một cảnh, giữa các lượt chạy CPU trung bình dao động 2,6–5,0 ms. Hai lượt đầy đủ trước khi gộp H3/H6 mỗi lượt có một dòng chạm ngưỡng (WebGL2 desktop Kiếm tu p95 8,0 ms; WebGL2 phone Kiếm tu p95 12,8 ms) trong khi cột đối chứng cùng lượt cũng cao lên tương ứng; lượt ghi ở bảng trên đạt hết. Chênh giữa cột có chiêu và cột "không chiêu" ở mức 0,3–2,1 ms.
- **Tam giác 1,56–1,72 triệu** ở desktop: cao hơn H3 (1,01 triệu) vì bộ chiêu hạ hàng chục con mỗi nhịp, xác đang tan cộng dồn với bầy luôn được bơm đầy trong lúc đo (khoảng 200–255 xác cùng lúc). Vẫn trong ngân sách 1–2 triệu nhưng sát trần hơn, và KHÔNG bị chặn bằng cấu trúc: mỗi loại quái có bể riêng `trần sống + 96` ô nên với hai loại quái trần cứng là 792 bản thể, không phải 396. Kịch bản đo giờ chặn 2 triệu (desktop) / 0,5 triệu (preset thấp). Trước khi H5 tăng mật độ nên gộp trần xác cho mọi loại (bỏ xác cũ nhất khi tổng vượt 96).
- Chế độ chơi tay mặc định sau H4 (`pnpm shots idlestage --mode action --secs 30`, 1280×720, nhánh đã gộp `main`): WebGPU CPU tb 2,02 / p95 2,8 ms, draw p95 79 / max 100, 0,63 M tam giác; WebGL2 1,98 / 2,7 ms, draw 79 / 100; 0 lỗi console. `main` do H3/H6 đo trước đó trong ngày: 2,93–3,01 / 4,2–4,6 ms, draw p95 78–80 / max 108–115, 0,62–0,66 M (không đo lại `main` trong cùng lượt; máy lúc đó nhiều tải hơn). Số đếm không đổi; chế độ chơi tay không tải `hordeFx.ts` / `aoeFx.ts` (nạp lười cùng `hordeView.ts`).

### Rủi ro H4

- **Cân bằng**: bộ chiêu vùng diệt nhanh hơn lịch thủy triều. Ở build tham chiếu, số lính sống cao nhất trong trận tự lái tụt từ 254–282 (H1) xuống khoảng 106–126; bầy không còn "biển" nếu H5 không tăng máu lính / mật độ thủy triều. Công cụ đo phải nhân lịch thủy triều × 12 (`FILL_MUL` trong `liveSource.ts`, chỉ khi có `?hordeFill=`) mới giữ được sân đầy.
- **Chưa xem chuyển động thật**: ba pha chỉ xem qua ảnh dừng hình (sáu mốc mỗi chiêu, trận chạy chậm ×0,2); nhịp và độ "đã" cần người chơi thử. Chưa đo điện thoại thật, chưa đo thời gian GPU (như H2/H3).
- **Camera 26 m của H3**: nét mép và chỉ vàng của vết nhỏ (quỹ đạo, quạt) mảnh ở khung 1280×720; đọc được nhưng không nổi bằng lúc thiết kế ở camera gần.
- **Mặt uốn bậc hai** không bám hết gợn nhỏ của sân: vết r 20 m có thể chìm vài cm ở chỗ sân gồ ghề (đã bù 8 cm ở tâm). Vết không cắt theo vật cảnh.
- **Rung camera**: `HordeFx` gọi `eng.shake.kick` lúc trúng, H6 gọi `FollowCam.punch` lúc tung và trúng tuyệt chiêu; hai thứ cộng lại ở tuyệt chiêu. Chưa kiểm cờ giảm chuyển động với cú rung của H4.
- **Tiếng**: chiêu trong bộ chiêu mất tiếng ra chiêu của timeline cũ; cần tiếng theo `HEV_FX` (lớp nhịp H6 chưa đọc loại sự kiện này).
- **Ô vùng** (`SEA_ZONES` = 12): build hồi chiêu cực ngắn có thể dùng hết; chiêu khi đó chỉ đánh nhịp đầu (`line`: một nhịp tức thì trên cả dải).
- **Một khung lẻ 40–125 ms ở mỗi dòng đo**, luôn rơi vào lúc có chiêu `orbit` / `line` (cột không chiêu chỉ 4–13 ms). Không ảnh hưởng p95; CHƯA truy nguyên nhân (nghi lần biên dịch đầu của biến thể mặt nạ VFX cho lưỡi kiếm, hoặc lần ra chiêu đầu ở nơi khác).
- **Chưa đo thời gian GPU của vết**: mỗi vết là một ô vuông ±R với bốn lần nhiễu mỗi điểm ảnh, kể cả điểm trong suốt; vết r 20 m gần kín màn hình trong 1,5–2 s, vết `line` là ô 16 × 16 m cho một dải rộng 3 m. Trên RTX 3060 Ti không thấy gì; cần một lượt đo trên GPU tích hợp trước cổng G3 (hướng giảm: ô chữ nhật khít dải, bỏ bớt tầng nhiễu ở preset thấp).
- **Cột đo theo chiêu không tách riêng chi phí VFX**: lượt đo 20 s chỉ có một lần tuyệt chiêu (180–210 khung), các cột chồng nhau (kiếm xoay bật khoảng 70% số khung), và cột "không chiêu" cũng ít xác hơn. Chênh 0,5–2,1 ms gồm cả chi phí loạt hạ, không chỉ VFX (riêng lớp vẽ bầy + `HordeFx` chỉ 0,05–0,12 ms).

### H5 cần biết (từ H4)

- `plan.horde.kit` là dữ liệu thuần trong kế hoạch: server dựng `hordePlan()` từ `packages/content` thì có cùng bộ chiêu; không có trường nào do client quyết, và server KHÔNG được nhận lại `kit` từ client. `makeHordePlan` ghi bộ chiêu ở dạng chuẩn (đã kẹp bằng `clampHordeShape`, bỏ mục hỏng / trùng, tối đa 16 mục); mô phỏng kẹp lại lần nữa. Hình bầy thay cả phần giải chiêu, nên chỉ gắn cho chiêu sát thương (test dữ liệu chặn lướt / hồi máu / khiên / triệu tập).
- `packages/shared/src/action/sim.ts` chỉ thêm ba móc `protected` (`skillAim`, `skillOverride`, `strikeEnt`) với mặc định giữ nguyên hành vi: test vàng `idleGolden`, `actionPlan` và toàn bộ test `src/action` không đổi; `simulateBattle` và server không bị đụng. `ACTION_ALIVE_MAX` và hằng thưởng không đổi.
- Tổng quái và thời lượng tối thiểu vẫn như ghi chú H1 (`hordeTotals`); với bộ chiêu, trận tự lái ngắn hơn và số hạ mỗi giây cao hơn nhiều (ảnh đo ở cấp 30 với sân được bơm đầy: khoảng 75 con/giây), nên trần thưởng theo thời gian thực của server là thứ chặn, không phải số hạ; mọi kiểm "số hạ mỗi giây" hay thời lượng tối thiểu phải cân trên kế hoạch CÓ bộ chiêu (một bước mô phỏng có thể hạ hơn 100 con).
- Lượng giác (`Math.sin/cos/atan2`) trong hình quạt / quỹ đạo không đồng nhất từng bit giữa các engine JS: chỉ thành vấn đề nếu server mô phỏng lại.

## H5 (03/12): server, nhịp sóng, cân bằng

Trận Biển Quái giờ là trận chơi tay có thưởng. Luật server giữ nguyên (ngoại lệ "client báo kết quả" vẫn chỉ là thắng/thua + số giết); chỉ thêm hằng số dùng chung ở `packages/shared` cho thời lượng tối thiểu và kẹp số giết.

### Server và giao thức

- `idle.action.start` nhận thêm MỘT cờ boolean `horde` (`parseIdleMsg` chặn kiểu khác; mọi trường lạ như `kit`, `total`, `aliveMax`, `minDurMs` bị bỏ). Server dựng `hordePlan(build, …)` từ `packages/content` (gồm `plan.horde.kit` từ `HORDE_KITS`), cấp token một lần như chơi tay; Ải Chủ (`mode: 'boss'`) với `horde` vẫn là kế hoạch Ải Chủ.
- Kẹp số giết theo `hordeTotals(plan)` (lính + thực thể), không theo `actionTotals` (chỉ đếm tinh anh).
- **Thời lượng tối thiểu theo lịch sinh** (`hordeSchedule` + `hordeMinDurMs` trong `packages/shared/src/action/horde/plan.ts`): báo `kills` con (gồm `elites` tinh anh) thì phải ≥ mốc sớm nhất mà lịch thủy triều + đợt thực thể đã sinh đủ chừng ấy con, trừ `SEA_MIN_SLACK_MS` (500 ms), sàn `ACTION_MIN_BASE_MS`. Không phụ thuộc tốc độ diệt (một bước mô phỏng có thể hạ trên 100 con) nên không cần hiệu chỉnh theo bộ chiêu; công thức 12 quái cũ (`actionMinDurMs`) sẽ cho phép báo 1 200 con sau 3 phút cộng dồn sai. Thắng trọn ở Ải đầu: 87,9 s; trận tự lái nhanh nhất đo được 92–94 s (bảng dưới), tức chặn dưới sát mà người thật không chạm. `checkActionClaim` dùng lịch khi `run.sched` có mặt; trận thường giữ `minDurMs` cũ.
- **Thưởng:** cùng `actionFarmReward(kills, total, now − startedAt, cycleMs, maxCycles)` × `ACTION_BONUS`, ghi trong một transaction với khóa `action:<char>:<token>` + sổ cái. Trần chu kỳ của trận bầy là `SEA_MAX_CYCLES` = 5 (trận thường `ACTION_MAX_CYCLES`); trần thật vẫn là đồng hồ server: thưởng tỉ lệ với thời gian server đã trôi, mỗi phiên chỉ một trận sống (`run_live`), nên mỗi giờ không thể vượt `ACTION_BONUS` × số chu kỳ cày idle của giờ đó, bất kể chế độ.
- Client: `ActionLoop` (4 tham số `horde`) gửi `horde: true`, `settle()` chờ `hordeMinDurMs` theo số đã giết; `frameLoop` bỏ nhánh "Biển Quái = phòng thử cục bộ", `?play=horde` đi vòng server như chơi tay (phòng thử `?idle=mock&lab=…`/Diễn Võ giữ nguyên). API giả cục bộ (`ui/idle/api.ts`) dựng cùng kế hoạch.
- Bot: `pnpm bots` cho một nửa số bot chơi tay mở trận bầy (`HordeSim` + `hordeAutopilot`); `pnpm --filter @dtl/bot-client security` thêm 6 bài `idle(bầy)`.

### Cân bằng (hằng số ở `packages/shared/src/action/horde/types.ts`)

- **Sàn 1 sát thương của cú cắn:** `rollHit` tách thành `rollHitRaw` (kết quả y hệt, test vàng không đổi); `ActionSim.damage` gọi móc `protected roll`. `HordeSim` ghi đè cho quái lính: cộng dồn phần lẻ (`biteCarry`), cú cắn chỉ trừ máu khi dồn đủ 1 (cú 0 = sượt, không cue). ATK quái lính giữ 2 số lẻ (`atk × biteMul`), không còn sàn 1.
- **Nhập môn theo Ải** (`hordeOnboard(ref, kit)`): đếm chiêu của bộ chiêu bầy mà build THAM CHIẾU của Ải/Tầng dùng (Pháp Lệnh + tuyệt chiêu); 1 chiêu → 0, ≥ 3 → 1 (`SEA_ONBOARD_KIT`). Các hằng số nội suy giữa `SEA_NEW` (người mới: ×34 quái, lính chết một đòn 0,85, triều dâng trong 55% pha, cắn ×0,3, tinh anh ×0,5) và bộ đầy đủ (×60, lính cần 2 đòn thường, triều dâng 25% pha để bầy dồn tới trần, cắn ×0,4, tinh anh ×0,8). Kiếm tu / Lâm Thồn cấp 1–4 chỉ có Kiếm Khí Trảm trong bộ chiêu, cấp 5 thêm mưa kiếm + kiếm xoay, cấp 8 thêm tuyệt chiêu.
- **Mật độ:** `SEA_MUL` 45 → 60, `SEA_HP_OF_HIT` 0,85 → 2, `SEA_TIDE_RISE` 0,45 → 0,25 (triều dâng nhanh hơn khả năng dọn nên `aliveMax` là thứ chặn, sân chạm 300/150). `SEA_ELITE_HP_MUL` 0,5 → 0,8.
- **Trần xác chung** (`capCorpses` trong `apps/client/src/game/action/minionPool.ts`): tổng xác đang tan của MỌI bể ≤ `DYING_ROOM` (96), bỏ xác cũ nhất trước; số bản thể vẽ ≤ trần sống + 96 bất kể số loại quái (trước: mỗi bể 96).

Bảng (`pnpm idle:balance --horde`, `packages/content/src/idleHordeBalance.ts`; 6 hạt mỗi dòng, đồ tham chiếu phẩm 2 +0, desktop). `new` = nhân vật mới (đồ `newCharState`) cấp 1–3; `low/mid/high` = build tham chiếu. Lái: `still` đứng yên (chỉ tự tung chiêu), `auto` = `hordeAutopilot`, `kite` = thả diều vòng tròn (`hordeKite`). Cột: tỉ lệ thắng, giây trung bình / nhanh nhất, máu thấp nhất, đỉnh lính sống (trung bình / lớn nhất), phần sát thương do tinh anh, tuổi thọ tinh anh (s).

| Hướng | loại | Ải · Tầng · cấp | lái | thắng | giây (nhanh) | máu min | đỉnh sống | tinh anh % st / sống |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kiếm tu | new | ai_nk_1 · 1 · 1 | still / auto / kite | 100 / 100 / 100% | 99 / 95 / 99 (94) | 25 / 86 / 98% | 115–143 (≤155) | 27–86% / 6–8 s |
| Kiếm tu | new | ai_nk_1 · 1 · 3 | still / auto / kite | 100 / 100 / 100% | 96 / 95 / 99 (93) | 45 / 91 / 98% | 115–136 | 24–84% / 5–8 s |
| Kiếm tu | low | ai_nk_2 · 5 · 4 | still / auto / kite | 17 / 100 / 100% | 93 / 96 / 99 | 0 / 86 / 97% | 116–133 | 26–70% / 6–9 s |
| Kiếm tu | mid | ai_nk_5 · 5 · 10 | still / auto / kite | 100% | 102 / 100 / 101 | 70 / 94 / 97% | 222–297 (300) | 16–45% / 7–9 s |
| Kiếm tu | mid | ai_kd_1 · 10 · 22 | still / auto / kite | 100% | 106 / 102 / 105 | 50 / 93 / 96% | 254–296 (300) | 42–73% / 10–17 s |
| Kiếm tu | high | ai_ab_1 · 10 · 34 | still / auto / kite | 100% | 106 / 103 / 105 | 89 / 97 / 99% | 242–300 | 31–79% / 11–15 s |
| Kiếm tu | high | ai_ds_2 · 20 · 50 | still / auto / kite | 0 / 100 / 100% | 98 / 118 / 124 | 0 / 85 / 90% | 231–291 (300) | 75–87% / 28–34 s |
| Lâm Thồn | new | ai_nk_1 · 1 · 1–3 | still / auto / kite | 100% | 94 / 94 / 98 (92) | 67–78 / 94–97 / 99% | 88–123 | 13–96% / 3–7 s |
| Lâm Thồn | low | ai_nk_2 · 5 · 4 | still / auto / kite | 100% | 94 / 95 / 99 | 48 / 92 / 98% | 87–116 | 32–83% / 4–6 s |
| Lâm Thồn | mid | ai_nk_5 · 5 / ai_kd_1 · 10 | still / auto / kite | 100% | 97–105 | 38–49 / 92–93 / 96–97% | 277–300 | 8–54% / 5–17 s |
| Lâm Thồn | high | ai_ab_1 · 10 · 34 | still / auto / kite | 100% | 100–106 | 91 / 96 / 99% | 284–300 | 41–52% / 9–18 s |
| Lâm Thồn | high | ai_ds_2 · 20 · 50 | still / auto / kite | 0 / 100 / 100% | 101 / 118 / 127 | 0 / 79 / 75% | 280–294 (300) | 75–84% / 27–40 s |

Điện thoại (`--low`, trần 150): ở mid/high đỉnh sống đúng 150 mọi dòng; người mới 89–131; thắng 100% với `auto`, máu thấp nhất 82–97%. Trước H5 (hằng số H4): nhân vật cấp 1–3 đứng yên thua ở giây 56–76, đỉnh sống 90–250, trung bình 21–68.

Đọc bảng: người mới đứng yên vẫn thắng (máu còn 25–78%), chơi tự lái / thả diều gần như không mất máu; ở Ải đúng sức sân chạm trần 300 (desktop) / 150 (điện thoại); tinh anh sống 5–40 giây và gây phần lớn sát thương ở Ải cao (đứng yên ở `ai_ds_2` thua, phải di chuyển). Trận dài 92–127 s so với mức tối thiểu 87,9 s. `low ai_nk_2 · 5` Kiếm tu cấp 4 đứng yên thua ở 93 s SAU khi đã hạ hết lính (tinh anh đỉnh cuối): Tầng 5 vượt cấp, chấp nhận.

### Thưởng mỗi giờ: Biển Quái ≤ chơi tay

`pnpm idle:balance --horde --pilots=auto --reward`: số "trận cày idle thắng" quy đổi mỗi giờ theo đúng luật server (`actionFarmReward`, trần `ACTION_RUNS_PER_HOUR`, `SEA_MAX_CYCLES` / `ACTION_MAX_CYCLES`), cùng build / Ải / Tầng; chơi tay dùng `autopilot` trên kế hoạch thường.

| Hướng | dòng | Biển Quái/h | chơi tay/h | cày idle/h | BQ / tay |
| --- | --- | --- | --- | --- | --- |
| Kiếm tu | new ai_nk_1 · 1 · cấp 1 / 3 | 87 / 96 | 87 / 96 | 79 / 87 | 1,00 |
| Kiếm tu | low ai_nk_2 · 5 | 85 | 85 | 78 | 1,00 |
| Kiếm tu | mid ai_nk_5 · 5 / ai_kd_1 · 10 | 81 / 51 | 81 / 51 | 74 / 46 | 1,00 |
| Kiếm tu | high ai_ab_1 · 10 / ai_ds_2 · 20 | 71 / 34 | 71 / 34 | 64 / 31 | 1,00 |
| Lâm Thồn | new ai_nk_1 · 1 · cấp 1 / 3 | 112 / 115 | 112 / 115 | 102 / 105 | 1,00 |
| Lâm Thồn | mid ai_nk_5 · 5 / ai_kd_1 · 10 | 94 / 54 | 94 / 54 | 85 / 49 | 1,00 |
| Lâm Thồn | high ai_ab_1 · 10 / ai_ds_2 · 20 | 77 / 39 | 77 / 39 | 70 / 35 | 1,00 |

Hai chế độ bằng nhau và cùng ≈ 1,1 × cày idle vì cả hai bị chặn bởi thời gian server (thưởng = tỉ lệ giết × min(trần chu kỳ, thời gian trôi / chu kỳ idle)); Biển Quái không thể vượt chơi tay ở cùng Ải/Tầng: trận dài hơn thì trả nhiều hơn đúng theo thời gian, trần mỗi trận 5 chu kỳ (~95–230 s ở các Ải trên, luôn ≥ `maxSec` hoặc ≥ độ dài trận nên không cắt thưởng hợp lệ).

### Kiểm thử

- `packages/shared/src/action/reward.test.ts`: cờ `horde` (chỉ boolean, bỏ trường lạ), `hordeMinDurMs` (đơn điệu, sàn, Infinity khi vượt tổng/tinh anh), `checkActionClaim` dùng lịch, trần `SEA_MAX_CYCLES`. `packages/shared/src/action/horde/sim.test.ts`: nhập môn 0 / 0,5 / 1, số lính, máu theo đòn, triều, ATK lẻ.
- `apps/server/src/idle/action.test.ts` (mục "Biển Quái (H5)"): server dựng kế hoạch + bộ chiêu, `minDurMs` theo lịch, trần bản thấp 150, `run_fast` theo số giết, token một lần, khóa sổ cái `action:<char>:<token>`, kẹp `hordeTotals` (+1 lính / +1 tinh anh → `bad_msg`, tiêu token), thưởng 100 s bằng trận thường, kẹp `SEA_MAX_CYCLES`.
- Test vàng (`idleGolden`, `actionPlan`), toàn bộ `src/action`, Tháp / Luận Đạo / offline không đổi.

### Số đo H5

i5-12400F + RTX 3060 Ti, Vite dev, Thủy Mặc, dưới `perf.lock`. CPU = `Game.frame()` trung bình / p95 ms; tam giác lớn nhất.

| Lượt | renderer · khung | lính | draw | tam giác | CPU tb / p95 |
| --- | --- | --- | --- | --- | --- |
| `--mode sim --secs 8` | WebGPU desktop | 300 (tb 297) | 23 | 1,17 tr | 2,01 / 2,6 |
| | WebGL2 desktop | 300 (tb 299) | 23 | 1,17 tr | 1,94 / 2,8 |
| | WebGPU phone | 150 (tb 148) | 23 | 0,30 tr | 2,27 / 4,1 |
| | WebGL2 phone | 150 (tb 149) | 23 | 0,28 tr | 2,76 / 5,0 |
| `--mode skills` (cấp 30, 5 chiêu) | WebGPU desktop Kiếm tu / Lâm Thồn | 300 | 24 / 21 | 1,17 / 1,16 tr | 1,67 / 2,3 · 1,41 / 1,8 |
| | WebGL2 desktop Kiếm tu / Lâm Thồn | 300 | 24 / 21 | 1,17 / 1,16 tr | 1,46 / 1,9 · 1,38 / 1,8 |
| | WebGPU phone Kiếm tu / Lâm Thồn | 150 | 23 / 21 | 0,31 / 0,29 tr | 1,90 / 3,4 · 1,77 / 3,2 |
| | WebGL2 phone Kiếm tu / Lâm Thồn | 150 | 24 / 21 | 0,31 / 0,29 tr | 1,81 / 3,3 · 1,69 / 3,1 |

G1 ĐẠT mọi dòng (kể cả các khung có chiêu), 0 lỗi console, không khung đen. Tam giác ở 300 con: 1,17 tr so với 1,56–1,72 tr của H4 nhờ trần xác chung. Lượt bóp CPU ×4 (chỉ tham khảo) như các pha trước: phone 14,4 / 22,9 (WebGPU), 25,4 / 38,1 ms (WebGL2). Lượt `--mode skills` đầu bị 2 lỗi console + một lần treo vì tôi sửa file giữa lúc Vite đang chạy (tải lại trang); chạy lại không sửa gì: 0 lỗi.

Chế độ chơi tay mặc định (`pnpm shots idlestage --mode action`, WebGPU 1280×720, Kiếm tu cấp 8 Ải đầu): H5 1,93 / 2,6 ms, draw p95 78, 0,629 tr tam giác; `origin/main` (2fd3301f) 1,98 / 2,7 ms, draw p95 78, 0,629 tr; trạng thái trận lúc dừng giống hệt (đợt 3, hạ 36/61, máu 823). Server: `pnpm bots --count 100` 240 s (12 bot đánh Biển Quái): 0 dòng `refId`, bơm p95 10,7 ms, RSS ~154 MB, `idle.action.start` p95 5 ms, `finish` p95 2 ms.

### Rủi ro H5

- **Nhập môn theo Ải, không theo người chơi:** cùng Ải/Tầng thì mọi người cùng bộ số; người cấp thấp vượt Tầng (ví dụ Kiếm tu cấp 4 ở `ai_nk_2` Tầng 5) gặp bầy đầy đủ.
- **Thời lượng tối thiểu là chặn dưới theo lịch sinh**, không theo sức người chơi: một client gian có thể báo thắng trọn sau 87,9 s đồng hồ server ở mọi Tầng nó được vào. Thưởng vẫn bị chặn theo thời gian nên không lợi hơn chơi thật; chỉ phần tiến độ (lên Tầng khi `times ≥ 1`) là "thắng mà không đánh", giống chơi tay hiện nay.
- **Cú cắn sượt (0) không có cue** nên nhân vật mạnh ở Ải thấp thấy quái cắn mà không nhấp máu; HUD vẫn thấy clip cắn của quái.
- **Tinh anh ở Ải cao** gây 75–87% sát thương: đứng yên thua; cần người chơi thử (G2) xem có quá gắt.
- **Rò có từ trước (netcode-reviewer, chưa sửa ở H5):** vòng bơm cày idle trả trước một chu kỳ khi bắn, chỉ nghỉ 15 s sau mỗi trận chơi tay, nên client mở trận ngay sau một lượt bơm được hưởng chồng: ước chơi tay ~1,37×, Biển Quái ~1,22× idle/giờ (tài liệu hứa 1,1×). Cần PR riêng (trừ phần chu kỳ chưa dùng khi `action.start`, hoặc tính `startedAt` từ `nextBattleAt`).
- `SEA_MAX_CYCLES` hiếm khi chạm (chu kỳ idle ở Ải đầu ~45 s × 5 > `maxSec`); trần thật là đồng hồ server.

### G2 (người chơi thử) nên xem

- Cấp 1–3 ở Ải đầu: có thấy đe dọa không (máu tụt còn 25–45% khi đứng yên) hay quá dễ khi di chuyển.
- Ải trung / cao: sân 300 con có "biển" không; tinh anh đỉnh cuối ở `ai_ds_2` có công bằng không.
- Trận dài ~95–125 s: có lê thê không; HUD "Chơi thử" phải tắt khi trận có token.
- Thưởng sau trận bầy vs trận chơi tay thường cùng Ải: phải xấp xỉ nhau theo thời gian.
