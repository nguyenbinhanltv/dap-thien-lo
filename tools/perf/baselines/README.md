# Baseline cổng hiệu năng sân khấu idle (Q4, 01/12)

`idle/stage-webgpu-720p.json`: một dòng mỗi (cảnh, tốc độ) của `pnpm shots idlestage --perf 1` trên URL mặc định, WebGPU 1280×720. Chế độ `--perf` tự đặt `style=thuymac` (mặc định người chơi thấy; không đặt thì công cụ đo thêm `style=goc`) và ghi `style` cùng backend THẬT của trang vào mỗi dòng: draw call và tam giác tối đa, số texture/geometry, heap JS, CPU `Game.frame()` trung bình/p95/max. Luật so ở `tools/perf/src/lib/idleGate.ts` (có test): số đếm chặn khi vượt ngân sách hoặc tệ hơn baseline quá 10%; ms chỉ chặn khi vượt 8 ms, còn lại cảnh báo; khác backend/viewport/style thì chặn, không so chéo; `--baseline` trỏ tới file không tồn tại cũng chặn.

```
# kiểm một thay đổi (giữ perf.lock: kịch bản tự tạo và tự xóa)
NOVSYNC=1 pnpm shots idlestage --perf 1 --secs 20 --out bench/results/idle --baseline tools/perf/baselines/idle/stage-webgpu-720p.json
# cập nhật baseline: chỉ trên main sạch, sau khi một PR cải thiện đã merge
NOVSYNC=1 pnpm shots idlestage --perf 1 --secs 20 --out bench/results/idle --make-baseline tools/perf/baselines/idle/stage-webgpu-720p.json --note "main <sha>"
```

Chưa có: dòng cho trận Ải Chủ (`--boss 1` của kịch bản hiện không vào được trận Ải Chủ ở chế độ đo), WebGL2, 390 px, và phép đo treo máy 2 giờ.
