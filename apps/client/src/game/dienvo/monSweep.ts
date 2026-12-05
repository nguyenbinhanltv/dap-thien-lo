// Duyệt hàng loạt quái của Diễn Võ Trường (DV2-4a, nút "Mở tất cả" ở Thanh tra mô-đun Quái, `__dienvo.mon.sweep()`, `pnpm shots dienvo`):
// lần lượt Soi MỌI quái (monsters.json) rồi MỌI Ải Chủ (idle/bosses.json), mỗi mục ghi: tải được không (model có xương / khối), lỗi console mới,
// chiều cao + bán kính từ hộp bao thật, lọt khung camera game không (từng camera), số clip, clip thiếu so với bộ chuẩn (idle/attack/hit/death).
// Bộ chạy nhận phụ thuộc tiêm vào (chọn, chờ, đọc trạng thái, lỗi) nên test được không cần GPU.
import { MONSTERS } from '@dtl/content';
import { GAME_CAMS, type GameCam, type MonBench, type StdClip } from './monLab';

export interface SweepEntry {
  kind: 'monster' | 'boss';
  /** Id mục Thư viện: id quái, hoặc id Ải Chủ (`ac_*`). */
  id: string;
  /** Id quái (monsters.json) của mục. */
  enemy: string;
}

export interface SweepRow extends SweepEntry {
  /** Model hiện trên bệ (có xương hoặc khối) và đo được. */
  loaded: boolean;
  /** Model khối thủ tục (loại quái chưa có GLB): không có clip. */
  block: boolean;
  errors: string[];
  /** Cao thân / đỉnh so với đất / bán kính dấu chân (m); 0 khi không đo được. */
  height: number;
  top: number;
  radius: number;
  /** Lọt khung từng camera game (null = chưa thử được). */
  fits: Partial<Record<GameCam, boolean>>;
  /** Phần chiều cao khung (Biển Quái) model chiếm. */
  fill: number;
  clips: number;
  missing: StdClip[];
  ms: number;
  /** Lý do không tải được ('' = được). */
  why: string;
}

/** Mọi mục cần duyệt: quái (theo thứ tự monsters.json) rồi Ải Chủ (theo bosses.json). */
export async function sweepEntries(): Promise<SweepEntry[]> {
  const idle = await import('@dtl/content/idle');
  return [
    ...MONSTERS.map((m): SweepEntry => ({ kind: 'monster', id: m.id, enemy: m.id })),
    ...idle.IDLE_BOSSES.map((b): SweepEntry => ({ kind: 'boss', id: b.id, enemy: b.enemy })),
  ];
}

/** Mẫu rút gọn cho Kiểm toàn bộ: mục đầu mỗi nhóm (quái thường, tinh anh, đầu lĩnh) + Ải Chủ đầu và cuối. */
export function sweepSample(all: readonly SweepEntry[]): SweepEntry[] {
  const mons = all.filter((e) => e.kind === 'monster');
  const by = (f: (m: (typeof MONSTERS)[number]) => boolean): SweepEntry | undefined => mons.find((e) => {
    const m = MONSTERS.find((x) => x.id === e.id);
    return !!m && f(m);
  });
  const bosses = all.filter((e) => e.kind === 'boss');
  const out = [by((m) => !m.boss && !m.elite), by((m) => !m.boss && !!m.elite), by((m) => !!m.boss), bosses[0], bosses[bosses.length - 1]];
  return out.filter((e, i): e is SweepEntry => !!e && out.findIndex((x) => x?.kind === e.kind && x.id === e.id) === i);
}

export interface SweepDeps {
  /** Soi mục `e` (như chọn ở Thư viện). */
  select(e: SweepEntry): Promise<void>;
  /** Hàng soi quái đang hiện (null khi chưa dựng). */
  bench(): MonBench | null;
  /** Lỗi dựng của Soi ('' = không). */
  error(): string;
  /** Soi đang dựng lựa chọn mới (mục cùng con quái với mục trước giữ hàng soi cũ: phải chờ dựng xong). */
  busy?(): boolean;
  /** Số lỗi console đã gom + lấy các lỗi từ mốc `n` (không xóa bộ gom của Kiểm toàn bộ). */
  errMark(): number;
  errSince(n: number): string[];
  sleep(ms: number): Promise<void>;
  now(): number;
  /** Tối đa chờ một mục (ms). */
  timeout?: number;
  /** Dừng giữa chừng (nút Dừng). */
  cancelled?(): boolean;
  onRow?(r: SweepRow, i: number, n: number): void;
}

