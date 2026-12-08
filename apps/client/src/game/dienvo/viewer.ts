// Chế độ Soi của Diễn Võ Trường (DV2-0c): MỘT đối tượng (chiêu / nhân vật / clip / quái / boss / món đồ) trên nền trung tính sáng có lưới đo + 1–3 hình nộm.
// Cách làm (spike, chọn (a)): chạy trên chính `IdleStage` của phòng tập với trận thử "đứng yên" do client dựng, KHÔNG dựng thực thể riêng:
//   - nhân vật/clip/món đồ/quái: trận thử bình thường (`buildRuns` của scene.ts) rồi chỉ giữ sự kiện vào sân (đợt, sinh) → mọi người đứng yên idle một giờ;
//   - chiêu: đúng đường phòng thử `lab` (`mockLab` ép chiêu, hình nộm không đánh); Lặp tắt = cắt nhật ký trước lần ra chiêu thứ hai;
//   - clip (DV2-2a): nhân vật của trận bị ẩn, hàng soi `ClipLab` (clipLab.ts) dựng ba model nhân vật cạnh nhau cùng chạy clip theo một playhead;
//   - quái (DV2-4a, monLab.ts): model của trận ẩn (`Entities.monSwap`, cả bảng tên + thanh máu), hàng soi `ClipLab` một model dựng từ skin của game
//     đứng trên bệ: danh sách clip thật ở Thanh tra, phát/tua/hòa như clip nhân vật, số đo từ hộp bao thật, khung camera game (bật/tắt).
// Nhờ vậy model, VFX, animation, Dừng/Bước/Tốc độ (eng.timeScale/stepLeft) đi nguyên đường ống của game. Bộ cảnh đo (sàn lưới, vòm, bệ, bóng người,
// thước) ở soiSet.ts; level bị ẩn trong lúc Soi và trả lại khi rời. Không gửi gì lên server, không đổi `packages/shared`.
import * as THREE from 'three/webgpu';
import { FX_TIMELINE, MONSTER, t } from '@dtl/content';
import { TICKS_PER_SEC, type IdleEvent } from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';
import type { DirectorPose } from '../idle/director';
import type { IdleRun } from '../idle/mock';
import type { AnimBench } from './anim';
import { LINEUP_GAP, modelOfPath, type LabModel } from './clipLab';
import { MON_G, MonBench, frameBox, gameCamDist, gameCamPose, gameProbe, monDef, soiFrameFov, type GameCam, type MonG } from './monLab';
import { clipsOf, heroKeyOf } from '../character/heroModels';
import { BASE_GUARD, BASE_IDLE } from '../character/skillClips';
import type { ClipMark } from './clipMarks';
import type { DvCamera } from './camera';
import type { DvFxBench } from './fxbench';
import { timelineIdsOf } from './layers';
import { DEFAULT_SCENARIO, DV_LEVEL_MAX, DV_PATHS, asDvPath, buildRuns, skillIds, type DvPath } from './scene';
import { clipNamesOf } from './library';
import { dvSelection, type DvKind, type DvSel } from './selection';
import { HUMAN_H, SoiSet } from './soiSet';
import { axisTicks, type AxisRect, type AxisTick } from './axes';
import { WoodDummies } from './woodDummy';
import { MonStrike, STRIKE_SIDE, strikeRows } from './monStrike';
import { applyFeel, FEEL_DEFAULT, type FeelOpts, type FeelPart, type FeelTarget } from './monFeel';
import { refTargetBuild, type AtkKind } from './monAttack';
import { addDevTick } from './ticks';
import type { Transport } from './transport';
import { tuneRegistry } from '../../base/tune';

/** Cấp của nhân vật mẫu trong Soi (mở hết chiêu, khớp cây Chiêu của Thư viện). */
export const SOI_LEVEL = DV_LEVEL_MAX;
/** Trận đứng yên kéo dài một giờ (tick mô phỏng). */
export const HOLD_TICKS = 3600 * TICKS_PER_SEC;
/** Chưa chọn gì: Kiếm tu đứng trên sân đo. */
export const DEFAULT_SEL: DvSel = { kind: 'char', id: 'kiem_tu' };

const asPath = (v: string | undefined): DvPath => asDvPath(v);
const isFoeKind = (k: DvKind): boolean => k === 'monster' || k === 'boss';

/** Trận "đứng yên": chỉ giữ sự kiện vào sân (đợt, sinh; bỏ phe địch nếu `keepFoes` = false), bỏ mọi đòn; kéo dài `HOLD_TICKS`. */
export function freezeRun(run: IdleRun, keepFoes: boolean): IdleRun {
  const events: IdleEvent[] = run.result.events.filter((e) => e.e === 'wave' || (e.e === 'spawn' && (keepFoes || e.a === 0)));
  // sự kiện cuối không làm gì (`mark` thiếu mục tiêu) chỉ để kéo dài nhật ký: trận không "kết thúc", không hiện Thắng/Bại
  events.push({ t: HOLD_TICKS, e: 'mark' });
  const { hold: _hold, ...rest } = run;
  return { ...rest, result: { ...run.result, events } };
}

/** Các lần phe ta ra chiêu `skill` (giây phát lại) và độ trễ từ lúc ra chiêu tới mốc trúng đầu (neo `hit` của timeline FX). */
export function castTimes(run: IdleRun, skill: string): { casts: number[]; hitDelay: number } {
  const ev = run.result.events;
  const casts: number[] = [];
  let hitDelay = -1;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]!;
    if (e.e !== 'cast' || e.a !== 0 || e.s !== skill) continue;
    casts.push(e.t / TICKS_PER_SEC);
    if (hitDelay < 0) {
      const h = ev.slice(i + 1).find((x) => x.e === 'hit' && x.a === 0 && x.s === skill);
      if (h) hitDelay = (h.t - e.t) / TICKS_PER_SEC;
    }
  }
  return { casts, hitDelay: Math.max(0, hitDelay) };
}

/** Lặp tắt: bỏ mọi sự kiện từ lần ra chiêu thứ hai, rồi đứng yên tới hết giờ. */
export function onceRun(run: IdleRun, skill: string): IdleRun {
  const ev = run.result.events;
  let n = 0;
  const cut = ev.findIndex((e) => e.e === 'cast' && e.a === 0 && e.s === skill && ++n === 2);
  const kept = cut < 0 ? ev.filter((e) => e.e !== 'end') : ev.slice(0, cut).filter((e) => e.e !== 'end');
  return { ...run, result: { ...run.result, events: [...kept, { t: HOLD_TICKS, e: 'mark' }] } };
}

/** `warn` = vạch báo của quái (màu cảnh báo của địch), `skew` = dải vàng độ lệch khung trúng ↔ sát thương (DV2-4b). */
export type TrackTone = 'gold' | 'jade' | 'ink' | 'warn' | 'skew';
/** Mốc trên một hàng track (DV2-2a: clip): giây trên TRỤC (đã cộng `t0` của hàng). */
export interface DvMark extends Omit<ClipMark, 'kind'> {
  /** `dmg` = khung sát thương của sim, `tele` = vạch báo kín (đòn của quái, DV2-4b). */
  kind: ClipMark['kind'] | 'dmg' | 'tele';
  key: string;
}
export interface DvTrackRow {
  key: string;
  label: string;
  /** Mốc bắt đầu và thời lượng (giây, tính từ lúc ra chiêu / đầu clip). */
  t0: number;
  dur: number;
  tone: TrackTone;
  /** Loại sự kiện timeline FX (icon của track; chiêu) — không có ở clip/quái. */
  type?: string;
  /** Mốc TRÚNG / CHẠM ĐẤT (clip); bấm để tua tới. */
  marks?: DvMark[];
  /** DV2-3b (bàn thử FX): chỉ số sự kiện trong `events` của timeline (chọn/sửa được), mọi lần phát (neo `hit` × mốc trúng), bậc chất lượng không phát. */
  idx?: number;
  segs?: { t0: number; dur: number }[];
  skip?: boolean;
}

