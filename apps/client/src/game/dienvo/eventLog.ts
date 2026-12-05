// Nhật ký sự kiện trận của Diễn Võ Trường (DV2-6b): danh sách cue (chiêu, trúng, chết, đợt, cơ chế…) kèm thời điểm, bấm một dòng để tua Transport tới
// khung đó rồi Dừng. Hai nguồn:
//   - Phát lại / Soi (`IdleStage`): cả trận biết trước (nhật ký mô phỏng); mốc lấy bằng một trình phát RIÊNG không hình (`IdleStage.devCueTimes`),
//     tua = dựng lại trận cùng nhật ký rồi tua không hình (`IdleStage.devSeek`) tới 2 khung trước mốc, rồi Bước 2 khung để cue đó bắn thật (thấy hình).
//   - Chơi tay / Biển Quái (`ActionStage`): ghi cue mỗi khung qua móc `ActionStage.devCues` (thời điểm = giờ mô phỏng). Tua lùi = dựng lại trận cùng
//     hạt giống (`DvAction.restart`) rồi chạy nhanh (×2) tới gần mốc, Dừng, Bước từng khung tới mốc. Mô phỏng xác định nên khớp khi không điều khiển tay
//     (Tự lái, Tự động, đứng yên, kịch bản của Phòng di chuyển); phím/cần ảo của người chơi KHÔNG được ghi, tua lùi sau khi lái tay sẽ lệch.
// Chỉ phòng tập dev, không gửi gì lên server, không đổi `packages/shared`. Phần thuần (dòng, lọc, nhãn nhóm) ở đầu file để test.
import type { Cue } from '../idle/replay';
import type { DvRate } from './transport';

/** Nhóm lọc của một dòng. */
export const LOG_GROUPS = ['cast', 'hit', 'death', 'wave', 'other'] as const;
export type LogGroup = (typeof LOG_GROUPS)[number];
/** Trần số dòng (Biển Quái bắn rất nhiều cue). */
export const LOG_MAX = 4000;
/** Tua tới chừng này khung TRƯỚC mốc rồi Bước nốt, để cue của dòng bắn thật trên sân (VFX, số) ở khung dừng. */
export const SEEK_LEAD_FRAMES = 2;

export interface LogRow {
  /** Số thứ tự trong nhật ký (ổn định trong một trận). */
  i: number;
  /** Giây trận (Phát lại: giây phát lại; Chơi tay: giờ mô phỏng). */
  t: number;
  /** Khung 60 Hz tính từ đầu trận. */
  frame: number;
  k: Cue['k'];
  group: LogGroup;
  /** Thực thể nguồn / đích (−1 = không có). */
  src: number;
  dst: number;
  skill: string;
  v: number;
  crit: boolean;
  kill: boolean;
  boss: boolean;
  /** id thực thể nguồn / đích (id quái, 'ally' = mình), rỗng nếu không biết. */
  who: string;
  whom: string;
}

export const groupOf = (k: Cue['k']): LogGroup =>
  k === 'cast' || k === 'swing' ? 'cast' : k === 'hit' || k === 'heal' || k === 'stun' ? 'hit' : k === 'death' ? 'death' : k === 'wave' || k === 'spawn' || k === 'end' ? 'wave' : 'other';

/** Một cue → một dòng. `idOf(idx)` trả id thực thể (rỗng nếu không biết). */
export function cueRow(c: Cue, t: number, i: number, idOf: (idx: number) => string = () => ''): LogRow {
  let src = -1;
  let dst = -1;
  let skill = '';
  let v = 0;
  let crit = false;
  let kill = false;
  let boss = false;
  switch (c.k) {
    case 'cast':
      src = c.idx;
      dst = c.target;
      skill = c.skill;
      break;
    case 'swing':
      src = c.src;
      dst = c.dst;
      skill = c.skill ?? '';
      break;
    case 'hit':
      src = c.src;
      dst = c.dst;
      skill = c.skill ?? '';
      v = c.v;
      crit = c.crit;
      kill = c.kill;
      break;
    case 'heal':
      src = c.idx;
      v = c.v;
      break;
    case 'stun':
      dst = c.idx;
      v = c.sec;
      break;
    case 'death':
      src = c.idx;
      boss = c.boss;
      break;
    case 'spawn':
      src = c.idx;
      break;
    case 'mech':
      src = c.idx;
      skill = c.kind;
      break;
    case 'wave':
      v = c.n;
      break;
    case 'end':
      skill = c.winner;
      break;
    default:
      break;
  }
  return {
    i,
    t: Math.round(t * 1e4) / 1e4,
    frame: Math.round(t * 60),
    k: c.k,
    group: groupOf(c.k),
    src,
    dst,
    skill,
    v,
    crit,
    kill,
    boss,
    who: src >= 0 ? idOf(src) : '',
    whom: dst >= 0 ? idOf(dst) : '',
  };
}

