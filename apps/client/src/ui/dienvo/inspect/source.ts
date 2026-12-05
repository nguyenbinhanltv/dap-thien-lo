// Nguồn núm trừu tượng của Thanh tra (DV2-1b). Thanh tra không phụ thuộc cứng vào sổ núm: chữ ký khớp `tuneRegistry` của
// `apps/client/src/base/tune.ts` (hợp đồng DV2-1a: groups/get/set/reset/isDirty/on), nên nối sổ thật chỉ là `setKnobSource(tuneRegistry)`.
// Kèm: lọc nhóm theo mô-đun, nguồn trong bộ nhớ (test, nguồn mẫu cho `pnpm shots dienvo`/Kiểm toàn bộ khi sổ chưa có núm),
// và `editKnob`/`resetKnob`/`resetGroup` = sửa qua nguồn + ghi một bước hoàn tác (game/dienvo/undo.ts).
import type { DvModule } from '../../../game/dienvo/modules';
import type { UndoStack } from '../../../game/dienvo/undo';

/** Giữ khớp `KnobVal`/`KnobSpec`/`TuneGroup` của base/tune.ts (hợp đồng DV2-1a). */
export type KnobVal = number | boolean | string | readonly [number, number, number];
export type KnobKind = 'num' | 'bool' | 'color' | 'enum' | 'vec3';
export interface KnobSpec<V extends KnobVal = KnobVal> {
  v: V;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  kind?: KnobKind;
  options?: readonly string[];
  /** Khóa i18n (`dienvo.knob.*`); thiếu thì hiện tên khóa. */
  label?: string;
}
export interface KnobGroup {
  id: string;
  specs: Record<string, KnobSpec>;
  vals: Record<string, KnobVal>;
}

/** Nguồn núm: `tuneRegistry` (base/tune.ts) thỏa interface này. */
export interface KnobSource {
  groups(): readonly KnobGroup[];
  get(group: string, key: string): KnobVal;
  set(group: string, key: string, v: KnobVal): void;
  reset(group: string, key?: string): void;
  isDirty(group: string, key: string): boolean;
  on(fn: (group: string, key: string) => void): () => void;
}

/** Loại điều khiển của một núm: `kind` nếu có, không thì suy từ giá trị gốc. */
export function kindOf(s: KnobSpec): KnobKind {
  if (s.kind) return s.kind;
  if (typeof s.v === 'boolean') return 'bool';
  if (typeof s.v === 'string') return 'enum';
  if (Array.isArray(s.v)) return 'vec3';
  return 'num';
}

/** Tiền tố nhóm theo mô-đun (hợp đồng sổ núm): `anim.*` Nhân vật, `vfx.*` Chiêu, `mon.*` Quái, `cam.*`/`stage.*` Trận. */
export const MODULE_PREFIX: Record<DvModule, readonly string[]> = {
  battle: ['cam.', 'stage.'],
  skill: ['vfx.'],
  char: ['anim.'],
  monster: ['mon.'],
  item: [],
  check: [],
};

export function groupsFor(src: KnobSource | null, mod: DvModule): KnobGroup[] {
  if (!src) return [];
  const pre = MODULE_PREFIX[mod];
  return src.groups().filter((g) => pre.some((p) => g.id.startsWith(p)));
}

const sameVal = (a: KnobVal, b: KnobVal): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : Object.is(a, b);

/** Sửa một núm qua nguồn và ghi bước hoàn tác (các lần sửa liên tục cùng núm gộp lại tới khi `undo.seal()`). */
export function editKnob(src: KnobSource, undo: UndoStack, g: string, k: string, v: KnobVal): void {
  const from = src.get(g, k);
  src.set(g, k, v);
  const to = src.get(g, k); // sau kẹp min/max
  if (sameVal(from, to)) return;
  undo.change(`${g}/${k}`, from, to, (x) => src.set(g, k, x));
}

/** Đặt lại một núm (một bước hoàn tác riêng). */
export function resetKnob(src: KnobSource, undo: UndoStack, g: string, k: string): void {
  const from = src.get(g, k);
  src.reset(g, k);
  const to = src.get(g, k);
  if (sameVal(from, to)) return;
  undo.push({ key: `reset:${g}/${k}`, undo: () => src.set(g, k, from), redo: () => src.reset(g, k) });
}

