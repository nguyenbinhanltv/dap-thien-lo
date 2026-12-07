/**
 * Sổ núm `tunables()` (Diễn Võ Trường 2.0, DV2-1a): hằng số PHẦN HÌNH của client (animation, thân, lò xo, camera, VFX…) khai một lần ở cấp
 * module, đọc trực tiếp mỗi khung như object thường, và chỉnh sống được ở Thanh tra của phòng tập (trang `/dienvo`, chỉ bản dev).
 *
 * - `tunables(nhóm, spec)` trả object SỐNG `{khóa: giá trị}`; nơi dùng đọc `O.khóa` mỗi khung (không cấp phát). Bản dev có phòng tập: object
 *   được đăng ký vào `tuneRegistry`, sửa trong sổ = ghi đè thuộc tính của chính object đó. Ngoài phòng tập / bản build: object hằng, không có sổ
 *   (nhánh sổ bị loại khỏi bundle vì `import.meta.env.DEV` = false).
 * - Sổ do entry của trang Diễn Võ bật bằng `enableTuneRegistry()` TRƯỚC khi nạp mã game (núm khai ở cấp module chỉ vào sổ nếu sổ đã có lúc module
 *   chạy); game không biết phòng tập, không ai gọi hàm này ở trang game.
 * - KHÔNG khai núm cho mô phỏng / timing / thưởng (`packages/shared`): sổ này chỉ đổi hình ở máy dev, không bao giờ đổi kết quả trận.
 * - Tên nhóm theo mô-đun Thanh tra: `anim.*` → Nhân vật, `vfx.*` → Chiêu, `mon.*` → Quái, `cam.*`/`stage.*` → Trận.
 * Hướng dẫn thêm núm: `docs/handbook/dien-vo-truong.md` mục "Sổ núm".
 */
import { logger } from './log';

export type KnobVal = number | boolean | string | readonly [number, number, number];
export type KnobKind = 'num' | 'bool' | 'color' | 'enum' | 'vec3';
export interface KnobSpec<V extends KnobVal = KnobVal> {
  /** Giá trị gốc (giá trị trong code hiện tại). */
  v: V;
  /** Cho số / vec3: kẹp khi `set`; `step`, `unit` là gợi ý cho UI. */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Mặc định suy từ `v`; `color` = số 0xRRGGBB. */
  kind?: KnobKind;
  /** Cho enum. */
  options?: readonly string[];
  /** Khóa i18n (`dienvo.knob.*`); thiếu thì UI hiện tên khóa. */
  label?: string;
}
type Vals<T extends Record<string, KnobSpec>> = { -readonly [K in keyof T]: T[K]['v'] };

export interface TuneGroup {
  id: string;
  specs: Record<string, KnobSpec>;
  /** Chính object sống `tunables()` đã trả cho module khai núm. */
  vals: Record<string, KnobVal>;
}
export interface TuneRegistry {
  /** Theo thứ tự đăng ký; id dạng 'anim.footPin', 'anim.chest', 'vfx.kiem'… */
  groups(): readonly TuneGroup[];
  get(group: string, key: string): KnobVal;
  /** Kẹp min/max (số, vec3, màu); sai kiểu / ngoài `options` thì ném lỗi. Phát sự kiện nếu giá trị đổi. */
  set(group: string, key: string, v: KnobVal): void;
  /** Về giá trị gốc (một khóa, hoặc cả nhóm khi bỏ `key`); phát sự kiện cho mỗi khóa đổi. */
  reset(group: string, key?: string): void;
  isDirty(group: string, key: string): boolean;
  /** Nghe mọi lần đổi; trả hàm gỡ. */
  on(fn: (group: string, key: string) => void): () => void;
}
interface Internal extends TuneRegistry {
  add(id: string, specs: Record<string, KnobSpec>, vals: Record<string, KnobVal>): void;
}

/** Loại núm: `kind` khai tường minh, không thì suy từ giá trị gốc. */
export function knobKind(s: KnobSpec): KnobKind {
  if (s.kind) return s.kind;
  const v = s.v;
  if (typeof v === 'boolean') return 'bool';
  if (typeof v === 'string') return 'enum';
  if (Array.isArray(v)) return 'vec3';
  return 'num';
}

const sameVal = (a: KnobVal, b: KnobVal): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b;

