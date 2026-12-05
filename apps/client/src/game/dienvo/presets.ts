// Bộ chỉnh có tên + khe A/B của Diễn Võ Trường (DV2-1c). Bộ chỉnh = ảnh chụp các núm ĐANG LỆCH GỐC của sổ núm (`tuneRegistry`, base/tune.ts)
// + các thay đổi lá của JSON sống chưa lưu (liveData.ts). Áp một bộ chỉnh = núm có trong bộ về đúng giá trị đã lưu, núm khác về gốc; là MỘT
// bước hoàn tác. Giá trị đã lưu mà núm không còn / sai kiểu / ngoài min–max thì bỏ qua kèm cảnh báo (không ném, không kẹp).
// Khe A/B: `\` đổi qua lại (sửa khi đang ở một khe được giữ vào khe đó trước khi đổi). Xuất: bản vá hằng số (`file.ts: TÊN.khóa = giá trị`,
// nguồn ở tuneSources.ts) và URL kịch bản (tham số chia sẻ của scene.ts + `sel` + `tune` = base64url JSON). Logic thuần, test ở presets.test.ts.
import { knobKind, type KnobSpec, type KnobVal, type TuneRegistry } from '../../base/tune';
import { logger } from '../../base/log';
import type { Probe, ChannelSummary } from './probe';
import { shareUrl, type Scenario } from './scene';
import type { DvKind, DvSel } from './selection';
import { TUNE_SOURCES, type TuneSource } from './tuneSources';
import type { UndoStack } from './undo';
import { editable, ptrLabel, safePtr, unsafeKey, type JsonPatch } from './liveData';

/** Ảnh chụp: `k` = { nhóm: { khóa: giá trị } } (chỉ núm lệch gốc), `j` = { đường dẫn JSON: thay đổi lá } (chỉ file đang sửa). */
export interface TuneSnap {
  k: Record<string, Record<string, KnobVal>>;
  j?: Record<string, JsonPatch[]>;
}
export interface DvPreset {
  name: string;
  snap: TuneSnap;
  /** Giờ lưu (ms). */
  at: number;
}
export type AbSlot = 'A' | 'B';
export interface AbState {
  A: TuneSnap | null;
  B: TuneSnap | null;
  active: AbSlot | null;
  /** Tên bộ chỉnh đã gán vào khe (rỗng khi khe là ảnh chụp tay). */
  names: Partial<Record<AbSlot, string>>;
}

/** Nguồn núm cần cho bộ chỉnh (`tuneRegistry` thỏa; test dùng `memKnobSource`). */
export type PresetSrc = Pick<TuneRegistry, 'get' | 'set' | 'reset' | 'isDirty'> & { groups(): readonly { id: string; specs: Record<string, KnobSpec> }[] };
/** Phần JSON sống cần cho bộ chỉnh (`liveData` thỏa). */
export interface PresetLive {
  dirtyPaths(): string[];
  patches(path: string): JsonPatch[];
  setPatches(path: string, ps: readonly JsonPatch[]): Promise<string[]>;
  revert(path: string): void;
}

export const PRESET_KEY = 'dtl.dienvo.presets';
export const AB_KEY = 'dtl.dienvo.ab';
/** Trần độ dài tham số `tune` của URL (ký tự) khi đọc. */
export const URL_TUNE_MAX = 16_000;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isKnobVal = (v: unknown): v is KnobVal =>
  num(v) || typeof v === 'boolean' || typeof v === 'string' || (Array.isArray(v) && v.length === 3 && v.every(num));
const sameVal = (a: KnobVal, b: KnobVal): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : Object.is(a, b);

