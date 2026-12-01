# Diễn Võ Trường: công cụ phòng tập (F3, V2c–V4, Lệnh GM)

> Sổ tay tham chiếu hiện hành cho hệ thống công cụ trong phòng tập `dien_vo`. Nền phòng tập (V0–V1) và hướng hình ảnh Dạ Họa ở `docs/handbook/da-canh.md`; bàn cân bằng & sân boss (V2e) ở `docs/archive/sandbox-2026-12/dien-vo-can-bang.md`.
>
> Nhật ký đo đạc chi tiết ngày 27–29/11 (các lượt quét `labui`, `xuong`, `roomperf`, khảo sát VRAM texture, phân rã tam giác Vân Lam, thử `procSprites` và danh sách 224 fx quái/boss) đã tách sang [`docs/logs/2026-11-28-dien-vo-truong-log.md`](../logs/2026-11-28-dien-vo-truong-log.md).

> **Sandbox v2 (kế hoạch đã duyệt 29/11):** lộ trình nâng cấp phòng, animation, bộ chiêu và UI ở [`docs/archive/sandbox-2026-12/sandbox-v2.md`](sandbox-v2.md); chuẩn asset vẽ tay ở [`docs/handbook/hand-painted-standard.md`](hand-painted-standard.md).

**Nguyên tắc:** Mọi công cụ ở đây chỉ là lớp hình/đo phía client hoặc lệnh GM trong phòng riêng `dien_vo` (có chụp/khôi phục DB qua `practice_snap`); **không đổi mặc định của game** và không ghi vào nhân vật thật.

---

## 1. Bảng F3 & 12 nhóm con của tab Diễn Võ

- Điểm gắn duy nhất: apps/client/src/ui/lab/v2/LabV2.tsx (đã gỡ W4) (bảng F3 cũ `DebugPanel.tsx` đã gỡ ở D2, 01/12; mô tả bên dưới là lịch sử) (rộng 460 px, mặc định gọn để mọi nhóm nằm trọn khung 720p; `localStorage` `dtl.debugCompact`). Hàm ngoài lớp `Game` đặt ở `apps/client/src/game/engine/lab.ts` (`__game.labx`).
- Mọi nút lệnh GM trong bảng F3 và cửa sổ Lệnh GM gửi qua kênh có cấu trúc `C.GM`/`S.GM` (`apps/client/src/game/debug/gmRpc.ts`, giãn 45 ms, không bị giới hạn chat 800 ms).
- **12 nhóm con (cộng nhóm Lệnh GM):**
  1. **Cảnh và nhân vật:** dựng cảnh mẫu (`scenes.json`), máy quay cận (`labCamSet`), vào/ra phòng.
  2. **Quái trong phòng:** gọi quái có tìm kiếm, khóa máu, đóng băng, hướng mặt, ép trạng thái.
  3. **Hiệu ứng (`FxLab`):** chọn timeline `FX_TIMELINE`, phát/lặp, tua dừng hình (`labSeek`), bật/tắt 48 lớp đầu (`FX_LAYER_OFF`).
  4. **Nền và màu:** 4 nền sàn (`dark|light|grass|snow`), ghi đè bảng màu `FX_PALETTE` (`labPalette`), nút thử máy yếu (preset Cao/Vừa/Thấp, đổi `webgpu`/`webgl2`).
  5. **Phong cách (`StyleLab`):** 11 tham số nhìn (`LAB_STYLE`: phơi sáng, tương phản, bão hòa, bloom, vignette, AO, grain, viền mực `INK_TUNE.width`, `toonDepth`, `nightGain`, `mistGain`) + 2 ô nhớ A/B.
  6. **Giao diện:** máy bắn số sát thương (`labNumbers`), gọi khoảnh khắc (`labMoment`: thông báo, nhật ký, thẻ chương/đột phá/chiêu cuối, lời boss, đồ rơi, tổng kết, lời mời), dồn HUD nặng nhất (`labHudLoad`).
  7. **Nhịp và HUD (`FeelLab`):** giả lập máu/linh lực HUD (`labVitalsSet`), Nhật ký điều khiển (`LabTrace` ở `apps/client/src/game/debug/labTrace.ts`), tốc độ CSS (`labUiRate`), 4 token thời lượng `--u-dur-*`.
  8. **Âm thanh (`SoundLab` + `CastControls`):** phát SFX, đầu dò `sfxProbe`/`sfxStats`, đồng hồ từng bus `busMeter`/`labBusMix`, ép trạng thái nhạc `MusicController.labForce`, đo lệch tiếng so với khung trúng theo chiêu (`sfxCast.ts`).
  9. **Động tác (`PoseLab` + `ClipControls`):** diễn 130 pose + dừng ở 4 mốc, ép/scrub 68 clip của v3/quái/boss (`animWorkshop.ts`), đo trượt chân (`footSlide.ts`) và bước nhảy chuyển clip (`blendLog.ts`).
  10. **Cân bằng (`BalanceLab`):** giao diện cho `/gm dps`, `/gm dummy`, `/gm boss`, `/gm phase` (theo số pha thật), `/gm hp`, `/gm cast` (theo loại chiêu thật).
  11. **Chỉnh phòng (`RoomEditPanel`):** nhúng lười trình chỉnh phòng V3 (chỉ bản dev; phím `F4` mở cửa sổ nổi).
  12. **Thời gian:** tốc độ lớp hình 100/50/25/10%, dừng, bước 1/5 khung (`labTimeScale`), ping giả 0/50/150/300 ms (`fakePing`).

