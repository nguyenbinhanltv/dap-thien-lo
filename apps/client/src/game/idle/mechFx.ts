// Dấu hiệu nhìn + nghe cho cơ chế Ải Chủ của trận idle (nhật ký `mech`, cue `enrage`): timeline `data/fx/mon_idle_<kind>.json`
// (tools/vfx/gen-fx-idle-mech.py) phát bằng FxRunner.startAt tại boss (hoặc tại người bị xóa khiên). HPL2: đỏ/cam chỉ cho dấu báo của địch.
import { FX_TIMELINE, METHOD_SKILLS, MON_FX, SKILLS } from '@dtl/content';
import type { FxTimeline } from '@dtl/shared';
import type { FxCaster, FxRunner, FxTarget } from '../fx/fxTimeline';

/** Timeline theo khóa trong cả hai bảng (chiêu người chơi/hit và quái); undefined khi chưa có: mọi chỗ gọi đều lùi về hiệu ứng cũ, không lỗi. */
export const lookupFx = (key: string): FxTimeline | undefined => FX_TIMELINE.get(key) ?? MON_FX.get(key);

/** Timeline cơ chế Ải Chủ kiểu mới (VFX Thủy Mặc): có thì dùng, không thì `mon_idle_*` cũ. Phát tại boss; `buff_purge` thêm hướng tới người chơi. */
const MECH_V2: Readonly<Record<string, string>> = {
  summon: 'fx_mech_summon',
  buff_purge: 'fx_mech_buff_purge',
  enrage_dmg: 'fx_mech_enrage',
  shield: 'fx_mech_shield',
  heal: 'fx_mech_heal',
};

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
  /** Timeline kiểu mới: phát tại boss, hướng tới người chơi (`tgt`) khi `toward`. */
  toward: boolean;
}

/** Tra timeline của một loại cơ chế; undefined khi loại lạ (không phát gì). */
export function mechSpec(kind: string): MechSpec | undefined {
  const m = MECH[kind];
  if (!m) return undefined;
  const v2 = lookupFx(MECH_V2[kind] ?? '');
  if (v2) return { timeline: v2, palette: m.pal, onMe: false, toward: kind === 'buff_purge' };
  const timeline = MON_FX.get(m.tl);
  return timeline ? { timeline, palette: m.pal, onMe: !!m.onMe, toward: false } : undefined;
}

/** Phát dấu hiệu tại điểm (x, y mặt đất, z); actor cao hơn đất 1 m vì timeline đặt vòng sóng/decal ở offset −1. */
export function playMech(runner: FxRunner, kind: string, at: { x: number; y: number; z: number; yaw: number }, toward?: FxTarget): boolean {
  const s = mechSpec(kind);
  if (!s) return false;
  runner.startAt(s.timeline, { actor: { x: at.x, y: at.y + 1, z: at.z, yaw: at.yaw, model: {} }, palette: s.palette, tgt: s.toward && toward ? toward : null, mul: 1 });
  return true;
}

/** Cơ chế này phát tại phe ta (xóa khiên kiểu cũ) thay vì tại boss. */
export const mechOnMe = (kind: string): boolean => mechSpec(kind)?.onMe === true;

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

/** Khóa timeline kiểu mới của chiêu kéo dài (VFX Thủy Mặc): tư thế theo hướng tu, trận/hiện thân theo id chiêu (bỏ tiền tố `skl_`). */
export const stanceFxKey = (path: string | undefined): string => `fx_stance_${path ?? ''}`;
export const formationFxKey = (skill: string): string => `fx_formation_${skill.replace(/^skl_/, '')}`;
export const summonFxKey = (skill: string): string => `fx_summon_${skill.replace(/^skl_/, '')}`;

/** Số giây dựng trận (`formation.arm`) trước khi phát tác; 0 với chiêu khác. */
export function armOf(skill: string): number {
  const d = [...SKILLS, ...METHOD_SKILLS].find((s) => s.id === skill) as { formation?: { arm?: number } } | undefined;
  return d?.formation?.arm ?? 0;
}
/** Số hiện thân của chiêu `summon` (≥ 1). */
export function summonCountOf(skill: string): number {
  const d = [...SKILLS, ...METHOD_SKILLS].find((s) => s.id === skill) as { summon?: { count?: number } } | undefined;
  return Math.max(1, d?.summon?.count ?? 1);
}

/** Một hiệu ứng kéo dài đang chạy (bám theo `actor`, tắt bằng `drop`). */
export interface Held {
  sid: string;
  actor: FxCaster;
  /** Lệch so với chủ (vòng quanh hiện thân); null = đứng yên tại chỗ dựng (trận). */
  off: { r: number; a0: number } | null;
  /** Để lặp (timeline chỉ phát một lượt ≤ vài giây, chiêu kéo dài 8–12 s): timeline + bảng màu + chu kỳ (giây thật) + tuổi lượt hiện tại. */
  timeline: FxTimeline;
  palette: string;
  period: number;
  age: number;
}

/** Chu kỳ lặp của một timeline kéo dài: mốc kết thúc muộn nhất của hình/hạt (t + dur), kẹp [0,8; 3,6] giây. */
export function loopPeriod(tl: FxTimeline): number {
  let end = 0;
  for (const e of tl.events) {
    const x = e as { type: string; t?: number; dur?: number; life?: number };
    if (x.type === 'mesh' || x.type === 'decal') end = Math.max(end, (x.t ?? 0) + (x.dur ?? 0));
  }
  return Math.min(3.6, Math.max(0.8, end));
}

/** Bật một timeline kéo dài tại (x, y mặt đất, z); undefined khi chưa có timeline (bên gọi lùi về nhịp chớp cũ). */
export function holdFx(runner: FxRunner, key: string, at: { x: number; y: number; z: number; yaw: number }, palette: string, off: Held['off'] = null): Held | undefined {
  const timeline = lookupFx(key);
  if (!timeline) return undefined;
  const actor: FxCaster = { x: at.x, y: at.y + 1, z: at.z, yaw: at.yaw, model: {} };
  return { sid: runner.startAt(timeline, { actor, palette, tgt: null, mul: 1 }), actor, off, timeline, palette, period: loopPeriod(timeline), age: 0 };
}

/** Phát chớp của chiêu kéo dài tại (x, y mặt đất, z); `palette` là khóa công pháp của người ra chiêu. `key` ghi đè khóa timeline (nhịp phát tác kiểu mới). */
export function playLinger(runner: FxRunner, kind: LingerKind, at: { x: number; y: number; z: number; yaw: number }, palette: string, key?: string): boolean {
  const timeline = (key ? lookupFx(key) : undefined) ?? MON_FX.get(LINGER_TL[kind]);
  if (!timeline) return false;
  runner.startAt(timeline, { actor: { x: at.x, y: at.y + 1, z: at.z, yaw: at.yaw, model: {} }, palette, tgt: null, mul: 1 });
  return true;
}
