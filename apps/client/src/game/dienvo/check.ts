// "Kiểm toàn bộ" của Diễn Võ Trường (Đ4): Soi mỗi loại đối tượng + Thanh thời gian (DV2-0c), rồi mọi đấu trường (kể cả Chơi tay) và mọi mục của Thanh tra
// ở mô-đun Trận (= thẻ cũ, DV2-0a), mỗi bước ghi số đo + lỗi console, rồi tóm tắt.
// Cùng trình tự với `pnpm shots dienvo` (tools/perf/src/scenarios/dienvo.ts; công cụ đó còn chụp ảnh và đo khung đen thật).
// Đổi giữa phát lại và Chơi tay phải tải lại trang: tiến độ giữ ở sessionStorage rồi chạy tiếp sau khi bảng gắn lại.
import { t } from '@dtl/content';
import { DV_ARENAS, type DvArena } from './scene';
import { DV_SECTIONS, sectionLabel, type DvSection } from './modules';
import type { DvKind } from './selection';
import { STEP_SEC } from './transport';

export type CheckStep = { kind: 'soi'; sel: DvKind } | { kind: 'time' } | { kind: 'arena'; arena: DvArena } | { kind: 'sec'; sec: DvSection };

/** Loại đối tượng Soi được kiểm (mỗi loại một mẫu, chọn ở `CheckDeps.soi`). */
export const SOI_STEPS: readonly DvKind[] = ['char', 'clip', 'skill', 'monster', 'boss', 'item'];
/** Sai số cho phép của bước Thanh thời gian (giây): Bước 1 phải cộng đúng 1/60 s. */
export const STEP_TOL = 0.002;

/** Mục kiểm ở đấu trường Chơi tay (mục còn lại đã kiểm ở sân khấu phát lại; Chơi tay có ruột khác ở Chơi tay, Thời gian/Camera, HUD). */
export const ACTION_SECTIONS: readonly DvSection[] = ['play', 'time', 'hud'];

/** Trình tự: Soi mỗi loại đối tượng → Thanh thời gian (Dừng → Bước) → các đấu trường phát lại → mọi mục → Chơi tay → các mục riêng của Chơi tay. */
export function checkSteps(): CheckStep[] {
  const replay = DV_ARENAS.filter((a) => a !== 'action');
  return [
    ...SOI_STEPS.map((sel): CheckStep => ({ kind: 'soi', sel })),
    { kind: 'time' },
    ...replay.map((arena): CheckStep => ({ kind: 'arena', arena })),
    ...DV_SECTIONS.map((sec): CheckStep => ({ kind: 'sec', sec })),
    { kind: 'arena', arena: 'action' },
    ...ACTION_SECTIONS.map((sec): CheckStep => ({ kind: 'sec', sec })),
  ];
}

export const stepName = (s: CheckStep): string => (s.kind === 'soi' ? `soi:${s.sel}` : s.kind === 'time' ? 'time' : s.kind === 'arena' ? `arena:${s.arena}` : `sec:${s.sec}`);

/** Nhãn hiển thị của bước (`arena:boss` → "Đấu trường · Ải Chủ"). */
export function stepLabel(name: string): string {
  const [k, v = ''] = name.split(':');
  if (k === 'soi') return t('dienvo.check.step_soi', { name: t(`dienvo.soi.kind.${v}`) });
  if (k === 'time') return t('dienvo.check.step_time');
  return k === 'arena' ? t('dienvo.check.step_arena', { name: t(`dienvo.arena.${v}`) }) : t('dienvo.check.step_sec', { name: sectionLabel(v as DvSection) });
}

/** Số đo của một bước. */
export interface CheckSample {
  /** Lỗi console/trang mới trong bước này. */
  errors: string[];
  drawCalls: number;
  triangles: number;
  /** Lỗi dựng trận của bảng (i18n `dienvo.err.*`), '' nếu không. */
  sceneError: string;
  /** Đấu trường đang chạy đúng như bước yêu cầu (bước mục: luôn true). */
  arenaOk: boolean;
  /** Ruột mục đã hiện (bước đấu trường: luôn true). */
  panelOk: boolean;
  /** Bước Soi: đúng loại đối tượng đang hiện, không lỗi dựng (bước khác: bỏ trống). */
  soiOk?: boolean;
  /** Bước Thanh thời gian: Bước 1 cộng đúng một khung vào đồng hồ. */
  timeOk?: boolean;
}

export interface CheckResult {
  step: string;
  ok: boolean;
  /** Lý do hỏng (mã ngắn để test; UI dịch sang i18n). */
  why: ('errors' | 'blank' | 'scene' | 'arena' | 'panel' | 'soi' | 'time')[];
  sample: CheckSample;
}

/**
 * Phán một bước. "blank" = khung không vẽ gì (0 draw call hoặc 0 tam giác): dấu hiệu khung đen/hỏng renderer trong trình duyệt;
 * đo độ sáng ảnh thật thì dùng `pnpm shots dienvo` (đọc pixel WebGPU từ trang không ổn định).
 */
export function verdict(step: CheckStep, s: CheckSample): CheckResult {
  const why: CheckResult['why'] = [];
  if (s.errors.length) why.push('errors');
  if (!(s.drawCalls > 0 && s.triangles > 0)) why.push('blank');
  if (s.sceneError) why.push('scene');
  if (!s.arenaOk) why.push('arena');
  if (!s.panelOk) why.push('panel');
  if (s.soiOk === false) why.push('soi');
  if (s.timeOk === false) why.push('time');
  return { step: stepName(step), ok: why.length === 0, why, sample: s };
}

export interface CheckSummary {
  total: number;
  passed: number;
  failed: CheckResult[];
  errors: number;
}

