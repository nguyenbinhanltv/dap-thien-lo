# Nhân vật v4 (Tripo; đường duy nhất từ D6 01/12)

Hai model do người dùng dựng trên Tripo (29/11/2026) là **nhân vật người chơi duy nhất** (PR3). Nhân vật v3 (Mannequin, `?chr=v3`) **đã gỡ ở D6 (01/12)**: mất 9 bộ ngoại trang chưa có model v4, 7 skin toàn thân, nhuộm 3 kênh, phụ kiện thủ tục theo bộ và trang bị hướng tu dựng trên người (găng Thể tu, hũ/sáo Cổ tu, cờ Cấm chế sư; đại đao Đao tu vẫn là kiếm phóng to). Asset v4 nạp lỗi thì rơi về model Mixamo cũ (`PlayerSkins`), không còn v3. Tranh cut-in theo bộ: khóa `cutinSetKeyOf` (`animFx.ts`). **Trang phục theo bộ** (đợt 2, 29/11): model v4 chọn theo `look.set` (bảng `V4_OWN_SETS`); hiện chỉ có `de_tu` (model gốc), bộ khác dùng áo gốc cho tới khi người dùng thả model bộ đó (xem mục Thêm bộ trang phục). Nhuộm chỉ một kênh áo và chỉ cho `de_tu`. Trang xem V0 (2 model × mọi clip, nút chọn, lý do chọn) ở artifact phiên -320: `chr-v4-viewer.html`.

| | Nam (Kiếm tu) `chr_v4_nam` | Nữ `chr_v4_nu` |
| --- | --- | --- |
| Nguồn | **Tripo Studio MCP 01/12** (multiview HD v3.1, texture 2K, từ turnaround Codex đã duyệt): `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/rig_v05.glb`; rig Tripo biped 78 xương | `…/chr_v4_nu/tripo/rig_v03.glb` (32 clip riêng của nữ; người dùng dựng 29/11) |
| Tam giác LOD0/1/2 | 24 000 / 11 998 / 4 794 (nguồn 29 080, giảm lưới ở `chr-tripo-model.ts`) | 24 483 / 11 991 / 4 799 |
| Texture | 3 × KTX2 2048² (màu, normal, ORM) | như nam |
| Bộ xương | 78 xương kiểu Tripo (`BoneRoot, Hip, Pelvis, L_Thigh, L_Calf, L_Foot, Spine01/02, Waist, NeckTwist01, Head, L_Upperarm, L_Hand, L_Index1…`) | cùng tên xương, khác quay cục bộ |
| Hiển thị | cao 1,78 m | cao 1,68 m |

Bốn model Tripo dựng 01/12 (người dùng duyệt hình): **Kiếm tu nam** thường `chr_v4_nam` và **low-poly** `chr_v4_nam_lp` (~4,9k tam giác, dựng từ turnaround low-poly), **Lâm Thồn** thường `chr_lam_thon` (~24k) và **low-poly** `chr_lam_thon_lp` (~4,9k, turnaround A-pose do Codex vẽ). **Low-poly là MẶC ĐỊNH** (đổ bóng phẳng `flatShading`, ít mặt nên rẻ: −38k tam giác mỗi cảnh một người); `?chr=hi` (cờ `chrHi`) dùng bản thường để so sánh. **Kiếm tu nữ low-poly** `chr_v4_nu_lp` (02/12, ~5,1k tam giác, Smart Mesh từ concept Codex C) là mặc định cho nữ; bản `?chr=hi` `chr_v4_nu` dựng lại 02/12 bằng HD v3.1 (24k mặt) từ cùng concept, **multiview 4 góc** front/left/right/back (`nu_c_side.png` là góc PHẢI; góc trái = lật ngang ảnh đó; gửi nhầm ô left làm bím tóc ra trước ngực), thay rig v03 cũ. Cả hai bản nữ: clip retarget từ `rig_v04.glb` như nam (cùng clip chung) + clip riêng Kiếm tu (P1 + T2); clip nữ riêng duy nhất là `base_idle` (`kt_base_idle_nu.glb`, T2 08/12, `NU_EXTRA_CLIPS`; trước đó 08/12 6 clip nữ Tripo `base_walk`, `base_guard`, `cue_enter`, `cue_win`, `react_hit`, `react_death` bị người dùng chê lỗi nên bỏ, nữ dùng clip cùng tên như nam: nay `cue_*`, `react_hit`, `react_death` là clip riêng Kiếm tu T2; file ở `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nu/tripo/clips/` giữ nguyên, cùng `kt_run.glb` thôi xuất 07/12 và `kt_idle.glb` 08/12). Mỗi lần Tripo tự rig cho khung quay xương khác nhau (46/80 xương lệch hơn 3° so với v4 cũ) và model mới nhìn theo **+X** (v4 cũ nhìn +Z), nên **không dùng chéo clip**: mỗi model có thư viện clip riêng (`anim_tripo_v4_nam`, `anim_tripo_v4_nam_lp`, `anim_tripo_lt`, `anim_tripo_lt_lp`, `anim_tripo_v4_nu_lp`) retarget theo quay thế giới từ rig v4 nam cũ `rig_v04.glb` (nguồn clip, giữ trong thư mục nguồn, không đổi). Khóa client `V4Key`: `lp` (nam mặc định), `m` (nam hi), `ltlp` (Lâm Thồn mặc định), `lt` (Lâm Thồn hi), `flp` (nữ mặc định), `f` (nữ hi).

## Dựng model/clip Tripo mới (01/12)

1. Thả file đã rig vào thư mục nguồn `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/rig_v05.glb` (thường), `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/rig_lp.glb` (low-poly), `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_lam_thon/tripo/rig_v02.glb` (Lâm Thồn thường), `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_lam_thon/tripo/rig_lp.glb` (Lâm Thồn low-poly), `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nu/tripo/rig_lp.glb` (nữ low-poly), `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nu/tripo/rig_hd.glb` (nữ thường). Mỗi file một mesh skin, có thể nén meshopt (pipeline tự giải nén). Không có mesh Icosphere thừa trong GLB (đó chỉ là hình xương Blender tự tạo khi nhập).
2. `pnpm --filter @dtl/asset-pipeline run chr-tripo-model` dựng `assets/build/raw/{chr_v4_nam,chr_v4_nam_lp,chr_lam_thon,chr_lam_thon_lp,chr_v4_nu_lp,chr_v4_nu}.glb`: bỏ clip, hàn đỉnh, giảm lưới ≤ 24k, **xoay xương gốc −90° quanh Y** (`bakeFacing` ở `chr-tripo-facing.ts`: nhìn +X → +Z, lưới skin giữ nguyên) để cả model lẫn khung thế giới của rig khớp quy ước game và retarget dùng nguyên.
3. `pnpm --filter @dtl/asset-pipeline run chr-v4` dựng thư viện clip cho `nam`, `lp`, `lt`, `ltlp`, `nu`, `nulp` (clip chung retarget thế giới từ rig v4 nam cũ, clip riêng Kiếm tu từ `KT_RIG`; Lâm Thồn nhận ĐÚNG bộ clip của Kiếm tu từ 08/12, `clipPlan`; thôi xuất clip riêng cũ của Lâm Thồn: `ult_co_chi` 08/12, `fly_hover`, `tam_anh` 07/12, file nguồn giữ) và ghi `tripoV4Clips.json`. Pipeline **dừng nếu một thư viện có danh sách clip khác `lp`** (`clipSetErrors`, test `chr-v4-clipset.test.ts`), nên bảng clip ở client không cần đường lùi theo model.
4. `pnpm assets:optimize --only <id>` cho 4 model + 4 thư viện clip, `pnpm assets:push` (đẩy file; **sổ khóa `assets/asset-lock.json` do push ghi lại chỉ gồm file có trên máy: trước khi commit đối chiếu với git, chỉ giữ thay đổi của mình**), commit manifest + sổ khóa. Các bản cũ ghi vào danh sách gc (`d7-deleted-0112.txt`).
5. Mặc định client dùng `chr_v4_nam_lp` / `chr_v4_nu_lp` / `chr_lam_thon_lp` (`flatShading` đặt ở `templateOf`); `?chr=hi` dùng bản thường. `playerPrefetchIds` theo cùng cờ.

Thư viện clip **riêng từng model** (khung quay xương mỗi rig khác nhau nên không dùng chéo) nhưng **cùng một danh sách clip** (08/12): 11 clip chung `base_guard, base_walk, base_run, move_dodge, react_hit, react_death, cue_win, cue_enter, react_stun, react_knockdown, react_getup` (tên: mục "Tên clip"; `react_hit, react_death, cue_enter, cue_win, react_knockdown, react_getup` bị clip riêng cùng tên THAY) cộng clip riêng Kiếm tu: 9 clip P1 `atk_1..3, skill_kiem_khi_tram, skill_thien_kiem_vu, skill_phi_kiem_truy_hon, skill_hoanh_kiem, skill_loi_dinh, ult_van_kiem`, 15 clip T2 (10 `skill_*` + `base_idle, react_hit, react_death, cue_enter, cue_win`; mục "Clip riêng T2") và 8 clip T3. Clip riêng thay clip chung cùng tên (không có bản trùng; `chr-v4.ts` ném lỗi nếu một thư viện có hai clip cùng tên); `base_idle` nữ (`nu`, `nulp`) là bản riêng nữ. Tổng: **cả sáu thư viện 37 clip, cùng tên** (Lâm Thồn `lt`, `ltlp` trước 08/12 chỉ 16 clip: clip chung + `ult_co_chi`; nay retarget toàn bộ clip riêng Kiếm tu từ `KT_RIG` sang rig Lâm Thồn, 0 credit Tripo, chỉ model khác). 08/12 bỏ bốn clip đòn cũ `atk_old_1..3`, `ult_old` (mọi thư viện đã có `atk_1..3`, `ult_van_kiem`) và clip riêng cũ của Lâm Thồn `ult_co_chi`; bỏ clip đứng nghỉ `idle` (chung) và `kt_idle` (lỗi/xấu, file nguồn giữ). Cũng 08/12 nữ thôi dùng 6 clip nữ riêng (`base_walk, base_guard, cue_enter, cue_win, react_hit, react_death` nay là clip chung như nam). Đã bỏ trước đó: clip đứng 15 s mặc định của Tripo, thế thủ cũ che mặt, `small leap` (đòn thứ ba cũ) và mọi bản trùng bit.

