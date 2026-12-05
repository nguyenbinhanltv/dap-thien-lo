// "Kiểm toàn bộ" của Diễn Võ Trường (Đ4): Soi mỗi loại đối tượng + Thanh thời gian (DV2-0c), rồi mọi đấu trường (kể cả Chơi tay), mọi mục của Thanh tra
// ở mô-đun Trận (= thẻ cũ, DV2-0a), Thư viện của từng mô-đun (DV2-0b: chọn mục đầu), Thanh tra (DV2-1b: đổi một núm → chấm đã đổi → hoàn tác về gốc,
// bộ đo chạy 1 s có tóm tắt), Quái (DV2-4a: mẫu quái/Ải Chủ tải đủ, đo được) và Bộ chỉnh (DV2-1c: lưu A/B → `\` qua lại đúng giá trị → xuất bản vá/URL khứ hồi), mỗi bước ghi số đo + lỗi console, rồi
// tóm tắt.
// Cùng trình tự với `pnpm shots dienvo` (tools/perf/src/scenarios/dienvo.ts; công cụ đó còn chụp ảnh và đo khung đen thật).
// Đổi giữa phát lại và Chơi tay phải tải lại trang: tiến độ giữ ở sessionStorage rồi chạy tiếp sau khi bảng gắn lại.
// DV2-6a (bộ hồi quy): các bước hàng loạt (Chạy tất cả chiêu, Chạy tất cả quái, clip ba model + lớp xử lý, phòng di chuyển, Mặc thử/vật phẩm) gộp thành
// NHÓM (`BATCH_GROUPS`), mỗi nhóm một trạng thái đạt / cảnh báo / hỏng; lượt kiểm chạy bản ngắn (mặc định) hoặc bản đủ (`CheckRun.full`), cả bộ hoặc chỉ
// các nhóm hàng loạt (`CheckRun.scope = 'batch'`).
import { t } from '@dtl/content';
import { DV_ARENAS, type DvArena } from './scene';
import { DV_SECTIONS, moduleLabel, sectionLabel, type DvModule, type DvSection } from './modules';
import type { DvKind } from './selection';
import { STEP_SEC } from './transport';

export type CheckStep =
  | { kind: 'soi'; sel: DvKind }
  | { kind: 'time' }
  | { kind: 'anim' }
  | { kind: 'layers' }
  | { kind: 'mon' }
  | { kind: 'arena'; arena: DvArena }
  | { kind: 'sec'; sec: DvSection }
  | { kind: 'lib'; mod: DvModule }
  | { kind: 'insp' }
  | { kind: 'ab' }
  | { kind: 'fx' }
  | { kind: 'fxedit' }
  | { kind: 'loco' }
  | { kind: 'item' };

/** Loại đối tượng Soi được kiểm (mỗi loại một mẫu, chọn ở `CheckDeps.soi`). */
export const SOI_STEPS: readonly DvKind[] = ['char', 'clip', 'skill', 'monster', 'boss', 'item'];
/** Sai số cho phép của bước Thanh thời gian (giây): Bước 1 phải cộng đúng 1/60 s. */
export const STEP_TOL = 0.002;

/** Mô-đun kiểm ở Thư viện (Trận không kiểm ở đây: chọn cảnh là dựng lại trận, đã có bước đấu trường). */
export const LIB_CHECK_MODULES: readonly DvModule[] = ['skill', 'char', 'monster', 'item'];

/** Mục kiểm ở đấu trường Chơi tay (mục còn lại đã kiểm ở sân khấu phát lại; Chơi tay có ruột khác ở Chơi tay, Thời gian/Camera, HUD). */
export const ACTION_SECTIONS: readonly DvSection[] = ['play', 'time', 'hud', 'log'];

/**
 * Trình tự cả bộ: Soi mỗi loại đối tượng → Thanh thời gian (Dừng → Bước) → clip ba model → lớp xử lý → quái → các đấu trường phát lại → mọi mục
 * → Thư viện từng mô-đun → Thanh tra (núm/hoàn tác/số đo) → Bộ chỉnh A/B → Phát FX (Chạy hết rút gọn / đủ) → Sự kiện FX (sửa/hoàn tác/lưu thử)
 * → Vật phẩm (DV2-6a) → Chơi tay → Phòng di chuyển (DV2-2c: chạy thẳng; bản đủ: cả bộ kịch bản) → các mục riêng của Chơi tay.
 */