---

## 2. Cửa sổ Lệnh GM (`GmLab.tsx`)

Mở qua `F3` → **Diễn Võ** → **Lệnh GM** → **Mở bảng lệnh GM**. Cửa sổ nổi bên phải, cuộn bên trong, gồm đủ **6 nhóm lệnh** (Nhân vật, Đồ, Quái/Boss, Chiến đấu/Đo, Di chuyển, Thế giới; 6 lệnh đo ở nhóm Cân bằng không lặp lại).

- Bảng khai báo: `apps/client/src/ui/lab/gmCommands.ts`, giao diện apps/client/src/ui/lab/GmLab.tsx (đã gỡ W4), kênh RPC `apps/client/src/game/debug/gmRpc.ts`.
- Test `gmCommands.test.ts` đối chiếu 1-1 với các `case` trong apps/server/src/game/gm/index.ts (đã gỡ W3a) và kiểm đủ khóa i18n.
- Thanh trạng thái đọc `GmState`; dải kết quả báo OK/LỖI kèm mã lỗi; ô chọn id tìm không dấu qua truy vấn `list` của `C.GM`.

---

## 3. V3: Nạp lại dữ liệu tức thì & Chế độ chỉnh phòng (`F4`)

Chỉ tồn tại trong bản dev (`import.meta.env.DEV` ở `apps/client/src/main.tsx` và `config.devBypass` ở server); không vào bundle bản build.

- **Nạp lại tức thì (không tải lại trang, không khởi động lại server):** plugin Vite `apps/client/dtlHotData.ts` → HMR `dtl:data` → apps/client/src/game/editor/hotData.ts (đã gỡ W4) → `applyHotData` (`packages/content/src/hot.ts`); server dùng `apps/server/src/devReload.ts` (`fs.watch`, loại file nóng khỏi `tsx watch --exclude`).
- **5 nhóm file nóng:** `packages/content/data/fx/*.json` (id đã khai báo), `packages/content/data/poses/*.json` có `hit` (pose chiêu), `packages/content/data/lab/scenes.json`, `packages/content/data/i18n/vi.json` & `vi.ui.json`, `packages/shared/src/props.dienvo.layout.json`. Dữ liệu luật chơi/phần thưởng (`skills.json`, `monsters.json`, `loot.json`…) cố ý không nóng.
- **Chỉnh phòng (`F4`, apps/client/src/game/editor (đã gỡ W4)):** kéo dời đạo cụ/đèn đá/điểm gọi quái (bám lưới 0,25 m, `Alt` bỏ bám), lăn chuột xoay 15°, `Shift+lăn` phóng 5%, `Delete` xóa, `Ctrl+Z` hoàn tác 50 bước. Lưu qua `POST /__lab/layout` (chỉ loopback + header `x-dtl-lab` + kiểm `checkDienVoLayout` ở `packages/shared/src/props.dienvo.ts`, tối đa 64 KB) ghi vào `props.dienvo.layout.json`.

---

## 4. Các kịch bản kiểm tự động của phòng tập

| Kịch bản | Mục đích & Tùy chọn chính |
| --- | --- |
| `pnpm shots labui2 --out <dir> --query style=dahoa` | Kiểm Lab v2 (tám màn S0–S7; kịch bản `labui` cũ đã gỡ ở D2): tương phản WCAG AA trên pixel thật, 9 cửa sổ × 5 cỡ màn, `prefers-reduced-motion`, 12 nhóm con trong khung 720p. |
| (đã gỡ ở D5) `roomedit --out <dir> --query style=dahoa` | Kiểm 19 mục V3 nạp nóng fx/pose và thao tác chuột trình chỉnh phòng. |
| `pnpm --filter @dtl/perf exec tsx src/roomperf.ts --out <dir> --query style=dahoa` | Đo ngân sách 25 cảnh phòng tập và bản đồ (`--maps`, `--parts 1`, `--break 1`, `--spots tong_mon,cong`, `--snap 1`). |
| `pnpm shots dienvo --out <dir> --query style=dahoa --fx <ids> --gate 1` | Cổng duyệt VFX chiêu người chơi & `mon_*` (`--floor light`, `--repeat 3`, `--fxperf 1`, `--layersoff`). |