/** Lọc theo nhóm (rỗng = mọi nhóm) và chữ (không dấu không cần: so id/khóa), giữ thứ tự. */
export function filterRows(rows: readonly LogRow[], groups: ReadonlySet<LogGroup> | null = null, q = ''): LogRow[] {
  const s = q.trim().toLowerCase();
  return rows.filter((r) => (!groups || groups.size === 0 || groups.has(r.group)) && (!s || `${r.k} ${r.skill} ${r.who} ${r.whom}`.toLowerCase().includes(s)));
}

/** Giây đích của lần tua: `SEEK_LEAD_FRAMES` khung trước mốc (không âm). */
export const seekLeadOf = (t: number): number => Math.max(0, t - SEEK_LEAD_FRAMES / 60);

/** Nguồn Phát lại (IdleStage) tối thiểu cho nhật ký. */
export interface ReplayLogSrc {
  readonly devRun: unknown;
  devCueTimes(max?: number): { t: number; cue: Cue }[];
  devSeek(t: number): number;
  readonly player: { time: number; ent(idx: number): { id: string } | undefined };
}

/** Nguồn Chơi tay (ActionStage + DvAction) tối thiểu cho nhật ký. */
export interface ActionLogSrc {
  /** Đối tượng trận hiện tại (đổi = trận mới). */
  run(): unknown;
  /** Giờ mô phỏng (giây). */
  time(): number;
  ended(): boolean;
  idOf(idx: number): string;
  /** Gắn móc nhận cue mỗi khung; trả hàm gỡ. */
  listen(f: (cues: readonly Cue[]) => void): () => void;
  /** Dựng lại trận cùng kịch bản / hạt giống. */
  restart(): Promise<void>;
}

/** Điều khiển thời gian tối thiểu (Transport). */
export interface LogClock {
  paused: boolean;
  rate: DvRate;
  setPaused(p: boolean): void;
  setRate(r: DvRate): void;
  step(n?: number): void;
}

export interface EventLogDeps {
  replay: () => ReplayLogSrc | null;
  action: ActionLogSrc | null;
  time: LogClock;
  /** Chờ một khung vẽ (rAF); test thay bằng hàm tự đẩy đồng hồ. */
  frame: () => Promise<void>;
}

export interface SeekResult {
  /** Giây trận đã tới (sau Bước). */
  t: number;
  frame: number;
  /** 'replay' | 'action'; 'none' khi không có nguồn. */
  via: 'replay' | 'action';
  /** Chơi tay: đã dựng lại trận để tua lùi. */
  rebuilt: boolean;
}

/** Nhật ký sự kiện của trận đang chạy + tua tới dòng. `__dienvo.events` / `__dienvo.api.events`. */
export class DvEventLog {
  private cache: { run: unknown; rows: LogRow[] } | null = null;
  private live: LogRow[] = [];
  private liveRun: unknown = null;
  /** Giây trận lớn nhất đã ghi ở Chơi tay (lúc tua lùi, cue lặp lại tới mốc này không ghi thêm). */
  private liveMax = -1;
  private seeking = false;
  private drop: (() => void) | null = null;
  private readonly subs = new Set<() => void>();
  /** Dòng vừa tua tới (để UI đánh dấu). */
  current: LogRow | null = null;
  busy = false;

