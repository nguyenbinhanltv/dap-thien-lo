// Hằng số + bảng "Chạy hết" của bàn thử FX (DV2-3a), tách khỏi fxbench.ts để UI (FieldBar, Thanh tra, Kiểm toàn bộ) import không kéo theo
// runner FX/renderer (test SSR của vỏ chạy trong node). fxbench.ts xuất lại mọi thứ ở đây.
import type { FxQuality } from '@dtl/shared';
import type { LongUyenStyleKey } from '../../render/weapons/longUyen/sword';
import { flagSevere, fmtPct, type FxFlag } from './fxMeterData';

/** Chế độ Soi của chiêu: phát FX thẳng (bàn thử FX) hay trận mô phỏng (đường `lab` cũ, DV2-0c). */
export type FxBenchMode = 'fx' | 'sim';
export const DV_FX_MODES: readonly FxBenchMode[] = ['fx', 'sim'];
/** Số hình nộm của bàn thử FX. */
export const DV_FX_COUNTS = [1, 3, 5, 30] as const;
export type FxCount = (typeof DV_FX_COUNTS)[number];
export type FxLayout = 'row' | 'arc';
export const DV_FX_LAYOUTS: readonly FxLayout[] = ['row', 'arc'];
export const DV_FX_QUALITIES: readonly FxQuality[] = ['low', 'medium', 'high'];
/** Trần của biến trạng thái theo chỗ đọc của game: Kiếm Ý thêm tối đa 5 (`kiemSkills.ts` Vạn Kiếm/Lôi Đình), Kiếm Ấn tối đa 3 (Truy Hồn), cấp chiêu 1–5 (`levelScale`). */
export const FX_STATE_RANGE = { kiemY: [0, 5], marks: [0, 3], lv: [1, 5] } as const;
/** Khoảng cách hình nộm (m) và khoảng chừa giữa hai lần phát khi lặp (giây). */
export const FX_DIST_RANGE = [1.5, 14] as const;
export const FX_LOOP_GAP = 0.8;
/** Trạng thái xem của chiêu (Thanh tra mô-đun Chiêu). Không phải núm `tunables()`: không lưu vào bộ chỉnh, không xuất bản vá. */
export interface FxView {
  kiemY: number;
  marks: number;
  lv: number;
  fxq: FxQuality;
  style: LongUyenStyleKey;
  /** Xem như FX của người khác (`mine = false`). */
  others: boolean;
  /** Trận mô phỏng: ghim Kiếm Ý/Kiếm Ấn/cấp chiêu thay vì theo mô phỏng. */
  pinSim: boolean;
}

export interface FxBenchOpts {
  count: FxCount;
  layout: FxLayout;
  dist: number;
}

/** Một dòng bảng "Chạy hết". */
export interface FxRunRow {
  id: string;
  skill: string;
  owner: string;
  /** Có ít nhất một sự kiện được phát (nhật ký runner) và không ném lỗi. */
  played: boolean;
  errors: string[];
  /** Đỉnh trong lần phát: draw call, lưới FX trong pool, hạt, instance bộ Kiếm tu. */
  draw: number;
  mesh: number;
  particles: number;
  kiem: number;
  /** Thời gian làm nóng shader (ms), 0 nếu đã nóng. */
  warmMs: number;
  /** DV2-3c, đo theo thời gian (fxMeter.ts): % điểm chói ≥ 235 / ≥ 250 đỉnh của ô sân, giây của mẫu chói nhất. */
  l235: number;
  l250: number;
  at: number;
  /** Nền: % ≥ 235 / ≥ 250 của mẫu đầu, lúc vừa phát (cờ xét đỉnh − nền). */
  b235: number;
  b250: number;
  /** Pool `KF`: ô `KF.planes` bận đỉnh, job bận đỉnh, số lần bị từ chối chỗ trong lần phát. */
  busy: number;
  jobs: number;
  drops: number;
  /** Tam giác đỉnh, draw call ngay trước khi phát (phần của FX = `draw` − `draw0`). */
  tris: number;
  draw0: number;
  /** Số mẫu điểm ảnh đã đọc (0 = không đọc được). */
  samples: number;
  /** Ảnh thu nhỏ (data URL JPEG) ở khoảnh khắc chói nhất. */
  thumb: string;
  flags: FxFlag[];
}

