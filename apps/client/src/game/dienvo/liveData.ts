// Dữ liệu JSON sống của Diễn Võ Trường (DV2-1c): sửa giá trị trong một file `packages/content/data/**.json` NGAY trên trang (vá dữ liệu đang
// chạy bằng `applyHotData` của `@dtl/content/hot`, như khi sửa file tay), theo dõi bản vá (con trỏ JSON → giá trị) so với file trên đĩa, rồi
// "Lưu vào JSON" qua cổng dev `/__dienvo/json` của plugin Vite (`apps/client/dtlHotData.ts`, chỉ `vite dev`, chỉ loopback). Không gửi gì lên
// server game. Cũng nghe sự kiện `dtl:data` của plugin (file đổi trên đĩa → vá tại chỗ), thay cho bộ nghe của editor cũ đã gỡ.
import { applyHotData, hotKind, type HotResult } from '@dtl/content/hot';
import { logger } from '../../base/log';
import { timelineIdsOf } from './layers';
import type { DvSel } from './selection';

/** Cổng dev của plugin Vite (giữ khớp `LIVE_URL` của apps/client/dtlHotData.ts). */
export const LIVE_URL = '/__dienvo/json';
export const DATA_DIR = 'packages/content/data/';

/** Một thay đổi lá: `[con trỏ JSON (RFC 6901), giá trị]`; `[con trỏ]` (không giá trị) = xóa khóa. */
export type JsonPatch = readonly [string] | readonly [string, unknown];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Khóa có thể đổi prototype khi gán (`o[k] = v`): con trỏ/khóa đến từ dữ liệu lạ (localStorage, URL, JSON) chứa chúng thì bị từ chối. */
export const UNSAFE_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
export const unsafeKey = (k: string | number): boolean => UNSAFE_KEYS.has(String(k));
const own = (o: object, k: string): boolean => Object.hasOwn(o, k);
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => jsonEqual(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => own(b, k) && jsonEqual(a[k], b[k]));
  }
  return false;
}

const esc = (k: string): string => k.replaceAll('~', '~0').replaceAll('/', '~1');
const unesc = (k: string): string => k.replaceAll('~1', '/').replaceAll('~0', '~');
export const ptrOf = (keys: readonly (string | number)[]): string => keys.map((k) => '/' + esc(String(k))).join('');
export const keysOf = (ptr: string): string[] => (ptr === '' ? [] : ptr.slice(1).split('/').map(unesc));
/** Con trỏ dùng được: rỗng hoặc bắt đầu bằng `/`, không có đoạn `__proto__`/`constructor`/`prototype`. */
export const safePtr = (ptr: unknown): ptr is string => typeof ptr === 'string' && (ptr === '' || ptr.startsWith('/')) && !keysOf(ptr).some(unsafeKey);

/**
 * Các thay đổi lá từ `a` sang `b` (đối tượng: theo khóa riêng; mảng cùng độ dài: theo chỉ số; còn lại thay cả giá trị). Khóa
 * `__proto__`/`constructor`/`prototype` bị bỏ qua (không sinh con trỏ nguy hiểm).
 */
