// Duyệt hàng loạt quái của Diễn Võ Trường (DV2-4a, nút "Mở tất cả" ở Thanh tra mô-đun Quái, `__dienvo.mon.sweep()`, `pnpm shots dienvo`):
// lần lượt Soi MỌI quái (monsters.json) rồi MỌI Ải Chủ (idle/bosses.json), mỗi mục ghi: tải được không (model có xương / khối), lỗi console mới,
// chiều cao + bán kính từ hộp bao thật, lọt khung camera game không (từng camera), số clip, clip thiếu so với bộ chuẩn (idle/attack/hit/death).
// DV2-4b ("Chạy tất cả quái"): mỗi mục còn tung từng đòn (thường / đặc chiêu) trên `ActionSim` cục bộ, đo lệch khung trúng của clip ↔ khung sát thương
// của sim (monAttack.ts), gắn cờ: thiếu clip chuẩn, cỡ bất thường so với nhóm (quái thường / tinh anh / đầu lĩnh), lệch khung trúng > 50 ms; bảng kèm
// danh sách mục tràn khung camera Biển Quái / Chơi tay.
// Bộ chạy nhận phụ thuộc tiêm vào (chọn, chờ, đọc trạng thái, lỗi, đo đòn) nên test được không cần GPU.
import { MONSTERS } from '@dtl/content';
import { GAME_CAMS, type GameCam, type MonBench, type StdClip } from './monLab';
import { HIT_SKEW_MS, type AtkKind, type ClipMove, type FoeCls } from './monAttack';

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
  /** Hạng thân trong mô phỏng (nhóm so cỡ). */
  cls: FoeCls;
  /** Đòn đo được (DV2-4b): giây sau cue ra đòn; thiếu khóa = quái không có đòn đó. */
  atk: Partial<Record<AtkKind, AtkCell>>;
  /** Quái không ra đòn trong mô phỏng (sát thương 0, vd. bóng/gương mồi `atkMul` 0,01): không đo đòn, không phải lỗi. */
  harmless: boolean;
  /** Cờ (gắn sau khi đủ bảng: `flagRows`). */
  flags: SweepFlag[];
}

/** Một đòn của bảng duyệt: (b) sát thương của sim, (a) khung trúng của clip như sân khấu hẹn, (c) vạch báo kín; lệch (ms) = a − b. */
export interface AtkCell {
  dmg: number;
  hit: number | null;
  tele: number | null;
  skew: number | null;
  clip: string;
  move: ClipMove | '';
}

/** Kết quả đo đòn của một mục: ô từng đòn + quái có ra đòn không. */
export interface SweepAtk {
  atk: Partial<Record<AtkKind, AtkCell>>;
  harmless: boolean;
}

/** Cờ của bảng duyệt: thiếu clip chuẩn, cỡ bất thường so với nhóm, lệch khung trúng > `HIT_SKEW_MS`. */
export type SweepFlag = 'clip' | 'size' | 'skew';
export const SWEEP_FLAGS: readonly SweepFlag[] = ['clip', 'size', 'skew'];
/** Đỉnh model ngoài [median / k, median × k] của nhóm cùng hạng thân = cỡ bất thường. */
export const SIZE_ODD_K = 2;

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
  /** Đo đòn của mục vừa soi (DV2-4b); không có = bỏ đo đòn. */
  attack?(e: SweepEntry, b: MonBench): Promise<SweepAtk> | SweepAtk;
  onRow?(r: SweepRow, i: number, n: number): void;
}

/** Hàng của một mục từ trạng thái hàng soi (thuần). */
export function rowOf(e: SweepEntry, b: MonBench | null, o: { errors: string[]; ms: number; error: string; atk?: Partial<Record<AtkKind, AtkCell>>; harmless?: boolean }): SweepRow {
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
    cls: clsOfEntry(e),
    atk: o.atk ?? {},
    harmless: !!o.harmless,
    flags: [],
  };
}

/** Hạng thân của mục: Ải Chủ (`ac_*`) và quái `boss` = đầu lĩnh. */
export function clsOfEntry(e: SweepEntry): FoeCls {
  if (e.kind === 'boss') return 'boss';
  const m = MONSTERS.find((x) => x.id === e.enemy);
  return m?.boss ? 'boss' : m?.elite ? 'elite' : 'mon';
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2) : 0;
};

/** Gắn cờ cho cả bảng (thuần): cỡ so với median đỉnh của nhóm cùng hạng thân (≥ 3 mục đo được), lệch khung trúng của mọi đòn đo được. */
export function flagRows(rows: readonly SweepRow[]): SweepRow[] {
  const med = new Map<FoeCls, number>();
  for (const c of ['mon', 'elite', 'boss'] as const) {
    const tops = rows.filter((r) => r.cls === c && r.loaded && r.top > 0).map((r) => r.top);
    if (tops.length >= 3) med.set(c, median(tops));
  }
  return rows.map((r) => {
    const f: SweepFlag[] = [];
    if (!r.block && r.loaded && (r.missing.length || r.clips === 0)) f.push('clip');
    const m = med.get(r.cls);
    if (m && r.loaded && r.top > 0 && (r.top > m * SIZE_ODD_K || r.top < m / SIZE_ODD_K)) f.push('size');
    if (Object.values(r.atk).some((a) => a && a.skew !== null && Math.abs(a.skew) > HIT_SKEW_MS)) f.push('skew');
    return { ...r, flags: f };
  });
}

