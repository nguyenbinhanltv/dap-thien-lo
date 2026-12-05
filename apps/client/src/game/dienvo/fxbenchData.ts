// Hằng số + bảng "Chạy hết" của bàn thử FX (DV2-3a), tách khỏi fxbench.ts để UI (FieldBar, Thanh tra, Kiểm toàn bộ) import không kéo theo
// runner FX/renderer (test SSR của vỏ chạy trong node). fxbench.ts xuất lại mọi thứ ở đây.
import type { FxQuality } from '@dtl/shared';
import type { LongUyenStyleKey } from '../../render/weapons/longUyen/sword';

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
}

/** Tóm tắt bảng Chạy hết: đạt khi mọi timeline phát được và không lỗi console. */
export function runVerdict(rows: readonly FxRunRow[]): { ok: boolean; total: number; played: number; errors: number } {
  const played = rows.filter((r) => r.played).length;
  const errors = rows.reduce((n, r) => n + r.errors.length, 0);
  return { ok: rows.length > 0 && played === rows.length && errors === 0, total: rows.length, played, errors };
}

/** Bảng markdown của Chạy hết (dán vào PR/ghi chú). */
export function runMarkdown(rows: readonly FxRunRow[]): string {
  const head = '| timeline | chiêu | phát | lỗi | draw | lưới | hạt | kiem | nóng ms |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |';
  return [head, ...rows.map((r) => `| ${r.id} | ${r.owner}:${r.skill} | ${r.played ? 'có' : 'KHÔNG'} | ${r.errors.length} | ${r.draw} | ${r.mesh} | ${r.particles} | ${r.kiem} | ${Math.round(r.warmMs)} |`)].join('\n');
}