/** Nhãn model của hàng soi clip. */
export const labModelName = (g: LabModel): string => t(`dienvo.anim.model.${g}`);

/**
 * Hàng track của hàng soi clip (thuần, test được): mỗi model một hàng clip A (+ một hàng clip B khi hòa), mốc gắn theo hàng. `name` = nhãn model
 * đứng trước tên clip (rỗng = chỉ tên clip: hàng soi một quái, DV2-4a).
 */
export function clipTrackRows<K extends string = LabModel>(
  st: { clip: string; blend: { clip: string; dur: number; at: number } | null; models: { g: K; ready: boolean; hasA: boolean; hasB: boolean; durA: number; durB: number }[] },
  marks: readonly { g: K; a: readonly ClipMark[]; b: readonly ClipMark[] }[],
  dataDur: (g: K, clip: string) => number,
  name: (g: K) => string = labModelName as unknown as (g: K) => string,
): DvTrackRow[] {
  const rows: DvTrackRow[] = [];
  const b = st.blend;
  const pre = (g: K): string => (name(g) ? `${name(g)} · ` : '');
  for (const m of st.models) {
    const mk = marks.find((x) => x.g === m.g);
    const durA = m.durA || dataDur(m.g, st.clip);
    const endA = b ? Math.min(durA, b.at + b.dur) : durA;
    const missing = m.ready && !m.hasA;
    rows.push({
      key: `a:${m.g}`,
      label: `${pre(m.g)}${st.clip}${missing ? ` · ${t('dienvo.anim.no_clip')}` : ''}`,
      t0: 0,
      dur: Math.max(0.05, endA),
      tone: missing ? 'ink' : 'gold',
      marks: (mk?.a ?? []).filter((x) => x.t <= endA + 1e-6).map((x, i) => ({ ...x, key: `a:${m.g}:${i}` })),
    });
    if (b) {
      const durB = m.durB || dataDur(m.g, b.clip);
      rows.push({
        key: `b:${m.g}`,
        label: `${pre(m.g)}${b.clip}${m.ready && !m.hasB ? ` · ${t('dienvo.anim.no_clip')}` : ''}`,
        t0: b.at,
        dur: Math.max(0.05, durB),
        tone: 'jade',
        marks: (mk?.b ?? []).map((x, i) => ({ ...x, key: `b:${m.g}:${i}` })),
      });
    }
  }
  return rows;
}

/** Thanh thời gian của đối tượng đang soi (Phát FX: sự kiện sửa được, DV2-3b; còn lại chỉ đọc). */
export interface DvTrack {
  kind: DvKind;
  /** Độ dài trục (giây). */
  dur: number;
  /** Playhead (giây trên trục). */
  t: number;
  rows: DvTrackRow[];
  /** Hàng đang phát (quái: clip đòn đã chọn). */
  active: string;
  /** Kéo playhead được (tua). */
  scrub: boolean;
  /** Có mốc (hiện chú giải: trúng = dữ liệu, chạm đất = suy). */
  marks?: boolean;
  /** DV2-3b: hàng là sự kiện sửa được của bàn thử FX (chọn, kéo, mắt/solo/khóa qua `DvFxEdit`). */
  edit?: boolean;
  /** Đoạn lặp xem trước đang bật (giây trên trục). */
  span?: { a: number; b: number } | null;
}

const durOf = (e: object): number => {
  const o = e as { dur?: number; life?: number; ms?: number };
  return Math.max(0.05, o.dur ?? o.life ?? (o.ms !== undefined ? o.ms / 1000 : 0.1));
};
const toneOf = (type: string): TrackTone =>
  type === 'mesh' || type === 'kiem' || type === 'trail' || type === 'bolt' ? 'gold' : type === 'decal' || type === 'particles' || type === 'particle' || type === 'impact' ? 'jade' : 'ink';

/** Hàng track của chiêu: mỗi sự kiện của timeline FX chính (`__aaa` trước) thành một thanh theo mốc/thời lượng; neo `hit` cộng độ trễ tới mốc trúng. */
export function skillTrack(skill: string, hitDelay: number): DvTrackRow[] {
  const id = timelineIdsOf(skill)[0];
  const tl = id ? FX_TIMELINE.get(id) : undefined;
  return (tl?.events ?? [])
    .map((e, i) => {
      const o = e as { type: string; t?: number; from?: string; shape?: string };
      const t0 = Math.max(0, (o.from === 'start' ? 0 : hitDelay) + (o.t ?? 0));
      return { key: `e${i}`, label: o.shape ? `${o.type} · ${o.shape}` : o.type, t0, dur: durOf(e), tone: toneOf(o.type), type: o.type };
    })
    .sort((a, b) => a.t0 - b.t0);
}

/** Id quái của lựa chọn quái/boss: id trong monsters.json, id Ải Chủ (`IDLE_BOSSES`, như mục Thư viện) hoặc `<Ải>:<Tầng>`. */
export async function monsterOf(sel: DvSel): Promise<string> {
  if (MONSTER.get(sel.id)) return sel.id;
  const idle = await import('@dtl/content/idle');
  const m = /^(.+):(\d+)$/.exec(sel.id);
  const b = idle.IDLE_BOSSES.find((x) => x.id === sel.id || (!!m && x.stage === m[1] && x.tier === Number(m[2])));
  if (b) return b.enemy;
  throw new Error(t('dienvo.err.monster', { id: sel.id }));
}

/** Nhân vật ra chiêu khi soi (theo `owner`; mọi nhân vật cùng bộ chiêu Kiếm tu, không có thì Kiếm tu). */
async function ownerOfSkill(skill: string, owner: string | undefined): Promise<DvPath> {
  if (owner) return asPath(owner);
  for (const p of DV_PATHS) if ((await skillIds(p, SOI_LEVEL)).includes(skill)) return p;
  return 'kiem_tu';
}

/**
 * Mẫu Soi của mỗi loại đối tượng (Kiểm toàn bộ, `pnpm shots dienvo`), đều là mục có trong Thư viện: chiêu đầu của Kiếm tu, clip đứng của Kiếm tu
 * (`base_idle`, chưa có thì thế thủ `base_guard`),
 * Sói Xám, Ải Chủ đầu tiên, bản vẽ trang bị đầu tiên (chưa hiện được: ghi chú "sắp có").
 */
export async function soiSample(k: DvKind, clips: readonly string[] = clipNamesOf('kiem_tu').map((c) => c.name)): Promise<DvSel> {
  switch (k) {
    case 'skill':
      return { kind: k, id: (await skillIds('kiem_tu', SOI_LEVEL))[0] ?? '', owner: 'kiem_tu' };
    case 'clip':
      return { kind: k, id: [BASE_IDLE, BASE_GUARD].find((c) => clips.includes(c)) ?? clips[0] ?? BASE_GUARD, owner: 'kiem_tu' };
    case 'monster':
      return { kind: k, id: 'mon_soi_xam' };
    case 'boss': {
      const idle = await import('@dtl/content/idle');
      return { kind: k, id: idle.IDLE_BOSSES[0]?.id ?? '' };
    }
    case 'item': {
      const idle = await import('@dtl/content/idle');
      return { kind: k, id: idle.IDLE_BLUEPRINTS[0]?.id ?? '' };
    }
    default:
      return DEFAULT_SEL;
  }
}