/**
 * Tóm tắt bảng Chạy hết: đạt khi mọi timeline phát được và không lỗi console. DV2-3c: `measured` = dòng đọc được điểm ảnh, `flagged` = dòng có cờ nặng
 * (chói, pool bị bỏ, vượt draw, không đọc được), `warned` = chỉ cờ nóng ≥ 235. Cờ là phát hiện để xem, không làm hỏng `ok`.
 */
export function runVerdict(rows: readonly FxRunRow[]): { ok: boolean; total: number; played: number; errors: number; measured: number; flagged: number; warned: number } {
  const played = rows.filter((r) => r.played).length;
  const errors = rows.reduce((n, r) => n + r.errors.length, 0);
  const measured = rows.filter((r) => r.samples > 0).length;
  const flagged = rows.filter((r) => r.flags.some(flagSevere)).length;
  const warned = rows.filter((r) => r.flags.length > 0 && !r.flags.some(flagSevere)).length;
  return { ok: rows.length > 0 && played === rows.length && errors === 0, total: rows.length, played, errors, measured, flagged, warned };
}

/** Trạng thái một dòng (ấn của bảng như concept 6): đạt / cảnh báo (chỉ cờ nóng) / hỏng (không phát, lỗi console, cờ nặng). */
export function rowStatus(r: FxRunRow): 'ok' | 'warn' | 'fail' {
  if (!r.played || r.errors.length || r.flags.some(flagSevere)) return 'fail';
  return r.flags.length ? 'warn' : 'ok';
}

/** Tên cờ ngắn trong bảng markdown (bảng dán vào PR/ghi chú; UI dùng i18n `dienvo.fxm.flag_*`). */
const FLAG_MD: Record<FxFlag, string> = { glare: 'chói', hot: 'nóng', drop: 'bỏ ô', draw: 'draw', noread: 'không đọc' };

/**
 * Bảng markdown của Chạy hết (dán vào PR/ghi chú). `img(r)` = đường ảnh thu nhỏ của dòng (báo cáo `pnpm shots dienvo` lưu ảnh ra file); bỏ trống thì không
 * có cột ảnh (data URL quá dài cho clipboard).
 */
export function runMarkdown(rows: readonly FxRunRow[], img?: (r: FxRunRow) => string): string {
  const cols = ['timeline', 'chiêu', ...(img ? ['ảnh chói nhất'] : []), 'phát', 'lỗi', '≥235 đỉnh', '≥250 đỉnh', 'nền ≥235/≥250', 'lúc s', 'pool ô/job/bỏ', 'draw mốc→đỉnh', 'tam giác', 'cờ', 'lưới', 'hạt', 'kiem', 'nóng ms'];
  const head = `| ${cols.join(' | ')} |\n|${cols.map(() => ' --- |').join('')}`;
  const body = rows.map((r) => {
    const src = img ? img(r) : '';
    const pic = img ? [src ? `![](${src})` : '–'] : [];
    const lum = r.samples ? [fmtPct(r.l235), fmtPct(r.l250), `${fmtPct(r.b235)} / ${fmtPct(r.b250)}`, r.at.toFixed(2)] : ['–', '–', '–', '–'];
    const flags = r.flags.map((f) => FLAG_MD[f]).join(', ') || '–';
    const cells = [r.id, `${r.owner}:${r.skill}`, ...pic, r.played ? 'có' : 'KHÔNG', r.errors.length, ...lum, `${r.busy}/${r.jobs}/${r.drops}`, `${r.draw0}→${r.draw}`, r.tris, flags, r.mesh, r.particles, r.kiem, Math.round(r.warmMs)];
    return `| ${cells.join(' | ')} |`;
  });
  return [head, ...body].join('\n');
}
