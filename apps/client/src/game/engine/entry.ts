// Room vào đầu tiên của phiên: sân khấu idle (`?game=idle`), hoặc Sandbox vào thẳng (Đài Thí Luyện `?room=v2`, Diễn Võ Trường mặc định;
// tài khoản thử/GM). Server không còn bản đồ thế giới (X3).
import { DIEN_VO_V2_LEVEL, dungeonRoomName, ROOM_IDLE_STAGE, ROOM_SANDBOX } from '@dtl/shared';
import { currentSearch, FLAGS } from '../../base/flags';

/** Khóa phòng riêng cho lần vào Sandbox trực tiếp (mỗi tab một phòng; `?dvt=<khóa>` cho nhiều người/bot vào chung; `filterBy(['dgKey'])` của server). */
const sandboxKey = new URLSearchParams(currentSearch()).get('dvt') || Math.random().toString(36).slice(2, 12);

export function entryRoom(): { name: string; extra: Record<string, string> } {
  if (FLAGS.gameIdle) return { name: ROOM_IDLE_STAGE, extra: {} };
  if (FLAGS.roomV2) return { name: dungeonRoomName(DIEN_VO_V2_LEVEL), extra: { dgKey: 'dvt:' + sandboxKey } };
  return { name: ROOM_SANDBOX, extra: { dgKey: 'dvt:' + sandboxKey } };
}