/** Giá trị hợp lệ cho núm mà KHÔNG cần kẹp: đúng kiểu, trong min–max, trong `options`. Lý do sai hoặc null. */
export function knobFits(s: KnobSpec, v: unknown): string | null {
  const inRange = (x: number) => x >= (s.min ?? -Infinity) && x <= (s.max ?? Infinity);
  switch (knobKind(s)) {
    case 'num':
      return !num(v) ? 'sai kiểu' : inRange(v) ? null : 'ngoài min–max';
    case 'color':
      return !num(v) || !Number.isInteger(v) ? 'sai kiểu' : v >= 0 && v <= 0xffffff && inRange(v) ? null : 'ngoài min–max';
    case 'bool':
      return typeof v === 'boolean' ? null : 'sai kiểu';
    case 'enum':
      return typeof v !== 'string' ? 'sai kiểu' : !s.options || s.options.includes(v) ? null : 'ngoài danh sách';
    case 'vec3':
      return !(Array.isArray(v) && v.length === 3 && v.every(num)) ? 'sai kiểu' : v.every(inRange) ? null : 'ngoài min–max';
  }
}

/** Ảnh chụp núm lệch gốc (+ thay đổi JSON sống chưa lưu). */
export function snapshot(src: PresetSrc, live?: PresetLive | null): TuneSnap {
  const k: TuneSnap['k'] = {};
  for (const g of src.groups())
    for (const key of Object.keys(g.specs))
      if (src.isDirty(g.id, key)) {
        const v = src.get(g.id, key);
        (k[g.id] ??= {})[key] = Array.isArray(v) ? ([...v] as unknown as KnobVal) : v;
      }
  const snap: TuneSnap = { k };
  const paths = live?.dirtyPaths() ?? [];
  if (paths.length) snap.j = Object.fromEntries(paths.map((p) => [p, live!.patches(p)]));
  return snap;
}

/**
 * Áp ảnh chụp lên nguồn núm: núm có trong ảnh → giá trị đã lưu, mọi núm khác → gốc. Núm không còn / sai kiểu / ngoài min–max → bỏ qua
 * (trả lý do). Phần JSON: file trong ảnh = bản đĩa + đúng các thay đổi đã lưu, file đang sửa mà ảnh không có → bỏ sửa. Không ghi hoàn tác.
 */
export function applySnap(src: PresetSrc, snap: TuneSnap, live?: PresetLive | null): { skipped: string[]; json: Promise<string[]> } {
  const skipped: string[] = [];
  const groups = new Map(src.groups().map((g) => [g.id, g]));
  for (const [gid, vals] of Object.entries(snap.k)) {
    const g = groups.get(gid);
    if (!g) {
      skipped.push(`${gid}: nhóm không còn`);
      continue;
    }
    for (const key of Object.keys(vals)) if (!(key in g.specs)) skipped.push(`${gid}.${key}: núm không còn`);
  }
  for (const g of groups.values())
    for (const [key, spec] of Object.entries(g.specs)) {
      const want = snap.k[g.id]?.[key];
      if (want === undefined) {
        if (src.isDirty(g.id, key)) src.reset(g.id, key);
        continue;
      }
      const bad = knobFits(spec, want);
      if (bad) {
        skipped.push(`${g.id}.${key}: ${bad} (${JSON.stringify(want)})`);
        continue;
      }
      try {
        if (!sameVal(src.get(g.id, key), want)) src.set(g.id, key, want);
      } catch (e) {
        skipped.push(`${g.id}.${key}: ${(e as Error).message}`);
      }
    }
  const json = (async (): Promise<string[]> => {
    if (!live) return snap.j && Object.keys(snap.j).length ? ['JSON sống: không có'] : [];
    const want = snap.j ?? {};
    const out: string[] = [];
    for (const p of live.dirtyPaths()) if (!(p in want)) live.revert(p);
    for (const [p, ps] of Object.entries(want)) {
      try {
        out.push(...(await live.setPatches(p, ps)));
      } catch (e) {
        out.push(`${p}: ${(e as Error).message}`);
      }
    }
    return out;
  })();
  return { skipped, json };
}

/** Hai ảnh chụp như nhau (cùng núm, cùng giá trị, cùng thay đổi JSON). */
export function sameSnap(a: TuneSnap, b: TuneSnap): boolean {
  const flat = (s: TuneSnap) => JSON.stringify([Object.entries(s.k).flatMap(([g, v]) => Object.entries(v).map(([k, x]) => [g, k, x])).sort(), Object.entries(s.j ?? {}).sort()]);
  return flat(a) === flat(b);
}

