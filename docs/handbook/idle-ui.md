# UI game idle (P3-UI)

Giao diện người chơi của game idle auto-battler (`docs/handbook/idle-design.md`). Mã: `apps/client/src/ui/idle/`. Mọi thứ sau cờ `?game=idle` (mặc định tắt; `App.tsx` dựng `IdleApp` thay `Hud`), game cũ không đổi.

## Xem và thử

- `?mute=1&ui=idle` (không cần server/đăng nhập): `IdleApp` + API cục bộ + save mẫu. Tham số: `tab=upgrade|build|forge|stage`, `demo=new|mid` (mặc định `mid`: cấp 12, có đồ, Kinh Mạch, qua vài Ải), `battle=farm|boss` (chạy ngay một trận để thấy HUD), `offline=<giờ>` (mở game sau N giờ → màn Thu Hoạch).
- Ảnh duyệt: chụp bằng Playwright ở 1920×1080 và 1280×720 (AA), để ở artifact phiên, không commit.

## Cấu trúc

| File | Vai trò |
| --- | --- |
| `api.ts` | **Lớp API mỏng**. Giao diện `IdleApi` dựng theo giao thức P4 (`@dtl/shared` `idle/protocol.ts`: `IdleViewState`, `IdleBattleMsg`, `IdleErr`). Hôm nay `createLocalIdleApi` = máy chủ giả cục bộ dùng thẳng hàm kinh tế chung (`economy.ts`: `forgeOnce`, `kmUpgrade`, `applyReward`, `levelUp`, `canEnter`). Sau P4 chỉ cần viết `remoteIdleApi` (Colyseus `HubRoom`) cùng giao diện, **màn không phải sửa** |
| `model.ts` | Ghép dữ liệu nội dung vào: dựng `IdleBuild` từ trạng thái (`buildOfState`, Pháp Lệnh người chơi đè mẫu), lực chiến (`powerOf`), chạy trận, hồ sơ cày, tiến độ mảnh Đồ Phổ, xác suất phẩm chất |
| `IdleApp.tsx` + `shell.ts` + `shell.css` | **Vỏ HUD (U1, 30/11)**: thanh trên (⚙, hồ sơ, Linh Thạch, Đạo Bài, Lực chiến), thanh dưới 5 tab **Tu Luyện · Thiên Thử · Luyện Bảo · Thí Luyện · Bảo Các** (tab chọn phóng to, khóa theo tiến trình, Chấm Báo), **thanh Khoáng luôn hiện**, toast nhắc việc, trang tab là **cột giữa 560 px** (≤ 700 px toàn màn) đè lên sân khấu tối; Thí Luyện = trang chủ (sân khấu + `BattleHud`), nút "Chọn Ải" mở trang Ải. `shell.ts` thuần: cờ Chấm Báo, `oreMeter`, `tabLock` (Thiên Thử từ cấp 16, Bảo Các sau Ải đầu), `diffToasts` (lần đầu chỉ một toast), `fromLegacyTab` (`?tab=upgrade/build/forge/stage/arena` vẫn nhận). Ruột các trang còn là màn cũ; Bảo Các và Thiết Lập mới là chỗ giữ |
| `CultivateScreen` + `cultivate.ts` + `TacticsPanel.tsx` | **Tu Luyện (U4)**: thẻ Cảnh giới (Tu Vi, Đột Phá → Ải Chủ) + 5 tab con: **Chỉ Số** (3 nhóm gấp được, Lực chiến/DPS lớn), **Kinh Mạch** (×1/×10/Tối Đa, xem trước → sau + Δ lực chiến, **Nâng Tối Đa** gộp ba tuyến), **Trang Bị** (8 ô), **Pháp Lệnh** (chip điều kiện/chiêu, ▲▼, lưu một lần; "Thử 30 s" chờ Đài Thí Luyện U7), **Hướng Tu**. Mỗi cấp nâng là một lệnh `api.km` (server kiểm lại; nâng nhiều cấp = gọi lần lượt, dừng ở lỗi đầu). Số liệu thuần ở `cultivate.ts` (`kmPlan`, `kmGreedy`, `kmPreview`, `groupStats`, `buyKm`), có test. `UpgradeScreen`/`BuildScreen` cũ chỉ còn xuất `statRows`/`ItemCard`/`condText` |
| `SettingsScreen` + `idleSettings.ts` | **Thiết Lập (U5)**: Âm thanh (âm lượng chung/nhạc/hiệu ứng, kho `game/audio`), Hình & hiệu năng (chất lượng qua `Game.setQuality`, **giới hạn FPS** Theo màn/60/30), **Tiết kiệm pin** (Tắt/Tự/Bật), **Chấm Báo** bật/tắt từng loại (lọc cờ ở `IdleApp` + thanh Khoáng), Kết nối. `idleSettings.ts` thuần + `localStorage` `dtl.idle.settings`: `parseSettings`, `createSettingsStore`, `powerSaverActive`, `effectiveFpsCap`, `filterDots`; có test. **Sân khấu (game/idle) chưa đọc `fpsCap`/Power Saver** (việc của worker sân khấu: dùng `getIdleSettings()` + `powerSaverActive()`). Chưa làm: tắt tiếng khi tab nền (audio.ts chưa có tạm lặng không lưu), xóa dữ liệu/sao lưu (server chưa có tin) |
| `ChallengeScreen` + `challenge.ts` + `CachLay.tsx` | **Thiên Thử (U6)**: tab con ở đáy trang — **Ải Chủ** (thẻ: cơ chế khiên/hồi máu/triệu hồi, cuồng nộ, thưởng lần đầu, nút Khiêu Chiến, chip Lực chiến đề xuất khi server cấp `view.bossLc`), **Đạp Thiên Tháp**, **Luận Đạo**, **Khoáng Cảnh** (khóa, chưa có thiết kế). **Cách Lấy**: panel nguồn Khoáng/mảnh Đồ Phổ (dùng ở Luyện Bảo khi thiếu Khoáng). `challenge.ts` thuần: `bossCards`, `sourcesOfOre`, `sourcesOfShard`, `bossLcOf`; có test. Nhật Khóa/Quét Ải chờ tin server |
| `ForgeScreen` + `forge.ts` | **Luyện Bảo (U2)**: băng chuyền ô ngang (mỗi ô một thẻ giấy xé, chấm báo khi luyện được) → thẻ thông tin Đồ Phổ tốt nhất đã mở (cấp, mảnh, **thanh phẩm chất phân đoạn** có tooltip, chi phí) → **nút Luyện to** (×1/×3), kết quả (món mới, Δ lực chiến server tính); 🔍 **Đồ Phổ Lục** (bộ sưu tập). Tự Luyện Bảo / Tự Chọn Giữ là chỗ giữ (khóa) tới khi server có (P7). Số liệu thuần ở `forge.ts` (`slotForge`, `defaultSlot`, `oddsSegments`, `codexEntries`), có test |
| `StageScreen` + `stagepage.ts` | **Chọn Ải (U3a)**: chip cảnh giới → đường nút Ải (thẻ giấy xé, khóa kèm nguyên nhân, chấm báo Ải đang cày) → chi tiết: thanh trượt Tầng, thưởng kỳ vọng, hàng **Mốc Thưởng** T5/10/15/20/Chủ (khi `api.milestones`), **Tự Đẩy Tầng** (khi `api.autoPush`), Ải Chủ, nút Thí Luyện tại đây. Đạp Thiên Tháp ở trang Thiên Thử. `stagepage.ts` thuần: `realmChips`, `stageNodes`, `milestoneRows`, `homeBoss`, `autoPushStep` (đặc tả luật cho server), `pushCeiling`; có test |
| `BattleHud` + `replay.ts` | HUD trận (mép trên): hai thanh máu, đợt, ×1/×2/×4, bỏ qua, nhật ký, kết quả. **Chỉ phát lại nhật ký server gửi** (client không tính kết quả); `replay.ts` thuần, có test khớp `stats.hpFracA` |
| `HomeHud.tsx` + `hud2.css` | **HUD trang chủ Thí Luyện (U3a)**, `BattleHud variant="home"`: dải Ải + Tầng, thanh đợt chia đoạn, chân dung Ải Chủ + nút **Khiêu Chiến Ải Chủ** kim tuyến (khóa tới khi thắng Tầng cổng), hai thanh máu nét cọ, tốc độ; `HomeSide`: Chọn Ải, Tự Đẩy Tầng, Mốc Thưởng. `BattleView` cũ giữ cho Luận Đạo. Mock `milestones`/`autoPush` ở API cục bộ; server thật chờ (ghi chú u3-proto.md). `stageProbe.ts` có `setStageInset` (vùng cột trang che) cho camera sân khấu |
| `Harvest.tsx` | Thu Hoạch offline (trần 8 giờ, lùi Tầng khi thua nhiều) |
| `demo.ts`, `mount.tsx` | Save mẫu và điểm vào trang xem |

