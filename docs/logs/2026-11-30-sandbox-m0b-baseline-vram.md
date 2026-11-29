# Sandbox M0 phần B: baseline "golden", VRAM atlas VFX, quy trình R2 (30/11)

Kế hoạch: `sandbox-next-plan.md` mục 4 (G2, G5, G11, G16). Số đo chạy trên clone chung `main` (máy có worker khác chạy cùng lúc nên CPU có nhiễu), `perf.lock`, `DV_FLOOR` tường minh, preset Cao.

## G5 — baseline golden (đọc được bằng công cụ: `tools/perf/baselines/sandbox/`)

| File | Nội dung |
| --- | --- |
| `roomperf.json` | `roomperf` 3 cảnh (`soi_vo_the`, `boss`, `crowd_8_danh`) × nền (thuymac, dahoa, dark) × 720p/1080p × WebGPU/WebGL2: draw call, tam giác, CPU/khung (trung bình, p95), GPU, texture MB, fps |
| `roomperf-full-thuymac-webgpu-720p.json` | 25 cảnh đủ bộ, nền thuymac, WebGPU 720p (đủ texture từng cảnh) |
| `vram-thuymac-webgpu-720p.json` | VRAM theo nhóm (`node tools/perf/vramgroups.mjs <textures.json>`) |
| `gate-thuymac-skl.json` | cổng VFX `dienvo --gate --repeat 3` trên nền thuymac cho cả 107 chiêu `skl_*`: trung vị che/phủ/nổi/dài, độ dao động giữa 3 lượt. 106/107 đạt; `skl_loi_chich` "chìm vào nền" 2/3 lượt. Dao động nổi trung bình 0,8 điểm, lớn nhất 19; phủ lớn nhất 6 |
| `labui.json` | `pnpm shots labui`: 85/86 mục đạt (hỏng: "Esc/mũi tên trong palette không lọt sang game"), 0 lỗi console |
| `footslide-v4.json` | FootSlide nhân vật v4: kiếm tu 14,1 cm/m, thể tu 14,9 cm/m (ngưỡng báo 12; chạy 9–10, `idle` 48–61 là phần vượt) |
| `*.webp` | ảnh đối chiếu (đám đông, F3) ở 960 px |

Số chính (WebGPU 720p, thuymac): `soi_vo_the` 51 draw / 3,2 ms / 329,7 MB; `boss` 59 / 3,8 ms / 373,7 MB; đỉnh cả phiên 417,9 MB (cảnh `kiem_chieu_*`). 1080p WebGPU: boss 387,5 MB. WebGL2 (BC7 nên nhẹ hơn): boss 273–287 MB.

**Lưu ý đo:** cảnh ĐẦU của mỗi lượt (`soi_vo_the`) có CPU rất cao ở vài ca WebGL2 (44–262 ms: biên dịch shader), đừng đọc làm baseline CPU; dùng `boss`. Cổng VFX chạy lâu (≈ 1 giờ cho 107 chiêu × 3 lượt) và trang bị tải lại khi worker khác sửa file trong clone chung (lỗi `reading 'vfx'`): chạy chia đoạn, lặp lại phần chưa xong.

## G2 — VRAM

Khảo sát: 4 atlas sprite `.webp` nằm trên GPU dạng RGBA8 (74,7 MB ở thuymac WebGPU 720p; mỗi atlas 2048×3072 = 32 MB). Đã làm:

- `tools/vfx-forge/atlas-ktx2.mjs <nhóm|--all> [--verify]`: webp → KTX2 ETC1S (q255, clevel 5, có alpha, có mip), tên `vfx_sprites_<nhóm>.<hash10>.ktx2` (R2 bất biến, không đè). PSNR sau giải mã ≈ 34 dB (rgb), 38–40 dB (alpha); atlas đơn sắc nên bậc khối khó thấy (ảnh cổng VFX trước/sau không khác về phong cách).
- `art.ts`: mỗi nhóm có `ktx2`; `spriteAtlasNode(g)` là node texture ổn định (`.sample(uv)`, đổi `.value` như `forgeTex.ts`); `game/fx/spriteKtx2.ts` cắm bộ nạp KTX2 khi có renderer; thiếu `ktx2`/nạp lỗi thì lùi về webp. Giải phóng nhóm rỗi trả node về texture trống và `dispose` texture nén.
- Kết quả roomperf (thuymac, WebGPU 720p): `crowd_8_danh` 343,7 → 287,7 MB (−56); `boss` 373,7 → 349,7; đỉnh `kiem_chieu_*` 417,9 → 369,9 MB. WebGL2 1080p `boss` 286,5 → 262,5 MB. Draw call không đổi, CPU không tăng.

