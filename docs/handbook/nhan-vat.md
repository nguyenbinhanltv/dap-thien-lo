# Nhân vật người chơi

Nhân vật người chơi là **ba model Tripo low-poly** dùng **một bảng 37 clip** (ba thư viện clip, cùng danh sách tên). Kiếm tu nam và Kiếm tu nữ là hai giới của hướng tu duy nhất `kiem_tu`; **Lâm Thồn chỉ là một model** (mở ở cấp 30, `IDLE_MODELS = kiem_tu | lam_thon`, `IdleCharState.model`), cùng hướng tu, cùng bộ chiêu, cùng clip. Mỗi model một trang phục; trang bị chỉ đổi chỉ số. Nhân vật (cả đối thủ Luận Đạo) dùng **chất liệu gốc** dưới ánh sáng sân khấu: không tô mực, không viền mực (Thủy Mặc chỉ ở nền, UI, VFX).

## Model và asset

| Khóa `HeroKey` | Model | Thư viện clip | Rig nguồn (`<DTL_ASSET_SOURCE>/3d/nhan-vat/…`) | Tam giác LOD0 / 1 / 2 | Cao |
| --- | --- | --- | --- | --- | --- |
| `m` Kiếm tu nam | `chr_kiem_tu_nam` | `anim_kiem_tu_nam` | `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/rig_lp.glb` | 4 870 / 2 432 / 974 | 1,78 m |
| `f` Kiếm tu nữ | `chr_kiem_tu_nu` | `anim_kiem_tu_nu` | `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nu/tripo/rig_lp.glb` | 5 111 / 2 555 / 1 017 | 1,68 m |
| `lt` Lâm Thồn | `chr_lam_thon` | `anim_lam_thon` | `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_lam_thon/tripo/rig_lp.glb` | 4 934 / 2 466 / 986 | 1,78 m |

- **Texture**: 3 × KTX2 2048² (màu, normal, ORM). Lớp ngân sách `player_v4` trong `assets/budgets.json` (LOD0 ≤ 25 000 tam giác, 80 xương; tên lớp giữ nguyên vì nằm trong manifest); hồ sơ `assets/source/chr/<id>/meta.json`, `assets/source/anim/<id>/meta.json`.
- **Rig**: 78 xương kiểu Tripo (`BoneRoot, Hip, Pelvis, L_Thigh, L_Calf, L_Foot, Spine01/02, Waist, NeckTwist01, Head, L_Upperarm, L_Hand, L_Index1…`), cùng tên ở cả ba model nhưng khung quay cục bộ khác nhau (mỗi lần Tripo tự rig ra một khung): vì vậy mỗi model có thư viện clip riêng, retarget theo quay thế giới. Model Tripo nhìn +X lúc bind; pipeline xoay xương gốc −90° quanh Y (`bakeFacing`, `tools/asset-pipeline/src/chr-tripo-facing.ts`) cho cả model lẫn thư viện nên mọi thứ nhìn +Z như quy ước game.
- **Client** (`apps/client/src/game/character/heroModels.ts`): `HeroKey` `m`/`f`/`lt`, `HERO_MODELS`, `HERO_LIBS`, `HERO_HEIGHT`, `heroKeyOf(g)` (chuỗi lạ → `m`; mọi chỗ đọc số đo clip đi qua hàm này). Lâm Thồn: sân khấu chọn khóa `lt` theo model của thực thể (`StagePresenter.gOf`). `PlayerSkins` dựng mọi người chơi (kể cả mình) bằng `HeroPlayers`, nạp lười: đang nạp hoặc asset lỗi thì hiện model khối. Vật liệu (`templateOf`): `metalness 0`, `roughness ≥ 0,8` (Tripo mặc định metallic 1, nhìn như nhựa), `flatShading`, `rimLight`.
- **Máy hoạt hình**: `SkinnedPlayer` (`skinned.ts`, `playerSkins.ts`): clip nền theo `clipMapOf()` (`HERO_CLIP_MAP`), chiêu / tuyệt chiêu / lướt / vào sân / thắng phát bằng `playClip`, IK bám đất `ground: 'biped'`, khóa chân trụ `FootPin`, lò xo cổ/lưng `OverlapSecondary`, lọc nửa thân `maskClip` (clip chiêu chồng lên chân đang chạy); thứ tự lớp sau mixer: `docs/handbook/dien-vo-truong.md` mục "Lớp xử lý và lớp vẽ kiểm tra". Mọi animation là clip Tripo; không có pose IK nướng lúc chạy.

