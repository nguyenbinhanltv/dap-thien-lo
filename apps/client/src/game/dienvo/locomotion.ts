// Phòng di chuyển của Diễn Võ Trường (DV2-2c, mô-đun Nhân vật): kịch bản lái tự động (chạy thẳng, quay 180°, vòng tròn, zigzag, thả diều, ra chiêu khi
// chạy chéo) trên `ActionSim` CỤC BỘ của Chơi tay / Biển Quái. Lái như người chơi: ý định chạy đi qua cần ảo (`actionStore.setStick`, đúng đường của
// phím WASD), chiêu qua ô chiêu (`pressSlot`); không sửa mô phỏng ngoài các núm phòng tập đã có (kéo về giữa sân, giấu/giữ quái, bất tử — như harness
// polish `c78/tool/harness.js`). Mỗi khung chạy đúng 1/60 s (Bước của thanh thời gian) nên cùng hạt giống cho cùng số đo; ghi `GaitLog` không cấp phát,
// số đo ở gait.ts. Kết quả: bảng tóm tắt + kênh thưa `loco.*` của bộ đo (A/B như mọi lần đo), dải đồ thị dưới ô sân, tờ ảnh bên hông (sideView.ts).
// Chỉ client, chỉ bản dev: không gửi gì lên server, không đổi packages/shared, không chỉnh số animation.
import * as THREE from 'three/webgpu';
import type { ActionSim } from '@dtl/shared';
import type { Game } from '../engine';
import type { CharacterView, LabAnimPort } from '../character/view';
import { ANIM_LAYERS, emptyGaitRead } from '../character/animLayers';
import { actionStore } from '../action/actionStore';
import { keysIntent, type ScreenIntent } from '../action/actionInput';
import type { Cue } from '../idle/replay';
import type { LiveSource } from '../action/liveSource';
import type { DvAction } from './action';
import type { Transport } from './transport';
import type { Probe, ProbeRun } from './probe';
import type { DvPresets, TuneSnap } from './presets';
import type { DvSideView } from './sideView';
import { addDevTick } from './ticks';
import {
  GAIT_SERIES,
  GaitLog,
  SERIES_UNIT,
  digest,
  mergeSummaries,
  seriesAt,
  steadyMask,
  summarize,
  type GaitDigest,
  type GaitSeries,
  type GaitSummary,
} from './gait';

/** Tổ hợp phím của một đoạn kịch bản (như harness: '' = thả tay). */
export type LocoKeys = '' | 'W' | 'WD' | 'D' | 'SD' | 'S' | 'SA' | 'A' | 'WA';
export interface LocoSeg {
  keys: LocoKeys;
  sec: number;
  /** Bấm ô chiêu (0..4) lúc bắt đầu đoạn. */
  cast?: number;
}
export interface LocoScript {
  id: string;
  segs: readonly LocoSeg[];
  /** Giấu quái (dời xa 60 m, đứng yên) — false = đánh thật với quái của trận. */
  hide: boolean;
  /** Đặt quái đầu tiên đứng yên cách 3,5 m về phía tây làm mục tiêu ngắm (harness `dummyEast`). */
  dummy: boolean;
  /** Có trong bộ Biển Quái (9 kịch bản, như harness chạy `MODE=horde`). */
  horde: boolean;
}

const RING: readonly LocoKeys[] = ['W', 'WD', 'D', 'SD', 'S', 'SA', 'A', 'WA'];
const S = (keys: LocoKeys, sec: number, cast?: number): LocoSeg => (cast === undefined ? { keys, sec } : { keys, sec, cast });
const castRow = (k: LocoKeys): LocoSeg[] => [0, 1, 2, 3, 4].map((s) => S(k, 0.9, s)).concat([S('', 0.6)]);

/** 13 kịch bản Chơi tay của harness polish #C78 (`drive.mjs`), cùng thứ tự, cùng thời lượng; `horde` đánh dấu 9 kịch bản của bộ Biển Quái. */
export const LOCO_SCRIPTS: readonly LocoScript[] = [
  { id: 'straight', segs: [S('W', 2.5), S('', 1.2)], hide: true, dummy: false, horde: true },
  { id: 'turn180', segs: [S('D', 1.2), S('A', 1.2), S('D', 0.8), S('', 0.8)], hide: true, dummy: false, horde: true },
  { id: 'circle', segs: [...RING, ...RING].map((k) => S(k, 0.25)).concat([S('', 0.6)]), hide: true, dummy: false, horde: true },
  {
    id: 'zigzag',
    segs: [0, 1, 2, 3].flatMap(() => [S('WD', 0.4), S('WA', 0.4)]).concat([S('', 0.6)]),
    hide: true,
    dummy: false,
    horde: true,
  },
  {
    id: 'fight',
    segs: [0, 1, 2, 3, 4].flatMap((s) => [S(RING[(s * 2) % 8]!, 0.5, s), S(RING[(s * 2 + 1) % 8]!, 0.7)]).concat([S('', 1)]),
    hide: false,
    dummy: false,
    horde: true,
  },
  { id: 'castAim', segs: castRow('W'), hide: true, dummy: true, horde: false },
  { id: 'castAimD', segs: castRow('D'), hide: true, dummy: true, horde: false },
  { id: 'castAimWD', segs: castRow('WD'), hide: true, dummy: true, horde: false },
  { id: 'kiteD', segs: [S('D', 3), S('', 0.5)], hide: true, dummy: true, horde: true },
  { id: 'kiteSD', segs: [S('SD', 3), S('', 0.5)], hide: true, dummy: true, horde: true },
  { id: 'kiteW', segs: [S('W', 3), S('', 0.5)], hide: true, dummy: true, horde: true },
  { id: 'kiteWD', segs: [S('WD', 3), S('', 0.5)], hide: true, dummy: true, horde: true },
  {
    id: 'castRing',
    segs: [...RING, ...RING].map((k, i) => S(k, 0.45, i % 2 === 0 ? (i / 2) % 5 : undefined)).concat([S('', 0.6)]),
    hide: true,
    dummy: true,
    horde: false,
  },
];