export interface SoiPlan {
  run: IdleRun;
  casts: number[];
  hitDelay: number;
  rows: DvTrackRow[];
  /** Ẩn nhân vật mình (soi quái/món đồ). */
  hidePlayer: boolean;
  note: '' | 'item' | 'scene';
  /** Id quái (monsters.json) khi soi quái/Ải Chủ, '' khi khác. */
  monster: string;
}

/** Dựng trận cho lựa chọn (thuần dữ liệu, test được). `fx` = chiêu ở chế độ Phát FX (DV2-3a): chỉ người ra chiêu đứng yên, hình nộm + FX do bàn thử dựng. */
export async function soiPlan(sel: DvSel, o: { dummies: number; loop: boolean; fx?: boolean }): Promise<SoiPlan> {
  const base = { ...DEFAULT_SCENARIO, level: SOI_LEVEL, dummies: Math.max(1, Math.min(3, o.dummies)) };
  if (sel.kind === 'skill' && o.fx) {
    const path = await ownerOfSkill(sel.id, sel.owner);
    const [r] = await buildRuns({ ...base, arena: 'dummy', path, skill: '' });
    return { run: freezeRun(r!, false), casts: [], hitDelay: 0, rows: [], hidePlayer: false, note: '', monster: '' };
  }
  if (sel.kind === 'skill') {
    const path = await ownerOfSkill(sel.id, sel.owner);
    const [r] = await buildRuns({ ...base, arena: 'dummy', path, skill: sel.id });
    const { casts, hitDelay } = castTimes(r!, sel.id);
    return { run: o.loop ? r! : onceRun(r!, sel.id), casts, hitDelay, rows: skillTrack(sel.id, hitDelay), hidePlayer: false, note: '', monster: '' };
  }
  if (isFoeKind(sel.kind)) {
    const monster = await monsterOf(sel);
    const [r] = await buildRuns({ ...base, arena: 'monster', monster, count: 1, hostile: false, hpLock: true });
    return { run: freezeRun(r!, true), casts: [], hitDelay: 0, rows: [], hidePlayer: true, note: '', monster };
  }
  const path = asPath(sel.kind === 'char' ? sel.id : sel.owner);
  const [r] = await buildRuns({ ...base, arena: 'dummy', path, skill: '' });
  const item = sel.kind === 'item';
  // clip (DV2-2a): nhân vật của trận ẩn, hàng soi `ClipLab` đứng thay
  return { run: freezeRun(r!, !item), casts: [], hitDelay: 0, rows: [], hidePlayer: item || sel.kind === 'clip', note: item ? 'item' : sel.kind === 'scene' ? 'scene' : '', monster: '' };
}

type Pt = { x: number; z: number };
const unit = (x: number, z: number): Pt => {
  const d = Math.hypot(x, z) || 1;
  return { x: x / d, z: z / d };
};
const rot = (v: Pt, a: number): Pt => ({ x: v.x * Math.cos(a) - v.z * Math.sin(a), z: v.x * Math.sin(a) + v.z * Math.cos(a) });
/**
 * Khung Soi chiêu (thuần, test được): điểm giữa và bề rộng cần thấy của tuyến người ra chiêu `me` → các mục tiêu `pts` (vị trí thật); mục tiêu xa hơn
 * `FOLLOW_MAX` m kéo về trần theo hướng của nó. Bề rộng đo dọc hướng `face` (tuyến người → hình nộm), không âm.
 */
export function skillFrame(me: Pt, pts: readonly Pt[], face: Pt, cap = FOLLOW_MAX): { mid: Pt; span: number } {
  let lo = 0;
  let hi = 0;
  let side = 0;
  for (const q of pts) {
    let dx = q.x - me.x;
    let dz = q.z - me.z;
    const d = Math.hypot(dx, dz);
    if (d > cap) {
      dx *= cap / d;
      dz *= cap / d;
    }
    const along = dx * face.x + dz * face.z;
    lo = Math.min(lo, along);
    hi = Math.max(hi, along);
    side = Math.max(side, Math.abs(dx * face.z - dz * face.x));
  }
  const c = (lo + hi) / 2;
  return { mid: { x: me.x + face.x * c, z: me.z + face.z * c }, span: Math.max(hi - lo, side * 2) };
}

/** Hướng nhìn → yaw của `DirectorPose` (camera nhìn về (sin yaw, cos yaw)). */
const yawOf = (look: Pt): number => Math.atan2(look.x, look.z);
/** Bên phải màn hình khi nhìn theo `look` (quy ước freeCam: yaw π nhìn −z thì phải là +x). */
const rightOf = (look: Pt): Pt => ({ x: -look.z, z: look.x });

const FOV = 40;
/** Nắng Soi: lệch bên so với hướng camera và độ cao (rad). */
const SUN_SIDE = 0.7;
const SUN_ELEV = 0.87;
/** Soi chiêu ở Trận mô phỏng: camera bám vị trí THẬT của mục tiêu (bị đẩy lùi 8–12 m vẫn trong khung), mượt theo tốc độ này (1/s), mục tiêu xa hơn trần (m) tính như ở trần. */
const FOLLOW_RATE = 3;
export const FOLLOW_MAX = 16;
const FIT = 2 * Math.tan(((FOV / 2) * Math.PI) / 180);

/** Ô sân so với canvas: `hf` = cao ô / cao canvas (FOV dọc tính theo cả canvas), `aspect` = rộng/cao của ô. */
export interface CellFit {
  hf: number;
  aspect: number;
}
/** Khoảng cách camera để hộp rộng `w` × cao `h` (mét) vừa ô sân. */
export function fitDist(w: number, h: number, c: CellFit): number {
  const hf = Math.max(0.2, Math.min(1, c.hf));
  return Math.max(h / (FIT * hf), w / (FIT * hf * Math.max(0.5, c.aspect)));
}

