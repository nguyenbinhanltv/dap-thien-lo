// Room sân khấu của game idle (`?game=idle`): chỉ để client có cảnh 3D Đài Thí Luyện (Sandbox v2, level `dien_vo_v2`) và nhân vật đứng trên đó.
// KHÔNG phải phòng tập: không chụp/khôi phục nhân vật (`practiceBegin/End` sẽ ghi đè cấp/Tu Vi/Linh Thạch/idle_state của nhân vật idle khi
// rời), không vé, không quái, không thưởng. Mọi thứ của idle chạy ở HubRoom `idle` (IdleService). Xác thực như GameRoom.
import { DIEN_VO_V2_LEVEL, at, dungeonRoomName } from '@dtl/shared';
import { LEVELS } from '@dtl/content';
import type { Character } from '../game/character';
import type { SimOptions } from '../game/entities';
import { GameRoom, type JoinAuth } from './base';

export class IdleStageRoom extends GameRoom {
  static levelId: string = DIEN_VO_V2_LEVEL;

  simOptions(): SimOptions {
    const d = at(LEVELS, DIEN_VO_V2_LEVEL).dungeon!;
    // `roomName` đi vào S.INIT: client suy ra level từ tên này (`levelOfRoom`), nên dùng tên room của level (`dungeon-dien_vo_v2`).
    return { levelId: DIEN_VO_V2_LEVEL, roomName: dungeonRoomName(DIEN_VO_V2_LEVEL), spawn: d.spawn, respawn: d.spawn, persistPosition: false, profile: 'sandbox' };
  }

  override onCreate(options: unknown): void {
    super.onCreate(options);
    this.maxClients = 60;
  }

  /**
   * Đặt nhân vật vào sân khấu: client suy ra level từ `char.room` trong `S.INIT`, nên phải đặt đúng `dien_vo_v2` và điểm vào (nhân vật mới còn
   * lưu `van_lam`; thiếu bước này client dựng bản đồ Vân Lam thay vì Đài Thí Luyện).
   */
  override prepareChar(char: Character): void {
    const d = at(LEVELS, DIEN_VO_V2_LEVEL).dungeon!;
    char.room = DIEN_VO_V2_LEVEL;
    char.x = d.spawn.x;
    char.z = d.spawn.z;
    char.y = 0;
  }

  /** Không cần vé (cổng vào chính là `?game=idle`); vẫn kiểm đăng nhập/danh sách mời như mọi room. */
  static override async onAuth(token: string, options: unknown): Promise<JoinAuth> {
    const auth = await GameRoom.onAuth(token, options);
    return { ...auth, ticket: true };
  }

  /** Sân khấu không có cổng: thoát bằng đóng trang. */
  override onPortal(): void {}
}
