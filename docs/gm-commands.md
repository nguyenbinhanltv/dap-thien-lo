# Bảng lệnh GM (chỉ tài khoản thử)

Chỉ **tài khoản thử** (đăng nhập thử khi server bật `AUTH_DEV_BYPASS=1`) dùng được; tài khoản thật bị server bỏ qua im lặng (`p.dev`). Gõ trong ô chat (`/gm ...`) hoặc dùng **cửa sổ Lệnh GM** ở bảng `F3` → **Diễn Võ** → **Lệnh GM** (gửi qua kênh có cấu trúc `C.GM`/`S.GM`, xem `docs/handbook/dien-vo-can-bang.md`).

Chuỗi trợ giúp từng lệnh nằm ở i18n `gm.cmd.<lệnh>`; danh sách nhóm ở `apps/server/src/game/gm/tools.ts` (`GM_GROUPS`), định nghĩa nút UI ở `apps/client/src/ui/lab/gmCommands.ts`. Playtest luôn tắt tiếng với `?mute=1`.

## Quy tắc

- **Server quyết định.** Mọi thay đổi vật phẩm/linh thạch (`kit`, `preset`, `outfit`, `set`, `weapon`, `skin`, `give`, `roll`, `bag`) chạy trong **1 transaction** SQLite có ghi `ledger`; `pnpm ledger:check` luôn khớp.
- Khi vào Diễn Võ Trường (`/gm dvt`), nhân vật được chụp vào `practice_snap` và khôi phục nguyên trạng lúc rời phòng.
- Test: `apps/server/src/testflags.test.ts`, `gmlab.test.ts`, `gmrpc.test.ts`, `gmaudit.test.ts`; bài bảo mật: `SECURITY_ONLY=gm pnpm --filter @dtl/bot-client security`.

## Bảng lệnh

### Nhân vật

| Lệnh | Cú pháp, ý nghĩa | Ví dụ |
| --- | --- | --- |
| `help` | `/gm help [lệnh]` — liệt kê lệnh, cú pháp, ví dụ. | `/gm help kit` |
| `level` | `/gm level <1-47>` — đặt cấp (trần hiện tại `MAX_LEVEL = 47`). | `/gm level 30` |
| `realm` | `/gm realm <mã cảnh giới>` — đặt cảnh giới (`nk1…nk15`, `tc1…tc4`, `kd1…`, `na1…`, `ht1…`, `ab1…`, `vd1…`, `ah1…`, `dt1…`). | `/gm realm kd1` |
| `dao` | `/gm dao <id đạo>` — chọn Đạo (từ Vấn Đỉnh cấp 36). | `/gm dao kiem_dao` |
| `kieu` | `/gm kieu <0-9>` — đặt số cầu Cửu Kiều đã qua (tự cập nhật trần cấp). | `/gm kieu 3` |
| `stars` | `/gm stars <0-9>` — đặt số sao Cổ Thần (Nhất Tinh → Cửu Tinh). | `/gm stars 5` |
| `trib` | `/gm trib <id kiếp> [ải]` — độ kiếp ngay (`truc_co`, `ket_dan`, `nguyen_anh`, `hoa_than`, `anh_bien`, `van_dinh`, `am_hu`, `duong_thuc`, `ngu_suy [1..5]`, `huyen_ngoai\|huyen_noi\|huyen_hon [1..3]`). | `/gm trib ngu_suy 3` |
| `xp` | `/gm xp <n>` — cộng tu vi. | `/gm xp 5000` |
| `gold` | `/gm gold <n>` — cộng linh thạch. | `/gm gold 100000` |
| `god` | `/gm god [on\|off]` — bất tử. | `/gm god on` |
| `heal` | `/gm heal` — hồi đầy khí huyết, linh lực. | `/gm heal` |
| `die` | `/gm die` — chết ngay (thử hồi sinh). | `/gm die` |
| `charge` | `/gm charge [0-100]` — đặt vòng sạc chiêu tối thượng. | `/gm charge 100` |
| `res` | `/gm res [n]` — đặt tài nguyên riêng của công pháp (bỏ trống = đầy). | `/gm res 3` |
| `branch` | `/gm branch <mốc 16\|20\|24\|28> <id>` hoặc `branch reset` — chọn hoặc xóa nhánh công pháp. | `/gm branch 16 pha_mach` |
| `cd` | `/gm cd` — xóa hồi chiêu, GCD, hồi thần thức. | `/gm cd` |
| `free` | `/gm free [on\|off]` — chiêu không hồi, linh lực luôn đầy. | `/gm free on` |
| `dye` | `/gm dye <id màu>` — đổi màu áo. | `/gm dye attire_sect` |
| `build` | `/gm build <công pháp> [cấp]` — dựng nhân vật thử một nút (chiêu tối đa, bật `free`). | `/gm build lac_kiem_quyet 30` |
| `preset` | `/gm preset <kiem\|hophap\|dansu> <cấp> [phẩm 0-5] [chiêu 1-5]` — dựng nhân vật đúng mốc cân bằng (có đồ theo mốc, tắt `free`). | `/gm preset dansu 16` |

### Kỹ năng

| Lệnh | Cú pháp, ý nghĩa | Ví dụ |
| --- | --- | --- |
| `skills` | `/gm skills list\|max\|all` — liệt kê chiêu, nâng tối đa công pháp hiện tại hoặc mọi công pháp. | `/gm skills all` |
| `learn` | `/gm learn <id chiêu> [cấp 1-5]` — chuyển sang công pháp của chiêu, mở và đặt cấp. | `/gm learn skl_kiem_khi_tram 5` |
| `method` | `/gm method <id công pháp> [cấp chiêu]` — chọn công pháp (tự ghi lĩnh ngộ với 6 hướng mở rộng). | `/gm method dan_hon_kinh 5` |
| `variant` | `/gm variant <id chiêu> a\|b` — chọn biến thức A/B. | `/gm variant skl_kiem_khi_tram a` |