## Kiếm

- Xương `dtl_sword` thêm vào Spine02 lúc dựng mẫu (`addSwordBone`): tra trên lưng (chuôi sau vai phải, mũi chéo xuống hông trái), cầm ở tay phải theo hàng khớp ngón (ngón trỏ → ngón út = hướng mũi). Bàn tay Tripo luôn xòe (clip không có kênh ngón) nên `HeroPlayer` nắm các ngón quanh chuôi khi kiếm ở tay. Kiếm vào tay khi đòn thường / clip chiêu phát; vào sân và thắng đổi kiếm theo mốc của clip (mục "Mốc đổi kiếm").
- Kiếm không phải GLB: Kiếm tu (nam/nữ, cả đối thủ Luận Đạo) cầm **Âm Dương Long Uyên Kiếm**, Lâm Thồn cầm jian thủ tục có vỏ (`apps/client/src/game/character/swordProc.ts`); chọn ở `HeroPlayers.create` theo khóa (`lt` → jian). Kiếm thủ tục chung: `proceduralSwordTemplate()` (`game/character/swordModel.ts`, dùng chung với VFX `render/vfx/jian.ts`). Id `prop_kiem_*` trong dữ liệu vật phẩm chỉ còn là khóa kiểu kiếm/màu hào quang.

### Long Uyên Kiếm

- **Mã:** `apps/client/src/render/weapons/longUyen/` — `styles.ts` (bảng màu `LONG_UYEN_STYLES`, khóa `LONG_UYEN_STYLE_KEYS`), `geometry.ts` (hình, số đo `LONG_UYEN_INFO`), `materials.ts` (5 vật liệu TSL dùng chung, `setLongUyenStyle`, atlas `DataTexture` 256² thủ tục), `sword.ts` (`createLongUyen`, lớp `LongUyenSword`, `longUyenOf`). Nối phong cách với Cài đặt: `apps/client/src/game/character/longUyenStyle.ts`.
- **Quy ước gắn:** như mọi kiếm (`swordModel.ts`): đốc Y = 0, mũi +Y, dài `LONG_UYEN_LEN` = `SWORD_BASE_LEN` (0,95 m) × hệ số bậc kiếm (0,96 + 0,02·bậc); tay nắm ở `grip`. Không vỏ: kiếm trần trên lưng, hào quang + hạt mờ dần rồi ẩn khi tra.
- **5 draw call/thanh:** lưỡi, thân gộp (hộ thủ + móng, chuôi, rồng, đốc, tua đung đưa trong vertex shader), hai đĩa thái cực, 4 tấm hào quang gộp, 40 hạt billboard. Mỗi lớp dương ≤ 1,2 HDR (cộng dồn ≤ 2,4), `markBloom` × `VFX_BLOOM_K`. `MeshStandardNodeMaterial` tắt đèn (Basic ném lỗi dưới pass MRT trên WebGL2). Chưa biên dịch trước (thử `compileObject` lúc khởi động làm WebGPU dựng pipeline thiếu đầu ra MRT): Kiếm tu đầu tiên ra sân biên dịch tại chỗ.
- **Phong cách:** `thuymac` (MẶC ĐỊNH), `donghua`, `khackim`, `uminh` (đỏ ở hai kiểu sau là ngoại lệ người dùng duyệt). Cài đặt → Phong cách kiếm (`swordStyle`, `apps/client/src/ui/idle/idleSettings.ts`), cờ `?swordStyle=` ghi đè. Chỉ áp cho kiếm của nhân vật mình (`LongUyenSword.setOwn`, gọi ở `apps/client/src/game/entities/entities.ts`); đối thủ luôn `thuymac`.
- **API:** `SkinnedPlayer.longUyen` hoặc `longUyenOf(obj)` → `setCharge(0..1)`; `lu.style`. VFX chiến đấu: `docs/handbook/vfx-animation.md` mục "VFX chiến đấu Long Uyên".
- **Chụp / test:** `pnpm shots ktstage --lab basic --path kiem_tu --cam side --dist 7 --query swordStyle=<khóa>`, cận kiếm `--show sword`; `apps/client/src/render/weapons/longUyen/longUyen.test.ts`, `apps/client/src/game/character/longUyenMount.test.ts`.