/** Đọc ảnh chụp từ dữ liệu lạ (localStorage, URL): bỏ phần sai dạng, null nếu không dùng được. */
export function parseSnap(raw: unknown): TuneSnap | null {
  if (!isObj(raw) || !isObj(raw.k)) return null;
  const k: TuneSnap['k'] = {};
  // khóa `__proto__`/`constructor`/`prototype` (JSON.parse tạo được thành thuộc tính riêng) bị bỏ: `k[g] ??= {}` với g = `__proto__` sẽ ghi vào
  // Object.prototype
  for (const [g, vals] of Object.entries(raw.k)) {
    if (unsafeKey(g) || !isObj(vals)) continue;
    for (const [key, v] of Object.entries(vals)) if (!unsafeKey(key) && isKnobVal(v)) (k[g] ??= {})[key] = v;
  }
  const snap: TuneSnap = { k };
  if (isObj(raw.j)) {
    const j: Record<string, JsonPatch[]> = {};
    for (const [p, ps] of Object.entries(raw.j))
      if (editable(p) && Array.isArray(ps)) {
        const ok = ps.filter((x): x is JsonPatch => Array.isArray(x) && (x.length === 1 || x.length === 2) && safePtr(x[0]));
        if (ok.length) j[p] = ok;
      }
    if (Object.keys(j).length) snap.j = j;
  }
  return snap;
}

// ---- xuất ----

const fmtNum = (v: number): string => String(Math.round(v * 1e6) / 1e6);

