// F4 = lối vào MỘT với bảng F3: mở khung công cụ ở mục "Bố cục phòng" (trình chỉnh phòng); bấm F4 lần nữa khi đang ở đó thì đóng khung.
// Không còn cửa sổ nổi riêng. Chỉ nạp ở bản dev (từ `game/editor/boot.ts`).
import { set, useUI } from '../store';
import { labFoldSet, labSecGet, labSecSet } from '../lab/labNav';

export function toggleRoomEditPanel(): void {
  const s = useUI.getState();
  if (s.debugOpen && labSecGet() === 'layout') {
    set({ debugOpen: false });
    return;
  }
  labSecSet('layout');
  labFoldSet(false);
  set({ debugOpen: true });
}