## Pipeline: `pnpm chr:build`

`tools/asset-pipeline/src/chr-build.ts` (gọi `chr-tripo-model.ts` trước) dựng `assets/build/raw/{chr_kiem_tu_nam,chr_kiem_tu_nu,chr_lam_thon,anim_kiem_tu_nam,anim_kiem_tu_nu,anim_lam_thon}.glb` và `apps/client/src/game/character/heroClips.json` (theo khóa `m`/`f`/`lt`: thời lượng, `loop`, `hitAt`, `refSpeed`, `steps`, `own`, `swordAt`/`swordDrawn`, `turn`; sinh tự động, đừng sửa tay). Sau đó `pnpm assets:optimize --only <id>` cho sáu id, `pnpm assets:push`, commit `manifest.json` + `heroClips.json` + `assets/asset-lock.json` (push ghi lại sổ khóa theo file có trên máy: đối chiếu với git, chỉ giữ dòng của mình).

- **Model** (`chr-tripo-model.ts`, `TRIPO_MODELS`): đọc `rig_lp.glb`, bỏ clip, hàn đỉnh, giảm lưới (trần 24 000; bản low-poly không giảm), `bakeFacing`. Mỗi file nguồn một mesh skin, có thể nén meshopt (pipeline tự giải nén).
- **Thư viện clip**: cây xương trần + clip đặt tên game. Lấy mẫu lại 30 fps, chỉ giữ kênh quay (+ dịch của `Hip`), bỏ track trùng thế nghỉ, khép vòng clip lặp (`LOOP_CLIPS`: 25% khung cuối trượt về khung đầu), đo `refSpeed` (tốc độ bàn chân chạm đất), `steps`, `hitAt` (`HIT_CLIPS`: lúc tay phải nhanh nhất so với Hip, bỏ 15% đầu; `TWO_HAND_HITS` lấy tay nhanh hơn trong hai tay).
- **Hai loại clip**:
  - **clip chung** (5 clip): retarget theo quay thế giới từ rig nguồn `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/rig_v04.glb` (`NAM_DONOR`, 51 clip Tripo do người dùng sinh, nhìn +Z); ánh xạ tên game → tên clip nguồn ở `tools/asset-pipeline/data/chr-clips.json` (`reverse` đảo thời gian; `pnpm chr:build -- --list` liệt kê clip nguồn khác nhau, gộp bản trùng bit `.001`, kèm gợi ý tên theo `PROMPT_PREFIX`);
  - **clip riêng** (32 clip, `own: true`): Tripo text_to_motion đã retarget lên rig Kiếm tu nam (`KT_RIG`), khai ở `KT_EXTRA_CLIPS`, xuất sang CẢ BA thư viện; clip riêng nữ (`NU_EXTRA_CLIPS`, rig `NU_RIG`) chỉ có `base_idle`. Rig nguồn của clip riêng nhìn +X nên nạp bằng `loadSource(doc, TRIPO_FACE_DEG)` (kênh quay của xương gốc nhân trước quay Y; nạp thiếu bước này mọi động tác gập/vung quay sai trục). Dịch Hip của clip riêng nhân tỉ lệ độ cao Hip THẾ GIỚI lúc nghỉ (`hipWorldRatio`, tham số `kHip` của `retargetFrame`): rig Tripo đặt độ cao ở BoneRoot, tỉ lệ dịch cục bộ là nhiễu và làm nữ / Lâm Thồn chìm xuống sàn khi nằm/ngồi.