/** Giá trị núm dạng mã TS (màu: 0xRRGGBB). */
export function knobCode(s: KnobSpec | undefined, v: KnobVal): string {
  if (Array.isArray(v)) return `[${v.map(fmtNum).join(', ')}]`;
  if (typeof v === 'number') return s && knobKind(s) === 'color' ? `0x${Math.round(v).toString(16).padStart(6, '0')}` : fmtNum(v);
  if (typeof v === 'string') return `'${v.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
  return String(v);
}

/**
 * Bản vá hằng số (văn bản dán vào code): mỗi núm lệch gốc một dòng `đường/dẫn/file.ts: TÊN.khóa = giá trị` (sửa `v` của khóa đó trong spec
 * `tunables()`), mỗi thay đổi JSON sống chưa lưu một dòng `đường/dẫn/file.json: events[2].scale = 1.4`. Nhóm chưa ghi nguồn ở
 * tuneSources.ts thì dòng bắt đầu bằng `?:`. Rỗng nếu không có gì lệch gốc.
 */
export function patchText(snap: TuneSnap, specs: (group: string, key: string) => KnobSpec | undefined = () => undefined, sources: Readonly<Record<string, TuneSource>> = TUNE_SOURCES): string {
  const out: string[] = [];
  for (const [g, vals] of Object.entries(snap.k)) {
    const src = sources[g];
    for (const [key, v] of Object.entries(vals)) {
      const val = knobCode(specs(g, key), v);
      out.push(src ? `${src.file}: ${src.name}.${key} = ${val}` : `?: ${g}.${key} = ${val}  (nhóm chưa ghi nguồn ở apps/client/src/game/dienvo/tuneSources.ts)`);
    }
  }
  for (const [p, ps] of Object.entries(snap.j ?? {}))
    for (const x of ps) out.push(x.length > 1 ? `${p}: ${ptrLabel(x[0])} = ${JSON.stringify(x[1])}` : `${p}: ${ptrLabel(x[0])} (xóa)`);
  return out.length ? out.join('\n') + '\n' : '';
}

const b64url = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
const unb64url = (s: string): string => {
  const bin = atob(s.replaceAll('-', '+').replaceAll('_', '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** Ảnh chụp → chuỗi base64url của JSON gọn (bỏ `j` rỗng). */
export function encodeSnap(s: TuneSnap): string {
  return b64url(JSON.stringify(s.j && Object.keys(s.j).length ? s : { k: s.k }));
}
export function decodeSnap(str: string): TuneSnap | null {
  if (!str || str.length > URL_TUNE_MAX || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  try {
    return parseSnap(JSON.parse(unb64url(str)) as unknown);
  } catch {
    return null;
  }
}

const KINDS: readonly DvKind[] = ['scene', 'skill', 'char', 'clip', 'monster', 'boss', 'item'];
/** `<loại>:[<chủ>:]<id>` (như `selKey` của library.ts) → lựa chọn, hoặc null. */
export function parseSel(s: string | null): DvSel | null {
  if (!s) return null;
  const parts = s.split(':');
  const kind = parts[0] as DvKind;
  if (!KINDS.includes(kind) || parts.length < 2 || parts.length > 3 || parts.some((x) => !x)) return null;
  return parts.length === 3 ? { kind, owner: parts[1]!, id: parts[2]! } : { kind, id: parts[1]! };
}
const selStr = (s: DvSel): string => `${s.kind}:${s.owner ? `${s.owner}:` : ''}${s.id}`;

/** Khóa URL thêm của DV2-1c (ngoài khóa kịch bản `SCENARIO_KEYS`). */
export const URL_EXTRA_KEYS = ['sel', 'tune'] as const;

/**
 * URL kịch bản: tham số chia sẻ của scene.ts + đối tượng đang chọn (`sel`) + núm lệch gốc (`tune`, chỉ khi có). Phần sửa JSON sống (`j`)
 * KHÔNG đi vào URL: link chia sẻ là dữ liệu lạ, mở link mà tự vá JSON thì một cú "Lưu vào JSON" sau đó sẽ ghi nó xuống file thật. Muốn
 * chuyển sửa JSON thì lưu file hoặc dùng bản vá hằng số.
 */
export function scenarioUrl(href: string, s: Scenario, sel: DvSel | null, snap: TuneSnap | null): string {
  const u = new URL(shareUrl(href, s));
  for (const k of URL_EXTRA_KEYS) u.searchParams.delete(k);
  if (sel) u.searchParams.set('sel', selStr(sel));
  if (snap && Object.keys(snap.k).length) u.searchParams.set('tune', encodeSnap({ k: snap.k }));
  return u.toString();
}

/** Đọc `sel` + `tune` của URL (URL cũ không có thì cả hai null). Chỉ lấy núm: `j` trong URL (nếu ai đó tự chèn) bị bỏ, không bao giờ áp. */
export function urlState(search: string): { sel: DvSel | null; snap: TuneSnap | null } {
  const q = new URLSearchParams(search);
  const t = q.get('tune');
  const snap = t ? decodeSnap(t) : null;
  return { sel: parseSel(q.get('sel')), snap: snap && { k: snap.k } };
}

// ---- kho bộ chỉnh + khe A/B ----

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export interface PresetDeps {
  /** Nguồn núm (sổ núm thật; null ngoài phòng tập). */
  src: () => PresetSrc | null;
  undo: UndoStack;
  live?: PresetLive | null;
  store?: Store | null;
  /** Chờ (đo A/B); mặc định setTimeout. */
  wait?: (ms: number) => Promise<void>;
}

const emptyAb = (): AbState => ({ A: null, B: null, active: null, names: {} });

export class DvPresets {
  private items: DvPreset[] = [];
  ab: AbState = emptyAb();
  /** Cảnh báo của lần áp gần nhất (giá trị bị bỏ qua). */
  warnings: string[] = [];
  private readonly subs = new Set<() => void>();
  private readonly store: Store | null;
  private readonly log = logger('dienvo');

  constructor(private readonly d: PresetDeps) {
    this.store = d.store === undefined ? browserStore() : d.store;
    this.load();
  }

  on(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  private load(): void {
    try {
      const raw = JSON.parse(this.store?.getItem(PRESET_KEY) ?? '[]') as unknown;
      this.items = (Array.isArray(raw) ? raw : []).flatMap((x: unknown) => {
        if (!isObj(x) || typeof x.name !== 'string' || !x.name.trim()) return [];
        const snap = parseSnap(x.snap);
        return snap ? [{ name: x.name, snap, at: num(x.at) ? x.at : 0 }] : [];
      });
    } catch {
      this.items = [];
    }
    try {
      const raw = JSON.parse(this.store?.getItem(AB_KEY) ?? 'null') as unknown;
      if (isObj(raw)) {
        const names = isObj(raw.names) ? raw.names : {};
        this.ab = {
          A: parseSnap(raw.A),
          B: parseSnap(raw.B),
          active: raw.active === 'A' || raw.active === 'B' ? raw.active : null,
          names: { ...(typeof names.A === 'string' && { A: names.A }), ...(typeof names.B === 'string' && { B: names.B }) },
        };
        if (this.ab.active && !this.ab[this.ab.active]) this.ab.active = null;
      }
    } catch {
      this.ab = emptyAb();
    }
  }
  private persist(): void {
    try {
      this.store?.setItem(PRESET_KEY, JSON.stringify(this.items));
      this.store?.setItem(AB_KEY, JSON.stringify(this.ab));
    } catch {
      /* bộ nhớ bị chặn/đầy: chỉ mất phần nhớ qua lần tải trang */
    }
    this.emit();
  }

  list(): readonly DvPreset[] {
    return this.items;
  }
  get(name: string): DvPreset | undefined {
    return this.items.find((p) => p.name === name);
  }

  /** Ảnh chụp trạng thái hiện tại (rỗng khi không có sổ núm). */
  snapshot(): TuneSnap {
    const src = this.d.src();
    return src ? snapshot(src, this.d.live) : { k: {} };
  }

  /** Lưu trạng thái hiện tại thành bộ chỉnh tên `name` (trùng tên thì ghi đè). */
  save(name: string): DvPreset | null {
    const n = name.trim();
    if (!n) return null;
    const p: DvPreset = { name: n, snap: this.snapshot(), at: Date.now() };
    const i = this.items.findIndex((x) => x.name === n);
    if (i >= 0) this.items[i] = p;
    else this.items.push(p);
    this.persist();
    return p;
  }

  rename(from: string, to: string): boolean {
    const n = to.trim();
    const p = this.get(from);
    if (!p || !n || (n !== from && this.get(n))) return false;
    p.name = n;
    for (const s of ['A', 'B'] as const) if (this.ab.names[s] === from) this.ab.names[s] = n;
    this.persist();
    return true;
  }

  /** Nhân bản: tên `<tên> (2)`, `(3)`… chưa dùng. */
  duplicate(name: string): DvPreset | null {
    const p = this.get(name);
    if (!p) return null;
    const base = name.replace(/ \(\d+\)$/, '');
    let i = 2;
    while (this.get(`${base} (${i})`)) i++;
    const c: DvPreset = { name: `${base} (${i})`, snap: JSON.parse(JSON.stringify(p.snap)) as TuneSnap, at: Date.now() };
    this.items.splice(this.items.indexOf(p) + 1, 0, c);
    this.persist();
    return c;
  }

  remove(name: string): boolean {
    const i = this.items.findIndex((x) => x.name === name);
    if (i < 0) return false;
    this.items.splice(i, 1);
    for (const s of ['A', 'B'] as const) if (this.ab.names[s] === name) delete this.ab.names[s];
    this.persist();
    return true;
  }

  /**
   * Áp ảnh chụp; `record` = ghi MỘT bước hoàn tác (hoàn tác = về đúng trạng thái trước khi áp). Trả cảnh báo (núm/JSON bị bỏ qua) sau khi
   * phần JSON xong.
   */
  async applySnap(snap: TuneSnap, record = true): Promise<string[]> {
    const src = this.d.src();
    if (!src) return ['sổ núm: không có'];
    const before = record ? snapshot(src, this.d.live) : null;
    const r = applySnap(src, snap, this.d.live);
    if (before && !sameSnap(before, snap)) {
      const run = (s: TuneSnap) => void applySnap(src, s, this.d.live).json;
      this.d.undo.push({ key: 'preset', undo: () => run(before), redo: () => run(snap) });
    }
    const warn = [...r.skipped, ...(await r.json)];
    this.warnings = warn;
    if (warn.length) this.log.warn(`bộ chỉnh: bỏ qua ${warn.length} giá trị: ${warn.slice(0, 4).join('; ')}`);
    this.emit();
    return warn;
  }

  /** Áp bộ chỉnh có tên (một bước hoàn tác). */
  async apply(name: string): Promise<string[]> {
    const p = this.get(name);
    return p ? this.applySnap(p.snap) : [`không có bộ chỉnh '${name}'`];
  }

  /** Lưu trạng thái hiện tại vào khe và chọn khe đó. */
  capture(slot: AbSlot): void {
    this.ab[slot] = this.snapshot();
    delete this.ab.names[slot];
    this.ab.active = slot;
    this.persist();
  }

  /** Gán bộ chỉnh có tên vào khe (không áp). */
  assign(slot: AbSlot, name: string): boolean {
    const p = this.get(name);
    if (!p) return false;
    this.ab[slot] = JSON.parse(JSON.stringify(p.snap)) as TuneSnap;
    this.ab.names[slot] = name;
    if (this.ab.active === slot) this.ab.active = null;
    this.persist();
    return true;
  }

  clearSlots(): void {
    this.restoreAb(emptyAb());
  }

  /** Đặt lại toàn bộ trạng thái khe (Kiểm toàn bộ trả về như trước bước kiểm). Không áp gì. */
  restoreAb(s: AbState): void {
    this.ab = JSON.parse(JSON.stringify(s)) as AbState;
    this.persist();
  }

  /** Áp một khe (một bước hoàn tác) và chọn nó. */
  async use(slot: AbSlot): Promise<string[]> {
    const s = this.ab[slot];
    if (!s) return [`khe ${slot} trống`];
    this.ab.active = slot;
    this.persist();
    return this.applySnap(s);
  }

  /**
   * Phím `\`: đổi sang khe kia. Đang ở một khe thì giữ trạng thái hiện tại vào khe đó trước (sửa khi đang ở A thuộc về A), rồi áp khe kia.
   * Chưa ở khe nào: áp A (không có thì B). Khe đích trống: không làm gì, trả null.
   */
  async toggle(): Promise<AbSlot | null> {
    const cur = this.ab.active;
    const next: AbSlot = cur === 'A' ? 'B' : cur === 'B' ? 'A' : this.ab.A ? 'A' : 'B';
    if (!this.ab[next]) return null;
    if (cur) {
      const now = this.snapshot();
      if (!sameSnap(now, this.ab[cur]!)) {
        this.ab[cur] = now;
        delete this.ab.names[cur];
      }
    }
    await this.use(next);
    return next;
  }

  /**
   * Đo A/B cùng kịch bản: áp A → (`restart`: chạy lại trận) → đo `ms` → ghim A → áp B → (chạy lại) → đo → tóm tắt (A = khe A, B = khe B).
   * Xong thì trả về trạng thái trước khi đo (không ghi hoàn tác). Thiếu khe nào thì null.
   */
  async compare(probe: Probe, ms = 1000, restart?: () => unknown): Promise<ChannelSummary[] | null> {
    const { A, B } = this.ab;
    if (!A || !B) return null;
    const wait = this.d.wait ?? ((t: number) => new Promise<void>((r) => setTimeout(r, t)));
    const before = this.snapshot();
    const active = this.ab.active;
    try {
      probe.clear();
      probe.pinA(false);
      for (const s of [A, B]) {
        await this.applySnap(s, false);
        if (restart) await restart();
        await wait(300);
        await probe.run(ms);
        if (s === A) probe.pinA(true);
      }
      return probe.summary();
    } finally {
      probe.pinA(false);
      await this.applySnap(before, false);
      this.ab.active = active;
      this.persist();
    }
  }

  /** Bản vá hằng số của trạng thái hiện tại (xem `patchText`). */
  patchText(): string {
    const src = this.d.src();
    const specs = (g: string, k: string) => src?.groups().find((x) => x.id === g)?.specs[k];
    return patchText(this.snapshot(), specs);
  }
}

/** Phím đổi khe A/B: `\` (đọc cả `code` cho bố cục bàn phím khác), không kèm Ctrl/⌘/Alt. */
export const abKey = (e: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean =>
  !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '\\' || e.code === 'Backslash');
