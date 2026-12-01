# Nhân vật v4 (Tripo; đường duy nhất từ D6 01/12)

Hai model do người dùng dựng trên Tripo (29/11/2026) là **nhân vật người chơi duy nhất** (PR3). Nhân vật v3 (Mannequin, `?chr=v3`) **đã gỡ ở D6 (01/12)**: mất 9 bộ ngoại trang chưa có model v4, 7 skin toàn thân, nhuộm 3 kênh, phụ kiện thủ tục theo bộ và trang bị hướng tu dựng trên người (găng Thể tu, hũ/sáo Cổ tu, cờ Cấm chế sư; đại đao Đao tu vẫn là kiếm phóng to). Asset v4 nạp lỗi thì rơi về model Mixamo cũ (`PlayerSkins`), không còn v3. Tranh cut-in theo bộ: khóa `cutinSetKeyOf` (`animFx.ts`). **Trang phục theo bộ** (đợt 2, 29/11): model v4 chọn theo `look.set` (bảng `V4_OWN_SETS`); hiện chỉ có `de_tu` (model gốc), bộ khác dùng áo gốc cho tới khi người dùng thả model bộ đó (xem mục Thêm bộ trang phục). Nhuộm chỉ một kênh áo và chỉ cho `de_tu`. Trang xem V0 (2 model × mọi clip, nút chọn, lý do chọn) ở artifact phiên -320: `chr-v4-viewer.html`.

| | Nam `chr_v4_nam` | Nữ `chr_v4_nu` |
| --- | --- | --- |
| Nguồn | `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/rig_v03.glb` (30/11: `rig_v04.glb` 51 clip, có knockdown; pipeline ưu tiên `rig_v04` > `rig_v03` > `rig_v02`) | `…/chr_v4_nu/tripo/rig_v03.glb` (32 clip riêng của nữ) |
| Tam giác LOD0/1/2 | 23 816 / 11 908 / 4 762 | 24 483 / 11 991 / 4 799 |
| Texture | 3 × KTX2 2048² (màu, normal, ORM) | như nam |
| Bộ xương | 78 xương kiểu Tripo (`BoneRoot, Hip, Pelvis, L_Thigh, L_Calf, L_Foot, Spine01/02, Waist, NeckTwist01, Head, L_Upperarm, L_Hand, L_Index1…`), cao ~0,98 m | cùng tên xương, khác vài cm và khác quay cục bộ |
| Hiển thị | cao 1,78 m | cao 1,68 m |

Thư viện clip **riêng từng giới** `anim_tripo_v4_nam`, `anim_tripo_v4_nu` (30 clip từ 30/11, ~0,6 MB mỗi cái; khung quay xương hai giới khác nhau nên không dùng chéo): `idle, idle_combat, walk, run, attack, attack_2, attack_3, cast, dodge, hit_light, hit_heavy, death, jump, meditate, fly_idle, draw, sheathe, emote_bow`. Đã bỏ: clip `idle` 15 s mặc định của Tripo, thế thủ cũ che mặt, `small leap` (attack_3 cũ) và mọi bản trùng bit.

## Quy trình người dùng sinh clip mới → vào game

1. Trên Tripo sinh/tải lại GLB nam (rig + clip) và nữ (chỉ rig nếu không đổi). Thả vào `rig_v03.glb` (hoặc đè `rig_v02.glb`) của hai thư mục nguồn ở trên (file có rig + clip riêng của từng giới).
2. `pnpm --filter @dtl/asset-pipeline run chr-v4 -- --list`: liệt kê clip **khác nhau** (gộp các bản có hậu tố số (`.001`, `.002`, `.003`) trùng bit; Tripo thường trả bản sao y hệt chứ không phải biến thể) kèm gợi ý tên clip game theo tiền tố prompt.
3. Sửa `tools/asset-pipeline/data/chr-v4-clips.json` (tên clip game → TÊN clip nguồn; tên có ở cả hai giới; không có tên thì script dừng).
4. `pnpm --filter @dtl/asset-pipeline run chr-v4`: dựng `assets/build/raw/{chr_v4_nam,chr_v4_nu,anim_tripo_v4_nam,anim_tripo_v4_nu}.glb` và `apps/client/src/game/character/tripoV4Clips.json` (theo giới: thời lượng, `hitAt` của đòn, tốc độ chân `refSpeed`, số bước chân; sinh tự động, đừng sửa tay).
5. `pnpm assets:optimize --only chr_v4_nam` (và `chr_v4_nu`, `anim_tripo_v4_nam`, `anim_tripo_v4_nu`), `pnpm assets:push`, commit `manifest.json` + `assets/asset-lock.json` + `tripoV4Clips.json`.
6. Chụp kiểm: `pnpm --filter @dtl/perf exec tsx src/chrv4.ts --out <thư mục> [--query style=thuymac] [--g m,f]`.