**Nền phòng tập (29/11, người dùng chốt):** MẶC ĐỊNH của phòng là `dahoa` ("Dạ Họa (xem hình)", `DienVoRoom.floor`, `dienVoRoom.ts`; F3 → "Nền và màu" hiện đúng nền đang dùng). Chỉ đổi mặc định của PHÒNG; `?style=` của cả game không đổi. Công cụ đo KHÔNG được dựa vào mặc định: `waitLevel` (`tools/perf/src/lib/game.ts`) đặt nền chấm tường minh `dark` ngay khi vào `dien_vo` cho mọi kịch bản (cổng `--gate`, `--fxperf`, `labui`, `roomperf`, `xuong`, `zonecheck`, `bossscan`, bộ ảnh gốc…), nên số đo vẫn so được với trước khi đổi. Đổi bằng biến môi trường `DV_FLOOR=dark|light|grass|snow|dahoa`; `DV_FLOOR=room` giữ mặc định của phòng (chỉ để kiểm chính nó); `--floor` của `dienvo` vẫn ghi đè sau cùng. Đo trên nền `dahoa` cho số khác (sàn sáng hơn nên che/đặc cao hơn; ví dụ 29/11 `skl_kiem_khi_tram` che 41% nền tối → 70% nền dahoa): đừng so số giữa hai nền. Cổng đơn lượt dao động ±10 điểm giữa hai lần chạy cùng cấu hình (vd `boss_han_giao__slam` che 32% và 45% cùng nền tối); dùng `--repeat 3` khi cần kết luận.

**Ngân sách nền `dahoa` (roomperf 29/11, 25 cảnh, high, WebGPU, perf.lock, `?style=dahoa`; 0 cảnh vượt ngân sách, 0 lỗi console):** so với nền chấm tối cùng lượt: +7 draw call (phông + biển sương; vd `soi_vo_the` 41 → 48, `boss` 50 → 57, `crowd_8_danh` 100 → 107), +≈6k tam giác (262k → 268k), texture không đổi (289–345 MB), CPU/khung trung vị +0,4–0,6 ms (≈2,0–2,2 → 2,5–2,6 ms; phòng đông 8 bot đánh 3,63 → 3,69 ms, p95 4,8 → 5,2 ms; luôn dưới 8 ms), GPU/khung thấp hơn (≈1,5 → ≈1,0 ms), 115–120 fps cả hai.

**Ngoại lệ có chủ đích — 3 vạch báo GIỮ ĐẶC:** `mon_warn__boss_kim_da_ma_hau__slam`, `mon_warn__boss_kim_da_ma_hau__chant`, `mon_warn__boss_han_giao__chant`. Làm mỏng theo chuẩn đỏ mỏng thì độ phủ vùng trúng thật tụt 93–99% → 27–40% (`zonecheck`); người dùng chọn ưu tiên đọc vùng nguy hiểm hơn việc không che thân. Danh sách + lý do ở `tools/vfx/soft-warn.json` (`keepSolid`, `_keepSolid`); tên cũng nằm trong `tools/vfx/hand-fixed.json` để bộ sinh không ghi đè. Cổng `--gate` đọc `keepSolid` và in `NGOẠI LỆ` thay vì tính hỏng (hỏng "che thân" của ba tên này không làm rớt cổng). Không đổi hình ba vạch này.

---

## 5. Tóm tắt kết quả đã khóa & Việc tồn đọng (tính đến 29/11)

- **Đã khóa / Đã sửa:**
  - Bộ chặn đỉnh mềm `softLimiter` + `HEADROOM` 3 dB (`apps/client/src/game/audio/limiter.ts`): đỉnh SFX giảm từ +1,2 xuống −1,8 dBFS, hết vỡ tiếng.
  - Bù trễ mạng `windupWarp` (`mannequin.ts` đã gỡ ở D6, 01/12; `skillPose.ts`) và bước chân bám xương `PlantDetector`: lệch âm ở ping 150 ms còn +12 ms trung vị; bước chân 9/9 hướng tu trong ±40 ms.
  - Mờ vào đòn lớn boss `SKIN_TUNE.moveFade = 0,14` (`skinned.ts`) giảm giật khớp từ 5.951 → 2.514°/s.
  - Sửa khung xem trước 3D Tủ ngoại trang trong Dạ Họa/Họa Cảnh (`charPreview.ts` cấp đủ MRT `output` + `aux`), sửa tương phản nhãn/thanh máu, sửa chồng lời mời/chip nhánh, sửa mất lệnh F3 khi bấm liền.
  - **Vân Lam xuống dưới 80% trần tam giác** (không đổi asset): tắt bóng thân trúc (`lacKiemGarden.ts`), chia lưới `arch_sect` theo ô 32 m (`meshCells.ts`, đã gỡ ở X5b), chuyển đèn đá sang `dense` → sân 1.453k (73%), cổng 1.558k (78%, trước vượt trần 2.139k).
  - **Sprite → code (`procSprites.ts`):** người dùng chốt **DỪNG** (28/11 22:33) sau ~13 ô thử; giữ hạ tầng (`?procfx=0` so A/B; chế độ `trial` đã bỏ 29/11) và 2 ô đạt (`kiem_flash`, `dao_flash`).
  - **224 VFX quái/boss:** đã sửa 20 vụ nổ vòng tròn che thân (`tools/vfx/fix_cover.py`) và khóa chống ghi đè trong `tools/vfx/hand-fixed.json` (`VFX_REGEN_FROZEN=1`, `VFX_FX_OUT=`).
