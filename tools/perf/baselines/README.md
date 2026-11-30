# Baseline cổng hiệu năng sân khấu idle (Q4, 01/12)

`idle/stage-webgpu-720p.json`: một dòng mỗi (cảnh, tốc độ) của `pnpm shots idlestage --perf 1` trên URL mặc định, WebGPU 1280×720. Chế độ `--perf` tự đặt `style=thuymac` (mặc định người chơi thấy; không đặt thì công cụ đo thêm `style=goc`) và ghi `style` cùng backend THẬT của trang vào mỗi dòng: draw call và tam giác tối đa, số texture/geometry, heap JS, CPU `Game.frame()` trung bình/p95/max. Luật so ở `tools/perf/src/lib/idleGate.ts` (có test): số đếm chặn khi vượt ngân sách hoặc tệ hơn baseline quá 10%; ms chỉ chặn khi vượt 8 ms, còn lại cảnh báo; khác backend/viewport/style thì chặn, không so chéo; `--baseline` trỏ tới file không tồn tại cũng chặn.

```
# kiểm một thay đổi (giữ perf.lock: kịch bản tự tạo và tự xóa)
NOVSYNC=1 pnpm shots idlestage --perf 1 --secs 20 --out bench/results/idle --baseline tools/perf/baselines/idle/stage-webgpu-720p.json
# cập nhật baseline: chỉ trên main sạch, sau khi một PR cải thiện đã merge
NOVSYNC=1 pnpm shots idlestage --perf 1 --secs 20 --out bench/results/idle --make-baseline tools/perf/baselines/idle/stage-webgpu-720p.json --note "main <sha>"
```

Chưa có: dòng cho trận Ải Chủ (`--boss 1` của kịch bản hiện không vào được trận Ải Chủ ở chế độ đo), WebGL2, 390 px, và phép đo treo máy 2 giờ.

# Baseline cổng đo bản đồ (thời MMORPG, lịch sử)

`iso-high.json` (sinh trên `main` 25/11, 119 dòng) là baseline gọn của `pnpm perf:iso` ở preset Cao: một dòng mỗi (điểm đo, preset) với draw call/tam giác tối đa, texture MB, heap MB, CPU p95. `pnpm perf:gate` so mỗi PR với file này (xem `tools/perf/src/gate.ts`, `tools/perf/src/lib/gate.ts`).

Sinh/cập nhật (chỉ làm trên `main` sạch, sau khi một PR cải thiện đã merge, kèm `--note "main <sha>"`):

```
pnpm perf:iso --presets high --out bench/results
pnpm perf:gate --make-baseline bench/results/iso-<ngày>.json --out tools/perf/baselines/iso-high.json --note "main <sha>"
```

**Baseline gắn với backend và viewport lúc đo** (`backend`, `viewport` trong file): lần chạy khác backend/viewport (ví dụ WebGL2 trên CI) bị cổng CHẶN thay vì so chéo, vì số đếm khác thật giữa WebGPU và WebGL2. Mỗi backend một baseline riêng (`iso-high.json` = WebGPU 1280×720; runner CI dùng `iso-high-webgl2.json`, sinh từ artifact của workflow `perf-gate`). `--ignore-baseline-mismatch` bỏ qua baseline, chỉ xét ngân sách vùng.

**Phương pháp đo:** baseline hợp lệ có `method: "settled-v1"` (sinh bằng `perf:iso` có chờ cảnh nạp xong, #675). Baseline không có trường này (bản đo đầu, 25/11) đo non (Vân Lam 354k tam giác/94 MB thay vì ~821k/460–500 MB thật) nên `perf:gate` TỪ CHỐI nó với lý do `baseline lỗi thời`.

**Điều kiện đo:** phải `pnpm assets:pull` ĐỦ trước khi chạy `perf:iso`. Worktree thiếu asset vẫn chạy game (thiếu kiến trúc/prop/cây) nên số đo thấp một cách im lặng (baseline 25/11 lần đầu sai vì vậy: Vân Lam 354k tam giác/94 MB thay vì ~820k/~480 MB). Các baseline hiện có: `iso-high.json` = WebGPU 1280×720 preset Cao (25/11, sau #675/#677/#679); baseline chính cho cổng (1920×1080 Vừa) là `iso-medium-1080.json` (WebGPU, RTX 3060 Ti, 119 dòng, 26/11, chạy theo 4 nhóm `--resume` + `kieu_*` liền một trang; 0 lỗi console). Lệnh: `pnpm perf:iso --presets medium --size 1920x1080 --only <nhóm> --resume bench/results/iso-checkpoint.json`; `--recycle 99` cho nhóm `kieu_1..9` (lỗi texture mặc định của three chỉ lộ khi chạy liền nhiều phòng, vá ở #693). `heapMB` cộng dồn qua nhiều level trên cùng một trang nên KHÔNG đáng tin (chỉ cảnh báo).

**Chạy cổng với baseline Vừa:** `pnpm perf:gate bench/results/iso-<ngày>.json --baseline tools/perf/baselines/iso-medium-1080.json` (không đặt `--presets` thì cổng lấy các preset CÓ trong baseline, ở đây `medium`; không có baseline thì `high`). Đặt `--presets` không khớp điểm nào của lần chạy thì cổng CHẶN ("không điểm nào khớp preset"), không báo ĐẠT im lặng.

Chưa có baseline thì cổng chỉ áp ngân sách vùng, mà một số điểm hiện đã vượt (ví dụ texture Vân Lam): hãy tạo baseline trước khi bật cổng bắt buộc. Baseline là "bậc thang": điểm đã vượt ngân sách chỉ bị chặn khi tệ hơn baseline quá 10%.

**Cập nhật 26/11 (main 519d89f4d):** `iso-high.json` và `iso-medium-1080.json` sinh lại từ `perf:iso` đủ 119 điểm (WebGPU, RTX 3060 Ti, `settled-v1`, 0 lỗi console) sau khi B4/B6/B12 vào main. Texture MB trung vị +21 MB so với bản cũ (nội dung/asset mới của main, không do một PR đơn lẻ), nên cổng không còn chặn oan ở texture; draw call cảnh đánh giảm theo B4.