export class DvViewer {
  active = false;
  /** Lựa chọn đang hiện (null = mặc định `DEFAULT_SEL`). */
  sel: DvSel | null = null;
  /** Số hình nộm (1–3) cho nhân vật/clip/chiêu. */
  dummies = 1;
  /** Lặp: chiêu ra liên tục / clip lặp; tắt = một lần rồi đứng. */
  loop = true;
  /** Lưới đo trên sàn + trục số mét (nút lưới ở góc ô sân, DV2-V). */
  grid = true;
  error = '';
  note: SoiPlan['note'] = '';
  /** Đang dựng trận cho lựa chọn mới. */
  busy = false;
  private set: SoiSet | null = null;
  /** Hình nộm gỗ thay hình quái thử khi soi nhân vật/clip/chiêu (DV2-V). */
  private wood: WoodDummies | null = null;
  /** Điểm 0 của trục số mét (đối tượng soi) và độ cao sàn ở đó. */
  private readonly subj = { x: 0, y: 0, z: 0 };
  private plan: SoiPlan | null = null;
  private seq = 0;
  private hide: { o: THREE.Object3D; v: boolean }[] = [];
  private grassWas: boolean | null = null;
  private tagsWas = false;
  private offSel: (() => void) | null = null;
  private offTick: (() => void) | null = null;
  private readonly subs = new Set<() => void>();
  private framed = '';
  /** Quái đang soi (DV2-4a, monLab.ts): hàng soi clip một model + số đo + thử khung; null khi soi loại khác. */
  private mon: MonBench | null = null;
  /** Nút "Đánh" của quái đang soi (DV2-4b, monStrike.ts): ActionSim cục bộ + vạch báo + viền vùng thật + hình nộm làm bia. */
  private strike: MonStrike | null = null;
  /** Vừa đánh (để về idle khi hết cảnh giữ) và khung camera của đòn (giữ tới khi đổi quái). */
  private strikeWas = false;
  private atkFrame = '';
  /** Thử cảm giác trúng đòn (DV2-4b): giá trị thử khựng / chí mạng / nặng / hệ số đẩy. */
  feelOpts: FeelOpts = { ...FEEL_DEFAULT };
  /** Khung camera game (DV2-4a): bật thì camera Soi khóa vào tư thế camera trận thật (`frameCam`), ô sân vẽ khung 16:9. */
  frameOn = false;
  frameCam: GameCam = 'horde';
  /** Phòng camera (DV2-6b): quái đứng xa tâm khung chừng này mét theo hướng nhìn (tâm khung = người chơi), 0 = tâm khung là quái. */
  frameAhead = 0;
  private offTune: (() => void) | null = null;
  private monSel: DvSel | null = null;
  /** Hướng nhìn của camera Soi ở quái (yaw), để thử khung cùng phía. */
  private foeYaw = 0;
  /** Tư thế camera do Soi đặt lần gần nhất (bám mục tiêu); người dùng xoay/kéo/lăn camera thì thôi bám tới lần dựng khung kế. */
  private auto: { tx: number; tz: number; ty: number; dist: number } | null = null;
  private readonly foeAt = new THREE.Vector3();
  /** Hướng nắng của game lúc bật Soi (trả lại khi rời); Soi đặt nắng phía trước-chếch của khung camera (DV2-2b). */
  private sunWas: THREE.Vector3 | null = null;
  /** Ô sân so với canvas (mount nối với `DvViewOffset.fit`); mặc định cả canvas 16:9. */
  cellFit: () => CellFit = () => ({ hf: 1, aspect: 16 / 9 });
  /** Bàn thử FX (DV2-3a, mount gắn): chiêu ở chế độ Phát FX phát timeline thẳng qua `FxRunner`; Trận mô phỏng dùng nó để làm nóng shader. */
  fx: DvFxBench | null = null;

  constructor(
    private readonly eng: Game,
    private readonly stage: IdleStage,
    private readonly cam: DvCamera,
    private readonly anim: AnimBench,
    private readonly time: Transport,
  ) {}

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  /** Mẫu Soi của loại `k` (cho agent/công cụ: `__dienvo.viewer.sample`). */
  sample(k: DvKind): Promise<DvSel> {
    return soiSample(k);
  }

  /** Lựa chọn thật sự đang soi. */
  get shown(): DvSel {
    return this.sel ?? DEFAULT_SEL;
  }

  /** Chiêu đang soi ở chế độ Phát FX (bàn thử đang hiện). */
  get fxOn(): boolean {
    return !!this.fx?.active && this.shown.kind === 'skill';
  }

  /** Đổi chế độ Soi của chiêu: Phát FX ↔ Trận mô phỏng (dựng lại lựa chọn). */
  setFxMode(m: 'fx' | 'sim'): void {
    if (!this.fx || this.fx.mode === m) return;
    this.fx.setMode(m);
    if (this.shown.kind === 'skill') void this.show(this.sel);
    this.emit();
  }

  /** Bật Soi: dựng bộ cảnh đo, ẩn level, nghe lựa chọn, Lặp của Thanh thời gian đi qua Soi. */
  activate(): void {
    if (this.active) return;
    this.active = true;
    const font = getComputedStyle(document.documentElement).getPropertyValue('--u-font-head').trim() || 'serif';
    this.set = new SoiSet((m) => t('dienvo.ruler.m', { n: m }), font);
    this.set.setGrid(this.grid);
    this.eng.scene.add(this.set.group);
    this.wood = new WoodDummies(3);
    this.eng.scene.add(this.wood.group);
    // quái thử của nhân vật/clip/chiêu = hình nộm: ẩn model + bảng tên + thanh máu, hình nộm gỗ đứng thay (mô phỏng giữ nguyên).
    // Soi quái (DV2-4a): quái của trận cũng ẩn hẳn (cả bảng tên/thanh máu bay cao do `height` của model khối tạm): hàng soi `MonBench` đứng thay.
    this.eng.ents.monSwap = () => this.active;
    this.captureWorld();
    this.sunWas = this.eng.env?.sunDir.clone() ?? null;
    this.tagsWas = this.eng.ents.tagsHidden;
    this.offTick = addDevTick(this.eng, (dt) => this.tick(dt));
    this.offSel = dvSelection.on((s) => void this.show(s));
    this.time.loopCtl = { get: () => this.loop, set: (on) => this.setLoop(on) };
    this.time.emit();
    // tua / bấm mốc trên hàng soi clip: Dừng để playhead đứng đúng chỗ
    this.anim.lab.onSeek = () => this.time.setPaused(true);
    this.anim.lab.loop = this.loop;
    // phòng camera (DV2-6b): núm `cam.*` đổi → thử khung lại ngay (khung camera vẽ mỗi khung nên tự theo)
    this.offTune =
      tuneRegistry?.on((g) => {
        if (!g.startsWith('cam.')) return;
        this.mon?.refit();
        this.emit();
      }) ?? null;
    void this.show(dvSelection.get());
  }

  /** Tắt Soi: trả level, camera, animation, Lặp về như cũ (Phát lại dựng trận kịch bản sau đó). */
  deactivate(): void {
    if (!this.active) return;
    this.active = false;
    this.seq++;
    this.offTick?.();
    this.offSel?.();
    this.offTune?.();
    this.offTick = this.offSel = this.offTune = null;
    for (const h of this.hide) h.o.visible = h.v;
    this.hide = [];
    this.fx?.close();
    if (this.grassWas !== null) this.eng.grass?.setEnabled(this.grassWas);
    this.grassWas = null;
    this.eng.ents.tagsHidden = this.tagsWas;
    if (this.sunWas) this.eng.env?.sunDir.copy(this.sunWas);
    this.sunWas = null;
    this.set?.dispose();
    this.set = null;
    this.wood?.dispose();
    this.wood = null;
    this.eng.ents.monSwap = null;
    this.dropMon();
    setSoiAttr(false);
    this.frameOn = false;
    this.anim.release();
    this.anim.lab.stop();
    this.anim.lab.onSeek = null;
    this.cam.set(null);
    this.stage.loop = true;
    this.time.loopCtl = null;
    this.time.emit();
    this.emit();
  }

  /** Ẩn các lớp của level (địa hình, phòng Sandbox, cây, cỏ, mây, trời…) để chỉ còn sàn đo; nhớ trạng thái để trả lại. */
  private captureWorld(): void {
    const e = this.eng;
    const objs: (THREE.Object3D | null | undefined)[] = [
      e.terrain?.group,
      e.vdWonders?.group,
      e.props?.group,
      e.farBackdrop?.mesh,
      e.butterflies?.mesh,
      e.breakables?.group,
      e.beacons?.mesh,
      e.godRays?.mesh,
      e.env?.cloudSea?.group,
      e.env?.sky,
      ...e.gateDiscs,
      ...e.levelObjs,
    ];
    this.hide = objs.filter((o): o is THREE.Object3D => !!o).map((o) => ({ o, v: o.visible }));
    if (e.grass) {
      this.grassWas = (e.grass as unknown as { enabled?: boolean }).enabled ?? true;
      e.grass.setEnabled(false);
    }
  }

