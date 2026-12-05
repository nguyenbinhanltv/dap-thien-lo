// Nạp lại dữ liệu tức thì + cổng lưu bố cục phòng tập (Diễn Võ Trường V3). CHỈ có ở `vite dev` (`apply: 'serve'`): bản build và server
// game không có mã này.
//
// 1) Khi một file dữ liệu "nóng" đổi (timeline fx, cảnh mẫu, chuỗi i18n, bố cục phòng), Vite mặc định tải lại cả trang vì không
//    module nào nhận HMR cho JSON. Ở đây chặn việc tải lại và gửi nội dung mới cho trang qua sự kiện `dtl:data`; trang vá dữ liệu đang
//    chạy tại chỗ (`@dtl/content/hot`; trang nghe ở phòng tập: `apps/client/src/game/dienvo/liveData.ts`). Module của file vẫn bị Vite
//    đánh dấu cũ nên lần tải trang kế tiếp nhận bản mới như thường.
// 2) `GET/POST /__lab/layout`: đọc / ghi `packages/shared/src/props.dienvo.layout.json` cho chế độ chỉnh phòng. Chỉ nhận từ chính máy
//    này (loopback), chỉ ghi ĐÚNG một file, nội dung phải qua `checkDienVoLayout` của `@dtl/shared`.
// 3) `GET/POST /__dienvo/json` (DV2-1c, "Lưu vào JSON" của Thanh tra): đọc / ghi một file JSON nạp-lại-tức-thì trong
//    `packages/content/data/**` (fx, poses, lab/scenes, i18n — không ghi dữ liệu luật chơi). Chỉ nhận từ loopback (địa chỉ socket, không
//    tin header), Host localhost, Origin CÙNG origin với Host + `Sec-Fetch-Site` same-origin (middleware `cors` của Vite chạy TRƯỚC và tự
//    trả preflight cho mọi origin localhost, nên không dựa vào preflight; phản hồi gỡ `Access-Control-Allow-Origin`). POST cần header
//    riêng + `application/json`; đường dẫn chuẩn hóa + `realpath.native` phải nằm trong thư mục dữ liệu và khớp đúng hoa/thường; thân
//    ≤ 2 MB, lồng ≤ 64 tầng, JSON hợp lệ, giữ đúng kiểu cấp trên cùng + id của file gốc, qua `hotDataError` của `@dtl/content/hot`; file
//    đổi trên đĩa trong lúc kiểm → 409. Ghi nguyên tử (file tạm rồi rename), giữ thụt lề + dòng cuối như file gốc. Sau khi ghi,
//    `handleHotUpdate` bên dưới gửi `dtl:data` như khi sửa file tay. `/__lab/layout` dùng cùng cổng loopback/Host/Origin.
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer } from 'vite';

const HOT_RE = /^packages\/content\/data\/(fx\/[^/]+|lab\/scenes|i18n\/vi(\.ui)?)\.json$/;
/** Pose: chỉ pose CHIÊU (có `hit`) nạp nóng được; pose nền đã nối vào bảng clip lúc dựng nhân vật nên để Vite tải lại trang. */
const POSE_RE = /^packages\/content\/data\/poses\/[^/]+\.json$/;
const LAYOUT = 'packages/shared/src/props.dienvo.layout.json';
const MAX_BODY = 64 * 1024;

interface LayoutLike {
  props: object[];
  spawns: Record<string, object[]>;
}
type Check = (raw: unknown) => { ok: LayoutLike } | { err: string };

