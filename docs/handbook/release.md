# Phát hành cho nhóm bạn (P8 / G5)

Trang vận hành: đưa game idle lên một VPS, mời bạn bè, sao lưu và cập nhật. Đo đạc ngày 2026-11-30 ở cuối trang. **Chưa có gì được deploy**; mọi bước dưới đây do người dùng chạy (VPS, tên miền, Google Client ID đều cần tài khoản của người dùng).

## 1. Người dùng cần chuẩn bị

| Việc | Ghi chú |
| --- | --- |
| VPS Linux nhỏ (1–2 vCPU, 1–2 GB RAM đủ: 100 bot idle chỉ tốn ~190 MB RSS, CPU ~6%) | Node.js 24, pnpm 10, một reverse proxy có HTTPS (Caddy/nginx) |
| Tên miền + HTTPS | Đăng nhập Google và WebSocket `wss://` bắt buộc HTTPS |
| Google OAuth Client ID (Web application) | Console Google Cloud → Credentials; thêm `https://<miền>` vào Authorized JavaScript origins. Không cần client secret (server chỉ kiểm ID token) |
| Danh sách email Google của bạn bè | Thêm bằng `pnpm invite add a@gmail.com b@gmail.com` |
| Bucket R2 + `VITE_ASSET_BASE` | Asset nhị phân (GLB/KTX2/webp/âm thanh) nằm trên R2, không có trong bản build |
| Nơi chép sao lưu ra ngoài máy | `rclone`/`scp` tới nơi khác VPS |
| Quyết định đường vào idle | Đã chốt: bản build vào thẳng idle (mục 5) |

## 2. Dựng bản build

```
pnpm install --frozen-lockfile
pnpm assets:pull                 # chỉ khi cần file nhị phân để build cục bộ; bản phát hành đọc từ R2
VITE_GOOGLE_CLIENT_ID=<client id> VITE_ASSET_BASE=https://<cdn> pnpm build
```

`pnpm build` ghi `apps/client/dist`; server tự phục vụ thư mục này (cùng cổng với WebSocket), nên chỉ cần một tiến trình. Kích thước (2026-11-30): JS/CSS 6,8 MB thô → **1,28 MB brotli / 1,62 MB gzip**; chunk chính `index-*.js` 4,6 MB → 1,1 MB. Server nén theo `Accept-Encoding` (br ưu tiên), có `ETag`/304; chỉ file có băm trong tên mới `immutable` 1 năm, `index.html` và manifest không băm là `no-cache` (nên cập nhật bản mới không bị kẹt cache).

## 3. Chạy server (production)

Tạo `apps/server/.env.local` (xem `apps/server/.env.example`):

```
NODE_ENV=production
PORT=2567
GOOGLE_CLIENT_ID=<client id>
TRUST_PROXY=1                 # chỉ khi đứng sau reverse proxy của mình
DB_FILE=<đường dẫn DB> # ngoài thư mục repo để git pull không đụng
IDLE_PVP_SECRET=<chuỗi ngẫu nhiên dài, giữ cố định>
```

- **`IDLE_PVP_SECRET` bắt buộc ở production** (≥ 16 ký tự; Q5): thiếu hoặc quá ngắn thì server KHÔNG khởi động (`productionIssues` trong `apps/server/src/config.ts`, gọi ở đầu `index.ts`). Cũng bắt buộc `GOOGLE_CLIENT_ID`. Cảnh báo (không chặn): `OPEN_INVITE=1`, `TRUST_PROXY` chưa bật, các cờ dev bị bỏ qua. `IDLE_ENABLED=0` thì không cần secret.
- **Không bao giờ bật** `AUTH_DEV_BYPASS`, `IDLE_DEV_GM`, `OPEN_INVITE`, `RATE_LIMIT_EXEMPT`. Server đã tự tắt `AUTH_DEV_BYPASS`/`IDLE_DEV_GM` khi `NODE_ENV=production` hoặc có `GOOGLE_CLIENT_ID` (test: `apps/server/src/releaseGuards.test.ts`), nhưng đừng dựa vào đó.
- Chạy: `pnpm start` (= `tsx src/index.ts`). Dùng systemd (`Restart=always`) hoặc pm2 để tự dựng lại.
- Reverse proxy chuyển cả HTTP lẫn WebSocket (`Upgrade`) tới `127.0.0.1:2567`. Với Caddy: `reverse_proxy 127.0.0.1:2567`.
- `GET /health` trả JSON: `online`, `idle.{sessions,farming,battles,avgBattleMs,pump.{p95,max}}`, `proc.{rssMB,heapMB,cpuPct}`. Chỉ có khi gọi từ loopback thật (không có `X-Forwarded-For`) hoặc kèm token: đặt `HEALTH_TOKEN=<chuỗi>` rồi gọi với header `x-health-token: <chuỗi>` (hoặc `?token=`). Gọi công khai qua proxy chỉ trả `{"ok":true}` (đủ cho uptime check). `cpuPct` là trung bình từ lần gọi `/health` trước, nên tự gọi bằng cron sẽ làm số này lệch.
- Giới hạn: POST `/matchmake` và bắt tay WebSocket theo IP (burst 40, 20/phút; `RATE_LIMIT_*`); mỗi client idle 20 tin dồn + 8 tin/giây, 30 tin hỏng thì bị ngắt. Một nhân vật chỉ giữ một phiên (đăng nhập đôi thì phiên cũ bị đá, mã 4002).