Script `chr-v4.ts` làm gì với clip: lấy mẫu lại (30 fps, idle 15 fps), chỉ giữ kênh quay (+ dịch của `Hip`) và bỏ track trùng thế nghỉ (còn ~23 xương động), **khép vòng** cho clip lặp (`idle, idle_combat, walk, run, fly_idle, meditate`: 25% khung cuối trượt về khung đầu; walk/run gốc lệch 5° ở tay giữa đầu và cuối clip), đo `refSpeed` (tốc độ bàn chân chạm đất) và `hitAt` (lúc tay phải/hai tay nhanh nhất) từ FK.

## Clip chiến đấu cho game idle (30/11)

12 clip mới trong cả hai thư viện (số đo `tripoV4Clips.json`, ở nhịp gốc): `victory` (3,0 s), `enter_arena` (2,0 s, đi ba bước rồi vào thế chiến), `cast_aoe` (hitAt 1,17 s, giơ hai tay quá đầu), `cast_buff` (0,53 s, hai ngón lên trán), `ult_kiem` (1,33 s, bật xoay), `stunned_loop` (lặp, choáng), `knockdown` (ngã ngửa), `get_up` (nằm → quỳ → đứng), `fist_1` (0,47 s), `fist_2` (0,37 s, móc trái), `fist_3` (0,30 s, đánh chưởng hai tay), `ult_the` (0,30 s, giậm đất). `hitAt` đo bằng tay nhanh nhất (hai tay với `TWO_HAND_HITS`). Clip cũ không đổi (hash tên, đo lại ra cùng số).

- **`knockdown` của nam**: lúc đầu Tripo thiếu clip này nên pipeline retarget từ nữ (`retargetFrom: "nu"`, `retargetFrame` đổi quay và dịch Hip qua không gian thế giới; giữ lại làm công cụ). Từ 30/11 nam dùng file `rig_v04.glb` (51 clip, có `knocked backward`) nên không còn mượn.
- **`get_up`**: Tripo trả clip chạy ngược prompt (đứng → nằm), nên khai `reverse: true` (đảo thời gian); khung đầu `get_up` khớp khung cuối `knockdown`.
- Độ lệch pose khung vào/ra so với `idle_combat` trung bình 16-34° (clip cũ 19-35°) nên dùng blend như clip cũ.

### Ánh xạ sự kiện trận idle → clip (`apps/client/src/game/character/idleClips.ts`)

Hàm thuần, không phụ thuộc three; sân khấu phát trận dùng: `idleCuesOfEvent(ev, ctx, aliveA)` dịch một `IdleEvent` thành `{idx, cue, school}`, `idleClipFor(cue, school)` ra `{clip, loop, then}`, `idleClipTiming(clip, g, hitSec)` ra `{rate, lead}` để khung trúng (`hitAt`) rơi đúng `hitAt` của đòn/chiêu (kẹp nhịp 0,8–2,2), `idleClipSeconds`.

