// Dấu hiệu nhìn + nghe cho cơ chế Ải Chủ của trận idle (nhật ký `mech`, cue `enrage`): timeline `data/fx/mon_idle_<kind>.json`
// (tools/vfx/gen-fx-idle-mech.py) phát bằng FxRunner.startAt tại boss (hoặc tại người bị xóa khiên). HPL2: đỏ/cam chỉ cho dấu báo của địch.
import { METHOD_SKILLS, MON_FX, SKILLS } from '@dtl/content';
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

/** Chiêu kéo dài (hiện thân, trận, tư thế): mỗi nhịp sát thương/thời gian tư thế có chớp riêng, nhẹ hơn hẳn FX cast của chiêu. */
export type LingerKind = 'summon' | 'formation' | 'stance';
const LINGER = new Map<string, { kind: LingerKind; sec: number }>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) {
  if (s.kind === 'summon' || s.kind === 'formation' || s.kind === 'stance') LINGER.set(s.id, { kind: s.kind, sec: s.duration ?? 10 });
}
export const lingerOf = (skill: string | undefined): { kind: LingerKind; sec: number } | undefined => (skill ? LINGER.get(skill) : undefined);

/** Hướng pháp (niệm chiêu, không chém): dùng clip cast của v4 cho chiêu/tuyệt chiêu thay cho tư thế IK cầm kiếm. */
export const CASTER_PATHS: ReadonlySet<string> = new Set(['dan_su', 'hon_tu', 'cam_che_su', 'co_tu', 'loi_tu']);

const CAST_KIND = new Map<string, string>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) CAST_KIND.set(s.id, s.kind);

/**
 * Pose niệm (`V4_CAST_POSES`) cho một chiêu của hướng pháp: sát thương đơn/đường → cast_single; diện rộng, tuyệt chiêu, trận, hiện thân → cast_aoe;
 * hộ thân/hồi/khiên/tư thế/khiêu khích → cast_buff. Chiêu lướt (dash) và loại lạ: undefined (giữ động tác cũ).
 */
export function castPoseOf(skill: string | undefined, ult = false): string | undefined {
  if (!skill) return undefined;
  if (ult) return 'cast_aoe';
  switch (CAST_KIND.get(skill)) {
    case 'damage':
    case 'line':
      return 'cast_single';
    case 'aoe':
    case 'formation':
    case 'summon':
      return 'cast_aoe';
    case 'guard':
    case 'shield':
    case 'heal':
    case 'hot':
    case 'revive':
    case 'stance':
    case 'taunt':
      return 'cast_buff';
    default:
      return undefined;
  }
}

/** Bảng màu mặc định khi không rõ công pháp. */
export const LINGER_FALLBACK_PALETTE = 'lac_kiem_quyet';
/** Giây thật giữa hai lần phát nhịp tư thế (timeline dài ~2 s). */
export const STANCE_PERIOD = 2;

const LINGER_TL: Record<LingerKind, string> = { summon: 'mon_idle_summon_tick', formation: 'mon_idle_formation_tick', stance: 'mon_idle_stance' };

/** Phát chớp của chiêu kéo dài tại (x, y mặt đất, z); `palette` là khóa công pháp của người ra chiêu. */
export function playLinger(runner: FxRunner, kind: LingerKind, at: { x: number; y: number; z: number; yaw: number }, palette: string): boolean {
  const timeline = MON_FX.get(LINGER_TL[kind]);
  if (!timeline) return false;
  runner.startAt(timeline, { actor: { x: at.x, y: at.y + 1, z: at.z, yaw: at.yaw, model: {} }, palette, tgt: null, mul: 1 });
  return true;
}
