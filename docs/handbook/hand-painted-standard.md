# Quy chuẩn asset vẽ tay (môi trường Sandbox + sprite VFX)

> SSOT cho mọi ảnh "vẽ tay" của kế hoạch Sandbox v2 (`docs/archive/sandbox-2026-12/sandbox-v2.md`) và bộ chiêu mở rộng (`docs/handbook/skill-design.md`). Dùng chung cho **môi trường và VFX**. Công cụ: `pnpm sbx:check`. Logic thuần: `packages/shared/src/handpaint.ts` (test `handpaint.test.ts`). Quy trình sprite VFX hiện có vẫn ở `docs/handbook/vfx-forge.md`; trang này chỉ thêm chuẩn đo được và nguồn gốc ảnh.

## 1. "Vẽ tay" nghĩa là gì (người dùng chốt 29/11, Q1/Q4)

- **Codex vẽ khoảng 85%** (bảng lưới nền chroma, bảng nét cọ, phông, albedo).
- **~15% còn lại (18 hình chủ đạo: 9 chiêu cuối + 9 chiêu tín hiệu, cùng một số chi tiết môi trường) do Claude Code vẽ bằng code** (thủ tục, TSL, canvas trong three.js, hoặc ảnh dựng thủ tục xuất ra rồi đi qua lò rèn). Người dùng không phải tự vẽ.
- Sprite VFX là **ảnh xám đơn sắc tô bằng bảng màu lúc phát** (kiểu tô 12/16 của `render/vfx`). **Màu thật** (`color: "hero"`) chỉ cho 18 hình chủ đạo của VFX, không bao giờ cho môi trường.
- `procSprites` (sprite sinh bằng code cho 13 ô thử) đã DỪNG từ 28/11; việc Claude vẽ 18 hình chủ đạo là tay nghề riêng từng hình, không phải mở lại hạ tầng đó.

## 2. Quy tắc nguồn gốc ảnh AI (thay "không ảnh AI vào repo", Q2)

**Ảnh do AI sinh chỉ vào game qua lò rèn và phải có meta nguồn gốc.**

1. Ảnh gốc Codex (PNG/JPG, bảng concept, contact sheet) **không commit**; ở artifact phiên hoặc `dtl-asset-source`.
2. Chỉ bản đã qua lò rèn (`vfx-forge import`, `sprite-pack.mjs`, `assets:optimize`) → KTX2/WebP lên R2, sổ khóa `assets/asset-lock.json` vào git.
3. Mỗi asset có `assets/source/hp/<id>/meta.json` (mục 5) ghi `source` (`human | codex | claude | proc | tripo`), `promptHash` (bắt buộc với `codex`: băm nội dung prompt đã gửi), ngày, giấy phép `"dự án sở hữu"` (hoặc `CC0` cho nguồn CC0).
4. Không dùng asset trả tiền, không dùng ảnh tham khảo của tác phẩm có thật, không có chữ/logo/HUD trong ảnh (art-bible mục 8).

## 3. Loại asset và kích thước (`HP_SPECS`)

| `kind` | Dùng cho | Kích thước | Alpha | Ô / lề | Nén khi vào game |
| --- | --- | --- | --- | --- | --- |
| `ground_tile` | tấm sàn giấy lặp | 1024², chu kỳ 3,2 m (320 px/m) | đục | — | KTX2 ETC1S |
| `brush_atlas` | nét cọ, vết mực, decal khu | 2048², ô 512 | có | lề 8 px | KTX2 ETC1S |
| `backdrop` | phông núi 3 lớp | 4096×768 | có | — | KTX2 ETC1S |
| `card_atlas` | thẻ tùng, lá, kim tuyến | 2048², ô 1024 | có | lề 8 px | KTX2 UASTC |
| `strip` | dải sương, mây cuộn | 1024×256 | có | — | KTX2 ETC1S |
| `albedo` | albedo hai tông của vật 3D (không ORM/normal) | 1024² (hero 2048²), 256–512 px/m | đục | — | KTX2 UASTC |
| `vfx_atlas` | atlas sprite theo hướng tu | 4 cột × tối đa 8 hàng, ô 512, cạnh ≤ 8192 | có | lề 8 px | KTX2 ETC1S |
| `vfx_slash` | vệt chém dải | 1024×256 | có | — | KTX2 ETC1S |
| `vfx_flipbook` | flipbook 16 khung | 1024² (4×4 khung 256²), 20 fps | có | lề 4 px | KTX2 ETC1S |
| `vfx_decal` | decal | 512² | có | — | KTX2 ETC1S |

