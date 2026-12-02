# POLISH_LOG — vòng lặp tinh chỉnh UI/UX & VFX

## [Vòng #1] - [VFX] - Lưỡi trăng + sóng xung kích Long Uyên (Kiếm tu, chế độ chơi tay)
**Đã làm:**
- `apps/client/src/render/vfx/longUyenCast.ts`: lưỡi trăng Thủy Mặc tách hai lớp: thân mực trộn thường đặc (0,96) từ mép trước tới giữa lưỡi, đuôi gãy thành vệt cọ khô; sợi lõi kim tuyến cộng sáng (alpha 0, chặn `ADD_CAP`) sát mép trước, nhá sáng ×1,4 lúc lưỡi đang mọc rồi lắng; mép tan nhiễu thêm kim tuyến cộng sáng. Trước đây lưỡi xám mờ, giờ đọc rõ mực đậm viền vàng cổ trên đất giấy. Sóng xung kích lúc phát có sợi kim tuyến mảnh trên vành mực (chỉ phong cách sáng). Phong cách tối (donghua/khackim/uminh) giữ nguyên.
- `apps/client/src/render/vfx/longUyenCast.ts`, `apps/client/src/game/fx/longUyenFx.ts`: bỏ cấp phát mỗi khung (`filter`/`forEach`/mảng tạm → dọn tại chỗ). Không thêm draw call (vẫn 2 InstancedMesh). Ảnh WebGPU + WebGL2 ở đấu trường Chơi tay Diễn Võ: 0 lỗi console, không khung đen.
**Gợi ý cho vòng sau:**
- Lúc Hoành Kiếm Phá Mạch phát, quanh nhân vật còn một mảng hình lá màu xanh đậm (timeline/vệt kiếm khác, không phải Long Uyên) lệch tông Thủy Mặc: soát xem nó là gì và đưa về mực + kim tuyến.

## [Vòng #2] - [VFX] - Quái gục tan thành mực + kim tuyến (mảng lá xanh lúc Hoành Kiếm Phá Mạch)
**Đã làm:**
- Truy nguồn: "mảng lá xanh đậm" không phải vệt kiếm mà là FX quái gục `mon_death` tô theo hệ của quái (Sói Xám hệ Mộc → bảng `mon_moc`): khói/hạt lá xanh rêu, chấm cam đỏ (accent cộng sáng) và một vành ĐỎ lan trên đất, hiện ngay quanh nhân vật mỗi lần chiêu quét chết bầy sói. Đỏ ở đây phạm luật (đỏ chỉ dành cho vạch báo).
- `packages/content/data/fx/mon_death_tm.json` (mới, đăng ký ở `fxRegistry.ts`) + `apps/client/src/render/vfx/palette.ts` (bảng `tan_muc`, `MON_DEATH_FX`) + `apps/client/src/game/fx/monFx.ts`: ở Thủy Mặc quái gục thành một đóa mực loang trên đất, giọt mực bắn và khói mực bốc lên (trộn thường), vành lá vàng cổ `tm_tear` + hạt kim tuyến cộng sáng trên nền mực, rồi tan theo nhiễu (`erodeFrom`); boss thêm đóa mực lớn, vành kim tuyến rộng, nét cọ. Lớp đất đặt đúng chân quái mọi cỡ (trước nổi ~1 m), không thêm decal trùng vết loang sẵn có; `apps/client/src/game/engine/fxMsgs.ts` bỏ chớp sáng nhạt (thành bọt kính trắng đục trên giấy) ở Thủy Mặc. Style gốc (`?style=goc`) giữ nguyên `mon_death` theo hệ; Lâm Thồn và FX chiêu không đổi.
- `apps/client/src/game/fx/monFx.test.ts`: timeline mới trong ngân sách (≤ 12 lưới, ≤ 1.500 hạt, cả biến thức boss), bảng `tan_muc` không tông đỏ/cam, lớp đất khớp `DEATH_TM_FOOT`. Ảnh WebGPU + WebGL2 (đấu trường Chơi tay Diễn Võ): 0 lỗi console, không khung đen, draw ~40–58.
**Gợi ý cho vòng sau:**
- Vết mực đọng khi quái gục (vết loang xám mờ quanh sân, có từ trước vòng này) có mép trên/trái thẳng như bị cắt khung: soát nguồn (decal `scorch`/vết loang mực) cho mép loang nhiễu tự nhiên và tan dần.

## [Vòng #3] - [VFX] - Vết mực đọng khi quái gục thấm giấy xuyến, tan theo nhiễu
**Đã làm:**
- `apps/client/src/render/vfx/ink.ts`: tách shader `inkpool` thành `inkNodesGoc` (style gốc, giữ nguyên) và `inkNodesTm` (Thủy Mặc). Trước: vết xám phẳng một màu, thùy nhiễu tần số thấp tạo đoạn mép thẳng như tấm bị cắt, lúc tan vỡ thành đốm rằn cứng. Giờ: thùy theo hướng sau uốn miền nhẹ, mép nhăn bằng nhiễu tần số cao trên lưới xoay 37° (không lộ trục lưới), viền mực đọng đậm như vệt khô, lòng vết có vân loang, quầng thấm thớ giấy nhạt dần ra ngoài thân (sợi tỏa tia mềm), giọt bắn; mọi lớp nhân vành tắt theo khoảng cách thật tới tâm tấm nên không chạm mép/góc tấm. Chồng nhiều vết đọc như mực chồng trên giấy, không còn bệt xám.
- Lúc tan: quầng thấm khô trước, thân nhạt dần (×0,65) rồi vỡ từ mép vào theo hạt nhiễu với dải mềm 0,2, chạm 0 đúng lúc lưới được thả (không nháy). Không đổi lưới, pool, nhịp, trần `MAX_INK` 14, renderOrder; chặn chia 0 (`wickW` ≥ 0,002). Chi phí 10 lần `vnoise`/mảnh (trước 5) sau khi dùng lại octave theo góp ý vfx-reviewer.
- Ảnh WebGPU + WebGL2 (đấu trường Chơi tay Diễn Võ, giết bầy sói + 3 vết thử r 1,2/2,4/3,6 m, khung 1,5–10 s): 0 lỗi console, không khung đen, draw 35–46, CPU ~1,5–1,9 ms; `?style=goc` không đổi.
**Gợi ý cho vòng sau:**
- Lúc chém trúng/giết sói, quanh nhân vật đôi khi bung một mảng hình lá màu xanh lam đậm/xanh lá (ảnh khung giết của vòng này, WebGL2), lệch tông Thủy Mặc: soát nguồn (FX trúng đòn/quái hệ Mộc còn sót ngoài `mon_death_tm`) đưa về mực + kim tuyến.