- Clip riêng mang **cùng tên** clip chung cùng vai thì thay nó trong thư viện (không có hai clip trùng tên). Cuối `buildChr`, `clipSetErrors` **dừng pipeline nếu ba thư viện có danh sách clip khác nhau** (test `chr-build-clipset.test.ts`), nên client không có đường lùi theo model.
- Trường của `KtClip`: `file`; `from`/`to` (giây, `from` âm = giữ khung đầu thêm); `noRoot` (khóa dịch ngang của Hip về khung t = 0 của clip NGUỒN); `hitMin`/`hitMax` (cửa sổ tìm khung trúng khi clip nhiều đỉnh); `rate` (lấy mẫu nhanh `rate` lần: clip chạy ngang Tripo bước ngắn); `unYaw` (bỏ quay quanh trục đứng của Hip, tổng góc ghi ở `turn`); `leadFrom` + `leadSec` (chèn đoạn nội suy từ khung cuối của clip khác: `react_getup` nối liền tư thế nằm của `react_knockdown`).
- Công cụ phụ: `chr-math.ts` (FK, quaternion), `chr-stretch.ts` (`pnpm --filter @dtl/asset-pipeline exec tsx src/chr-stretch.ts`: skin trên CPU, đo giãn/nén cạnh từng khung từng clip; ~0,5% cạnh ở nách, háng, khuỷu giãn 1,4–2,2× khi dang chân/giơ tay, nhìn không xé).

## Tên clip

Mọi clip mang tên `<nhóm>_<tên>`; tiền tố là nhóm của cây Thư viện ở Diễn Võ (`clipCatalog.ts#CAT_OF_PREFIX`): `base_` nền, `atk_` đòn thường, `move_` di chuyển, `skill_` chiêu, `ult_` tuyệt chiêu, `react_` phản ứng, `cue_` sân khấu. Tên FILE GLB nguồn giữ như lúc tải (`kt_*.glb`, `atk_2_v03.glb`…). Phần Diễn Võ đã nhớ theo tên clip cũ được chuyển một lần (`apps/client/src/game/dienvo/clipRename.ts`). Clip của quái/boss không theo quy ước này.

## Bảng 37 clip

Cả ba thư viện có đúng 37 clip dưới đây. Số đo là của `m` ở nhịp 1 (`heroClips.json`); clip riêng retarget theo quay thế giới nên góc khớp giống nhau ở ba model, `hitAt` lệch ≤ 1 khung, `refSpeed` theo tỉ lệ rig. Nguồn: **C** = clip chung từ `rig_v04.glb`, **R** = clip riêng Kiếm tu (`<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/clips/`, mã task Tripo ở `tasks.txt` cùng thư mục).