/** Hàng của một mục từ trạng thái hàng soi (thuần). */
export function rowOf(e: SweepEntry, b: MonBench | null, o: { errors: string[]; ms: number; error: string }): SweepRow {
  const s = b?.size ?? null;
  const loaded = !!b && b.id === e.enemy && !!s && !o.error;
  const fits: Partial<Record<GameCam, boolean>> = {};
  for (const c of GAME_CAMS) {
    const f = b?.fits[c];
    if (f) fits[c] = f.fits;
  }
  return {
    ...e,
    loaded,
    block: !!b && !b.rigged,
    errors: o.errors,
    height: s?.height ?? 0,
    top: s?.top ?? 0,
    radius: s?.radius ?? 0,
    fits,
    fill: b?.fits.horde?.fill ?? 0,
    clips: b ? b.lab.clipsOf('mon').length : 0,
    missing: b ? b.missing() : [],
    ms: Math.round(o.ms),
    why: o.error ? o.error : !b ? 'no-bench' : b.id !== e.enemy ? 'wrong' : !s ? 'not-measured' : '',
  };
}

/** Duyệt `entries` lần lượt; mỗi mục chờ tới khi model đo xong (hoặc hết giờ). */
export async function runSweep(entries: readonly SweepEntry[], d: SweepDeps): Promise<SweepRow[]> {
  const rows: SweepRow[] = [];
  const limit = d.timeout ?? 20_000;
  for (let i = 0; i < entries.length; i++) {
    if (d.cancelled?.()) break;
    const e = entries[i]!;
    const t0 = d.now();
    const mark = d.errMark();
    let err = '';
    try {
      await d.select(e);
    } catch (x) {
      err = x instanceof Error ? x.message : String(x);
    }
    while (!err && d.now() - t0 < limit) {
      const b = d.bench();
      err = d.error();
      if (err || (!d.busy?.() && b && b.id === e.enemy && b.size)) break;
      await d.sleep(100);
    }
    // vài khung sau khi đo: lỗi dựng/pipeline (nếu có) kịp ra console
    await d.sleep(150);
    const r = rowOf(e, d.bench(), { errors: d.errSince(mark), ms: d.now() - t0, error: err || d.error() });
    rows.push(r);
    d.onRow?.(r, i, entries.length);
  }
  return rows;
}

export interface SweepSummary {
  total: number;
  loaded: number;
  block: number;
  errors: number;
  /** Mục vượt khung từng camera. */
  over: Record<GameCam, number>;
  /** Mục thiếu ít nhất một clip chuẩn (chỉ tính model có xương). */
  missing: number;
}

export function sweepSummary(rows: readonly SweepRow[]): SweepSummary {
  const over = Object.fromEntries(GAME_CAMS.map((c) => [c, rows.filter((r) => r.fits[c] === false).length])) as Record<GameCam, number>;
  return {
    total: rows.length,
    loaded: rows.filter((r) => r.loaded).length,
    block: rows.filter((r) => r.block).length,
    errors: rows.reduce((n, r) => n + r.errors.length, 0),
    over,
    missing: rows.filter((r) => !r.block && r.missing.length).length,
  };
}

const num = (v: number): string => v.toFixed(2).replace('.', ',');
const yes = (v: boolean | undefined): string => (v === undefined ? '–' : v ? '✓' : '✗');

/** Bảng markdown đầy đủ (Chép bảng, report.md của `pnpm shots dienvo`). */
export function sweepMarkdown(rows: readonly SweepRow[]): string {
  const head = `| loại | id | quái | tải | model | lỗi console | cao (m) | đỉnh (m) | bán kính (m) | ${GAME_CAMS.map((c) => `khung ${c}`).join(' | ')} | số clip | thiếu clip chuẩn |`;
  const sep = `|${' --- |'.repeat(11 + GAME_CAMS.length)}`;
  const body = rows.map(
    (r) =>
      `| ${r.kind} | ${r.id} | ${r.enemy} | ${r.loaded ? '✓' : `✗ ${r.why}`} | ${r.block ? 'khối' : 'xương'} | ${r.errors.length} | ${num(r.height)} | ${num(r.top)} | ${num(r.radius)} | ${GAME_CAMS.map((c) => yes(r.fits[c])).join(' | ')} | ${r.clips} | ${r.block ? '(khối)' : r.missing.join(', ') || '–'} |`,
  );
  return [head, sep, ...body].join('\n');
}
