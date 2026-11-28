# Nhật ký đo đạc Diễn Võ Trường (2026-11-27 → 2026-11-29)

> Tách từ docs/handbook/dien-vo-truong.md khi tái cấu trúc docs/. Lưu toàn bộ bảng đo đạc chi tiết, lượt quét âm thanh/animation/boss/VFX quái, khảo sát VRAM texture, phân rã tam giác Vân Lam và thử nghiệm procSprites. Tài liệu công cụ hiện hành xem [docs/handbook/dien-vo-truong.md](../handbook/dien-vo-truong.md).

## Phòng đã chỉ ra (lượt đầu 27/11, Dạ Họa 720p)

- **Đã sửa:** khi bật Giảm chuyển động, thông báo nổi vẫn trượt xuống (`toast-in`) và hai dải letterbox của thẻ chương vẫn kéo dãn (`chapter-bar`) → thông báo hiện tại chỗ, letterbox mờ dần (`apps/client/src/styles.css`, `apps/client/src/styles2.css`). Đo lại: 6 animation dịch chuyển lúc thường, 0 khi bật giảm.
- **Đã sửa, tương phản (28/11):** số trên thanh máu/linh lực của mình, của tổ đội, khung mục tiêu, thanh boss và thanh niệm chú (chữ sáng nằm vắt qua phần đầy màu sáng và phần rỗng: 1,3–2,6) → viền mực 2 px vẽ dưới nét chữ (`.gauge-text` ở `apps/client/src/styles.css`, `.u2-bar__text` ở `apps/client/src/ui/u2/u2.css`, `.u2h-boss-text` ở `apps/client/src/ui/u2/hud/hud.css`). Phép đo tính chữ có viền ≥ 1,5 px so với màu viền. Lượt đầu 18/92 dòng dưới ngưỡng, nay 8/73. Nhãn phím trên ô chiêu (`.u2h-key`, 4,4) và dấu +/− của bản đồ nhỏ (`.mm2-bead`, 3,8–4,0) cũng đã sửa (28/11): nhãn phím có viền mực; dấu +/− dùng mực đậm nhất, nét dày (thử viền mực thì nét mảnh bị nuốt thành khối xám nên bỏ). **Còn lại:** ba dòng chat (1,0–1,5) là báo oan — dòng đã cuộn khỏi khung chat nên ảnh nền ở vị trí đó là thứ khác, phép đo chưa loại chữ bị khung cha cắt.
- **Đã sửa, bố cục:** chồng lời mời (`.pty-invites`, trước cố định cách mép trên 70 px) đè lên thanh boss và khung mục tiêu khi đang đánh boss → `InviteStack` (`apps/client/src/ui/Party.tsx`) đo đáy các khung giữa phía trên và hạ chồng xuống dưới (201 px khi có thanh boss + khung mục tiêu, đè 0 px²); thông báo nổi coi chồng lời mời là khung phải né.
- **Đã sửa, cửa sổ Tổ đội:** ở màn 720p tên thành viên bị ép còn hai chữ ("Th…") vì hai nút Giao quyền / Mời ra chiếm hết hàng → hàng cho xuống dòng, tên giữ tối thiểu 14 ký tự (`apps/client/src/ui/party.css`). Tên thử của phòng (`LAB_NAMES`) đổi về đúng 14 ký tự, mức tối đa server cho đặt; tên 27 ký tự trước đây không tồn tại trong game nên gây báo động giả.
- **Đã sửa, lỗi thật ở Dạ Họa / Họa Cảnh:** mở **Tủ ngoại trang** (và bảng Nhân vật khi đang mặc bộ v3) thì khung xem trước 3D TRỐNG, console báo WGSL `structures must have at least one member: struct OutputType` cho `fragment_tripo_material_…`, lặp mỗi khung. Nguyên nhân: ở các phong cách này vật liệu nhân vật v3 mang `mrtNode` ghi mặt nạ vào đích phụ `aux` (`markVfxMask`); khung xem trước vẽ vào đích một màu, không có MRT của renderer, nên `mrtNode` thay luôn đầu ra màu và shader không còn đầu ra nào. Sửa ở `apps/client/src/game/camera/charPreview.ts`: khi cờ `painted` bật, đích xem trước có hai màu (`output`, `aux`) và renderer được đặt MRT cùng bố cục trong lúc vẽ. Phong cách mặc định không đổi đường vẽ. Kiểm: `pnpm shots labui --query style=dahoa --only windows` 0 lỗi console (trước 246), ảnh `win/wardrobe-*.png` có nhân vật (`--win wardrobe --winwait 3500` để chờ dựng xong).
- **Đã sửa (28/11):** ở bố cục thanh ngang, chip nhắc "Chọn nhánh mốc… (phím K)" và chip phân thân bị ép thành cột chữ hẹp (mỗi từ một dòng, ~60 px) vì vùng chip nằm cạnh hàng ô tiện ích chỉ còn phần thừa của 640 px → vùng chip rộng 0 trong bố cục, mỗi chip một dòng tràn sang phải (`apps/client/src/ui/u2/hud/hud.css`); `labui` kiểm chip cao không quá hai dòng.
- **Chưa sửa, nhỏ:** dòng "Nội tại" của bảng Công pháp bị cắt bằng dấu ba chấm ở 1280×720 và 1366×768 (`.mp-passive`, do bố cục gọn cho màn thấp; ở cỡ này bảng chỉ còn chỗ cho ô chọn công pháp).
- **Thông báo nổi đè lên cửa sổ đang mở: GIỮ NGUYÊN có chủ ý (28/11).** Đã xét ba cách: (1) hạ thông báo xuống dưới cửa sổ → mất phản hồi của chính thao tác trong cửa sổ ("không đủ linh thạch", "túi đầy"); (2) dời lên sát mép trên → chỗ đó là khung mục tiêu và thanh boss, bộ né của thông báo lại đẩy nó xuống; (3) dời xuống trên thanh chiêu → cửa sổ cao tới ~490/720 px, chỉ còn ~30 px. Thông báo tự tan sau 3,2 giây nên chấp nhận che tạm.
- **Phép đo tương phản đã chặt hơn (28/11):** bỏ chữ đang mờ dần (độ đục < 0,9) vì màu đo được là màu giữa chừng; lượt đầu có vài dòng chat đang tan bị báo oan.

## Bộ ảnh gốc (chụp lại 27/11 tối)

- Bộ gốc mới của `pnpm shots dienvo`: `D:/claude-tmp/dvt-golden3` (ngoài repo; Dạ Họa 720p, WebGPU preset Cao, 23 cảnh mẫu), thay bộ `dvt-golden` (9 cảnh, chụp trước khi có máy quay cận, 8 cảnh cận và các bản sửa viền/đạo cụ). Dùng làm `--base` cho các lượt sau.
- So với bộ cũ (SSIM / ΔE00): sáu cảnh sàn đấu 0,961–0,972 / 0,44–0,63 (trong sàn nhiễu của phòng); `dao_cu` 0,944 / 1,41 và `anh_sang` 0,941 / 1,33 (đạo cụ được nâng sáng và thêm ánh viền); `nhan_vat_can` 0,774 / 9,15 vì nay chụp bằng máy quay cận (thay đổi cố ý). Tám cảnh `can_*` và sáu cảnh đang đánh chưa có trong bộ cũ nên không so.
- Số đo mỗi cảnh: 29–57 draw call, 215–306 nghìn tam giác (ngân sách 300 / 2 triệu).
- Che thân ở cảnh đang đánh (lớn nhất qua bốn mốc): `kiem_chem_quet` 60%, `kiem_chieu_2` 34%, `kiem_ap_sat` 12%, ba cảnh còn lại dưới 10%. Đòn chém quét đang trên ngưỡng 45% (lượt đo 27/11 trưa là 47%): việc của tuyến VFX.

## Kiểm máy yếu với bộ gốc mới (27/11 tối)

`pnpm shots dienvo --quality low|medium --renderer webgl2 --base D:/claude-tmp/dvt-golden3 --only soi_thuong,tinh_anh,bay_dong,boss,nhan_vat_can,dao_cu,anh_sang` (Dạ Họa 720p):

| Cảnh | WebGL2 + Vừa | WebGL2 + Thấp |
| --- | --- | --- |
| sáu cảnh sàn, đạo cụ, ánh sáng | 0,963–0,972 | 0,941–0,969 |
| `nhan_vat_can` (máy quay cận) | 0,871 | 0,892 |

**Lưu ý khi so cảnh cận (28/11):** vòng ấn lớn dưới chân ở các cảnh `can_*` là hiệu ứng của LẦN DỰNG NHÂN VẬT ĐẦU TIÊN trong phiên chụp, nên có hay không tùy thứ tự cảnh trong `--only` (chụp riêng một cảnh thì có; cảnh cận đứng sau một cảnh cận khác thì không). So cảnh cận phải dùng CÙNG danh sách `--only` với bộ gốc; chênh 0,83–0,90 giữa hai danh sách khác nhau không phải thụt lùi (đã thử A/B ba lượt khi gỡ cờ V4).

Sáu cảnh nằm trong sàn nhiễu của phòng: Dạ Họa không vỡ trên đường lùi WebGL2 ở cả hai preset. Cảnh cận lệch vì hào quang cảnh giới (mây lam quanh nhân vật) chuyển động giữa hai lượt chụp, soi ảnh không thấy lớp nào mất; muốn so cảnh cận cho chặt thì phải dừng lớp hình trước khi chụp (chưa làm).

### Phòng đã chỉ ra (28/11, Dạ Họa 720p, máy dev)

- **Đã sửa, vỡ tiếng:** chỉ MỘT người ra chiêu, bus SFX đã chạm +0,3 đến +0,8 dBFS (tiếng vung + tiếng trúng + lớp chồng rơi cùng lúc; 2 đến 3 cửa sổ đo chạm trần trong 12 giây), tức loa bị xén cứng ở âm lượng tổng 100%. Thêm **bộ chặn đỉnh mềm** sau âm lượng tổng (`softLimiter` ở `apps/client/src/game/audio/audio.ts`, đường cong ở `apps/client/src/game/audio/limiter.ts`): WaveShaper tĩnh, dưới −3 dBFS giữ nguyên từng mẫu, trên đó bo dần, không bao giờ vượt 0 dBFS; không trễ, không tự nâng âm lượng như máy nén. Kiểm trên WebAudio thật: sin 0,5 → 0,5; sin 1,5 → 0,997; sin 6 → 1,0. Đám đông tổng hợp 8 người + mình: đỉnh −0,5 dBFS, 47/490 tiếng bị luật giãn 45 ms bỏ; tức đỉnh là do chiêu của chính mình, không phải do đông người.
- **Đã sửa, tiếng trúng đi sau nhát chém khi có ping:** động tác chiêu của mình bắt đầu ngay khi bấm (dự đoán), còn sát thương về sau đúng một vòng mạng; tiếng trúng, khựng hình, rung và số sát thương đều chờ sát thương. Đo: ping 0 thì chiêu thường muộn 5 đến 60 ms (trong dung sai); **ping giả 150 ms thì muộn 141 đến 222 ms** (9/26 dòng quá dung sai). Đòn nối chuỗi của đòn thường không bị, vì lệnh đã được gửi sớm theo ping (`attackLeadMs`). Sửa: nhịp vào thế của đòn dự đoán diễn chậm lại vừa đủ để khung trúng rơi đúng lúc sát thương về (`windupWarp` ở `apps/client/src/game/character/mannequin.ts`, độ bù `netLagOf` ở `apps/client/src/game/combat/skillPose.ts` = ping engine ước − 30 ms, trần 150 ms; chỉ chiêu thường và đòn mở đầu chuỗi). Sau sửa ở ping giả 150: −10 đến +81 ms (2/26 dòng, sát ngưỡng); ping 0: bù 28 ms, 0 dòng hỏng. Động tác vẫn bắt đầu ngay khi bấm; server không đổi gì.
- **Chưa sửa, cần nhìn bằng mắt:** lúc DỪNG chạy, clip dừng (`PM_Sprint_To_Idle`, `PM_Run_To_Idle`) lên trong ~58 ms và đùi xoay tới 1700 đến 2700°/s (lúc chạy thường 500 đến 900). Thử mờ vào 0,06 / 0,10 / 0,14 / 0,18 giây: trung vị 1878 / 1889 / 998 / 1095°/s. Mức 0,14 giảm gần một nửa, nhưng clip nền bị hạ về 0 trong ~0,08 giây nên với mờ vào dài hơn tổng trọng số tụt dưới 1 và three trộn thêm tư thế gốc; chưa đổi mặc định (`PATCH_TUNE.stopFade` vẫn 0,06). Muốn sửa đúng thì cho clip nền tắt theo đúng nhịp clip dừng lên (trong `blendBases`).
- **Đủ 9 lối tu ở ping 0 (sau các sửa trên):** 124 chiêu/đòn đã ra, 70 có tiếng trúng; trung vị của lệch xấu nhất 0 ms. Đòn thường thứ hai của vài lối có lần lẻ lệch 65 đến 107 ms (trung vị vẫn 0 đến 46). Chín chiêu của Hồn tu, Cổ tu, Cấm chế sư hiện "sát thương về" muộn 130 đến 1555 ms: đó là triệu hồi, trận, hút máu, độc (sát thương tới sau theo thiết kế), bảng xếp vào loại *sát thương tới sau* khi quá 300 ms (`CAST_DELAYED_MS`), không tính là lệch. **Giới hạn:** tin sát thương không mang id chiêu, nên khi đang có nguồn sát thương kéo dài (thú triệu hồi, trận, độc) thì cột "sát thương về" của chiêu ra sau bị lẫn; ba dòng 130 đến 237 ms (`skl_lac_thu_dai_tran`, `skl_co_bao`, `skl_pha_diet_cam`) rơi vào trường hợp này, muốn chắc thì đo từng chiêu sau `/gm labreset`.
- **Đỉnh bus SFX theo lối tu (một người, trước bộ chặn đỉnh):** Thể tu +1,2 dBFS, Cổ tu +1,0, Lôi tu +0,8, Kiếm tu +0,6; năm lối còn lại −0,4 đến −1,6. Tức bốn lối đang vượt 0 dBFS khi đánh một mình.
- **Trượt chân của nhân vật v3 trong ngưỡng:** chạy nhanh 2,8 cm/m, chạy 5,3 cm/m, nhịp dừng 5,5 cm/m (ngưỡng báo 12). Chân trụ mỗi bước chỉ ~90 ms ở tốc độ chạy nhanh.
- **Bài học đo:** `action.isRunning()` trả false cho clip đi/chạy (xem trên); ở 120 khung/giây ngưỡng vận tốc dọc 0,35 m/s nhỏ hơn nhiễu; hàm mặt đất `walkableGround` thấp hơn sàn phòng tập 20 cm nên độ cao bàn chân tính theo mặt sàn nhân vật đang đứng.

### Lượt quét 28/11 rạng sáng (9 lối tu ở ping 0 và ping giả 150 ms, 12 quái/boss)

`pnpm shots xuong --only cast --ping 150`, `--only mons`, `--only bossfade` (Dạ Họa 720p).

- **Tiếng so với khung trúng, ping giả 150 ms, đủ 9 lối tu (sau bù trễ mạng):** 40 chiêu thường có sát thương trực tiếp lệch trung vị +12 ms; 81 đòn thường trung vị 0 ms, không đòn nào quá 60 ms.
- **ĐÍNH CHÍNH (28/11 sáng), ba chiêu từng báo "sát thương về muộn" là quy nhầm:** `skl_co_bao`, `skl_lac_thu_dai_tran`, `skl_pha_diet_cam` từng hiện muộn 130 đến 281 ms ở cả hai mức ping. Đo lại với `/gm dps` (tin sát thương khi đó mang id chiêu `sk`, '(dot)' cho sát thương theo thời gian): trong cửa sổ đo không có sát thương nào của chính ba chiêu này; số cũ là sát thương của cổ độc/trận bị gán nhầm. Bên server đo riêng cũng ra đúng `hitAt` (Cổ Bạo +450 ms, Phá Diệt Cấm +200 ms; Lạc Thư Đại Trận là trận, nhịp sát thương đầu +2100 ms). Không có gì phải sửa. `pnpm shots xuong --only cast` nay tự bật `/gm dps` nên bảng chỉ nhận sát thương của ĐÚNG chiêu; thêm `--skills id1,id2` để đo riêng vài chiêu.
- **Đã sửa, boss vào đòn lớn bị giật:** đòn `slam` / `sweep` mờ vào trong 0,07 giây, mà boss ở tầm camera chỉ cập nhật xương 30 Hz nên chỉ còn hai bước (bước nhảy trọng số 0,24); bắp tay xoay tới 5951°/s khi đang niệm chuyển sang đập (`boss_thu_mo_tuong`). Đo ba mức trên 4 boss, 9 lần vào đòn mỗi mức: 0,07 s → trung vị 1399°/s, lớn nhất 5951; **0,14 s → 1257 / 2514**; 0,20 s → 958 / 2155. Đặt `SKIN_TUNE.moveFade` = 0,14 (`apps/client/src/game/character/skinned.ts`). Quái dùng `crossFadeFrom` nên tổng trọng số luôn bằng 1 (không lẫn tư thế gốc như nhân vật v3), và thời điểm đòn chạm không đổi.
- **Đã sửa, mức ra loa quá sát trần:** một người ra chiêu, đỉnh bus SFX của 9 lối tu nằm từ −1,6 đến +1,2 dBFS, tức gần như đòn nào cũng lọt vào vùng bộ chặn đỉnh phải bo (trên −3 dBFS). Thêm khoảng trống 3 dB trước bộ chặn đỉnh (`HEADROOM` ở `apps/client/src/game/audio/limiter.ts`, áp cho cả bốn bus nên cân bằng giữa nhạc, môi trường, SFX, giao diện giữ nguyên): đỉnh còn −4,6 đến −1,8 dBFS. Game nhỏ đi 3 dB ở cùng mức thanh trượt; chưa ai NGHE thử, muốn về như cũ thì đặt `HEADROOM` = 1.
- **Phép đo đã chỉnh:** tốc độ xoay khớp chia theo khoảng thời gian thật giữa hai lần xương đổi (trước đây chia theo một khung vẽ, thổi phồng 2 đến 4 lần với model cập nhật xương thưa). Bàn chân của quái dựng thủ tục nhận theo chuỗi `leg_<chân>_<số>`.
- **Chưa kết luận được, trượt chân của quái:** bộ đo nhận chân trụ theo độ nhấc (3 cm), mà clip chạy của quái bốn chân nhấc chân thấp hơn thế nên chân nào cũng bị coi là trụ và số trượt ra bằng tốc độ thân (27 đến 55 cm/m lúc chạy). Cần đổi sang nhận chân trụ theo vận tốc so với thân rồi mới biết clip nào trượt thật. Rết và giao long không có chân.
- **Chưa sửa, nhân vật v3 dừng chạy:** vẫn như ghi ở trên (đang chờ đợt gỡ cờ ở `mannequin.ts` xong).

