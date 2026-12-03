# Biển Quái: chế độ bầy quái (horde)

Kế hoạch "Biển Quái" đưa chế độ chơi tay lên 300 quái sống trên desktop, 150 trên điện thoại, camera xa. Trang này ghi kết quả từng pha. Hiện mới có **H0 (03/12): spike vẽ bầy**, trả lời cổng G1. Chưa đổi gì ở game thật: `ACTION_ALIVE_MAX` vẫn 40, `packages/shared` và server không đổi.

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

## H1/H2 nên làm gì

- **H1 (mô phỏng):** đưa lái + lưới đều vào `ActionSim` ở `packages/shared` (xác định, 30 Hz, dùng số nguyên/thứ tự cố định), nâng `ACTION_ALIVE_MAX` theo thiết bị, và đo lại bằng `pnpm shots horde` với quái THẬT. Ngân sách CPU còn trống khoảng 4 ms trên desktop là cho phần này, không phải cho vẽ.
- **H1 (vẽ):** nối `CrowdMesh` vào `StagePresenter` thay `SkinnedMonster` cho quái thường (tinh anh/Ải Chủ giữ model có xương); nướng VAT ở màn tải và biên dịch trước qua `MonsterSkins.warm`; thêm clip đứng/trúng đòn; chọn LOD theo preset (medium LOD 1, low LOD 2) và trần tam giác (desktop ≤ 500 con LOD 1 hoặc chuyển LOD 2 khi > 400 con).
- **H2 (hình):** bóng tiếp xúc bằng một draw instanced nữa, tan mực bằng texture nhiễu dùng chung, sợi kim tuyến chí mạng, palette/viền yêu khí theo skin, thanh máu gộp một draw, gộp số sát thương.
- **Trước khi chốt 150 con trên điện thoại:** đo máy thật (cả WebGL2), và giảm chi phí nền của sân khấu chơi tay trên preset low, vì nền chứ không phải bầy mới là phần vượt ngưỡng khi CPU chậm.

## Đo lại

```
PORT=2751 CLIENT_PORT=5151 pnpm shots horde --out <thư mục> --secs 8
```

Tham số ở `docs/handbook/commands.md`. Kịch bản tự giữ `perf.lock`, tự chạy và tắt server dev với DB tạm.
