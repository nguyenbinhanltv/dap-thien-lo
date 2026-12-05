// `__dienvo.mon` + trạng thái duyệt hàng loạt của mô-đun Quái (DV2-4a). Thanh tra (MonPanel) và agent dùng chung một đối tượng:
//   pick(id) · state() · clips() · play(clip) · seek(t) · blend(b) · marks() · frame(on, cam) · measure() · sweep({ sample }) · stop() · rows · markdown();
//   DV2-4b: attack(kind) (nút "Đánh": ActionSim cục bộ, chờ đòn xong, trả ba mốc + độ lệch) · hitfeel(target, part, opts) · horde(n, { measure }) (bầy + G1).
// Không gửi gì lên server; chỉ đọc model/dữ liệu của client và chạy mô phỏng CỤC BỘ trong phòng tập.
import type { IdleBuild } from '@dtl/shared';
import type { LabBlend, LabMarks } from './clipLab';
import { errMark, errSince } from './errlog';
import { ATK_KINDS, AtkSim, atkPlan, labEnemy, measureAtk, refTargetBuild, type AtkKind } from './monAttack';
import type { FeelOpts, FeelPart, FeelTarget } from './monFeel';
import type { DvMonHorde, G1Result } from './monHorde';
import type { FrameFit, GameCam, MonBench, MonG, MonSize, StdClip } from './monLab';
import type { StrikeResult, StrikeState } from './monStrike';
import { runSweep, sweepEntries, sweepMarkdown, sweepSample, sweepSummary, type AtkCell, type SweepAtk, type SweepEntry, type SweepRow, type SweepSummary } from './monSweep';
import type { DvKind } from './selection';
import type { DvViewer } from './viewer';

export interface MonApiHost {
  select(kind: DvKind, id: string): Promise<boolean>;
  viewer(): DvViewer | null;
  /** Bầy Biển Quái + G1 (DV2-4b); không có ở sân khấu Chơi tay. */
  horde?: DvMonHorde | null;
}

/** Đo mọi đòn của quái trên hàng soi `b` (không vẽ, không dò vùng): ô của bảng duyệt. */
export async function sweepAttack(e: SweepEntry, b: MonBench, build: () => Promise<IdleBuild> = refTargetBuild): Promise<SweepAtk> {
  const plan = atkPlan(labEnemy(b.def, e.kind === 'boss'), await build());
  // quái mồi (sát thương 0 trong mô phỏng: `atk` = 0) không bao giờ ra đòn: ghi rõ, không đo
  const probe = new AtkSim(plan);
  if (probe.spawn() && !probe.can('basic') && !probe.can('special')) return { atk: {}, harmless: true };
  const names = new Set(b.lab.clipsOf('mon').map((c) => c.name));
  const out: Partial<Record<AtkKind, AtkCell>> = {};
  for (const k of ATK_KINDS) {
    const m = measureAtk(plan, k, b.skin, (c) => names.has(c), { zone: false });
    if (m) out[k] = { dmg: m.dmg, hit: m.hit, tele: m.tele, skew: m.skewHit, clip: m.clip?.clip ?? '', move: m.clip?.move ?? '' };
  }
  return { atk: out, harmless: false };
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
      const done = await runSweep(list, {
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
        attack: (e, b) => sweepAttack(e, b),
        onRow: (r, i) => {
          this.rows = [...this.rows, r];
          this.run = { ...this.run, i: i + 1 };
          this.emit();
        },
      });
      // cờ (cỡ lạ cần đủ bảng) gắn sau khi chạy xong: thay các hàng tạm của `onRow`
      this.rows = done;
    } finally {
      this.run = { ...this.run, running: false, cur: '' };
      this.emit();
    }
    return this.rows;
  }

  // ------------------------------------------------------------------ DV2-4b ----

  /** Bầy Biển Quái + G1 của phòng (null ở sân khấu Chơi tay). */
  get hordeCtl(): DvMonHorde | null {
    return this.host.horde ?? null;
  }

  /** Trạng thái nút "Đánh" của quái đang soi (null khi không soi quái). */
  strike(): StrikeState | null {
    return this.host.viewer()?.monStrike?.state() ?? null;
  }

  /**
   * Bấm "Đánh": quái đang soi tung đòn `kind` (mặc định đòn đang chọn) lên hình nộm trên `ActionSim` cục bộ; chờ tới khi đòn xong (sát thương + vạch báo kín)
   * rồi trả ba mốc + độ lệch. null khi không soi quái / quái không có đòn đó / hết giờ (đồng hồ phòng tập đang Dừng thì đòn không chạy).
   */
  async attack(kind?: AtkKind, o: { timeout?: number } = {}): Promise<StrikeResult | null> {
    const v = this.host.viewer();
    if (!v?.monStrike) return null;
    if (!(await v.fireStrike(kind))) return null;
    const s = v.monStrike;
    const t0 = performance.now();
    while (s?.running && performance.now() - t0 < (o.timeout ?? 8000)) await sleep(50);
    this.emit();
    return s && !s.running && s.result && s.result.dmg >= 0 ? { ...s.result } : null;
  }

  /** Thử cảm giác trúng đòn: phần `part` (khựng / rung / đẩy lùi / tan mực / cả bộ) lên quái đang soi hoặc hình nộm. false khi không soi quái. */
  hitfeel(target: FeelTarget = 'mon', part: FeelPart = 'all', o: Partial<FeelOpts> = {}): boolean {
    return this.host.viewer()?.feel(target, part, o) ?? false;
  }

  /**
   * Bầy Biển Quái trong phòng: sinh `n` con của quái đang soi (0 = tắt) rồi đo G1 `measure` ms qua bộ đo (mặc định 3000; 0 = không đo).
   * Trả kết quả G1 (null khi không đo / không có bầy / bộ đo bận).
   */
  async horde(n = 300, o: { measure?: number; mon?: string } = {}): Promise<G1Result | null> {
    const h = this.host.horde;
    if (!h) return null;
    const ok = await h.spawn(n, o.mon);
    if (!ok || n <= 0 || o.measure === 0) return null;
    // vài khung cho bầy vào chỗ + shader biên dịch trước khi đo
    await sleep(600);
    return h.measure(o.measure ?? 3000);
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