| Clip | Nguồn | Dài (s) | `hitAt` | Dùng cho |
| --- | --- | --- | --- | --- |
| `base_idle` | R (nữ: bản riêng `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nu/tripo/clips/kt_base_idle_nu.glb`) | 3,97 lặp | | đứng nghỉ (`BASE_IDLE`) |
| `base_guard` | C | 2,97 lặp | | thế thủ (`BASE_GUARD`), nền mà clip một lần quay về; thế chuẩn của cổng G-khớp |
| `base_walk` / `base_run` | C | 1,97 lặp | | đi / chạy (nhịp = tốc độ / `refSpeed`, trần 2,2) |
| `move_run_back`, `move_strafe_l`, `move_strafe_r` | R | 1,07 / 0,47 / 0,50 lặp | | chạy lùi / ngang khi ngắm (`DIR_LOCO_CLIPS`) |
| `move_turn_l`, `move_turn_r` | R | 1,50 | | xoay 90° tại chỗ (`TURN_CLIPS`, CHƯA phát trong game) |
| `move_dodge` | C | 2,00 | | chiêu lướt không có dòng riêng (`DASH_CLIP`) |
| `atk_1`, `atk_2`, `atk_3` | R | 0,80 / 0,80 / 0,93 | 0,23 / 0,27 / 0,27 | ba đòn thường `phi_kiem`, `_2`, `_3` (`BASIC_MOVES`, phát nguyên clip nhịp 1); `atk_1` cũng là clip của chiêu lạ (`SKILL_CLIP_DEFAULT`) |
| `skill_kiem_khi_tram` | R | 1,13 | 0,27 | Kiếm Khí Trảm, Trận Kiếm Trảm |
| `skill_thien_kiem_vu` | R | 1,20 | 0,40 | Thiên Kiếm Vũ, Trận Kiếm Vũ |
| `skill_phi_kiem_truy_hon` | R | 1,13 | 0,30 | Phi Kiếm Truy Hồn |
| `skill_hoanh_kiem` | R | 1,23 | 0,40 | Hoành Kiếm Phá Mạch |
| `skill_loi_dinh` | R | 2,23 | 1,50 | Lôi Đình Nhất Kiếm |
| `skill_ho_the` | R | 1,13 | 0,37 | Linh Khí Hộ Thể |
| `skill_hoi_nguyen` | R | 1,20 | 0,40 | Hồi Nguyên Thuật |
| `skill_tam_diep` | R | 1,23 | 0,20 | Kiếm Vũ Tam Điệp (chỉ nhát đầu khớp `hitAt`) |
| `skill_kiem_dan` | R | 1,23 | 0,50 | Kiếm Đan Bản Mệnh |
| `skill_thuan_di` | R | 1,20 | 0,20 | Thuấn Di Trảm |
| `skill_hoa_hinh` | R | 1,23 | 0,60 | Thiên Kiếm Hóa Hình |
| `skill_ngu_kiem_tran` | R | 1,23 | 0,40 | Ngự Kiếm Trận |
| `skill_tran_kiem` | R | 1,00 | 0,27 | Trận Kiếm |
| `skill_kiem_anh_bo` | R | 1,13 | 0,30 | Kiếm Ảnh Bộ (lướt) |
| `skill_nghich_kiem` | R | 1,13 | 0,30 | Nghịch Kiếm Chuyển Phong (lướt) |
| `skill_phan_anh` | R | 1,23 | 0,40 | Phân Anh Kiếm Ảnh |
| `ult_van_kiem` | R | 1,23 | 0,77 | tuyệt chiêu (`ULT_CLIP`) |
| `react_hit` | R | 1,50 | | trúng đòn (cả chí mạng) |
| `react_death` | R | 3,00 | | chết (giữ khung cuối, giữ dịch gốc: ngã ngửa) |
| `react_stun` | C | 1,97 lặp | | choáng |
| `react_knockdown` → `react_getup` | R | 1,63 → 2,10 | | hất ngã → đứng dậy (sân khấu nén cả cặp vào `KNOCK_TOTAL_S` 1,2 s) |
| `cue_enter` / `cue_win` | R | 2,50 / 3,00 | | vào sân (rút kiếm 0,25 s) / thắng (tra kiếm 1,6 s) |

Clip có `hitAt` được soạn để khung trúng đo ở nhịp 1 trùng `hitAt` của chiêu trong mô phỏng ± 1/30 s (`castClipOf` lấy `hitAt` từ `idleSkillFrom`/`castHitSec`, nhịp phát ~1; chiêu khác `hitAt` thì `idleClipTiming` đổi nhịp, kẹp 0,8–2,2).

