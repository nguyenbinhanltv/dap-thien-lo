// Room vào đầu tiên của phiên: sân khấu idle (`idle_stage`, room mỏng ở server). Sandbox/phòng tập đã gỡ (W3a/W4).
import { ROOM_IDLE_STAGE } from '@dtl/shared';

export function entryRoom(): { name: string; extra: Record<string, string> } {
  return { name: ROOM_IDLE_STAGE, extra: {} };
}
