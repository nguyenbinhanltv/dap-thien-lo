// Bài kiểm tra bảo mật: sân khấu idle mỏng (W2a/W3a): vào được bằng đăng nhập thử, nhận S.INIT, bỏ qua mọi tin (không input/chiêu/GM), không lộ quái.
import { Client } from 'colyseus.js';
import { C, type InitMsg, ROOM_IDLE_STAGE, S } from '@dtl/shared';
import { W, WS, check } from './lib';

export async function runStage(): Promise<void> {
  const client = new Client(WS);
  let room;
  try {
    room = await client.joinOrCreate(ROOM_IDLE_STAGE, { dev: 'sankhau' });
  } catch (e) {
    check('sân khấu idle: đăng nhập thử vào được', false, (e as Error).message);
    return;
  }
  const init = await new Promise<InitMsg | null>((res) => {
    const t = setTimeout(() => res(null), 4000);
    room.onMessage(S.INIT, (m: InitMsg) => (clearTimeout(t), res(m)));
  });
  check('sân khấu idle: nhận S.INIT đúng phòng, nhân vật và túi rỗng', !!init && init.room === 'dungeon-dien_vo_v2' && init.inv.every((s) => s === null), JSON.stringify(init?.room));
  let kicked = false;
  room.onMessage('*', () => {});
  room.onLeave(() => (kicked = true));
  // tin của Sandbox cũ (input, chiêu, GM, chat) bị bỏ qua, không làm sập room
  for (const t of [C.INPUT, C.SKILL, C.GM, C.CHAT, C.USE, C.EQUIP]) room.send(t, { s: 1, mx: 1, mz: 0, yaw: 0, f: 0, id: 'x', cmd: 'level 99' });
  room.send('rác', { a: 1 });
  await W(600);
  check('sân khấu idle: tin input/chiêu/GM/chat bị bỏ qua, vẫn kết nối', !kicked);
  const state = room.state as { players?: Map<string, unknown>; monsters?: Map<string, unknown> };
  check('sân khấu idle: chỉ có mình trên sân, không có quái', (state.players?.size ?? 0) <= 1 && (state.monsters?.size ?? 0) === 0);
  await room.leave(true);
}