export const scriptOf = (id: string): LocoScript | undefined => LOCO_SCRIPTS.find((s) => s.id === id);
/** Bộ kịch bản của chế độ sân (Biển Quái: 9; Chơi tay: 13). */
export const scriptSet = (horde: boolean): LocoScript[] => LOCO_SCRIPTS.filter((s) => !horde || s.horde);
/** Số khung (60 Hz) của một đoạn / cả kịch bản (không kể lúc chờ đầu). */
export const segFrames = (sec: number): number => Math.round(sec * 60);
export const scriptFrames = (s: LocoScript): number => s.segs.reduce((a, g) => a + segFrames(g.sec), 0);

const CODES: Readonly<Record<string, string>> = { W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD' };
/** Phím → ý định màn hình, đúng hàm của bàn phím (`keysIntent`: chéo chuẩn hóa về 1). */
export function keyIntent(k: LocoKeys): ScreenIntent {
  return keysIntent(new Set([...k].map((c) => CODES[c]!)));
}

/** Chờ sau khi dựng lại trận trước khi lái (s mô phỏng): hết clip vào trận + camera bám xong. Harness chờ 1 s nhưng không dựng lại trận. */
export const SETTLE_SEC = 2.5;
/** Khung tối đa cho lúc chờ (Biển Quái chờ nướng VAT: mô phỏng chưa bước). */
const SETTLE_CAP = 60 * 40;
/** Kéo về giữa sân: (cx, cz + 8) như harness. */
const RECENTER_DZ = 8;
const DT_MS = 1000 / 60;

/** Một lần chạy (một kịch bản hoặc gộp cả bộ). */
export interface LocoRun {
  /** id kịch bản, hoặc 'all' / 'horde' khi gộp cả bộ. */
  id: string;
  /** Nhãn khe (A/B) hoặc ''. */
  slot: '' | 'A' | 'B';
  frames: number;
  summary: GaitSummary;
  digest: GaitDigest;
  /** Từng kịch bản (khi gộp). */
  per: { id: string; digest: GaitDigest; summary: GaitSummary }[];
  /** Kênh mỗi khung (NaN = khung không áp dụng), nối các kịch bản khi gộp. */
  series: Record<GaitSeries, Float32Array>;
  /** Giờ thật đã chạy (ms) và số khung mô phỏng đã bước. */
  ms: number;
  steps: number;
  horde: boolean;
}

export interface LocoProgress {
  id: string;
  frame: number;
  total: number;
  phase: 'settle' | 'run';
}

/** Một kênh (xương + thuộc tính) của mixer người chơi trong soát DV2-2b. */
export interface SkipBone {
  bone: string;
  prop: string;
  /** Số khung mixer KHÔNG ghi kênh này (kết quả trộn y hệt khung trước, hoặc không action nào dùng kênh). */
  skipped: number;
  /** Chuỗi bỏ ghi dài nhất (khung). */
  longest: number;
  /** Độ trôi lớn nhất của xương trong một chuỗi bỏ ghi ≥ `RUN_MIN` khung (° với quaternion, cm với position) và bước đơn lớn nhất trong chuỗi đó. */
  drift: number;
  jump: number;
  /** Phần trôi KHÔNG do một bước đơn (trôi − bước lớn nhất, lớn nhất qua các chuỗi): lớp cộng dồn trôi dần qua nhiều khung; lớp ghi tuyệt đối đổi một lần (vd. co ngón khi rút kiếm) thì ≈ 0. */
  creep: number;
}

/** Một tình huống soát: số khung mixer chạy, các kênh có bỏ ghi (xếp theo trôi dần giảm dần). */
export interface StillCase {
  id: string;
  /** true = chỉ đứng yên (cả lúc ra chiêu tại chỗ): xương không có lý do trôi dần ngoài clip, nên trôi dần trong chuỗi bỏ ghi = cộng dồn. */
  standing: boolean;
  frames: number;
  channels: number;
  bones: SkipBone[];
}

/** Kết quả soát DV2-2b: khung mixer không ghi xương có làm lớp sau mixer cộng dồn lên tư thế khung trước không. */
export interface StillReport {
  cases: StillCase[];
  /** Trôi dần lớn nhất trong chuỗi bỏ ghi ở các tình huống đứng yên + kênh. */
  creep: number;
  creepAt: string;
  accumulates: boolean;
}

/** Chuỗi bỏ ghi tối thiểu (khung) để tính trôi; ngưỡng trôi dần (° / cm) coi là cộng dồn. */
export const RUN_MIN = 10;
export const ACC_DRIFT = 1;

/** Theo dõi chuỗi khung bỏ ghi của từng kênh. Không cấp phát mỗi khung. */
export class SkipRuns {
  readonly skipped: Uint32Array;
  readonly longest: Uint32Array;
  readonly drift: Float64Array;
  readonly jump: Float64Array;
  readonly creep: Float64Array;
  private len: Uint32Array;
  private rd: Float64Array;
  private rj: Float64Array;

  constructor(readonly n: number) {
    this.skipped = new Uint32Array(n);
    this.longest = new Uint32Array(n);
    this.drift = new Float64Array(n);
    this.jump = new Float64Array(n);
    this.creep = new Float64Array(n);
    this.len = new Uint32Array(n);
    this.rd = new Float64Array(n);
    this.rj = new Float64Array(n);
  }

  /** Một khung của kênh `i`: `step` = đổi so với khung trước, `fromStart` = đổi so với đầu chuỗi. Trả true khi khung này MỞ chuỗi (người gọi chép giá trị đầu). */
  frame(i: number, skipped: boolean, step: number, fromStart: number): boolean {
    if (!skipped) {
      this.close(i);
      return false;
    }
    this.skipped[i]!++;
    if (this.len[i] === 0) {
      this.len[i] = 1;
      this.rd[i] = 0;
      this.rj[i] = 0;
      return true;
    }
    this.len[i]!++;
    if (step > this.rj[i]!) this.rj[i] = step;
    this.rd[i] = fromStart;
    return false;
  }

  /** Đóng mọi chuỗi đang mở (cuối tình huống). */
  end(): void {
    for (let i = 0; i < this.n; i++) this.close(i);
  }

  private close(i: number): void {
    const l = this.len[i]!;
    if (l === 0) return;
    if (l > this.longest[i]!) this.longest[i] = l;
    if (l >= RUN_MIN) {
      const d = this.rd[i]!;
      if (d > this.drift[i]!) {
        this.drift[i] = d;
        this.jump[i] = this.rj[i]!;
      }
      const c = Math.max(0, d - this.rj[i]!);
      if (c > this.creep[i]!) this.creep[i] = c;
    }
    this.len[i] = 0;
  }
}

/** Gom kết quả soát: trôi dần lớn nhất ở tình huống đứng yên quyết định có cộng dồn hay không. */
export function stillVerdict(cases: StillCase[]): StillReport {
  let creep = 0;
  let creepAt = '';
  for (const c of cases) {
    if (!c.standing) continue;
    for (const b of c.bones)
      if (b.creep > creep) {
        creep = b.creep;
        creepAt = `${c.id}:${b.bone}.${b.prop}`;
      }
  }
  return { cases, creep, creepAt, accumulates: creep > ACC_DRIFT };
}

export interface LocoDeps {
  eng: Game;
  act: DvAction;
  time: Transport;
  probe: Probe;
  presets: DvPresets;
  side: DvSideView;
  /** Nhân vật người chơi của trận (view có rig người). */
  me: () => CharacterView | null;
}

type Phase = 'settle' | 'run';
interface Job {
  script: LocoScript;
  phase: Phase;
  seg: number;
  left: number;
  settle: number;
  /** Chờ đúng chừng này khung (chế độ harness: 60 = 1 s, không dựng lại trận); 0 = chờ tới khi mô phỏng đủ `SETTLE_SEC`. */
  settleFrames: number;
  log: GaitLog;
  frame: number;
  recenter: boolean;
  done: (log: GaitLog) => void;
  fail: (e: Error) => void;
}

/** PRNG mulberry32 (hạt giống cố định): thay `Math.random` trong lúc lái để động tác ngẫu nhiên (biến thể nghỉ, VFX) lặp lại đúng. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EMPTY_SERIES = (): Record<GaitSeries, Float32Array> =>
  Object.fromEntries(GAIT_SERIES.map((k) => [k, new Float32Array(0)])) as Record<GaitSeries, Float32Array>;

/** Kênh mỗi khung của một nhật ký (gọi sau khi chạy xong: cần khung i+1). */
export function seriesOf(log: GaitLog): Record<GaitSeries, Float32Array> {
  const out = Object.fromEntries(GAIT_SERIES.map((k) => [k, new Float32Array(log.n)])) as Record<GaitSeries, Float32Array>;
  const mask = steadyMask(log);
  const v = {} as Record<GaitSeries, number>;
  const prev = { x: NaN, z: NaN };
  const steady = (j: number): boolean => mask[j] === 1;
  for (let i = 0; i < log.n; i++) {
    seriesAt(log, i, steady, v, prev);
    for (const k of GAIT_SERIES) out[k][i] = v[k];
  }
  return out;
}

function concatSeries(xs: readonly Record<GaitSeries, Float32Array>[]): Record<GaitSeries, Float32Array> {
  const out = EMPTY_SERIES();
  for (const k of GAIT_SERIES) {
    const n = xs.reduce((a, x) => a + x[k].length, 0);
    const f = new Float32Array(n);
    let o = 0;
    for (const x of xs) {
      f.set(x[k], o);
      o += x[k].length;
    }
    out[k] = f;
  }
  return out;
}

const f1 = (v: number, d = 1): string => (Number.isFinite(v) ? v.toFixed(d) : '–');
/** Hàng chỉ số của bảng tóm tắt (nhãn i18n `dienvo.loco.m.<id>`, giá trị đã định dạng). */
export const DIGEST_ROWS: readonly { id: string; get: (d: GaitDigest) => string }[] = [
  { id: 'slip', get: (d) => `${f1(d.slipR, 3)} | ${f1(d.slipL, 3)}` },
  { id: 'plant', get: (d) => `${f1(d.plantR, 0)}% | ${f1(d.plantL, 0)}%` },
  { id: 'clamp', get: (d) => `${d.clampN} · ${f1(d.clampPct)}%` },
  { id: 'drop', get: (d) => `${f1(d.dropMean, 2)} / ${f1(d.dropP95)} / ${f1(d.dropMax)}` },
  { id: 'lean', get: (d) => `${f1(d.leanFwd)}° / ${f1(d.leanBack)}°` },
  { id: 'pop', get: (d) => `${f1(d.popP99)}° / ${f1(d.popMax)}°` },
  { id: 'chest', get: (d) => `${f1(d.chestRun)}° / ${f1(d.chestRunMax, 0)}° · ${f1(d.chestStill)}°` },
  { id: 'blade', get: (d) => `${f1(d.bladeRun)}°` },
  { id: 'bob', get: (d) => `${f1(d.bobSd, 2)} / ${f1(d.bobP2p)} cm · ${f1(d.bobStep)} mm` },
  { id: 'frames', get: (d) => String(d.frames) },
];

/** Nhãn tiếng Việt của bảng markdown (agent/PR; không phải chuỗi hiển thị trong UI). */
const MD_LABEL: Readonly<Record<string, string>> = {
  slip: 'Trôi chân đứng R | L',
  plant: 'Tỉ lệ đứng R | L',
  clamp: 'Duỗi hết tầm (khung · %)',
  drop: 'Hạ hông tb / p95 / max (cm)',
  lean: 'Đổ thân tới / lùi',
  pop: 'Giật đổ p99 / max',
  chest: 'Ngực − mục tiêu khi chém chạy tb / max · đứng',
  blade: 'Lưỡi kiếm − mục tiêu (chạy)',
  bob: 'Nhún chậu sd / đỉnh-đáy · bước p99',
  frames: 'Số khung',
};

export function digestMarkdown(rows: readonly { name: string; d: GaitDigest | null }[]): string {
  const head = `| Chỉ số | ${rows.map((r) => r.name).join(' | ')} |`;
  const sep = `| --- |${rows.map(() => ' --- |').join('')}`;
  const body = DIGEST_ROWS.map((m) => `| ${MD_LABEL[m.id] ?? m.id} | ${rows.map((r) => (r.d ? m.get(r.d) : '–')).join(' | ')} |`);
  return [head, sep, ...body].join('\n') + '\n';
}

/** Phán bước Kiểm toàn bộ của phòng di chuyển (chạy thẳng): '' = qua, không thì mã lỗi ngắn. */
export function locoCheck(r: LocoRun | null): string {
  if (!r) return 'run';
  if (r.frames < segFrames(2.5)) return 'frames';
  if (r.steps < 60) return 'steps';
  if (!r.summary.slipR.n || !Number.isFinite(r.digest.slipR) || !Number.isFinite(r.digest.slipL)) return 'slip';
  if (!r.summary.bob.n || !Number.isFinite(r.digest.bobSd)) return 'bob';
  return '';
}

/**
 * Bản đủ của bước phòng di chuyển (DV2-6a): cả bộ kịch bản (`runAll`). Hỏng khi không chạy được, thiếu kịch bản so với `want`, hoặc mô phỏng không bước;
 * kịch bản có khung mà trôi chân không ra số (không có khung đứng ổn định) chỉ là cảnh báo `gait` (đếm số kịch bản).
 */
export function locoAllCheck(r: LocoRun | null, want: number): { why: string; gait: number } {
  if (!r) return { why: 'run', gait: 0 };
  if (r.per.length < want) return { why: `scripts:${r.per.length}/${want}`, gait: 0 };
  if (r.steps < 30 * want) return { why: 'steps', gait: 0 };
  const empty = r.per.filter((p) => !(p.digest.frames > 0));
  if (empty.length) return { why: `frames:${empty.map((p) => p.id).join(',')}`, gait: 0 };
  return { why: '', gait: r.per.filter((p) => !Number.isFinite(p.digest.slipR) && !Number.isFinite(p.digest.slipL)).length };
}

export class DvLoco {
  busy = false;
  progress: LocoProgress | null = null;
  a: LocoRun | null = null;
  b: LocoRun | null = null;
  /** Ghim A: lần chạy mới chỉ thay B. */
  pinned = false;
  /** Lỗi của lần chạy gần nhất (rỗng = ổn). */
  error = '';
  private job: Job | null = null;
  private dropTick: (() => void) | null = null;
  private readonly read = emptyGaitRead();
  private portOf: { view: CharacterView; port: LabAnimPort | null } | null = null;
  private readonly subs = new Set<() => void>();
  private dropChans: (() => void)[] = [];

  constructor(private readonly d: LocoDeps) {}

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  get horde(): boolean {
    return this.d.act.knobs.horde;
  }
  /** Kịch bản của chế độ sân hiện tại. */
  scripts(): LocoScript[] {
    return scriptSet(this.horde);
  }

  private port(): LabAnimPort | null {
    const v = this.d.me();
    if (!v) return null;
    if (this.portOf?.view !== v) this.portOf = { view: v, port: v.labAnim?.() ?? null };
    return this.portOf.port;
  }

  // ---- lái mỗi bước mô phỏng (DvAction.drive, trước khi mô phỏng đọc ý định) ----

  private readonly drive = (sim: ActionSim): void => {
    const j = this.job;
    const me = sim.ents[0];
    if (!j || !me) return;
    if (me.alive) me.hp = me.hpMax;
    if (j.recenter) {
      const ar = (this.d.act.stage.src.plan as { arena: { cx: number; cz: number } }).arena;
      me.x = ar.cx;
      me.z = ar.cz + RECENTER_DZ;
      j.recenter = false;
    }
    if (!j.script.hide) return;
    let first = true;
    for (const e of sim.ents) {
      if (e.team !== 1 || !e.alive) continue;
      // `busyUntil` là trường nội bộ của mô phỏng (như harness): quái bận mãi, không đi/đánh
      (e as unknown as { busyUntil: number }).busyUntil = 1e9;
      if (j.script.dummy && first) {
        e.x = me.x - 3.5;
        e.z = me.z;
        e.visible = true;
        e.hp = e.hpMax;
        first = false;
        continue;
      }
      e.x = me.x + 60 + (e.idx % 7);
      e.z = me.z + 60 + Math.floor(e.idx / 7);
    }
  };

  /** Cue `cast` của người chơi (idx 0): ghi khung, chiêu, hướng ngắm (mục tiêu nếu có, không thì hướng thân) như harness. */
  private readonly cues = (cues: readonly Cue[], src: LiveSource): void => {
    const j = this.job;
    if (!j || j.phase !== 'run') return;
    const me = src.sim.ents[0];
    if (!me) return;
    for (const c of cues) {
      if (c.k !== 'cast' || c.idx !== 0) continue;
      const t = c.target >= 0 && c.target !== 0 ? src.sim.ents[c.target] : null;
      const aim = t ? Math.atan2(t.x - me.x, t.z - me.z) : me.yaw;
      j.log.casts.push({ frame: j.log.n, skill: c.skill, aim, step: src.steps });
    }
  };

  private applySeg(j: Job): void {
    const g = j.script.segs[j.seg]!;
    actionStore.setStick(g.keys ? keyIntent(g.keys) : null);
    if (g.cast !== undefined) actionStore.pressSlot(g.cast);
    j.left = segFrames(g.sec);
  }

  /** Mỗi khung (sau ents.update, trước vẽ): ghi khung vừa chạy, chuyển đoạn, xin thêm một Bước 1/60 s. */
  private readonly tick = (): void => {
    const j = this.job;
    if (!j) return;
    const src = this.d.act.stage.src;
    if (j.phase === 'settle') {
      j.settle++;
      if (j.settleFrames ? j.settle >= j.settleFrames : src.steps >= Math.round(SETTLE_SEC * 30)) {
        j.phase = 'run';
        j.seg = 0;
        this.applySeg(j);
      } else if (j.settle > SETTLE_CAP) {
        j.fail(new Error('loco: trận không bắt đầu'));
        return;
      }
    } else {
      const p = this.port();
      const g = p?.gait ? p.gait(this.read) : this.read;
      if (!p?.gait) this.read.ok = false;
      const sm = src.sim.ents[0];
      j.log.push(g, !!sm?.moving, src.steps, DT_MS, j.frame * DT_MS);
      j.frame++;
      if (--j.left <= 0) {
        j.seg++;
        if (j.seg >= j.script.segs.length) {
          j.done(j.log);
          return;
        }
        this.applySeg(j);
      }
    }
    if (this.progress) {
      this.progress.phase = j.phase;
      this.progress.frame = j.frame;
    }
    this.d.time.step(1);
  };

  /**
   * Chạy một kịch bản thô (không tóm tắt): dựng lại trận cùng hạt giống, chờ, lái, trả nhật ký. `cont` (chế độ harness): KHÔNG dựng lại trận, chỉ
   * kéo về giữa sân rồi chờ 1 s như `drive.mjs` (kịch bản nối tiếp kịch bản trước).
   */
  private async drive1(script: LocoScript, cont = false): Promise<GaitLog> {
    const { act, time } = this.d;
    if (!cont) {
      // cùng hạt giống mỗi kịch bản: trận dựng lại + `Math.random` lặp lại
      Math.random = seeded(7);
      await act.restart();
    }
    const log = new GaitLog();
    // móc cue có sẵn (nhật ký sự kiện trận DV2-6b) vẫn nhận cue trong lúc chạy kịch bản, trả lại khi xong
    const prevCues = act.stage.devCues;
    return new Promise<GaitLog>((resolve, reject) => {
      const end = (): void => {
        this.dropTick?.();
        this.dropTick = null;
        this.job = null;
        act.drive = null;
        act.stage.devCues = prevCues;
        actionStore.setStick(null);
      };
      this.job = {
        script,
        phase: 'settle',
        seg: 0,
        left: 0,
        settle: 0,
        settleFrames: cont ? 60 : 0,
        log,
        frame: 0,
        recenter: true,
        done: (l) => {
          end();
          resolve(l);
        },
        fail: (e) => {
          end();
          reject(e);
        },
      };
      this.progress = { id: script.id, frame: 0, total: scriptFrames(script), phase: 'settle' };
      act.drive = this.drive;
      act.stage.devCues = prevCues
        ? (c, src) => {
            this.cues(c, src);
            prevCues(c, src);
          }
        : this.cues;
      actionStore.setStick(null);
      this.dropTick = addDevTick(this.d.eng, this.tick);
      time.step(1);
    });
  }

  /** Bao một lượt chạy: tắt tự lái, đặt Tự động như harness (giấu quái = tắt), khôi phục khi xong. */
  private async session<T>(hide: boolean, f: () => Promise<T>): Promise<T> {
    if (this.busy) throw new Error('loco: đang chạy');
    const { act, time } = this.d;
    if (!act) throw new Error('loco: chỉ có ở Chơi tay / Biển Quái');
    const saved = { autopilot: act.knobs.autopilot, auto: act.auto, paused: time.paused };
    this.busy = true;
    this.error = '';
    this.emit();
    if (saved.autopilot) act.set({ autopilot: false });
    act.setAuto(!hide);
    const rand = Math.random;
    try {
      return await f();
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      Math.random = rand;
      this.progress = null;
      if (saved.autopilot) act.set({ autopilot: true });
      act.setAuto(saved.auto);
      time.setPaused(saved.paused);
      this.busy = false;
      this.emit();
    }
  }

  private finish(id: string, logs: { id: string; log: GaitLog }[], slot: '' | 'A' | 'B'): LocoRun {
    const sums = logs.map((x) => ({ name: x.id, s: summarize(x.log) }));
    const summary = sums.length === 1 ? sums[0]!.s : mergeSummaries(sums);
    return {
      id,
      slot,
      frames: summary.frames,
      summary,
      digest: digest(summary),
      per: sums.map((x) => ({ id: x.name, digest: digest(x.s), summary: x.s })),
      series: concatSeries(logs.map((x) => seriesOf(x.log))),
      ms: 0,
      steps: logs.reduce((a, x) => a + (x.log.n ? x.log.c.steps[x.log.n - 1]! : 0), 0),
      horde: this.horde,
    };
  }

  /** Ghi một lần chạy vào khe B (B cũ sang A trừ khi ghim) + đẩy kênh `loco.*` vào bộ đo (cùng luật A/B). */
  private store(r: LocoRun): void {
    if (!this.pinned || !this.a) this.a = this.b;
    this.b = r;
    if (this.pinned && !this.a) this.a = r;
    this.ensureChannels();
    const data: Record<string, Float32Array> = {};
    for (const k of GAIT_SERIES) data[`loco.${k}`] = r.series[k];
    this.d.probe.put(data, r.ms);
  }

  /** Kênh `loco.*` của bộ đo (thưa: NaN ngoài lần chạy kịch bản). Đăng ký ở lần chạy đầu. */
  private ensureChannels(): void {
    if (this.dropChans.length) return;
    this.dropChans = GAIT_SERIES.map((k) => this.d.probe.channel(`loco.${k}`, () => NaN, SERIES_UNIT[k], { sparse: true }));
  }

  pinA(on = !this.pinned): void {
    this.pinned = on;
    if (on && !this.a) this.a = this.b;
    this.d.probe.pinA(on);
    this.emit();
  }

  clear(): void {
    this.a = this.b = null;
    this.emit();
  }

  /** Chạy một kịch bản (`__dienvo.loco.run('straight')`). `snap` = áp bộ chỉnh trước khi chạy (rồi trả lại như cũ). */
  async run(id: string, o: { snap?: TuneSnap | null; slot?: '' | 'A' | 'B' } = {}): Promise<LocoRun> {
    const script = scriptOf(id);
    if (!script) throw new Error(`loco: không có kịch bản '${id}'`);
    return this.session(script.hide, async () => {
      const r = await this.withSnap(o.snap ?? null, async () => this.finish(id, [{ id, log: await this.drive1(script) }], o.slot ?? ''));
      r.ms = this.msSince();
      this.store(r);
      return r;
    });
  }

  /**
   * Chạy cả bộ kịch bản của chế độ sân (Chơi tay 13, Biển Quái 9) rồi gộp như harness. `harness`: nối tiếp như `drive.mjs` của #C78 (dựng lại trận
   * một lần ở đầu, các kịch bản sau chỉ kéo về giữa sân + chờ 1 s) để đối chiếu số với nhật ký polish; mặc định mỗi kịch bản dựng lại trận (độc lập thứ tự).
   */
  async runAll(o: { snap?: TuneSnap | null; slot?: '' | 'A' | 'B'; ids?: readonly string[]; harness?: boolean } = {}): Promise<LocoRun> {
    const set = o.ids ? o.ids.map((id) => scriptOf(id)).filter((s): s is LocoScript => !!s) : this.scripts();
    return this.session(true, async () => {
      const r = await this.withSnap(o.snap ?? null, async () => {
        const logs: { id: string; log: GaitLog }[] = [];
        for (const s of set) {
          this.d.act.setAuto(!s.hide);
          logs.push({ id: s.id, log: await this.drive1(s, !!o.harness && logs.length > 0) });
        }
        return this.finish(this.horde ? 'horde' : 'all', logs, o.slot ?? '');
      });
      r.ms = this.msSince();
      this.store(r);
      return r;
    });
  }

  private t0 = 0;
  private msSince(): number {
    return Math.round(performance.now() - this.t0);
  }

  private async withSnap<T>(snap: TuneSnap | null, f: () => Promise<T>): Promise<T> {
    this.t0 = performance.now();
    if (!snap) return f();
    const before = this.d.presets.snapshot();
    try {
      await this.d.presets.applySnap(snap, false);
      return await f();
    } finally {
      await this.d.presets.applySnap(before, false);
    }
  }

  /**
   * A/B (thay quy trình harness polish): cùng kịch bản (hay 'all' = cả bộ) chạy với khe A rồi khe B của bộ chỉnh (`presets.ab`, hoặc `snaps` truyền vào),
   * cùng hạt giống; xong trả núm về như trước. Kết quả nằm ở `a`/`b` + bộ đo (A ghim). Thiếu khe: null.
   */
  async ab(id = 'all', snaps?: { A: TuneSnap; B: TuneSnap }): Promise<{ a: LocoRun; b: LocoRun } | null> {
    const A = snaps?.A ?? this.d.presets.ab.A;
    const B = snaps?.B ?? this.d.presets.ab.B;
    if (!A || !B) return null;
    const one = (snap: TuneSnap, slot: 'A' | 'B') => (id === 'all' ? this.runAll({ snap, slot }) : this.run(id, { snap, slot }));
    this.pinA(false);
    this.a = this.b = null;
    const a = await one(A, 'A');
    this.pinA(true);
    try {
      const b = await one(B, 'B');
      return { a, b };
    } finally {
      this.pinA(false);
    }
  }

  /**
   * Tóm tắt gộp một tập con kịch bản của lần chạy cả bộ (`r` mặc định = B), ví dụ 8 kịch bản mà `stance.mjs` của #C78 gộp (đối chiếu nhật ký polish).
   */
  digestOf(ids: readonly string[], r: LocoRun | null = this.b): GaitDigest | null {
    const xs = r?.per.filter((p) => ids.includes(p.id)) ?? [];
    return xs.length ? digest(mergeSummaries(xs.map((p) => ({ name: p.id, s: p.summary })))) : null;
  }

  /** Bảng markdown A | B (| Δ) của tóm tắt gần nhất (agent / PR). */
  markdown(): string {
    const rows: { name: string; d: GaitDigest | null }[] = [];
    if (this.a) rows.push({ name: `A · ${this.a.id}`, d: this.a.digest });
    if (this.b) rows.push({ name: `${this.b.slot || 'B'} · ${this.b.id}`, d: this.b.digest });
    const per = this.b && this.b.per.length > 1 ? `\n${digestMarkdown(this.b.per.map((p) => ({ name: p.id, d: p.digest })))}` : '';
    return rows.length ? digestMarkdown(rows) + per : '';
  }

  // ---- khung nhỏ bên hông + tờ ảnh ----

  pip(on = !this.d.side.on): boolean {
    this.d.side.set(on);
    this.emit();
    return this.d.side.on;
  }

  /** Chạy kịch bản và chép khung nhỏ bên hông mỗi `every` khung thành một tờ PNG (data URL; Playwright lưu ra ngoài repo). */
  async sheet(id = 'straight', o: { every?: number; cols?: number; max?: number; from?: number } = {}): Promise<string | null> {
    const side = this.d.side;
    const wasOn = side.on;
    const from = o.from ?? 0;
    side.sheetStart({ every: o.every ?? 3, cols: o.cols ?? 8, max: o.max ?? 40, label: () => `#${this.job?.frame ?? 0}` });
    // chỉ chép khi đang lái và từ khung `from`
    side.sheetGate = () => !!this.job && this.job.phase === 'run' && this.job.frame >= from;
    try {
      await this.run(id);
    } finally {
      side.sheetGate = null;
    }
    const png = side.sheetEnd();
    if (!wasOn) side.set(false);
    return png;
  }

  // ---- soát DV2-2b ----

  /**
   * Soát "khung mixer không ghi xương làm lớp sau mixer cộng dồn" (DV2-2b). `PropertyMixer.apply` chỉ ghi xương khi kết quả trộn khác khung trước
   * (clip kẹp khung cuối, rãnh hằng, kênh không action nào dùng); lớp nào cộng lên quaternion hiện tại thay vì ghi tuyệt đối sẽ cộng chồng ở những
   * khung đó. Chơi THẬT (không đụng mixer): đứng lâu, ra từng chiêu tại chỗ rồi đứng chờ (cuối chiêu), chạy thẳng, chém khi chạy. Mỗi khung mixer chạy,
   * kênh nào bỏ ghi thì theo dõi chuỗi bỏ ghi và độ trôi của xương trong chuỗi. Ở tình huống đứng yên, xương không có lý do đổi ngoài clip: trôi
   * > `ACC_DRIFT` trong một chuỗi bỏ ghi = cộng dồn. Tình huống có di chuyển chỉ báo số liệu (IK/độ đổ đổi xương hợp lệ). `off` tắt tạm vài lớp.
   */
  async stillCheck(o: { standSec?: number; waitSec?: number; off?: (keyof typeof ANIM_LAYERS)[] } = {}): Promise<StillReport> {
    const standSec = o.standSec ?? 10;
    const waitSec = o.waitSec ?? 2.5;
    const saved = (o.off ?? []).map((k) => [k, ANIM_LAYERS[k]] as const);
    const layers = ANIM_LAYERS as Record<keyof typeof ANIM_LAYERS, boolean>;
    for (const [k] of saved) layers[k] = false;
    const cases: { script: LocoScript; standing: boolean }[] = [
      { script: { id: 'stand', segs: [S('', standSec)], hide: true, dummy: false, horde: false }, standing: true },
      {
        script: {
          id: 'skillEnd',
          segs: [S('', 0.5), S('', waitSec, 0), S('', waitSec, 1), S('', waitSec, 2), S('', waitSec, 3), S('', waitSec, 4)],
          hide: true,
          dummy: true,
          horde: false,
        },
        standing: true,
      },
      { script: scriptOf('straight')!, standing: false },
      { script: scriptOf('castAim')!, standing: false },
    ];
    try {
      return await this.session(true, async () => {
        const out: StillCase[] = [];
        for (const c of cases) out.push(await this.skipCase(c.script, c.standing));
        return stillVerdict(out);
      });
    } finally {
      for (const [k, v] of saved) layers[k] = v;
    }
  }

  private async skipCase(script: LocoScript, standing: boolean): Promise<StillCase> {
    type PM = {
      buffer: ArrayLike<number>;
      valueSize: number;
      _cacheIndex: number | null;
      binding: { node?: THREE.Object3D; parsedPath?: { propertyName?: string } };
    };
    type Mx = { time: number; _bindings: PM[]; _nActiveBindings: number };
    let mixer = null as Mx | null;
    let chans: {
      pm: PM;
      v: THREE.Quaternion | THREE.Vector3;
      quat: boolean;
      prev: THREE.Quaternion | THREE.Vector3;
      start: THREE.Quaternion | THREE.Vector3;
    }[] = [];
    let runs: SkipRuns | null = null;
    let lastTime = NaN;
    let frames = 0;
    const watch = addDevTick(this.d.eng, () => {
      const j = this.job;
      const p = this.port();
      if (!j || j.phase !== 'run' || !p) return;
      if (!mixer) {
        const m = p.mixer as unknown as Mx;
        mixer = m;
        for (const pm of m._bindings) {
          const node = pm.binding.node;
          const prop = pm.binding.parsedPath?.propertyName;
          if (!node || (prop !== 'quaternion' && prop !== 'position')) continue;
          const quat = prop === 'quaternion';
          const v = quat ? node.quaternion : node.position;
          chans.push({ pm, v, quat, prev: v.clone(), start: v.clone() });
        }
        runs = new SkipRuns(chans.length);
        lastTime = m.time;
        return;
      }
      // chỉ khung mixer thật sự chạy
      if (mixer.time === lastTime) return;
      lastTime = mixer.time;
      frames++;
      const nActive = mixer._nActiveBindings;
      for (let i = 0; i < chans.length; i++) {
        const c = chans[i]!;
        // mixer xếp kênh đang dùng lên đầu `_bindings`: chỉ số ≥ số kênh đang dùng (hoặc null) = không action nào ghi
        const at = c.pm._cacheIndex;
        let skipped = at === null || at >= nActive;
        if (!skipped) {
          const st = c.pm.valueSize;
          const buf = c.pm.buffer;
          skipped = true;
          for (let k = st; k < st + st; k++)
            if (buf[k] !== buf[k + st]) {
              skipped = false;
              break;
            }
        }
        const step = c.quat
          ? ((c.v as THREE.Quaternion).angleTo(c.prev as THREE.Quaternion) * 180) / Math.PI
          : (c.v as THREE.Vector3).distanceTo(c.prev as THREE.Vector3) * 100;
        const from = c.quat
          ? ((c.v as THREE.Quaternion).angleTo(c.start as THREE.Quaternion) * 180) / Math.PI
          : (c.v as THREE.Vector3).distanceTo(c.start as THREE.Vector3) * 100;
        if (runs!.frame(i, skipped, step, from)) (c.start as THREE.Quaternion).copy(c.v as THREE.Quaternion);
        (c.prev as THREE.Quaternion).copy(c.v as THREE.Quaternion);
      }
    });
    try {
      await this.drive1(script);
    } finally {
      watch();
    }
    const r = runs as SkipRuns | null;
    r?.end();
    const bones: SkipBone[] = [];
    if (r)
      for (let i = 0; i < chans.length; i++) {
        if (!r.skipped[i]) continue;
        const b = chans[i]!.pm.binding;
        bones.push({
          bone: b.node?.name ?? '?',
          prop: b.parsedPath?.propertyName ?? '?',
          skipped: r.skipped[i]!,
          longest: r.longest[i]!,
          drift: r.drift[i]!,
          jump: r.jump[i]!,
          creep: r.creep[i]!,
        });
      }
    bones.sort((x, y) => y.creep - x.creep || y.drift - x.drift || y.skipped - x.skipped);
    chans = [];
    return { id: script.id, standing, frames, channels: r?.n ?? 0, bones };
  }

  dispose(): void {
    this.job?.fail(new Error('loco: đã đóng'));
    this.dropTick?.();
    for (const f of this.dropChans) f();
    this.dropChans = [];
    this.subs.clear();
  }
}

export type { ProbeRun };
