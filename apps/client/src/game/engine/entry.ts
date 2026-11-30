// Room vào đầu tiên của phiên: sân khấu idle (`?game=idle`), Đài Thí Luyện vào thẳng (`?room=v2`, tài khoản thử/GM), hoặc thế giới cũ.
import { DIEN_VO_V2_LEVEL, dungeonRoomName, ROOM_IDLE_STAGE, ROOM_WORLD } from '@dtl/shared';
import { FLAGS } from '../../base/flags';

/** Khóa phòng riêng cho lần vào Sandbox trực tiếp (mỗi tab một phòng; `filterBy(['dgKey'])` của server). */
const sandboxKey = Math.random().toString(36).slice(2, 12);

export function entryRoom(): { name: string; extra: Record<string, string> } {
  if (FLAGS.gameIdle) return { name: ROOM_IDLE_STAGE, extra: {} };
  if (FLAGS.roomV2) return { name: dungeonRoomName(DIEN_VO_V2_LEVEL), extra: { dgKey: 'dvt:' + sandboxKey } };
  return { name: ROOM_WORLD, extra: {} };
}