- **Tồn đọng đang mở:**
  - **VRAM texture 344–374 MB / 512 MB** trong phòng tập (161 MB dạng RGBA8 chưa nén, chưa giải phóng texture giữa các cảnh); CPU rảnh tăng +22% (1,8 → 2,2 ms) chưa rõ commit gốc.
  - **Animation:** `PM_Sprint_To_Idle` / `PM_Run_To_Idle` giật đùi 1.700–2.700°/s (cần sửa `blendBases`); `boss_kinh_nguyet_chan_quan` gãy clip `run` (+44% trượt) và giật 3.363°/s ở `attack`; 29/94 quái mô hình khối và 7 boss Cửu Kiều chưa có GLB/clip; `boss_van_hai_kinh_vuong` pha 3 phát nhầm `ui_error`.
  - **VFX quái:** 3 vụ nổ chìm nền (`boss_kim_da_ma_hau__slam`, `boss_tam_thu_nguc_khuyen__chant`, `boss_tu_quang_duc_chu__chant`) chưa sửa; **42 vạch báo đời cũ**: 39 đã làm mỏng (đỏ mỏng), 3 giữ đặc có chủ đích (xem 'Ngoại lệ có chủ đích' ở mục 4).
  - **Chưa có:** đo trên GPU tích hợp / 1080p WebGL2 Dạ Họa.

## Sandbox · Thủy Mặc Kim Tuyến (C, từ 29/11)

Dự án chung -317 (môi trường) + -318 (nhân vật, VFX): đưa Sandbox (tên trong UI công cụ của phòng tập Diễn Võ Trường; địa danh trong thế giới và glossary vẫn là Diễn Võ Trường) sang phong cách C "Thủy Mặc Kim Tuyến". Nguồn concept ở artifact phiên 316 (`style-notes.md`). Chỉ trong Sandbox, sau cờ; MẶC ĐỊNH của Sandbox vẫn là Dạ Họa.

