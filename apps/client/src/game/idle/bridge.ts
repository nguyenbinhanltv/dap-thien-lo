// Cầu nối mỏng giữa sân khấu idle và đường ống sát thương của engine: giữ `import` ngược (engine → idle) ở MỘT chỗ.
import type { DmgMsg } from '@dtl/shared';
import type { Game } from '../engine';
import { onDmg } from '../engine/fxMsgs';

/** Phát một tin sát thương/hồi máu tổng hợp qua đường ống hit-feel/số sát thương hiện có (như `S.DMG` từ server). */
export function applyDmgMsg(eng: Game, m: DmgMsg): void {
  onDmg(eng, m);
}