| Sự kiện | Cue | Clip |
| --- | --- | --- |
| `spawn` phe A | enter | `enter_arena` |
| `cast` `k:'basic'` (`n` = 0..2) | basic n | kiếm tu `attack, attack_2, attack_3`; thể tu `fist_1, fist_2, fist_3` (vòng lặp) |
| `cast` `k:'skill'|'ult'` (id → kind qua `ctx.skill`) | skill | `ult` → `ult_kiem` (kiếm) / `ult_the` (thể); `damage` → `cast` (kiếm) / `fist_3` (thể); `line` → `attack_3` / `fist_2`; `aoe` → `cast_aoe`; `dash` → `dodge`; `taunt, guard, shield, heal, hot` → `cast_buff` |
| `hit` lên `b` | hurt | `hit_light` (chí mạng: `hit_heavy`) |
| `stun` | stun | `stunned_loop` (lặp) |
| `death` | death | `death` (giữ khung cuối) |
| `end` thắng `A` | win | `victory` (người còn sống) |
| (sân khấu tự gọi) | knockdown, getUp | `knockdown` rồi `get_up` |

Môn phái khác ngoài `kiem_tu`/`the_tu` rơi về giọng kiếm tu. Trang xem clip + bảng khung ở artifact phiên -337 (`chr-v4-idle-clips.html`, `chr-v4-idle-sheet-*.png`).

## Thêm bộ trang phục (đợt 2)

Bảng `V4_OWN_SETS` (`tripoV4.ts`, cùng id bộ với `V3_OWN_SETS`) ánh xạ id bộ trong `sets.json` → tên bộ v4. Asset của bộ = `chr_v4_<tên>_<nam|nu>`; riêng `de_tu` là model gốc `chr_v4_nam`/`chr_v4_nu` (không đổi tên). `PlayerSkinsV4` chọn asset bằng `v4ResolveAsset`: bộ không có trong bảng, hoặc asset chưa có trong `manifest.json`, thì dùng áo gốc (de_tu); không mặc bộ nào = de_tu. Mọi bộ dùng chung thư viện clip `anim_tripo_v4_<giới>` nên **bắt buộc cùng bộ 78 xương, cùng tên và thứ tự** với model gốc cùng giới (pipeline dừng nếu lệch) và cùng phom thân/chiều cao.

Quy trình cho bộ mới:
1. Thả `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_<bộ>_<nam|nu>/tripo/rig_v02.glb` (một hoặc hai giới) và `assets/source/chr/chr_v4_<bộ>_<nam|nu>/meta.json` (chép từ `chr_v4_nam`, đổi `id`).
2. `pnpm --filter @dtl/asset-pipeline run chr-v4 -- --sets <bộ>` (bỏ `--sets` = mọi bộ tìm thấy): dựng `assets/build/raw/chr_v4_<bộ>_<giới>.glb` (chỉ model, bỏ clip). Lệnh này cũng chạy phần clip như trước; muốn riêng bộ thì không cần đụng `chr-v4-clips.json`.
3. `pnpm assets:optimize --only chr_v4_<bộ>_<giới>`, `pnpm assets:push`, commit `manifest.json` + `assets/asset-lock.json`. Không cần sửa code: tên bộ nằm sẵn trong `V4_OWN_SETS` (bộ mới ngoài 12 bộ thì thêm một dòng).
4. Tủ đồ: ghi chú `ui.wardrobe.v4_pending` ("bộ đang mặc chưa có hình trên nhân vật mới, đang dựng") chỉ hiện khi bộ đang mặc chưa có model v4 (`v4HasSetModel`), tự biến mất khi asset vào manifest.

### Nhuộm một kênh (`v4Dye.ts`)

Chỉ model `de_tu` nhuộm được, **một kênh áo**: màu từ Tủ ngoại trang (`look.tint.hex`) hoặc màu đạo bào lúc tạo nhân vật (`v4MainDye` ở `v4Dye.ts`). Texture Tripo không có mặt nạ vùng nên mặt nạ tính theo màu texel trong shader (`applyV4Dye`, công thức JS `v4DyeMask`, test `v4Dye.test.ts`): đủ sáng (tuyến tính 0,07→0,16) VÀ ít bão hòa (0,36→0,50): áo ngà/xám nhuộm, da hồng, tóc/đai/ủng tối và khóa vàng không. Màu nhuộm × (độ sáng texel / 0,62) giữ nếp gấp. Viền mực là vật liệu riêng nên không ăn nhuộm. Vật liệu nhuộm là bản sao theo (asset, màu), dùng chung giữa mọi người cùng màu. Bộ khác không nhuộm (quyết định 29/11: mọi bộ không nhuộm, riêng de_tu một kênh).

