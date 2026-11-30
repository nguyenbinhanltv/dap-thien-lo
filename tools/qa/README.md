# tools/qa — QA tự động game idle

Chạy với server dev có `AUTH_DEV_BYPASS=1 IDLE_DEV_GM=1` (DB tạm, cổng riêng) và client Vite; mọi kịch bản mở `?game=idle&gm=1&mute=1&auto=<tên>` và `--mute-audio`.

- `idleqa.mjs`: hàm dùng chung (`open`, `shot` 1280×720 + 390×844, `gm`, log lỗi console/pageerror/requestfailed). Biến: `--base` (mặc định `http://localhost:5277`), `QA_OUT`.
- `play.mjs`: người mới (Kinh Mạch, Luyện Bảo, Pháp Lệnh, Tháp, Thiết Lập…). `play2.mjs`: 9 hướng tu + Tuyệt Thức + P7 trước Ải Chủ đầu. `play3.mjs`: vượt Ải Chủ đầu (chờ ~12 phút) rồi Bảo Các/Đan Phòng/Tông Môn/Tặng Lễ.
- `round2.mjs`: hồi quy sau khi GM có `stage`/`boss` (Bảo Các, Đan Phòng, Linh Bạn, rớt mạng thật).
- `net-vfx.mjs`: thu hoạch ngoại tuyến, rớt mạng (giết/bật lại server cổng 2777), so VFX theo cờ. `perf.mjs`: đo khung NOVSYNC bằng Chrome GPU thật.
- Không dùng SwiftShader cho đo ms; không chạy hai trình duyệt SwiftShader song song.