- **Cờ:** `?style=thuymac` (`FLAGS.thuymac`). Đường ống hình dựng như `dahoa` (`painted` + `da` đều true) để dùng lại hậu kỳ, mặt nạ, tô bậc, viền mực; phần riêng của C rẽ nhánh theo `FLAGS.thuymac` và chỉ có hình ở Sandbox. Ngoài Sandbox trông như Dạ Họa.
- **Nền phòng `thuymac`:** F3 → Cảnh và HUD → "Nền và màu" → "Thủy Mặc (xem hình)" (`DienVoRoom.setFloor('thuymac')`, `DV_FLOOR=thuymac` cho công cụ đo). Có cờ thì phòng khởi động ở nền này kèm preset. Chọn nền này đặt preset StyleLab của C, rời nền thì trả hậu kỳ về gốc.
- **Preset StyleLab:** nút "Preset Thủy Mặc" ở tab Phong cách (`THUYMAC_STYLE` trong `render/style/thuymac/env.ts`: bloom 0, bão hòa 0,45, AO 0,3, tối viền 0, viền mực 1, 2 bậc `cel` 0,6…). Bảng màu `THUYMAC` (giấy #F0EADF, loang #A5AAA1, mực #262A29, xám lục #647470, kim tuyến #B6A15A) cũng ở file này; mọi phần của C đọc từ đó. Không dùng đỏ/cam (HPL2).
- **Bốn nền chấm cổng** (dark/light/grass/snow) giữ nguyên; công cụ đo luôn đặt nền tường minh (`DV_FLOOR`).
- **C0 (mốc, 29/11, roomperf `soi_vo_the` + `boss`, high, WebGPU, perf.lock):** nền `thuymac` mới là sàn phẳng xám giấy + ranh mực, chưa có phông: 41 draw call / 259k tam giác / CPU 1,8 ms (nền tối cùng lượt: 41 / 259k / 1,9 ms), tức +0 draw call. Sàn còn ngả xanh do mood đêm của đường ống `da`: việc của C1.

**C1 + C2 (môi trường, 29/11):** `render/style/thuymac/envPaper.ts` (giấy, loang, phông) và `envBrush.ts` (nét bút khô, kim tuyến); nối vào `DienVoRoom.setFloor('thuymac')`.
- **Giấy theo thế giới:** vân giấy xuyến là MỘT texture lặp 256² (mipmap) lấy mẫu theo tọa độ thế giới (`positionWorld`, chu kỳ 3,2 m), nhân vào màu sàn, biển giấy và các tấm phông. Không có nhiễu theo màn hình nên pan không làm vân rung; camera chéo khóa góc nên vân chỉ trượt cùng mặt đất.
- **Sàn:** xám giấy ấm (#BDBAAD) phẳng, KHÔNG xen ô lát; loang nhạt nhân màu, mép sân sáng như giấy chừa trắng; vẫn một texture canvas, một draw call. Chọn nền này đặt preset StyleLab; rời nền thì trả lại. Mood phòng LUÔN là ban ngày `lk_day` (từ 01/12 đã gỡ cảnh đêm: không còn `thuyMacMood.ts`, `?mood=`, `?night=`, nền `dahoa`).
- **Phông:** trời là tấm giấy, ba lớp núi mực (xa nhạt như loang nước, gần đậm có nét mực đứt khúc và mảng thông), hai dải sương giấy, biển giấy bám mặt đất quanh sàn, gờ xám lục.
- **Nét bút (C2):** `dryStroke` dựng nét cọ khô thủ tục (bó sợi lông song song, sợi đứt khúc, đầu và cuối thon). Nướng thẳng vào texture sàn (vòng/khung ranh khu, mép sân, hai bên lối vào) và texture gờ (nét mực dọc mép trên); không decal lẻ.
- **Kim tuyến:** 90 lá vàng chanh (#B6A15A) rải ở mép sân trong một `InstancedMesh`, cộng vài lá điểm trên tùng của hai lớp núi gần. Không dùng cam/đỏ (HPL2).
- **Ngân sách (roomperf `soi_vo_the` + `boss`, 29/11, perf.lock, high, WebGPU):** so nền tối cùng lượt: +10 draw call (41 → 51, 50 → 60), +6–7k tam giác (260k → 266k), texture +0,7 MB, CPU/khung 2,37 → 2,29 và 2,30 → 2,28 ms (nằm trong nhiễu; ngưỡng +0,5 ms đạt), GPU 1,35 → 1,74 ms. Trong ngưỡng ≤ 10 draw call, ≤ 40k tam giác.
- **Ảnh:** `pnpm --filter @dtl/perf exec tsx src/thuymac.ts --out <thư mục> --query style=thuymac [--floor thuymac|dahoa|dark]` (kịch bản tools/perf scenario thuymac (đã gỡ W4e): mặc định, toàn cảnh, cận).
- **Còn mở (không thuộc -317):** nền Dạ Họa tô quanh boss/tinh anh bằng `moodW` đỏ sẫm trong hậu kỳ (`daMood.ts`); trên giấy sáng cần xem lại ở C6.

**C3 + C4 (nhân vật, quái, VFX; -318, 29/11):** mọi thứ rẽ nhánh theo `FLAGS.thuymac`, file riêng ở `render/style/thuymac/actor.ts` và `vfxPalette.ts`.
- **Nhân vật/quái (C3):** `toonBands` gọi `toonBandsThuymac`: hai bậc (bóng 0,62, sáng 1,0; mép 0,72), nhấn sáng mảnh chặn trần 1,35, bão hòa giữ 78%; không viền sáng tách nền (vô dụng trên giấy). Viền mực #262A29 (`INK_COLOR`), bề dày nhân `inkScreenK()` = 900/chiều cao màn hình kẹp [0,75; 1,6]; trần 16 thể và ưu tiên mình/mục tiêu giữ nguyên. Chưa làm quầng giấy quanh viền: viền không hòa vào nét mực nền nhờ bậc bóng không dưới 0,62.
- **Bảng VFX (C4):** `FX_PALETTE` đổi tại chỗ một lần lúc nạp (`thuymacPalette`): thân theo họ nguyên tố (`TM_ELEMENT`, suy từ hue thân gốc), lõi/viền là bản đậm của thân, accent kim tuyến. Bảng của quái/boss/ải kiếp (khóa `mon_`, `face_`, `suy_`, `hk_`, `kc_`) giữ accent đỏ HPL2, thân tối ×0,4. Không sửa fx JSON.
- **Vật liệu:** kiểu blend cộng đổi sang thường, `VFX_BLOOM_K` = 0; sprite chọn kiểu tô 16 (nét mực màu theo màu sự kiện, không lên trắng); sprite nhóm quái (`TM_ENEMY_SPRITE_GROUPS`) có vành mực #262A29 (giãn alpha 4 hướng); decal Codex giảm bão hòa; decal/mapDecal nâng độ đục (`tmOpacity`: ×2,4, riêng đỏ dùng đường cong cắt trần 0,62). Vạch báo mọi mức nguy hiểm là #FF1F3D (`hazardStyleDanger`). Thanh máu (`headBars.ts`) trung tính (mực + xám lục, tinh anh kim tuyến).
- **Mặt nạ hậu kỳ:** VFX/vạch báo/thanh máu vẫn đi qua mặt nạ sẵn có (`markVfxMask`/`markBloom(…, 0)`, `maskKeep` 1) nên màu thật không bị hậu kỳ giấy nhuộm; không sửa file hậu kỳ chung.
- **Cổng VFX nền `thuymac` (DV_FLOOR=thuymac, cổng riêng; lượt cuối bị cắt giữa chừng vì clone chung reload):** `skl_*` 79 chiêu đã chấm: 8 hỏng (`co_trieu`, `dia_sat_tran`, `doan_thien_dao` + `__pilot`, `lac_thu_dai_tran`, `mau_don_cam`, `phan_co_thuat`, `sinh_tu_cam`), tất cả "phủ màn hình"; 7 cái hỏng sẵn trên `dahoa` (ngoài phạm vi), `sinh_tu_cam` chưa đối chiếu; `tram_son_dao` hỏng riêng ở `thuymac` ở lượt trước (phủ 38% so với ngưỡng 35%), lượt cuối chưa chạm tới. `mon_boom*` 79/104 đã chấm: 2 hỏng "chìm vào nền" (`boss_tu_quang_duc_chu__chant` nổi 8%, `elite_da_minh_loc_vuong__caster` 10%). `mon_warn*` (vạch báo đỏ) 72/105 đã chấm: 34 hỏng gần hết vì "che thân" (đỏ trên giấy, nổi đã ≥13% ở hầu hết); trên `dahoa` cùng loại cũng có hỏng "che" (`huyet_lang_vuong__slam` 73%). Đỏ tinh chỉnh bằng `tmOpacity`: trần alpha 0,55 → che thấp, nổi thấp; 0,62 → nổi ≥13% nhưng che >45%: chưa có mức đạt cả hai.
- **fxperf (perf.lock, 1 lượt dở):** nền không hiệu ứng 55 draw call (`thuymac`) so với 52 (`dahoa`); `skl_kiem_khi_tram` đỉnh +6 draw call. CPU/khung 8,3 ms ở cả hai bị giới hạn vsync nên chưa kết luận; roomperf chưa chạy do clone chung reload làm đứt phiên đo.
- **Còn mở (đã xử lý ở C6, xem dưới):** vạch báo đỏ trên giấy, hai hiệu ứng quái chìm, đo roomperf/fxperf đủ bộ, lỗi GPU "Destroyed texture".


**C5 (UI Sandbox kiểu giấy; -321, 29/11):** ui/lab/thuymac.css (đã gỡ W4) (nạp từ `DebugPanel.tsx`, bật bằng `html[data-tm]` khi `FLAGS.thuymac`). Bảng F3 và các khung công cụ (`.debug-panel`, `.gm-win`, `.lab-pal`, `.lab-fb`, `.lab-ws`) đổi biến màu của kit về giấy đục #F0EADF, chữ mực #262A29, viền/nhãn kim tuyến #B6A15A; chữ nhãn dùng bản kim tuyến đậm `--u-tm-gold-deep` (#6B5A1D) để đủ tương phản trên giấy. Token mới `--u-tm-*` ở `ui/u2/tokens.css` (stylelint chỉ cho hex ở đó). Không cờ hoặc ngoài Sandbox: không đổi. `pnpm shots labui --query style=thuymac`: 85/86 mục đạt; mục hỏng (Esc/mũi tên của palette) chạy lại riêng nhóm `--only palette` đạt 10/10 (dao động phím, không do màu); 0 lỗi console.

**C6 (nghiệm thu; -321, 29/11):**
- **Vạch báo đỏ trên giấy (`mon_warn*`):** cổng nền `thuymac` từ 46/105 lên **105/105**, không hạ ngưỡng, không sửa fx JSON. `tmOpacity` (`render/materials/vfx.ts`) với decal đỏ: cắt alpha thấp (loang nền nứt); vùng TRÒN (`fxB.w = 0`) có ruột rỗng (chỉ vẽ vành ngoài, bán kính uv 0,45–0,7); dải/quạt (`fxB.w ≠ 0`) dùng bộ ngưỡng riêng (cắt alpha 0,18–0,3, ruột rỗng 0,35–0,6) vì nằm trọn trên thân mục tiêu. Hằng số ở `TM_RED_CUT`. Decal không đỏ nâng độ đục ×2,0 (`TM_DECAL_K`, trước ×2,4) để bớt "phủ màn hình".
- **Mood boss/tinh anh (`daMood.ts`):** trên Thủy Mặc khung nhuộm tinh anh/boss theo mực xám lục (#647470 → #262A29), trời không pha đỏ sẫm (HPL2: đỏ chỉ dành cho vạch báo). Dạ Họa không đổi.
- **Cổng VFX nền `thuymac`** (`skl_*` + `mon_boom*` + `mon_warn*`, 316 mục): **301/316**. Hỏng: 12 chiêu `skl_*` "phủ màn hình" (`co_trieu`, `dia_sat_tran`, `doan_thien_dao` + `__pilot`, `lac_thu_dai_tran`, `mau_don_cam`, `phan_co_thuat`, `sinh_tu_cam`, `thai_hu_ho_tran`, `thien_kiem_hoa_hinh`, `tram_son_dao`, `van_co_phe_the`), trong đó 10 cái hỏng cả trên Dạ Họa; `sinh_tu_cam` (phủ 36%) và `tram_son_dao` (39%) so với ngưỡng 35% chỉ hỏng ở Thủy Mặc (Dạ Họa 33%). 3 vụ nổ quái: `mon_boom_circle__boss_dao_linh__slam` che 45% (sát ngưỡng, dao động), `boss_tu_quang_duc_chu__chant` nổi 10% và `elite_da_minh_loc_vuong__caster` nổi 11% (cần chỉnh fx JSON, ngoài phạm vi style). Dạ Họa cùng lượt `skl_*` + `mon_boom*` (211 mục): 187/211. Mẫu 10 chiêu/vạch trên bốn nền chấm: tối 10/10, sáng 7/10, cỏ 5/10, tuyết 2/10; Dạ Họa 6/10 (khớp lượt đối chiếu). Mọi mã C6 nằm sau `FLAGS.thuymac` nên bốn nền chấm và Dạ Họa không đổi mã chạy; không có baseline trước C6 để so từng chiêu.
- **Thủy Mặc là style mặc định cả game (29/11, người dùng chốt):** không có `?style=` (hoặc giá trị lạ) → `thuymac`; `?style=goc` → không style (hình gốc); `?style=dahoa|painted` giữ nguyên. Cài ở `styleOf`/`DEFAULT_STYLE` (`apps/client/src/base/flags.ts`); nền Sandbox theo style (thuymac → nền `thuymac`, dahoa → `dahoa`). `gameUrl` (`tools/perf/src/lib/browser.ts`) tự thêm `style=goc` khi lượt đo không đặt `style`, nên baseline cũ không vỡ; test node (không có `location`) đọc `?style=goc`. Muốn đo nền Thủy Mặc: `--query style=thuymac` + `DV_FLOOR=thuymac`.
- **Đợt 1 sửa cổng nền `thuymac` (29/11, -322):** 5 mục hỏng chỉ ở Thủy Mặc nay đạt trên `thuymac` (`DV_FLOOR=thuymac`), `dahoa` và `dark`, không hạ ngưỡng. Thử sửa ở tầng style (đường cong độ đục decal trong `tmOpacity`) KHÔNG giảm "phủ" nên đã bỏ; sửa fx JSON: `skl_tram_son_dao` (vết nứt r 6,5→5,4 alpha 1→0,85; vết cháy nền r 5,2→4,4), `skl_sinh_tu_cam` (vòng trận r 7→6,2), `mon_boom…boss_dao_linh__slam` (alpha decal 0,26/0,18→0,18/0,12; mesh `mac_arcs` 0,8, `mac_blot` 0,5), `…boss_tu_quang_duc_chu__chant` (decal 0,091→0,26; `tuq_vortex`/`tuq_vein` cỡ 1,2→1,8), `…elite_da_minh_loc_vuong__caster` (decal 0,14→0,3; `thuy_jet` 0,32→0,5; `thuy_wave` 0,29→0,45). Hai file chant/caster thêm vào `tools/vfx/hand-fixed.json`. Số đo (một lượt đơn, dao động ±10): trước (thuymac) sinh_tu_cam phủ 32 (36 ở lượt C6), tram_son_dao phủ 38, slam che 38–45, chant nổi 10, caster nổi 11; sau: phủ 25 / 32, che 32, nổi 19 / 18. Dạ Họa: phủ 27 / 30, che 37, nổi 26 / 33; nền tối: phủ 13 / 24, che 33, nổi 19 / 28. Lưu ý cách chạy: nền Thủy Mặc cần `DV_FLOOR=thuymac` (không đặt thì công cụ rơi về nền tối, số khác hẳn).
- **Đợt 2 sửa cổng "phủ màn hình" (29/11, -322):** 10 chiêu `skl_*` (`co_trieu`, `dia_sat_tran`, `doan_thien_dao` + `__pilot`, `lac_thu_dai_tran`, `mau_don_cam`, `phan_co_thuat`, `thai_hu_ho_tran`, `thien_kiem_hoa_hinh`, `van_co_phe_the`) thu bán kính decal nền (rune/scorch/crack r 6–12 m → 5–6,5 m; `doan_thien_dao` 11/12 → 6,5), bán kính cuối `shock_cone` (5–12 → 3,8–6,5), `ripple` và `flip` lớn nhất; giữ nguyên hình, số lớp và đỏ/cam dành cho vạch báo. Trước/sau (phủ %): thuymac 38–82 → 24–31; dahoa 39–83 → 24–33. Cổng 10/10 trên thuymac, dahoa, tối, cỏ; sáng 9/10 (`phan_co_thuat` nổi 12%); tuyết 3/10 (còn `chìm vào nền`, nổi 10–13%, trước sửa cũng 0/10 và nổi 10–16%; nền tuyết yếu sẵn, không hạ ngưỡng). Baseline trước sửa: sáng 0/10 (phủ 40–77), tuyết 0/10 (phủ 27–62). Ảnh/số liệu: `D:/claude-tmp/c7/` (ngoài repo).
- **"Destroyed texture … 1x1" (RGBA8UnormSrgb):** có ở lượt dài (≥ 200 chiêu) trên CẢ `thuymac` và `dahoa` (1 lần, các lượt ≤ 105 chiêu không có) nên KHÔNG do code Thủy Mặc; đây là lỗi three đã ghi ở `render/defaultTexFix.ts` (issue #692), còn lọt ở lượt rất dài. Chưa xử lý riêng.
- **roomperf (`soi_vo_the`, `boss`, high, perf.lock, 2 backend × 720p/1080p):** so nền tối cùng lượt: draw call +9…+12 (WebGPU +10 cố định; ca WebGL2 720p `soi_vo_the` +12 vì nền tối ca đó đo 44 so với 47 ở 1080p, nhiễu), tam giác +6…+19k, CPU/khung −1,5…+0,54 ms (WebGPU 1080p `boss` +0,54, so Dạ Họa +0,33). So Dạ Họa: draw +3. 0 cảnh vượt ngân sách, 0 lỗi console. `roomperf` có thêm `--view 720p|1080p`.
- **Vân giấy khi pan (720p):** `pnpm --filter @dtl/perf exec tsx src/thuymac.ts --out <dir> --query style=thuymac --pan 1` chụp hai ảnh cách 2 m; `node tools/perf/panscore.mjs a.png b.png` dò độ trượt: khớp tại dịch −110 px, sai số 5,3 (18,5 khi không trượt); hai ảnh đứng yên cách nhau 1,7. Vân bám thế giới, không có nhiễu theo màn hình.
- **fxperf (6 mẫu, perf.lock):** nền không hiệu ứng 55 draw call (Thủy Mặc) so với 52 (Dạ Họa), chiêu tăng cùng mức (+1…+10); CPU/khung 8,33 ms ở cả hai bị giới hạn vsync nên chưa kết luận ms.
- **Nhân vật v4 trên giấy:** viền mực đúng #262A29 (đọc pixel), hai bậc tô; vài mảng viền lọt vào thân vì vỏ mực của lưới v4 gồm nhiều mảnh (chưa xử lý).
- **Ảnh và so sánh:** (kịch bản thuymacui đã gỡ ở D5, bảng F3 cũ không còn) (nhân vật v4 cận + bảng F3 hai tab). Trang so sánh Dạ Họa vs Thủy Mặc là artifact phiên -321.


## Phòng thử thuần client (W2c, 01/12): thay `?vfxlab` dựa SandboxSim

Dựng một trận idle xác định rồi phát bằng sân khấu idle thật (cùng đường ống VFX/clip/vạch báo/số sát thương), KHÔNG cần SandboxSim; chỉ bản dev, kèm `?idle=mock`, chỉ hiển thị (không gửi/ghi gì). Mã: `mockLab` ở `apps/client/src/game/idle/mock.ts`, nối ở `startIdleStage` (`game/engine/frameLoop.ts`).

- Thử chiêu lên hình nộm: `/?idle=mock&mute=1&lab=<id chiêu>&path=kiem_tu|tuyet_thuc&level=60&dummies=1..5` (ví dụ `lab=skl_thien_kiem_vu`). Phe ta chỉ còn chiêu đó (hồi chiêu ≤ 4 s, không tốn linh lực; tuyệt chiêu thì vào khe ult), hình nộm máu rất lớn, đứng yên, không đánh. Hết trận tự lặp lại.
- Xem boss: `lab=boss&stage=<id Ải>&tier=<Tầng>&path=...` (ví dụ `lab=boss&stage=ai_nk_1&tier=10`): Ải Chủ thật của Ải/Tầng, phe ta nhiều máu và ATK rất thấp để trận kéo dài ~1 phút thấy model, chiêu, vạch báo.
- Trong console: `__idleLab.skills('kiem_tu')` liệt kê chiêu thử được; `__idleLab.run({ skill, path, level, dummies, boss, stage, tier, seed, secs })` đổi thử nghiệm tại chỗ.
- Chụp ảnh: `pnpm shots idlestage --out <thư mục> --query "idle=mock&lab=..."`.
- Giới hạn: đi qua mô phỏng idle nên chiêu phải mô phỏng được (`idleSkillPool`); không còn Tab-target/WASD, lệnh GM `/gm`, quái thế giới của Sandbox cũ (`?game=sandbox` đến khi W3 gỡ SandboxSim).