Quy ước: chuỗi `idle.*` ở `vi.ui.json` qua `I()` (`common.tsx`; đã khai tiền tố trong `DYNAMIC_ALLOW` của `i18nOrphans`), tên Ải/Khoáng/Đồ Phổ/Ải Chủ lấy từ `glossary.json` mục `idle`; màu chỉ token `--u-*`/`--u-tm-*` (giấy Thủy Mặc, `idle.css` dùng bộ biến ghi đè như `labui v2`); không `border-radius`. Kit dùng: `u2/win` `Button`, `u2` `Tabs`.

## Đã biết / còn mở

- Server thật chưa nối (P4): `claimHarvest` chưa có trong giao thức (chờ `OfflineService`); `remoteIdleApi` chưa viết.
- Chưa có: Luận Đạo Đài, Đạp Thiên Tháp, Bế Quan, Tự Luyện Bảo, Tụ Linh Trận (chỗ chờ trong `StageScreen` cho Tháp).
- `forgeQualityOdds` ở `model.ts` sao công thức `pickForgeQuality` của shared: nên export hàm chung từ `economy.ts` rồi bỏ bản sao.
- Chưa gắn HUD với sân khấu 3D (P3-scene): `BattleHud` chỉ cần `IdleApi.battle()`/`subscribe`, scene có thể đọc cùng nguồn.
- Tệp nhỏ ngoài vùng UI đã sửa: `base/flags.ts` (cờ `game`), `main.tsx` (`?ui=idle`), `ui/App.tsx` (rẽ nhánh), `packages/content/package.json` (export `./idle-build`), `checkparts/i18nOrphans.ts` (`idle.`).