export function checkSteps(scope: CheckScope = 'all'): CheckStep[] {
  if (scope === 'batch') return [...BATCH_STEPS];
  const replay = DV_ARENAS.filter((a) => a !== 'action');
  return [
    ...SOI_STEPS.map((sel): CheckStep => ({ kind: 'soi', sel })),
    { kind: 'time' },
    { kind: 'anim' },
    { kind: 'layers' },
    { kind: 'mon' },
    ...replay.map((arena): CheckStep => ({ kind: 'arena', arena })),
    ...DV_SECTIONS.map((sec): CheckStep => ({ kind: 'sec', sec })),
    ...LIB_CHECK_MODULES.map((mod): CheckStep => ({ kind: 'lib', mod })),
    { kind: 'insp' },
    { kind: 'ab' },
    { kind: 'fx' },
    { kind: 'fxedit' },
    { kind: 'item' },
    { kind: 'arena', arena: 'action' },
    { kind: 'loco' },
    ...ACTION_SECTIONS.map((sec): CheckStep => ({ kind: 'sec', sec })),
  ];
}

/** Phạm vi một lượt kiểm: cả bộ, hoặc chỉ các nhóm hàng loạt (DV2-6a). */
export type CheckScope = 'all' | 'batch';

/** Nhóm kiểm hàng loạt (DV2-6a): Chiêu · Quái · Clip · Phòng di chuyển · Vật phẩm. */
export const BATCH_GROUPS = ['skill', 'mon', 'clip', 'loco', 'item'] as const;
export type BatchGroup = (typeof BATCH_GROUPS)[number];
/** Bước thuộc từng nhóm (tên bước như `stepName`). */
export const GROUP_STEPS: Readonly<Record<BatchGroup, readonly string[]>> = {
  skill: ['fx', 'fxedit'],
  mon: ['mon'],
  clip: ['anim', 'layers'],
  loco: ['loco'],
  item: ['item'],
};

/**
 * Trình tự "chỉ hàng loạt": Vật phẩm (thuần, không cần sân) → clip/lớp/quái (Soi) → chiêu (Soi chiêu, Phát FX) → Chơi tay (tải lại trang) → phòng di chuyển.
 * Bước Chơi tay ở đây chỉ để vào sân có `ActionSim` cục bộ; không thuộc nhóm nào.
 */
const BATCH_STEPS: readonly CheckStep[] = [
  { kind: 'item' },
  { kind: 'anim' },
  { kind: 'layers' },
  { kind: 'mon' },
  { kind: 'fx' },
  { kind: 'fxedit' },
  { kind: 'arena', arena: 'action' },
  { kind: 'loco' },
];

export const stepName = (s: CheckStep): string =>
  s.kind === 'soi'
    ? `soi:${s.sel}`
    : s.kind === 'arena'
      ? `arena:${s.arena}`
      : s.kind === 'sec'
        ? `sec:${s.sec}`
        : s.kind === 'lib'
          ? `lib:${s.mod}`
          : s.kind;

/** Nhãn hiển thị của bước (`arena:boss` → "Đấu trường · Ải Chủ"). */
export function stepLabel(name: string): string {
  const [k, v = ''] = name.split(':');
  if (k === 'soi') return t('dienvo.check.step_soi', { name: t(`dienvo.soi.kind.${v}`) });
  if (k === 'time') return t('dienvo.check.step_time');
  if (k === 'anim') return t('dienvo.check.step_anim');
  if (k === 'layers') return t('dienvo.check.step_layers');
  if (k === 'mon') return t('dienvo.check.step_mon');
  if (k === 'insp') return t('dienvo.check.step_insp');
  if (k === 'ab') return t('dienvo.check.step_ab');
  if (k === 'fx') return t('dienvo.check.step_fx');
  if (k === 'loco') return t('dienvo.check.step_loco');
  if (k === 'fxedit') return t('dienvo.check.step_fxedit');
  if (k === 'item') return t('dienvo.check.step_item');
  if (k === 'lib') return t('dienvo.check.step_lib', { name: moduleLabel(v as DvModule) });
  return k === 'arena'
    ? t('dienvo.check.step_arena', { name: t(`dienvo.arena.${v}`) })
    : t('dienvo.check.step_sec', { name: sectionLabel(v as DvSection) });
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
  /** Ruột mục đã hiện (bước mục) / mục Thư viện được chọn và hiện viền chọn (bước Thư viện) / Thanh tra qua (bước Thanh tra); bước đấu trường: luôn true. */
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
  /** Cảnh báo của bước hàng loạt (DV2-6a): mã `WarnCode` kèm số mục (`glare:2`); không làm hỏng bước. */
  warn?: string[];
  sample: CheckSample;
}

