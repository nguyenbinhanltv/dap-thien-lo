// Dữ liệu thuần của bộ chỉnh sự kiện FX (DV2-3b, mô-đun Chiêu): hàng track = MỖI SỰ KIỆN của timeline (theo chỉ số trong `events`, đúng con trỏ JSON
// `/events/<i>`), các trường sửa được của từng loại sự kiện (kẹp theo đúng luật `validateFxTimeline` để sửa không sinh dữ liệu hỏng), hít khung 1/60 s.
// Không import renderer/runner: UI (Thanh thời gian, Thanh tra) và test node dùng thẳng. Logic có trạng thái (chọn, mắt/solo/khóa, áp sống, hoàn tác,
// lưu) ở fxEdit.ts.
import type { FxEvent, FxTimeline } from '@dtl/shared';

/** Vai của trường trong Thanh tra (theo concept: Cỡ · Thời điểm · Thời lượng · Cường độ); trường khác là "phụ". */
export type EvRole = 'size' | 'time' | 'dur' | 'intensity';
export type EvFieldKind = 'num' | 'vec3' | 'bool' | 'enum' | 'tone';

export interface EvFieldSpec {
  key: string;
  kind: EvFieldKind;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: readonly string[];
  role?: EvRole;
}

/** Tầng màu của bảng màu nhánh (`render/vfx/palette.ts`): ô màu của Thanh tra chỉ chọn trong đây (bảng màu dự án). */
export const FX_TONES = ['core', 'body', 'rim', 'accent', 'shadow'] as const;
/** Một khung 1/60 s: kéo thanh sự kiện hít theo bước này. */
export const FRAME = 1 / 60;
/** Trần mốc `t` (giây) theo `validateFxTimeline`. */
export const T_RANGE = [-3, 3] as const;

const n = (key: string, min: number, max: number, step: number, unit = '', role?: EvRole): EvFieldSpec => ({ key, kind: 'num', min, max, step, unit, ...(role ? { role } : {}) });
const v3 = (key: string, min: number, max: number, step: number, unit = ''): EvFieldSpec => ({ key, kind: 'vec3', min, max, step, unit });
const b = (key: string): EvFieldSpec => ({ key, kind: 'bool' });
const e = (key: string, options: readonly string[]): EvFieldSpec => ({ key, kind: 'enum', options });
const tone: EvFieldSpec = { key: 'tone', kind: 'tone', options: FX_TONES };
const offset = v3('offset', -20, 20, 0.05, 'm');

/** Trường chung mọi loại: mốc (giây so với mốc neo), neo, bậc chất lượng tối thiểu. */
const COMMON: readonly EvFieldSpec[] = [n('t', T_RANGE[0], T_RANGE[1], 0.01, 's', 'time'), e('from', ['hit', 'start']), n('tier', 0, 2, 1)];

/**
 * Trường sửa được theo loại sự kiện. Biên = luật của `validateFxTimeline` (`packages/shared/src/fxtimeline.ts`) nơi có luật, còn lại là khoảng an toàn
 * cho hình. Chỉ trường ĐÃ CÓ trong file hiện ra (JSON sống không tạo khóa mới: `setAt` của liveData.ts).
 */