## Kit Thủy Mặc (biến thể `tm`, U0)

Mã `apps/client/src/ui/u2/tm/` (`index.tsx` thành phần, `tm.css`, `icons.tsx`, `toast.ts` hàng đợi thuần, `tm.test.tsx`). Nút cọ, nút icon tròn mực, thanh nét cọ/đợt, vòng mực, thẻ giấy xé, thanh tiền tệ, thanh Khoáng, tab dải cọ, toast. Hình bằng `clip-path`, màu chỉ token `--u-*`/`--u-tm-*` (token mới `--u-tm-wash/dot/bleed-a/bleed-b` ở `apps/client/src/ui/u2/tokens.css`); Chấm Báo chu sa (`--u-tm-dot`) **chỉ** là chấm ≤ 10 px (HPL2). Xem: `?ui=idle&kit=1` (`KitViewer.tsx`). Thuật ngữ mới ở `glossary.idle.terms` (Tu Luyện, Thiên Thử, Bảo Các, Thiết Lập, Khoáng Cảnh, Quét Ải, Chấm Báo, Nhật Khóa, Mốc Thưởng, Cách Lấy, Đồ Phổ Lục, Tự Chọn Giữ, Đổi Khoáng, Nên Mua, Được Chuộng, Tự Đẩy Tầng). Kế hoạch tổng: đề xuất UI/UX idle (artifact -352, đã duyệt 30/11), giai đoạn U0–U10.
