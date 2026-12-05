// Danh sách timeline FX của một chiêu (Thư viện, bàn thử FX, JSON sống, Soi). Bật/tắt từng sự kiện (`FX_LAYER_OFF`/`FX_SCREEN_OFF`/phạm vi) nay chỉ do bộ chỉnh
// sự kiện `fxEdit.ts` làm chủ (DV2-3b; nhóm "Lớp VFX" DV-9 cũ đã bỏ) để tập lớp tắt chỉ có một chủ.
import { FX_TIMELINE } from '@dtl/content';

/** Mọi timeline của chiêu: `<chiêu>`, `<chiêu>__<họ>` (vd. `__kiem`), kèm bản `__aaa` (mặc định của game); bản `__aaa` xếp trước. */
export function timelineIdsOf(skillId: string): string[] {
  const ids = [...FX_TIMELINE.keys()].filter((id) => id === skillId || id.startsWith(`${skillId}__`));
  return ids.sort((a, b) => Number(b.endsWith('__aaa')) - Number(a.endsWith('__aaa')) || a.localeCompare(b));
}
