// `__dienvo.mon` + trạng thái duyệt hàng loạt của mô-đun Quái (DV2-4a). Thanh tra (MonPanel) và agent dùng chung một đối tượng:
//   pick(id) · state() · clips() · play(clip) · seek(t) · blend(b) · marks() · frame(on, cam) · measure() · sweep({ sample }) · stop() · rows · markdown().
// Không gửi gì lên server; chỉ đọc model/dữ liệu của client.
import type { LabBlend, LabMarks } from './clipLab';
import { errMark, errSince } from './errlog';
import type { FrameFit, GameCam, MonG, MonSize, StdClip } from './monLab';
import { runSweep, sweepEntries, sweepMarkdown, sweepSample, sweepSummary, type SweepEntry, type SweepRow, type SweepSummary } from './monSweep';
import type { DvKind } from './selection';
import type { DvViewer } from './viewer';

export interface MonApiHost {
  select(kind: DvKind, id: string): Promise<boolean>;
  viewer(): DvViewer | null;
}

export interface MonState {
  /** Id quái (monsters.json) đang soi, '' khi không soi quái. */
  id: string;
  rigged: boolean;
  ready: boolean;
  size: MonSize | null;
  fits: Partial<Record<GameCam, FrameFit>>;
  clip: string;
  t: number;
  dur: number;
  missing: StdClip[];
  frame: { on: boolean; cam: GameCam };
}

export interface MonSweepState {
  running: boolean;
  i: number;
  n: number;
  /** Mục đang duyệt. */
  cur: string;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class DvMonApi {
  rows: SweepRow[] = [];
  run: MonSweepState = { running: false, i: 0, n: 0, cur: '' };
  private stopReq = false;
  private readonly subs = new Set<() => void>();

  constructor(private readonly host: MonApiHost) {}

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  private get bench() {
    return this.host.viewer()?.monBench ?? null;
  }

  /** Soi quái `id` (monsters.json) hoặc Ải Chủ (`ac_*`, kind 'boss'); false nếu không có mục đó. */
  pick(id: string, kind?: 'monster' | 'boss'): Promise<boolean> {
    return this.host.select(kind ?? (id.startsWith('ac_') ? 'boss' : 'monster'), id);
  }

  state(): MonState {
    const v = this.host.viewer();
    const b = this.bench;
    const st = b?.lab.state();
    return {
      id: b?.id ?? '',
      rigged: !!b?.rigged,
      ready: !!b?.ready,
      // bỏ mẫu đỉnh (hàng nghìn số) khỏi trạng thái trả cho agent
      size: b?.size ? { ...b.size, pts: undefined } : null,
      fits: b?.fits ?? {},
      clip: st?.clip ?? '',
      t: st?.t ?? 0,
      dur: st?.dur ?? 0,
      missing: b ? b.missing() : [],
      frame: { on: !!v?.frameOn, cam: v?.frameCam ?? 'horde' },
    };
  }

  /** Clip thật của model (đã sắp): tên, độ dài, vai, lặp, mốc trúng. */
  clips() {
    return this.bench?.clips() ?? [];
  }

  /** Phát clip `clip` (rỗng = idle của game). */
  play(clip = ''): boolean {
    const v = this.host.viewer();
    if (!v?.monBench) return false;
    v.playMon(clip);
    return true;
  }

  seek(t: number): number {
    return this.bench?.lab.seek(t) ?? -1;
  }

  blend(b: LabBlend | null): void {
    this.bench?.lab.setBlend(b);
  }

  marks(): LabMarks<MonG>[] {
    return this.bench?.lab.marks() ?? [];
  }

  /** Bật/tắt khung camera game (không truyền = giữ); trả khung đang vẽ (null = tắt). */
  frame(on?: boolean, cam?: GameCam) {
    const v = this.host.viewer();
    if (!v) return null;
    if (on !== undefined || cam) v.setFrame(on ?? v.frameOn, cam ?? v.frameCam);
    return v.frameView();
  }

  /** Đo lại hộp bao ở tư thế đang hiện (khung kế). */
  measure(): void {
    this.host.viewer()?.remeasure();
  }

  /**
   * Duyệt hàng loạt: mặc định MỌI quái rồi MỌI Ải Chủ; `sample` = mẫu rút gọn (Kiểm toàn bộ); `ids` = chỉ các mục này. Trả các hàng (cũng ở `rows`).
   * Đang chạy thì trả hàng hiện có.
   */
  async sweep(o: { sample?: boolean; ids?: readonly string[]; timeout?: number } = {}): Promise<SweepRow[]> {
    if (this.run.running) return this.rows;
    const all = await sweepEntries();
    const list: SweepEntry[] = o.ids ? all.filter((e) => o.ids!.includes(e.id)) : o.sample ? sweepSample(all) : all;
    this.rows = [];
    this.stopReq = false;
    this.run = { running: true, i: 0, n: list.length, cur: list[0]?.id ?? '' };
    this.emit();
    try {
      await runSweep(list, {
        select: async (e) => {
          this.run = { ...this.run, cur: e.id };
          this.emit();
          if (!(await this.host.select(e.kind, e.id))) throw new Error(`no item ${e.kind}:${e.id}`);
          // chọn → Soi dựng ở khung kế: chờ một chút để `busy` kịp bật (mục cùng con quái với mục trước)
          await sleep(60);
        },
        bench: () => this.bench,
        error: () => this.host.viewer()?.error ?? 'no-viewer',
        busy: () => !!this.host.viewer()?.busy,
        errMark,
        errSince,
        sleep,
        now: () => performance.now(),
        timeout: o.timeout,
        cancelled: () => this.stopReq,
        onRow: (r, i) => {
          this.rows = [...this.rows, r];
          this.run = { ...this.run, i: i + 1 };
          this.emit();
        },
      });
    } finally {
      this.run = { ...this.run, running: false, cur: '' };
      this.emit();
    }
    return this.rows;
  }

  /** Dừng duyệt sau mục đang chạy. */
  stop(): void {
    this.stopReq = true;
  }

  summary(): SweepSummary {
    return sweepSummary(this.rows);
  }

  markdown(): string {
    return sweepMarkdown(this.rows);
  }
}