## 4. Mời bạn bè (đăng nhập Google)

Luồng: client lấy ID token Google → server `verifyIdToken` (đúng audience, `email_verified`) → email (chữ thường) phải nằm trong bảng `invites` (trừ khi `OPEN_INVITE=1`). Không có token Google hợp lệ thì không dựng được room (xác thực ở `static onAuth`).

```
pnpm invite add ban1@gmail.com ban2@gmail.com
pnpm invite list
pnpm invite remove ban1@gmail.com
```

Chạy với cùng `DB_FILE` của server (đặt biến môi trường khi gọi). Người chưa được mời gặp lỗi `not_invited`.

## 5. Đường vào idle (đã làm, người dùng duyệt 2026-11-30)

Bản `pnpm build` vào thẳng idle: `apps/client/.env.production` đặt `VITE_DEFAULT_GAME=idle`, và `apps/client/src/base/flags.ts` tính `sandbox = (q.get('game') ?? VITE_DEFAULT_GAME ?? 'idle') === 'sandbox'` (`?game=old` đã bỏ 01/12). Bạn bè chỉ cần mở `https://<miền>/`. `?game=sandbox` ép về game cũ để QA. Từ 30/11 `pnpm dev` cũng mặc định idle (không đặt biến thì `readFlags` coi là idle; đặt `VITE_DEFAULT_GAME=sandbox` thì về Sandbox). Muốn bản build giữ game cũ: `VITE_DEFAULT_GAME=sandbox pnpm build` (biến môi trường thật ghi đè file). Sau G3 sẽ gỡ cờ và để idle là mặc định (đợt X).

## 6. Sao lưu và khôi phục

DB là SQLite (WAL) ở `DB_FILE` (dưới đây `$DTL_DB` là đường dẫn đó); sổ cái (`ledger`) nằm cùng DB.

```
pnpm db:backup --db $DTL_DB --dir /var/backups/dtl --keep 14
```

Dùng `VACUUM INTO` (nhất quán khi server đang chạy), kiểm `integrity_check`, đặt tên `game.<UTC YYYYMMDD-HHMMSS>.db`, xóa bản cũ quá `--keep`. Cron (mỗi 6 giờ, rồi chép ra ngoài máy):

```
0 */6 * * *  cd /srv/dtl && pnpm db:backup --db $DTL_DB --dir /var/backups/dtl --keep 28 && rclone copy /var/backups/dtl remote:dtl-backups
```

**Khôi phục:** tắt server → chép bản sao lưu đè `DB_FILE` (xóa `game.db-wal` và `game.db-shm` nếu còn) → `DB_FILE=… pnpm ledger:check` phải in "Sổ cái khớp" → bật server. Nên thử khôi phục vào máy khác một lần trước khi cần thật.

`pnpm ledger:check` (đặt `DB_FILE`) chạy được bất cứ lúc nào, kể cả khi server mở; nên chạy sau mỗi lần cập nhật lớn.

## 7. Cập nhật phiên bản

1. `git pull` (hoặc `git fetch && git merge --ff-only origin/main`).
2. `pnpm install --frozen-lockfile`.
3. `pnpm db:backup …` trước (schema có migration cộng thêm khi khởi động).
4. `pnpm build` (cùng `VITE_*` như lần trước).
5. Khởi động lại tiến trình server (người chơi tự nối lại; phiên idle được lưu theo từng lần commit, trận đang cày không mất tiền thưởng đã trao).
6. `curl https://<miền>/health` và vào thử bằng một tài khoản bạn bè.

Reset tiến trình (chỉ khi cố ý): `pnpm idle:reset --db <file> [--apply]` (mặc định chạy thử, có sao lưu trước).

## 8. Kết quả kiểm tra trước phát hành (2026-11-30)