**Gỡ nhóm A (07/12)**: 15 tên clip không chế độ nào phát (Chơi tay, Biển Quái, Phát lại, Tháp, Luận Đạo, mọi cờ) thôi xuất khỏi cả sáu thư viện: `fist_1, fist_2, fist_3, ult_the` (Thể tu đã gỡ), `cast, cast_aoe, cast_buff` (niệm của các hướng pháp đã gỡ; `castPoseOf`/`V4_CAST_POSES` gỡ theo), `jump, fly_idle, meditate` (game idle không vào trạng thái nhảy/bay/thiền: lùi về đứng), `hit_heavy` (chỉ chọn khi model có đủ bộ trúng đòn theo hướng, v4 không có), `emote_bow, sheathe, draw`, Lâm Thồn `fly_hover, tam_anh`, clip Tripo `kt_run` (nam + nữ; chạy bằng `base_run` từ #C54/#C63) và `kt_meditate`. File nguồn ở `<DTL_ASSET_SOURCE>` giữ nguyên (chỉ thôi xuất, tên clip nguồn còn trong lịch sử git của `chr-v4-clips.json`). Dựng lại từ nguồn, clip còn lại giống hệt từng số (so `tripoV4Clips.json` và dữ liệu kênh trước/sau).

## Tên clip (08/12)

Mọi clip trong sáu thư viện mang tên một cấu trúc `<nhóm>_<tên>`; tiền tố là nhóm của cây Thư viện ở Diễn Võ (`clipCatalog.ts#CAT_OF_PREFIX`):

| Tiền tố | Nhóm Diễn Võ | Clip |
| --- | --- | --- |
| `base_` | Nền | `base_idle` (đứng nghỉ, lặp; mọi thư viện, nữ có bản riêng), `base_guard` (thế thủ), `base_walk`, `base_run` |
| `atk_` | Đòn thường | `atk_1..3` (clip riêng Kiếm tu, mọi thư viện; `atk_old_1..3` gỡ 08/12) |
| `move_` | Phản ứng | `move_dodge` (lướt), `move_run_back`, `move_strafe_l`, `move_strafe_r`, `move_turn_l`, `move_turn_r` (T3) |
| `skill_` | Chiêu | P1: `skill_kiem_khi_tram`, `skill_thien_kiem_vu`, `skill_phi_kiem_truy_hon`, `skill_hoanh_kiem`, `skill_loi_dinh`; T2: `skill_ho_the`, `skill_hoi_nguyen`, `skill_tam_diep`, `skill_kiem_dan`, `skill_thuan_di`, `skill_hoa_hinh`, `skill_ngu_kiem_tran`, `skill_tran_kiem`, `skill_kiem_anh_bo`, `skill_nghich_kiem`; T3: `skill_phan_anh` |
| `ult_` | Tuyệt chiêu | `ult_van_kiem` (mọi hướng tu; `ult_co_chi`, `ult_old` gỡ 08/12) |
| `react_` | Phản ứng | `react_hit`, `react_death`, `react_stun` (lặp), `react_knockdown`, `react_getup` |
| `cue_` | Sân khấu | `cue_enter`, `cue_win` |

Clip riêng và clip chung CÙNG VAI mang **cùng tên**: clip riêng thắng trong thư viện (`chr-v4.ts`, Kiếm tu `KT_EXTRA_CLIPS` xuất sang cả sáu thư viện; nữ `NU_EXTRA_CLIPS` chỉ có `base_idle`), `tripoV4Clips.json` đánh dấu `own: true` (Diễn Võ ghi nguồn "Tripo riêng"). Client không còn đường lùi theo model (`BASIC_FALLBACK`, `ULT_FALLBACK`, `BORROW_FALLBACK`, `BORROW_POOL`, `IDLE_LT_ONLY_CLIPS`, `IDLE_KT_*`, `NO_ULT_CLIP` gỡ 08/12): mọi thư viện có đủ clip của bảng (test `idleClips.test.ts` kiểm). Tên FILE GLB nguồn giữ như lúc tải (`kt_*.glb`, `walk.glb`, `atk_2_v02.glb`…); id tấm khung khóa Codex (`tools/codex-assets/motions.json`, ảnh `<DTL_ASSET_SOURCE>/2d/motion/<id>.png|.prompt.txt|.log`) theo tên clip, hậu tố `_nu` = bản nữ, `base_idle` nam là mục mới chưa có ảnh.

Bảng đổi tên 08/12 (cũ → mới; `idle` và `kt_idle` bỏ hẳn): `idle_combat`, `kt_idle_combat` → `base_guard`; `walk` → `base_walk`; `run` → `base_run`; `kt_atk_1..3` → `atk_1..3`; `attack`, `attack_2`, `attack_3` → `atk_1..3` (lần đầu đổi thành `atk_old_1..3`; gỡ cùng ngày, mục Diễn Võ đã chuyển sang `atk_old_*` thì bỏ qua); `dodge` → `move_dodge`; `kt_kiem_khi_tram`, `kt_thien_kiem_vu`, `kt_phi_kiem_truy_hon`, `kt_hoanh_kiem`, `kt_loi_dinh` → `skill_*` cùng đuôi; `kt_ult_van_kiem`, `ult_kiem` → `ult_van_kiem` (`ult_kiem` lần đầu → `ult_old`, đã gỡ); `hit_light`, `kt_hit_l` → `react_hit`; `death`, `kt_death` → `react_death`; `stunned_loop` → `react_stun`; `knockdown` → `react_knockdown`; `get_up` → `react_getup`; `enter_arena`, `kt_enter` → `cue_enter`; `victory`, `kt_win` → `cue_win`. Phần Diễn Võ nhớ theo tên clip (lựa chọn, ★/gần đây, ghi chú) chuyển một lần khi mở trang (`apps/client/src/game/dienvo/clipRename.ts`, khóa đánh dấu `dtl.dienvo.clipNames`). Clip của quái/boss (`attack`, `run`… trong thư viện quái) không đổi.

## Quy trình người dùng sinh clip mới → vào game

> Quy trình dưới đây là LỊCH SỬ (nữ cũ rig v03, thay 02/12): giờ mọi nhóm kể cả nữ lấy clip từ `rig_v04.glb` cũ (nguồn clip) + clip riêng theo mục trên; `--list` chỉ liệt kê nguồn clip nam.

1. Trên Tripo sinh/tải lại GLB nam (rig + clip) và nữ (chỉ rig nếu không đổi). Thả vào `rig_v03.glb` (hoặc đè `rig_v02.glb`) của hai thư mục nguồn ở trên (file có rig + clip riêng của từng giới).
2. `pnpm --filter @dtl/asset-pipeline run chr-v4 -- --list`: liệt kê clip **khác nhau** (gộp các bản có hậu tố số (`.001`, `.002`, `.003`) trùng bit; Tripo thường trả bản sao y hệt chứ không phải biến thể) kèm gợi ý tên clip game theo tiền tố prompt.
3. Sửa `tools/asset-pipeline/data/chr-v4-clips.json` (tên clip game → TÊN clip nguồn; tên có ở cả hai giới; không có tên thì script dừng).
4. `pnpm --filter @dtl/asset-pipeline run chr-v4`: dựng `assets/build/raw/{chr_v4_nam,chr_v4_nu,anim_tripo_v4_nam,anim_tripo_v4_nu}.glb` và `apps/client/src/game/character/tripoV4Clips.json` (theo giới: thời lượng, `hitAt` của đòn, tốc độ chân `refSpeed`, số bước chân; sinh tự động, đừng sửa tay).
5. `pnpm assets:optimize --only chr_v4_nam` (và `chr_v4_nu`, `anim_tripo_v4_nam`, `anim_tripo_v4_nu`), `pnpm assets:push`, commit `manifest.json` + `assets/asset-lock.json` + `tripoV4Clips.json`.
6. Chụp kiểm: `pnpm --filter @dtl/perf exec tsx src/chrv4.ts --out <thư mục> [--query style=thuymac] [--g m,f]`.

Script `chr-v4.ts` làm gì với clip: lấy mẫu lại (30 fps), chỉ giữ kênh quay (+ dịch của `Hip`) và bỏ track trùng thế nghỉ (còn ~23 xương động), **khép vòng** cho clip lặp (`LOOP_CLIPS`: `base_idle, base_guard, base_walk, base_run, react_stun`: 25% khung cuối trượt về khung đầu; walk/run gốc lệch 5° ở tay giữa đầu và cuối clip), đo `refSpeed` (tốc độ bàn chân chạm đất) và `hitAt` (lúc tay phải/hai tay nhanh nhất) từ FK.

## Clip chiến đấu cho game idle (30/11)

12 clip mới trong cả hai thư viện (số đo `tripoV4Clips.json`, ở nhịp gốc; tên từ 08/12): `cue_win` (3,0 s), `cue_enter` (2,0 s, đi ba bước rồi vào thế chiến), `ult_old` (1,33 s, bật xoay; gỡ 08/12), `react_stun` (lặp, choáng), `react_knockdown` (ngã ngửa), `react_getup` (nằm → quỳ → đứng); `cast_aoe`, `cast_buff`, `fist_1..3`, `ult_the` đã gỡ 07/12. `hitAt` đo bằng tay phải (hai tay với `TWO_HAND_HITS`: `skill_phi_kiem_truy_hon` từ 08/12). Clip cũ không đổi (hash tên, đo lại ra cùng số).

- **`react_knockdown` của nam**: lúc đầu Tripo thiếu clip này nên pipeline retarget từ nữ (`retargetFrom: "nu"`, `retargetFrame` đổi quay và dịch Hip qua không gian thế giới; giữ lại làm công cụ). Từ 30/11 nam dùng file `rig_v04.glb` (51 clip, có `knocked backward`) nên không còn mượn.
- **`react_getup`**: Tripo trả clip chạy ngược prompt (đứng → nằm), nên khai `reverse: true` (đảo thời gian); khung đầu `react_getup` khớp khung cuối `react_knockdown`.
- Độ lệch pose khung vào/ra so với thế thủ `base_guard` trung bình 16-34° (clip cũ 19-35°) nên dùng blend như clip cũ.

### Ánh xạ sự kiện trận idle → clip (`apps/client/src/game/character/idleClips.ts`)

Hàm thuần, không phụ thuộc three; sân khấu phát trận dùng: `idleCuesOfEvent(ev, ctx, aliveA)` dịch một `IdleEvent` thành `{idx, cue, school}`, `idleClipFor(cue, school)` ra `{clip, loop, then}`, `idleClipTiming(clip, g, hitSec)` ra `{rate, lead}` để khung trúng (`hitAt`) rơi đúng `hitAt` của đòn/chiêu (kẹp nhịp 0,8–2,2), `idleClipSeconds`.

| Sự kiện | Cue | Clip |
| --- | --- | --- |
| `spawn` phe A | enter | `cue_enter` (mọi hướng tu, có mốc rút kiếm) |
| `cast` `k:'basic'` (`n` = 0..2) | basic n | `atk_1..3` (vòng lặp) |
| `cast` `k:'skill'|'ult'` (id → kind qua `ctx.skill`) | skill | `ult` → `ult_van_kiem` (`ULT_CLIP`, mọi hướng tu: Lâm Thồn phát Cổ Chỉ Trấn Thế bằng clip này từ 08/12); `dash` → dòng của `SKILL_CLIP_BORROW` nếu có (Kiếm Ảnh Bộ, Nghịch Kiếm Chuyển Phong, Phong Ảnh Bộ; bảng THẮNG `DASH_CLIP`), không thì `move_dodge`; chiêu khác → clip theo `SKILL_CLIP_BORROW` (chiêu không có dòng → `SKILL_CLIP_DEFAULT` `atk_1`) |
| `hit` lên `b` | hurt | `react_hit` (cả chí mạng) |
| `stun` | stun | `react_stun` (lặp) |
| `death` | death | `react_death` (giữ khung cuối) |
| `end` thắng `A` | win | `cue_win` (người còn sống) |
| (sân khấu tự gọi) | knockdown, getUp | `react_knockdown` rồi `react_getup` |
| (nghỉ / sẵn sàng) | idle, ready | `base_idle` / `base_guard` |

Hướng khác ngoài `kiem_tu`/`tuyet_thuc` rơi về giọng kiếm tu. Trang xem clip + bảng khung ở artifact phiên -337 (`chr-v4-idle-clips.html`, `chr-v4-idle-sheet-*.png`).

## Chỉ clip Tripo (07/12, clip riêng P1 + T2 + T3 08/12)

Mọi animation của Kiếm tu nam, Kiếm tu nữ và Lâm Thồn là **clip Tripo** trong thư viện của model. Đã gỡ: mọi clip `pose_*` nướng lúc chạy bằng IK từ `packages/content/data/poses/*.json` (thư mục dữ liệu, `poseLib.ts`, `mannequinPoses.ts`, phần nướng của `ikpose.ts`, `PoseDef`/`POSE_*` của shared, trường `pose` của chiêu, `tools/poses`), "bộ Tu Tiên" `pose_kt_*` cùng cờ `?animx` (A/B ở Diễn Võ), idle hiếm `kt_idle_rare*`, idle Thân Pháp (`PATH_TP.idle`, pose `_tp`), rút/tra kiếm `rut_kiem`/`tra_kiem`, kiếm bay rời tay `swordFlight.ts` (chỉ đi theo pose ngự kiếm), trang xem chiêu `?show=skill` / `?pose=`. Vẫn giữ: rig IK (`IkRig`, bám đất `FootPin`, ngực ngắm, lọc nửa thân `maskClip` để chồng clip chiêu lên chân đang chạy), lò xo cổ/lưng `OverlapSecondary` (lớp code độc lập với clip, luôn bật).

Từ 08/12 **ba model dùng CÙNG một bảng clip** (Lâm Thồn nhận đúng bộ clip của Kiếm tu, retarget từ `KT_RIG`; chỉ model và kiếm khác):

| Vai | Clip (Kiếm tu nam `lp`, nữ `flp`, Lâm Thồn `ltlp`) |
| --- | --- |
| Đứng nghỉ | `base_idle` (clip riêng T2; nữ bản riêng `kt_base_idle_nu.glb`) |
| Thủ thế | `base_guard` |
| Đi / chạy | `base_walk` / `base_run` |
| Chạy lùi / ngang khi ngắm (Chơi tay) | `move_run_back`, `move_strafe_l`, `move_strafe_r` (clip riêng T3; núm `anim.dirLoco` BẬT mặc định từ #1559) |
| Trúng đòn / chết | `react_hit` / `react_death` (clip riêng T2; chết giữ khung cuối) |
| Hất ngã → đứng dậy, choáng | `react_knockdown` → `react_getup` (clip riêng T3), `react_stun` |
| Vào sân / thắng | `cue_enter` / `cue_win` (clip riêng T2, có mốc đổi kiếm) |
| Ba đòn thường | `atk_1..3` (clip riêng P1, nhịp 1, khung trúng ≈ 0,26 s) |
| Tuyệt chiêu | `ult_van_kiem` (`ULT_CLIP`) |
| Chiêu lướt (`kind: 'dash'`) | dòng của `SKILL_CLIP_BORROW` (`skill_kiem_anh_bo`, `skill_nghich_kiem`), không có dòng thì `move_dodge` (`DASH_CLIP`) |
| Chiêu khác | `SKILL_CLIP_BORROW` (bảng dưới và mục "Lâm Thồn dùng clip Kiếm tu"); chiêu lạ → `atk_1` (`SKILL_CLIP_DEFAULT`) |

Nguồn sự thật: `apps/client/src/game/character/skillClips.ts` (`BASE_IDLE`, `BASE_GUARD`, `BASIC_MOVES`, `DASH_CLIP`, `ULT_CLIP`, `SKILL_CLIP_DEFAULT`, `SKILL_CLIP_BORROW`); trạng thái nền `clipMapOf` (`tripoV4.ts`), cue sân khấu `idleClipFor` (`idleClips.ts`), clip chiêu + nhịp `castClipOf`/`castHoldSec` (`game/idle/clipApi.ts`, dùng chung cho Chơi tay, Biển Quái, phát lại).

### Clip riêng P1 của Kiếm tu (08/12)

Đợt T1 của plan `docs/prompts/kiem-tu-anim.md`: 9 clip Tripo text_to_motion trên rig nam lp, file `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/clips/*.glb` (tên file giữ như lúc tải, `kt_*.glb`), khai ở `KT_EXTRA_CLIPS` (`tools/asset-pipeline/src/chr-v4.ts`) và xuất (retarget theo góc thế giới) sang **bốn** thư viện Kiếm tu `nam`, `lp`, `nu`, `nulp` (từ 08/12 cả Lâm Thồn `lt`, `ltlp`). Mỗi clip cắt `from`/`to` sao cho khung trúng đo (`hitAt`, trong `HIT_CLIPS`; `skill_phi_kiem_truy_hon` đo hai tay, `TWO_HAND_HITS`) trùng `hitAt` của chiêu ± 1/30 s ở **nhịp 1**; Tripo ra đòn sớm (0,2–0,5 s; Lôi Đình ~1,5 s) nên nhiều clip có `from` âm (giữ khung đầu). `noRoot` cho cả 9; `hitMin` (chỉ Lôi Đình, 1,4 s) khi clip có nhiều đỉnh tốc độ tay gần bằng nhau. Số đo sau sửa hướng rig nguồn (mục dưới; giống nhau ở cả 4 thư viện):

| Clip | Dùng cho | `hitAt` chiêu | Đo `hitAt` / dài (s) |
| --- | --- | --- | --- |
| `atk_1`, `atk_2`, `atk_3` | ba đòn thường `phi_kiem*` | 0,26 | 0,233; 0,267; 0,267 / 0,80; 0,80; 0,93 |
| `skill_kiem_khi_tram` | Kiếm Khí Trảm, Trận Kiếm Trảm | 0,28 | 0,267 / 1,13 |
| `skill_thien_kiem_vu` | Thiên Kiếm Vũ, Trận Kiếm Vũ | 0,42 | 0,400 / 1,20 |
| `skill_phi_kiem_truy_hon` | Phi Kiếm Truy Hồn | 0,30 | 0,300 / 1,13 |
| `skill_hoanh_kiem` | Hoành Kiếm Phá Mạch | 0,40 | 0,400 / 1,23 |
| `skill_loi_dinh` | Lôi Đình Nhất Kiếm | 1,50 | 1,500 / 2,23 |
| `ult_van_kiem` | tuyệt chiêu Kiếm tu (Vạn Kiếm Quy Tông) | 0,75 | 0,767 / 1,23 |

`castClipOf` lấy `hitAt` của chiêu từ mô phỏng (`idleSkillFrom`, `castHitSec`) nên nhịp phát ra ~1 (0,95–1,03). Ba đòn thường phát nguyên clip ở nhịp 1 (`basicMoveClip`, `tripoV4.ts`; mọi thư viện có, `atk_old_*` cắt + ×1,7 đã gỡ 08/12). **G-khớp** (in khi chạy `chr-v4`): góc lệch trung bình mọi xương giữa khung đầu/cuối clip riêng và `base_guard` của thư viện đó: 4,8–10,8° ở cả bốn thư viện (trước sửa hướng rig nguồn: nam 13–17°, nữ 7–11° so với thế thủ nữ riêng cũ).

**Bản thử v02 bị loại (08/12)**: `atk_2_v02.glb` và `phi_kiem_truy_hon_v02.glb` (prompt 3 đoạn 1 s) có đỉnh tốc độ tay muộn (1,57 s; 1,17 s), biên độ tay nhỏ (`refSpeed` `atk_2` 0,15–0,18 so với 0,49 của v01) và soát hình không thấy nhát quét ngang / vòng kiếm chỉ; người dùng chọn giữ v01. File v02 còn trong thư mục nguồn.

**Bản v03 vào game (08/12, prompt ngắn)**: `atk_2` ← `atk_2_v03.glb` cắt 0,57–1,32 s (giơ kiếm qua đầu + bước dài 0,4–0,77 s, quét ngang tay phải đỉnh 0,83 s, thu về; trong cửa sổ có nhát quét phụ nhỏ ~1,2 s), `skill_phi_kiem_truy_hon` ← `phi_kiem_truy_hon_v03.glb` cắt 0,23–1,33 s (kéo tay trái lên ngang, đâm kiếm chỉ thẳng trước ngang vai đỉnh 0,53 s, giữ tới ~1,15 s, thân vuông về trước). So bản v01 (sau sửa hướng): `atk_2` v01 kiếm dựng gần như đứng yên, không có nhát chém; `phi` v01 là thế tấn ngang người, tay trái duỗi từ ~0,3 s rồi đứng yên. File v01 (`kt_atk_2.glb`, `kt_phi_kiem_truy_hon.glb`) giữ trong thư mục nguồn.

**Sửa hướng rig nguồn của clip riêng (08/12, nguyên nhân clip riêng "dị tật")**: rig Tripo mới (`rig_lp.glb` nam, `rig_lp.glb`/`rig_hd.glb` nữ, `rig_v01.glb` Lâm Thồn) lúc nghỉ nhìn **+X** (vai trái − vai phải theo thế giới = (0; 0; −0,15)), rig đích nướng −90° (`bakeFacing`) nhìn +Z. `chr-v4.ts` nạp rig NGUỒN của clip riêng (`KT_RIG`, `NU_RIG`, `LT_OLD_RIG`) KHÔNG nướng nên `retargetFrame` lấy lệch quay thế giới trong khung lệch 90° quanh Y so với rig đích: mọi động tác gập/vung quay quanh sai trục (cúi về trước thành nghiêng ngang, tay vặn). Clip chung không bị vì nguồn `rig_v04.glb` vốn nhìn +Z. Sửa: nạp ba rig nguồn bằng `loadSource(doc, TRIPO_FACE_DEG)` và `samplePose` nhân trước quay Y đó vào kênh quay của xương gốc trong file clip (`Source.yaw`; kênh clip mang khung chưa nướng). Test `tools/asset-pipeline/src/chr-v4-retarget.test.ts` (clip đứng nghỉ tái tạo đúng thế nghỉ đã nướng; động tác gập tay khớp clip gốc xoay −90°, cách nạp cũ lệch). Khung trúng đo dời nên cắt lại: `atk_3` 0,11–1,01, `skill_thien_kiem_vu` 0,16–1,31, `skill_loi_dinh` 0,06–2,26 (+ `hitMin` 1,4). `ult_co_chi` của Lâm Thồn (sân khấu chưa phát) đo lại `hitAt` 0,467 (`lt`) / 0,567 (`ltlp`), trước 0,6. Diễn Võ (mô-đun Nhân vật) ghi các clip này là clip riêng (không "(mượn tạm)") và cầm kiếm khi xem clip đòn (`holdSword`).

### Clip riêng T2 của Kiếm tu (08/12)

Đợt T2 của plan `docs/prompts/kiem-tu-anim.md`: 15 clip Tripo text_to_motion retarget lên rig nam lp (`<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/clips/kt_*.glb`, mã task ở `tasks.txt` cùng thư mục) + `kt_base_idle_nu.glb` (rig nữ, `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nu/tripo/clips/`), khai ở `KT_EXTRA_CLIPS` / `NU_EXTRA_CLIPS`, xuất sang bốn thư viện Kiếm tu. Mọi chiêu `noRoot`, phát ở nhịp 1 (khung trúng đo trùng `hitAt` chiêu ± 1/30 s); `hitMin`/`hitMax` giới hạn cửa sổ tìm đỉnh tốc độ tay khi clip có nhiều đỉnh; `TWO_HAND_HITS` thêm `skill_kiem_dan`, `skill_tran_kiem`, `skill_ho_the`, `skill_hoi_nguyen`, `skill_ngu_kiem_tran` (động tác chính là tay trái / hai tay). Số đo giống nhau ở cả bốn thư viện; G-khớp = góc lệch trung bình mọi xương khung đầu / cuối so với `base_guard` của thư viện:

| Clip | Dùng cho | Cắt (s) | `hitAt` chiêu | Đo `hitAt` / dài (s) | G-khớp vào / ra |
| --- | --- | --- | --- | --- | --- |
| `skill_ho_the` | Linh Khí Hộ Thể | 0,69–1,79 | 0,38 | 0,367 / 1,13 | 9,3° / 9,2° |
| `skill_hoi_nguyen` | Hồi Nguyên Thuật | 0,20–1,35 (`hitMin` 0,3) | 0,40 | 0,400 / 1,20 | 9,9° / 10,6° |
| `skill_tam_diep` | Kiếm Vũ Tam Điệp | 0,23–1,43 (`hitMax` 0,35) | 0,20 | 0,200 / 1,23 | 7,2° / 9,4° |
| `skill_kiem_dan` | Kiếm Đan Bản Mệnh | 0,20–1,40 | 0,50 | 0,500 / 1,23 | 11,1° / 11,2° |
| `skill_thuan_di` | Thuấn Di Trảm | 0,20–1,35 | 0,20 | 0,200 / 1,20 | 9,7° / 9,5° |
| `skill_hoa_hinh` | Thiên Kiếm Hóa Hình | 0,57–1,77 (`hitMin` 0,5) | 0,60 | 0,600 / 1,23 | 8,9° / 6,6° |
| `skill_ngu_kiem_tran` | Ngự Kiếm Trận | 0,085–1,285 | 0,40 | 0,400 / 1,23 | 8,1° / 8,4° |
| `skill_tran_kiem` | Trận Kiếm | 0,47–1,42 (`hitMin` 0,2) | 0,26 | 0,267 / 1,00 | 9,3° / 11,6° |
| `skill_kiem_anh_bo` | Kiếm Ảnh Bộ (lướt) | 0,73–1,83 | 0,30 | 0,300 / 1,13 | 11,0° / 12,3° |
| `skill_nghich_kiem` | Nghịch Kiếm Chuyển Phong (lướt) | 0,415–1,515 (`hitMax` 0,6) | 0,30 | 0,300 / 1,13 | 12,7° / 12,4° |
| `base_idle` | đứng nghỉ (lặp, khép vòng) | nguyên clip | | – / 3,97 | nam 7,7° / 7,7°; nữ (bản riêng) 11,2° / 11,2° |
| `react_hit` | trúng đòn | nguyên clip, `noRoot` | | – / 1,50 | 11,9° / 11,5° |
| `react_death` | chết (giữ khung cuối, giữ dịch gốc: ngã ngửa) | nguyên clip | | – / 3,00 | 12,1° / 11,4° |
| `cue_enter` | vào sân (bản t2b) | nguyên clip, `noRoot` | | – / 2,50 | 8,2° / 7,4° |
| `cue_win` | thắng | nguyên clip, `noRoot` | | – / 3,00 | 10,8° / 10,8° |

Ghi chú: Kiếm Vũ Tam Điệp chỉ nhát ĐẦU khớp `hitAt` (0,2 s); nhát 2 và 3 của clip rơi ~0,64 s và ~0,90 s, dữ liệu chiêu ghi 0,5 / 0,8 s (pipeline chỉ đo một đỉnh). Clip Tripo gốc trôi gốc lớn (Kiếm Ảnh Bộ ~3,7 đơn vị về trước, Hóa Hình / Tam Điệp / Thuấn Di / Nghịch Kiếm 0,4–0,9 ngang), `noRoot` bỏ phần trôi ngang. **Sửa `noRoot` (T2 08/12)**: trước đây khóa dịch ngang của Hip về khung đầu ĐOẠN CẮT, nên clip cắt giữa lúc đã trôi lệch cả clip khỏi chỗ đứng (Kiếm Ảnh Bộ cắt từ 0,73 s: nhân vật ra khỏi khung hình); nay khóa về khung t = 0 của clip NGUỒN (`lockHipHorizontal` với khung tham chiếu lấy mẫu ở 0 s). Clip P1 cắt muộn dịch về giữa theo (`atk_2` cắt từ 0,57 s lệch ~0,3 đơn vị cục bộ của Hip trước sửa; `skill_thien_kiem_vu`, `skill_phi_kiem_truy_hon` lệch nhỏ); quay xương, `hitAt`, G-khớp không đổi. `base_guard` KHÔNG thay (bản T2 dáng quyền anh, bỏ); bản `cue_enter` t2a bỏ, dùng t2b.

**Mốc đổi kiếm** (`KT_SWORD_CUES` ở `chr-v4.ts` → `swordAt`/`swordDrawn` trong `tripoV4Clips.json`, chỉ clip riêng Kiếm tu): `cue_enter` bắt đầu kiếm trên lưng, rút về tay ở 0,25 s; `cue_win` bắt đầu kiếm ở tay, tra lên lưng ở 1,6 s (`TripoV4Player.playClip` đặt trạng thái đầu, `tickSwordCue` đổi ở mốc theo nhịp phát; `SkinnedPlayer.setSwordDrawn`). Lâm Thồn (08/12) dùng cùng clip nên cùng mốc (`lt` 0,25 s / 1,6 s).

### Clip riêng T3 của Kiếm tu (08/12)

Đợt T3 của plan `docs/prompts/kiem-tu-anim.md`: 8 clip Tripo (rig nam lp, `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/clips/kt_*.glb`) khai ở `KT_EXTRA_CLIPS`, xuất sang bốn thư viện Kiếm tu (`nam`, `lp`, `nu`, `nulp`; từ 08/12 cả Lâm Thồn). Số đo giống nhau ở cả bốn thư viện trừ `refSpeed` (theo tỉ lệ rig); G-khớp như mục T2.

| Clip | Dùng cho | Cắt (s) | Lặp / một lần | `refSpeed` nam / lp / nu / nulp | Đo `hitAt` / dài (s) | G-khớp vào / ra |
| --- | --- | --- | --- | --- | --- | --- |
| `skill_phan_anh` | Phân Anh Kiếm Ảnh (`hitAt` 0,4) | 0,07–1,27 | một lần | | 0,400 / 1,23 | 8,0° / 7,0° |
| `react_knockdown` | hất ngã (thay clip chung cùng tên) | 0–1,6, `noRoot` | một lần | | – / 1,63 | 10,7° / 12,3° |
| `react_getup` | đứng dậy (thay clip chung; nguồn bắt đầu NGỒI nên KHÔNG phát ngược, chèn 0,3 s nằm → ngồi `leadFrom`) | 0–1,75 (+0,3 dẫn) | một lần | | – / 2,10 | 12,3° / 11,2° |
| `move_run_back` | chạy lùi khi ngắm | 0,30–1,367 | lặp (seam Hip 1,2°) | 1,47 / 1,41 / 1,32 / 1,35 | – / 1,07 | 11,1° / 11,1° |
| `move_strafe_l` | chạy ngang trái | 0,133–0,967, nén ×1,8 | lặp (seam 3,1°) | 1,77 / 1,54 / 1,52 / 1,57 | – / 0,47 | 10,9° / 10,9° |
| `move_strafe_r` | chạy ngang phải | 1,10–1,933, nén ×1,7 | lặp (seam 3,1°) | 1,50 / 1,42 / 1,39 / 1,43 | – / 0,50 | 9,1° / 9,1° |
| `move_turn_l` | xoay trái 90° tại chỗ (CHƯA phát trong game) | nguyên clip, `unYaw` (bỏ +97°) | một lần | | – / 1,50 | 11,0° / 11,2° |
| `move_turn_r` | xoay phải 90° tại chỗ (CHƯA phát trong game) | nguyên clip, `unYaw` (bỏ −90°) | một lần | | – / 1,50 | 11,4° / 11,0° |

**Trường mới của `KtClip`** (`tools/asset-pipeline/src/chr-v4.ts`): `rate` (lấy mẫu nguồn nhanh `rate` lần, clip ngắn lại: clip chạy ngang Tripo chỉ ~1 đơn vị/s nên ở 6 m/s nhịp phát vượt trần 2,2 của `states.ts`; nén ×1,7–1,8 thì nhịp bước gần `base_run`); `unYaw` (bỏ quay quanh trục đứng của Hip từng khung bằng cách xoay ngược xương gốc, tổng góc ghi ở `turn` của `tripoV4Clips.json`: clip xoay tại chỗ thành "thân luôn nhìn +Z, chân bước xoay", game tự quay gốc nên không quay hai lần); `leadFrom` + `leadSec` (chèn trước clip phần nội suy smoothstep từ khung cuối của clip `leadFrom` đã dựng trước đó). `reverse` của `chr-v4-clips.json` chỉ áp cho clip chung, không áp cho clip riêng cùng tên. `react_knockdown` riêng là `noRoot` (clip chung thì không) để khung cuối nằm đúng chỗ khung đầu `react_getup` (ngồi tại gốc); sân khấu nén cả cặp vào `KNOCK_TOTAL_S` 1,2 s như cũ.

**`refSpeed` clip lặp riêng** = tốc độ chân chạm đất (như `base_run`): nhịp phát = tốc độ / `refSpeed` để chân trụ đứng yên trên đất. Pipeline in thêm tốc độ gốc (dịch ngang Hip trên rig NGUỒN trước khi khóa gốc × tỉ lệ độ cao Hip, ví dụ lp lùi 1,93, ngang 1,73 / 1,76): Tripo đặt chân trượt nên chân chạm đất chỉ đi 73–89 % quãng của thân. Thử dùng tốc độ gốc làm `refSpeed` thì bộ hồi quy trôi chân tệ hơn (bảng dưới) nên giữ tốc độ chân. Ở 6 m/s, `lp` lùi cần nhịp 2,34 và ngang phải 2,32, vượt trần 2,2 của `states.ts` nên có trượt nhẹ ở tốc độ tối đa. Seam vòng lặp đo bằng góc Hip THẾ GIỚI giữa khung đầu và khung nguồn tại điểm vòng (`t0 + Dsrc`), không phải khung cuối đã lấy mẫu (gốc Tripo giữ yaw ở xương gốc, Hip cục bộ luôn 0°).

**Sửa tỉ lệ dịch Hip khi retarget clip riêng (T3 08/12, nữ chìm xuống sàn)**: `retargetFrame` nhân dịch Hip với tỉ lệ dịch CỤC BỘ của Hip đích/nguồn, nhưng rig Tripo đặt độ cao ở BoneRoot, Hip cục bộ chỉ ~0,001–0,003 nên tỉ lệ là nhiễu: nam lp → nữ lp 1,40 (đúng ~1,09), → nữ hi 1,78 (~1,06), → nam hi 1,32 (~1,06). Động tác hạ hông bị phóng to: soát dải 8 khung thấy Kiếm tu nữ nằm / ngồi CHÌM dưới sàn ở `react_knockdown`, `react_getup` (và `react_death` T2 cũng vậy). Nay clip riêng Kiếm tu (`KT_EXTRA_CLIPS`, `NU_EXTRA_CLIPS`) dùng tỉ lệ độ cao Hip THẾ GIỚI lúc nghỉ (`hipWorldRatio`, tham số `kHip` của `retargetFrame`; test `chr-v4-retarget.test.ts`). Thư viện `lp` không đổi (cùng rig nguồn, tỉ lệ 1); `nam`, `nu`, `nulp` dựng lại: quay xương, `hitAt`, độ dài, G-khớp giữ nguyên, chỉ dịch dọc Hip (và `refSpeed` đo tay của clip một lần, game không dùng) đổi. **Chưa sửa**: clip chung retarget từ `rig_v04.glb` vẫn dùng tỉ lệ cục bộ cũ (clip riêng cũ của Lâm Thồn gỡ 08/12) (`rig_v04` → lp 0,89 so với thế giới 1,01; → nữ lp 1,24 / 1,10; → Lâm Thồn 1,30 / 1,07): sửa sẽ đổi mọi thư viện kể cả Lâm Thồn và số đo phòng di chuyển, để PR riêng.

**Soát hình T3** (dải 8 khung nam lp / nữ lp ở Diễn Võ): `skill_phan_anh` đạt (gạt kiếm ngang ngực tay trái vuốt sống kiếm, nâng kiếm qua vai 0,5–0,8 s, về thế; khung trúng 0,4 s rơi lúc bắt đầu nâng kiếm, đỉnh động tác hơi muộn hơn `hitAt`); `react_knockdown` đạt (ngã ngửa, nằm yên từ ~1,1 s); `react_getup` dùng được (nằm → ngồi xếp chân → chống tay đứng dậy, cuối đứng thả lỏng kiếm thấp, không về thế thủ; lúc ngồi 0,3–0,9 s vạt áo xòe nhọn như bông hoa ở cả hai giới, do trọng số áo khi ngồi bệt; trong game cặp này nén ~3× nên chỉ lướt qua); `move_run_back` dùng được (thân thẳng, chân lùi đúng nhịp, nhưng hai tay co trước ngực, không thấy cầm kiếm thấp như prompt); `move_strafe_l` đạt (bước ngang, kiếm ngang trước người); `move_strafe_r` dùng được (bước chéo kiểu đi, kiếm cầm thấp chĩa ra sau); `move_turn_l/r` sau bỏ quay chỉ còn chân bước nhỏ tại chỗ (đúng ý đồ, chưa phát).

**Chọn clip chạy theo hướng (Chơi tay, `game/idle/stagePresenter.ts` `trackSpeed`)**: model có đủ ba clip (`hasDirLoco()` của `SkinnedPlayer`) thì khi chạy, hướng chạy so với hướng ngắm (`aimHold.yaw`) được chia 4 ô (`aimLocoSector`, `game/action/renderLerp.ts`: tới / trái / phải / lùi, biên ±45°, trễ 15°); thân quay về `hướng chạy − ô` nên `moveAngle` đúng bằng trục clip (0, ±90°, 180°); clip `run` / `strafeL` / `strafeR` / `back` chọn theo góc chạy so với thân ĐANG VẼ cùng khung (`locoDirOfSector`, trễ `LOCO_SNAP_HYST` 5°) rồi ép vào model qua `PlayerVis.locoDir` (`LocoDirHold.force`, không qua bộ lọc giữ 0,15 s của `locoDirOf`); ±135° làm tròn đối xứng (cả hai chéo sau ra lùi); ngực vặn phần còn lại tới hướng ngắm (≤ 45° + 15°). Chuyển clip dùng crossfade + đồng pha của `enterBase`; nhịp phát = tốc độ / `locoRef` của trạng thái (`dirLocoRefs`, `tripoV4.ts`). Bám đất `FootPin` đo vận tốc chân theo trục clip (`axis`: π lùi, ±π/2 ngang; `PinFoot.velAlong`, `slantOf(moveAngle, back, axis)`), clip lùi riêng không phát ngược. Model thiếu clip (trước 08/12 là Lâm Thồn; nay mọi thư viện có đủ nên Lâm Thồn cũng chạy theo hướng) giữ đường cũ: thân theo hướng chạy (`bodyYawWhileAiming`, vặn ≤ 90°), lùi bằng `base_run` phát ngược (`aimRunBack`, `backRunOf`); `FALLBACK` của `states.ts` đưa `back`/`strafe*` về `run`. Không cấp phát mỗi khung (hàm thuần, trường số).

**Núm `anim.dirLoco`** (`DIR_LOCO` ở `ikpose.ts`, MẶC ĐỊNH BẬT từ 08/12 (người dùng duyệt sau khi sửa trôi chân #1558; số ở đoạn "Sửa trôi chân" dưới; chạy ngang còn trượt hơn đường cũ ở vài kịch bản do clip Tripo)): tắt thì `hasDirLoco()` trả false và mọi nhân vật về đường cũ, để A/B ở Diễn Võ (Bộ chỉnh A/B, `__dienvo.run.locoAb`).

**Bộ hồi quy Diễn Võ (WebGPU, 08/12; trôi chân đứng R | L, mốc = nhánh main sau T2)**: chọn clip theo hướng làm ngực luôn đúng mục tiêu khi chém lúc chạy (0–0,2° so với 4–7° ở main, `castAim` 7,2° → 0,0°) nhưng **trôi chân tệ hơn** ở phần lớn kịch bản thả diều: `kiteSD` 0,22 | 0,20 → 0,48 | 0,29, `kiteD` 0,33 | 0,24 → 0,42 | 0,23, `castAimD` 0,28 | 0,20 → 0,23 | 0,38, `castAimWD` 0,36 | 0,27 → 0,23 | 0,37, `kiteW` 0,49 | 0,44 → 0,50 | 0,60, `kiteWD` 0,34 | 0,33 → 0,70 | 0,54, `fight` 0,30 | 0,49 → 0,64 | 0,53, `castRing` 0,54 | 0,50 → 0,71 | 0,70; độ đổ lùi `kiteSD` 3,7° → 5,8°, `kiteD` 4,6° → 5,7°; chạy thẳng / quay / vòng / zíc zắc không đổi. (`refSpeed` = tốc độ gốc thay vì tốc độ chân: tệ hơn nữa, ví dụ `kiteSD` 0,39 | 0,42.) Nguyên nhân khả dĩ: clip Tripo lùi / ngang tự trượt chân trong clip, chuyển giữa bốn clip khi hướng ngắm đổi, và ghim chân chạm giới hạn duỗi nhiều hơn (5–6 % khung so với 1–5 %). Số đo phòng di chuyển trước đây chỉ coi clip `run`/`walk` là "chạy" nên bỏ qua khung phát clip lùi / ngang (trôi chân ra 0, tỉ lệ đứng 0 % / 100 %); `readGait` nay tính cả ba clip này.

**Sửa trôi chân (08/12, nhánh `ao/dirloco/foot-drift`; núm VẪN TẮT mặc định)**: đo từng khung (`stanceSlip` tách theo trạng thái ghim, tìm khung trôi lớn nhất) thấy bốn nguyên nhân, hai cái đầu làm hỏng CẢ hai đường (bật / tắt núm) và là phần lớn nhiễu của số cũ:

1. **Lao thân khi chém lúc chạy** (`SkillPoses.onFx`, đường FX của Chơi tay): đòn thường bắt đầu ở `from` = khung trúng − `FX_LEAD` nên cả lớp thân Kiếm tu (`lungeBody`) lẫn tầm lao `reach` (`lungeOffset`) nhảy 0,26–0,30 m trong MỘT khung; chân trụ đang ghim bị kéo quá `maxShift` → thả → chân nhảy ~0,5 m. Quy ước #C53 (`hordeFeelFx`: đang chạy không lao) chưa áp cho đường này. Nay `handleFx` truyền `moving` (tốc độ > `MOVE_MIN`) và `onFx` tắt `lunge` + `reach`.
2. **Khựng đòn đứng cả chân khi chạy**: `HitReact` dừng đồng hồ animation 2–3 khung, gốc vẫn đi 10 cm/khung nên chân ghim lệch dần rồi bật. Nay `animStep` (`states.ts`): model có ghim chân (`footPin`) đang di chuyển đi giờ thật (cùng quy ước `keepMover` của Biển Quái); quái / đứng yên / đồng hồ trận (#C47) như cũ.
3. **Clip chân trễ sau thân** (chỉ núm bật): `dirHold` giữ hướng cũ 0,15 s trong khi thân đã quay sang ô mới, ~9 khung chạy clip ngang với `moveAngle` ≈ 0 (bị cổng `maxSlant` chặn ghim). Sửa bằng ép hướng chân cùng khung (mục trên). Bỏ riêng sửa này: `fight` 0,23 | 0,34 → 0,48 | 0,45, `castRing` 0,37 | 0,45 → 0,55 | 0,53.
4. **Làm tròn lệch ở −135°** (chỉ núm bật): `Math.round(−1,5) = −1` nên chéo sau phải ra chạy ngang phải còn chéo sau trái ra lùi. Bỏ riêng sửa này: `kiteWD` 0,19 | 0,02 → 0,27 | 0,32.

Đã thử và BỎ (không thắng rõ, có kịch bản tệ đi): trần nhịp phát theo tốc độ tương đương (clip lùi / ngang chạm trần 2,2 ở 95 % khung), `refSpeed` đo lại theo chân trụ thật (lùi 2,65, ngang trái 2,48, phải 2,19 m/s thế giới so với 2,51 / 2,73 / 2,53 đang dùng: số cũ đếm cả chân vung thấp), trục đi thật của clip ngang (~100° / −83° thay vì ±90°), mờ ghim theo tốc độ vung. Phần trôi còn lại khi bật núm (`kiteW`, `castAim` R, `castAimD` R) là hình của chính clip ngang: cuối pha chạm chân gần như đứng yên so với thân (vận tốc dọc trục −1 → +6 m/s trong một khung, nhấc 2 cm) nên chân lướt sát đất khi bắt đầu vung; muốn hết phải sửa clip (khóa chân trong pipeline) hoặc làm clip mới.

Bộ hồi quy sau sửa (WebGPU, cùng bản dựng; trôi chân đứng R | L, trong ngoặc: lệch ngực khi chém lúc chạy hoặc độ đổ lùi):

| kịch bản | main núm tắt | núm bật trước sửa | núm tắt sau sửa | núm bật sau sửa |
| --- | --- | --- | --- | --- |
| `fight` | 0,30 \| 0,49 | 0,64 \| 0,53 | 0,18 \| 0,22 | 0,23 \| 0,34 |
| `castAim` (ngực) | 0,31 \| 0,39 (7,2°) | 0,50 \| 0,41 (0,0°) | 0,18 \| 0,35 (6,5°) | 0,31 \| 0,31 (0,0°) |
| `castAimD` | 0,23 \| 0,38 | 0,23 \| 0,38 | 0,20 \| 0,18 | 0,28 \| 0,14 |
| `castAimWD` | 0,23 \| 0,37 | 0,23 \| 0,37 | 0,21 \| 0,16 | 0,27 \| 0,14 |
| `kiteD` | 0,41 \| 0,23 | 0,41 \| 0,23 | 0,20 \| 0,02 | 0,19 \| 0,02 |
| `kiteSD` (đổ lùi) | 0,28 \| 0,29 (6,2°) | 0,48 \| 0,29 (6,2°) | 0,18 \| 0,02 (5,9°) | 0,21 \| 0,07 (5,1°) |
| `kiteW` (ngực) | 0,49 \| 0,44 (3,3°) | 0,50 \| 0,60 (0,0°) | 0,12 \| 0,13 (5,8°) | 0,26 \| 0,28 (0,1°) |
| `kiteWD` | 0,42 \| 0,23 | 0,70 \| 0,54 | 0,20 \| 0,02 | 0,19 \| 0,02 |
| `castRing` | 0,51 \| 0,51 | 0,71 \| 0,70 | 0,36 \| 0,34 | 0,37 \| 0,45 |

Chạy thẳng / quay 180° / vòng / zíc zắc không đổi (không phát clip lùi / ngang). Núm bật sau sửa tốt hơn main núm tắt ở mọi kịch bản (`castAimD` R ngang), nhưng còn kém núm tắt sau sửa ở `kiteW`, `castAim` R, `castAimD`/`castAimWD` R, `fight` L, `castRing` L (hình của clip ngang, đoạn "Đã thử và BỎ") — đổi lấy ngực đúng mục tiêu khi chém lúc chạy (`castAim` 6,5° → 0,0°, `kiteW` 5,8° → 0,1°). Mặc định vẫn tắt, chờ người dùng xem hình.

**Xoay tại chỗ: HOÃN trong game.** `move_turn_l/r` có trong thư viện (xem ở Diễn Võ, `TURN_CLIPS` trong `skillClips.ts`) nhưng không phát: lúc đứng quay mặt gần như luôn đi kèm ra chiêu (clip chiêu ghi đè), và quay gốc trong game (`slewYaw`) không đồng bộ với bước chân của clip nên dễ quay hai lần / trượt chân. Muốn nối: khi đứng yên (không chiêu) và hướng mục tiêu lệch ≥ ~70°, phát clip theo dấu góc và quay gốc đúng `turn` độ theo thời gian của clip (~0,2–1,3 s, bám pha quay của Hip nguồn), tắt `slewYaw` trong lúc đó, góc lệch nhỏ hơn thì giữ `slewYaw`.

**Loại ở T3** (người dùng / soát hình, file còn trong thư mục nguồn): `base_guard` t3a/t3b (tấn ngựa rộng, không giữ thế kiếm), `base_idle_rare` a/b (không có động tác ngắm lưỡi kiếm), `move_strafe_r` bản b (tay kiểu đấm bốc), `move_run_back` bản a (tay đưa lên mặt).

### Lâm Thồn dùng clip Kiếm tu (08/12)

Lâm Thồn có ĐÚNG bộ clip của Kiếm tu (retarget từ `KT_RIG`, 0 credit Tripo); không còn clip mượn tạm hay đường lùi. Chiêu Tuyệt Thức Quyết chưa có clip riêng nên mỗi chiêu nhận clip Kiếm tu gần nhất theo **kiểu động tác** và **khung trúng** (dòng Lâm Thồn của `SKILL_CLIP_BORROW`); nhịp phát = `hitAt` clip / `hitAt` chiêu (`idleClipTiming`, kẹp ×0,8–2,2; đòn thường phát nhịp 1). Dữ liệu chiêu (content, mô phỏng, hướng tu) KHÔNG đổi. Số đo `tripoV4Clips.json` (`lt` / `ltlp`); G-khớp (khung đầu / cuối so với `base_guard`, trung bình mọi xương) giống hệt Kiếm tu vì retarget theo quay thế giới không đổi góc khớp.

| Chiêu / đòn Lâm Thồn | Kiểu, `hitAt` chiêu | Clip | `hitAt` clip `lt` / `ltlp` | Nhịp `lt` / `ltlp` | G-khớp vào / ra |
| --- | --- | --- | --- | --- | --- |
| Đòn thường `phi_kiem`, `_2`, `_3` | chém, 0,26 | `atk_1`, `atk_2`, `atk_3` | 0,267 / 0,267; 0,233 / 0,267; 0,233 / 0,267 | 1 (lệch ≤ 1 khung) | 6,5° / 8,8°; 9,3° / 7,3°; 5,6° / 7,1° |
| Mai Hoa Phong Ấn `skl_mai_hoa_phong_an` (chiêu đặc trưng) | một nhát kiếm ảnh nhanh, 0,2 | `skill_thuan_di` (chém ngang bật tới) | 0,233 / 0,200 | 1,17 / 1,00 | 9,7° / 9,5° |
| Ngưng Thần Ấn `skl_ngung_than_an` (nhánh 20) | ấn định thần một kẻ, 0,25 | `skill_tran_kiem` (đâm kiếm chỉ tay trái) | 0,267 / 0,267 | 1,07 / 1,07 | 9,3° / 11,6° |
| Hô Phong Hoán Vũ `skl_ho_phong_hoan_vu` (nhánh 20) | dựng trận, 0,36 | `skill_ngu_kiem_tran` (tay trái vẽ vòng trận) | 0,367 / 0,400 | 1,02 / 1,11 | 8,1° / 8,4° |
| Phong Ảnh Bộ `skl_phong_anh_bo` (lướt) | lướt 8 đơn vị, dừng 1,8 | `skill_kiem_anh_bo` (cùng số liệu lướt với Kiếm Ảnh Bộ) | 0,333 / 0,300 | 1 | 11,0° / 12,3° |
| Cổ Chỉ Trấn Thế `skl_co_chi_tran_the` (tuyệt chiêu) | vùng r10, 0,9 | `ult_van_kiem` | 0,767 / 0,767 | 0,85 | 10,8° / 10,3° |
| Chiêu chung (Kiếm Khí Trảm, Thiên Kiếm Vũ, Lôi Đình, Hộ Thể, Hồi Nguyên) | như Kiếm tu | clip riêng `skill_*` như Kiếm tu | | | như Kiếm tu |

Clip Tripo cũ của Lâm Thồn (`co_chi.glb`, `fly_hover`, `tam_anh`, rig `rig_v01.glb`) giữ nguyên trong thư mục nguồn, chỉ thôi xuất.

**Thay bằng clip riêng**: đưa clip vào thư viện (mục "Dựng model/clip Tripo mới"; pipeline đòi mọi thư viện có cùng danh sách nên clip riêng một model phải xuất sang cả sáu thư viện), rồi sửa ĐÚNG MỘT dòng của `SKILL_CLIP_BORROW` thành tên clip đó (`skill_<tên>`).

## Một trang phục (từ 01/12)

Mỗi giới đúng một trang phục (`chr_v4_nam`, `chr_v4_nu`; Lâm Thồn `chr_lam_thon` chỉ nam). Không còn bộ trang phục theo trang bị, tủ ngoại trang, nhuộm hay màu đạo bào (đã gỡ cùng pipeline `--sets` và `chr-v4-mixamo`); trang bị chỉ đổi chỉ số. Lịch sử: `git log -- apps/client/src/game/character/v4Dye.ts`.

### Không Thủy Mặc trên nhân vật, quái và boss (từ 01/12)

Nhân vật người chơi (Kiếm tu nam lp/hi, nữ, Lâm Thồn lp/hi, cả đối thủ Luận Đạo dùng cùng model) **và quái/boss** hiển thị **chất liệu gốc** (Tripo/GLB) dưới ánh sáng sân khấu thường: không tô bậc kiểu mực (`toonBands`, `toonBandsInk`), không viền mực (`InkHulls`, đã xóa), quái không còn thang mực/tan mực khi vào-chết/loang chân (`actorInk`, `inkPools`, cờ `tmActor` đã xóa; quái chết ẩn sau 3 s như trước Thủy Mặc). Giữ nguyên: nền/sân khấu/UI/VFX Thủy Mặc, vạch cảnh báo đòn địch và VFX chiêu của quái, `markVfxMask` (chỉ loại vật liệu khỏi bút Kuwahara để thân không bị nhòe cọ), `rimLight` + hero light, kiếm thủ tục (jian Thủy Mặc là đạo cụ). `inkHull.ts` chỉ còn hằng số nét mực dùng cho vật trong phòng Sandbox. Không có cờ lùi. Hệ quả: màu viền theo **trạng thái quái** (yếu/vỡ giáp/chuyển pha, `inkStateOf`) không còn. Lưu ý đo: kịch bản `chrv4` tự đặt `style=goc` (không mực): so sánh style phải thêm `--query style=thuymac`; số draw call dao động ±12 theo khung có vẽ bản đồ bóng hay không, đo ổn định bằng `shadowhz=1`.

## Hai giới

Cùng tên xương và hướng nhìn nhưng quay cục bộ của xương khác nhau, nên mỗi giới dùng thư viện clip của chính nó (clip Tripo của nữ chuyển động giống nam, đã kiểm số đo seam/trượt/hông).

## Engine (`apps/client/src/game/character/tripoV4.ts`)

- `PlayerSkinsV4 extends PlayerSkins`, chọn ở `entities.ts` khi `FLAGS.chr === 'v4'`; chỉ đổi cách dựng **người chơi** (cả mình). NPC, bóng tâm ma, Nguyên Anh giữ đường cũ. Asset v4 lỗi → rơi về v3; đang nạp → model khối (như v3).
- Dựng bằng `SkinnedPlayer` (cùng lớp người chơi v1): clip nền theo `clipMapOf` (`V4_CLIP_MAP` + clip riêng cùng vai; đứng/thủ thế/đi/chạy/trúng đòn/chết/né; nhảy/bay/thiền lùi về đứng), chiêu/tuyệt chiêu/lướt bằng `playClip` (mục "Chỉ clip Tripo"), IK bám đất `ground: 'biped'` (bảng tên xương `IkRig` đã có sẵn tên Tripo `Pelvis, Waist, Spine01…`), tiếng bước chân/vệt theo `steps` của clip chạy. Không còn nướng clip từ dữ liệu pose (07/12).
- **Đòn thường (`phi_kiem`, `_2`, `_3`) dùng clip Tripo** `atk_1..3` ở nhịp 1 (08/12, mọi model; khung trúng ≈ 0,26 s như `skills.json`; bản cắt + ×1,7 của `atk_old_1..3` gỡ 08/12); nửa thân trên theo clip, chân theo clip chạy/đứng (`maskClip`). Mọi hướng (Kiếm tu, Lâm Thồn) dùng chung ba đòn này (`skillClips.ts#BASIC_MOVES`, động tác `perform` dựng ở `moveLib.ts`).
- Kiếm: xương `dtl_sword` thêm vào Spine02 lúc dựng mẫu (chuôi sau vai phải sát lưng, mũi chéo xuống hông trái, vỏ lưng), cầm ở tay phải theo hàng khớp ngón (ngón trỏ→ngón út = hướng mũi). Bàn tay Tripo luôn xòe (clip không có kênh ngón) nên `TripoV4Player` nắm các ngón quanh chuôi khi kiếm ở tay. Cùng `SwordSocket`, vỏ sáng cường hóa, `bladePoints` cho vệt kiếm như người chơi v1. Rút/tra kiếm không có động tác riêng (pose IK `rut_kiem`/`tra_kiem` gỡ 07/12): kiếm vào tay khi đòn thường / clip chiêu phát (`TripoV4Player.playClip`).
- Vật liệu: `metalness 0`, `roughness ≥ 0,8` (Tripo mặc định metallic 1 → như nhựa), `rimLight`; khi `FLAGS.da` thì `toonBands` + `markVfxMask`, nên đi chung đường toon/viền mực (`InkHulls`) của style Dạ Họa/Thủy Mặc.

## Số đo nghiệm thu (29/11/2026, Chromium phần mềm, một người trong Sandbox)

| | v3 nam | v4 nam | v4 nữ |
| --- | --- | --- | --- |
| Draw call / tam giác (cả cảnh) đứng | 29 / 236,5k | 29 / 236,0k | 29 / 238,0k |
| Draw call / tam giác chạy | 27 / 177,2k | 27 / 177,1k | 27 / 178,5k |
| CPU khung trung vị (ms, `cpuAvg`) đứng / chạy | 3,21 / 3,32 | 2,26 / 2,55 | 2,68 / 2,73 |
| Heap JS (MB) đứng | 420 | 484 | 505 |

Cùng lượt đo, cùng máy (`pnpm --filter @dtl/perf exec tsx src/chrv4.ts --only idle,perf [--v3 1]`, có `perf.lock`). CPU v4 thấp hơn v3 (không có lớp Thân Pháp/lò xo vạt/clip UAL retarget); heap cao hơn ~65-85 MB (texture 3×2048² mỗi giới, nạp lười). Chưa đo đám đông.

`pnpm --filter @dtl/asset-pipeline exec tsx src/chr-v4-stretch.ts` skin trên CPU và đo giãn/nén cạnh theo từng khung của từng clip: ở bind ra 1,00 (kiểm công thức); khi chạy clip, ~0,5% cạnh (nách, háng, khuỷu) giãn 1,4–2,2× hoặc nén còn 0,4–0,7× (thế đứng dang chân/giơ tay của Tripo lệch xa A-pose bind); hình nhìn không xé, không lõm. Nam và nữ tương đương.

## Chưa làm / việc sau

- Có model bộ `de_tu`, `huyen_giap`, `dan_tam`, `kinh_quang` (hai giới); 8 bộ còn lại chờ người dùng thả model. Nhuộm 3 kênh/mặt nạ vẽ tay cho bộ cao cấp chưa làm. Tóc/áo không có xương lò xo.
- Clip `draw`/`sheathe`/`emote_bow`/`hit_heavy` chưa từng nối vào máy trạng thái nên đã gỡ khỏi thư viện (07/12); rút/tra kiếm không còn động tác riêng (pose IK `rut_kiem`/`tra_kiem` gỡ 07/12): kiếm vào tay khi đòn/clip chiêu phát.
- Clip riêng cho từng chiêu: đợt P1 (5 chiêu + 3 đòn thường + tuyệt chiêu) và T2 (10 chiêu + đứng nghỉ / phản ứng / vào sân / thắng) của Kiếm tu xong 08/12; T3 (Phân Anh Kiếm Ảnh, hất ngã / đứng dậy, chạy lùi / ngang, xoay 90° chưa phát) xong 08/12; còn `base_guard` mới (bản T2 và T3 đều bị bỏ), `base_idle_rare` (bỏ ở T3), nối clip xoay vào game và clip riêng cho chiêu Lâm Thồn (đang dùng clip Kiếm tu gần nhất, mục "Lâm Thồn dùng clip Kiếm tu"). Plan làm lại toàn bộ clip Kiếm tu nam/nữ bằng Tripo (33 vai, 25 motion lõi, nhịp khung trúng theo `hitAt`, chính sách nữ, prompt Tripo, cổng Diễn Võ): `docs/prompts/kiem-tu-anim.md`; tấm khung khóa Codex từng clip: `tools/codex-assets/motions.json` (`node tools/codex-assets/gen.mjs motion <id>`).
- Đi lùi/đi ngang dùng clip chạy (không có clip riêng). Cần clip Tripo: chạy lùi, chạy ngang trái/phải, đòn thứ ba thật (đang dùng clip bật nhảy), thế thủ không che mặt.
- Walk/run Tripo là clip "tại chỗ": tốc độ phát theo vận tốc (tối đa ×2,2); chạy nhanh (5,4 m/s) bước nhanh hơn dáng gốc.

## Kiếm thủ tục (01/12)

Kiếm cầm tay/lưng không còn GLB: `proceduralSwordTemplate()` (`game/character/swordModel.ts`) dựng jian Thủy Mặc dùng chung với bộ VFX (`render/vfx/jian.ts`), một mesh một draw call, gắn xương `dtl_sword` như cũ. Id `prop_kiem_*` trong dữ liệu vật phẩm chỉ còn là khóa kiểu kiếm/màu hào quang.

## Kiếm Long Uyên của Kiếm tu (03/12, PR4 chế độ hành động)

Kiếm tu (nam/nữ, cả đối thủ Luận Đạo) cầm **Âm Dương Long Uyên Kiếm**: bản TSL của kiếm thủ tục người dùng gửi (4 phong cách); **Lâm Thồn giữ jian thủ tục** (`apps/client/src/game/character/swordProc.ts`, có vỏ). Chọn ở `TripoV4Players.create` (`apps/client/src/game/character/tripoV4.ts`): khóa `lt`/`ltlp` → jian, còn lại → Long Uyên.

- **Mã:** `apps/client/src/render/weapons/longUyen/` — `styles.ts` (bảng màu `LONG_UYEN_STYLES`, khóa `LONG_UYEN_STYLE_KEYS`), `geometry.ts` (hình, số đo `LONG_UYEN_INFO`), `materials.ts` (5 vật liệu TSL dùng chung, `setLongUyenStyle`, atlas `DataTexture` 256² thủ tục), `sword.ts` (`createLongUyen`, lớp `LongUyenSword`, `longUyenOf`). Nối phong cách với Cài đặt: `apps/client/src/game/character/longUyenStyle.ts`.
- **Quy ước gắn:** như mọi kiếm (`apps/client/src/game/character/swordModel.ts`): đốc Y = 0 (chóp đốc), mũi +Y, dài `LONG_UYEN_LEN` = `SWORD_BASE_LEN` (0,95 m) × hệ số bậc kiếm (0,96 + 0,02·bậc); tay nắm ở `grip` (lệch về đốc để không chạm móng rồng). Hộ thủ là đĩa đứng trong mặt phẳng lưỡi (bán kính tới móng ≈ 0,082 m) nên khi tra trên lưng nằm áp lưng. Không vỏ: kiếm trần trên lưng, hào quang + hạt mờ dần rồi ẩn (không tốn draw call) khi tra.
- **5 draw call/thanh:** lưỡi hình thoi (`aSide` −1..1: nửa dương/âm, dải phù văn sống lưỡi, viền), thân gộp tô theo `aMat` (hộ thủ + 8 móng, chuôi, rồng cuộn + vây, đốc, tua đung đưa theo `aSway` trong vertex shader), hai đĩa thái cực (xoay hình trong shader), 4 tấm hào quang gộp (`aYin`; âm trộn thường, dương cộng sáng ở phong cách tối nhờ trộn alpha nhân sẵn — một lưới), 40 hạt quad billboard (quỹ đạo trong vertex shader, trộn thường để vào mặt nạ Họa Cảnh). Mỗi lớp dương ≤ 1,2 HDR để hai tấm chéo + hạt cộng dồn không vượt 2,4 khi tụ lực đầy. `MeshStandardNodeMaterial` tắt đèn (Basic ném lỗi dưới pass MRT trên WebGL2), khối giả bằng hướng sáng cố định + fresnel, HDR ≤ 2,4, `markBloom` × `VFX_BLOOM_K`.
- **Chưa biên dịch trước:** thử `compileObject` một bản tạm lúc `EntityManager.setWarm` (khởi động engine) làm WebGPU dựng pipeline thiếu đầu ra MRT (`setPipeline ... not GPURenderPipeline`, `targets[1]`) nên đã bỏ; Kiếm tu đầu tiên ra sân biên dịch 5 vật liệu tại chỗ (khựng một lần). Nếu cần warm, gọi sau khi pass cảnh đã vẽ khung đầu.
- **Phong cách:** `thuymac` (MẶC ĐỊNH), `donghua` (Ngân Long), `khackim` (Khắc Kim), `uminh` (U Minh). Đỏ ở `khackim`/`uminh` là ngoại lệ người dùng duyệt (mỹ phẩm tự chọn). Cài đặt → Phong cách kiếm (`swordStyle` trong `apps/client/src/ui/idle/idleSettings.ts`, lưu máy); cờ `?swordStyle=` ghi đè (chụp ảnh). Từ PR9 (03/12) phong cách CHỈ áp cho kiếm của nhân vật mình: màu là uniform cập nhật theo từng lưới (`userData.luOwn`, `LongUyenSword.setOwn` do `EntityManager` gọi cho người chơi cục bộ + bản xem trước, `apps/client/src/game/entities/entities.ts`); đối thủ Luận Đạo / người khác luôn `thuymac` (đỏ chỉ dành cho vạch cảnh báo của địch). Đổi tức thì, không biên dịch lại.
- **API cho PR9 (trận thái cực + tung chiêu 3 pha):** `SkinnedPlayer.longUyen` (`apps/client/src/game/character/playerSkins.ts`) hoặc `longUyenOf(obj)` → `setCharge(0..1)` (phù văn/viền sáng, thái cực hộ thủ quay nhanh có tích phân pha, hào quang/hạt đậm; charge > 0 cũng hiện hào quang khi kiếm trên lưng); phong cách thực của một thanh: `lu.style` (VFX chiêu dùng cùng màu kiếm). VFX chiến đấu (PR9): xem `docs/handbook/vfx-animation.md` mục "VFX chiến đấu Long Uyên".
- **Chụp:** `pnpm shots ktstage --lab basic --path kiem_tu --cam side --dist 7 --query swordStyle=<khóa>`; cận kiếm `--show sword [--dist 1.3]` (bản sao nằm ngang trước camera, `tools/perf/src/scenarios/ktstage.ts`). Test: `apps/client/src/render/weapons/longUyen/longUyen.test.ts`, `apps/client/src/game/character/longUyenMount.test.ts`.