/** Mục tràn khung từng camera game (đủ id, theo thứ tự bảng). */
export function overflowIds(rows: readonly SweepRow[]): Record<GameCam, string[]> {
  return Object.fromEntries(GAME_CAMS.map((c) => [c, rows.filter((r) => r.fits[c] === false).map((r) => r.id)])) as Record<GameCam, string[]>;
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
    const b = d.bench();
    let atk: SweepAtk = { atk: {}, harmless: false };
    if (d.attack && !err && b && b.id === e.enemy) {
      try {
        atk = await d.attack(e, b);
      } catch {
        atk = { atk: {}, harmless: false };
      }
    }
    const r = rowOf(e, b, { errors: d.errSince(mark), ms: d.now() - t0, error: err || d.error(), atk: atk.atk, harmless: atk.harmless });
    rows.push(r);
    d.onRow?.(r, i, entries.length);
  }
  return flagRows(rows);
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
  /** DV2-4b: số đòn đo được, số mục mỗi cờ, lệch khung trúng lớn nhất (|ms|), mục tràn khung từng camera. */
  attacks: number;
  /** Mục quái không ra đòn (sát thương 0 trong mô phỏng). */
  harmless: number;
  flags: Record<SweepFlag, number>;
  skewMax: number;
  overIds: Record<GameCam, string[]>;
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
    attacks: rows.reduce((n, r) => n + Object.keys(r.atk).length, 0),
    harmless: rows.filter((r) => r.harmless).length,
    flags: Object.fromEntries(SWEEP_FLAGS.map((f) => [f, rows.filter((r) => r.flags.includes(f)).length])) as Record<SweepFlag, number>,
    skewMax: rows.reduce((m, r) => Math.max(m, ...Object.values(r.atk).map((a) => (a && a.skew !== null ? Math.abs(a.skew) : 0))), 0),
    overIds: overflowIds(rows),
  };
}

const num = (v: number): string => v.toFixed(2).replace('.', ',');
const yes = (v: boolean | undefined): string => (v === undefined ? '–' : v ? '✓' : '✗');

const msS = (s: number | null): string => (s === null || s < 0 ? '–' : String(Math.round(s * 1000)));
const skewS = (v: number | null): string => (v === null ? '–' : `${v > 0 ? '+' : ''}${v}`);
/** Ô một đòn: sát thương / khung trúng / lệch (ms). */
export const atkCellText = (a: AtkCell | undefined): string => (a ? `${msS(a.dmg)} / ${msS(a.hit)} / ${skewS(a.skew)}` : '–');
const FLAG_TEXT: Record<SweepFlag, string> = { clip: 'thiếu clip', size: 'cỡ lạ', skew: `lệch > ${HIT_SKEW_MS} ms` };

/** Bảng markdown đầy đủ (Chép bảng, report.md của `pnpm shots dienvo`) + danh sách mục tràn khung camera Biển Quái / Chơi tay. */
export function sweepMarkdown(rows: readonly SweepRow[]): string {
  const head = `| loại | id | quái | hạng | tải | model | lỗi console | cao (m) | đỉnh (m) | bán kính (m) | ${GAME_CAMS.map((c) => `khung ${c}`).join(' | ')} | số clip | thiếu clip chuẩn | đòn thường ms (sát thương / khung trúng / lệch) | đặc chiêu ms | cờ |`;
  const sep = `|${' --- |'.repeat(15 + GAME_CAMS.length)}`;
  const body = rows.map(
    (r) =>
      `| ${r.kind} | ${r.id} | ${r.enemy} | ${r.cls} | ${r.loaded ? '✓' : `✗ ${r.why}`} | ${r.block ? 'khối' : 'xương'} | ${r.errors.length} | ${num(r.height)} | ${num(r.top)} | ${num(r.radius)} | ${GAME_CAMS.map((c) => yes(r.fits[c])).join(' | ')} | ${r.clips} | ${r.block ? '(khối)' : r.missing.join(', ') || '–'} | ${r.harmless ? '(không ra đòn)' : atkCellText(r.atk.basic)} | ${atkCellText(r.atk.special)} | ${r.flags.map((f) => FLAG_TEXT[f]).join(', ') || '–'} |`,
  );
  const over = overflowIds(rows);
  const tail = GAME_CAMS.filter((c) => c !== 'replay').map((c) => `- Tràn khung ${c} (${over[c].length}): ${over[c].join(', ') || '–'}`);
  return [head, sep, ...body, '', ...tail].join('\n');
}