**Tải 100 bot idle** (`pnpm bots --idle --gm-idle --count 100 --duration 300`, máy dev, SQLite thật): 100/100 vào, 2622 trận. Bơm trận (500 ms/nhịp) p95 14 ms, đỉnh 445 ms một lần khi cả 100 bot bắt đầu cày cùng lúc; RSS 150 → 188 MB, CPU ~4–8%, 0,2–1,1 KB/s mỗi bot. Độ trễ phản hồi p50 1–4 ms, p95 ≤ 11 ms (riêng lúc vào ồ ạt `farm.start` p95 128 ms, `gm` 76 ms; đỉnh hiếm ~600 ms trùng nhịp đỉnh của bơm). `pnpm ledger:check`: 106 nhân vật, 6461 dòng sổ cái, khớp. Bot chủ yếu bấm các tin bị từ chối hợp lệ (`locked`/`gate`) ở Ải Chủ, rèn, Luận Đạo: tuy vậy mọi đường tin đều chạy qua `parseIdleMsg` + token bucket; đường thưởng thật (cày, Tháp) có sổ cái.

**Trình duyệt** (`cd tools/perf && pnpm exec tsx src/idlebrowsers.ts --url http://localhost:2567 [--query renderer=webgl2]`; Playwright Chromium, Firefox, WebKit 26.6 thay Safari): cả ba vào được shell idle, chọn hướng tu, HUD trận, 5 tab (Nâng cấp, Trang bị, Luyện Bảo, Thí Luyện, Luận Đạo), ảnh đúng. Máy không GPU nên cả ba tự lùi **WebGL2**; ép `?renderer=webgl2` cũng đạt. Lỗi duy nhất: WebKit in `Wrong protocol for WebSocket '[object Object]'` — colyseus.js thử `new WebSocket(url, {headers})` trước rồi lùi sang kiểu trình duyệt; kết nối vẫn thành công, vô hại (lỗi nằm ở thư viện, không sửa). Chưa thử Safari thật/iOS (không có thiết bị).

**Bảo mật đã soát:** Google token (audience, `email_verified`, danh sách mời) và chốt chặn production có test; idle: reqId tăng dần + cửa sổ (chống phát lại), `parseIdleMsg`, token bucket; `/matchmake`+WS rate limit theo IP; `loot.json` không lọt bundle (`no-server-data.test.ts`, và grep `dist`). Dữ liệu idle (Ải, Ải Chủ `chance: 1`, Đồ Phổ) có trong bundle client chủ đích vì UI hiển thị; không phải bảng rơi ngẫu nhiên.

## 9. Việc còn mở

- Người dùng: VPS, tên miền/HTTPS, Google Client ID, email mời, R2/`VITE_ASSET_BASE`, nơi sao lưu ngoài máy, quyết định mục 5.
- Chưa đo ở mạng thật (độ trễ ở ngoài loopback), chưa đo tải client thật (GPU), chưa thử Safari thật.
- Giám sát: chưa có cảnh báo; tối thiểu dùng uptime check gọi `/health`.

## Diễn tập sao lưu → khôi phục (Q5, 01/12/2026)

- Thực hiện trên DB dev đã chạy bộ bot bảo mật (33 nhân vật, 108 dòng sổ cái): `pnpm db:backup --db <DB> --dir <thư mục> --keep 3` (0,2 MB, `integrity_check` ok) → chép bản sao lưu sang file mới → `DB_FILE=<file mới> pnpm ledger:check` in "Sổ cái khớp". Mất khoảng vài giây.
- Test tự động (chạy trong `pnpm --filter @dtl/server test`): `apps/server/src/idledb/idledb.test.ts` mục "Q5: migration v8 → hiện tại và diễn tập sao lưu/khôi phục": DB `user_version` 8 mở bằng mã hiện tại lên `DATA_VERSION` 9, giữ dữ liệu, `auditLedger` không lệch; sao lưu rồi khôi phục giữ nguyên số dư/sổ cái và không chứa thay đổi sau sao lưu.
- Bộ bảo mật đầy đủ `pnpm --filter @dtl/bot-client security` (cổng riêng, DB mới, không `RATE_LIMIT_EXEMPT`): 232 mục ĐẠT.

## Soak 100 bot idle, 30 phút (Q5, 01/12/2026)

`pnpm bots --idle --count 100 --duration 1800` (cày → rèn → Thiên Tháp → Ải Chủ → Luận Đạo → Thu Hoạch, không GM) vào server dev cổng riêng, DB mới, `RATE_LIMIT_EXEMPT=loopback`, máy dev có giữ `perf.lock`.