export function jsonDiff(a: unknown, b: unknown, at: readonly (string | number)[] = []): JsonPatch[] {
  if (jsonEqual(a, b)) return [];
  if (isObj(a) && isObj(b)) {
    const out: JsonPatch[] = [];
    for (const k of Object.keys(a)) if (!unsafeKey(k) && !own(b, k)) out.push([ptrOf([...at, k])]);
    for (const k of Object.keys(b)) if (!unsafeKey(k)) out.push(...(own(a, k) ? jsonDiff(a[k], b[k], [...at, k]) : [[ptrOf([...at, k]), clone(b[k])] as const]));
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return b.flatMap((x, i) => jsonDiff(a[i], x, [...at, i]));
  return [[ptrOf(at), clone(b)]];
}

/**
 * Áp một thay đổi lá lên `doc` (sửa tại chỗ; con trỏ rỗng thì trả giá trị mới). Chỉ đi qua thuộc tính RIÊNG; đoạn
 * `__proto__`/`constructor`/`prototype` bị từ chối; không tạo khóa mới trong đối tượng (chỉ sửa/xóa khóa có sẵn), mảng nhận chỉ số có sẵn
 * hoặc nối cuối (= độ dài). Sai → ném.
 */
export function setAt(doc: unknown, p: JsonPatch): unknown {
  if (!safePtr(p[0])) throw new Error(`JSON sống: con trỏ không hợp lệ ${String(p[0])}`);
  const keys = keysOf(p[0]);
  if (!keys.length) return p.length > 1 ? clone(p[1]) : doc;
  let cur: unknown = doc;
  for (const k of keys.slice(0, -1)) {
    if (!cur || typeof cur !== 'object' || !own(cur, k) || (Array.isArray(cur) && !/^\d+$/.test(k))) throw new Error(`JSON sống: không có ${p[0]}`);
    cur = (cur as Record<string, unknown>)[k];
  }
  if (!cur || typeof cur !== 'object') throw new Error(`JSON sống: không có ${p[0]}`);
  const last = keys[keys.length - 1]!;
  if (Array.isArray(cur)) {
    if (!/^\d+$/.test(last) || Number(last) > cur.length || (p.length === 1 && Number(last) >= cur.length)) throw new Error(`JSON sống: chỉ số mảng sai ở ${p[0]}`);
  } else if (!own(cur, last)) throw new Error(`JSON sống: không có khóa ${p[0]} trong file gốc`);
  if (p.length > 1) (cur as Record<string, unknown>)[last] = clone(p[1]);
  else if (Array.isArray(cur)) cur.splice(Number(last), 1);
  else delete (cur as Record<string, unknown>)[last];
  return doc;
}

/** Con trỏ → dạng đọc được trong bản vá xuất: `/events/2/scale` → `events[2].scale`. */
export const ptrLabel = (ptr: string): string =>
  keysOf(ptr)
    .map((k, i) => (/^\d+$/.test(k) ? `[${k}]` : i ? `.${k}` : k))
    .join('') || '(cả file)';

/** File JSON chứa đối tượng (chỉ loại nạp lại tức thì được, để Lưu xong trang thấy ngay): chiêu → timeline FX `data/fx/<id>.json`. */
export function sourcesOf(sel: DvSel | null): string[] {
  if (!sel) return [];
  if (sel.kind === 'skill') return timelineIdsOf(sel.id).map((id) => `${DATA_DIR}fx/${id}.json`);
  return [];
}

/** Đường dẫn sửa sống được: trong `packages/content/data/`, `.json`, loại nạp lại tức thì (fx/pose/cảnh mẫu/i18n). */
export const editable = (path: string): boolean => path.startsWith(DATA_DIR) && hotKind(path) !== null && hotKind(path) !== 'layout';

export interface LiveDoc {
  path: string;
  /** Nội dung file trên đĩa (lần đọc/lưu gần nhất). */
  orig: unknown;
  /** Nội dung đang chạy trên trang (đã sửa sống). */
  cur: unknown;
}

/** Vận chuyển (tiêm cho test): GET đọc file, POST ghi file. */
export interface LiveTransport {
  read(path: string): Promise<unknown>;
  write(path: string, json: unknown): Promise<{ ok: boolean; err?: string; unchanged?: boolean }>;
}

export const httpTransport: LiveTransport = {
  async read(path) {
    const r = await fetch(`${LIVE_URL}?path=${encodeURIComponent(path)}`, { headers: { accept: 'application/json' } });
    const body = (await r.json()) as { json?: unknown; err?: string };
    if (!r.ok) throw new Error(body.err ?? `HTTP ${r.status}`);
    return body.json;
  },
  async write(path, json) {
    try {
      const r = await fetch(LIVE_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-dtl-lab': '1' }, body: JSON.stringify({ path, json }) });
      const body = (await r.json()) as { ok?: boolean; err?: string; unchanged?: boolean };
      return r.ok && body.ok ? { ok: true, unchanged: !!body.unchanged } : { ok: false, err: body.err ?? `HTTP ${r.status}` };
    } catch (e) {
      return { ok: false, err: String(e) };
    }
  },
};

/** Kho tài liệu JSON sống (một cho cả phòng tập: `liveData`, `__dienvo.live`). */
export class LiveData {
  private readonly docs = new Map<string, LiveDoc>();
  private readonly subs = new Set<() => void>();
  private readonly log = logger('dienvo');
  /** Kết quả vá gần nhất (cả từ sự kiện `dtl:data`), để UI/agent đọc. */
  last: HotResult | null = null;
  constructor(
    private readonly io: LiveTransport = httpTransport,
    private readonly patchLive: (path: string, json: unknown) => HotResult = applyHotData,
  ) {}

  on(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  doc(path: string): LiveDoc | undefined {
    return this.docs.get(path);
  }

  /** Đọc file (một lần; lần sau dùng bản đã giữ). */
  async load(path: string): Promise<LiveDoc> {
    const d = this.docs.get(path);
    if (d) return d;
    if (!editable(path)) throw new Error(`JSON sống: không sửa được ${path}`);
    const json = await this.io.read(path);
    const nd = this.docs.get(path) ?? { path, orig: json, cur: clone(json) };
    this.docs.set(path, nd);
    return nd;
  }

  private push(d: LiveDoc): HotResult {
    // bản sao: dữ liệu đang chạy không dùng chung tham chiếu với `cur` (sửa `cur` sau đó không lọt thẳng vào game)
    const r = this.patchLive(d.path, clone(d.cur));
    this.last = r;
    if (!r.ok) this.log.warn(`JSON sống: không vá được ${d.path}: ${r.note ?? ''}`);
    this.emit();
    return r;
  }

  /** Sửa một giá trị (con trỏ JSON) rồi vá dữ liệu đang chạy. Sai đường/dữ liệu bị từ chối thì giữ bản cũ và ném. */
  async edit(path: string, ptr: string, value: unknown): Promise<void> {
    const skipped = await this.patch(path, [[ptr, value]]);
    if (skipped.length) throw new Error(skipped.join('; '));
  }

  /** Đặt file = bản trên đĩa + đúng các thay đổi `ps` (áp bộ chỉnh/URL: thay cho mọi sửa đang có). Không ném. */
  async setPatches(path: string, ps: readonly JsonPatch[]): Promise<string[]> {
    return this.patch(path, ps, true);
  }

  /** Áp thêm các thay đổi lá lên bản đang chạy (`fromDisk`: lên bản trên đĩa). Thay đổi không áp được bị bỏ qua (trả lý do), không ném. */
  async patch(path: string, ps: readonly JsonPatch[], fromDisk = false): Promise<string[]> {
    const d = await this.load(path);
    const next = clone(fromDisk ? d.orig : d.cur);
    const skipped: string[] = [];
    let doc = next;
    for (const p of ps) {
      try {
        doc = setAt(doc, p);
      } catch (e) {
        skipped.push(`${path}${p[0]}: ${(e as Error).message}`);
      }
    }
    const prev = d.cur;
    d.cur = doc;
    if (!this.push(d).ok) {
      d.cur = prev;
      this.push(d);
      skipped.push(`${path}: dữ liệu bị từ chối`);
    }
    return skipped;
  }

  /** Bản vá so với file trên đĩa. */
  patches(path: string): JsonPatch[] {
    const d = this.docs.get(path);
    return d ? jsonDiff(d.orig, d.cur) : [];
  }

  /** File đang có sửa chưa lưu. */
  dirtyPaths(): string[] {
    return [...this.docs.values()].filter((d) => !jsonEqual(d.orig, d.cur)).map((d) => d.path);
  }

  /** Bỏ mọi sửa của một file (về bản trên đĩa). */
  revert(path: string): void {
    const d = this.docs.get(path);
    if (!d || jsonEqual(d.orig, d.cur)) return;
    d.cur = clone(d.orig);
    this.push(d);
  }

  revertAll(): void {
    for (const p of this.dirtyPaths()) this.revert(p);
  }

  /** Ghi bản đang chạy xuống file qua cổng dev; thành công thì bản trên đĩa = bản đang chạy. */
  async save(path: string): Promise<{ ok: boolean; err?: string; unchanged?: boolean }> {
    const d = this.docs.get(path);
    if (!d) return { ok: false, err: 'chưa đọc file' };
    const json = clone(d.cur);
    const r = await this.io.write(path, json);
    if (r.ok) {
      d.orig = json;
      this.emit();
    }
    return r;
  }

  /** Sự kiện `dtl:data` (file đổi trên đĩa): vá dữ liệu đang chạy; file đang giữ thì bản đĩa = bản mới, sửa chưa lưu (nếu có) vẫn thắng. */
  onDisk(path: string, json: unknown): HotResult {
    const d = this.docs.get(path);
    if (!d) {
      this.last = this.patchLive(path, json);
      this.emit();
      return this.last;
    }
    const dirty = !jsonEqual(d.orig, d.cur);
    d.orig = clone(json);
    if (!dirty) d.cur = clone(json);
    return this.push(d);
  }
}

export const liveData = new LiveData();

let hotOff: (() => void) | null = null;

/** Nghe `dtl:data` của plugin Vite (chỉ `vite dev`). Gọi khi gắn phòng tập; trả hàm gỡ. */
export function installLiveHot(live: LiveData = liveData): () => void {
  const hot = import.meta.hot;
  if (!hot || hotOff) return () => {};
  const fn = (d: { path: string; json?: unknown; error?: string }): void => {
    if (d.error !== undefined) {
      live.last = { ok: false, kind: null, path: d.path, note: d.error };
      return;
    }
    live.onDisk(d.path, d.json);
  };
  hot.on('dtl:data', fn);
  hotOff = () => {
    hot.off('dtl:data', fn);
    hotOff = null;
  };
  return hotOff;
}