  /** Soi lựa chọn `sel` (null = mặc định). Lựa chọn mới hơn đè lựa chọn đang dựng. */
  async show(sel: DvSel | null): Promise<void> {
    if (!this.active) return;
    const my = ++this.seq;
    this.sel = sel;
    this.busy = true;
    this.emit();
    try {
      const s = sel ?? DEFAULT_SEL;
      const fxMode = s.kind === 'skill' && this.fx?.mode === 'fx';
      const plan = await soiPlan(s, { dummies: this.dummies, loop: this.loop, fx: fxMode });
      if (my !== this.seq || !this.active) return;
      // chiêu: làm nóng shader của timeline game phát TRƯỚC khi trận chạy (lần ra chiêu đầu không khựng vì biên dịch)
      if (s.kind === 'skill') await this.fx?.warmSkill(s.id);
      if (my !== this.seq || !this.active) return;
      this.plan = plan;
      this.error = '';
      this.note = plan.note;
      const k = this.shown.kind;
      this.anim.release();
      this.anim.setSubject(isFoeKind(k) ? 'foe' : 'me');
      if (k === 'clip') this.anim.lab.start(this.shown.id, modelOfPath(this.shown.owner));
      else this.anim.lab.stop();
      if (plan.monster) this.useMon(plan.monster);
      else this.dropMon();
      setSoiAttr(isFoeKind(k));
      this.eng.ents.tagsHidden = k !== 'skill';
      // chiêu Lặp: trận thử lặp lại khi hết; còn lại đứng yên một giờ
      this.stage.loop = k === 'skill' && this.loop;
      this.stage.next = async () => plan.run;
      this.stage.start(plan.run);
      this.framed = '';
      if (fxMode && this.fx) {
        this.fx.loop = this.loop;
        await this.fx.open(s.id, s.owner ?? '');
      } else this.fx?.close();
    } catch (e) {
      if (my !== this.seq) return;
      this.error = e instanceof Error ? e.message : String(e);
    }
    this.busy = false;
    this.emit();
  }

  /** Quái `id` vào hàng soi (giữ hàng cũ nếu cùng con: chọn lại = về idle, đầu clip). */
  private useMon(id: string): void {
    // phòng camera (DV2-6b): bàn đo này thuộc lựa chọn nào (Ải Chủ `ac_*` dùng model quái khác id)
    this.monSel = this.shown;
    if (this.mon?.id !== id) {
      this.dropMon();
      const m = new MonBench(this.eng.scene, monDef(id), gameProbe(this.eng));
      // tua / bấm mốc: Dừng để playhead đứng đúng chỗ (như hàng soi clip nhân vật)
      m.lab.onSeek = () => this.time.setPaused(true);
      m.lab.setLoop(this.loop);
      m.lab.onChange(() => this.emit());
      m.ahead = this.frameAhead;
      this.mon = m;
      const st = new MonStrike(this.eng, m, this.shown.kind === 'boss' || !!m.def.boss, refTargetBuild);
      st.onChange(() => this.emit());
      this.strike = st;
      this.atkFrame = '';
      this.strikeWas = false;
      void st.prepare().then(
        () => this.emit(),
        () => undefined,
      );
    }
    this.strike?.stop();
    this.mon!.play();
  }

  private dropMon(): void {
    this.strike?.dispose();
    this.strike = null;
    this.mon?.dispose();
    this.mon = null;
  }

  /** Bộ "Đánh" của quái đang soi (DV2-4b; null khi soi loại khác). */
  get monStrike(): MonStrike | null {
    return this.strike;
  }

  /** Bấm "Đánh": quái đang soi tung đòn `kind` lên hình nộm (tắt khung camera game, bỏ Dừng để thấy cả đòn). */
  async fireStrike(kind?: AtkKind): Promise<boolean> {
    const s = this.strike;
    if (!s) return false;
    if (this.frameOn) this.setFrame(false);
    const ok = await s.fire(kind);
    if (ok) this.time.setPaused(false);
    this.emit();
    return ok;
  }

  /**
   * Thử cảm giác trúng đòn (DV2-4b): phần `part` lên quái đang soi (`mon`: đẩy ra xa hình nộm khi vừa đánh, không thì ra xa camera) hoặc hình nộm gỗ
   * (`dummy`: hiện ở chỗ bia của đòn, đẩy ra xa quái). Cả bộ trên quái thì phát thêm clip trúng đòn của model. false khi chưa soi quái / model chưa có.
   */
  feel(target: FeelTarget, part: FeelPart, o: Partial<FeelOpts> = {}): boolean {
    const m = this.mon;
    const st = this.strike;
    if (!m) return false;
    const opts = { ...this.feelOpts, ...o };
    if (target === 'dummy') {
      if (!st) return false;
      st.showDummy();
      applyFeel(st.dummyHit, part, { x: Math.sin(st.yaw), z: Math.cos(st.yaw) }, opts);
      this.time.setPaused(false);
      return true;
    }
    const v = m.view;
    if (!v?.hit) return false;
    const away = st?.active ? { x: -Math.sin(st.yaw), z: -Math.cos(st.yaw) } : { x: Math.sin(this.foeYaw), z: Math.cos(this.foeYaw) };
    const clip = applyFeel(v.hit, part, away, opts) ? m.skin?.clips.hit : undefined;
    if (clip && m.lab.clipsOf(MON_G).some((c) => c.name === clip)) m.play(clip);
    this.time.setPaused(false);
    return true;
  }

  /** Hàng soi quái đang hiện (DV2-4a; null khi soi loại khác). */
  get monBench(): MonBench | null {
    return this.mon;
  }

  /** Lựa chọn mà bàn đo quái hiện tại được dựng cho (null = chưa có). */
  get monFor(): DvSel | null {
    return this.mon ? this.monSel : null;
  }

  /** Phát clip `clip` của quái đang soi (nút ▶ ở danh sách clip của Thanh tra). */
  playMon(clip: string): void {
    const m = this.mon;
    if (!m) return;
    m.play(clip);
    this.time.setPaused(false);
    this.emit();
  }

  /** Bật/tắt khung camera game, chọn camera (Biển Quái 26 m · Chơi tay 12 m · Phát lại 20 m). Tắt thì camera Soi về khung mặc định. */
  setFrame(on: boolean, cam: GameCam = this.frameCam): void {
    this.frameOn = on;
    this.frameCam = cam;
    if (!on) this.framed = '';
    this.emit();
  }

  /**
   * Khung camera game trong ô sân (phần ô: tâm ở giữa ô), nhãn + kết quả thử khung; null khi tắt. Soi quái: thử khung theo mẫu đỉnh của model;
   * loại khác (phòng camera DV2-6b): khung tâm vào nhân vật, `fits` null (không có số đo tràn khung).
   */
  frameView(): { w: number; h: number; cam: GameCam; dist: number; fits: boolean | null; fill: number } | null {
    if (!this.active || !this.frameOn) return null;
    const b = frameBox(this.cellFit().aspect);
    const m = this.mon;
    if (!m || !isFoeKind(this.shown.kind)) return { ...b, cam: this.frameCam, dist: gameCamDist(this.frameCam), fits: null, fill: 0 };
    const f = m.fits[this.frameCam];
    return { ...b, cam: this.frameCam, dist: m.dists[this.frameCam] ?? gameCamDist(this.frameCam), fits: f ? f.fits : null, fill: f?.fill ?? 0 };
  }

