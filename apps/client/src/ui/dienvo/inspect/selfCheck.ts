// Bước "Thanh tra" của Kiểm toàn bộ (DV2-1b): đổi một núm qua đúng đường của Thanh tra (`editKnob` + ngăn hoàn tác) → núm đã đổi và
// chấm kim hiện → hoàn tác về giá trị cũ, ngăn hoàn tác về độ sâu cũ; rồi bộ đo chạy một lần có mẫu. Phụ thuộc tiêm vào để test.
import type { DvModule } from '../../../game/dienvo/modules';
import type { Probe } from '../../../game/dienvo/probe';
import type { UndoStack } from '../../../game/dienvo/undo';
import { snap, stepOf } from './num';
import { editKnob, groupsFor, kindOf, type KnobSource, type KnobSpec, type KnobVal } from './source';

/** Giá trị khác gần nhất để thử: số/vec3 thêm một bước (chạm trần thì lùi), bật/tắt đảo, danh sách lấy mục kế. */
export function nudge(s: KnobSpec, v: KnobVal): KnobVal {
  const k = kindOf(s);
  const num = (x: number): number => {
    const st = stepOf(s);
    const up = snap(s, x + st);
    return up !== x ? up : snap(s, x - st);
  };
  if (k === 'bool') return !v;
  if (k === 'enum') {
    const o = s.options ?? [];
    return o.length > 1 ? o[(o.indexOf(String(v)) + 1) % o.length]! : v;
  }
  if (k === 'vec3') {
    const a = v as readonly [number, number, number];
    return [num(a[0]), a[1], a[2]] as const;
  }
  if (k === 'color') return v === 0 ? 0xffffff : 0;
  return num(v as number);
}

const sameVal = (a: KnobVal, b: KnobVal): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : Object.is(a, b);

export interface KnobCheckDeps {
  src: KnobSource;
  undo: UndoStack;
  mod: DvModule;
  /** Chấm "đã đổi" của núm đang hiện trên Thanh tra. */
  dotShown(group: string, key: string): boolean;
  wait(ms: number): Promise<void>;
}

/** Kết quả: `ok` + lý do hỏng (mã ngắn, để log). */
export async function knobUndoCheck(d: KnobCheckDeps): Promise<{ ok: boolean; why: string[]; knob: string }> {
  const g = groupsFor(d.src, d.mod)[0];
  if (!g) return { ok: false, why: ['no-knob'], knob: '' };
  const keys = Object.keys(g.specs);
  const k = keys.find((x) => kindOf(g.specs[x]!) === 'num') ?? keys[0]!;
  const v0 = d.src.get(g.id, k);
  const dirty0 = d.src.isDirty(g.id, k);
  const depth0 = d.undo.depth;
  const why: string[] = [];
  editKnob(d.src, d.undo, g.id, k, nudge(g.specs[k]!, v0));
  d.undo.seal();
  await d.wait(150);
  if (!d.src.isDirty(g.id, k)) why.push('not-dirty');
  if (!d.dotShown(g.id, k)) why.push('no-dot');
  if (d.undo.depth !== depth0 + 1) why.push('no-step');
  d.undo.undo();
  await d.wait(150);
  if (!sameVal(d.src.get(g.id, k), v0)) why.push('not-back');
  if (d.src.isDirty(g.id, k) !== dirty0) why.push('dirty-left');
  if (!dirty0 && d.dotShown(g.id, k)) why.push('dot-left');
  if (d.undo.depth !== depth0) why.push('depth');
  return { ok: !why.length, why, knob: `${g.id}/${k}` };
}

/** Bộ đo chạy `ms` (mặc định 1 s): mọi kênh có mẫu và tóm tắt B có số. */
export async function probeCheck(p: Probe, ms = 1000): Promise<boolean> {
  const run = await p.run(ms);
  const sum = p.summary();
  return sum.length > 0 && sum.every((s) => !!s.b && s.b.n > 0) && Object.values(run.data).every((d) => d.length > 0);
}