Atlas VFX hiện tại đang ở dạng `.webp` (4 cột, ô 512); đổi sang KTX2 là việc G2 (VRAM) của M0, không thuộc PR chuẩn này. Alpha thẳng (không premultiplied), sRGB, mipmap sinh khi nén.

## 4. Bảng màu và nội dung điểm ảnh

- **Năm màu Thủy Mặc Kim Tuyến** (`HP_PALETTE`, trùng `THUYMAC` ở `render/style/thuymac/env.ts`, có test đối chiếu): giấy `#F0EADF`, loang `#A5AAA1`, mực `#262A29`, xám lục `#647470`, kim tuyến `#B6A15A`. Kim tuyến chỉ làm điểm nhấn mảnh.
- **Kiểm palette** (loại có `palette`: môi trường): ≥ **90%** điểm ảnh đục nằm trong ΔE (CIE76) ≤ **8** tới "dải palette" (cạnh nối mọi cặp trong năm màu, tức các tông nội suy giữa chúng).
- **Cấm đỏ/cam bão hòa** (HPL2): điểm ảnh đỏ/cam (HSL sat > 0,45, hue ≤ 45° hoặc ≥ 345°, cùng ngưỡng `isRedOrange`) tối đa **0,05%** điểm ảnh đục. Chỉ asset khai `role: "telegraph"` (vạch báo quái, `#FF1F3D`) được miễn. Môi trường không có ấn son, đèn lồng đỏ.
- **Sprite VFX xám đơn sắc:** ≥ 98% điểm ảnh đục có độ bão hòa HSV ≤ 0,08. Ảnh `color: "hero"` được màu (chỉ id `vfx_*`).
- **Hai đến ba tông** mỗi vật, không nhiễu ảnh chụp, không gradient mịn ở khoảng xa; nét bút chừa giấy ở chỗ sáng (kiểm bằng mắt khi duyệt contact sheet).
- **Lề ô atlas:** ≥ 99,5% điểm ảnh trong dải lề phải trong suốt (alpha ≤ 8) để mipmap không rỉ sang ô bên cạnh.

## 5. Tên và meta

- **Id:** `sbx_<loại>_<tên>_v<nn>` (môi trường) hoặc `vfx_<nhóm>_<tên>_v<nn>` (VFX), chữ thường không dấu, `v01`… tăng khi vẽ lại; tên thư mục meta trùng id.
- **`assets/source/hp/<id>/meta.json`:**

```json
{
  "id": "sbx_ground_giay_v01",
  "kind": "ground_tile",
  "source": "codex",
  "promptHash": "a1b2c3d4e5f6",
  "author": "codex",
  "file": "2d/sandbox/sbx_ground_giay_v01.png",
  "license": "dự án sở hữu",
  "date": "2026-11-29",
  "color": "neutral",
  "role": "env"
}
```

`file` là đường dẫn ảnh nguồn (tương đối thư mục meta hoặc `DTL_ASSET_SOURCE`, mặc định `../dtl-asset-source`); không commit ảnh. `color` (`neutral | hero`) và `role` (`env | telegraph`) tùy chọn.

## 6. Công cụ `pnpm sbx:check`

```
pnpm sbx:check                       # mọi assets/source/hp/*/meta.json (thiếu ảnh nguồn: cảnh báo)
pnpm sbx:check --require-files       # thiếu ảnh nguồn cũng là lỗi
pnpm sbx:check --meta <meta.json>    # một meta
pnpm sbx:check --file <ảnh.png> --kind ground_tile [--color hero] [--role telegraph]   # một ảnh, không cần meta
```

Mã thoát 1 khi có lỗi. Kiểm: meta hợp lệ + tên thư mục = id; kích thước theo `kind`; alpha; palette ΔE; đỏ/cam; xám đơn sắc cho sprite; lề ô. Thêm vào quy trình: chạy trước `forge import`/`assets:optimize`; nghiệm thu từng asset dán kết quả vào PR.

## 7. Ngân sách đi kèm

Sandbox v2: ≤ 80 draw call, ≤ 330k tam giác, texture ≤ 400 MB, CPU ≤ 3 ms/khung (`roomperf`, high, WebGPU và WebGL2). VFX: ≤ 12 draw call/chiêu, atlas hướng tu ≤ 2048×4096 KTX2, tối đa 3 nhóm cùng nằm GPU (`SPRITE_MAX_RESIDENT`). Cổng VFX giữ nguyên (che ≤ 45%, nổi ≥ 13%, ≤ 4 s, phủ ≤ 35%).