/**
 * Mã cảnh báo của bước hàng loạt (i18n `dienvo.check.warn_<mã>`, tham số `n` = số mục): cờ của Chạy tất cả chiêu (chói, nóng, pool bỏ ô, vượt draw,
 * không đọc được điểm ảnh), cờ của Chạy tất cả quái (lệch khung trúng, cỡ lạ, thiếu clip chuẩn, tràn khung camera game), phòng di chuyển (kịch bản thiếu số đo).
 */
export type WarnCode = 'glare' | 'hot' | 'drop' | 'draw' | 'noread' | 'skew' | 'size' | 'clip' | 'over' | 'gait';
export const WARN_CODES: readonly WarnCode[] = ['glare', 'hot', 'drop', 'draw', 'noread', 'skew', 'size', 'clip', 'over', 'gait'];
/** `glare:2` → { code, n }; mã lạ → null. */
export function parseWarn(w: string): { code: WarnCode; n: number } | null {
  const [c = '', n = '1'] = w.split(':');
  return (WARN_CODES as readonly string[]).includes(c) ? { code: c as WarnCode, n: Number(n) || 0 } : null;
}

/** Kết quả một bước hàng loạt: qua/hỏng + cảnh báo. Bước trả `boolean` (cũ) = qua/hỏng, không cảnh báo. */
export interface BatchOut {
  ok: boolean;
  warn: string[];
}
export const batchOut = (r: boolean | BatchOut): BatchOut => (typeof r === 'boolean' ? { ok: r, warn: [] } : r);
/** Đếm mục theo mã: { glare: 2, hot: 0 } → ['glare:2'] (bỏ mã 0, giữ thứ tự `WARN_CODES`). */
export const warnList = (m: Partial<Record<WarnCode, number>>): string[] => WARN_CODES.filter((c) => (m[c] ?? 0) > 0).map((c) => `${c}:${m[c]}`);

/** Trạng thái của một bước / một nhóm: đạt · cảnh báo · hỏng (nhóm chưa có bước nào chạy: 'none'). */
export type CheckStatus = 'pass' | 'warn' | 'fail';
export const resultStatus = (r: CheckResult): CheckStatus => (!r.ok ? 'fail' : r.warn?.length ? 'warn' : 'pass');

export interface GroupState {
  group: BatchGroup;
  status: CheckStatus | 'none';
  /** Bước của nhóm đã chạy. */
  steps: CheckResult[];
  /** Cảnh báo gộp (mã:số, cộng dồn theo mã). */
  warn: string[];
}

/** Trạng thái từng nhóm hàng loạt: hỏng nếu một bước hỏng, cảnh báo nếu một bước có cảnh báo, đạt khi mọi bước đã chạy đều qua sạch. */
export function groupStates(rs: readonly CheckResult[]): GroupState[] {
  return BATCH_GROUPS.map((group) => {
    const steps = rs.filter((r) => GROUP_STEPS[group].includes(r.step));
    const sum: Partial<Record<WarnCode, number>> = {};
    for (const r of steps)
      for (const w of r.warn ?? []) {
        const p = parseWarn(w);
        if (p) sum[p.code] = (sum[p.code] ?? 0) + p.n;
      }
    const st = steps.map(resultStatus);
    const status: GroupState['status'] = !steps.length ? 'none' : st.includes('fail') ? 'fail' : st.includes('warn') ? 'warn' : 'pass';
    return { group, status, steps, warn: warnList(sum) };
  });
}

/**
 * Phán một bước. "blank" = khung không vẽ gì (0 draw call hoặc 0 tam giác): dấu hiệu khung đen/hỏng renderer trong trình duyệt;
 * đo độ sáng ảnh thật thì dùng `pnpm shots dienvo` (đọc pixel WebGPU từ trang không ổn định).
 */
