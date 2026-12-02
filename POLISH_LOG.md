# POLISH_LOG — vòng lặp tinh chỉnh UI/UX & VFX

## [Vòng #1] - [VFX] - Lưỡi trăng + sóng xung kích Long Uyên (Kiếm tu, chế độ chơi tay)
**Đã làm:**
- `apps/client/src/render/vfx/longUyenCast.ts`: lưỡi trăng Thủy Mặc tách hai lớp: thân mực trộn thường đặc (0,96) từ mép trước tới giữa lưỡi, đuôi gãy thành vệt cọ khô; sợi lõi kim tuyến cộng sáng (alpha 0, chặn `ADD_CAP`) sát mép trước, nhá sáng ×1,4 lúc lưỡi đang mọc rồi lắng; mép tan nhiễu thêm kim tuyến cộng sáng. Trước đây lưỡi xám mờ, giờ đọc rõ mực đậm viền vàng cổ trên đất giấy. Sóng xung kích lúc phát có sợi kim tuyến mảnh trên vành mực (chỉ phong cách sáng). Phong cách tối (donghua/khackim/uminh) giữ nguyên.
- `apps/client/src/render/vfx/longUyenCast.ts`, `apps/client/src/game/fx/longUyenFx.ts`: bỏ cấp phát mỗi khung (`filter`/`forEach`/mảng tạm → dọn tại chỗ). Không thêm draw call (vẫn 2 InstancedMesh). Ảnh WebGPU + WebGL2 ở đấu trường Chơi tay Diễn Võ: 0 lỗi console, không khung đen.
**Gợi ý cho vòng sau:**
- Lúc Hoành Kiếm Phá Mạch phát, quanh nhân vật còn một mảng hình lá màu xanh đậm (timeline/vệt kiếm khác, không phải Long Uyên) lệch tông Thủy Mặc: soát xem nó là gì và đưa về mực + kim tuyến.