## Chiêu → clip

Nguồn sự thật: `apps/client/src/game/character/skillClips.ts` (`BASE_IDLE`, `BASE_GUARD`, `BASIC_MOVES`, `DIR_LOCO_CLIPS`, `TURN_CLIPS`, `DASH_CLIP`, `ULT_CLIP`, `SKILL_CLIP_DEFAULT`, `SKILL_CLIP_BORROW`); trạng thái nền `clipMapOf` (`heroModels.ts`), cue sân khấu `idleClipFor` (`idleClips.ts`), clip chiêu + nhịp `castClipOf`/`castHoldSec` (`game/idle/clipApi.ts`, dùng chung cho Chơi tay, Biển Quái, phát lại). Mọi model cùng một bảng.

- **Chiêu thường** → dòng của `SKILL_CLIP_BORROW` (cột "Dùng cho" ở bảng trên); chiêu không có dòng → `atk_1`.
- **Chiêu lướt** (`kind: 'dash'`) → dòng của `SKILL_CLIP_BORROW` nếu có (bảng THẮNG `DASH_CLIP`), không thì `move_dodge`.
- **Tuyệt chiêu** → `ult_van_kiem`.

Ánh xạ sự kiện trận idle → clip (`apps/client/src/game/character/idleClips.ts`: `idleCuesOfEvent(ev, ctx, aliveA)` → `{idx, cue, school}`, `idleClipFor(cue, school)` → `{clip, loop, then}`, `idleClipTiming(clip, g, hitSec)` → `{rate, lead}`, `idleClipSeconds`):

| Sự kiện | Cue | Clip |
| --- | --- | --- |
| `spawn` phe A | enter | `cue_enter` |
| `cast` `k:'basic'` (`n` = 0..2) | basic n | `atk_1..3` (vòng lặp) |
| `cast` `k:'skill'`/`'ult'` | skill | theo mục trên |
| `hit` lên `b` | hurt | `react_hit` |
| `stun` | stun | `react_stun` (lặp) |
| `death` | death | `react_death` |
| `end` thắng `A` | win | `cue_win` (người còn sống) |
| (sân khấu tự gọi) | knockdown, getUp | `react_knockdown` rồi `react_getup` |
| (nghỉ / sẵn sàng) | idle, ready | `base_idle` / `base_guard` |

## Chạy theo hướng (`anim.dirLoco`, mặc định BẬT)

Chơi tay, khi ngắm (`game/idle/stagePresenter.ts` `trackSpeed`): hướng chạy so với hướng ngắm chia 4 ô (`aimLocoSector`, `game/action/renderLerp.ts`: tới / trái / phải / lùi, biên ±45°, trễ 15°; ±135° làm tròn đối xứng ra lùi); thân quay về `hướng chạy − ô`, clip `run` / `strafeL` / `strafeR` / `back` chọn theo góc chạy so với thân đang vẽ (`locoDirOfSector`, trễ `LOCO_SNAP_HYST` 5°) rồi ép vào model cùng khung (`LocoDirHold.force`); ngực vặn phần còn lại tới hướng ngắm. Nhịp phát = tốc độ / `locoRef` (`dirLocoRefs`, `heroModels.ts`); bám đất `FootPin` đo vận tốc chân theo trục clip. Lao thân khi chém lúc chạy bị tắt (`onFx` nhận `moving`); model đang di chuyển có ghim chân thì đồng hồ animation đi giờ thật khi khựng đòn (`animStep`, `states.ts`).

