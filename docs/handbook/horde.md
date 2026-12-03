# Biển Quái: chế độ bầy quái (horde)

Kế hoạch "Biển Quái" đưa chế độ chơi tay lên 300 quái sống trên desktop, 150 trên điện thoại, camera xa. Trang này ghi kết quả từng pha: **H0 (03/12): spike vẽ bầy** (cổng G1, đạt), **H1 (03/12): mô phỏng bầy quái ở `packages/shared`** (mục "H1" bên dưới). Chế độ chơi tay mặc định KHÔNG đổi: `ACTION_ALIVE_MAX` vẫn 40, hằng số thưởng và server giữ nguyên; Biển Quái sẽ nằm sau `?play=horde` tới cổng G3 và trận Biển Quái chưa nhận thưởng (server chưa biết chế độ này, H5).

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

## H1/H2 nên làm gì (ghi lúc H0; phần mô phỏng đã làm ở mục "H1" cuối trang)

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
- **Chưa có thưởng:** kế hoạch dựng ở client, không gọi `idle.action.finish`. H5 mới đưa việc dựng kế hoạch, hằng số và kiểm vào server.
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
