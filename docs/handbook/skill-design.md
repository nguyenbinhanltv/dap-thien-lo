# Thiết kế bộ chiêu (khung; cờ `?skills=v2`)

> Khung SSOT cho bộ chiêu mở rộng của Sandbox v2 (kế hoạch gốc mục 2.2, artifact phiên -326). **Chưa có chiêu nào đổi**: trang này chốt khung, số lượng mục tiêu và quy trình; từng hướng tu được viết chi tiết ở phần "Bảng thiết kế" khi duyệt. Hệ chiêu hiện hành ở `docs/handbook/gameplay-systems.md`; VFX ở `docs/handbook/vfx-forge.md`; chuẩn ảnh vẽ tay ở `docs/handbook/hand-painted-standard.md`.

## 1. Hiện trạng (29/11)

9 hướng tu (`packages/content/data/paths.json`), 121 chiêu = 6 chiêu lõi (`skills.json`) + 115 chiêu theo công pháp (`methods.json`); 58 nhánh biến thức; 10 dấu ấn (`marks.json`); 9 thế; 8 trận. Chỉ có **một** chuỗi đòn thường (`skl_phi_kiem`, 3 nhát 0,42/0,42/0,6 s) dùng chung. Khống chế (`MF_STUN`, `MF_SLOW`, `MF_DAZED`, độc, cháy) chỉ áp cho quái; người chơi chỉ khựng ngắn (`PF_STAGGER`). GCD 1,0 s, bộ đệm lệnh sớm `COMBO_BUFFER_MS` 250 ms, né 2 điện tích/6 m/450 ms.

## 2. Khung chín khe mỗi hướng tu (đã duyệt hướng; số liệu chi tiết chờ duyệt từng hướng)

| Khe | Có sẵn | Mới |
| --- | --- | --- |
| 1 Đòn thường | chuỗi dùng chung | chuỗi riêng mỗi hướng, 3–4 nhát, nhát cuối mở "cửa nối" 0,6 s |
| 2 Chiêu khởi | `dash` mỗi hướng | biến thể "lướt đánh" gắn nhánh |
| 3 Chủ động chính | 3–8/hướng | +3–4/hướng; 1–2 chiêu có nạp/giữ ba bậc (bấm, giữ 0,6 s, đầy 1,2 s) |
| 4 Nối chiêu | `chain.ts`, dấu ấn | cửa nối 1,5 s: chiêu B ngay sau chiêu A đổi hình/hiệu quả (`followUp`) |
| 5 Khống chế | choáng/chậm/lú (quái) | trói, kéo, hất tung, câm lặng (cắt chiêu niệm `chant`); giảm dần hiệu lực (lần 1 100%, lần 2 50%, lần 3 miễn 8 s); boss kháng theo `poise`/`posture`. **Chỉ PvE** (Q7) |
| 6 Đỡ/phản | né, thế thủ | cửa sổ phản đòn 0,25 s trước đòn có vạch báo; server so mốc theo vạch báo |
| 7 Bị động | 1/hướng | ba ô bị động, chọn một trong ba ở cấp 12/20/28 |
| 8 Cộng hưởng | `synergy gives/wants` | "đạo hợp" tổ đội |
| 9 Chiêu cuối | 1/hướng | giữ cơ chế, làm lại hình ảnh |

## 3. Số lượng mục tiêu (≈ 222 chiêu theo công pháp, +107; Q5)

| Hướng tu | Hiện | Đích |
| --- | --- | --- |
| kiếm tu (pilot) | 14 | 28 |
| thể tu | 14 | 26 |
| đan sư | 14 | 24 |
| hồn tu | 11 | 24 |
| đao tu | 14 | 26 |
| cổ thần | 9 | 22 |
| cổ tu | 14 | 24 |
| lôi tu | 11 | 24 |
| cầm chế sư | 14 | 24 |

