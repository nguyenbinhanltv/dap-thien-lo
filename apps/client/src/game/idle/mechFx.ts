// Dấu hiệu nhìn + nghe cho cơ chế Ải Chủ của trận idle (nhật ký `mech`, cue `enrage`): timeline `data/fx/mon_idle_<kind>.json`
// (tools/vfx/gen-fx-idle-mech.py) phát bằng FxRunner.startAt tại boss (hoặc tại người bị xóa khiên). HPL2: đỏ/cam chỉ cho dấu báo của địch.
import { MON_FX } from '@dtl/content';
import type { FxTimeline } from '@dtl/shared';
import type { FxRunner } from '../fx/fxTimeline';

/** Loại cơ chế (`IdleBossMechanicDef.kind`) → timeline + bảng màu + phát tại ai. */
const MECH: Readonly<Record<string, { tl: string; pal: string; onMe?: boolean }>> = {
  summon: { tl: 'mon_idle_summon', pal: 'mon_neutral' },
  buff_purge: { tl: 'mon_idle_purge', pal: 'mon_boss', onMe: true },
  enrage_dmg: { tl: 'mon_idle_enrage', pal: 'mon_boss' },
  shield: { tl: 'mon_idle_shield', pal: 'mon_kim' },
  heal: { tl: 'mon_idle_heal', pal: 'mon_moc' },
};
/** Cue `enrage` (hết giờ, boss nổi cuồng) dùng cùng dấu hiệu với `enrage_dmg`. */
export const ENRAGE_KIND = 'enrage_dmg';

export interface MechSpec {
  timeline: FxTimeline;
  palette: string;
  /** Phát tại phe ta (xóa khiên) thay vì tại boss. */
  onMe: boolean;
}

/** Tra timeline của một loại cơ chế; undefined khi loại lạ (không phát gì). */
export function mechSpec(kind: string): MechSpec | undefined {
  const m = MECH[kind];
  const timeline = m ? MON_FX.get(m.tl) : undefined;
  return m && timeline ? { timeline, palette: m.pal, onMe: !!m.onMe } : undefined;
}

/** Phát dấu hiệu tại điểm (x, y mặt đất, z); actor cao hơn đất 1 m vì timeline đặt vòng sóng/decal ở offset −1. */
export function playMech(runner: FxRunner, kind: string, at: { x: number; y: number; z: number; yaw: number }): boolean {
  const s = mechSpec(kind);
  if (!s) return false;
  runner.startAt(s.timeline, { actor: { x: at.x, y: at.y + 1, z: at.z, yaw: at.yaw, model: {} }, palette: s.palette, tgt: null, mul: 1 });
  return true;
}

export const mechOnMe = (kind: string): boolean => MECH[kind]?.onMe === true;
