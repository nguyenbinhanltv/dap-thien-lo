# Diễn Võ Trường: bàn cân bằng và sân boss (V2e)

> Sổ tay tham chiếu hiện hành cho công cụ cân bằng, sân boss, kênh `C.GM`/`S.GM` và trạng thái cân bằng.
>
> Toàn bộ bảng đo chi tiết ngày 28/11 (`fight:check --elites`, `--dps`, `--bossphases`, các phương án what-if, kết quả chỉnh #880 và 5 boss) đã tách sang [`docs/logs/2026-11-28-dien-vo-can-bang-log.md`](../logs/2026-11-28-dien-vo-can-bang-log.md).

Mọi lệnh ở đây chỉ dành cho tài khoản thử (`AUTH_DEV_BYPASS`) hoặc chạy mô phỏng ngoài game; **không đổi luật game**, hàng rào phòng tập (apps/server/src/game/practice.ts (đã gỡ W3a)) hoàn trả nhân vật khi rời phòng.

Mã nguồn chính: apps/server/src/game/gm/meter.ts (đã gỡ W3a), apps/server/src/game/gm/index.ts (đã gỡ W3a), apps/server/src/game/gm/list.ts (đã gỡ W3a), apps/server/src/tools/fightCheck.ts (đã gỡ W3a), apps/server/src/tools/leashCheck.ts (đã gỡ W3a), `packages/content/src/simparts/common.ts`; test: apps/server/src/game/gmlab.test.ts (đã gỡ W3a), `gmrpc.test.ts`, `gmaudit.test.ts`, `leash.test.ts`.

---

## 1. Bộ lệnh đo sát thương, hình nộm & sân boss

| Lệnh | Tác dụng |
| --- | --- |
| `/gm dps [start\|stop]` | Đồng hồ sát thương thực tại `MonsterSystem.damageMonster` (gồm khắc chế, nội tại, ấn, phá thế, giáp, phản đòn): in tổng, DPS, tỉ lệ bạo kích, phân rã từng chiêu và thời gian hạ từng quái. |
| `/gm dummy [id quái] [cấp] \| off` | (Chỉ `dien_vo`) Đặt 1 hình nộm đứng yên, khóa máu, tự hồi đầy khi cạn để đo TTK lặp lại (mặc định `mon_soi_xam`, cấp = cấp mình). |
| `/gm boss <id> [cấp]` | Gọi boss/tinh anh vào hố boss, AI chạy thật, mình bất tử, đo từ 0; bỏ trống id để xem danh sách. |
| `/gm phase <n> \| off` | Ép boss vào pha `n` (0 = pha đầu) đúng đường trận thật và khóa pha; `off` bỏ khóa. |
| `/gm hp <pct>` | Tua máu quái quanh mình về `pct%` (tự cập nhật pha nếu không khóa pha). |
| `/gm cast <loại> [loop] \| off` | Ép quái gọi chiêu ngay (`chant`, `sweep`, `slam`, `caster`, `line`, `leap`, `charge`, `burrow`, `summon`, `reflect`, `reveal`); `loop` lặp mỗi ~1,2 s. |
| `/gm preset <kiem\|hophap\|dansu> <cấp> [phẩm 0-5] [chiêu 1-5]` | Dựng nhanh nhân vật đúng đồ theo mốc (nhiệm vụ dưới cấp 15, bộ bậc 1–6 từ cấp 15–32, phẩm mặc định 2, chiêu cấp 1, nhánh đầu tiên mỗi mốc, tắt `free`) để chơi thử cân bằng giống điều kiện `fight:check`. |

Giao diện cho nhóm lệnh này đã gắn tại F3 → Diễn Võ → nhóm con **Cân bằng** (bảng F3 cũ `DebugPanel.tsx` đã gỡ ở D2 01/12, nay là Lab v2 `ui/lab/v2/`).

---

## 2. Kênh GM có cấu trúc (`C.GM` / `S.GM`)

Chạy song song với `/gm …` qua chat, không bị giới hạn chat 800 ms, trả JSON có cấu trúc cho bảng F3 và cửa sổ Lệnh GM (`apps/client/src/game/debug/gmRpc.ts`). Chỉ tài khoản thử (`p.dev`); tài khoản thường bị bỏ qua im lặng.

- Kiểu dùng chung: `packages/shared/src/protocol.ts` (`GmRequest`, `GmReply`, `GmState`, `GmListResult`). Server: apps/server/src/game/sim.ts (đã gỡ W3a) (`onGm`), apps/server/src/game/gm/index.ts (đã gỡ W3a) (`exec`, `state`), apps/server/src/game/gm/list.ts (đã gỡ W3a) (`gmList`), đăng ký ở apps/server/src/rooms/base.ts (đã gỡ W3a).
- **Yêu cầu (`C.GM`):**
  - `{ r, a: ['level', '20'] }` — chạy lệnh GM (không có `/gm`, tối đa 8 từ × 64 ký tự).
  - `{ r, q: 'state' }` — lấy `GmState` (cấp, level, `practice`, công pháp, nhánh, sao, các công tắc, quái đã gọi).
  - `{ r, q: 'list', k, f?, n? }` — lấy danh sách id có lọc không dấu (`k`: `mon, boss, item, weapon, skin, skill, method, set, art, place, quest, scene, branch, level`; `n ≤ 200`). Lưu ý: danh sách `place` chỉ server biết.
- **Trả lời (`S.GM`):** `{ r, ok, e?, m, d?, st? }` (`e`: `unknown | usage | bad | fail | rate`, giới hạn giãn 40 ms). Mọi lệnh thành công đều trả dữ liệu có cấu trúc trong `d` (kiểm bằng apps/server/src/game/gmaudit.test.ts (đã gỡ W3a)).
- Kiểm bảo mật: `SECURITY_ONLY=gm pnpm --filter @dtl/bot-client security` (apps/bot-client/src/security/gm.ts (đã gỡ W3a)).

---

## 3. Công cụ đo ngoài game (`fight:check` & `leash:check`)

- **Đo tinh anh / DPS / pha boss (apps/server/src/tools/fightCheck.ts (đã gỡ W3a)):**
  - `pnpm --filter @dtl/server fight:check --elites [--runs 3] [--strict]` — đánh đơn mọi tinh anh × 9 hướng tu (mục tiêu 18–40 s).
  - `pnpm --filter @dtl/server fight:check --dps [giây]` — đo DPS 9 hướng tu trên hình nộm theo cấp so với trung vị.
  - `pnpm --filter @dtl/server fight:check --bossphases [--only-boss <ids>]` — đo thời gian từng pha của toàn bộ 27 boss.
- **Phép thử quái bỏ đuổi & kẹt vật cản (apps/server/src/tools/leashCheck.ts (đã gỡ W3a)):**
  - `pnpm --filter @dtl/server leash:check [--levels ...] [--per 3] [--practice] [--strict]` — thử kéo chạy, dắt đi, và 8 hướng.
  - Kết quả 28/11 (sau khi thêm `returnStalled` trong apps/server/src/game/monsters/tickMonster.ts (đã gỡ W3a)): **69 loại quái trên 7 bản đồ chính và 92 loại gọi trong `dien_vo` đều 0 lỗi kẹt**.

---

## 4. Hiện trạng cân bằng & Việc còn mở (tính đến 28/11)

- **Đã áp dụng (28/11):**
  - Chỉnh cân bằng Kiếm tu vượt trung vị từ cấp 10 (**#880**, phương án A×0,85 từ cấp 8 + B nhẹ), sửa mô hình `CLEAVE_EXTRA` trong `sim:progress` (tính theo số mục tiêu thực, tinh anh = 0), sửa bot `fight:check` biết cấp sao Cổ Thần.
  - Tăng `hpMul` cho **5 boss hạ quá nhanh** (người dùng duyệt): `boss_thach_tam_khoi_vuong` 26→78, `boss_kiem_khoi` 32→56, `boss_huyet_lang_vuong` 37→55, `boss_xich_tan_cu_khoi` 40→60, `boss_tu_nhan_ma_tuong` 45→58.
  - Xác nhận bằng server sim: 16 chiêu quái đo ở `dien-vo-truong.md` đều có bán kính/hình khớp `ai` của server (không có lệch dữ liệu server).
- **Còn mở (chờ chơi thử hoặc quyết định):**
  1. **Mâu thuẫn Đan sư & Thể tu (khuyến nghị giữ nguyên, chưa buff):** `fight:check --dps` đơn mục tiêu xếp Đan sư 0,61–0,68× trung vị và Thể tu 0,76–0,87× ở cấp 23–47, trong khi `sim:progress` xếp Đan sư nhanh nhất (NK15 3,01 giờ vs Kiếm tu 3,50 giờ) do giả định `POISON_MOBS = 2` và tư thế. Mọi phương án buff đều tạo 8–27 lỗi sim; cần chơi thử bằng tay (`/gm preset dansu|hophap 10|16|31`) để hiệu chỉnh mô hình sim trước.
  2. **2 lỗi mềm `sim:progress` sau #880:** `itm_tram_ta_kiem` cường hóa +5 tốn 1,23 giờ (ngưỡng 1,2) và Kiếm tu mất 62% máu (ngưỡng 60%) trước `elite_hoi_giac_cu_thu` cấp 28 — khuyến nghị nới nhẹ ngưỡng mềm thay vì đổi kinh tế cả game.
  3. **Boss chưa chốt:** `boss_thon_mach_ngo_cong_vuong` (pha 3 ngắn 3–8 s) chưa nằm trong đợt tăng máu 5 boss; 6 boss cơ chế cuối game (`thu_khich_duc_chu`, `hu_anh_chu`, `phu_chu`, `kieu_thu`, `dinh_linh`, `kim_da_ma_hau`) chưa đo được TTK thật vì bot không chơi cơ chế.