Thứ tự: **pilot kiếm tu trước**, rồi 4 sóng: A thể tu + đan sư; B đao tu + lôi tu; C hồn tu + cầm chế sư; D cổ thần + cổ tu. Cân bằng bằng `pnpm sim:progress`, `/gm dps`, `fight:check`; không phá nhịp 3–4 giờ tới Ngưng Khí 15.

## 4. Quy trình cho mỗi hướng tu

1. **Bảng thiết kế bằng chữ + JSON** (tên, mô tả, vai trò, tài nguyên, ngân sách); người dùng duyệt. Tên qua `glossary.json` + `lore-keeper`, không dùng tên/cốt truyện truyện gốc (`docs/handbook/lore-boundary.md`).
2. **Cơ chế + dữ liệu**: `packages/shared` (schema `followUp`, `charge`, `cc`/`dr`, `counter`, `passivePick`, hàm thuần), `content:check`, server kiểm mọi điều kiện (khống chế, cửa nối, thời gian giữ do server đo, so mốc vạch báo, giới hạn tần suất), test tấn công, `netcode-reviewer` mỗi PR. id chiêu cũ giữ ổn định; mở khóa chiêu mới sau cờ `?skills=v2`.
3. **Concept Codex**: kit sheet mỗi hướng (1 ảnh) + storyboard 2×2 cho 3 chiêu/hướng (tín hiệu, một nạp/giữ, chiêu cuối); chiêu còn lại chỉ thẻ chiêu chữ + sprite. Trần credit duyệt từng nhóm.
4. **VFX vẽ tay** theo `docs/handbook/hand-painted-standard.md`: mỗi chiêu ≥ 1 yếu tố vẽ tay làm silhouette; sprite xám đơn sắc tô bằng code; 18 hình chủ đạo màu thật do Claude vẽ bằng code. Làm lại 12 chiêu hỏng cổng "phủ màn hình" trong sóng của chúng.
5. **SFX đồng bộ**: thẻ âm ba tầng (dồn lực, va chạm, dư âm) bằng `soundAt` (`rate` 0,6–1,6, `jitter`), nguồn CC0 + tổng hợp bằng code; cổng `sfxCast` lệch ≤ ±40 ms (ping 0).
6. **Cổng**: VFX (`--gate --repeat 3` trên bốn nền chấm và nền `thuymac`), `roomperf`, `fight:check`, `sim`.

## 5. Ràng buộc bất biến

Server quyết định mọi thứ (client chỉ gửi ý định); logic chung trong `packages/shared`; HPL2 (đỏ/cam chỉ cho vạch báo quái); chuỗi qua i18n; ngân sách ≤ 12 draw call/chiêu, ≤ 1.500 hạt, phủ màn ≤ 35% (chiêu cuối theo thẻ).

## 6. Trạng thái triển khai (M4, pilot Kiếm tu; K1–K8 đã duyệt 29/11)

- **Schema + hàm thuần (xong):** `packages/shared/src/skillv2.ts` (trường mở rộng của `SkillDef`: `basicOf`, `followUp`, `charge`, `cc`, `counter`, `passivePick`, `feel`; giảm dần hiệu lực `drApply`/`ccOutcome`, nạp/giữ `chargeResolve`, cửa nối `followUpOpen`, phản đòn `parryJudge` với bù trễ ≤ `PARRY_LAG_COMP_MS` = 100 ms, bị động `pickPassive`; kiểm dữ liệu `skillV2Errors` chạy trong `content:check`). Test `skillv2.test.ts`.
- Còn lại: server (chuỗi 4 nhát, cửa nối, nạp/giữ, DR, phản đòn, bị động), dữ liệu 14 chiêu + i18n + glossary, `sim` cân bằng; tất cả sau cờ `?skills=v2`.

## 7. Bảng thiết kế từng hướng tu

*(trống: điền khi người dùng duyệt từng hướng; bắt đầu kiếm tu ở M4.)*