export const EV_FIELDS: Readonly<Record<string, readonly EvFieldSpec[]>> = {
  mesh: [
    n('dur', 0.01, 4, 0.01, 's', 'dur'),
    n('scale', 0.02, 12, 0.05, '', 'size'),
    n('alpha', 0, 1, 0.01, '', 'intensity'),
    n('scaleTo', 0.02, 12, 0.05),
    tone,
    n('sweep', 0, 1, 0.01),
    n('erodeFrom', 0, 1, 0.01),
    n('ragged', 0, 1, 0.01),
    n('spin', -1440, 1440, 5, '°/s'),
    offset,
    v3('rot', -360, 360, 1, '°'),
    b('billboard'),
    b('follow'),
    b('shadow'),
    b('ink'),
    b('cross'),
    b('camFade'),
  ],
  particles: [n('life', 0.05, 4, 0.01, 's', 'dur'), n('size', 0.01, 3, 0.01, '', 'size'), n('n', 1, 400, 1, '', 'intensity'), tone, n('speed', 0, 40, 0.1, 'm/s'), n('spread', 0, 1, 0.01), n('grav', -30, 30, 0.1), offset, b('back'), b('inward')],
  decal: [n('dur', 0.05, 8, 0.01, 's', 'dur'), n('r', 0.1, 20, 0.05, 'm', 'size'), n('alpha', 0, 1, 0.01, '', 'intensity'), tone, n('grow', 0, 4, 0.01, 's'), n('yaw', -180, 180, 1, '°'), n('lift', 0, 0.5, 0.01, 'm'), offset, b('ink')],
  trail: [n('dur', 0.02, 2, 0.01, 's', 'dur'), tone],
  hitstop: [n('ms', 40, 80, 1, 'ms', 'dur')],
  shake: [n('level', 0, 0.6, 0.01, '', 'intensity')],
  flash: [n('amount', 0, 0.3, 0.01, '', 'intensity')],
  bolt: [n('scale', 0.05, 4, 0.05, '', 'size'), n('thick', 0.1, 6, 0.05), tone, offset, b('ink')],
  camera: [n('dur', 0.05, 4, 0.01, 's', 'dur'), n('pull', 0, 0.4, 0.01, '', 'intensity'), n('fov', 0, 8, 0.1, '°')],
  slowmo: [n('ms', 40, 300, 1, 'ms', 'dur'), n('scale', 0.2, 0.9, 0.01, '', 'intensity')],
  vignette: [n('ms', 100, 900, 5, 'ms', 'dur'), n('amount', 0, 0.5, 0.01, '', 'intensity'), e('tone', ['dark', 'light'])],
  soundAt: [n('gain', 0, 1.5, 0.01, '', 'intensity'), n('rate', 0.6, 1.6, 0.01), n('jitter', 0, 0.25, 0.01)],
  sound: [n('gain', 0, 1.5, 0.01, '', 'intensity')],
  impact: [n('frames', 1, 2, 1, '', 'intensity'), e('tint', ['ink', 'warm', 'cool'])],
  kiem: [n('dur', 0.05, 6, 0.01, 's', 'dur')],
};

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isVec3 = (x: unknown): x is [number, number, number] => Array.isArray(x) && x.length === 3 && x.every(isNum);

/** Trường của sự kiện `ev` sửa được ở Thanh tra: theo loại, chỉ khóa có sẵn và đúng kiểu (`scale` mảng = vec3). */
export function fieldsOf(ev: FxEvent): EvFieldSpec[] {
  const o = ev as unknown as Record<string, unknown>;
  const out: EvFieldSpec[] = [];
  for (const f of [...COMMON, ...(EV_FIELDS[ev.type] ?? [])]) {
    if (!Object.hasOwn(o, f.key)) continue;
    const v = o[f.key];
    if (f.kind === 'num' && isVec3(v) && (f.key === 'scale' || f.key === 'scaleTo')) out.push({ ...f, kind: 'vec3' });
    else if (f.kind === 'num' ? isNum(v) : f.kind === 'vec3' ? isVec3(v) : f.kind === 'bool' ? typeof v === 'boolean' : typeof v === 'string' && (!f.options || f.options.includes(v))) out.push(f);
  }
  return out;
}

/** Trường của vai `role` (Cỡ/Thời điểm/Thời lượng/Cường độ) nếu sự kiện có. */
export const roleField = (ev: FxEvent, role: EvRole): EvFieldSpec | undefined => fieldsOf(ev).find((f) => f.role === role);

const dec = (x: number, d = 4): number => Math.round(x * 10 ** d) / 10 ** d;

/** Giá trị hợp lệ cho trường `f` (kẹp biên, bước nguyên với trường đếm), hoặc null nếu sai kiểu. Số giữ tối đa 4 chữ số lẻ (JSON gọn). */
export function coerceField(f: EvFieldSpec, v: unknown): number | boolean | string | [number, number, number] | null {
  const clamp = (x: number): number => dec(Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, f.step === 1 ? Math.round(x) : x)));
  switch (f.kind) {
    case 'num':
      return isNum(v) ? clamp(v) : null;
    case 'vec3':
      return isVec3(v) ? [clamp(v[0]), clamp(v[1]), clamp(v[2])] : null;
    case 'bool':
      return typeof v === 'boolean' ? v : null;
    case 'enum':
    case 'tone':
      return typeof v === 'string' && (!f.options || f.options.includes(v)) ? v : null;
  }
}

/** Trường thời lượng của sự kiện để kéo mép thanh: khóa + hệ số đổi ra giây (`ms` = 1/1000); null nếu loại không có thời lượng. */
export function durKey(ev: FxEvent): { key: string; toSec: number; min: number; max: number } | null {
  const f = roleField(ev, 'dur');
  if (!f || f.kind !== 'num') return null;
  const toSec = f.unit === 'ms' ? 1 / 1000 : 1;
  return { key: f.key, toSec, min: f.min! * toSec, max: f.max! * toSec };
}