export function verdict(step: CheckStep, s: CheckSample, warn?: readonly string[]): CheckResult {
  const why: CheckResult['why'] = [];
  if (s.errors.length) why.push('errors');
  if (!(s.drawCalls > 0 && s.triangles > 0)) why.push('blank');
  if (s.sceneError) why.push('scene');
  if (!s.arenaOk) why.push('arena');
  if (!s.panelOk) why.push('panel');
  if (s.soiOk === false) why.push('soi');
  if (s.timeOk === false) why.push('time');
  return { step: stepName(step), ok: why.length === 0, why, ...(warn?.length ? { warn: [...warn] } : {}), sample: s };
}

export interface CheckSummary {
  total: number;
  passed: number;
  failed: CheckResult[];
  /** Bước qua nhưng có cảnh báo (DV2-6a). */
  warned: number;
  errors: number;
  /** Trạng thái từng nhóm hàng loạt (DV2-6a). */
  groups: { group: BatchGroup; status: CheckStatus | 'none'; warn: string[] }[];
  full: boolean;
  scope: CheckScope;
}

export function summarize(rs: readonly CheckResult[], o: { full?: boolean; scope?: CheckScope } = {}): CheckSummary {
  const failed = rs.filter((r) => !r.ok);
  return {
    total: rs.length,
    passed: rs.length - failed.length,
    failed,
    warned: rs.filter((r) => r.ok && r.warn?.length).length,
    errors: rs.reduce((n, r) => n + r.sample.errors.length, 0),
    groups: groupStates(rs).map(({ group, status, warn }) => ({ group, status, warn })),
    full: !!o.full,
    scope: o.scope ?? 'all',
  };
}

// ---- tiến độ qua lần tải lại trang ----

export const CHECK_KEY = 'dtl.dienvo.check';