**Chưa đạt mục tiêu ≤ 300 MB ở đỉnh phiên.** Phần còn lại lớn nhất: mảng mặt đất 1280² + 768² = 90,7 MB đang nằm suốt các cảnh `dien_vo` (đổi `ground.set` của `dien_vo`/`dien_vo_v2` sang `terrain` KHÔNG làm nó nhỏ đi: chưa tìm ra vì sao, cần xem `enterLevel`/`loadGround` khi vào phòng), bản đồ bóng 2048² + depth (32 MB, hạ 1536² được 14 MB), normal RGBA8 (38 MB, cố ý, chờ three có BC7 trên WebGPU), canvas (55 MB: sàn 1536², tấm 2048×1024). Việc tiếp theo cho G2: tìm vì sao bộ 1280² còn nằm, rồi hạ bản đồ bóng cho phòng tập.

## G11 — máy yếu

Xem mục cuối (giới hạn đo).

## G16 — quy trình R2 cho nhiều asset

- Tên theo hash: `pnpm assets:lock` cảnh báo nhị phân mới thiếu hash; `assets:validate` báo lỗi; `assets:push` từ chối ghi đè.
- Mới: `pnpm assets:unused [--json <file>]` (`tools/asset-pipeline/src/unused.ts`): khóa trong sổ khóa mà không file mã/dữ liệu nào (apps, packages, tools) còn nhắc tên. CHỈ ĐỌC, KHÔNG xóa gì. Có báo nhầm với tên ghép chuỗi (`${id}.webp`: cutin, map, tranh) nên danh sách chỉ là ỨNG VIÊN để điều phối duyệt. Ngày 30/11: 85/704 khóa (49 MB), đầu bảng là 6 atlas `vfx_sprites.<hash>.webp` đời cũ (≈ 29 MB) và vài bản `chung`/`kiem`/`cth`/`dao`/`lam` cũ.
- `pnpm assets:gc` (R2, mặc định chạy thử, không `--apply`) vẫn là cách đối chiếu phía R2; không ai chạy `--apply` khi chưa có quyết định của điều phối.

## G11 — preset Thấp/Vừa, WebGL2 1080p (giới hạn đo)

Máy dev chỉ có RTX 3060 Ti, KHÔNG có GPU tích hợp, nên đây là mô phỏng bằng preset (`--quality low|medium`, `--renderer webgl2`, `--view 1080p`; file `roomperf-low-webgl2-1080p.json`), sau G2:

| Preset | Cảnh | Draw | Tam giác | CPU/khung | Texture |
| --- | --- | --- | --- | --- | --- |
| Thấp | soi_vo_the / boss | 50 / 51 | 183k / 221k | 3,2 / 3,1 ms | 182 / 190 MB |
| Vừa | soi_vo_the / boss | 52 / 54 | 213k / 246k | 8,1 (vượt, cảnh đầu có biên dịch shader) / 4,7 ms | 190 / 211 MB |

**Giới hạn:** (1) GPU mạnh nên số GPU ms không nói được gì về GPU tích hợp; chỉ draw call, tam giác, VRAM (độc lập GPU) và CPU JS là dùng được; (2) Chrome headless dùng ANGLE/D3D11 của card rời, không thể buộc dùng iGPU; (3) muốn số thật cần chạy `roomperf` trên máy có iGPU (laptop) với cùng lệnh, `--quality low --renderer webgl2 --view 1080p`; chưa có máy như vậy trong tay. Ngân sách VRAM ở Thấp/Vừa đã rộng (< 215 MB).

## G2 phần tiếp (30/11, -339): VRAM phòng v2 306 → 212 MB

Nguyên nhân bộ 1280² + 768² (90,7 MB) nằm suốt: `Game.loadGround` nạp mảng texture mặt đất cho level khởi đầu và `enterLevel` không bao giờ giải phóng khi vào level không dùng (đổi `ground.set` không giúp vì bộ cũ vẫn nằm). Sửa: `dien_vo_v2.assets.json` đặt `"ground": false` (sàn canvas giấy phủ kín, ảnh `pnpm shots sbxv2` trước/sau không khác); `loadGround` bỏ qua level không có mặt đất; `enterLevel` giải phóng `this.ground` khi level mới không dùng và nạp lại khi quay về level có mặt đất.

Đo `roomperf --set sbx --room v2` (thuymac, high, WebGPU 720p): trống 298,9 → 204,2 MB; 10 sói 298,9 → 204,2; + boss 306,4 → 211,7. Draw/tam giác/CPU không đổi. File: `tools/perf/baselines/sandbox/roomperf-v2-sbx-after-vram-thuymac-webgpu-720p.json`.