Núm `anim.dirLoco` (`DIR_LOCO`, `ikpose.ts`) tắt thì `hasDirLoco()` trả false và nhân vật về đường cũ (thân theo hướng chạy, vặn ≤ 90°, lùi bằng `base_run` phát ngược); A/B ở Diễn Võ (`__dienvo.run.locoAb`). Chạy ngang còn trôi chân hơn đường cũ ở vài kịch bản thả diều (`kiteW`, `castAim`): là hình của chính clip ngang Tripo (chân lướt sát đất đầu pha vung); muốn hết phải khóa chân trong pipeline hoặc làm clip mới.

Xoay tại chỗ (`move_turn_l/r`) chưa nối: muốn nối thì khi đứng yên (không chiêu) và hướng mục tiêu lệch ≥ ~70°, phát clip theo dấu góc và quay gốc đúng `turn` độ theo thời gian của clip, tắt `slewYaw` trong lúc đó.

## Mốc đổi kiếm

`KT_SWORD_CUES` (`chr-build.ts`) → `swordAt`/`swordDrawn` trong `heroClips.json`: `cue_enter` bắt đầu kiếm trên lưng, rút về tay ở 0,25 s; `cue_win` bắt đầu kiếm ở tay, tra lên lưng ở 1,6 s. `HeroPlayer.playClip` đặt trạng thái đầu, `tickSwordCue` đổi ở mốc theo nhịp phát (`SkinnedPlayer.setSwordDrawn`). Ba model cùng mốc.

## Thêm một clip Tripo

Plan clip, prompt Tripo và tấm khung khóa Codex từng clip: `docs/prompts/kiem-tu-anim.md`, `tools/codex-assets/motions.json` (`node tools/codex-assets/gen.mjs motion <id>`). **Tripo tốn credit: hỏi người dùng trước mỗi đợt**; text_to_motion không tất định, mỗi lần chạy lại là một lần trả phí.

1. **Tripo Studio MCP**: `tripo_text_to_motion` (idempotency `dtl-kt-<clip>-v01`) → `tripo_retarget_model` lên model rig Kiếm tu nam (motion riêng nữ: rig nữ, model ghi ở `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nu/tripo/lp_tasks.txt`) → tải GLB về `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/clips/<file>.glb` (nữ: `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nu/tripo/clips/`), ghi mã task vào `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/clips/tasks.txt`. Thư mục nguồn chỉ thêm, không đè; bản thử bị loại chuyển sang `<DTL_ASSET_SOURCE>/luu-tru/nhan-vat/` (ghi dòng vào `_nhat-ky-sap-xep.csv`).
2. **Pipeline**: khai ở `KT_EXTRA_CLIPS` (hoặc `NU_EXTRA_CLIPS`), thêm vào `HIT_CLIPS` (clip có khung trúng), `TWO_HAND_HITS` (đỉnh ở tay trái), `LOOP_CLIPS` (clip lặp), `KT_SWORD_CUES` (đổi kiếm) khi cần. Clip thay một vai đã có thì đặt ĐÚNG tên clip chung cùng vai.
3. `pnpm chr:build`: đọc báo cáo (`hitAt`, seam, G-khớp từng clip riêng), chỉnh `from`/`to` tới khi khung trúng = `hitAt` chiêu ± 1/30 s ở nhịp 1. Clip mới tự xuất sang cả ba thư viện.
4. `pnpm assets:optimize --only` sáu id, `pnpm assets:push`, commit `heroClips.json` + manifest + sổ khóa (chỉ dòng của mình).
5. **Client**: chiêu → sửa ĐÚNG MỘT dòng `SKILL_CLIP_BORROW`; vai nền / phản ứng / sân khấu không cần sửa code (cùng tên nên thư viện tự thay).
6. Soát ở Diễn Võ (mục dưới) và qua các cổng.

## Cổng nghiệm thu

