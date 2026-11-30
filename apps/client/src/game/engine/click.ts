// Chọn mục tiêu bằng con trỏ/chạm (module lá: `input.ts` và `touch.ts` cùng dùng, không import nhau ngược).
import { C } from '@dtl/shared';
import type { Game } from '../engine';

export function onClick(eng: Game, x: number, y: number, aim?: number): void {
  const hit = eng.ents.pick(x, y, window.innerWidth, window.innerHeight, eng.camera, aim);
  if (!hit) return;
  if (hit.kind === 'node') {
    eng.send(C.GATHER, { id: hit.id });
  } else {
    if (hit.kind === 'mon' && hit.id === eng.targetId) eng.useSkill(0);
    else eng.setTarget(hit.id, hit.kind);
  }
}