| Chỉ số | Kết quả |
| --- | --- |
| Phiên | 100/100 giữ đủ 30 phút, không rớt |
| Trận mô phỏng | 3.490 trận, trung bình 0,57 ms/trận |
| Bơm idle (`/health` → `idle.pump`) | p95 39 ms, max 630 ms (một đỉnh; p95 các cửa sổ 30–38 ms) |
| Độ trễ phản hồi | p50 1 ms, p95 2–3 ms mọi loại tin (farm.start p95 13 ms); max 372–620 ms |
| RSS | 134 MB (đầu) → 204 MB (phút 15) → 256 MB (phút 25) → 263–265 MB (phút 28–30, đã đi ngang), CPU 0–4% |
| Băng thông | 0,6–1,0 KB/s/bot |
| Dòng `refId` (bot + server) | 0 |
| Sổ cái | `pnpm ledger:check`: 100 nhân vật, 13.064 dòng, "Sổ cái khớp" |

Ghi chú: 42.889 "phản hồi lỗi" là từ chối hợp lệ (cổng cấp/khóa) do bot không dùng GM, đúng thiết kế. RSS tăng dần rồi phẳng ở ~265 MB; cần soak dài hơn (2 giờ) nếu muốn khẳng định không rò bộ nhớ. Ngưỡng 25 ms của skill `perf-budget` là tick server (`pnpm perf:server`), không phải nhịp bơm idle; nhịp bơm p95 39 ms ở cửa sổ cuối khi 100 bot cùng bơm trên máy dev dùng chung, cần theo dõi nếu tăng.

## Treo máy client 110 phút và rò bộ nhớ (vòng lặp chất lượng, 01/12/2026)

Một tab Chrome (WebGPU, 1280×720) mở bản `pnpm build` trên server riêng, một trận idle cấp 40 chạy liên tục, lấy mẫu 5 phút/lần (`performance.memory`, `__game.info()`).

| | Heap JS đầu → cuối | Xu hướng | Texture / geometry | FPS | Lỗi console |
| --- | --- | --- | --- | --- | --- |
| `main` trước #1217, 110 phút | 164 → 597 MB | +3,94 MB/phút, đều | 75 / 172, không đổi | 103–105 | 0 |
| Sau #1217, 90 phút | 147 → 155 MB | dao động 144–170 MB, không tăng | 76 / 173, không đổi | 104–120 | 0 |

Nguyên nhân rò: three r178 `WebGPURenderer` chỉ giải phóng `RenderObject` của một mesh khi material hoặc geometry của nó bắn `dispose`; quái và vỏ viền mực là bản sao dùng chung cả hai nên không bao giờ được giải phóng, kéo theo mesh, skeleton và cây xương của mọi con quái đã chết. Vá ở `apps/client/src/render/renderObjectRelease.ts` (gọi từ `SkinnedCharacter.dispose()` và `InkHulls.release()`; shader và pipeline dùng chung được ghim để đợt quái sau không phải dựng lại). Bản vá dựa vào trường nội bộ của three r178: **nâng three thì phải chạy lại phép đo này**. Chưa đo: treo máy 8 giờ, điện thoại, WebGL2.

Cách đo nhanh (vài phút): ép GC qua CDP (`HeapProfiler.collectGarbage`) rồi đọc heap mỗi phút; trận idle phải phẳng. Không giữ tham chiếu gỡ lỗi tới vật thể của game trên `window` trong lúc đo (chúng giữ vật thể sống và tạo rò giả).

## Nhịp bơm idle đo lại trên server sạch (01/12/2026)

`pnpm bots --idle --count 100 --duration 110` vào một server không watch, DB mới, không có tiến trình đo nào khác dùng server đó: bơm p95 **11,2 ms**, max **13,1 ms**; mỗi trận khoảng 1,4 ms (mô phỏng 0,6 + ghi DB 0,4 + gửi tin 0,35). Nhịp bị chặn bởi ngân sách 8 ms mỗi nhịp của `IdleService.tick` cộng một trận. Số p95 39 ms / max 630 ms ở mục soak 30 phút bên trên đo lúc máy đang tải (và lần chạy trên server dev có watch của tôi cho p95 22 ms, max 139 ms với đúng số bot đó), nên chưa coi là số của server; cần một lượt soak 30 phút trên máy rảnh để chốt.

## Migration DB v12 (W3c, 01/12): bỏ bảng/cột MMORPG

Lần khởi động đầu sau khi cập nhật, `openDb` tự sao lưu (VACUUM INTO, kiểm integrity) vào `<thư mục DB>/backup/<tên>.pre-drop-mmorpg-<giờ>.db` rồi bỏ bảng `branches`, `practice_snap` và cột `characters.quests|tele|bk` trong một transaction (idempotent, ghi `idle_meta.mmorpg_drop_v12`). KHÔNG đụng `ledger` và kho idle `items`/`materials`/`blueprints` (idle dùng). DB cũ hơn v10 không còn được nâng tự động (đã gỡ migration v1–v6). Khôi phục: tắt server, chép bản sao lưu đè `game.db` (xóa `game.db-wal`/`-shm`).