  constructor(private readonly d: EventLogDeps) {
    const a = d.action;
    if (a) this.drop = a.listen((cues) => this.onCues(cues));
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  /** Nguồn đang dùng: Chơi tay nếu có, không thì Phát lại (null = không có trận). */
  get source(): 'replay' | 'action' | null {
    return this.d.action ? 'action' : this.d.replay() ? 'replay' : null;
  }

  private onCues(cues: readonly Cue[]): void {
    const a = this.d.action!;
    const run = a.run();
    if (run !== this.liveRun) {
      this.liveRun = run;
      // trận mới do người dùng (Phát lại, đổi kịch bản): nhật ký mới; trận dựng lại để tua lùi: giữ dòng cũ, chỉ ghi tiếp sau mốc lớn nhất
      if (!this.seeking) {
        this.live = [];
        this.liveMax = -1;
        this.current = null;
      }
    }
    const t = a.time();
    if (t <= this.liveMax + 1e-6) return;
    for (const c of cues) {
      if (this.live.length >= LOG_MAX) break;
      this.live.push(cueRow(c, t, this.live.length, (i) => a.idOf(i)));
    }
    this.liveMax = t;
    this.emit();
  }

  /** Mọi dòng của trận đang chạy (Phát lại: cả trận, dựng một lần mỗi trận; Chơi tay: tới giờ hiện tại). */
  rows(): readonly LogRow[] {
    if (this.d.action) return this.live;
    const r = this.d.replay();
    if (!r) return [];
    const c = this.cache;
    if (c && c.run === r.devRun) return c.rows;
    const rows = r.devCueTimes(LOG_MAX).map((x, i) => cueRow(x.cue, x.t, i, (idx) => r.player.ent(idx)?.id ?? ''));
    this.cache = { run: r.devRun, rows };
    return rows;
  }

  /** Giây trận hiện tại của nguồn. */
  now(): number {
    if (this.d.action) return this.d.action.time();
    return this.d.replay()?.player.time ?? 0;
  }

  /** Xóa nhật ký Chơi tay (Phát lại: dựng lại lần đọc kế). */
  clear(): void {
    this.live = [];
    this.liveMax = -1;
    this.cache = null;
    this.current = null;
    this.emit();
  }

  /**
   * Tua tới dòng `target` (dòng, số thứ tự trong `rows()`, hoặc giây trận) rồi Dừng: khung dừng là khung cue của dòng bắn (Phát lại: tua tới
   * `SEEK_LEAD_FRAMES` khung trước rồi Bước). Ném lỗi khi không có trận / không có dòng đó.
   */
  async seek(target: LogRow | number, o: { index?: boolean; timeoutMs?: number } = {}): Promise<SeekResult> {
    const rows = this.rows();
    const row = typeof target === 'number' ? (o.index ? (rows[target] ?? null) : null) : target;
    if (typeof target === 'number' && o.index && !row) throw new Error(`nhật ký: không có dòng ${target} (có ${rows.length})`);
    const t = row ? row.t : (target as number);
    if (!Number.isFinite(t) || t < 0) throw new Error(`nhật ký: thời điểm không hợp lệ (${String(t)})`);
    if (this.busy) throw new Error('nhật ký: đang tua');
    this.busy = true;
    this.current = row;
    this.emit();
    try {
      return this.d.action ? await this.seekAction(t, o.timeoutMs) : await this.seekReplay(t);
    } finally {
      this.busy = false;
      this.emit();
    }
  }

  private async seekReplay(t: number): Promise<SeekResult> {
    const r = this.d.replay();
    if (!r) throw new Error('nhật ký: không có trận Phát lại');
    const tm = this.d.time;
    tm.setPaused(true);
    const at = r.devSeek(seekLeadOf(t));
    const lead = Math.round((t - at) * 60);
    if (lead > 0) {
      tm.step(lead);
      for (let i = 0; i < lead + 4 && r.player.time < t - 1e-6; i++) await this.d.frame();
    }
    const now = r.player.time;
    return { t: Math.round(now * 1e4) / 1e4, frame: Math.round(now * 60), via: 'replay', rebuilt: true };
  }

  private async seekAction(t: number, timeoutMs = 120_000): Promise<SeekResult> {
    const a = this.d.action!;
    const tm = this.d.time;
    let rebuilt = false;
    if (t < a.time() - 1e-6 || a.ended()) {
      this.seeking = true;
      try {
        await a.restart();
      } catch (e) {
        this.seeking = false;
        throw e;
      }
      rebuilt = true;
    }
    const rate = tm.rate;
    const t0 = performance.now();
    try {
      // chạy nhanh (×2) tới gần mốc rồi Dừng, Bước từng khung
      if (a.time() < t - 0.2) {
        tm.setRate(2);
        tm.setPaused(false);
        while (a.time() < t - 0.2 && !a.ended()) {
          if (performance.now() - t0 > timeoutMs) throw new Error(`nhật ký: tua quá ${timeoutMs} ms (giờ ${a.time().toFixed(2)} s / đích ${t.toFixed(2)} s)`);
          await this.d.frame();
        }
      }
      tm.setPaused(true);
      for (let i = 0; i < 40 && a.time() < t - 1e-6 && !a.ended(); i++) {
        tm.step(1);
        await this.d.frame();
      }
    } finally {
      tm.setRate(rate);
      tm.setPaused(true);
      this.seeking = false;
    }
    const now = a.time();
    return { t: Math.round(now * 1e4) / 1e4, frame: Math.round(now * 60), via: 'action', rebuilt };
  }

  dispose(): void {
    this.drop?.();
    this.drop = null;
    this.subs.clear();
  }
}