  /** Phòng camera (DV2-6b): quái đứng xa tâm khung `m` mét (0–20) khi thử khung; thử lại ngay. */
  setFrameAhead(m: number): void {
    this.frameAhead = Math.max(0, Math.min(20, Number.isFinite(m) ? m : 0));
    if (this.mon) {
      this.mon.ahead = this.frameAhead;
      this.mon.refit();
    }
    this.emit();
  }

  /** Đặt camera Soi đúng tư thế camera game `pose`, FOV rộng hơn để khung 16:9 nằm gọn giữa ô sân. */
  private applyGameFrame(pose: DirectorPose): void {
    const fit = this.cellFit();
    const box = frameBox(fit.aspect);
    if (!this.cam.freeCam) this.cam.set('free');
    const f = this.cam.freeCam;
    if (f) Object.assign(f.pose, pose, { fov: soiFrameFov(pose.fov, fit.hf, box.h) });
    this.framed = 'game';
  }

  /** Đo lại hộp bao + thử khung ở tư thế đang hiện (nút Đo lại). */
  remeasure(): void {
    this.mon?.remeasure();
    this.emit();
  }

  /** Phát lại từ đầu (nút Phát lại của Thanh thời gian ở Soi). */
  async restart(): Promise<void> {
    const p = this.plan;
    if (!this.active || !p) return;
    if (this.fxOn) return this.fx!.fire();
    this.stage.start(p.run);
    if (this.shown.kind === 'clip') this.anim.lab.rewind();
    this.mon?.lab.rewind();
  }

  setLoop(on: boolean): void {
    this.loop = on;
    this.anim.lab.setLoop(on);
    this.mon?.lab.setLoop(on);
    if (this.fxOn) this.fx!.loop = on;
    else if (this.shown.kind === 'skill') void this.show(this.sel);
    else if (this.shown.kind === 'clip') this.anim.lab.rewind();
    else if (this.mon) this.mon.lab.rewind();
    else if (on) void this.restart();
    this.emit();
  }

  setDummies(n: number): void {
    this.dummies = Math.max(1, Math.min(3, Math.round(n)));
    void this.show(this.sel);
  }

