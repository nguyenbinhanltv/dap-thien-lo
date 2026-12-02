// R-8: tách từ game/engine.ts (hàm nhận `g: Game`, trước là phương thức private của lớp Game).
import { type Room } from 'colyseus.js';
import { type GmReply, type InitMsg, S } from '@dtl/shared';
import { visibleView } from '../net/aoiView';
import { set } from '../../ui/store';
import { gmOnReply } from '../debug/gmRpc';
import { EntityManager, type WorldView } from '../entities/entities';
import { MapVis } from '../world/mapVis';
import { levelOfInit } from './common';
import { flyFx, monFlagFx, monsterInk, resetSound } from './fxMsgs';
import type { Game } from '../engine';

export function applyInit(eng: Game, init: InitMsg): void {
  eng.sid = init.sid;
  eng.timeOffset = init.serverTime - Date.now();
  set({
    phase: eng.started ? 'game' : 'loading',
    room: init.room,
    dev: init.dev,
    debugAllowed: eng.debugOk,
    char: init.char,
    marks: [],
    target: null,
    boss: null,
  });
  eng.targetId = '';
  eng.autoAttack = false;
  eng.pending.length = 0;
  eng.inputSentAt.length = 0;
  eng.seq = 0;
  eng.lastAck = -1;
  eng.wantFly = false;
}

/** Chuyển sang room khác (bí cảnh ↔ thế giới) mà không dựng lại renderer. */
export function rebind(eng: Game, room: Room, init: InitMsg): void {
  eng.room = room;
  eng.view = visibleView(room.state as unknown as WorldView);
  applyInit(eng, init);
  bindRoom(eng, room);
  void eng.enterLevel(levelOfInit(init));
  eng.ents?.dispose();
  eng.ents = new EntityManager(eng.scene, eng.sid, levelOfInit(init));
  eng.ents.setWarm(eng.warmObject);
  eng.mapVis?.dispose();
  eng.mapVis = new MapVis(eng.scene, null);
  resetSound(eng, false);
  if (eng.beacons) eng.beacons.mesh.visible = false;
  eng.ents.camera = eng.camera;
  eng.ents.onSkillEvent = (sid, e) => eng.emitSkillEvent(sid, e);
  eng.camFrame.cancel();
  eng.ents.onMonsterDeath = (m) => monsterInk(eng, m);
  eng.ents.onMonFlags = (m, e) => monFlagFx(eng, m, e);
  eng.ents.onFlyChange = (sid, flying, x, z) => flyFx(eng, sid, flying, x, z);
  eng.ents.burrow = eng.burrowFx;
  eng.snapToServer = true;
  eng.dmg?.clear();
  eng.offscreen?.clear();
  eng.lootFly?.clear();
  eng.inkHitAt.clear();
}

export function bindRoom(eng: Game, room: Room): void {
  // Ping giả của phòng thử: mọi tin nhận về bị giữ nửa ping rồi mới xử lý (giữ đúng thứ tự vì cùng một độ trễ). `fakePing` = 0 thì gọi thẳng.
  const rm = {
    onMessage<T>(type: string, fn: (m: T) => void): void {
      room.onMessage(type, (m: T) => {
        const lag = eng.debugOk ? eng.fakePing / 2 : 0;
        if (lag <= 0) {
          return fn(m);
        }
        window.setTimeout(() => {
          if (eng.disposed || eng.room !== room) return;
          fn(m);
        }, lag);
      });
    },
  };
  eng.leaving = false;
  // Kênh GM có cấu trúc (phòng tập): chỉ tài khoản thử nhận; giao diện Lệnh GM chờ trả lời theo mã `r`.
  rm.onMessage(S.GM, (m: GmReply) => gmOnReply(m));
  room.onMessage('*', () => {});
  room.onLeave((code) => {
    if (eng.leaving || eng.disposed || eng.room !== room) return;
    eng.tryReconnect(room, code);
  });
}
