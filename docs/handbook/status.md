# Hiện trạng và việc còn mở

> Cập nhật 2026-12-02 (sau đợt dọn W1–W7: Sandbox server/HUD/Lab đã gỡ; idle là game duy nhất). Trang này tóm tắt hiện trạng của **game idle đang phát hành cho bạn bè** và Sandbox; chi tiết từng hệ nằm ở các trang sổ tay trong `docs/handbook/`. Bản hiện trạng thời MMORPG (tới 2026-11-28) đã chuyển sang `docs/archive/mmorpg/status-2026-11-28.md`.

## Ba mặc định hiện hành

| Mặc định | Giá trị | Đường lùi còn sống |
| --- | --- | --- |
| Game | Idle auto-battler + PvP bất đồng bộ (Luận Đạo); `pnpm dev` và `pnpm build` đều vào thẳng idle | (đã gỡ `?game=sandbox`; thử chiêu/boss bằng phòng thử `?idle=mock&lab=…`) |
| Hình ảnh | Thủy Mặc Kim Tuyến (không cần `?style=`) | `?style=goc` (hình gốc, công cụ đo và test node dùng) |
| Nhân vật | ba model Tripo (Kiếm tu nam/nữ, Lâm Thồn) + một thư viện 37 clip (`nhan-vat.md`) |

VFX shader-first là bản chính từ 01/12 (R-10 bỏ `?fxsh=0`, `<id>__sh` đã đổi thành `<id>`; chiêu giữ sprite ghi ở `tools/vfx-forge/fxsh-keep-sprite.json`).

## Đã có

- **Game idle** (SSOT `idle-design.md`): mô phỏng trận xác định ở `packages/shared/src/idle`, dữ liệu ở `packages/content/data/idle` (23 Ải, 46 Ải Chủ, 72 Đồ Phổ, 9 loại Khoáng, 10 bộ Pháp Lệnh; 10 hướng tu trong `paths.json`), dịch vụ ở `apps/server/src/idle` (đã tách theo miền: cày, rèn, kinh tế, Tháp, Ải Chủ, GM), sân khấu ở `apps/client/src/game/idle`, UI ở `apps/client/src/ui/idle` (`idle-ui.md`, `idle-replay.md`).
- **Server:** server quyết định mọi thứ; mọi thay đổi vật phẩm/tiền qua transaction + khóa idempotency + ledger; đăng nhập Google + danh sách mời; giới hạn tốc độ theo IP. Số đo tải và bảo mật ở `release.md` (soak 100 bot 30 phút ngày 01/12).
- **Phòng thử thuần client** (`dien-vo-truong.md`): `?idle=mock&lab=<chiêu>` / `lab=boss`, phát trận idle xác định trên sân khấu thật; Sandbox server/HUD/Lab đã gỡ (W3/W4, trang cũ ở `docs/archive/sandbox-2026-12/`).
- **Phát hành** (`release.md`): hướng dẫn dựng, chạy production, mời bạn bè, sao lưu và khôi phục. Chưa có gì được deploy.

## Vòng lặp chất lượng 01/12 (phần giao diện, sức khỏe)

Đã vào `main` (mỗi PR có ảnh trước/sau và được reviewer duyệt):

- Màn chọn hướng tu cuộn được ở 390 px (trước đó tiêu đề và nút xác nhận nằm ngoài màn hình).
- Bàn phím thuộc về UI trong idle: engine Sandbox không còn nuốt Tab/Space hay gửi di chuyển/né lên server; mở trang thì tiêu điểm vào trang, đóng thì trả về nút đã mở.
- HUD trận gọn hơn và không còn đè biểu ngữ "Đợt"/"Thắng"; chữ "Ải Chủ" trên biểu ngữ dùng mực + kim (không đỏ, theo HPL2).
- Trang tab có chuyển cảnh nét cọ khi mở và đổi tab; màn tải vào thẳng vỏ idle, không lóe ô chờ.
- HUD trận chỉ vẽ lại React khi có sự kiện mới; HUD Sandbox và bảng Lab nạp động (CSS tải đầu 58,4 → 37,3 KB trên dây, JS chính 1,12 → 1,06 MB).
- Hết rò bộ nhớ khi treo máy (#1217): trước đó heap tăng 164 → 597 MB trong 110 phút vì three không giải phóng render object của quái và vỏ viền mực nhân bản; sau vá heap dao động 144–170 MB trong 90 phút.
- Popup Thu Hoạch nằm trên màn mực mờ, đóng trang và biểu ngữ kết nối có chuyển cảnh, tab con Tu Luyện một hàng.
- Cổng hiệu năng sân khấu idle: `pnpm shots idlestage --perf 1 --baseline tools/perf/baselines/idle/stage-webgpu-720p.json` (`commands.md`). Baseline Thủy Mặc, WebGPU 1280×720: 68 draw call, 310 nghìn tam giác, 74 texture, CPU `Game.frame()` p95 2,0 ms.

## Việc còn mở

- **Giao diện:** màn tiêu đề và khung màn tải còn dùng khung kiểu cũ (khác kit `tm`), đổi diện mạo cần người dùng duyệt; cụm nút trang chủ ở 390 px còn nằm giữa màn; popup Thu Hoạch dùng nền giấy phẳng che cả sân khấu; bẫy tiêu điểm trong hộp thoại chưa có.
- **Server:** vòng bơm trận idle có ngân sách 8 ms mỗi nhịp; đo lại trên server sạch với 100 bot: p95 11,2 ms, max 13,1 ms. Số 39 ms / 630 ms của soak 30 phút đo lúc máy tải: cần một lượt soak trên máy rảnh để chốt (`release.md`).
- **Hiệu năng chưa đo:** GPU tích hợp, WebGL2 thật, điện thoại 390 px, VRAM, trận Ải Chủ trong cổng đo (`--boss 1` của kịch bản chưa vào được trận Ải Chủ ở chế độ đo), treo máy 8 giờ (đã đo 90 phút sau khi vá rò bộ nhớ: heap không tăng, xem `release.md`).
- **Tương thích:** chưa thử Safari macOS/iOS thật và Firefox WebGPU thật; chưa có Client ID Google thật để kiểm đăng nhập qua HTTPS.
- **Dọn dẹp chờ quyết định** (cleanup-plan): xóa asset mồ côi trên R2 (D7).
- **Quy trình:** không có cổng CI tự chạy (workflow GitHub chạy tay); mỗi PR chạy typecheck, lint và test của vùng sửa ở máy rồi qua reviewer.
- Chưa có `apps/admin`, bang hội, giao dịch tự do giữa người chơi (chỉ có quà tặng nhỏ, xem `idle-design.md`).

## Khác với spec ban đầu (chấp nhận có chủ ý)

- Không dùng ECS, Rapier, VAT hay Web Worker cho mô phỏng: trận idle là mô phỏng "hai dải" trừu tượng chạy ở server, 3D chỉ để trình bày.
- Bảng DB quản lý bằng DDL viết tay + `DATA_VERSION` trong `apps/server/src/db.ts` (không dùng `drizzle-kit migrate`); cột của hệ đã gỡ không xóa, chỉ ngừng đọc/ghi.
- Dữ liệu Ải, Ải Chủ, Đồ Phổ nằm trong bundle client có chủ đích (server vẫn quyết định kết quả); `loot.json` chỉ ở server.