### Viền mực InkHulls trên v4

Lưới Tripo gồm nhiều mảnh tách đỉnh (đường may UV, chỗ tách tay/áo/tóc), nên vỏ mực phồng theo pháp tuyến bị tách rời và vài mảng viền lọt vào thân. `templateOf` đặt `userData.inkWeld` cho mọi lưới skin v4; `hullGeometryOf` (`inkHull.ts`) dựng hình học vỏ dùng chung vị trí/xương/chỉ mục với lưới thân nhưng pháp tuyến hàn (đỉnh trùng vị trí chung một pháp tuyến, `weldedNormals`), lưu theo hình học nên LOD và mọi người chơi dùng chung. Trần 16 thể không đổi, không thêm draw call. Đối chứng: `?inkweld=0` tắt hàn.

### Model trang phục rig Mixamo (30/11): `chr-v4-mixamo.ts`

Người dùng xuất 6 model trang phục từ Tripo kèm rig Mixamo 65 xương (`mixamorig:*`, có ngón, không có mắt), cùng tư thế A-pose và kích thước với model gốc. `buildChrV4Sets` tự nhận diện (`isMixamoDoc`) và **chuyển trọng số sang bộ xương 78 xương Tripo của model gốc cùng giới** (`convertMixamoToTripo`), nên mọi thứ khác (thư viện clip theo giới, IK/pose chiêu, kiếm, nhuộm) không đổi, không retarget clip.

- Vì sao không retarget clip sang Mixamo: engine bám tên xương Tripo (`IkRig`, `dtl_sword` ở `Spine02`, clip nền), và retarget cần bù bind pose từng xương mà vẫn mất pose IK. Chuyển trọng số giữ nguyên vị trí đỉnh; inverse bind tính lại từ tư thế nghỉ của bộ xương gốc nên ở tư thế nghỉ mesh không méo (W · W⁻¹ = I).
- Ánh xạ xương (`mixamoToTripo`, có test đủ 65 xương): `Hips→Pelvis`, `Spine→Waist`, `Spine1→Spine01`, `Spine2→Spine02`, `Neck→NeckTwist01`, `Head/HeadTop_End→Head`, `Shoulder→Clavicle`, `Arm→Upperarm`, `ForeArm→Forearm`, `Hand`, `UpLeg→Thigh`, `Leg→Calf`, `Foot`, `ToeBase/Toe_End→ToeBase`, ngón `Index/Middle/Ring/Pinky/Thumb 1..4 → Index/Mid/Ring/Pinky/Thumb 1..3` (khớp 4 gộp vào 3). Xương xoắn/chia sẻ của Tripo (`*Twist*`, `*ShareBone`), mắt và `FacialBone` không nhận trọng số (mesh Mixamo không có; mặt theo `Head`). Gộp trọng số trùng đích, giữ 4 lớn nhất, chuẩn hóa; xương Mixamo có trọng số mà không ánh xạ được thì pipeline dừng.
- Cách thả: `3d/nhan-vat/chr_v4_<bộ>_<nam|nu>/tripo/rig_v02.glb` (file Mixamo), `assets/source/chr/chr_v4_<bộ>_<nam|nu>/meta.json`, `pnpm --filter @dtl/asset-pipeline run chr-v4 -- --sets <bộ,…>` (lệnh này nay cũng dựng các bộ; trước đó `--sets` chưa được nối vào dòng lệnh), rồi `assets:optimize --only chr_v4_<bộ>_<giới>` và `assets:push`.
- Đã có 3 bộ × 2 giới (nguồn người dùng gửi, nhận diện theo concept 324): `huyen_giap` nam=o4 nữ=n3, `dan_tam` nam=n1 nữ=n2, `kinh_quang` nam=o6 nữ=o1 (≈24k tam giác, 1 vật liệu, 3 texture 2048²). Kiểm bằng ảnh các clip idle/attack_3/ult_kiem/ult_the/cast_aoe/run/hit_heavy/death/dodge: vạt áo, giáp vai/ngực và tay áo bám đúng xương, không xé; test `tripoV4.test.ts` dựng mẫu và áp mọi clip cho cả 6 model. Vạt áo vẫn cứng theo đùi như model gốc (không có xương lò xo).
- Còn lại 8 bộ trong `V4_OWN_SETS` chờ model.