export function summarize(rs: readonly CheckResult[]): CheckSummary {
  const failed = rs.filter((r) => !r.ok);
  return { total: rs.length, passed: rs.length - failed.length, failed, errors: rs.reduce((n, r) => n + r.sample.errors.length, 0) };
}

// ---- tiến độ qua lần tải lại trang ----

export const CHECK_KEY = 'dtl.dienvo.check';

export interface CheckRun {
  /** Bước kế cần chạy. */
  next: number;
  results: CheckResult[];
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const session = (): Store | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};

export function loadRun(store: Store | null = session()): CheckRun | null {
  try {
    const v = JSON.parse(store?.getItem(CHECK_KEY) ?? 'null') as CheckRun | null;
    return v && typeof v.next === 'number' && Array.isArray(v.results) ? v : null;
  } catch {
    return null;
  }
}

export function saveRun(r: CheckRun | null, store: Store | null = session()): void {
  try {
    if (r) store?.setItem(CHECK_KEY, JSON.stringify(r));
    else store?.removeItem(CHECK_KEY);
  } catch {
    /* không lưu được thì lần tải lại trang sẽ không chạy tiếp (bảng báo dừng giữa chừng) */
  }
}

// ---- bộ chạy (cần trình duyệt; phụ thuộc tiêm vào để test) ----

export interface CheckDeps {
  /** Đấu trường của sân khấu hiện tại có phải Chơi tay. */
  actionMode: boolean;
  /** Đặt đấu trường (đổi loại sân khấu thì trang tải lại: hàm không trả về). */
  setArena(a: DvArena): Promise<void>;
  /** Mở một mục của Thanh tra (về mô-đun Trận, hiện Thanh tra). */
  setSec(s: DvSection): void;
  /** Đấu trường của trận đang chạy + lỗi dựng trận. */
  running(): { arena: DvArena; error: string };
  panelShown(s: DvSection): boolean;
  meters(): { drawCalls: number; triangles: number };
  /** Lấy rồi xóa lỗi console gom được từ lần gọi trước. */
  takeErrors(): string[];
  /** Ở đấu trường Chơi tay: bật Tự lái (xem trận chạy thật khi đo). */
  warmAction?(): void;
  /** Soi một đối tượng mẫu của loại `k` (sân sang Soi; từ Chơi tay thì trang tải lại: hàm không trả về). */
  soi?(k: DvKind): Promise<void>;
  /** Soi đang hiện đúng loại `k`, đã dựng xong, không lỗi. */
  soiOk?(k: DvKind): boolean;
  /** Dừng → Bước 1 khung → trả độ tăng đồng hồ phòng tập (giây), rồi chạy lại. */
  stepClock?(): Promise<number>;
  /** Sân đang ở Soi (bước đấu trường phải dựng lại kịch bản dù cùng đấu trường). */
  inSoi?(): boolean;
  wait(ms: number): Promise<void>;
}

/** Thời gian chờ mỗi bước (ms): dựng trận + vài giây phát. */
export const ARENA_SETTLE_MS = 2500;
export const SEC_SETTLE_MS = 300;

/**
 * Chạy từ `run.next` tới hết, lưu tiến độ trước mỗi bước đổi đấu trường (trang có thể tải lại ở đó).
 * Trả về kết quả khi xong; `null` nếu dừng giữa chừng để trang tải lại (bước kế chạy tiếp sau khi bảng gắn lại).
 */
export async function runCheck(deps: CheckDeps, run: CheckRun, onStep?: (r: CheckRun) => void, store: Store | null = session()): Promise<CheckResult[] | null> {
  const steps = checkSteps();
  deps.takeErrors();
  while (run.next < steps.length) {
    const st = steps[run.next]!;
    let soiOk: boolean | undefined;
    let timeOk: boolean | undefined;
    if (st.kind === 'soi') {
      if (deps.actionMode) {
        // Soi chạy trên sân khấu phát lại: trang tải lại, bước này chạy lại sau khi bảng gắn lại
        saveRun(run, store);
        await deps.soi?.(st.sel);
        return null;
      }
      await deps.soi?.(st.sel);
      await deps.wait(ARENA_SETTLE_MS);
      soiOk = deps.soiOk?.(st.sel) ?? false;
    } else if (st.kind === 'time') {
      const d = deps.stepClock ? await deps.stepClock() : 0;
      timeOk = Math.abs(d - STEP_SEC) <= STEP_TOL;
    } else if (st.kind === 'arena') {
      const cross = (st.arena === 'action') !== deps.actionMode;
      if (cross) {
        // trang sẽ tải lại: lưu tiến độ, bước này chạy lại (đo) sau khi bảng gắn lại
        saveRun(run, store);
        await deps.setArena(st.arena);
        return null;
      }
      if (deps.running().arena !== st.arena || deps.inSoi?.()) await deps.setArena(st.arena);
      if (st.arena === 'action') deps.warmAction?.();
      await deps.wait(ARENA_SETTLE_MS);
    } else {
      deps.setSec(st.sec);
      await deps.wait(SEC_SETTLE_MS);
    }
    const m = deps.meters();
    const r = deps.running();
    const res = verdict(st, {
      errors: deps.takeErrors(),
      drawCalls: m.drawCalls,
      triangles: m.triangles,
      sceneError: st.kind === 'arena' || st.kind === 'sec' ? r.error : '',
      arenaOk: st.kind !== 'arena' || r.arena === st.arena,
      panelOk: st.kind !== 'sec' || deps.panelShown(st.sec),
      ...(soiOk !== undefined ? { soiOk } : {}),
      ...(timeOk !== undefined ? { timeOk } : {}),
    });
    run = { next: run.next + 1, results: [...run.results, res] };
    saveRun(run, store);
    onStep?.(run);
  }
  saveRun(null, store);
  return run.results;
}
