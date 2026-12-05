// Bước "Thanh tra" của Kiểm toàn bộ (DV2-1b): đổi một núm qua đúng đường của Thanh tra (`editKnob` + ngăn hoàn tác) → núm đã đổi và
// chấm kim hiện → hoàn tác về giá trị cũ, ngăn hoàn tác về độ sâu cũ; rồi bộ đo chạy một lần có mẫu. Phụ thuộc tiêm vào để test.
import type { DvModule } from '../../../game/dienvo/modules';
import type { Probe } from '../../../game/dienvo/probe';
import type { UndoStack } from '../../../game/dienvo/undo';
import { sameSnap, urlState, type DvPresets, type PresetSrc } from '../../../game/dienvo/presets';
import { TUNE_SOURCES } from '../../../game/dienvo/tuneSources';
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

/** Bộ đo chạy `ms` (mặc định 1 s): mọi kênh có mẫu và tóm tắt B có số (kênh thưa như `fx.l235` chỉ có số ở mô-đun của nó: chỉ cần có mẫu). */
export async function probeCheck(p: Probe, ms = 1000): Promise<boolean> {
  const run = await p.run(ms);
  const sum = p.summary();
  const sparse = new Set(p.channels().filter((c) => c.sparse).map((c) => c.name));
  return sum.length > 0 && sum.every((s) => sparse.has(s.name) || (!!s.b && s.b.n > 0)) && Object.values(run.data).every((d) => d.length > 0);
}

export interface AbCheckDeps {
  p: DvPresets;
  src: PresetSrc;
  undo: UndoStack;
  /** Nhấn phím `\` như người dùng (bảng nghe ở cấp vỏ). */
  press(): void;
  /** URL kịch bản hiện tại (tham số chia sẻ + lựa chọn + bộ chỉnh). */
  url(): string;
  wait(ms: number): Promise<void>;
}

/**
 * Bước "Bộ chỉnh" của Kiểm toàn bộ (DV2-1c): đổi núm số đầu của sổ → Lưu vào A → đặt lại → Lưu vào B → `\` (A: giá trị đã đổi) → `\` (B: gốc)
 * → `\` (A), rồi bản vá hằng số có dòng của núm đó và URL kịch bản đọc lại đúng bộ chỉnh. Xong thì trả khe A/B, núm, ngăn hoàn tác về như cũ.
 */
export async function abCheck(d: AbCheckDeps): Promise<{ ok: boolean; why: string[]; knob: string }> {
  const g = d.src.groups().find((x) => Object.values(x.specs).some((s) => kindOf(s) === 'num'));
  if (!g) return { ok: false, why: ['no-knob'], knob: '' };
  const k = Object.keys(g.specs).find((x) => kindOf(g.specs[x]!) === 'num')!;
  const why: string[] = [];
  const before = d.p.snapshot();
  const ab0 = JSON.parse(JSON.stringify(d.p.ab)) as DvPresets['ab'];
  const depth0 = d.undo.depth;
  const base = g.specs[k]!.v;
  try {
    d.src.reset(g.id, k);
    const v1 = nudge(g.specs[k]!, base);
    d.src.set(g.id, k, v1);
    d.p.capture('A');
    d.src.reset(g.id, k);
    d.p.capture('B');
    const step = async (want: KnobVal, tag: string): Promise<void> => {
      d.press();
      await d.wait(150);
      if (!sameVal(d.src.get(g.id, k), want)) why.push(tag);
    };
    await step(v1, 'to-a');
    await step(base, 'to-b');
    await step(v1, 'back-a');
    if (d.p.ab.active !== 'A') why.push('active');
    const src = TUNE_SOURCES[g.id];
    if (src && !d.p.patchText().includes(`${src.file}: ${src.name}.${k} = `)) why.push('patch');
    const back = urlState(new URL(d.url()).search);
    if (!back.snap || !sameSnap(back.snap, d.p.snapshot())) why.push('url');
  } finally {
    // hoàn tác các lần đổi khe của bước kiểm, rồi về đúng trạng thái trước
    while (d.undo.depth > depth0 && d.undo.undo()) {
      /* lặp tới độ sâu cũ */
    }
    await d.p.applySnap(before, false);
    d.p.restoreAb(ab0);
    d.p.warnings = [];
  }
  return { ok: !why.length, why, knob: `${g.id}/${k}` };
}