## Hai giới

Cùng tên xương và hướng nhìn nhưng quay cục bộ của xương khác nhau, nên mỗi giới dùng thư viện clip của chính nó (clip Tripo của nữ chuyển động giống nam, đã kiểm số đo seam/trượt/hông).

## Engine (`apps/client/src/game/character/tripoV4.ts`)

- `PlayerSkinsV4 extends PlayerSkins`, chọn ở `entities.ts` khi `FLAGS.chr === 'v4'`; chỉ đổi cách dựng **người chơi** (cả mình). NPC, bóng tâm ma, Nguyên Anh giữ đường cũ. Asset v4 lỗi → rơi về v3; đang nạp → model khối (như v3).
- Dựng bằng `SkinnedPlayer` (cùng lớp người chơi v1): clip nền theo `V4_CLIP_MAP` (đứng/thủ thế/đi/chạy/nhảy/bay/thiền/trúng đòn/chết/né), pose IK của K-5 cho mọi chiêu (bảng tên xương `IkRig` đã có sẵn tên Tripo `Pelvis, Waist, Spine01…`), IK bám đất `ground: 'biped'`, tiếng bước chân/vệt theo `steps` của clip chạy.
- **Đòn thường kiếm tu (`phi_kiem`, `_2`, `_3`) dùng clip Tripo** `attack`, `attack_2`, `attack_3`: cắt từ `hitAt − 0,26×1,7 s` và phát nhanh 1,7 lần để khung trúng rơi đúng 0,26 s như `skills.json`; nửa thân trên theo clip, chân theo clip chạy/đứng (`maskClip`). Giọng công pháp khác (hộ pháp, đan sư…) và mọi chiêu khác vẫn là pose IK. Chỉ kiếm tu dùng clip Tripo cho đòn thường.
- Kiếm: xương `dtl_sword` thêm vào Spine02 lúc dựng mẫu (chuôi sau vai phải sát lưng, mũi chéo xuống hông trái, vỏ lưng), cầm ở tay phải theo hàng khớp ngón (ngón trỏ→ngón út = hướng mũi). Bàn tay Tripo luôn xòe (clip không có kênh ngón) nên `TripoV4Player` nắm các ngón quanh chuôi khi kiếm ở tay. Cùng `SwordSocket`, vỏ sáng cường hóa, `bladePoints` cho vệt kiếm như người chơi v1. Rút/tra kiếm dùng pose IK `rut_kiem`/`tra_kiem` (clip Tripo `draw`/`sheathe` là kiểu rút từ hông trái nên chưa dùng).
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
- Clip `draw`/`sheathe`/`emote_bow`/`hit_heavy` chưa nối vào máy trạng thái (chưa có chỗ gọi `hit_heavy`/`emote_bow`; rút/tra kiếm dùng pose IK).
- Đi lùi/đi ngang dùng clip chạy (không có clip riêng). Cần clip Tripo: chạy lùi, chạy ngang trái/phải, đòn thứ ba thật (đang dùng clip bật nhảy), thế thủ không che mặt.
- Walk/run Tripo là clip "tại chỗ": tốc độ phát theo vận tốc (tối đa ×2,2); chạy nhanh (5,4 m/s) bước nhanh hơn dáng gốc.

## Kiếm thủ tục (01/12)

Kiếm cầm tay/lưng không còn GLB: `proceduralSwordTemplate()` (`game/character/swordModel.ts`) dựng jian Thủy Mặc dùng chung với bộ VFX (`render/vfx/jian.ts`), một mesh một draw call, gắn xương `dtl_sword` như cũ. Id `prop_kiem_*` trong dữ liệu vật phẩm chỉ còn là khóa kiểu kiếm/màu hào quang.