### Đồ, Trang phục & Vũ khí

| Lệnh | Cú pháp, ý nghĩa | Ví dụ |
| --- | --- | --- |
| `find` | `/gm find <từ khóa>` — tìm không dấu id vật phẩm, chiêu, bộ, quái, công pháp (tối đa 30). | `/gm find liet mach` |
| `kit` | `/gm kit <bậc 1-6> <kiem\|hophap\|dansu> [+N] [m\|f]` — mặc trọn bộ theo bậc (`TIER_OPEN = 6`) phẩm cao nhất + kiếm + pháp bảo. | `/gm kit 5 kiem +10 m` |
| `roll` | `/gm roll <mẫu> [phẩm 0-5] [ilvl]` — roll một món vào túi (phẩm 5 = Thần phẩm). | `/gm roll itm_liet_mach_kiem 5` |
| `set` | `/gm set <id bộ\|list\|off> [số món]` — mặc bộ trang bị hoặc cởi hết. | `/gm set set_tinh_khuyet 4` |
| `plus` | `/gm plus <0-10> [ô]` — đặt cấp cường hóa món đang mặc (mặc định `weapon`). | `/gm plus 10 weapon` |
| `art` | `/gm art <id pháp bảo\|off> [cấp 1-5]` — đeo hoặc tháo pháp bảo. | `/gm art itm_thanh_lien_an 5` |
| `give` | `/gm give <id> [n]` — thêm vật phẩm vào túi. | `/gm give itm_pha_canh_dan 3` |
| `bag` | `/gm bag clear\|sort` — dọn ô không khóa hoặc xếp lại túi. | `/gm bag sort` |
| `outfit` | `/gm outfit <id bộ\|list\|off> [m\|f]` — mặc bộ trang phục theo id. | `/gm outfit set_liet_mach f` |
| `weapon` | `/gm weapon <id\|list> [+N]` — cầm kiếm theo id (`+10` hiện dạng cuối). | `/gm weapon itm_liet_mach_kiem +10` |
| `skin` | `/gm skin <id\|list\|off>` — mặc skin vào ô ngoại hình (không cộng chỉ số). | `/gm skin itm_skin_varkessa` |

### Bản đồ, Di chuyển & Nhiệm vụ

| Lệnh | Cú pháp, ý nghĩa | Ví dụ |
| --- | --- | --- |
| `dvt` | `/gm dvt [khóa]` — vào/ra Diễn Võ Trường (có khóa để vào phòng tập chung tối đa 60 người). | `/gm dvt` |
| `tp` | `/gm tp <x z\|địa điểm>` — dịch chuyển theo tọa độ hoặc điểm đặt tên (`places.json`). | `/gm tp boss` |
| `tele` | `/gm tele all\|none\|cd\|<id trận>` — mở/khóa Truyền Tống Trận hoặc xóa hồi. | `/gm tele all` |
| `qdone` | `/gm qdone <id nhiệm vụ\|chuong2…>` — ghi nhiệm vụ đã xong. | `/gm qdone chuong2` |
| `qev` | `/gm qev <loại> [đích] [n]` — bắn sự kiện nhiệm vụ (`dungeon`, `touch`, `scan`...). | `/gm qev dungeon phuc_mach_quat` |

### Quái, Phòng tập & Cân bằng

| Lệnh | Cú pháp, ý nghĩa | Ví dụ |
| --- | --- | --- |
| `spawn` | `/gm spawn <id quái\|boss\|clear> [n ≤ 20]` — gọi quái trước mặt hoặc dọn quái đã gọi. | `/gm spawn boss_han_giao 1` |
| `killall` | `/gm killall` — hạ quái trong 40 m. | `/gm killall` |
| `hurt` / `hp` | `/gm hurt <pct>` · `/gm hp <pct>` — đặt máu quái quanh mình về `pct%` (`hp` hỗ trợ tua lên/xuống và cập nhật pha). | `/gm hp 30` |
| `freeze` / `lockhp` / `face` | Đóng băng quái (`freeze`), khóa máu không dưới 1 (`lockhp`), xoay quái đứng yên về một góc (`face [độ]`). | `/gm face 90` |
| `state` | `/gm state <weak\|break\|stun\|chant\|phase N\|clear> [giây]` — ép trạng thái lên quái trong 40 m. | `/gm state break 10` |
| `dps` / `dummy` | Đồng hồ sát thương thực (`/gm dps [start\|stop]`) và hình nộm tự hồi đầy (`/gm dummy [id] [cấp] \| off`). | `/gm dummy elite_xich_dien_ho 10` |
| `boss` / `phase` / `cast` | Gọi boss vào hố boss (`/gm boss <id> [cấp]`), khóa pha (`/gm phase <n>\|off`), ép ra chiêu (`/gm cast <loại> [loop]\|off`). | `/gm cast slam loop` |
| `scene` / `labreset` | Nạp hoặc in JSON cảnh mẫu (`/gm scene <id> \| save [id]`); trả phòng về như mới (`/gm labreset`). | `/gm scene soi_vo_the` |
| `tick` | `/gm tick` — xem số đo tick server hiện tại. | `/gm tick` |