  /** Mỗi khung (sau `ents.update`): giữ level ẩn, đặt bộ cảnh đo theo đối tượng, khung camera lần đầu, ép clip. */
  private tick(dt: number): void {
    const set = this.set;
    if (!this.active || !set) return;
    for (const h of this.hide) h.o.visible = false;
    this.eng.ents.ring.visible = false;
    const plan = this.plan;
    const me = this.eng.ents.players.get(this.eng.sid);
    if (me && plan?.hidePlayer) me.model.root.visible = false;
    const pl = this.stage.player;
    const a = pl.ent(0);
    const foe = pl.ents.find((e) => e.side === 'B' && e.visible);
    const k = this.shown.kind;
    const foeMode = isFoeKind(k) && !!foe;
    const c = foeMode ? foe!.home : (a?.home ?? { x: 0, z: 0 });
    const gy = groundAt(c.x, c.z);
    set.place(c.x, gy, c.z);
    this.subj.x = c.x;
    this.subj.y = gy;
    this.subj.z = c.z;
    // hướng nhìn mặc định: từ phía trước-bên của nhân vật (nhìn về địch), hoặc thẳng mặt quái
    const face = a && foe ? unit(foe.home.x - a.home.x, foe.home.z - a.home.z) : { x: 0, z: -1 };
    let height = HUMAN_H;
    let radius = 1;
    if (foeMode) {
      const look = { x: face.x, z: face.z }; // camera đứng phía nhân vật, nhìn về quái
      const right = rightOf(look);
      const home = foe!.home;
      this.foeAt.set(home.x, groundAt(home.x, home.z), home.z);
      this.foeYaw = yawOf(look);
      const m = this.mon;
      const st = this.strike;
      if (m) {
        // đòn (DV2-4b): quái quay về hình nộm đứng chếch `STRIKE_SIDE` khỏi trục camera, về bên trái (bóng người 1,75 m đứng bên phải bệ)
        const cs = Math.cos(STRIKE_SIDE);
        const sn = Math.sin(STRIKE_SIDE);
        const toward = unit(-look.x * cs - right.x * sn, -look.z * cs - right.z * sn);
        st?.tick(dt, { x: home.x, y: this.foeAt.y, z: home.z }, yawOf(toward));
        const busy = !!st?.active;
        if (this.strikeWas && !busy) m.play();
        this.strikeWas = busy;
        if (busy && st?.zoneNow) this.atkFrame = `${this.seq}:atk:${st.kind}`;
        // hàng soi quái đứng đúng chỗ quái của trận, quay mặt về phía camera (như quái nhìn người chơi; đang đánh: về hình nộm); quái bay giữ độ bay của dữ liệu
        m.lab.place(home.x, this.foeAt.y + (m.def.hover ?? 0), home.z, busy ? yawOf(toward) : yawOf({ x: -look.x, z: -look.z }), right);
        m.tick(dt, this.foeAt.y, home, this.foeYaw, st?.drive() ?? null);
      }
      const size = m?.size ?? null;
      const ready = !!size;
      height = ready ? Math.max(0.3, size.top) : Math.max(0.5, (m?.def.scale ?? 1) * 1.6);
      radius = Math.max(0.9, (ready ? size.radius : (m ? Math.max(0.6, m.def.scale * 0.6) : 0.8)) * 1.15);
      set.setFoe({ x: home.x, y: this.foeAt.y, z: home.z, height, radius, right, top: ready ? size.top : 0 });
      const zn = this.strike?.zoneNow ?? null;
      if (this.atkFrame && zn && !this.frameOn) {
        // vừa đánh: khung bao quái + hình nộm + vùng sát thương, nhìn chếch xuống để thấy vạch báo / viền vùng trên sàn
        const d = this.strike!.dummyAt() ?? home;
        const x0 = Math.min(home.x, d.x, zn.x - zn.r);
        const x1 = Math.max(home.x, d.x, zn.x + zn.r);
        const z0 = Math.min(home.z, d.z, zn.z - zn.r);
        const z1 = Math.max(home.z, d.z, zn.z + zn.r);
        const span = Math.max(x1 - x0, z1 - z0);
        const h = Math.max(height, HUMAN_H);
        this.frame(this.atkFrame, () => ({ tx: (x0 + x1) / 2, tz: (z0 + z1) / 2, ty: Math.min(1.4, h * 0.4), dist: fitDist(span + 1, h + 0.6, this.cellFit()) * 1.1, yaw: yawOf(look), pitch: 0.62 }));
      } else if (this.frameOn && ready) {
        // khung camera game: camera Soi đứng ĐÚNG chỗ camera trận thật, FOV rộng hơn để khung 16:9 của game nằm gọn giữa ô sân
        // `ty` của tư thế tính từ mặt sân: sân khấu tự cộng độ cao mặt đất ở điểm nhìn (`IdleStage.camera`)
        // Ải Chủ / tinh anh cao: khung đã áp khung boss như camera game (bossFrame.ts)
        this.applyGameFrame(gameCamPose(this.frameCam, home, this.foeYaw, 0, this.mon?.camTop(groundAt(home.x, home.z)) ?? 0, this.frameAhead));
      } else
        this.frame(`${this.seq}:${ready ? height.toFixed(2) : '-'}`, () => {
          // hộp: từ mép trái bệ tới thước đo (bóng người ở +r+0.9, thước +0.55, chữ số ~0.5), cao tới đỉnh thước
          const w = radius * 2 + 1.95;
          const h = Math.ceil(Math.max(height, HUMAN_H) * 2) / 2 + 0.5;
          const off = 0.975;
          return { tx: home.x + right.x * off, tz: home.z + right.z * off, ty: h * 0.48, dist: fitDist(w, h, this.cellFit()) * 1.18 + radius, yaw: yawOf(look), pitch: 0.18 };
        });
    } else {
      set.setFoe(null);
      if (a && this.fxOn) {
        // Phát FX: hình nộm của bàn thử trước mặt nhân vật (hàng/vòng cung); nhìn ngang tuyến người → hình nộm như Trận mô phỏng
        const o = this.fx!.opts;
        const me = this.eng.ents.players.get(this.eng.sid);
        const yaw = me?.yaw ?? 0;
        const fwd = { x: Math.sin(yaw), z: Math.cos(yaw) };
        const far = o.dist + (Math.ceil(o.count / 10) - 1) * 1.6;
        const span = Math.min(10, o.count) * 1.6;
        const side = rot(fwd, Math.PI / 2);
        // một bia: nhìn ngang tuyến; nhiều bia: chếch 3/4 từ sau lưng nhân vật, cao hơn, để hàng/vòng cung không chồng lên nhau theo chiều sâu
        const many = o.count > 1;
        const look = many ? unit(side.x * 0.6 - fwd.x, side.z * 0.6 - fwd.z) : unit(side.x - fwd.x * 0.45, side.z - fwd.z * 0.45);
        const mid = { x: a.home.x + fwd.x * far * 0.5, z: a.home.z + fwd.z * far * 0.5 };
        this.frame(`${this.seq}:fx:${o.count}:${o.layout}:${o.dist}`, () => ({ tx: mid.x, tz: mid.z, ty: 1, dist: Math.max(6, fitDist(Math.max(far + 3, span), 2.6, this.cellFit()) * 1.1), yaw: yawOf({ x: -look.x, z: -look.z }), pitch: many ? 0.5 : 0.3 }));
      } else if (a) {
        if (k === 'skill' && !foe) {
          // hình nộm chưa vào sân (đợt đầu): chờ để khung cả tuyến người → hình nộm
        } else if (k === 'skill' && foe) {
          // chiêu: nhìn ngang tuyến người → hình nộm, hơi từ phía trước
          const look = unit(rot(face, Math.PI / 2).x - face.x * 0.45, rot(face, Math.PI / 2).z - face.z * 0.45);
          // khung bao chỗ đứng (home) của nhân vật + vị trí VẼ thật của từng mục tiêu (bị đẩy lùi thì camera lùi theo, mượt, có trần FOLLOW_MAX);
          // nhân vật theo home, không theo model: cận chiến lao tới hình nộm rồi quay về
          const pts = pl.ents
            .filter((e) => e.side === 'B' && e.visible)
            .map((e) => {
              const at = this.eng.ents.monsters.get(`i${e.idx}`)?.model.root.position;
              return { x: at?.x ?? e.x, z: at?.z ?? e.z };
            });
          const box = skillFrame(a.home, pts.length ? pts : pl.ents.filter((e) => e.side === 'B').map((e) => e.home), face);
          const fit = (): { tx: number; tz: number; ty: number; dist: number } => ({ tx: box.mid.x, tz: box.mid.z, ty: 1, dist: Math.max(6, fitDist(box.span + 3, 2.6, this.cellFit()) * 1.1) });
          this.frame(`${this.seq}:skill`, () => ({ ...fit(), yaw: yawOf({ x: -look.x, z: -look.z }), pitch: 0.26 }));
          this.follow(dt, fit());
        } else if (k === 'clip') {
          // hàng soi clip (DV2-2a): model xếp ngang trước mặt hình nộm, hướng như nhân vật của trận; camera gần chính diện để không che nhau
          const lab = this.anim.lab;
          const n = lab.visible().length;
          const yaw = me ? me.model.root.rotation.y : Math.atan2(face.x, face.z);
          const right = rightOf({ x: -face.x, z: -face.z });
          lab.place(a.home.x, groundAt(a.home.x, a.home.z), a.home.z, yaw, right);
          const from = rot(face, 0.22);
          const w = (n - 1) * LINEUP_GAP + 1.6;
          this.frame(`${this.seq}:clip:${n}`, () => ({ tx: a.home.x, tz: a.home.z, ty: 0.95, dist: fitDist(w, HUMAN_H * 1.3, this.cellFit()) + 0.4, yaw: yawOf({ x: -from.x, z: -from.z }), pitch: 0.12 }));
        } else if (k === 'item') {
          // món đồ (DV2-5b): nhân vật ẩn, khung rộng quanh chỗ đứng để thấy viên đồ nảy ra 0,9–1,6 m và chân cột sáng khi bấm thử rơi
          const from = rot(face, 0.6);
          this.frame(`${this.seq}:item`, () => ({ tx: a.home.x, tz: a.home.z, ty: 1.1, dist: fitDist(4.2, 3.2, this.cellFit()) + 0.6, yaw: yawOf({ x: -from.x, z: -from.z }), pitch: 0.22 }));
        } else {
          // nhân vật: chân dung 3/4 trước mặt
          const from = rot(face, 0.6);
          this.frame(`${this.seq}`, () => ({ tx: a.home.x, tz: a.home.z, ty: 0.95, dist: fitDist(1.6, HUMAN_H * 1.3, this.cellFit()) + 0.4, yaw: yawOf({ x: -from.x, z: -from.z }), pitch: 0.14 }));
        }
      }
    }
    // phòng camera (DV2-6b): soi nhân vật/clip/chiêu/món đồ với khung camera game bật → camera đứng đúng tư thế camera trận, tâm là nhân vật
    // (đè khung Soi vừa đặt ở trên; tắt khung thì `framed` rỗng nên khung Soi dựng lại)
    if (this.frameOn && !foeMode && a) this.applyGameFrame(gameCamPose(this.frameCam, a.home, yawOf(face), 0));
    // hình nộm gỗ ở chỗ quái thử (theo vị trí vẽ của model: bị đẩy lùi thì hình nộm lùi theo), mặt hướng về nhân vật; soi quái: bia của nút Đánh
    const wood = this.wood;
    if (wood) {
      wood.begin();
      if (!isFoeKind(k) && a) {
        for (const e of pl.ents) {
          if (e.side !== 'B' || !e.visible) continue;
          const at = this.eng.ents.monsters.get(`i${e.idx}`)?.model.root.position;
          const x = at?.x ?? e.x;
          const z = at?.z ?? e.z;
          wood.place(x, groundAt(x, z), z, a.x, a.z);
        }
      } else if (foeMode) {
        const d = this.strike?.dummy();
        if (d) wood.place(d.x, groundAt(d.x, d.z), d.z, d.fx, d.fz);
      }
      wood.end();
    }
    if (k === 'clip') this.anim.lab.tick(dt);
  }

  /** Căn tâm: đặt lại camera về khung mặc định của đối tượng ở khung kế (nút ⌖ ở góc ô sân). */
  reframe(): void {
    this.framed = '';
  }

  /** Bật/tắt lưới đo trên sàn + trục số mét. */
  setGrid(on: boolean): void {
    this.grid = on;
    this.set?.setGrid(on);
    this.emit();
  }

