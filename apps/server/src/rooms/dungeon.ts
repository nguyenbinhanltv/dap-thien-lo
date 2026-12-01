// Phòng tập Sandbox (Đài Thí Luyện, level `dien_vo_v2`; chỉ tài khoản thử/GM vào thẳng). Từ W2b (01/12) không còn bí cảnh thường:
// không vé, không đợt quái, phong ấn, giải đố gương, thưởng hay chuyển bản đồ.
import { ServerError } from 'colyseus';
import { type DungeonDef, dungeonRoomName, at } from '@dtl/shared';
import { LEVELS, t } from '@dtl/content';
import { ERR_NO_TICKET } from '../auth';
import type { PlayerEnt, SimOptions } from '../game/entities';
import { config } from '../config';
import { testAccess } from '../testflags';
import { practiceBegin, practiceEnd } from '../game/practice';
import { GameRoom, type JoinAuth } from './base';

/** Số người tối đa của một phòng tập chung. */
export const PRACTICE_MAX_CLIENTS = 60;

export class DungeonRoom extends GameRoom {
  static levelId: string = 'dien_vo_v2';

  protected get def(): DungeonDef {
    return at(LEVELS, this.levelId).dungeon!;
  }

  protected get dname(): string {
    return t('dungeon.' + this.levelId + '.name');
  }

  simOptions(): SimOptions {
    const d = this.def;
    return { levelId: this.levelId, roomName: dungeonRoomName(this.levelId), spawn: d.spawn, respawn: d.spawn, persistPosition: false };
  }

  override onCreate(options: unknown): void {
    super.onCreate(options);
    // Phòng tập chung (`?dvt=<khóa>`) chứa được cả đám bot đo đám đông.
    this.maxClients = PRACTICE_MAX_CLIENTS;
  }

  /** Chỉ tài khoản thử/GM vào thẳng được; người khác bị từ chối. */
  static override async onAuth(token: string, options: unknown): Promise<JoinAuth> {
    const auth = await GameRoom.onAuth(token, options);
    if (!testAccess(auth.dev, config.devBypass)) throw new ServerError(ERR_NO_TICKET, 'no_ticket');
    // Chụp nguyên trạng nhân vật TRƯỚC khi room nạp nó; `afterDrop` trả lại khi rời hẳn.
    practiceBegin(auth.charId);
    return { ...auth, direct: true };
  }

  override afterJoin(p: PlayerEnt): void {
    this.sim.sys(p, 'sys.practice_enter', { name: this.dname }, 'info');
  }

  /** Sandbox không còn bản đồ để quay về: cổng ra và `/gm dvt` không làm gì (thoát bằng đóng trang). */
  override onPortal(): void {}

  leavePractice(_p: PlayerEnt): boolean {
    return true;
  }

  /** Người vừa rời hẳn room: trả nhân vật về ảnh chụp (sau lần lưu cuối của `removePlayer`). */
  override afterDrop(charId: number): void {
    practiceEnd(charId);
  }
}

/** Lớp room cho một level phòng tập (hiện chỉ `dien_vo_v2`). */
export function defineDungeon(levelId: string): typeof DungeonRoom {
  if (!LEVELS[levelId]?.dungeon) throw new Error(`defineDungeon: ${levelId} không phải phòng tập`);
  if (levelId === DungeonRoom.levelId) return DungeonRoom;
  return class extends DungeonRoom {
    static override levelId = levelId;
  };
}