/** Đặt lại cả nhóm: MỘT bước hoàn tác trả mọi núm đã đổi về giá trị trước đó. */
export function resetGroup(src: KnobSource, undo: UndoStack, g: KnobGroup): void {
  const before = Object.keys(g.specs)
    .filter((k) => src.isDirty(g.id, k))
    .map((k) => [k, src.get(g.id, k)] as const);
  if (!before.length) return;
  src.reset(g.id);
  undo.push({
    key: `reset:${g.id}`,
    undo: () => {
      for (const [k, v] of before) src.set(g.id, k, v);
    },
    redo: () => src.reset(g.id),
  });
}

const clampTo = (s: KnobSpec, v: number): number => Math.min(s.max ?? Infinity, Math.max(s.min ?? -Infinity, v));

/** Nguồn trong bộ nhớ (test + nguồn mẫu). Hành vi như hợp đồng: `set` kẹp min/max và phát sự kiện, `reset` về `v`. */
export function memKnobSource(defs: Record<string, Record<string, KnobSpec>>): KnobSource {
  const groups: KnobGroup[] = Object.entries(defs).map(([id, specs]) => ({
    id,
    specs,
    vals: Object.fromEntries(Object.entries(specs).map(([k, s]) => [k, s.v])),
  }));
  const byId = new Map(groups.map((g) => [g.id, g]));
  const subs = new Set<(g: string, k: string) => void>();
  const emit = (g: string, k: string) => {
    for (const f of subs) f(g, k);
  };
  const need = (g: string, k: string): [KnobGroup, KnobSpec] => {
    const grp = byId.get(g);
    const s = grp?.specs[k];
    if (!grp || !s) throw new Error(`núm không có: ${g}/${k}`);
    return [grp, s];
  };
  return {
    groups: () => groups,
    get: (g, k) => need(g, k)[0].vals[k]!,
    set(g, k, v) {
      const [grp, s] = need(g, k);
      let x: KnobVal = v;
      if (typeof v === 'number' && kindOf(s) === 'num') x = clampTo(s, v);
      else if (Array.isArray(v)) x = v.map((n: number) => clampTo(s, n)) as unknown as KnobVal;
      grp.vals[k] = x;
      emit(g, k);
    },
    reset(g, k) {
      const grp = byId.get(g);
      if (!grp) return;
      for (const key of k ? [k] : Object.keys(grp.specs)) {
        grp.vals[key] = grp.specs[key]!.v;
        emit(g, key);
      }
    },
    isDirty: (g, k) => {
      const [grp, s] = need(g, k);
      return !sameVal(grp.vals[k]!, s.v);
    },
    on(fn) {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
  };
}

/**
 * Nguồn mẫu (một nhóm `stage.mau` đủ 5 loại điều khiển) để kiểm Thanh tra khi sổ núm thật chưa có nhóm nào cho mô-đun Trận
 * (`pnpm shots dienvo`, Kiểm toàn bộ). Không gắn vào game: đổi số ở đây không đổi gì trên sân.
 */
export const demoKnobSource = (): KnobSource =>
  memKnobSource({
    'stage.mau': {
      scale: { v: 1, min: 0.25, max: 4, step: 0.05, unit: '×', label: 'dienvo.knob.demo_scale' },
      tint: { v: 0xae8b49, kind: 'color', label: 'dienvo.knob.demo_tint' },
      mode: { v: 'ink', options: ['ink', 'gold', 'jade'], label: 'dienvo.knob.demo_mode' },
      on: { v: true, label: 'dienvo.knob.demo_on' },
      offset: { v: [0, 1.2, 0], min: -5, max: 5, step: 0.1, unit: 'm', label: 'dienvo.knob.demo_offset' },
    },
  });

// ---- nguồn đang dùng (một cho cả phòng tập) ----

let current: KnobSource | null = null;
let fallback: KnobSource | null = null;
const hubSubs = new Set<() => void>();

/**
 * Nguồn núm đang dùng: `setKnobSource` đặt nguồn mặc định (DV2-1a nối `tuneRegistry` ở mount.ts), `useKnobSource` thay tạm
 * (nguồn mẫu cho kiểm), `null` = về mặc định.
 */
export const knobHub = {
  get: (): KnobSource | null => current ?? fallback,
  /** Nguồn mặc định (sổ núm thật). */
  setDefault(s: KnobSource | null): void {
    fallback = s;
    for (const f of hubSubs) f();
  },
  /** Thay tạm nguồn (null = về mặc định). */
  use(s: KnobSource | null): void {
    current = s;
    for (const f of hubSubs) f();
  },
  demo: demoKnobSource,
  on(f: () => void): () => void {
    hubSubs.add(f);
    return () => void hubSubs.delete(f);
  },
};