/** Độ dài (giây) của thanh sự kiện: thời lượng thật nếu có, không thì 0,1 s (chớp/rung/âm). */
export function evDur(ev: object): number {
  const o = ev as { dur?: number; life?: number; ms?: number };
  return Math.max(0.05, o.dur ?? o.life ?? (o.ms !== undefined ? o.ms / 1000 : 0.1));
}

/** Hít một độ dời (giây) về bội số của khung 1/60 s. */
export const snapFrame = (dt: number): number => Math.round(dt / FRAME) * FRAME;

export type EvTone = 'gold' | 'jade' | 'ink';
export const evTone = (type: string): EvTone =>
  type === 'mesh' || type === 'kiem' || type === 'trail' || type === 'bolt' ? 'gold' : type === 'decal' || type === 'particles' || type === 'impact' ? 'jade' : 'ink';

/** Nhãn ngắn của sự kiện (loại · hình/kịch bản/kiểu). */
export function evLabel(ev: FxEvent): string {
  const o = ev as { type: string; shape?: string; skill?: string; kind?: string; tex?: string; id?: string };
  const sub = o.shape ?? (o.type === 'kiem' ? o.skill : o.type === 'particles' ? o.kind : o.type === 'decal' ? o.tex : o.type === 'sound' || o.type === 'soundAt' ? o.id : undefined);
  return sub ? `${o.type} · ${sub}` : o.type;
}

/** Hàng track của một sự kiện: mọi lần phát (neo `hit` × mỗi mốc trúng được chọn), mốc đầu, bị bỏ vì bậc chất lượng. */
export interface EvRow {
  idx: number;
  key: string;
  type: string;
  label: string;
  /** Lần phát (giây từ lúc bấm, chưa kẹp 0), theo thứ tự mốc trúng. */
  segs: { t0: number; dur: number }[];
  /** Mốc đầu (đã kẹp 0) và thời lượng của thanh chính. */
  t0: number;
  dur: number;
  tone: EvTone;
  /** Bậc chất lượng hiện tại không phát sự kiện này (`tier` cao hơn). */
  skip: boolean;
}

/**
 * Hàng track theo CHỈ SỐ sự kiện (không qua `scheduleEvents`: tắt lớp bằng mắt/solo không làm mất hàng), cùng luật mốc với runner: `from: "start"` = `t`,
 * còn lại `hitAt[i] + t` cho mỗi mốc trúng mà `hit` chọn. Sắp theo mốc đầu (ổn định theo chỉ số).
 */
export function eventRows(events: readonly FxEvent[], hitAt: readonly number[], tier: 0 | 1 | 2): EvRow[] {
  const rows = events.map((ev, idx): EvRow => {
    const sel = ev.hit;
    const segs: { t0: number; dur: number }[] = [];
    const d = evDur(ev);
    if (ev.from === 'start') segs.push({ t0: ev.t, dur: d });
    else hitAt.forEach((h, i) => (sel === undefined || (typeof sel === 'number' ? sel === i : sel.includes(i))) && segs.push({ t0: h + ev.t, dur: d }));
    const first = segs[0] ?? { t0: 0, dur: d };
    return { idx, key: `ev${idx}`, type: ev.type, label: evLabel(ev), segs, t0: Math.max(0, first.t0), dur: d, tone: evTone(ev.type), skip: (ev.tier ?? 0) > tier };
  });
  return rows.sort((a, b2) => a.t0 - b2.t0 || a.idx - b2.idx);
}

/** Đoạn xem trước quanh sự kiện (concept: "0,80 – 1,60 s" lặp): 0,4 s trước mốc đầu tới 0,4 s sau khi tắt, kẹp trong trục. */
export function previewSpan(row: Pick<EvRow, 't0' | 'dur'>, axis: number): { a: number; b: number } {
  const a = Math.max(0, Math.round((row.t0 - 0.4) * 100) / 100);
  const b = Math.min(Math.max(axis, row.t0 + row.dur), Math.round((row.t0 + row.dur + 0.4) * 100) / 100);
  return { a, b: Math.max(b, a + 0.1) };
}

/** Đường dẫn file JSON của timeline (tương đối gốc repo). */
export const fxPath = (tlId: string): string => `packages/content/data/fx/${tlId}.json`;
/** Con trỏ JSON của một trường sự kiện. */
export const evPtr = (idx: number, key: string): string => `/events/${idx}/${key}`;

/** Sự kiện thứ `idx` của timeline (dữ liệu đang chạy). */
export const eventAt = (tl: FxTimeline | undefined, idx: number): FxEvent | undefined => tl?.events[idx];
