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