function makeRegistry(): Internal {
  const log = logger('tune');
  const list: TuneGroup[] = [];
  const byId = new Map<string, TuneGroup>();
  const subs = new Set<(group: string, key: string) => void>();

  const grp = (group: string, key?: string): TuneGroup => {
    const g = byId.get(group);
    if (!g) throw new Error(`sổ núm: không có nhóm '${group}'`);
    if (key !== undefined && !(key in g.specs)) throw new Error(`sổ núm: không có núm '${group}.${key}'`);
    return g;
  };
  const clampN = (x: number, s: KnobSpec): number => Math.min(s.max ?? Infinity, Math.max(s.min ?? -Infinity, x));
  const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  /** Giá trị hợp lệ đã kẹp, hoặc ném lỗi nói rõ núm cần kiểu gì. */
  const coerce = (id: string, s: KnobSpec, v: KnobVal): KnobVal => {
    const k = knobKind(s);
    const bad = (): never => {
      throw new TypeError(`sổ núm: '${id}' (${k}) không nhận ${JSON.stringify(v)}`);
    };
    switch (k) {
      case 'num':
        return num(v) ? clampN(v, s) : bad();
      case 'color':
        return num(v) ? Math.round(Math.min(0xffffff, Math.max(0, clampN(v, s)))) : bad();
      case 'bool':
        return typeof v === 'boolean' ? v : bad();
      case 'enum':
        return typeof v === 'string' && (!s.options || s.options.includes(v)) ? v : bad();
      case 'vec3':
        return Array.isArray(v) && v.length === 3 && v.every(num) ? Object.freeze([clampN(v[0], s), clampN(v[1], s), clampN(v[2], s)] as const) : bad();
    }
  };
  const emit = (group: string, key: string): void => {
    for (const fn of [...subs])
      try {
        fn(group, key);
      } catch (e) {
        log.warn('người nghe sổ núm lỗi', e);
      }
  };
  const write = (g: TuneGroup, key: string, v: KnobVal): void => {
    if (sameVal(g.vals[key]!, v)) return;
    g.vals[key] = v;
    emit(g.id, key);
  };

  return {
    add(id, specs, vals) {
      const old = byId.get(id);
      const g: TuneGroup = { id, specs, vals };
      if (old) {
        // nạp lại module (HMR): giữ các núm đã chỉnh còn hợp lệ với spec mới, thay nhóm tại chỗ (giữ thứ tự)
        for (const key of Object.keys(specs)) {
          const os = old.specs[key];
          if (!os || knobKind(os) !== knobKind(specs[key]!) || sameVal(old.vals[key]!, os.v)) continue;
          try {
            vals[key] = coerce(`${id}.${key}`, specs[key]!, old.vals[key]!);
          } catch {
            /* spec mới không nhận giá trị cũ: về gốc */
          }
        }
        list[list.indexOf(old)] = g;
      } else list.push(g);
      byId.set(id, g);
    },
    groups: () => list,
    get(group, key) {
      return grp(group, key).vals[key]!;
    },
    set(group, key, v) {
      const g = grp(group, key);
      write(g, key, coerce(`${group}.${key}`, g.specs[key]!, v));
    },
    reset(group, key) {
      const g = grp(group, key);
      for (const k of key === undefined ? Object.keys(g.specs) : [key]) write(g, k, g.specs[k]!.v);
    },
    isDirty(group, key) {
      const g = grp(group, key);
      return !sameVal(g.vals[key]!, g.specs[key]!.v);
    },
    on(fn) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}

let internal: Internal | null = null;

/** Sổ núm: chỉ có ở bản dev trong phòng tập (trang `/dienvo`); null ở mọi nơi khác (giá trị không bao giờ bị đổi ngoài phòng tập). Liên kết sống (ESM). */
export let tuneRegistry: TuneRegistry | null = null;

/**
 * Bật sổ núm (chỉ bản dev). Entry trang Diễn Võ gọi một lần TRƯỚC khi `import()` mã game; núm khai trước lúc bật không vào sổ.
 * Trả sổ (null ở bản build: thân hàm bị loại vì `import.meta.env.DEV` = false).
 */
export function enableTuneRegistry(): TuneRegistry | null {
  if (!import.meta.env.DEV) return null;
  internal ??= makeRegistry();
  tuneRegistry = internal;
  return internal;
}

/**
 * Gọi ở cấp module. Trả object SỐNG đọc trực tiếp mỗi khung (không cấp phát).
 * Bản dev có phòng tập: đăng ký vào sổ, sửa trong sổ = ghi đè thuộc tính của object này. Còn lại: chỉ object hằng `{khóa: v}`.
 */
export function tunables<T extends Record<string, KnobSpec>>(group: string, spec: T): Vals<T> {
  const vals: Record<string, KnobVal> = {};
  for (const k of Object.keys(spec)) vals[k] = spec[k]!.v;
  if (import.meta.env.DEV && internal) internal.add(group, spec, vals);
  return vals as Vals<T>;
}