/** Mỗi đạo cụ một dòng: diff của file bố cục đọc được khi commit. */
export function formatLayout(l: LayoutLike): string {
  const line = (o: object) =>
    '{ ' +
    Object.entries(o)
      .map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`)
      .join(', ') +
    ' }';
  const list = (a: object[], pad: string) => (a.length ? '[\n' + a.map((o) => pad + '  ' + line(o)).join(',\n') + '\n' + pad + ']' : '[]');
  return `{\n  "props": ${list(l.props, '  ')},\n  "spawns": { "arena": ${list(l.spawns.arena ?? [], '  ')}, "boss": ${list(l.spawns.boss ?? [], '  ')} }\n}\n`;
}

export const isLoopback = (a: string | undefined): boolean => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';

// ---- JSON sống (DV2-1c) ----

/** Thư mục dữ liệu được ghi (tương đối gốc repo). */
export const LIVE_DATA_DIR = 'packages/content/data';
/** Đường của cổng JSON sống. */
export const LIVE_URL = '/__dienvo/json';
/** Trần thân yêu cầu (byte). */
export const LIVE_MAX_BODY = 2 * 1024 * 1024;
const LOCAL_NAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Header Host chỉ là localhost / 127.0.0.1 / [::1] (kèm cổng hoặc không): chặn DNS rebinding (tên miền lạ trỏ về 127.0.0.1). */
export function localHost(h: string | undefined): boolean {
  if (!h) return false;
  const m = /^(\[::1\]|[a-z0-9.]+)(?::(\d{1,5}))?$/i.exec(h);
  return !!m && LOCAL_NAMES.has(m[1]!.toLowerCase());
}

/**
 * Header Origin (nếu có) phải CÙNG ORIGIN với trang dev: http(s)://localhost|127.0.0.1|[::1] và đúng `host` (kể cả cổng) của yêu cầu.
 * Trang ở cổng localhost khác (dev server khác, `vite preview`, server game) KHÔNG được: middleware `cors` của Vite chạy trước cổng này
 * và tự trả preflight cho mọi origin localhost. `required` = thiếu Origin cũng từ chối.
 */
export function localOrigin(o: string | undefined, required = false, host?: string): boolean {
  if (o === undefined) return !required;
  try {
    const u = new URL(o);
    return (u.protocol === 'http:' || u.protocol === 'https:') && LOCAL_NAMES.has(u.hostname.toLowerCase()) && u.origin === o && (host === undefined || u.host === host.toLowerCase());
  } catch {
    return false;
  }
}

/** File sửa sống được (giữ khớp `hotKind` của packages/content/src/hot.ts, trừ bố cục): timeline FX, pose, cảnh mẫu, i18n. Phân biệt hoa/thường. */
export const LIVE_FILE_RE = /^packages\/content\/data\/(fx\/[^/]+|poses\/[^/]+|lab\/scenes|i18n\/vi(\.ui)?)\.json$/;

/**
 * Kiểm đường dẫn client gửi (tương đối gốc repo, dấu `/`): chỉ ký tự an toàn (không `%`, `\`, `:`, khoảng trắng → chặn `%2e%2e`, `C:\`,
 * NUL), không bắt đầu bằng `/`, không đoạn rỗng/`.`/`..`, nằm trong `packages/content/data/`, đuôi `.json` và thuộc loại nạp lại tức thì
 * (`LIVE_FILE_RE`: dữ liệu luật chơi như monsters.json/idle/* không ghi được); sau `path.resolve` vẫn phải ở trong thư mục dữ liệu. Symlink
 * và hoa/thường kiểm ở `realInside`.
 */
export function dataPathOf(repoRoot: string, raw: unknown): { abs: string; rel: string } | { err: string } {
  if (typeof raw !== 'string' || !raw || raw.length > 256) return { err: 'đường dẫn không hợp lệ' };
  if (!/^[A-Za-z0-9_./-]+$/.test(raw)) return { err: 'đường dẫn có ký tự lạ' };
  const segs = raw.split('/');
  if (raw.startsWith('/') || segs.some((s) => s === '' || s === '.' || s === '..')) return { err: 'đường dẫn không chuẩn' };
  if (!raw.startsWith(LIVE_DATA_DIR + '/') || !/[^/]\.json$/.test(raw)) return { err: `chỉ nhận file .json trong ${LIVE_DATA_DIR}` };
  if (!LIVE_FILE_RE.test(raw)) return { err: 'chỉ nhận file nạp lại tức thì được (fx, poses, lab/scenes, i18n)' };
  const dataAbs = path.resolve(repoRoot, LIVE_DATA_DIR);
  const abs = path.resolve(repoRoot, raw);
  if (!abs.startsWith(dataAbs + path.sep)) return { err: 'ngoài thư mục dữ liệu' };
  return { abs, rel: raw };
}

/**
 * File có thật, là file thường, đường thật (`realpath.native`: đã giải symlink/junction VÀ đúng hoa/thường trên đĩa) vẫn trong thư mục dữ
 * liệu thật, và đường tương đối của nó trùng từng ký tự với `rel` (NTFS mở `i18n/VI.json` thành `vi.json`: bắt khớp chính xác để luật theo
 * tên file không bị né và rename không đổi hoa/thường của file). Trả đường thật hoặc null.
 */
export function realInside(repoRoot: string, abs: string, rel?: string): string | null {
  try {
    const dataReal = fs.realpathSync.native(path.resolve(repoRoot, LIVE_DATA_DIR));
    const real = fs.realpathSync.native(abs);
    if (!real.startsWith(dataReal + path.sep) || !fs.statSync(real).isFile()) return null;
    if (rel !== undefined && `${LIVE_DATA_DIR}/${path.relative(dataReal, real).split(path.sep).join('/')}` !== rel) return null;
    return real;
  } catch {
    return null;
  }
}

/** Độ sâu lồng tối đa của JSON nhận ghi (timeline/pose thật sâu < 10). */
export const LIVE_MAX_DEPTH = 64;
/** Độ sâu lồng của giá trị JSON (duyệt bằng ngăn xếp, không đệ quy); dừng sớm khi vượt `cap`. */
export function jsonDepth(v: unknown, cap = LIVE_MAX_DEPTH + 1): number {
  let max = 0;
  const stack: [unknown, number][] = [[v, 1]];
  while (stack.length) {
    const [x, d] = stack.pop()!;
    if (!x || typeof x !== 'object') continue;
    max = Math.max(max, d);
    if (max > cap) return max;
    for (const c of Array.isArray(x) ? x : Object.values(x as Record<string, unknown>)) if (c && typeof c === 'object') stack.push([c, d + 1]);
  }
  return max;
}

const ptrKey = (k: string | number): string => '/' + String(k).replaceAll('~', '~0').replaceAll('/', '~1');

/**
 * Con trỏ JSON của các số viết có phần thập phân/mũ trong văn bản gốc (`1.0`, `0.50`, `1e-3`). `JSON.parse` làm mất `.0` (file viết bằng
 * Python `json.dump` có `0.0`), nên khi ghi lại, số nguyên ở đúng các chỗ này được giữ dạng `X.0` để diff chỉ còn giá trị thật sự đổi.
 * Văn bản không phải JSON hợp lệ → tập rỗng.
 */
export function floatPaths(raw: string): Set<string> {
  const out = new Set<string>();
  let i = 0;
  const ws = (): void => {
    while (i < raw.length && ' \t\r\n'.includes(raw[i]!)) i++;
  };
  const STR = /"(?:[^"\\]|\\.)*"/y;
  const NUM = /-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null/y;
  const str = (): string => {
    STR.lastIndex = i;
    const m = STR.exec(raw);
    if (!m) throw new Error('chuỗi');
    i += m[0].length;
    return JSON.parse(m[0]) as string;
  };
  const val = (ptr: string): void => {
    ws();
    const c = raw[i];
    if (c === '{') {
      i++;
      ws();
      if (raw[i] === '}') return void i++;
      for (;;) {
        ws();
        const k = str();
        ws();
        i++; // ':'
        val(ptr + ptrKey(k));
        ws();
        if (raw[i++] === '}') return;
      }
    }
    if (c === '[') {
      i++;
      ws();
      if (raw[i] === ']') return void i++;
      for (let n = 0; ; n++) {
        val(ptr + ptrKey(n));
        ws();
        if (raw[i++] === ']') return;
      }
    }
    if (c === '"') return void str();
    NUM.lastIndex = i;
    const m = NUM.exec(raw);
    if (!m) throw new Error('giá trị');
    if (m[1] || m[2]) out.add(ptr);
    i += m[0].length;
  };
  try {
    val('');
  } catch {
    out.clear();
  }
  return out;
}

/** Như `JSON.stringify(v, null, ind)` nhưng số nguyên ở con trỏ trong `floats` viết `X.0`. */
function emit(v: unknown, ind: string, depth: number, ptr: string, floats: ReadonlySet<string>): string {
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    const pad = ind.repeat(depth + 1);
    return '[\n' + v.map((x, n) => pad + emit(x, ind, depth + 1, ptr + ptrKey(n), floats)).join(',\n') + '\n' + ind.repeat(depth) + ']';
  }
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o).filter((k) => o[k] !== undefined && typeof o[k] !== 'function');
    if (!keys.length) return '{}';
    const pad = ind.repeat(depth + 1);
    return '{\n' + keys.map((k) => `${pad}${JSON.stringify(k)}: ${emit(o[k], ind, depth + 1, ptr + ptrKey(k), floats)}`).join(',\n') + '\n' + ind.repeat(depth) + '}';
  }
  if (typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 1e21 && floats.has(ptr)) return `${v}.0`;
  return JSON.stringify(v) ?? 'null';
}

/**
 * Ghi `json` theo định dạng của file gốc: thụt lề của dòng thụt đầu tiên (mặc định 2 dấu cách), có/không xuống dòng cuối như gốc, số
 * `X.0` của gốc giữ nguyên dạng (`floatPaths`). File gốc viết gọn kiểu khác (mảng trên một dòng) thì được trải ra như `JSON.stringify`.
 */
export function formatLike(orig: string, json: unknown): string {
  const ind = /\n([ \t]+)\S/.exec(orig)?.[1] ?? '  ';
  const body = emit(json, ind.includes('\t') ? '\t' : ' '.repeat(Math.min(10, ind.length)), 0, '', floatPaths(orig));
  return orig.endsWith('\n') || !orig ? body + '\n' : body;
}

/** So sâu hai giá trị JSON (không tính thứ tự khóa). */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, n) => sameJson(x, b[n]));
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a);
  const o = b as Record<string, unknown>;
  return ka.length === Object.keys(o).length && ka.every((k) => k in o && sameJson((a as Record<string, unknown>)[k], o[k]));
}

const jsonType = (v: unknown): string => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);

/** Bản mới phải giữ đúng kiểu cấp trên cùng của file gốc và id (`id`/`skill` chuỗi ở cấp trên cùng) để không đổi danh tính file. */
export function shapeError(orig: unknown, next: unknown): string | null {
  if (jsonType(orig) !== jsonType(next)) return `kiểu cấp trên cùng phải là ${jsonType(orig)}`;
  if (jsonType(orig) === 'object') {
    const o = orig as Record<string, unknown>;
    const n = next as Record<string, unknown>;
    for (const k of ['id', 'skill']) if (typeof o[k] === 'string' && o[k] !== n[k]) return `không được đổi ${k}`;
  }
  return null;
}

/** Kiểm thêm theo loại file (fx/pose/lab/i18n: `hotDataError` của `@dtl/content/hot`); null = hợp lệ. */
export type LiveCheck = (rel: string, json: unknown) => string | null | Promise<string | null>;

type Res = Pick<ServerResponse, 'setHeader' | 'end' | 'removeHeader'> & { statusCode: number; headersSent?: boolean; writableEnded?: boolean };
const sendJson = (res: Res, code: number, body: unknown): void => {
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = code;
  // middleware `cors` của Vite đã gắn ACAO cho origin localhost: gỡ để trang ở cổng khác không đọc được (cổng này chỉ cùng origin)
  res.removeHeader('Access-Control-Allow-Origin');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

/**
 * Cổng chỉ phục vụ máy này: địa chỉ socket loopback (không đọc X-Forwarded-For), Host localhost, Origin (nếu có; POST thì bắt buộc) CÙNG
 * origin với Host, và `Sec-Fetch-Site` (nếu trình duyệt gửi) là `same-origin` (GET mở thẳng: `none`).
 */
export function liveGate(req: Pick<IncomingMessage, 'socket' | 'headers'>, needOrigin: boolean): string | null {
  if (!isLoopback(req.socket.remoteAddress)) return 'chỉ nhận từ máy này';
  const host = req.headers.host;
  if (!localHost(host)) return 'Host phải là localhost';
  if (!localOrigin(req.headers.origin, needOrigin, host)) return 'Origin phải cùng origin localhost';
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin' && !(site === 'none' && !needOrigin)) return 'Sec-Fetch-Site phải là same-origin';
  return null;
}

/**
 * Bộ xử lý `GET/POST /__dienvo/json` (xem đầu file). GET `?path=<tương đối gốc repo>` → `{ path, json }`. POST thân `{ path, json }`
 * (header `x-dtl-lab: 1`, `content-type: application/json`, Origin localhost) → `{ ok, path, bytes, unchanged }`. Không ném.
 */
export function liveJsonApi(repoRoot: string, check: LiveCheck) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    try {
      const method = req.method ?? '';
      if (method !== 'GET' && method !== 'POST') return sendJson(res, 405, { err: 'chỉ GET/POST' });
      const denied = liveGate(req, method === 'POST');
      if (denied) return sendJson(res, 403, { err: denied });
      if (method === 'GET') {
        const p = dataPathOf(repoRoot, new URL(req.url ?? '/', 'http://localhost').searchParams.get('path'));
        if ('err' in p) return sendJson(res, 400, { err: p.err });
        const real = realInside(repoRoot, p.abs, p.rel);
        if (!real) return sendJson(res, 404, { err: 'không có file' });
        return sendJson(res, 200, { path: p.rel, json: JSON.parse(fs.readFileSync(real, 'utf8')) as unknown });
      }
      if (req.headers['x-dtl-lab'] !== '1' || !String(req.headers['content-type'] ?? '').startsWith('application/json')) return sendJson(res, 400, { err: 'thiếu header' });
      if (Number(req.headers['content-length'] ?? 0) > LIVE_MAX_BODY) return sendJson(res, 413, { err: 'quá lớn' });
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size <= LIVE_MAX_BODY) chunks.push(c);
        else if (!res.headersSent) {
          // vượt trần khi đang đọc (không có/khai sai content-length): trả 413 và cắt kết nối, không đọc tiếp
          sendJson(res, 413, { err: 'quá lớn' });
          req.destroy();
        }
      });
      req.on('error', () => sendJson(res, 400, { err: 'lỗi đọc thân' }));
      req.on('end', () => {
        writeLive(repoRoot, check, size > LIVE_MAX_BODY ? null : Buffer.concat(chunks))
          .then(([code, body]) => sendJson(res, code, body))
          .catch((e: unknown) => sendJson(res, 500, { err: String(e) }));
      });
    } catch (e) {
      sendJson(res, 500, { err: String(e) });
    }
  };
}

/** Phần ghi của POST (tách để test không cần socket): thân đã đọc (null = quá trần) → [mã HTTP, thân trả]. Không ném. */
export async function writeLive(repoRoot: string, check: LiveCheck, buf: Buffer | null): Promise<[number, unknown]> {
  if (!buf) return [413, { err: 'quá lớn' }];
  let tmp = '';
  try {
    let body: unknown;
    try {
      body = JSON.parse(buf.toString('utf8'));
    } catch {
      return [400, { err: 'JSON hỏng' }];
    }
    if (!body || typeof body !== 'object' || Array.isArray(body) || !('json' in body)) return [400, { err: 'thân phải là { path, json }' }];
    const { path: raw, json } = body as { path?: unknown; json: unknown };
    const p = dataPathOf(repoRoot, raw);
    if ('err' in p) return [400, { err: p.err }];
    const real = realInside(repoRoot, p.abs, p.rel);
    if (!real) return [404, { err: 'không có file' }];
    if (jsonDepth(json) > LIVE_MAX_DEPTH) return [400, { err: `lồng quá ${LIVE_MAX_DEPTH} tầng` }];
    const origText = fs.readFileSync(real, 'utf8');
    const origJson = JSON.parse(origText) as unknown;
    const shape = shapeError(origJson, json);
    if (shape) return [400, { err: shape }];
    const bad = await check(p.rel, json);
    if (bad) return [400, { err: bad }];
    // trong lúc chờ kiểm (nạp module) file có thể bị sửa tay/đổi thành symlink: kiểm lại đường thật và nội dung, khác thì 409 (không đè)
    if (realInside(repoRoot, p.abs, p.rel) !== real || fs.readFileSync(real, 'utf8') !== origText) return [409, { err: 'file vừa đổi trên đĩa, nạp lại rồi lưu' }];
    // nội dung như cũ: không ghi (kể cả khi file gốc viết gọn kiểu khác, không trải lại cả file vô cớ)
    if (sameJson(origJson, json)) return [200, { ok: true, path: p.rel, bytes: Buffer.byteLength(origText), unchanged: true }];
    const text = formatLike(origText, json);
    if (text.length > 4 * LIVE_MAX_BODY) return [413, { err: 'kết quả quá lớn' }];
    tmp = path.join(path.dirname(real), `.${path.basename(real)}.${process.pid}.${Date.now()}.tmp`);
    fs.writeFileSync(tmp, text, { flag: 'wx' });
    fs.renameSync(tmp, real);
    tmp = '';
    return [200, { ok: true, path: p.rel, bytes: Buffer.byteLength(text), unchanged: false }];
  } catch (e) {
    return [500, { err: String(e) }];
  } finally {
    if (tmp)
      try {
        fs.rmSync(tmp, { force: true });
      } catch {
        /* tmp kẹt (khóa đĩa/quét virus): bỏ qua, không ném ra khỏi hàm "không ném" */
      }
  }
}

export function dtlHotData(repoRoot: string): Plugin {
  const layoutFile = path.join(repoRoot, LAYOUT);
  const send = sendJson;
  const layoutApi = (server: ViteDevServer) => (req: IncomingMessage, res: ServerResponse) => {
    // Vite dev mở cổng ra LAN (`host: true`): cổng ghi file chỉ nhận từ chính máy này (loopback, Host localhost, Origin cùng origin — xem
    // `liveGate`), và POST phải có header riêng + JSON.
    const denied = liveGate(req, req.method === 'POST');
    if (denied) return send(res, 403, { err: denied });
    if (req.method === 'GET') {
      try {
        return send(res, 200, JSON.parse(fs.readFileSync(layoutFile, 'utf8')));
      } catch (e) {
        return send(res, 500, { err: String(e) });
      }
    }
    if (req.method !== 'POST') return send(res, 405, { err: 'chỉ GET/POST' });
    if (req.headers['x-dtl-lab'] !== '1' || !String(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 400, { err: 'thiếu header' });
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size <= MAX_BODY) chunks.push(c);
    });
    req.on('end', () => {
      void (async () => {
        try {
          if (size > MAX_BODY) return send(res, 413, { err: 'quá lớn' });
          const raw: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          // Luật kiểm nằm ở @dtl/shared (một nguồn): nạp qua Vite để dùng thẳng mã TS.
          const mod = (await server.ssrLoadModule('@dtl/shared')) as { checkDienVoLayout: Check };
          const c = mod.checkDienVoLayout(raw);
          if ('err' in c) return send(res, 400, { err: c.err });
          const tmp = layoutFile + '.tmp';
          fs.writeFileSync(tmp, formatLayout(c.ok));
          fs.renameSync(tmp, layoutFile);
          send(res, 200, { ok: true, props: c.ok.props.length, file: LAYOUT });
        } catch (e) {
          send(res, 400, { err: String(e) });
        }
      })();
    });
  };
  return {
    name: 'dtl-hot-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__lab/layout', layoutApi(server));
      server.middlewares.use(
        LIVE_URL,
        liveJsonApi(repoRoot, async (rel, json) => {
          const mod = (await server.ssrLoadModule('@dtl/content/hot')) as { hotDataError: (rel: string, json: unknown) => string | null };
          return mod.hotDataError(rel, json);
        }),
      );
    },
    async handleHotUpdate({ file, server, read }) {
      const rel = path.relative(repoRoot, file).replaceAll('\\', '/');
      const pose = POSE_RE.test(rel);
      if (rel !== LAYOUT && !pose && !HOT_RE.test(rel)) return;
      let data: { path: string; json?: unknown; error?: string };
      try {
        const json: unknown = JSON.parse(await read());
        if (pose && !(json as { hit?: unknown[] } | null)?.hit?.length) return;
        data = { path: rel, json };
      } catch (e) {
        // File đang ghi dở hoặc JSON hỏng: báo cho trang, giữ dữ liệu cũ, KHÔNG tải lại trang.
        data = { path: rel, error: String(e) };
      }
      server.ws.send({ type: 'custom', event: 'dtl:data', data });
      return [];
    },
  };
}
