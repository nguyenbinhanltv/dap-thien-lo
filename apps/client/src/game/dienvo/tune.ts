// `__dienvo.tune` (DV2-1a): sổ núm `tunables()` (base/tune.ts) phơi cho agent / console — liệt kê nhóm, đọc bảng núm dạng JSON, get/set/reset.
// Chỉ là lớp mỏng trên `tuneRegistry`; Thanh tra (DV2-1b) đọc thẳng sổ. Không gửi gì lên server, không đụng mô phỏng.
import { knobKind, type KnobKind, type KnobVal, type TuneRegistry } from '../../base/tune';

export interface DvTuneKnob {
  key: string;
  v: KnobVal;
  /** Giá trị gốc trong code. */
  base: KnobVal;
  kind: KnobKind;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: readonly string[];
  label?: string;
  dirty: boolean;
}

export interface DvTune extends Pick<TuneRegistry, 'get' | 'set' | 'reset' | 'isDirty' | 'on'> {
  /** Id các nhóm theo thứ tự đăng ký; `prefix` lọc theo mô-đun ('anim.' → Nhân vật, 'vfx.' → Chiêu…). */
  groups(prefix?: string): string[];
  /** Bảng núm của một nhóm (JSON được). */
  list(group: string): DvTuneKnob[];
  /** Mọi núm đang lệch gốc: `{ 'anim.footPin.reach': 0.97 }`. */
  dirty(): Record<string, KnobVal>;
  /** Đưa mọi nhóm về gốc. */
  resetAll(): void;
}

export function dvTune(reg: TuneRegistry): DvTune {
  const group = (id: string) => {
    const g = reg.groups().find((x) => x.id === id);
    if (!g) throw new Error(`sổ núm: không có nhóm '${id}'`);
    return g;
  };
  return {
    get: (g, k) => reg.get(g, k),
    set: (g, k, v) => reg.set(g, k, v),
    reset: (g, k) => reg.reset(g, k),
    isDirty: (g, k) => reg.isDirty(g, k),
    on: (fn) => reg.on(fn),
    groups: (prefix = '') => reg.groups().flatMap((g) => (g.id.startsWith(prefix) ? [g.id] : [])),
    list(id) {
      const g = group(id);
      return Object.entries(g.specs).map(([key, s]) => ({
        key,
        v: g.vals[key]!,
        base: s.v,
        kind: knobKind(s),
        ...(s.min !== undefined && { min: s.min }),
        ...(s.max !== undefined && { max: s.max }),
        ...(s.step !== undefined && { step: s.step }),
        ...(s.unit !== undefined && { unit: s.unit }),
        ...(s.options !== undefined && { options: s.options }),
        ...(s.label !== undefined && { label: s.label }),
        dirty: reg.isDirty(id, key),
      }));
    },
    dirty() {
      const out: Record<string, KnobVal> = {};
      for (const g of reg.groups()) for (const key of Object.keys(g.specs)) if (reg.isDirty(g.id, key)) out[`${g.id}.${key}`] = g.vals[key]!;
      return out;
    },
    resetAll() {
      for (const g of reg.groups()) reg.reset(g.id);
    },
  };
}