## Ngân sách hiệu năng của phòng (Dạ Họa, đo 28/11)

`pnpm --filter @dtl/perf exec tsx src/roomperf.ts --out <thư mục> --query style=dahoa [--seconds 3] [--bots 8] [--only id1,crowd] [--quality high]` (`tools/perf/src/scenarios/roomperf.ts`): nạp từng cảnh mẫu của `lab/scenes.json` (cảnh có `act` thì đo TRONG LÚC đánh) và một cảnh đông (client + 8 bot chung phòng: lúc đứng, rồi lúc mình đánh bầy 8 sói không chết), mỗi cảnh ghi 3 giây (cảnh đông đang đánh 5 giây). CPU = thời gian `Game.frame()`; GPU = timestamp query (`?gputime=1`); texture = ước tính từ kích thước, định dạng, mip, gồm cả render target (cùng cách với `pnpm bench:client`). Kết quả ra `roomperf.md` + `roomperf.json`.

Điều kiện đo: Chrome headless 1280×720, dpr 1, WebGPU, preset Cao, Vite dev, một lượt, máy đang có worker khác chạy (CPU/GPU chỉ để so tương đối; draw call, tam giác, texture thì lặp lại được). Ngân sách: dưới 300 draw call, tối đa 2 triệu tam giác, 512 MB texture, CPU dưới 8 ms.

| Cảnh | Loại | Draw call (lớn nhất) | Tam giác | CPU ms (tb / p95) | GPU ms | Texture MB | fps | Ngân sách |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `soi_thuong` | tĩnh | 40 | 266 nghìn | 1.76 / 2.20 | 1.42 | 278 | 120 | đạt |
| `soi_vo_the` | tĩnh | 40 | 268 nghìn | 1.73 / 2.30 | 1.44 | 278 | 120 | đạt |
| `soi_yeu_diem` | tĩnh | 46 | 270 nghìn | 1.76 / 2.30 | 1.46 | 288.7 | 120 | đạt |
| `tinh_anh` | tĩnh | 40 | 273 nghìn | 1.74 / 2.20 | 1.48 | 293.5 | 120 | đạt |
| `bay_dong` | tĩnh | 59 | 354 nghìn | 1.90 / 2.50 | 1.5 | 293.5 | 120 | đạt |
| `boss` | tĩnh | 49 | 290 nghìn | 1.76 / 2.20 | 1.49 | 322 | 120 | đạt |
| `nhan_vat_can` | tĩnh | 33 | 219 nghìn | 1.55 / 2.00 | 1.83 | 322 | 120 | đạt |
| `can_bat_dong_kim_than` | tĩnh | 34 | 217 nghìn | 1.53 / 1.90 | 1.79 | 322 | 120 | đạt |
| `can_thanh_moc_dan_kinh` | tĩnh | 33 | 217 nghìn | 1.45 / 1.90 | 1.45 | 322 | 120 | đạt |
| `can_dan_hon_kinh` | tĩnh | 33 | 218 nghìn | 1.50 / 2.00 | 1.52 | 322 | 120 | đạt |
| `can_liet_nhan_dao_kinh` | tĩnh | 28 | 215 nghìn | 1.75 / 2.30 | 1.59 | 322 | 120 | đạt |
| `can_co_than_quyet` | tĩnh | 29 | 214 nghìn | 1.79 / 2.20 | 0.87 | 322 | 120 | đạt |
| `can_duong_co_kinh` | tĩnh | 29 | 218 nghìn | 1.49 / 1.90 | 1.84 | 322 | 120 | đạt |
| `can_cuu_tieu_loi_kinh` | tĩnh | 29 | 218 nghìn | 1.43 / 1.90 | 1.67 | 322 | 120 | đạt |
| `can_cam_che_kinh` | tĩnh | 29 | 216 nghìn | 1.50 / 1.90 | 1.79 | 322 | 120 | đạt |
| `dao_cu` | tĩnh | 51 | 285 nghìn | 1.74 / 2.20 | 1.37 | 327.5 | 120 | đạt |
| `anh_sang` | tĩnh | 39 | 268 nghìn | 1.60 / 2.10 | 1.27 | 334.2 | 120 | đạt |
| `kiem_chem_quet` | đang đánh | 66 | 297 nghìn | 2.29 / 3.10 | 1.02 | 334.2 | 112 | đạt |
| `kiem_ap_sat` | đang đánh | 66 | 377 nghìn | 2.02 / 2.60 | 1.43 | 334.2 | 113 | đạt |
| `kiem_chieu_1` | đang đánh | 54 | 283 nghìn | 1.96 / 2.60 | 1.08 | 334.2 | 119 | đạt |
| `kiem_chieu_2` | đang đánh | 47 | 281 nghìn | 1.88 / 2.40 | 0.57 | 334.2 | 119 | đạt |
| `kiem_chieu_3` | đang đánh | 60 | 294 nghìn | 2.03 / 2.50 | 1.12 | 334.2 | 120 | đạt |
| `kiem_chieu_4` | đang đánh | 48 | 281 nghìn | 1.90 / 2.40 | 1.29 | 334.2 | 120 | đạt |
| `crowd_8_dung` | đông | 49 | 560 nghìn | 1.93 / 2.50 | 1.47 | 310.4 | 120 | đạt |
| `crowd_8_danh` | đông | 101 | 752 nghìn | 3.12 / 4.30 | 1.03 | 322.7 | 118 | đạt |

- **Cả 25 cảnh đạt.** Nặng nhất là cảnh đông đang đánh: 101 draw call (34% ngân sách), 752 nghìn tam giác (38%), CPU 3,1 ms trung bình / 4,3 ms p95 (39% / 54%).
- **Texture là chỉ số sát nhất: 278 → 334 MB (54–65% của 512 MB)**, và chỉ tăng dần theo số cảnh đã nạp trong một phiên (quái, boss, bộ nhân vật của 9 lối tu nạp vào rồi ở lại). Lớn nhất: một mảng texture 1024² nhiều lớp 42,7 MB, các texture 2048² đủ mip 21,3 MB mỗi cái (trong đó có normal của bộ áo v3), bóng đổ 2048² 16 MB. Chưa vượt nên chưa sửa; nếu phòng thêm nhiều bộ nhân vật/boss trong một phiên thì đây là chỗ chạm trần trước.
- Cảnh cận nhân vật có GPU cao nhất (1,5–1,8 ms) dù ít draw call nhất: nhân vật chiếm nhiều điểm ảnh.
- Chưa đo: preset Vừa/Thấp, WebGL2, 1080p, và máy mục tiêu (GPU tích hợp). Số trên là của máy dev có GPU rời.

### Trượt chân của quái, đo theo vận tốc (28/11 sáng)

- **Phép đo mới** (`StrideSlip` ở `apps/client/src/game/debug/footSlide.ts`, cột `stride` của `snapshot()`): lúc bàn chân trụ là lúc nó đi chậm nhất theo hướng thân đang đi; lấy phân vị 15% của (vận tốc bàn chân dọc hướng đi ÷ tốc độ thân) theo từng clip. 0 = chân trụ đứng yên; dương = chân trôi tới (clip phát chậm); âm = bị kéo lùi (clip phát nhanh); quá ±25% thì báo. Chỉ lấy mẫu ở khung xương vừa đổi (quái ở tầm camera chạy mixer 30 Hz). Không cần biết chân nhấc cao bao nhiêu nên dùng được cho quái bốn chân. `pnpm shots xuong --only mons [--mons id1,id2]` in số này kèm hệ số nên nhân vào `refSpeed`.
- **Đã sửa, `refSpeed` đặt lệch** (`apps/client/src/game/character/monsterSkins.ts`; clip chạy, trước → sau): Hỏa Vân Hồ 2,0 → 2,85 (−43% → −9%; clip đi −186% → +10%), Kiếm Linh cùng model 2,0 → 2,85 (sau: −7%), Huyết Nha Lang 4,3 → 1,65 (+62% → +17%), Kiếm Khôi 4,6 → 4,0 (+26% → −7%). Huyết Lang Vương 2,7 → 3,2 còn +22%: số của con này dao động giữa các lượt (72 đến 164 mẫu), chưa chắc đã tốt hơn. Không đổi: sói +11%, heo +11%, thạch viên −2%, Thủ Mộ Tướng +7%.
- **Đã sửa, quái trôi trong tư thế đánh:** đánh xong server cho đuổi tiếp ngay, clip đòn ở client còn dài nên thân đi 3 đến 6 m/s mà chân không bước. Quái đi nhanh hơn 1,5 m/s liên tục 0,25 giây thì nhả clip đòn thường (`GLIDE_SPEED`, `GLIDE_HOLD` ở `apps/client/src/game/character/skinned.ts`; không áp cho đòn lớn của boss và người chơi). Số mẫu "đang trôi mà clip `attack` còn trội" của sói, thạch viên, Huyết Lang Vương, Kiếm Khôi: 782 → 370 trong cùng kịch bản. Phần còn lại là 0,25 giây chờ + 0,16 giây mờ ra của mỗi đòn khi mình chạy liên tục.
- **Chưa sửa:** Kính Nguyệt Chân Quân chạy +45% (`refSpeed` 1,3 đã chạm trần tốc độ phát 2,6 lần, phải dựng lại clip chạy sải dài hơn); boss đang `slam` / `sweep` mà thân đi 5 m/s thì chân trôi 75 đến 100% (lao/nhảy có chủ ý hay không là việc của sân boss); mới quét 13 trên 94 quái; lớp phủ F3 chưa hiện cột này (đọc qua kịch bản).

## Vùng trúng thật và độ khớp của vạch báo (28/11)

**Lớp vẽ vùng trúng thật** (chỉ bản dev): nút "Vùng trúng thật" trong bảng Chỉnh phòng (F4; component `ZoneOverlayToggle` ở `apps/client/src/ui/lab-editor/RoomEditPanel.tsx` để gắn vào tab Diễn Võ) hoặc `__labEdit.zones().toggle()`. Mỗi vùng sát thương hiện một viền mảnh trên sàn: lam nhạt cho đòn vùng của quái/boss, lục nhạt cho chiêu của người chơi; viền mờ trong lúc báo, sáng hẳn đúng lúc server phán định rồi tan sau 0,7 giây.

- **Không thêm gì ở server.** Đòn vùng của quái: tin `S.HAZARD` mà mọi client vốn nhận mang NGUYÊN hình server lưu và kiểm bằng `inHazard` (`packages/shared/src/combat.ts`), nên viền là vùng thật, không phải ước lượng (test so 2000 điểm mỗi hình với `inHazard`). Chiêu vùng và chiêu đường thẳng của người chơi: tâm, bán kính, điểm cuối, bề rộng có sẵn trong tin `S.FX`. Vì chỉ dùng dữ liệu client thường đã có, lớp này không mở đường nào để biết trước hay né đòn.
- **Giới hạn:** đòn thường chém quét của hướng cận chiến vẽ cung theo vị trí người đánh và mục tiêu LÚC TIN TỚI (server tính hướng lúc trúng; lệch tối đa một nhịp đồng bộ), và chưa cộng bán kính thân quái mà server cộng thêm. Đòn đánh đơn, đạn của quái và phản đòn không có vùng nên không vẽ.
- Mã: `apps/client/src/game/editor/zoneShapes.ts` (hình, thuần, có test), `apps/client/src/game/editor/zoneOverlay.ts` (nghe tin, vẽ viền, nhật ký `log`).

**Đo vạch báo so với vùng thật:** `pnpm --filter @dtl/perf exec tsx src/zonecheck.ts --out <thư mục> --query style=dahoa [--mons id1,id2 | all] [--kinds slam,line]` (`tools/perf/src/scenarios/zonecheck.ts`). Mỗi chiêu: `/gm boss`, `/gm cast <loại> loop`, dừng lớp hình 120 ms trước lúc phán định, chụp hai ảnh cùng khung có và không có nhóm VFX; phần chênh là vạch báo người chơi thật sự thấy. *Phủ* = phần vùng thật có vạch vẽ lên; *Tràn* = vạch vẽ ngoài vùng (trong vòng 3 m), tính theo diện tích vùng. Ảnh ra có chú giải: mép vùng thật (lục), phần vùng không có vạch (lam), phần tràn (vàng).

Dạ Họa 720p, WebGPU preset Cao; hai lượt đo cho số lệch nhau dưới 5 điểm phần trăm:

| Quái | Chiêu | Vùng thật | Báo trước (s) | Phủ | Tràn | Nhận xét |
| --- | --- | --- | --- | --- | --- | --- |
| `boss_huyet_lang_vuong` | slam | tròn r 5,5 | 1,70 | 97% | 6% |  |
| `boss_han_giao` | slam | tròn r 5,5 | 1,70 | 98% | 25% |  |
| `boss_han_giao` | chant | tròn r 12 | 0,90 | 54% | 5% | vạch tô không kín vùng r 12 |
| `boss_kiem_khoi` | slam | tròn r 5,5 | 1,70 | 97% | 17% |  |
| `boss_dia_mach_long` | slam | tròn r 6 | 1,60 | 44% | 19% | đúng cỡ; vạch là pháp trận NÉT (không tô) nên phủ thấp |
| `boss_dia_mach_long` | line | chữ nhật 30,0 × 4 | 2,00 | 86% | 35% |  |
| `boss_van_hai_kinh_vuong` | slam | tròn r 7 | 1,50 | 95% | 18% |  |
| `boss_van_hai_kinh_vuong` | line | chữ nhật 40,0 × 6 | 2,00 | 95% | 36% |  |
| `boss_kinh_nguyet_chan_quan` | sweep | quạt r 14, 70° | 1,40 | 91% | 28% |  |
| `boss_thien_khuyet_thu_linh` | slam | tròn r 8 | 1,50 | 76% | 12% | mép ngoài mờ |
| `boss_thien_khuyet_thu_linh` | line | chữ nhật 20,0 × 4 | 1,80 | 91% | 28% |  |
| `boss_kim_da_ma_hau` | slam | tròn r 8 | 1,30 | 22% | 9% | **thiếu vạch báo trên sàn** (chỉ có vòng đỏ nhỏ dưới chân boss) |
| `boss_kim_da_ma_hau` | chant | tròn r 12 | 1,00 | 26% | 5% | **thiếu vạch báo trên sàn** |
| `boss_tan_hoa_kiem_co` | sweep | quạt r 9, 80° | 1,20 | 76% | 35% |  |
| `elite_xich_sa_ngo_cong` | burrow | tròn r 3 | 2,00 | 87% | 22% |  |
| `elite_kinh_dien_ma_quan` | line | chữ nhật 9,0 × 3 | 1,10 | 98% | 59% |  |

