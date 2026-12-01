// Room sân khấu của game idle (`?game=idle`): chỉ để client có cảnh 3D Đài Thí Luyện (Sandbox v2, level `dien_vo_v2`) và nhân vật đứng trên đó.
// "Stage-lite" (W2a, 01/12): KHÔNG còn chạy SandboxSim/quái/chiêu/vé/lưu nhân vật. Room chỉ xác thực (`joinAuth`), nạp nhân vật, dựng một `PlayerS`
// đứng ở điểm vào và gửi `S.INIT`; không tick. Mọi thứ của idle chạy ở HubRoom `idle` (IdleService).
import { type Client, Room } from 'colyseus';
import { StateView } from '@colyseus/schema';
import { INV_SIZE, PROTOCOL_VERSION, S, SANDBOX_LEVEL, at, dungeonRoomName, type InitMsg } from '@dtl/shared';
import { LEVELS } from '@dtl/content';
import { loadStageChar } from '../charStore';
import { log } from '../log';
import { PlayerS, WorldState } from '../state';
import { testAccess } from '../testflags';
import { config } from '../config';
import { installViewPatchFix } from '../viewSerializer';
import { joinAuth, type StageAuth } from './joinAuth';

installViewPatchFix();

export const STAGE_MAX_CLIENTS = 60;

/** Số client đang đứng trên sân khấu (cộng vào `online` của /health). */
const onStage = new Set<string>();
export function stageCount(): number {
  return onStage.size;
}

export class IdleStageRoom extends Room<WorldState> {
  override onCreate(): void {
    this.maxClients = STAGE_MAX_CLIENTS;
    this.setState(new WorldState());
    this.state.level = SANDBOX_LEVEL;
    this.setPatchRate(null); // không có gì thay đổi sau lúc vào: không cần vòng patch định kỳ
    // Bỏ qua mọi message của client (sân khấu không có input/chiêu/chat).
    this.onMessage('*', () => {});
  }

  /** Xác thực ở mức class (trước khi giữ chỗ/tạo room); không cần vé. */
  static override async onAuth(_token: string, options: unknown): Promise<StageAuth> {
    return joinAuth(options);
  }

  override onJoin(client: Client, _options: unknown, auth: StageAuth): void {
    const d = at(LEVELS, SANDBOX_LEVEL).dungeon!;
    const char = loadStageChar(auth.charId);
    const s = new PlayerS();
    s.name = char.name;
    s.g = char.appearance.g;
    s.x = d.spawn.x;
    s.z = d.spawn.z;
    const v = char.view();
    s.hp = v.hp;
    s.mhp = v.mhp;
    s.mp = v.mp;
    s.mmp = v.mmp;
    s.lv = char.level;
    this.state.players.set(client.sessionId, s);
    // @view(): client chỉ nhận trường của thực thể nằm trong StateView của mình; sân khấu chỉ có chính người này.
    client.view = new StateView();
    client.view.add(s);
    // `room` đi vào S.INIT: client suy ra level từ tên này (`levelOfRoom`), nên dùng tên room của level (`dungeon-dien_vo_v2`).
    const init: InitMsg = {
      sid: client.sessionId,
      protocol: PROTOCOL_VERSION,
      room: dungeonRoomName(SANDBOX_LEVEL),
      char: v,
      inv: new Array(INV_SIZE).fill(null),
      equip: {},
      serverTime: Date.now(),
      dev: testAccess(auth.dev, config.devBypass),
      session: auth.session,
    };
    client.send(S.INIT, init);
    onStage.add(client.sessionId);
    log.info(`[join] ${char.name} vào sân khấu idle (${onStage.size} người)`);
  }

  override onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
    onStage.delete(client.sessionId);
  }
}