export interface CheckRun {
  /** Bước kế cần chạy. */
  next: number;
  results: CheckResult[];
  /** Bản đủ của các bước hàng loạt (DV2-6a); thiếu = bản ngắn. */
  full?: boolean;
  /** Cả bộ (thiếu) hoặc chỉ nhóm hàng loạt. */
  scope?: CheckScope;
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
  /** Thư viện (DV2-0b): về mô-đun `m`, hiện cột Thư viện, chọn mục đầu tiên của cây. */
  pickLib(m: DvModule): Promise<void>;
  /** Mục vừa chọn đang là lựa chọn và hiện (viền chọn) trong Thư viện. */
  libShown(m: DvModule): boolean;
  /** Thanh tra (DV2-1b): đổi một núm (nguồn thật, chưa có núm thì nguồn mẫu) → chấm đã đổi → hoàn tác về gốc; bộ đo 1 s có tóm tắt. true = qua. */
  inspect(): Promise<boolean>;
  /** Bộ chỉnh (DV2-1c): đổi núm → lưu A → đặt lại → lưu B → `\` qua lại đúng giá trị → bản vá + URL khứ hồi; trả về trạng thái cũ. true = qua. */
  ab(): Promise<boolean>;
  /**
   * Bàn thử FX (DV2-3a): Chạy hết bản rút gọn (mỗi chiêu một timeline; `full` = Chạy tất cả chiêu) — mọi timeline phát được, 0 lỗi console; cờ chói/pool/draw
   * = cảnh báo (DV2-6a). Thiếu = bỏ qua (qua).
   */
  fx?(full: boolean): Promise<boolean | BatchOut>;
  /** Sự kiện FX (DV2-3b): chọn sự kiện → đổi cường độ → lặp đoạn phát lại → Ctrl+Z về gốc → lưu thử không đổi file. Thiếu = bỏ qua (qua). */
  fxedit?(): Promise<boolean | BatchOut>;
  /** Vật phẩm (DV2-5b, DV2-6a): Mặc thử khớp `idle:balance`, So DPS, Luyện Bảo xác định (`full`: thêm build Lâm Thồn + 10000 lần). Thiếu = bỏ qua (qua). */
  item?(full: boolean): Promise<boolean | BatchOut>;
  meters(): { drawCalls: number; triangles: number };
  /** Lấy rồi xóa lỗi console gom được từ lần gọi trước. */
  takeErrors(): string[];
  /** Clip ba model (DV2-2a): Soi clip mẫu, cả ba model nạp, tua tới mốc trúng → mọi model đứng đúng mốc (`full`: thêm clip chạy có mốc chạm đất). true = qua. */
  anim?(full: boolean): Promise<boolean | BatchOut>;
  /** Lớp xử lý (DV2-2b): hàng soi chạy tại chỗ, Dừng; tắt từng lớp đang áp → khung xương đổi, bật lại → về như cũ; lớp vẽ có nét. true = qua. */
  layers?(): Promise<boolean | BatchOut>;
  /** Mô-đun Quái (DV2-4a): duyệt mẫu rút gọn (`sweepSample`; `full` = Chạy tất cả quái) → mọi mục tải được, đo được chiều cao, không lỗi console; cờ = cảnh báo. */
  mon?(full: boolean): Promise<boolean | BatchOut>;
  /** Phòng di chuyển (DV2-2c, ở Chơi tay): kịch bản chạy thẳng (`full` = cả bộ) → đủ khung, mô phỏng có bước, số đo là số. Thiếu = bỏ qua (qua). */
  loco?(full: boolean): Promise<boolean | BatchOut>;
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
export async function runCheck(
  deps: CheckDeps,
  run: CheckRun,
  onStep?: (r: CheckRun) => void,
  store: Store | null = session(),
): Promise<CheckResult[] | null> {
  const steps = checkSteps(run.scope);
  const full = !!run.full;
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
    } else if ((st.kind === 'anim' || st.kind === 'layers' || st.kind === 'mon') && deps.actionMode) {
      // hàng soi clip/quái chạy trên Soi (sân khấu phát lại): từ Chơi tay thì tải lại trang vào Soi như bước Soi
      saveRun(run, store);
      await deps.soi?.(st.kind === 'anim' ? 'clip' : 'monster');
      return null;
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
    } else if (st.kind === 'sec') {
      deps.setSec(st.sec);
      await deps.wait(SEC_SETTLE_MS);
    } else if (st.kind === 'lib') {
      await deps.pickLib(st.mod);
      await deps.wait(SEC_SETTLE_MS);
    }
    const out = batchOut(
      st.kind === 'insp'
        ? await deps.inspect()
        : st.kind === 'ab'
          ? await deps.ab()
          : st.kind === 'anim'
            ? ((await deps.anim?.(full)) ?? false)
            : st.kind === 'layers'
              ? ((await deps.layers?.()) ?? false)
              : st.kind === 'mon'
                ? ((await deps.mon?.(full)) ?? false)
                : st.kind === 'fx'
                  ? ((await deps.fx?.(full)) ?? true)
                  : st.kind === 'fxedit'
                    ? ((await deps.fxedit?.()) ?? true)
                    : st.kind === 'loco'
                      ? ((await deps.loco?.(full)) ?? true)
                      : st.kind === 'item'
                        ? ((await deps.item?.(full)) ?? true)
                        : true,
    );
    const inspOk = out.ok;
    const m = deps.meters();
    const r = deps.running();
    const res = verdict(st, {
      errors: deps.takeErrors(),
      drawCalls: m.drawCalls,
      triangles: m.triangles,
      sceneError: st.kind === 'soi' || st.kind === 'time' || st.kind === 'anim' || st.kind === 'layers' || st.kind === 'mon' || st.kind === 'item' ? '' : r.error,
      arenaOk: st.kind !== 'arena' || r.arena === st.arena,
      panelOk:
        st.kind === 'sec'
          ? deps.panelShown(st.sec)
          : st.kind === 'lib'
            ? deps.libShown(st.mod)
            : st.kind === 'insp' ||
                st.kind === 'ab' ||
                st.kind === 'anim' ||
                st.kind === 'layers' ||
                st.kind === 'mon' ||
                st.kind === 'fx' ||
                st.kind === 'fxedit' ||
                st.kind === 'loco' ||
                st.kind === 'item'
              ? inspOk
              : true,
      ...(soiOk !== undefined ? { soiOk } : {}),
      ...(timeOk !== undefined ? { timeOk } : {}),
    }, out.warn);
    run = { ...run, next: run.next + 1, results: [...run.results, res] };
    saveRun(run, store);
    onStep?.(run);
  }
  saveRun(null, store);
  return run.results;
}