- **Không chiêu nào vẽ SAI CỠ hay SAI HÌNH**: ở mọi chiêu có vạch, mép vạch trùng mép vùng thật; bán kính trong thẻ chiêu (`data/vfx/cards/mon`) bằng `ai` của quái. Không có lệch nào ở dữ liệu quái hay server.
- **Lệch thật, phía hiệu ứng: Kim Dạ Ma Hậu.** Cả đập (r 8, quanh người chơi) lẫn niệm chú (r 12, quanh boss) gần như KHÔNG có vạch báo trên sàn ở 120 ms trước lúc trúng (phủ 22–26%); thứ nhìn thấy chỉ là một vòng đỏ nhỏ dưới chân boss. Người chơi dính đòn 8–12 m mà không được báo. **ĐÃ SỬA (28/11, #898 + #897):** vạch báo bị làm mỏng có chủ ý ở đợt A5 (độ đục 0,22/0,10 và 0,16/0,08, `warn_circle_soft` ở `tools/vfx/gen-fx-a5b.py`, mọi boss khác 0,9/0,95). #898 nâng hai file `mon_warn__boss_kim_da_ma_hau__slam.json` / `__chant.json` về 0,9/0,95 và thêm lớp thứ ba cho đập (đo trên cây chỉ có #898: đập 22% → 98%, niệm chú 26% → 99%); #897 (`maskKeep`, núm giữ màu thân) cũng cứu vạch báo. Đo lại trên `main` có cả hai: **đập 93%, niệm chú 99%**, vạch ấm 93–97%, tràn 4–13%. Script `gen-fx-a5b.py` chưa đổi: chạy lại sẽ sinh lại giá trị mỏng.
- Phủ thấp nhưng đúng cỡ: Địa Mạch Long đập (pháp trận nét vàng, không tô, 44%), Hàn Giao niệm chú (54%), Thiên Khuyết Thủ Lĩnh đập (76%). Đọc được hình nhưng phần ruột vùng không được tô.
- "Tràn" 5–37% phần lớn KHÔNG phải vạch báo to hơn thật: nó gồm quầng sáng quanh mép, hào quang và hiệu ứng khác của boss nằm chung nhóm VFX, và thân boss/người chơi. Chỉ dùng cột này để tìm chiêu tràn bất thường, không coi là số tuyệt đối.
- **Chưa đo được:** `charge` và `leap` (boss chỉ ra khi người chơi đứng xa; kịch bản đứng gần), `caster` (đạn, không có vùng). Trong một phiên, các quái đo SAU Kim Dạ Ma Hậu không ra chiêu nữa (chưa rõ vì sao; đo riêng từng con thì được) nên ba dòng cuối bảng lấy từ lượt chạy riêng.

### Quét nhân vật người chơi, 9 lối tu (28/11 sáng)

`pnpm shots xuong --only player [--paths kiem_tu,...]`: mỗi lối tu chạy tới / dừng / chạy lùi, ra chiêu ô 2 và đòn thường khi đang chạy, ngự kiếm lên rồi xuống, bị sói đánh 4 giây. In sải chân theo clip (`StrideSlip`), chuyển clip đáng soi (bước nhảy trọng số từ 0,5 hoặc khớp xoay từ 2000°/s), clip đang góp trọng số 180 ms sau khi bấm chiêu, và độ lệch giữa tiếng bước chân (`step_*`) với lúc bàn chân chạm đất (`AnimWorkshop.plants`). Số đo giống nhau giữa 9 lối, tức là chuyện chung của nhân vật v3:

- **Tốt:** chạy nhanh chân trụ trôi 0 đến 3%. Thứ tự ưu tiên clip đúng: đang chạy mà ra chiêu thì clip đòn nửa trên 0,5 + clip chạy nửa dưới 0,5, đồng hồ chiêu có ở cả 9 lối. Ngự kiếm lên/xuống gần như không có chuyển clip đáng soi (4 lối có đúng một lần ~2600°/s ở đùi lúc đòn thường còn dở mà đã bay).
- **Đã sửa (28/11, `-308`), vừa chạy vừa đánh thì chân trôi:** trước đó chân trụ trôi 31 đến 47% tốc độ thân khi clip đòn nửa trên còn phát (9 lối, 156 đến 482 mẫu mỗi lối). Vết từng khung (`pnpm shots xuong --only trace --paths kiem_tu`, ghi `trace.json`) chỉ ra hai nguyên nhân, KHÔNG phải do `reach` hay hông bị clip đòn kéo:
  1. Chân của chiêu nửa trên là MỘT clip nửa dưới chốt lúc bấm chiêu. Chiêu xoay mặt về mục tiêu thì thân đã đi lùi hoặc ngang (góc đi so với mặt 175°) mà chân vẫn chạy TỚI. Nay mỗi clip nền đang sống có một action nửa dưới riêng, trọng số chia theo đúng hỗn hợp dải tốc độ × hướng (`legs`, `syncLegs` ở `apps/client/src/game/character/mannequin.ts`).
  2. Hướng chéo-lùi của bộ clip UAL tự triệt tiêu: clip lùi là clip tới đảo chiều thời gian còn clip ngang là clip tới xoay hông ±90°, trộn hai thứ đó ở MỌI độ lệch pha chỉ còn sải 0,45 m/chu kỳ so với 5,9 của từng clip (đo trên file clip: `patchLoopDiag.test.ts`). Nay phần đi ngang trong góc phần tư lùi dùng clip ngang PHÍA ĐỐI DIỆN đọc ngược thời gian (`REV_SUFFIX`, `REV_PHASE` ở `patchLoop.ts`, `revClipOf` ở `mannequin.ts`): sải 5,6 đến 5,75. Chéo-tới (clip chạy Patch + clip ngang) có sải thật ngắn hơn công thức tuyến tính tới 17%, bù bằng `diagStrideGain`.
  Đo lại (chân trụ trôi, trung vị phân vị 15%; `pnpm shots xuong --only player`, Dạ Họa 720p): Kiếm tu `kiem_khi_tram` 47 → 17%, chạy ngang/lùi 42 → 20%; Thể tu 66 → 17%; Đạo tu 46 → 9%, `phi_kiem` 50 → 11%. Còn lại (chưa sửa): ô lẻ ít mẫu (dưới 80) nhảy 54 đến 89% ở đòn nối thứ hai của vài lối; chân trụ lúc dừng và `Walk_Loop` 30 đến 56% (nhịp dừng, mẫu 22 đến 56).
- **Đã sửa (28/11, `-308`), chạy lại khi clip dừng còn phát / dừng chạy giật:** vết từng khung (`--only trace`) cho thấy nguyên nhân là TỔNG TRỌNG SỐ: clip dừng (`PM_Sprint_To_Idle`) được `fadeOut` của three, còn clip nền lên bằng bộ trọng số tự quản chậm hơn, nên ở khung clip dừng hết, tổng chỉ còn 0,48 đến 0,52 và three trộn phần thiếu với tư thế gốc (A-pose): bắp tay xoay 5640 đến 6447°/s trong MỘT khung (và 7418°/s lúc bắt đầu chạy sau đòn). Đây cũng là chỗ đã ghi ở mục "dừng chạy" phía trên (lùi mờ vào 0,14 s làm tổng tụt dưới 1). Nay mọi action một lần (đòn UAL, clip Patch, trúng đòn, lăn, chiêu K-5 cũ đang nhường chỗ) có trọng số tự quản trong `shots`, và `blendBases` chia theo thứ tự ưu tiên: đòn/chiêu, rồi clip nền cũ đang tắt, rồi clip nền hiện tại nhận ĐÚNG phần còn thiếu để tổng nửa trên và nửa dưới luôn bằng 1 (test `mannequinBlend.test.ts`). Đòn một lần mờ ra trong `SHOT_TAIL` giây cuối clip, chiêu K-5 nối chiêu khác mờ chéo trong `PERF_HANDOVER` (0,06 s), clip nối (ngã → đứng dậy) vào thẳng. Không còn dùng `fadeIn`/`fadeOut` của three ở `mannequin.ts`. Đo lại, bắp tay phải xoay lớn nhất (`--only trace`, Kiếm tu, dừng rồi chạy lại sau 150 / 350 / 600 / 900 ms): 5951 / 5854 / 6447 / 5640 → 1445 / 1901 / 1681 / 1733°/s; vừa chạy vừa đánh 7418 → 2364°/s. Tổng trọng số nhỏ nhất đo được 0,92 (trước 0,2 đến 0,5), thấp nhất ở khung Idle → chạy. **Bổ sung cùng ngày (PR sau):** quét 9 lối bằng `--only player` vẫn thấy `PM_Sprint_To_Idle → Idle_Loop` nhảy 0,8 trọng số và bắp tay 4200 đến 10479°/s ở 5 lối (`hon_tu`, `dao_tu`, `co_than`, `loi_tu`, `cam_che_su`), mà vết Kiếm tu không tái hiện. Đoạn vết `nhu-player` (cùng trình tự của kịch bản `player`, kèm danh sách `shots` từng khung) cho thấy đó là lỗi của chính bản sửa trên: khi clip dừng bị hủy lúc sắp hết (người chơi bấm chạy lại), `fadeShot` đặt đích 0 nên đuôi clip KHÔNG được áp, clip dừng giữ 0,72 trọng số tới khung cuối; khung đó three tắt action và coi trọng số = 0 nên tổng chỉ còn 0,28 (bắp tay 9645°/s). Nay đuôi clip luôn áp, kể cả khi đang mờ ra (test `mannequinBlend.test.ts`). Đo lại (`--only trace --paths hon_tu`): tổng trọng số nhỏ nhất 0,99 ở mọi đoạn, bắp tay lớn nhất 1424 đến 3578°/s (cú ~3500°/s là vung kiếm thật). **Đã giải thích và sửa (PR sau, `mannequinFeet.ts`): đùi xoay một khung lúc bắt đầu chạy / chạy lùi.** Cô lập bằng `?v3off=`: tắt `feet` thì đùi trái giảm 10112 → 2833°/s, tắt `proc` thì không đổi, nên thủ phạm là IK chân bám đất (`MqFeet`). Vết kèm biến IK (`--only trace`, dòng "ĐÙI trái" in `pin`, độ dịch đích `d`, `S` = đang bước, `P` = đang khóa) cho thấy trước mỗi cú: chân trái đang bước với đích IK cách chân clip 0,76 m, rồi một khung sau đích cách 0,05 m. Hai nhánh gây ra: (1) nhánh "thân nhảy xa khi đứng yên" (`FEET.jump` = 1 m) khóa lại tức thì tại chân clip khi `pin` còn đang nhả dần lúc bắt đầu chạy; (2) nhánh đang-bước không nhân với `pin`, nên khi `pin` về 0 bước bị xóa và đích nhảy 0,7 m (đùi lật 0,73 rad ≈ 42° trong một khung; test `MqFeet › bắt đầu chạy từ đứng yên` tái hiện, đỏ trước, xanh sau). Sửa: nhánh (1) chỉ áp khi vẫn muốn đứng (`wantPin`), đích bước pha trộn theo `pin` như chân khóa; thêm: bỏ giải `solveLeg` khi đích IK trùng chân clip (dưới `FEET.idlePos` 4 mm và `FEET.idleAng` 0,02 rad, không bước, không khóa) để chân duỗi thẳng lúc chạy lùi không lật hướng gập gối (cú giữa lúc chạy lùi, 5000–7300°/s ở pha chung ≈ 0,53/0,63, hết hẳn). Đo lại (`--only trace`, Kiếm tu; `--only player`, 9 lối): đùi lớn nhất mỗi đoạn vết 5536–14443 → 2087–2616°/s; đùi lớn nhất mỗi lối trong quét 9 lối 2490–10074 → 2185–4029°/s. Tổng thể (9 lối, `--only player`): chân trụ trôi clip đòn nửa trên TB 24% → 22% (nhưng có clip lẻ tới 75%: `cam_che_su` đòn nối), tiếng bước vẫn 9/9 lối trong ±40 ms (−26 đến −28 ms), `PM_Sprint_To_Idle → Idle_Loop` nhảy ≥ 0,5 trọng số: 1 lần ở 5 lối (trước #874) → 0 ở cả 9 lối. **Cú đùi hiếm khi chạy lùi (7779°/s, đã sửa sau đó, `ikpose.ts`):** tái hiện bằng đoạn vết `--lui 1` (chạy lùi/chéo-lùi 7 s mỗi đoạn, ~24 chu kỳ chân): chạy lùi thuần KHÔNG có cú nào vì IK bị bỏ qua (đích trùng clip); cú chỉ xuất hiện khi IK còn chạy (đích lệch 3–5 cm do hông hạ lúc có chiêu), luôn ở pha chung ≈ 0,53 và ≈ 0,63. Tái hiện offline trên file clip (`solveLeg` quét pha, đích gần hơn chân clip 3 cm): đùi lật 30° ở pha 0,522 và 0,623 trong khi clip đổi 1°. Nguyên nhân: hướng gập gối lấy từ vectơ gối của clip (`pole`), lúc chân gần duỗi thẳng thành phần vuông góc với trục chân nhỏ và nhiễu (test `ikSolveLeg.test.ts`: không `hint` thì gối có thể gập ra sau). Sửa: `solveLeg(…, hint)` trộn hướng "gối gập về phía trước" (+z của rig, `MqFeet` truyền) khi góc gối lệch trục dưới `STRAIGHT_KNEE` (sin 0,35 ≈ 20°); không có `hint` (nơi gọi khác: `ikpose.ts` K-5) thì như cũ. Offline: bước đùi 30° → 4,4° (bằng clip). Trong game (`--only trace --lui 1`, 11 đoạn): cú ≥ 3000°/s 6 → 0.
**Chân trụ trôi khi chạy + chiêu: số p15 bị thổi phồng, số thật thấp (28/11 chiều, `-308`).** Thước `sải` (phân vị 15% của vận tốc bàn chân ÷ vận tốc thân, mục "Quét nhân vật người chơi") lấy 15% mẫu chậm nhất, mà chân trụ của clip lùi/chạy nhanh chỉ chiếm 12 đến 17% chu kỳ nên lẫn mẫu chân đang vung: clip lùi KHÔNG chiêu cũng ra 7 đến 35% tùy lượt. Thước đúng hơn là `FootSlide` (chân trụ thật: cao dưới đế 3 cm, báo cm trượt mỗi mét, ngưỡng 12), nay in thêm ở dòng "chân trụ trượt (FootSlide)" của `--only player`: **2,1 đến 6,4 cm/m ở cả 9 lối** (45 đến 48 m mỗi lối); chỉ đòn thường `pose_phi_kiem` của Thể tu, Hồn tu, Cổ Thần chạm 12 đến 15 cm/m. Cú trôi thật đã sửa ở #859 (hai nguyên nhân hướng chân/chéo-lùi). Phần còn đo được: nhịp chân (pha chung ÷ thời gian) khi chạy lùi có chiêu chậm 10% so với không chiêu (1,101 so với 1,226 chu kỳ/s, cùng `a.speed` 7,0) vì `hit.update` trả dt = 0 lúc khựng hình nên pha chân đứng còn thân vẫn trượt theo server. Sửa: pha chân dồn thời gian THẬT (`locoAcc`, `LOCO_TUNE.realDt` ở `apps/client/src/game/character/mannequin.ts`; test `mannequinLegs.test.ts`): nhịp có chiêu 1,208 so với 1,189 không chiêu. A/B trong cùng phiên (`pnpm shots xuong --only trace --ab 1`, FootSlide, 4 lượt xen kẽ): không phân biệt được (cũ 8,4 và 1,7 cm/m, mới 3,2 và 2,1 cm/m), vì kịch bản đánh sói bị khóa máu ít khựng hình; giữ bản sửa vì nguyên nhân đã chứng minh bằng nhịp pha. **Phân loại cú bắp tay 3000 đến 7430°/s (28/11 chiều, `-308`, quét 9 lối sau các sửa trên, 21 cú ≥ 3000°/s ở `blends` của `--only player`):** KHÔNG có lỗi chuyển clip kiểu thiếu trọng số (tổng trọng số nhỏ nhất 0,99 sau #874; cú còn lại không kèm bước nhảy trọng số bất thường). Ba loại: (1) **13 cú vào chiêu/đòn thường từ clip chạy** (`PM_Sprint → pose_*_upper`, mờ vào 27 đến 48 ms, 3066 đến 5094°/s): cánh tay đổi từ tư thế vung chạy sang tư thế vào thế trong `PERF_HANDOVER` = 0,06 s (≈ 100° trong 3 khung); chủ ý (đòn phải vào nhanh để khung trúng đúng giờ), không phải lỗi. (2) **6 cú đòn nối sang đòn nối** (`pose_phi_kiem → pose_phi_kiem_2/3`, 0 đến 41 ms, 2271 đến 3572°/s; riêng vòng `pose_phi_kiem_3 → pose_phi_kiem` đo tới 8098°/s trước #862): bàn tay chuyển từ thu đòn của đòn trước sang vào thế của đòn sau, cũng trong 0,06 s; khoảng cách tư thế giữa hai đòn quyết định, không phải chuyển clip hỏng. (3) **2 cú gán nhầm nhãn** (`pose_phi_kiem_2 → Sprint_Bwd_Loop|lower`, cửa sổ 714 và 1042 ms, 4359 đến 4467°/s): cửa sổ "clip trội đổi" dài chứa cả đòn nối kế tiếp nên số đo là vung kiếm thật bên trong clip chiêu. **Chưa sửa gì.** Nếu muốn mềm hơn thì đòn bẩy duy nhất là kéo dài `PERF_HANDOVER` (0,06 → 0,09 s giảm đỉnh khoảng 1/3, khung trúng vẫn sau vào thế ≥ 0,2 s nên không lệch): đó là quyết định CẢM GIÁC đòn đánh (độ nhanh vào thế), để người dùng/nghệ thuật chọn; không đổi mặc định ở đây.
**Còn lại:** bắp tay 3400 đến 7430°/s trong quét 9 lối là vung kiếm (đòn nối) chưa phân loại từng cú; chân trụ trôi clip đòn nối thứ hai/ba còn 30–75% ở vài lối.
- **Đã sửa (28/11, `-308`), tiếng bước chân:** tiếng phát theo QUÃNG ĐƯỜNG đi được (`StepClock` ở `apps/client/src/game/audio/footsteps.ts`), không theo bàn chân, nên lệch theo nhịp khởi động/dừng (trước: trung vị −79 đến +66 ms, 5/9 lối trong ±40 ms). Nay model dò bàn chân THẬT: `PlantDetector` (`apps/client/src/game/character/footPlant.ts`, hàm thuần có test, cùng ngưỡng với phép đo `FootSlide` của xưởng) đọc độ cao mũi bàn chân `ball_l`/`ball_r` sau mọi lớp (clip, trộn hướng, chân bám đất), `MannequinCharacter.sensePlants` cộng `plants` mỗi lần một chân hạ xuống (`CharacterView.plants`, `plantSense` ở `apps/client/src/game/character/view.ts`), và `FootstepDriver` phát đúng khung đó, kể cả bước cuối của nhịp dừng (lúc tốc độ đã về 0). Model xa/LOD thấp/quái không lấy mẫu bàn chân (`plantSense` false) thì vẫn đếm quãng đường như cũ. Đo lại (`pnpm shots xuong --only player`, 9 lối): lệch trung vị −21 đến −32 ms ở CẢ 9 lối (9/9 trong ±40 ms), 32 đến 36 tiếng trên 32 đến 40 lần chạm đất. Còn lại: độ lệch đều ~−25 ms (tiếng ra trước mốc đo của xưởng khoảng một khung, nhiều khả năng do thứ tự lấy mẫu của xưởng, chưa kiểm); "xấu nhất" 326 đến 398 ms là ghép nhầm tiếng với lần chạm lẻ của nhịp dừng, không phải tiếng lệch thật.
- **Phản ứng bị đánh: đã đo được (28/11 chiều, `-308`).** Nguyên nhân kịch bản cũ không gây được: `xuong` mở trang với `quiet=1`, mà `apps/client/src/game/engine/fxMsgs.ts` bỏ qua `hitReact` của CHÍNH MÌNH khi `QUIET`, nên quái đánh thật không tạo phản ứng nào ở bản thân. Nay `pnpm shots xuong --only trace --hurt 1` gọi đúng hàm engine dùng (`ents.hitReact` rồi `model.knockdown`) với các cấp đòn 0–3, lúc đứng, chạy tới, chạy lùi, liên tiếp 6 đòn trong 1 giây, ngã rồi đứng dậy, ngã rồi chạy ngay, ngã giữa chiêu, bị đánh giữa chiêu (8 đoạn `hurt-*`); `--hurt ab` lặp bốn đoạn với ragdoll nhẹ tắt để cô lập nguồn giật. Boss theo từng pha vẫn chưa đo.
- **Phản ứng bị đánh, lỗi 1 đã sửa: lớp thủ tục cộng dồn tích lũy lúc khựng hình.** Vết từng khung (`hurt-lien-tiep`): trong ~100 ms khựng hình (clip đứng ở `@0,27`) bắp tay xoay đều 31,4° mỗi khung (≈ 3900°/s) rồi bật 176° (22569°/s) khi hết khựng; tổng trọng số vẫn 1, clip `Hit_Chest` chỉ xoay ≤ 4°/khung (quét offline). Nguyên nhân: three chỉ ghi xương khi giá trị clip ĐỔI so với khung trước, nên lúc clip đứng (khựng hình, clip kẹp cuối) các lớp CỘNG DỒN trong `procedural()` (`rotateWorld`: giật khi trúng đòn với tuổi giật đóng băng, thở, đảo chiều...) cộng lên giá trị đã cộng từ khung trước. Test `mannequinLayers.test.ts` (đỏ trước: xương không có track kẹt lệch 1,54 rad vĩnh viễn). Sửa (`mannequin.ts`): `layers` nhớ tư thế sạch do mixer ghi và tư thế sau lớp thủ tục của các xương `procedural()` chạm; mỗi khung nếu mixer không ghi lại (giá trị còn đúng bằng cái ta để lại) thì `restoreLayers` trả về tư thế sạch trước khi chạy lớp thủ tục. Đo lại bắp tay phải lớn nhất mỗi đoạn (`--hurt 1`): đứng-nhẹ 9198 → 2433, liên tiếp 21645 → 2567, giữa-chiêu 12927 → 2190, ngã-giữa-chiêu 14758 → 6725, chạy-lùi 4991 → 2880°/s; đùi lớn nhất 1228–2650°/s. Tắt ragdoll nhẹ (A/B) trước sửa chỉ giảm 22569 → 5256 vì ragdoll cũng là lớp cộng dồn.
- **Phản ứng bị đánh, lỗi 2 đã sửa: ngã → đứng dậy cắt cứng và khung hụt trọng số.** (a) `Hit_Knockback → LayToIdle`: `ms 0, nhảy 1`, xương chậu 10859°/s, bắp tay 6000°/s trong hai khung. Là hệ quả của #862 (clip nối vào thẳng trọng số 1 khi clip trước vừa hết, mà tư thế cuối `Hit_Knockback` và đầu `LayToIdle` khác nhau). Nay `advanceChain` (`mannequin.ts`) bắt đầu clip nối `CHAIN_XFADE` = 0,1 s TRƯỚC khi clip trước hết để mờ chéo (test `mannequinBlend.test.ts › clip nối mờ chéo`). (b) khung clip chạm cuối: three tắt action ngay trong `mixer.update` (trọng số = 0 ở khung đó) mà đuôi clip còn ~0,14 nên tổng chỉ 0,86; nay đuôi về 0 ngay khung mà bước thời gian làm clip chạm cuối. Đo lại (`--hurt 1`): tổng trọng số nhỏ nhất 0,93 đến 0,98 → 1,00 ở cả 8 đoạn; chuyển `Hit_Knockback → LayToIdle` 66 ms, nhảy 0,11, 2175°/s. Bắp tay lớn nhất: chạy 7130 → 3789, ngã-đứng 6007 → 4532, ngã-chạy-ngay 6580 → 4539, ngã-giữa-chiêu 6725 → 2557°/s. **Còn lại (không sửa):** vào `Hit_Knockback` từ đứng/chạy 4000 đến 4500°/s ở bắp tay trong 49 ms: chính clip hất ngã xoay tay tới 33° mỗi khung 60 Hz (≈ 2000°/s, quét offline) cộng cú giật và đo thưa, là chuyển động hợp lệ của đòn nặng.
- **Quét 9 lối lần cuối (28/11 chiều, `--only player` sau #900/#905, Dạ Họa 720p), so với sau #874:** đùi lớn nhất mỗi lối 2490–10074 → **2185–2828°/s**; chân trụ trượt thật (FootSlide) **2,4–5,2 cm/m** (ngưỡng 12); tiếng bước chân lệch trung vị −22 đến −30 ms, **9/9 lối trong ±40 ms**; `PM_Sprint_To_Idle → Idle_Loop` nhảy ≥ 0,5: 0 ở cả 9 lối; tổng trọng số nhỏ nhất 1,00 ở 8 đoạn `--hurt 1`. Bắp tay lớn nhất mỗi lối 2966–8156°/s (trước 3278–6460): bảy lối ≤ 4431, riêng `hon_tu` 7859 (`Walk_Bwd_Loop → pose_phi_kiem`, 0 ms, nhảy 0,5) và `loi_tu` 8156 (`pose_phi_kiem_3 → pose_phi_kiem`, 0 ms, nhảy 0,41). Hai cú này đúng lúc hai tư thế đang ở trọng số 50/50 và lệch nhau tới ~180° ở bắp tay: phép trộn quaternion của three đổi hướng ngắn nhất ở điểm đó (giả thuyết, chưa kiểm bằng ép trọng số), nên giật dù tổng trọng số đủ 1; cách giảm là kéo dài `PERF_HANDOVER` (xem phân loại bắp tay) hoặc nội suy qua tư thế trung gian, đều là việc cảm giác đòn đánh. Hai dòng "đổi cứng" khác (`kiem_tu` `PM_Sprint → PM_Sprint_To_Idle`, `the_tu` `pose_kiem_khi_tram → PM_Sprint`, 0 ms, nhảy 1) chỉ xoay 393 và 506°/s: nhãn đổi clip trội, không có cú giật.

## Bộ nhớ texture: khảo sát và đề xuất (28/11, CHƯA đổi asset hay mã)

Nguồn số: `textures.json` của `roomperf` (mọi texture đang sống trên GPU cuối một phiên đi qua đủ 23 cảnh mẫu + cảnh đông, Dạ Họa, WebGPU preset Cao, 720p). Byte là ước tính từ kích thước × định dạng × mip, cùng cách với `pnpm bench:client`. Tổng cuối phiên: **344 MB, 105 texture** (ngân sách 512 MB).

| Nhóm | MB | Số texture | Thành phần chính |
| --- | --- | --- | --- |
| RGBA8 không nén | 161 | 26 | ba atlas sprite VFX 2048² (21,3 MB mỗi cái: `vfx_sprites_dp`, `_loi`, `_kiem`), bốn atlas 2048×1024 (10,7 MB mỗi cái, có `vfx_sprites_hq`, `_canh`), normal 2048² của bộ áo v3 (21,3 MB), ~14 normal 512² của quái và đạo cụ (1,3 MB mỗi cái), biển thư pháp |
| Render target, bóng đổ, depth | 57 | 7 | bản đồ bóng 2048² + depth của nó (16 + 16 MB), đích vẽ HDR 1280×720 (7 + 7), `aux`, depth |
| Mảng texture mặt đất | 53 | 2 | 8 lớp 1024² (42,7 MB) + 8 lớp 512² (10,7 MB), RGBA8 |
| Texture vẽ bằng canvas | 44 | 11 | sàn phòng tập 1536² (12 MB, `apps/client/src/game/world/dienVoRoom.ts`), một tấm 2048×1024 (10,7), nhãn tên, hình VFX dựng bằng mã |
| KTX2 nén | 26 | 32 | màu và ORM của nhân vật, quái, đạo cụ (màu 2048² của bộ áo v3 chỉ 2,7 MB) |
| DataTexture nhỏ | 4 | 27 | bảng tra, nhiễu |

**Theo cảnh** (số `tex` của bảng ngân sách phía trên; texture chỉ tăng trong một phiên, không được trả lại): vào cảnh đầu đã 278 MB (nền chung: mặt đất, bóng đổ, đích vẽ, sàn, atlas VFX của Kiếm tu, bộ áo v3); `soi_yeu_diem` +10,7 MB (khớp cỡ một atlas 2048×1024); `tinh_anh` +4,8; `boss` +28,5 (khớp một atlas 2048² cộng texture của boss; nguồn suy từ mức tăng, chưa dò từng texture); `dao_cu` +5,5 và `anh_sang` +6,7 (normal của các đạo cụ). Chín cảnh cận nhân vật không tăng thêm vì các bộ khác dùng chung texture đã nạp.

**Điều rút ra:** 32 texture đã nén chỉ tốn 26 MB, còn 26 texture chưa nén tốn 161 MB. Bộ nhớ nằm ở vài tấm lớn chưa nén, không nằm ở số lượng.

### Phương án, xếp theo lợi ích trên rủi ro

| # | Việc | Tiết kiệm ước tính | Rủi ro chất lượng | Ai sở hữu |
| --- | --- | --- | --- | --- |
| 1 | Atlas sprite VFX (`hoa-truc/vfx_sprites_*.webp`) sang KTX2 nén khối (1 byte/điểm ảnh thay vì 4) | 64–80 MB (75% của 85–107 MB) | Trung bình: sprite có vùng alpha mềm và dải sáng, nén khối dễ lộ bậc; cần so ảnh từng atlas ở cổng VFX. BC1/BC3 (thứ WebGPU của three r178 nhận) kém hơn BC7 | -300 (VFX, `tools/vfx-forge`) |
| 2 | Nạp lười atlas VFX theo lối tu đang có mặt (chỉ nạp atlas của lối tu mình và người quanh mình) | 20–40 MB trong chơi thường; trong phòng tập ít hơn vì đi qua cả 9 lối tu | Thấp về hình; có nguy cơ khựng một nhịp lúc người lối tu mới xuất hiện (cần nạp trước khi họ ra chiêu) | -300 |
| 3 | Normal map không còn giải ra RGBA8 | ~30 MB ở phòng tập (21,3 → 5,3 MB cho mỗi bộ áo v3; 1,3 → 0,33 MB cho mỗi normal 512²); tăng theo số bộ v3 cùng lúc | Thấp nếu làm đúng định dạng, cao nếu ép xuống BC1. Hiện giải ra RGBA8 là CỐ Ý (`GameKtx2Loader` ở `apps/client/src/game/core/assets.ts`): three r178 chưa tạo được texture BC7 trên WebGPU. Hai đường: (a) nâng three lên bản có BC7 trên WebGPU rồi bỏ nhánh `plain`; (b) mã hóa normal kiểu hai kênh (X ở alpha, Y ở lục) để BC3 giữ được chất lượng, cần sửa pipeline và shader | chung (lõi asset); cần quyết |
| 4 | Mảng texture mặt đất sang nén khối, hoặc dùng bậc 512² cho level mà mặt đất bị che (phòng tập có sàn đá phủ gần hết) | 40 MB nếu nén; 32 MB nếu chỉ hạ bậc cho phòng tập | Nén: thấp tới trung bình (mặt đất nhiều chi tiết nhỏ, lặp, xem gần ở góc 52°). Hạ bậc riêng phòng tập: không đáng kể | chung (`apps/client/src/base/groundTextures.ts`) |
| 5 | Bản đồ bóng 2048² → 1536² (hoặc 1024² cho phòng nhỏ) | 14 MB (1536²) tới 24 MB (1024²) | Thấp ở phòng tập (cảnh 48 m, mật độ điểm ảnh bóng vẫn cao); trung bình ở bản đồ rộng, mép bóng mềm hơn | chung (render) |
| 6 | Sàn phòng tập 1536² → 1152² (24 điểm ảnh/m) | 5 MB | Thấp: chữ tên khu hơi mềm ở máy quay cận | -307 (file của mình) |
| 7 | Trả texture của quái/boss khi đổi cảnh trong phòng tập | chặn mức tăng 278 → 334 MB (tới 56 MB) | Không về hình; nạp lại cảnh cũ chậm hơn, có thể khựng | chung (`AssetCache`) |

Gộp 1 + 3 + 4 + 5: khoảng **150–175 MB**, đưa phòng tập từ 344 MB về quanh 170–195 MB. Đề xuất thứ tự: **1** (lợi lớn nhất, đã có cổng VFX để so ảnh), rồi **4** bản hạ bậc cho phòng tập và **5** cho phòng tập (không rủi ro cho bản đồ khác), rồi mới tới **3** vì phải quyết đường nâng three hay đổi mã hóa.

Chưa biết: bốn tấm 2048×1024 và 1024×2048 không có tên file là của hệ nào (hai tấm trong đó không mang đường dẫn nguồn); mức lộ bậc thật của BC1/BC3 trên sprite VFX (phải nén thử mới biết); số trên là của MỘT phiên ở preset Cao, preset Vừa/Thấp và WebGL2 chưa đo (WebGL2 nhận BC7 nên normal đã nén sẵn ở đó).

## Dạ Họa: độ đọc rõ của quái, boss và bảng tên (28/11)

Soát ở góc nhìn thật của game trên các cảnh sàn của bộ gốc. Công cụ đo: `pnpm shots daread --out <thư mục> [--only soi_thuong,tinh_anh,bay_dong,boss] [--key <tham số phong cách>] [--vals 0,0.7,1.2]` (`tools/perf/src/scenarios/daread.ts`). Mỗi cảnh: `/gm face 90` cho quái đứng yên (KHÔNG dùng `/gm freeze`, đó là công tắc), dừng lớp hình, chụp một ảnh cho từng giá trị của tham số, rồi ẩn thân quái + vỏ viền mực và chụp ảnh nền. Trên mặt nạ thân: **tách** = trung bình chênh độ sáng thân so với nền ngay sau nó (0–255), **chìm** = phần thân chênh dưới 10, **mép** = như tách nhưng trên dải 2 px sát mép hình bóng.

**Số nền (Dạ Họa 720p, mặc định; ảnh đầu của mỗi cảnh, không bị lệch phép đo):** sói thường tách 43 / chìm 5% / mép 42; bầy 12 sói 36 / 3% / 35; tinh anh 28 / 14% / 32; boss 29 / 16% / 33. Quái đọc như BÓNG TỐI trên sàn sáng hơn; tinh anh và boss tách kém sói thường vì nền của trận tinh anh/boss bị nhuộm tối.

**ĐÍNH CHÍNH (28/11): bản đầu của đoạn này kết luận "viền sáng cho quái phản tác dụng" — SAI, do phương pháp đo.** `daread` bản đầu lấy mặt nạ thân từ ảnh đầu tiên rồi dùng cho mọi giá trị; quái đứng yên vẫn cử động nhẹ nên mặt nạ trượt khỏi thân, điểm tụt dần theo thứ tự chụp (ba lần chụp CÙNG một giá trị cho 40 → 33 → 32). Đã sửa: mỗi giá trị chụp một cặp liền nhau (ảnh thân + ảnh nền), và lượt đo luôn kèm đối chứng (lặp cùng giá trị, hoặc lặp mức đầu ở cuối). Đối chứng sau sửa lệch ≤ ±1,5. Khi chạy song song với phiên khác, đặt `PORT=2685 CLIENT_PORT=5185` cho `pnpm shots` (cổng mặc định bị phiên khác giữ).

**Viền sáng tách nền cho quái: BẬT mặc định ở Dạ Họa (28/11), mức 0,7, sắc theo tông màu thân** (`daSepRim`, `DA_SEP_RIM` ở `apps/client/src/render/materials/world.ts`, núm "Viền sáng quái" ở khu Phong cách; chỉ có tác dụng khi cờ `da` bật vì `toonBands` chỉ gắn cho quái ở Dạ Cảnh/Dạ Họa). Số đo (cổng riêng, đối chứng lặp lệch ≤ ±1,5), mức 0 → 0,7: bầy sói tách 33 → 39, boss 29 → 37, tinh anh 27 → 31 (1,2: 38), sói thường 43 → 47; phần "chìm" của boss 17,6% → 10,5%, tinh anh 14% → 10%. Bản đầu dùng viền trăng thuần làm tinh anh/boss ngả hồng tím, mất sắc đỏ nhận diện (thấy trên ảnh) → viền lấy tông màu thân (chia cho kênh lớn nhất, trộn 30% về trăng): tinh anh vẫn đỏ, boss hơi xám đi nhưng không còn hồng tím. A/B với bộ gốc 6 cảnh sàn: SSIM 0,954–0,970, ΔE00 0,56–0,75, draw call ±1, 0 lỗi console.

**Tinh anh và boss nhận viền NHẸ HƠN (nửa mức, `DA_SEP_ELITE_K` = 0,5, gắn ở `apps/client/src/game/character/monsterSkins.ts`)** để giữ sắc nhận diện: đo lại ở mức 0,7: boss 26 → 32 (đối chứng cuối lượt 28; nhiễu của boss ±2,5), tinh anh 28 → 31; ảnh boss ở mức này gần như bản gốc, không còn xám hồng. Quái thường nhận đủ mức. A/B 6 cảnh sàn: SSIM 0,954–0,969, draw call ±4, 0 lỗi console.

**Đã sửa: bảng tên và thanh máu trên đầu.** Chữ nhãn vẽ bằng màu sáng (boss cam, tinh anh lam, dòng cấp xám nhạt) nhưng nằm trong cảnh nên bị lớp nhuộm đêm của Dạ Họa làm tối: tên boss thành đỏ nâu trên nền đỏ, dòng "tầng N" gần như mất. Nhân vật và quái đã ở trong mặt nạ hậu kỳ (không bị nhuộm, không bị bút Kuwahara nhòe), bảng tên và thanh máu thì chưa → `markVfxMask` cho vật liệu của `apps/client/src/game/entities/labelBatch.ts` và `apps/client/src/game/entities/headBars.ts`. Chỉ có tác dụng khi cờ `painted` bật (Họa Cảnh, Dạ Họa); phong cách mặc định không đổi. So với bộ gốc trên sáu cảnh sàn: SSIM 0,955–0,974 (thay đổi gói trong vùng nhãn), ΔE00 0,47–0,66, draw call không đổi trong ±4, 0 lỗi console. Thời gian khung không so được (máy đang chạy năm phiên cùng lúc).

**Chưa làm / gợi ý cho tuyến khác:** nền trận tinh anh và boss tối làm thân quái chìm 14–16% (hướng sửa là nền, thuộc lớp nhuộm trận ở hậu kỳ); thân nhân vật cấp Hóa Thần gần như trắng xóa vì hào quang cảnh giới phủ lên (thuộc fx); ở cảnh boss bảng tên nằm sát mép trên khung và dòng cấp bị cắt.

## Quét boss theo pha, đủ 27 boss (28/11)

`pnpm --filter @dtl/perf exec tsx src/bossscan.ts --out <thư mục> --query style=dahoa [--bosses id1,id2 | all] [--runms 2200]` (`tools/perf/src/scenarios/bossscan.ts`; chạy ở cặp cổng riêng bằng `PORT=2695 CLIENT_PORT=5195` khi cổng mặc định bận): mỗi boss `/gm boss <id>`, rồi từng pha (`/gm phase n`): cho boss đuổi và áp sát đánh (sải chân theo clip, đổi clip cứng, xoay khớp lớn nhất lúc chuyển clip), rồi ép từng đòn lớn của pha (`/gm cast slam|sweep|chant|line`) và ghi đồng hồ clip đòn 35 ms một lần quanh lúc server phán định để tính khung trúng của clip lệch mốc server bao nhiêu ms; kèm tiếng phát quanh mốc (đầu dò tiếng, đo được cả khi tắt tiếng). 77 pha, 27 boss, Dạ Họa 720p.

- **Đòn lớn khớp mốc trúng của server: 88 đòn trong ±80 ms, 0 đòn lệch thật.** Năm đòn từng ra "lệch 1,3–1,8 giây" đều có chung dấu hiệu: lúc vạch báo tới, clip đòn đã chạy được hơn 1 giây. Đó là đòn trước còn đang phát: `SkinnedCharacter.playMove` cố ý bỏ qua đòn lớn kế khi đang có đòn lớn (boss thả nhiều vùng liền nhau), nên phép đo chỉ thấy clip cũ. Kịch bản nay phân loại các ca này là "bị bỏ qua" (6 ca ở lượt sau).
- **Tiếng quanh mốc trúng:** mọi đòn đo được có `impact`/`thunder` trong 10 ms. Ngoại lệ duy nhất: `boss_van_hai_kinh_vuong` pha 3 (đập, niệm chú) chỉ có tiếng `ui_error` ở +18 và +52 ms, không có tiếng nổ nào. Đó là tiếng của giao diện, không phải tiếng đòn: chiêu này chưa có tiếng riêng (việc của tuyến âm thanh).
- **Chín boss KHÔNG có clip đòn lớn nào** cho các loại đòn họ có (42 đòn không đo được): `boss_hu_anh_chu`, `boss_dinh_linh`, `boss_phu_chu`, `boss_kieu_thu`, `boss_dao_linh`, `boss_lo_linh` (không loại nào), `boss_thach_tuong` (`slam`, `line`), `boss_tu_nhan_ma_tuong` (`line`, `sweep`), `boss_tam_thu_nguc_khuyen` (`sweep`). Server vẫn thả vạch báo và đánh đúng giờ; ở client model không có clip nào căn theo mốc nổ (chưa soi ảnh từng boss để biết nó chơi clip gì lúc vùng nổ). Sửa cần khai `moves` trong `apps/client/src/game/character/monsterSkins.ts` trỏ tới clip có sẵn trong model (nếu có) hoặc dựng clip (việc của tuyến animation/asset).
- **Trượt chân của clip chạy:** sau khi chỉnh `refSpeed` (PR #862) còn lệch quá 25%: `boss_thien_khuyet_thu_linh` (-43…-49%; tăng `refSpeed` 2,5 → 3,45 không đổi số, nghi tốc độ phát chạm trần), `boss_kinh_nguyet_chan_quan` (+44%, `refSpeed` 1,3 đã chạm trần tốc độ phát 2,6 lần), `boss_tam_thu_nguc_khuyen` (+55…70%, clip đi).
- **Chuyển clip giật (xoay khớp lớn nhất lúc clip mới lên):** `boss_thu_khich_duc_chu` 6073–8635°/s (chạy → đánh, chạy ↔ đi cương thi, khớp đùi), `boss_tu_nhan_ma_tuong` 8252 (đi ↔ chạy), `boss_kinh_nguyet_chan_quan` 4527–6496 (đòn → chạy, bắp tay), `boss_kim_da_ma_hau` 3821–5731 (đi ↔ chạy), `boss_tan_hoa_kiem_co` 4512–5607 (đòn kiếm → chạy/đi). Năm boss này chuyển giữa các clip tên Mixamo/UAL (`Jog_Fwd_Loop`, `Walk_Loop`, `Sword_Attack`, `Zombie_Walk_Fwd_Loop`) hoặc `attack`/`run` thủ tục; chưa kiểm xem số lớn đến từ thời gian mờ hay từ chính clip (xem phép thử A/B bên dưới khi có).

### A/B thời gian chuyển nền (28/11): KHÔNG có tác dụng, giữ 0,22 s

`pnpm --filter @dtl/perf exec tsx src/bossscan.ts --out <thư mục> --ab 1 --bosses <id,...> [--levels 0.22,0.32,0.45]`: mỗi mức `SKIN_TUNE.baseFade` ba vòng chạy ra xa / áp sát đánh, ghi xoay khớp lớn nhất theo từng cặp chuyển clip. Thử trên ba boss có số xoay cao nhất:

| Boss | 0,22 s | 0,32 s | 0,45 s |
| --- | --- | --- | --- |
| `boss_tu_nhan_ma_tuong` (lớn nhất, °/s) | 3109 | 2769 | 1474 |
| `boss_kinh_nguyet_chan_quan` | 1480 | **5612** | 2528 |
| `boss_thu_mo_tuong` | 3023 | 3899 | 2666 |

- Không mức nào thắng đều: Kính Nguyệt xấu nhất ở mức giữa (5612), hai boss kia chỉ tốt hơn ở mức 0,45 và lẫn lộn ở mức 0,32. Cùng một cặp clip cũng nhảy rất xa giữa các mức (`attack→run` của Kính Nguyệt: trung vị 1204, 161, 2267 trên 3 mẫu mỗi mức), và số lần gặp mỗi cặp khác nhau giữa các lượt.
- Nên chưa có bằng chứng thời gian mờ là nguyên nhân: con số "xoay khớp lớn nhất lúc clip mới lên" gồm cả chuyển động thật của chính clip (đùi xoay 500–1100°/s ngay trong một nhịp chạy bình thường) và những lần nhảy lẻ (5612, 8252) có thể do thời điểm lấy mẫu xương thưa của boss ở xa, không phải do trộn clip. Phép đo này không phân biệt được hai thứ.
- **Quyết định:** giữ `baseFade` = 0,22 s (không đổi hành vi game). Muốn kết luận phải đo khác: so tư thế xương của clip cũ và clip mới ĐÚNG lúc chuyển (tư thế đầu của clip mới so với tư thế cuối của clip cũ), hoặc xem video từng cặp; làm một lượt với 3 mẫu mỗi mức là không đủ.

**Nhân vật mình (28/11, `pnpm shots daread --who hero --lv <cấp>`):** ở cấp 8 và 16 nhân vật tách nền rất tốt (tách 62–68 so với sói 43; chìm dưới 1%), viền mực mặc định đủ; nhân viền mực ×2 làm thân thành mảng đen (tách 66 → 56) nên KHÔNG đổi. Ở cấp 30 (Hóa Thần) thân trắng xóa, mất chi tiết áo: nguồn là ánh viền emissive của hào quang cảnh giới cộng vào vật liệu thân (`apps/client/src/game/fx/realmAura.ts`, `au.rimCol = RIM[stage].hex × r.k × …`, từ Nguyên Anh trở lên) — việc của tuyến fx; hướng sửa: ở Dạ Họa nhân `r.k` với ~0,5 hoặc kẹp tổng cường độ.

### Clip đòn vung quá nhanh: Kính Nguyệt, Tử Nhân Ma Tướng (28/11, chỉ đề xuất, chưa đổi asset)

Đọc trực tiếp bộ xương của GLB (`gltf-transform`, tốc độ xoay giữa hai key liền nhau = góc ÷ khoảng key, đỉnh theo từng xương), so với chuyển clip đo ở `bossscan`:

| Clip | Thời lượng | Xương | Đỉnh | Ghi chú |
| --- | --- | --- | --- | --- |
| `boss_kinh_nguyet_chan_quan` `attack` | 1,10 s | `R_Upperarm` | **3363°/s** | MỘT khoảng key duy nhất: 0,367 → 0,400 s xoay 112° trong 33 ms (key 12). Các key kề chỉ 531–702°/s |
| `boss_kinh_nguyet_chan_quan` `run` | 1,00 s | mọi xương | 56°/s | gần như đứng yên: cánh tay và chân gần như không đung đưa |
| `boss_kinh_nguyet_chan_quan` `slam` / `sweep` | 1,9 / 1,6 s | tay | 1447 / 1232°/s | không có bước nhảy đơn lẻ |
| `elite_cot_kiem_thong_linh` (model của Tử Nhân Ma Tướng) `attack` | 0,90 s | `mixamorig_rightarm` | **1700°/s** | 57° trong 33 ms (0,400 → 0,433 s); các key kề 1199–1254°/s |
| `elite_cot_kiem_thong_linh` `run` | 0,60 s | tay | 464°/s | bình thường |

**Kết luận:** giật của hai clip đòn là NẰM TRONG CLIP, đúng như A/B ở mục trước gợi ý: nhát vung chỉ có MỘT key dài 33 ms ở khung ra đòn, nên ở bất kỳ tốc độ mờ nào xương cũng phải xoay hết góc đó trong một bước. Số 6496°/s ở `attack → run` của Kính Nguyệt là đỉnh 3363°/s của clip đòn cộng bước trộn, không phải lỗi `skinned.ts`. Đây là nhát chém có chủ ý (khung trúng, hitstop) nên một phần "nhanh" là đúng chất đòn; vấn đề là nó nhảy trong một khung hình 30 Hz.

**Ba hướng, từ rẻ đến đắt (chưa làm, chờ duyệt):**
1. **Cắt thêm hai key trung gian** quanh khoảng key lớn nhất (key 12 của Kính Nguyệt, key 13 của Cốt Kiếm) bằng nội suy cầu có làm chậm đầu và nhanh cuối: nhát vung vẫn nhanh nhưng trải ra 3 khung thay vì 1, đỉnh còn khoảng 1200°/s. Chưa tìm thấy script sinh clip của hai model này trong `tools/blender/` (clip có thể nằm sẵn trong GLB do người dùng dựng), nên cần truy nguồn trước rồi `assets:build`; mốc `impact` không đổi nếu giữ nguyên key trước và sau.
2. **Phát clip đòn chậm lại** (`SkinnedCharacter` có bảng `rates` theo trạng thái nhưng `monsterSkins.ts` chưa có tham số để đặt riêng cho từng quái; phải thêm, ví dụ 0,8×): đỉnh còn 2690°/s (Kính Nguyệt) và 1360°/s (Cốt Kiếm), không cần dựng lại asset, nhưng ĐÒN KÉO DÀI 25% và phải kiểm lại cửa sổ trúng / tiếng (`hitAt` của đòn quái đang theo giờ server).
3. **Thay clip** bằng một nhát chém dựng lại có chuẩn bị, trọng lượng và thu về (đắt nhất, làm trong luồng animation quái; đáng làm nếu hai boss này là điểm nhấn).

Đề xuất của mình: hướng 1 cho Kính Nguyệt (đỉnh vượt xa mọi clip khác, tới 3363°/s), để nguyên Cốt Kiếm (1700°/s ngang các đòn lớn như `slam` 1232°/s). Clip `run` của Kính Nguyệt chỉ 56°/s là chuyện riêng: nó đứng yên khi chạy nên trượt chân +44% và không chữa được bằng `refSpeed`; cần clip chạy có đung đưa tay chân.

**Địa hình (28/11, `pnpm shots daread --at tong_mon,rung,ho,thung_lung,suoi`):** quái trên bản đồ thật tách nền ngang phòng tập (tách 31–44, chìm 4–6%; sân tông môn 64 vì sói tối trên đá lát sáng; yếu nhất là suối 31, thung lũng 34, rừng 35). Các lượt này đã gồm viền sáng quái → KHÔNG sửa mặt đất.

**Hậu kỳ: giữ màu thật cho thân quái khi tối dần ra xa tâm trận — BẬT mặc định 0,6 ở Dạ Họa** (`postParams.maskKeep` ở `apps/client/src/render/post.ts`, `FLAGS.da ? 0.6 : 0`; núm "Giữ màu thân khi nhuộm trận" ở khu Phong cách). Điểm ảnh trong mặt nạ hậu kỳ (thân nhân vật, quái, bảng tên, hiệu ứng) được giữ khỏi lớp tối dần ra xa tâm và lớp nhuộm đỏ của trận tinh anh/boss. Đo đúng (đối chứng lặp lệch ≤ ±2) mức 0 → 1: boss tách 29–30 → 34,6 (chìm 13% → 7%), tinh anh 26–28 → 32,4, bầy sói 37 → 41, sói thường 41–42 → 45; ảnh: tinh anh đỏ rõ hơn, nền vẫn tối nên không khí không đổi. (Lần thử đầu của núm này bị loại nhầm vì phép đo lệch.) A/B 8 cảnh so bộ gốc ở mức 0,6: SSIM 0,944–0,973, draw call không đổi (±0 cảnh quái), 0 lỗi console.

## V4: danh sách gỡ phần thừa, trạng thái cuối (28/11)

- Nhóm A (12 kịch bản chụp cũ lưu trữ): xong, #829.
- Nhóm D (cờ so trước/sau): xong 13/14 cờ (#831, #835, #841, #843); **cờ thứ 14 `?cloth=1` ĐÃ GỠ 28/11** (người dùng đổi quyết định từ giữ sang bỏ hẳn): xóa `thienY.ts`, `thienYBudget.test.ts`, lõi `cloth.ts` + `clothfit.ts` của gói shared + `cloth.test.ts`, công cụ bake `thienybake.ts` của asset-pipeline, kịch bản `clothcheck` (kể cả bảng shots), cờ và các chỗ gọi trong `mannequin.ts` / `v3views.ts`; lấy lại từ git trước PR gỡ. Xong 14/14 cờ.
- Nhóm E (`?chr=v1`): xong, #842; đường dựng model cũ giữ vì NPC và lùi khi asset v3 lỗi.
- Nhóm H (xóa ảnh tạm `D:/claude-tmp/dvt-*` cũ): **đợt 1 xong 13:08 ngày 28/11**: xóa 70 thư mục có MỌI tệp quá 24 giờ, giữ 126 thư mục (có tệp dưới 24 giờ) và `dvt-golden3`, `dvt-weak-low3`, `dvt-weak-med3`, `dvt-gate-all6`. Các tệp lẻ `dvt-*.png` không đụng. Ổ D giải phóng ~1 GB; ổ C vẫn sát đầy (96%, không liên quan thư mục này). Các thư mục còn lại đủ điều kiện xóa dần khi tuổi vượt 24 giờ. **Đợt 2 xong chiều 28/11**: xóa thêm 59 thư mục đủ 24 giờ (146 → 87, giữ `dvt-golden3`, `dvt-weak-low3`, `dvt-weak-med3`, `dvt-gate-all6`); lần này không dùng `du` (đo dung lượng thư mục tạm quá chậm).
- Giữ nguyên theo duyệt: `?animlab`, `?vfxlab`, nhánh phong cách, `?paintedlab`.

## Quét tinh anh và quái thường: trượt chân khi chạy (28/11)

`pnpm --filter @dtl/perf exec tsx src/bossscan.ts --out <thư mục> --query style=dahoa --spawn elite|mon|all [--bosses id1,id2]` (chế độ `--spawn` của `bossscan`: `/gm spawn`, hai vòng chạy ra xa / áp sát, đo sải chân và xoay khớp; không ép đòn lớn). 67 loại (20 tinh anh, 47 quái thường), Dạ Họa 720p. Chỉnh `refSpeed` như với boss (clip chạy nhanh hơn thân thì nhân `1 − trượt`), đo lại, CHỈ giữ chỗ đạt (trong ±25% với ≥ 60 mẫu): **16/17 đạt**.

| Quái | Chân trụ trôi trước | Sau | Kết quả |
| --- | --- | --- | --- |
| `elite_liet_cot_bao` | +53% | +32% | trả về cũ (còn trên 25%) |
| `elite_ho_mach_khoi_tuong` | -33% | +1% | giữ |
| `elite_hoi_giac_cu_thu` | -57% | -9% | giữ |
| `elite_kd_huyet_giac_ma_tuong` | -56% | -6% | giữ |
| `mon_khai_mach_khoi_loi` | -37% | -9% | giữ |
| `mon_mach_thuong_ho_ve` | -34% | -2% | giữ |
| `mon_kinh_linh` | -36% | -3% | giữ |
| `mon_tt_cot_ve` | -36% | +1% | giữ |
| `mon_tt_thach_tuong` | -50% | +2% | giữ |
| `mon_tt_chien_ma` | -35% | -4% | giữ |
| `mon_thach_tuong_vo_si` | -35% | +7% | giữ |
| `mon_cot_ve_kiem_thu` | -35% | -2% | giữ |
| `mon_co_thanh_chien_ma` | -44% | +1% | giữ |
| `mon_liet_hoa_ma_nguu` | +28% | +18% | giữ |
| `mon_tan_chung` | -70% | -3% | giữ |
| `mon_giac_kiem_trong_binh` | -62% | +0% | giữ |
| `mon_kd_trien_bo_cham_ba` | -67% | +3% | giữ |

Giá trị `refSpeed` nằm ở `apps/client/src/game/character/eliteSkins.ts` (tinh anh Vân Lam, Đoạn Mạch, Vân Hải…) và `apps/client/src/game/character/monsterSkins.ts` (quái thường, tinh anh dùng model Mixamo).

- **Chưa chữa:** `elite_liet_cot_bao` (+53%, thử 4,7 → 3,43 xuống +32% rồi trả về): clip chạy phát quá chậm so với thân; cần thử mức thấp hơn (nội suy cho ~3,0, chưa đo) hoặc dựng clip. `elite_cu_nham_vien` (+26%) quá sát ngưỡng nên để nguyên.
- **Chưa đo được (29 loại):** năm tinh anh (`elite_anh_hac_vuong`, `elite_hu_anh_nhan`, `elite_sa_tuong`, `elite_may_lang_vuong`, `elite_lo_thach_tuong`) và nhiều quái nhỏ không có cổng soi model (model khối hoặc dựng thủ tục chưa có xương soi được) hoặc không đủ mẫu chạy đuổi (đứng yên, bay, chui đất như `elite_xich_sa_ngo_cong`, `elite_van_hac_vuong`). Việc kế: dựng cổng soi cho model khối, hoặc đo bằng cách khác.
- **Xoay khớp lúc chuyển clip** (cao nhất: `mon_tam_ma` 9347°/s `Sword_Regular_A→Sword_Idle`, `mon_thach_vien` 8809 `attack→run`, `mon_tt_cot_ve` 8389 `attack→run`, `mon_tan_chung` 6892, `mon_khai_mach_khoi_loi` 5705, `mon_giac_kiem_trong_binh` 5165): chưa xử lý. Theo kết luận A/B ở mục trên, phép đo này lẫn chuyển động thật của clip đòn nên không dùng để chỉnh thời gian mờ; cần đo khác (so tư thế xương cũ và mới đúng lúc chuyển).

## Đòn lớn của chín boss chưa có clip (28/11)

Soát theo mục "Quét boss theo pha, đủ 27 boss": chín boss không khai `moves`. Hóa ra hai nhóm khác nhau:

- **Hai boss có GLB:** `boss_tu_nhan_ma_tuong` (model Cốt Kiếm Thông Linh) có sẵn clip `slam` 1,9 s và `sweep` 1,6 s cùng thời lượng bộ clip người của Kính Nguyệt → khai `moves: BIPED_MOVES` (`apps/client/src/game/character/monsterSkins.ts`). `boss_tam_thu_nguc_khuyen` chỉ có `slam` (1,8 s), không có `sweep` → đòn quét dùng lại clip `slam`, cùng mốc chạm 1,0 s.
- **Bảy boss Cửu Kiều là model khối thủ tục `ape`, không có GLB và không có clip nào:** `boss_hu_anh_chu`, `boss_dinh_linh`, `boss_phu_chu`, `boss_kieu_thu`, `boss_dao_linh`, `boss_lo_linh`, `boss_thach_tuong`. Khai `moves` không áp dụng được. Thay vào đó `MonsterModel.bossMove` (`apps/client/src/game/core/models.ts`, mới) hẹn cú đập thủ tục có sẵn (`attack()`: 0,4 s, đỉnh ở 0,2 s) sao cho ĐỈNH rơi đúng lúc vùng nổ: gọi ở `delay − 0,2` s. Không tạo hay tải asset nào. Hai vùng liên tiếp giữ lần hẹn sớm nhất. Quạt, chữ nhật, tròn dùng chung một động tác. Cũng áp cho mọi boss/quái dùng model khối khác (trước đây đứng yên lúc vùng nổ).

**Đo lại** bằng `bossscan` (model khối: góc tay trước của xương 1; model GLB: đồng hồ clip), 25 pha:

- **41 đòn khớp mốc server trong ±80 ms, hầu hết trong ±25 ms** (model khối −19…+21 ms; Tử Nhân Ma Tướng −1/+15 ms; Tam Thủ Ngục Khuyển −43…+11 ms). Test đơn vị (`apps/client/src/game/core/models.block.test.ts`): đỉnh đập lệch dưới 50 ms ở báo trước 0,9 / 1,5 / 1,7 / 2,0 s.
- **4 đòn "lệch"** đều ở model khối: `boss_hu_anh_chu` pha 1 (slam −734, line −465 ms), `boss_thach_tuong` pha 0 (line −673), `boss_lo_linh` pha 1 (line +245). Nghi nhiễu: cửa sổ đo cũng bắt cú đập của đòn đánh thường (`attack()`) của chính boss, vốn dùng cùng động tác; kịch bản chưa phân biệt được hai cú đập. Các đòn khác của chính bốn boss này (kể cả cùng pha) khớp trong ±20 ms.
- **7 đòn không đo được:** ba lần boss không ra chiêu `line` trong 9 giây (`hu_anh_chu`, `phu_chu`, `dao_linh` pha 0), bốn lần đòn lớn trước còn đang phát nên đòn mới bị bỏ qua (cố ý, `playMove`).
- **Giới hạn:** cú đập thủ tục là một động tác chung (tay vung xuống, thân chúi); chưa có phần gồng báo trước dài như clip đòn lớn của model có xương, nên "đúng mốc" nhưng chưa "đẹp". Chưa soi ảnh từng boss khi đập.

**Bảng tên sát mép trên khung nhìn (28/11, sửa cho MỌI phong cách):** quái đứng sát mép trên màn hình (boss ở cảnh `boss`, hàng sói xa ở `bay_dong`) bị cắt mất dòng cấp ("tầng 29") vì nhãn là vật thể 3D nằm trên đầu quái. `apps/client/src/game/entities/labelBatch.ts`: đỉnh vẽ chặn MÉP TRÊN của nhãn không vượt `1 − TOP_MARGIN` (0,012 của nửa màn hình) bằng cách dịch nhãn xuống đúng phần thừa trong không gian clip (không đổi cỡ, độ sâu hay draw call); quái ở giữa màn hình không bị ảnh hưởng. Thanh máu trên đầu (`headBars.ts`) không đổi: nó nằm sát thân, ít bị cắt hơn; nếu sau này thấy cắt thì áp cùng công thức. A/B với bộ gốc 4 cảnh (Dạ Họa): SSIM 0,949–0,970, draw call ±4, 0 lỗi console; soi ảnh: dòng cấp và tên boss hiện đủ.


### 29 loại chưa đo được: không còn gì để chỉnh bằng `refSpeed` (28/11)

Số "94 − 67" ở lượt giao việc đã khớp: 94 loại quái = 27 boss (quét ở mục trên) + 67 tinh anh và quái thường (quét ở mục này). 29 trong 67 loại không đo được trượt chân khi chạy; soát từng con:

- **21 model khối thủ tục, không có xương nên không có `refSpeed`** (nhịp chân là mã trong `MonsterModel.update`: `phase += dt·(5 + tốc độ·1,5)`): `elite_anh_hac_vuong`, `elite_hu_anh_nhan`, `elite_sa_tuong`, `elite_may_lang_vuong`, `elite_lo_thach_tuong`, `mon_tam_ma`, `mon_anh_hac`, `mon_bong_re`, `mon_hu_anh_ve`, `mon_quy_ho`, `mon_sa_no`, `mon_dong_giap_khoi`, `mon_kim_van_thu`, `mon_hoa_dieu`, `mon_lo_thach_ve`, `mon_may_lang`, `mon_bia_linh`, `mon_may_ho`, `mon_lo_xa`, `mon_thien_lo_su`, `mon_lo_anh`. Chỉnh nhịp chân của chúng là sửa hằng số chung của model khối, không phải việc theo từng quái.
- **7 con có xương nhưng `legs: 'none'`** (rắn, chim bay, bóng không chân, không có bàn chân để đo chân trụ): `elite_xich_sa_ngo_cong`, `elite_van_hac_vuong`, `mon_ngo_cong_au`, `mon_van_hac`, `mon_bich_ngoc_kim_thien`, `mon_kim_da_bong`, `mon_kd_bong_mac_ca`.
- **1 con đứng yên:** `mon_kinh_anh_gia` (bóng giả của Kính Nguyệt, tốc độ 0,1, không chạy; dùng chung `refSpeed` 1,3 đã chạm trần tốc độ phát của Kính Nguyệt).

Kết luận: `refSpeed` của 67 loại đã chỉnh hết chỗ đo được và chỉnh được (16/17 đạt, #878); phần còn lại không có tham số này.

**Vạch báo đòn quái trên nền Dạ Họa (28/11, `pnpm shots zonecheck --query style=dahoa --mons <id,...> --tries 1 [--set maskkeep=1]`):** `zonecheck` thêm ba cột về độ NỔI của vạch báo — `Nổi` (chênh sáng TB của điểm vạch so với nền không VFX), `Ấm` (% điểm vạch còn đỏ/cam, đúng HPL2), `Mờ` (% ô vùng thật gần như không thấy) — và `--set khóa=giá trị` để A/B một núm khu Phong cách. Đo ở Kim Dạ Ma Hậu, Hàn Giao, Địa Mạch Long, Thiên Khuyết Thủ Linh, Huyết Nha Lang: **núm "giữ màu thân" (`maskKeep`) cũng cứu vạch báo**, vì vạch nằm trong mặt nạ hậu kỳ. Mức 0 → 0,6: Kim Dạ slam mờ 83% → 13–30%, phủ 33% → 89–99%; Kim Dạ chant mờ 68% → 13–16%; Hàn Giao chant phủ 54% → 94%. Mức 0,6 → 1 (đối chứng lặp mức 0,6 lệch ±3, riêng một ca ±17): mờ giảm thêm 3–11 điểm ở 6/7 chiêu (Hàn Giao slam 29 → 21, chant 17 → 8; Thiên Khuyết slam 27 → 16), phủ 97–100%, độ ấm đỏ/cam giữ nguyên → **mặc định nâng lên 1 ở Dạ Họa** (`apps/client/src/render/post.ts`). A/B 8 cảnh so bộ gốc: SSIM 0,942–0,968, draw call ±3, 0 lỗi console. **Chưa giải quyết được:** Địa Mạch Long slam (vòng r 6) phủ chỉ ~41%, mờ ~62%, không đổi theo núm nào → vạch bị THÂN boss che (boss lớn đứng giữa vòng), không phải do hậu kỳ; hướng sửa nếu cần là nâng vạch lên trước thân hoặc đổi dữ liệu fx (việc của tuyến fx, chưa đề xuất sửa).


## Đo lại ngân sách hiệu năng Dạ Họa sau các thay đổi trong ngày (28/11, chiều)

`roomperf` (cùng điều kiện lần đo đầu: Dạ Họa 720p, WebGPU preset Cao, Vite dev, máy dev có GPU rời, một lượt) sau #863, #866, #876, #893, #897, #881 và các commit khác từ sáng. `roomperf` nay có `--maps van_lam,doan_mach` để đo cảnh bản đồ thật trong phiên riêng (không vào phòng tập). Cột là cũ → mới.

| Cảnh | Draw call | Tam giác (nghìn) | CPU ms (tb) | Texture MB |
| --- | --- | --- | --- | --- |
| `soi_thuong` | 40 → 45 | 266 → 256 | 1,76 → 3,27 (p95 5,90) | 278 → 313,3 |
| `soi_vo_the` | 40 → 40 | 268 → 266 | 1,73 → 2,37 (p95 3,00) | 278 → 317,7 |
| `soi_yeu_diem` | 46 → 46 | 270 → 269 | 1,76 → 2,45 (p95 3,00) | 288,7 → 328,3 |
| `tinh_anh` | 40 → 40 | 273 → 273 | 1,74 → 2,18 (p95 2,70) | 293,5 → 333,2 |
| `bay_dong` | 59 → 59 | 354 → 354 | 1,90 → 2,54 (p95 3,10) | 293,5 → 333,2 |
| `boss` | 49 → 49 | 290 → 289 | 1,76 → 2,59 (p95 3,40) | 322 → 361,7 |
| `nhan_vat_can` | 33 → 33 | 219 → 219 | 1,55 → 2,17 (p95 2,90) | 322 → 361,7 |
| `can_bat_dong_kim_than` | 34 → 34 | 217 → 218 | 1,53 → 2,17 (p95 2,80) | 322 → 361,7 |
| `can_thanh_moc_dan_kinh` | 33 → 33 | 217 → 215 | 1,45 → 2,38 (p95 3,00) | 322 → 361,7 |
| `can_dan_hon_kinh` | 33 → 33 | 218 → 218 | 1,50 → 2,39 (p95 3,00) | 322 → 361,7 |
| `can_liet_nhan_dao_kinh` | 28 → 28 | 215 → 219 | 1,75 → 2,51 (p95 3,30) | 322 → 361,7 |
| `can_co_than_quyet` | 29 → 29 | 214 → 214 | 1,79 → 2,59 (p95 3,40) | 322 → 361,7 |
| `can_duong_co_kinh` | 29 → 29 | 218 → 218 | 1,49 → 2,08 (p95 2,60) | 322 → 361,7 |
| `can_cuu_tieu_loi_kinh` | 29 → 29 | 218 → 219 | 1,43 → 1,99 (p95 2,50) | 322 → 361,7 |
| `can_cam_che_kinh` | 29 → 29 | 216 → 216 | 1,50 → 1,91 (p95 2,50) | 322 → 361,7 |
| `dao_cu` | 51 → 51 | 285 → 285 | 1,74 → 2,31 (p95 2,90) | 327,5 → 367,2 |
| `anh_sang` | 39 → 39 | 268 → 268 | 1,60 → 2,31 (p95 3,00) | 334,2 → 373,9 |
| `kiem_chem_quet` | 66 → 70 | 297 → 297 | 2,29 → 2,97 (p95 4,00) | 334,2 → 373,9 |
| `kiem_ap_sat` | 66 → 78 | 377 → 371 | 2,02 → 2,69 (p95 3,70) | 334,2 → 373,9 |
| `kiem_chieu_1` | 54 → 59 | 283 → 293 | 1,96 → 3,02 (p95 4,00) | 334,2 → 373,9 |
| `kiem_chieu_2` | 47 → 47 | 281 → 285 | 1,88 → 2,40 (p95 2,90) | 334,2 → 373,9 |
| `kiem_chieu_3` | 60 → 58 | 294 → 295 | 2,03 → 2,42 (p95 3,10) | 334,2 → 373,9 |
| `kiem_chieu_4` | 48 → 47 | 281 → 281 | 1,90 → 2,42 (p95 3,10) | 334,2 → 373,9 |
| `crowd_8_dung` | 49 → 53 | 560 → 656 | 1,93 → 2,77 (p95 3,60) | 310,4 → 319,4 |
| `crowd_8_danh` | 101 → 103 | 752 → 765 | 3,12 → 3,86 (p95 5,20) | 322,7 → 331,7 |

**Bản đồ thật** (phiên riêng, đứng ở chỗ vào level, đo 6 giây):

| Cảnh | Draw call | Tam giác | CPU ms (tb / p95) | GPU ms | Texture MB | fps | Ngân sách |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `map_van_lam` (Lạc Kiếm Tông, lượt 2) | 171 | 1841 nghìn | 3,81 / 5,80 | 1,16 | 355 | 93 | đạt (tam giác 92% trần 2 triệu) |
| `map_van_lam` (lượt 1) | 159 | 1705 nghìn | 8,12 / 17,40 | 1,23 | 324 | 28 | **VƯỢT CPU, nhất thời** (xem dưới) |
| `map_doan_mach` | 70 | 701 nghìn | 3,98 / 5,50 | 0,63 | 289 | 89 | đạt |

**Kết luận: cả 25 cảnh phòng tập đạt.** Lớn nhất: 103 draw call (34% trần), 765 nghìn tam giác (38%), CPU trung bình 3,86 ms và p95 5,9 ms (cảnh đông đang đánh), texture đỉnh 374 MB (73% của 512 MB). Draw call và tam giác gần như đứng yên so với bảng cũ. Hạng mục tăng trên 10% và nguyên nhân:

- **Texture đỉnh 334 → 374 MB (+12%): do thời điểm tầng texture cao, không phải hồi quy.** Bộ tải nền (`game/hires`) nâng mảng mặt đất từ 1024² / 512² lên 1280² / 768² (53,4 → 90,7 MB, +37 MB) sau khoảng 8 giây nếu máy đủ rảnh. Lượt này nâng kịp, lượt cũ thì không. Chứng cứ: lượt lặp ba cảnh tĩnh không bị nâng cho đúng 278 MB như bảng cũ; cảnh đông (vào lại phòng, mảng về gốc) chỉ +3% (319 so với 310 MB). Phần thật sự tăng là atlas sprite Kiếm: nay là 2048×3072 (`vfx_sprites_kiem.817313d1ea`, 32 MB) thay cho 2048² (21,3 MB), +10,7 MB, nghi từ các commit thí điểm flipbook Kiếm Khí Trảm của -300 (đổi `vfx_sprites_kiem` trong `apps/client/src/render/vfx/art.ts`; chưa kiểm từng commit).
- **`kiem_ap_sat` draw call 66 → 78 (+18%), `soi_thuong` 40 → 45 (+12%):** cảnh đang đánh có hiệu ứng đổi theo thời điểm lấy mẫu; chưa quy về một thay đổi cụ thể và chưa lặp riêng hai cảnh này để biết độ dao động tự nhiên.
- **`crowd_8_dung` tam giác 560 → 656 nghìn (+17%):** vị trí và tư thế của 8 bot khác nhau giữa các lượt (thêm quái/đạo cụ nằm trong tầm nhìn); `crowd_8_danh` chỉ +2%.
- **CPU khung +19% đến +86% ở mọi cảnh (kể cả cảnh tĩnh có draw call và tam giác không đổi): CHƯA quy được nguyên nhân.** Lượt lặp (ba cảnh tĩnh) cho cùng chiều: 2,50 / 2,12 / 3,22 ms so với 1,73 / 1,55 / 1,90 ms cũ, trong khi GPU lại thấp hơn (0,9 so với 1,4 ms) và máy đang tải CPU 54–63% do worker khác. Các PR được nêu chỉ đổi giá trị uniform, vật liệu và shader (viền sáng tách nền, `maskKeep`, giữ màu thân, hào quang), không thêm việc JS mỗi khung; `bossMove` của #881 chỉ chạy lúc vùng nổ. CPU `Game.frame()` đo bằng đồng hồ trang nên nhạy với việc máy bận. Mọi giá trị vẫn dưới 8 ms với dư địa lớn. Muốn kết luận phải đo lại khi máy rảnh hoặc A/B từng PR.
- **`map_van_lam` lượt 1 (CPU 8,12 ms, 28 fps) là nhất thời:** trùng lúc tầng texture cao đang nạp và máy bận; đo lại riêng cho 3,81 ms / 93 fps. Nhưng **tam giác 1,7–1,84 triệu là 85–92% trần 2 triệu**, sát hơn mọi cảnh phòng tập (cùng bậc với `trencao` 1,76 triệu của PERF ngày 20/11, dù khác góc máy và độ phân giải): bản đồ thật, không phải phòng tập, mới là nơi chạm trần.


### CPU khung theo từng hệ và Vân Lam gần trần tam giác (28/11, chiều)

`roomperf` thêm `--parts 1` (CPU trung bình từng hệ trong `Game.frame()`, cùng danh sách hệ với `iso.ts`: địa hình, thực thể, vfx, môi trường, ma trận cảnh, render, hậu kỳ, giao diện; `khac` = phần còn lại) và `--break 1` (với `--maps`: phân rã tam giác của khung hiện tại theo nhóm đối tượng, rồi tắt đổ bóng của mọi đèn để tách lượt vẽ bóng).

**CPU khung, đo khi máy rảnh** (tải CPU máy 24%, trước đó đợi tới khi dưới 30% ba lần liên tiếp): trung bình 25 cảnh phòng tập **2,2 ms so với 1,8 ms cũ (+22%)**, thấp hơn nhiều so với +19–86% của lượt đo lúc máy tải 54–63%: phần lớn mức tăng đó là do máy bận. Theo hệ (trung bình 25 cảnh): `render` 1,33 ms (60%), `ents` 0,38, `khac` 0,24, `matrix` 0,15, `vfx` 0,06, địa hình, môi trường, hậu kỳ, giao diện, offscreen đều dưới 0,02. Chưa soi riêng cảnh đông đang đánh. Chưa có hệ nào là điểm nóng: CPU chủ yếu là chi phí ra lệnh vẽ ở `render` (tỉ lệ với số draw call 30–100).
- **Giới hạn:** bảng cũ không có số theo hệ nên +22% còn lại chưa quy được về một hệ cụ thể; có thể do thêm lệnh vẽ ở các lượt hậu kỳ mới (viền sáng tách nền, `maskKeep`) nhưng chưa chứng minh. Cách chắc chắn là A/B từng commit: dựng bản cũ ở thư mục riêng và đo cùng `--parts 1`, mình chưa làm vì cần thêm một bản cài đặt.
- Lượt đo `van_lam` có hai lần ra CPU 8–13 ms ở 25–28 fps đều rơi vào lúc máy bận hoặc tầng texture cao đang nạp; lúc rảnh 3,8–4,2 ms ở 74–93 fps. Số CPU của bản đồ thật rất nhạy với tải máy, đừng dùng một lượt.

**Vân Lam (Lạc Kiếm Tông) tam giác 1,75–1,84 triệu = 88–92% trần 2 triệu.** Tách theo `--break 1`:
- Renderer báo **1 750 nghìn**; tắt đổ bóng (1 đèn có bóng) còn **1 405 nghìn**: **lượt vẽ bóng chiếm 346 nghìn (20%)**. Trong 1 405 nghìn còn lại, danh sách lưới đang hiện trong khung chỉ cộng được 763 nghìn; phần chênh (~640 nghìn) là các lượt vẽ phụ khác (hậu kỳ có mặt nạ, viền mực nhân vật…) hoặc lưới ngoài khung nhưng chưa bị cắt; **chưa tách được** (cần đếm theo lượt vẽ trong renderer).
- Thành phần của 763 nghìn nhìn thấy: kiến trúc `arch_lac_kiem_tong` 272 nghìn (36%, lớn nhất: `lac_kiem_tong_7` 91 nghìn, `lac_kiem_tong` 77 nghìn, `_4` 36 nghìn, `_8` 32 nghìn, `_5` 20 nghìn); prop khác (đá rêu, kiếm gãy, tre, đỉnh lư…) 103 nghìn (13,5%); **đèn đá `prop_den_da` + `prop_tc_den_da` 79 nghìn (10,4%)**; tám lưới không tên (địa hình/nền) 74 nghìn (9,7%); vườn tre và hoa 68 nghìn (9%); nhân vật 60 nghìn (7,9%); rừng thẻ 14 nghìn (1,8%).
- **Đề xuất giữ dưới 80% (1,6 triệu) mà không đổi asset** (cần bớt ~240 nghìn): (1) **cắt đổ bóng theo khoảng cách và theo cỡ**: đèn đá, vườn tre, hoa là lưới nhỏ nhiều bản, nhiều khả năng bóng của chúng đóng góp ít so với số tam giác phải vẽ lại (chưa đo riêng); thử bỏ chúng khỏi lượt vẽ bóng (hoặc chỉ giữ trong 25 m quanh người) và đo lại phần 346 nghìn của lượt bóng; (2) **dùng LOD thấp hơn trong lượt bóng** cho kiến trúc (nếu lượt bóng đang dùng cùng lưới LOD0 với lượt màn hình; chưa kiểm trong mã); (3) **LOD đèn đá theo khoảng cách** (56 nghìn chỉ cho ba lưới đèn gần); (4) nếu vẫn thiếu: giảm bán kính bóng của đèn có bóng duy nhất. Đây là đề xuất, chưa đo từng bước và chưa làm: mỗi bước phải đo lại `--break 1` và so ảnh để chắc không mất bóng ở chỗ nhìn thấy.


### Vân Lam xuống dưới 80% trần tam giác (28/11, chiều muộn, không đổi asset)

`roomperf` thêm `--spots tong_mon,cong` (đo thêm ở điểm trong `places.json`), `--snap 1` (ảnh từng điểm) và trong `--break 1`: số tam giác lượt bóng tính theo lưới `castShadow` trong hộp bóng, và lượt vẽ THẬT theo từng vật (bọc `renderer.info.update`). Nên chạy kèm `--query "style=dahoa&shadowhz=0"` để bóng vẽ mọi khung (số tam giác ổn định). Phát hiện: lưới `frustumCulled=false` (kiến trúc tông môn 270 nghìn tam giác, vài lưới 20–90 nghìn trải cả tông môn) bị vẽ đủ ở cả lượt cảnh và lượt bóng; cỏ Họa Cảnh (`env-grass-painted`) tốn ~350 nghìn tam giác mỗi khung (chưa động tới, đề xuất cho tuyến Họa Cảnh).

| Điểm đo (Dạ Họa 720p) | Trước | + bóng trúc | + chia ô kiến trúc | + LOD đèn đá |
| --- | --- | --- | --- | --- |
| Vân Lam, sân tông môn (tam giác) | 1842k | 1806k | 1466k | **1453k (73%)** |
| Vân Lam, điểm `cong` | 2139k (**vượt trần**) | 2103k | 1559k | **1558k (78%)** |
| Lượt bóng (sân / cổng) | 358k / 352k | 322k / 316k | 163k / 43k | giữ |
| Draw call (sân / cổng) | 171 / 220 | 170 / 219 | 220 / 205 | 222 / 206 |
| Đoạn Mạch (đối chứng) | 701k, 70 draw | | | 692k, 71 draw |

- **Bóng thân trúc vườn** tắt (`lacKiemGarden.ts`): -36 nghìn lượt bóng.
- **Chia lưới `arch_sect` theo ô 32 m lúc nạp** (`apps/client/src/game/world/meshCells.ts`, `apps/client/src/game/engine/levelLoad.ts`): mỗi tam giác sang lưới của ô chứa trọng tâm, ô < 600 tam giác gộp vào ô lớn gần nhất; lưới con bật cắt khung nhìn nên lượt cảnh và lượt bóng bỏ phần ngoài khung. Cái giá: draw call +50 (170 → 220, vẫn dưới 300).
- **Đèn đá `prop_den_da`/`prop_tc_den_da` chuyển sang `dense`** (LOD và cắt khung theo từng bản, trước là theo tâm ô 128 m): -13 nghìn; nhỏ vì phần đáng kể của bước này nằm ở kiến trúc.
- A/B ảnh (3 điểm, so bản gốc): sai khác trung bình ≤ 0,9/255, điểm lệch > 20 chỉ 0,6–0,9% (cỏ và dither). CPU khung dao động 4,4–8,9 ms theo tải máy (máy dùng chung), không rút ra hồi quy; draw call là phần tăng thật.
- Còn lại nếu cần thêm dư địa: cỏ Họa Cảnh (~350 nghìn/khung, vòng `wide` rộng hơn khung camera chéo), đưa instancing lớn của `lacKiemSky` (kiếm đài 84 nghìn, sky-props 84 nghìn) và `glb-prop_tc_da_reu` (45 nghìn) vào ô cắt khung.

## Sprite → code (procSprites, 28/11)

**KẾT LUẬN (người dùng chốt 28/11 22:33): DỪNG hướng sprite → code.** Giữ hạ tầng (`PROC_TILES`, `PROC_TRIAL`, `?procfx=0|trial`) và hai ô đã đạt (`kiem_flash`, `dao_flash`); không thử thêm ô nào. Lý do: sau ~13 ô thử chỉ 2 đạt, số cổng không phân biệt được nét vẽ, atlas chưa nhỏ đi.

Thay ô sprite vẽ tay bằng shader TSL giải tích (`apps/client/src/render/vfx/procSprites.ts`). Ô thủ tục trả (độ sáng, độ sáng, độ sáng, alpha) như một ô vẽ tay, cắm vào `spriteNodesFor(group, tile)` (`render/vfx/stylized.ts`) nên bảng màu theo `spriteStyle`, độ tan, seed và JSON fx giữ nguyên. Mỗi ô trong `PROC_TILES` có một loại vật liệu `proc_<tên ô>` (`render/materials/vfx.ts`, nạp trước ở `game/fx/vfx.ts`); `fxTimeline.mesh()` chọn loại này khi tên ô có trong bảng. **Cờ `?procfx=0` tắt ô thủ tục và trả về sprite (so A/B); mặc định BẬT cho các ô đã qua cổng** (có mặt trong `PROC_TILES`; `art.ts` và JSON fx không đổi).

Quy trình chấm mỗi ô (chỉ thay khi đạt): ảnh sprite cạnh code ở 3 mốc thời gian; cổng VFX của mọi chiêu dùng ô (`pnpm shots dienvo --query "style=dahoa&procfx=0|1&mute=1" --fx <id> --gate 1 --floor light --repeat 3`, so trung vị che/nổi); `--fxperf 1 --repeat 3` (khung không tăng quá 0,1 ms mỗi chiêu); tự nhìn ảnh, ghi lý do.

**Nhóm `chung`, ô L (6 ô):**
- `chung_hexweb` (`fx_st_ward`, `fx_st_yin`; hàm `hexDome`): cỡ đo từ atlas (bbox bán kính 0,42 ô; lưới ~6 ô ngang, nét 10–12 px/512). Lượt cuối, trung vị 3 lượt: ward che 24% → 15%, nổi 21% → 20%; yin che 14% → 17%, nổi 16% → 16%; khung TB 9,60 → 9,56 ms (ward), 9,62 → 9,48 ms (yin); draw call như nhau, 0 lỗi console. Bài học: che tỷ lệ độ dày nét, và `fx_st_yin` dùng quad scale 1,8 nên nhạy hơn `fx_st_ward` (1,2); lớp nền alpha trong mái vòm không phải nguyên nhân. **Chưa đạt** (yin che +3 điểm; nét code mảnh, nhẹ hơn bản vẽ, thiếu nút sáng và độ đậm tay vẽ) → giữ sprite, `hexDome` không có trong `PROC_TILES` (còn trong mã để làm tiếp).
- `chung_pool` (`fx_st_real`; hàm `inkPool`, không có trong `PROC_TILES`): bản code chỉ có các vòng trắng trơn, mất gợn sóng xanh mực trên nền tối của bản vẽ → loại, giữ sprite.
- `chung_stab`, `chung_hexring`: không chiêu nào dùng; chỉ bị gỡ khi dọn atlas cả nhóm.
- `chung_dodge` (`fx_evade`, bóng người mờ vệt), `chung_spear` (`fx_hit_stab`): tranh mực vẽ tay, chưa làm (khó đạt ngang bằng code; thử sau cùng, ô nào không đạt giữ sprite).

**Ô hình học các nhóm kiếm/đao (28/11, ĐÃ thay, mặc định bật):**
- `kiem_flash` (10 chiêu) và `dao_flash` (10 chiêu): sao chớp gai thon (hàm `starTile`: lõi sáng, gai 4 hướng trục + 4 hướng chéo, quầng nhẹ). Cổng lặp 2 lần, trung vị: che chênh −2…+3 điểm (kiếm), −1…+2 (đao); nổi chênh ≤ 1; chiêu hỏng cổng (`skl_thien_kiem_hoa_hinh` phủ màn hình; `skl_doan_thien_dao`, `skl_tram_son_dao`) hỏng y hệt ở bản sprite nên không do code. `--fxperf --repeat 3` (4 chiêu, 120 Hz): draw đỉnh bằng hoặc −1, khung TB 8,33 → 8,33–8,34 ms, 0 lỗi console. Ảnh ba mốc giống bản vẽ; sao đao sắc và sáng hơn một chút.
- **Loại, giữ sprite:** `dao_streaks`, `dao_cutline` (code ra viên nhộng mềm và to, mất vệt thon lông vũ), `dao_shadow` (làm `skl_bao_nhan` che thân 40% → 48%, cổng HỎNG). Ô tranh mực vẽ tay (`chung_dodge`, `chung_spear`...) mặc định giữ sprite.
- Bài học chấm: gom nhiều ô vào một lượt, nhường khóa trình duyệt giữa lô (nghỉ ~60 s), dọn khóa mồ côi khi job nền bị dừng ở giới hạn thời gian.

**Nhóm quái `hai`, `tinh`, `dong`, `kieu` (28/11 tối, KHÔNG ô nào thay):** xem ảnh 17 ô ứng viên: phần lớn là tranh vẽ (vòng bọt nước, mặt trăng, mây, chùm tinh thể, sét tím) → giữ sprite. Thử bốn ô hình học nhất qua bảng thử: `dong_bell`, `kieu_bell` (vòng đồng tâm), `nguyet_beam` (tia ngang), `nguyet_slash` (lưỡi liềm). Cổng lặp 2 lần trên 7 fx quái: che chênh ≤ 1 điểm, nổi chênh ≤ 1 so với sprite, 0 lỗi console — nhưng ẢNH kém bản vẽ ở cả bốn (vòng code trắng xám mảnh, mất quầng vàng và tia tỏa; tia và lưỡi liềm ra vạch trắng cứng, mất chùm vệt lông vũ và đốm sáng) → giữ sprite, mã bốn ô đã gỡ. **Kết luận sau ~13 ô thử: số cổng (che/nổi) không phân biệt được nét vẽ; chỉ ô thuần hình học không có nét bút (sao chớp) mới đạt.** Ô L còn lại trong báo cáo gốc đa số có nét bút/khói vẽ tay, nên hướng này gần hết dư địa; atlas cũng chưa nhỏ đi vì chỉ đóng lại được khi cả nhóm đạt.
- Công cụ còn lại: `PROC_TRIAL` + `?procfx=trial` (ô đang chấm không đổi hình ở bản làm việc dùng chung); phòng thử phát được timeline quái/boss (`labFx` tra thêm `MON_FX`), nên `pnpm shots dienvo --fx mon_boom_* --gate 1` chấm được fx quái. Lượt chấm đầu cho thấy `mon_boom_circle__boss_dinh_linh__slam` (che 75%), `boss_kieu_thu__slam` (55%), `elite_liet_cot_bao__leap` (61%) HỎNG cổng vì che thân ở chính bản sprite (việc của tuyến fx).
- **Đã sửa ba fx đó (28/11 tối, chỉ sửa JSON `mon_boom_circle__*`; vạch báo đỏ/cam ở `mon_warn__*` không đổi), cổng lặp 3 lần:** Đỉnh Linh slam 75% → 39%, Kiều Thủ slam 55% → 27%, Liệt Cốt Báo leap 61% → 29%; nổi 16–18%; `--fxperf` khung TB 8,33 ms bằng nền, draw đỉnh +7/+7/+11. Cách sửa: lớp nằm phẳng hạ sát đất (0,06–0,1 m, thân nạn nhân che lại chúng); sprite dựng đứng ở giữa vùng nâng lên trên đầu, rút ngắn, hoặc thu về vành vùng. **Hai bẫy khi chỉnh fx quái:** (1) `scale` của sprite là NỬA cạnh (vết nứt `scale` 4 phủ vòng đường kính 8 m), nên "scale 2" vẫn rộng 4 m; (2) `offset` z ÂM là phía trước nạn nhân (về phía người ra chiêu / camera trong phòng thử) nên sprite đứng ở đó chắn thân; đặt z dương. Khi không rõ lớp nào che: `--layersoff <chỉ số>` tắt từng nhóm lớp rồi đọc số che. Lưu ý: ba file này sinh từ `tools/vfx/gen-fx-a6.py` / `gen-fx-mon.py`; bộ sinh CHƯA được cập nhật, chạy lại sẽ ghi đè.

## Quét cổng VFX toàn bộ fx quái và boss (28–29/11)

`pnpm shots dienvo --query "style=dahoa&mute=1" --fx <≤25 id> --gate 1 --floor light`, 9 lô 25 fx (mỗi lô ~8 phút, nhả khóa trình duyệt và nghỉ 60 s giữa lô), một lượt mỗi fx; 224 timeline `mon_*`. Ngưỡng cổng: che thân ≤ 45%, nổi ≥ 13%.

| Loại | Tổng | Đạt | Hỏng |
| --- | --- | --- | --- |
| `mon_boom_circle` | 43 | 23 | 17 che thân, 3 chìm vào nền |
| `mon_boom_cone` | 23 | 23 | 0 |
| `mon_boom_line` | 38 | 38 | 0 |
| `mon_warn` (vạch tròn) | 44 | 23 | 21 che thân |
| `mon_warn_cone` | 23 | 22 | 1 (che thân + phủ màn hình) |
| `mon_warn_line` | 38 | 18 | 20 che thân |
| khác (`mon_cast` 10, `mon_bolt_*`, `mon_death`, `mon_face*`) | 15 | 15 | 0 |

**17 vụ nổ vòng tròn che thân: ĐÃ SỬA** (trung vị 3 lượt; `--fxperf --repeat 3`: khung TB 8,32–8,34 ms so với nền 8,33 ms, draw đỉnh +5…+10; 0 lỗi console):

| Timeline `mon_boom_circle__…` | Che trước | Che sau | Nổi sau |
| --- | --- | --- | --- |
| `boss_dao_linh__slam` | 49% | 39% | 15% |
| `boss_hu_anh_chu__slam` | 69% | 42% | 17% |
| `boss_phu_chu__slam` | 45% | 23% | 18% |
| `boss_tam_thu_nguc_khuyen__slam` | 45% | 36% | 17% |
| `boss_tan_hoa_kiem_co__leap` | 47% | 35% | 18% |
| `boss_thien_khuyet_thu_linh__slam` | 67% | 29% | 15% |
| `boss_thon_mach_ngo_cong_vuong__chant` | 47% | 42% | 23% |
| `boss_thu_khich_duc_chu__slam` | 69% | 30% | 17% |
| `boss_van_hai_kinh_vuong__chant` | 46% | 41% | 17% |
| `boss_van_hai_kinh_vuong__slam` | 49% | 40% | 17% |
| `boss_xich_tan_cu_khoi__slam` | 60% | 39% | 14% |
| `elite_ho_mach_khoi_tuong__leap` | 57% | 33% | 23% |
| `elite_hoi_giac_cu_thu__leap` | 52% | 26% | 13% |
| `elite_loi_van_su_vuong__caster` | 75% | 22% | 15% |
| `elite_loi_van_su_vuong__leap` | 75% | 24% | 15% |
| `elite_may_lang_vuong__leap` | 47% | 11% | 17% |
| `elite_xich_sa_ngo_cong__burrow` | 57% | 32% | 25% |

Cách sửa: `python tools/vfx/fix_cover.py <tên...>` (quy tắc chung, không phụ thuộc hướng camera: lớp phẳng hạ sát đất; sprite đứng ở tâm thu nhỏ, nâng đáy lên 1 m, rút ≤ 0,45 s; sprite đứng quanh tâm đẩy ra vành 2,6–3,4 m và thu nửa cạnh ≤ d/1,6). 14/17 đạt ngay; ba fx chỉnh tay thêm vì quy tắc không đụng decal và alpha: Vân Hải Kình Vương chant/slam (decal nước 0,95 → 0,6, xoáy/bọt/tia/cột nước nhạt đi), Xích Tân Cự Khôi slam (sau khi thu sprite thì nổi tụt còn 13% → tăng lại alpha vết nứt, gai, bụi). `elite_hoi_giac_cu_thu__leap` nổi 13% là sát ngưỡng.

**Chốt bảo vệ bộ sinh (sau sự cố 28/11 22:58: bộ sinh chạy lại ghi đè 4 file đang sửa dở):** `tools/vfx/hand-fixed.json` liệt kê 20 timeline đã sửa tay (17 file trên + Đỉnh Linh, Kiều Thủ, Liệt Cốt Báo); `mon_helpers.write` (dùng bởi `gen-fx-a1…a6`), `gen-fx-mon.py`, `gen-fx-han-giao.py` BỎ QUA các tên đó và in `[giữ]`. Sinh lại một file: gỡ tên khỏi danh sách hoặc `VFX_REGEN_FROZEN=1`, sinh, áp lại `fix_cover.py`, chấm cổng. `VFX_FX_OUT=<thư mục>` cho bộ sinh ghi ra chỗ khác để chạy thử (đã kiểm: 9 bộ sinh ra thư mục tạm, 20 file được giữ, 201 file còn lại giống hệt repo). Quy tắc gỡ che thân CHƯA nằm trong bộ sinh: fx vòng tròn sinh mới phải áp `fix_cover.py` rồi chấm.

**3 vụ nổ chìm vào nền (CHỈ LIỆT KÊ, chưa sửa):** `boss_kim_da_ma_hau__slam` (nổi 13%), `boss_tam_thu_nguc_khuyen__chant` (12%), `boss_tu_quang_duc_chu__chant` (12%).

**42 vạch báo che thân (CHỈ LIỆT KÊ, KHÔNG sửa — điều phối chốt 28/11 23:10: đánh đổi thiết kế, người dùng chơi thử rồi quyết):** vạch báo đời cũ là mảng đỏ đặc, nhân vật đứng trong vùng gần như mất hình; vạch đời A6 theo chuẩn "đỏ mỏng" (#651/#663) đạt cả 33/33 (che ~41%, nổi 16%). Áp chuẩn đỏ mỏng sẽ làm vạch nhạt đi (nổi ~27% → ~16%) và có thể lùi phần độ phủ đã chỉnh cho Kim Dạ Ma Hậu. Ảnh mẫu: artifact phiên -307 `vach-bao-che-than-mau.png`. Theo đời bộ sinh (tên, % che; không tiền tố = vạch tròn):
- **A1** (12): `boss_dia_mach_long__chant` 86%, `boss_huyet_lang_vuong__slam` 85%, `boss_kiem_khoi__slam` 85%, `boss_thach_tam_khoi_vuong__leap` 84%, `boss_thon_mach_ngo_cong_vuong__burrow` 85%, `boss_thon_mach_ngo_cong_vuong__chant` 85%, `boss_thon_mach_ngo_cong_vuong__slam` 85%, `boss_thu_mo_tuong__chant` 86%, `line:boss_dia_mach_long__line` 78%, `line:boss_kiem_khoi__sweep` 79%, `line:boss_thach_tam_khoi_vuong__line` 79%, `line:boss_thu_mo_tuong__sweep` 79%
- **A2** (5): `boss_kinh_nguyet_chan_quan__slam` 85%, `boss_van_hai_kinh_vuong__chant` 85%, `boss_van_hai_kinh_vuong__slam` 86%, `line:boss_kinh_nguyet_chan_quan__line` 78%, `line:boss_van_hai_kinh_vuong__line` 77%
- **A3** (6): `elite_ho_mach_khoi_tuong__leap` 85%, `elite_liet_cot_bao__leap` 85%, `elite_loi_van_su_vuong__caster` 85%, `elite_loi_van_su_vuong__leap` 85%, `elite_xich_sa_ngo_cong__burrow` 85%, `line:elite_kinh_dien_ma_quan__line` 79%
- **A5** (2): `line:boss_tam_thu_nguc_khuyen__line` 45%, `line:boss_thu_khich_duc_chu__line` 46%
- **A5b** (14): `boss_kim_da_ma_hau__chant` 86%, `boss_kim_da_ma_hau__slam` 86%, `cone:elite_thach_tuong_dai_tuong__caster` 63%, `line:boss_kim_da_ma_hau__line` 76%, `line:boss_tan_hoa_kiem_co__charge` 52%, `line:boss_tan_hoa_kiem_co__line` 48%, `line:boss_tu_nhan_ma_tuong__line` 50%, `line:boss_tu_nhan_ma_tuong__sweep` 48%, `line:elite_cot_kiem_thong_linh__line` 50%, `line:elite_kd_huyet_giac_ma_tuong__charge` 51%, `line:elite_kd_huyet_giac_ma_tuong__line` 48%, `line:elite_thach_tuong_dai_tuong__line` 51%, `line:elite_tt_cot_kiem__charge` 51%, `line:elite_tt_cot_kiem__line` 51%
- **Hàn Giao** (2): `boss_han_giao__chant` 85%, `boss_han_giao__slam` 86%
- **chưa rõ bộ sinh** (1): `boss_dia_mach_long__slam` 85%

**ĐÃ ÁP chuẩn đỏ mỏng cho 39/42 vạch (29/11, người dùng duyệt; `-311`).** Nơi chứa: `tools/vfx/soft-warn.json` (danh sách tên + `override` riêng) và `soft_warn()` trong `tools/vfx/mon_helpers.py` (`write` gọi tự động nên bộ sinh sinh lại vẫn ra đúng chuẩn); `python tools/vfx/apply_soft_warn.py [tên…]` áp thẳng lên file có sẵn (3 file bộ sinh không sinh ra: `kd_huyet_giac__line`, `thach_tuong__caster`, `dia_mach_long__slam`). Độ đậm theo bán kính thẻ chiêu: tròn r<10 0,22+0,10, r≥10 0,16+0,08; dải/nón r<10 0,30+0,22, r≥10 0,20+0,15 (lớp nền thừa của đời cũ bỏ đi). Riêng `line__elite_kinh_dien_ma_quan` và `line__elite_kd_huyet_giac_ma_tuong__line` (r 9, dải rộng) vẫn che 48–51% ở 0,30/0,22 nên ghi đè 0,20/0,15. Cổng Dạ Họa, trung vị 3 lượt, ngưỡng che ≤ 45% và nổi ≥ 13%: **39/39 đạt**.
- Vạch tròn che 85% → 28% (chant r≥10) hoặc 38–44% (slam/leap/burrow, r<10); dải/nón 45–79% → 15–31%; nổi 16% (tròn), 20–21% (dải/nón). Sát ngưỡng: `huyet_lang_vuong__slam` 43%, `van_hai_kinh_vuong__chant` 43%, `dia_mach_long__slam` 44%.
- **Ngoại lệ GIỮ ĐẶC (đánh đổi che thân ↔ độ phủ, chờ người dùng quyết): `boss_kim_da_ma_hau__slam`, `boss_kim_da_ma_hau__chant`, `boss_han_giao__chant`** (vào `hand-fixed.json`, không nằm trong `soft-warn.json`). zonecheck: chuẩn mỏng làm phủ vùng thật tụt 93–99% → Kim slam 27%, Kim chant 34%, Hàn chant 40%; thử 0,32/0,18 và 0,30/0,20 thì phủ 22/39/62% mà che đã 69–81%; thử 0,5/0,35 che 80–82% (phủ vẫn thấp). Cổng che đo điểm ảnh thân bị vạch phủ, còn độ phủ đo điểm vùng được vạch phủ: với vòng tròn lớn bao quanh boss hai chỉ số này kéo ngược nhau, không có mức đậm nào thỏa cả hai. Vì thế ba file này vẫn che ~85% như cũ.
- Hệ quả chung của chuẩn mỏng: vòng tròn r≥10 (chant) phủ thấp (Thôn Mạch chant 38%, Hàn chant 62% ở 0,3/0,2, Thử Mộ Tượng chant 46%, Kim chant 39%); đòn quanh người chơi/slam r<10 còn phủ 84–99% (Địa Mạch Long slam 98%, line 87%, Hàn Giao slam 97%, Huyết Lang 94%, Vân Hải slam 99%, line 89%). Vân Hải chant r8 chưa đo zonecheck.
- `--fxperf --repeat 3` (3 vạch, 120 Hz): draw đỉnh +2, khung TB 8,38–8,48 ms so với nền 8,37, 0 lỗi console.
- **Nền mặc định (không `style=dahoa`): cổng báo HỎNG ở cả vạch ĐÃ đạt chuẩn từ đời A6** (đối chứng `boss_lo_linh__slam`, `boss_tam_thu_nguc_khuyen__slam`, `elite_hoi_giac_cu_thu__leap`: che 56–57%, nổi 4%; vạch cũ đã mỏng ở lô 30 fx cũng che 49–57% nổi 4%) nên đây là tính chất của phép đo nền mặc định (đã nhuộm sáng, thân quái lệch), không do thay đổi này; chưa xử lý, cần tuyến render nền mặc định.

Bài học vận hành: script quét theo lô phải liệt kê lô bằng danh sách cố định (không dùng glob `chunk-*` khi thư mục đã có file kết quả cùng tiền tố); dừng job nền thì diệt cả tiến trình con và kiểm khóa trình duyệt, cổng dev.