| Cổng | Đo | Đạt |
| --- | --- | --- |
| G-nhịp | `heroClips.json` + test `clipApi.test.ts`, `idleClips.test.ts` | \|khung trúng clip − `hitAt` chiêu\| ≤ 1/30 s ở mọi model; `castClipOf(...).rate` = 1,00 ± 0,05 |
| G-khớp | báo cáo `pnpm chr:build` + Diễn Võ Thanh tra | góc lệch trung bình mọi xương giữa khung đầu/cuối clip và `base_guard` của thư viện **≤ 15°** (hiện 4,8–12,7°); clip lặp seam Hip ≤ 5° |
| G-danh sách | `clipSetErrors` (pipeline dừng), `chr-build-clipset.test.ts`, `idleClips.test.ts` | ba thư viện cùng đúng một danh sách 37 clip, không tên trùng |
| G-hông | `chr-retarget.test.ts` + dải 8 khung ở Diễn Võ | dịch Hip clip riêng theo `hipWorldRatio`; nữ / Lâm Thồn không chìm sàn ở `react_knockdown`, `react_getup`, `react_death` |
| G-cao | `pnpm assets:validate --only <id>` | chiều cao raw ↔ build lệch ≤ 1% ở tư thế nghỉ và đầu/giữa/cuối mỗi clip |
| G-ngắm | `pnpm shots dienvo --suite` (`castAim*`, `castRing`, `kite*`) | trôi chân / độ đổ không tệ hơn mốc (`REGRESS_TOL`) |
| G-hình | khung đỉnh ở camera chéo 720p, `pnpm shots idlestage --playclip <clip>`, `pnpm shots ktstage` | đọc được tay/kiếm/hướng chém, không xuyên kiếm, không trượt chân thấy được |
| G-sạch | console, `pnpm test` vùng sửa, `pnpm typecheck`, `pnpm lint` | 0 lỗi |

## Kiểm ở Diễn Võ Trường

Chi tiết: `docs/handbook/dien-vo-truong.md` mục "Mô-đun Nhân vật".

- **Soi clip** (`/dienvo`, `sel=clip:<tên>`, `__dienvo.pick.clip(tên, owner)`): ba model đứng cạnh nhau chạy MỘT clip theo MỘT playhead (`ClipLab`); mốc trúng (`hitAt`) và chạm đất trên Thanh thời gian; hòa hai clip, phát ngược, Bước từng khung. Soát dải 8 khung từng clip mới ở cả ba model.
- **Danh mục clip**: Thanh tra và Thư viện Nhân vật liệt kê 37 clip của từng model (`game/dienvo/clipCatalog.ts`, lấy đúng thư viện như `templateOf`; clip riêng ghi nguồn "Tripo riêng"); clip đòn hiện kiếm trên tay (`holdSword`).
- **Phòng di chuyển** (Chơi tay / Biển Quái): `__dienvo.loco.runAll()` đo trôi chân, độ đổ, ngực/lưỡi kiếm so với mục tiêu theo kịch bản xác định; A/B núm `anim.*` bằng Bộ chỉnh.
- **Lớp xử lý**: bật/tắt từng lớp sau mixer (`ANIM_LAYER_IDS`) để tách lỗi clip với lỗi lớp code.

## Việc còn lại

- `base_guard` mới (thế thủ không che mặt), `base_idle_rare`; nối clip xoay tại chỗ vào game.
- Clip chung từ `rig_v04.glb` còn dùng tỉ lệ dịch Hip cục bộ cũ (sửa sẽ đổi mọi thư viện và số đo phòng di chuyển, để PR riêng); `react_stun`, `move_dodge`, `base_walk`, `base_run` có thể thay bằng clip riêng.
- Kiếm Vũ Tam Điệp: nhát 2 và 3 của clip rơi ~0,64 s / ~0,90 s, dữ liệu chiêu ghi 0,5 / 0,8 s (pipeline chỉ đo một đỉnh).
- `react_getup`: lúc ngồi 0,3–0,9 s vạt áo xòe nhọn (trọng số áo khi ngồi bệt); trong game cặp ngã/dậy nén ~3× nên chỉ lướt qua.
- Tóc/áo không có xương lò xo.