  /** Vạch trục số mét cho ô sân `cell` (tọa độ trang); rỗng khi Soi tắt hoặc tắt lưới. */
  axes(cell: AxisRect): AxisTick[] {
    if (!this.active || !this.set || !this.grid) return [];
    const r = this.eng.renderer.domElement.getBoundingClientRect();
    return axisTicks(this.eng.camera, r, cell, this.subj.y, this.subj);
  }

  /** Đặt camera tự do theo khung của đối tượng, mỗi `key` một lần (người dùng xoay/zoom sau đó thì giữ). */
  private frame(key: string, pose: () => { tx: number; tz: number; ty: number; dist: number; yaw: number; pitch: number }): void {
    if (this.framed === key) return;
    this.framed = key;
    this.cam.set('free');
    const f = this.cam.freeCam;
    if (!f) return;
    const p = pose();
    Object.assign(f.pose, p, { fov: FOV });
    this.auto = { tx: f.pose.tx, tz: f.pose.tz, ty: f.pose.ty, dist: f.pose.dist };
    this.frontSun(p.yaw);
  }

  /**
   * Nắng của Soi (DV2-2b): từ phía camera của khung vừa đặt, chếch ~40° sang bên, cao ~50° như nắng ngày; đối tượng sáng rõ mặt trước thay vì
   * ngược sáng theo hướng nắng của level. Chỉ đổi `env.sunDir` trong lúc Soi (trả lại khi rời), không đổi ánh sáng game.
   */
  private frontSun(yaw: number): void {
    const env = this.eng.env;
    if (!env || !this.sunWas) return;
    const L = this.sunWas.length() || 260;
    const cs = rot({ x: -Math.sin(yaw), z: -Math.cos(yaw) }, SUN_SIDE);
    const el = SUN_ELEV;
    env.sunDir.set(cs.x * Math.cos(el) * L, Math.sin(el) * L, cs.z * Math.cos(el) * L);
  }

  /** Bám mượt tư thế đích (chỉ điểm nhìn + khoảng cách; giữ hướng nhìn) khi camera còn đúng như Soi đặt; người dùng đã chỉnh camera thì thôi. */
  private follow(dt: number, to: { tx: number; tz: number; ty: number; dist: number }): void {
    const f = this.cam.freeCam;
    const a = this.auto;
    if (!f || !a) return;
    const p = f.pose;
    if (Math.abs(p.tx - a.tx) > 1e-3 || Math.abs(p.tz - a.tz) > 1e-3 || Math.abs(p.ty - a.ty) > 1e-3 || Math.abs(p.dist - a.dist) > 1e-3) {
      this.auto = null;
      return;
    }
    const k = 1 - Math.exp(-Math.max(0, dt) * FOLLOW_RATE);
    p.tx += (to.tx - p.tx) * k;
    p.tz += (to.tz - p.tz) * k;
    p.ty += (to.ty - p.ty) * k;
    p.dist += (to.dist - p.dist) * k;
    this.auto = { tx: p.tx, tz: p.tz, ty: p.ty, dist: p.dist };
  }

  /** Nhãn đỉnh model trên trục (chữ DOM cạnh thước): vị trí trang + chữ "x,xx m"; null khi không soi quái hoặc chưa đo. */
  topTag(): { x: number; y: number; text: string } | null {
    const s = this.mon?.size;
    if (!this.active || !s || !isFoeKind(this.shown.kind) || !this.set) return null;
    const p = this.set.topAnchor();
    if (!p) return null;
    const r = this.eng.renderer.domElement.getBoundingClientRect();
    const v = p.project(this.eng.camera);
    if (v.z > 1) return null;
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, text: t('dienvo.mon.top_tag', { m: s.top.toFixed(2).replace('.', ',') }) };
  }

  /** Thanh thời gian của đối tượng đang soi. */
  track(): DvTrack {
    const k = this.shown.kind;
    const p = this.plan;
    if (this.fxOn) return this.fx!.track();
    if (k === 'skill' && p) {
      const dur = Math.max(1, ...p.rows.map((r) => r.t0 + r.dur));
      const now = this.stage.player.time;
      const last = [...p.casts].reverse().find((c) => c <= now);
      return { kind: k, dur, t: last === undefined ? 0 : Math.min(dur, now - last), rows: p.rows, active: '', scrub: true };
    }
    if (k === 'clip') {
      const lab = this.anim.lab;
      const st = lab.state();
      const rows = clipTrackRows(st, lab.marks(), (g, c) => clipsOf(heroKeyOf(g))[c]?.duration ?? 0);
      return { kind: k, dur: st.dur, t: st.t, rows, active: '', scrub: true, marks: true };
    }
    if (isFoeKind(k)) {
      const m = this.mon;
      const sk = this.strike;
      if (m && sk?.active && sk.result) {
        // đòn vừa đánh (DV2-4b): clip như sân khấu hẹn + mốc trúng, vạch báo (kín), sát thương của sim, dải vàng = độ lệch
        const tr = strikeRows(sk.result, (c) => m.lab.clipsOf(MON_G).find((x) => x.name === c)?.dur ?? 0, sk.t);
        return { kind: k, dur: tr.dur, t: Math.min(tr.dur, Math.max(0, sk.t)), rows: tr.rows, active: 'atk:clip', scrub: !sk.running, marks: true };
      }
      if (!m?.rigged) return { kind: k, dur: 1, t: 0, rows: [], active: '', scrub: false };
      const st = m.lab.state();
      const rows = clipTrackRows<MonG>(st, m.lab.marks(), () => 0, () => '').map((r) =>
        // quái chưa có mốc trúng trong dữ liệu cho clip này: ghi rõ (vạch báo + thời điểm sát thương là DV2-4b)
        r.key === `a:${MON_G}` && !r.marks?.length ? { ...r, label: `${r.label} · ${t('dienvo.mon.no_marks')}` } : r,
      );
      return { kind: k, dur: st.dur, t: st.t, rows, active: '', scrub: true, marks: rows.some((r) => !!r.marks?.length) };
    }
    return { kind: k, dur: 1, t: 0, rows: [], active: '', scrub: false };
  }

  /** Kéo playhead tới `t` giây trên trục. Clip: tua (dừng clip ở đó). Chiêu: chạy tới mốc đó của lần ra chiêu gần nhất bằng Bước (tự dừng). */
  scrub(t: number): void {
    const k = this.shown.kind;
    if (this.fxOn) return this.fx!.scrub(t);
    if (k === 'clip') this.anim.lab.seek(t);
    else if (isFoeKind(k) && this.strike?.active && this.strike.result) {
      this.strike.seek(t);
      this.time.setPaused(true);
    } else if (isFoeKind(k) && this.mon) this.mon.lab.seek(t);
    else if (k === 'skill' && this.plan) {
      const p = this.plan;
      const now = this.stage.player.time;
      const last = [...p.casts].reverse().find((c) => c <= now);
      if (last !== undefined && last + t >= now) this.time.step(Math.round((last + t - now) * 60));
      else if (p.casts.length) {
        this.stage.start(p.run);
        this.time.step(Math.max(1, Math.round((p.casts[0]! + t) * 60)));
      }
    }
  }

  dispose(): void {
    this.deactivate();
    this.subs.clear();
  }
}

/** Thuộc tính `data-dv-soi` của body (shell.css): soi quái thì ẩn thanh máu DOM của sân khấu (bay cao theo model khối tạm). */
function setSoiAttr(foe: boolean): void {
  const b = typeof document === 'undefined' ? null : document.body;
  if (!b) return;
  if (foe) b.dataset.dvSoi = 'foe';
  else delete b.dataset.dvSoi;
}

