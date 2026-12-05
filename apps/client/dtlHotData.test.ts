// Cổng JSON sống `/__dienvo/json` của plugin Vite (DV2-1c): kiểm đường dẫn, loopback, Host/Origin, ghi nguyên tử giữ định dạng.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIVE_MAX_BODY, LIVE_MAX_DEPTH, dataPathOf, floatPaths, formatLike, isLoopback, jsonDepth, liveGate, liveJsonApi, localHost, localOrigin, realInside, sameJson, shapeError, writeLive } from './dtlHotData';

let root = '';
let outside = '';
const DATA = 'packages/content/data';
const FX = `${DATA}/fx/a.json`;
const ORIG_FX = '{\n "skill": "a",\n "events": [\n  {\n   "t": 0\n  }\n ]\n}\n';

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-live-'));
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-out-'));
  fs.mkdirSync(path.join(root, DATA, 'fx'), { recursive: true });
  fs.writeFileSync(path.join(root, FX), ORIG_FX);
  fs.mkdirSync(path.join(root, DATA, 'i18n'), { recursive: true });
  fs.writeFileSync(path.join(root, DATA, 'i18n', 'vi.json'), '{\n  "a": "x"\n}\n');
  fs.writeFileSync(path.join(root, DATA, 'monsters.json'), '[]\n');
  fs.writeFileSync(path.join(outside, 'secret.json'), '{"x":1}\n');
  fs.writeFileSync(path.join(root, 'package.json'), '{}\n');
});
afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

const ok = async (json: unknown, check = () => null as string | null) => writeLive(root, check, Buffer.from(JSON.stringify({ path: FX, json })));

describe('cổng JSON sống: đường dẫn', () => {
  it('nhận đúng file .json trong packages/content/data', () => {
    expect(dataPathOf(root, FX)).toEqual({ rel: FX, abs: path.resolve(root, FX) });
    expect(dataPathOf(root, `${DATA}/i18n/vi.ui.json`)).toMatchObject({ rel: `${DATA}/i18n/vi.ui.json` });
  });

  it.each([
    ['..', `${DATA}/../../package.json`],
    ['.. giữa', `${DATA}/fx/../../../package.json`],
    ['%2e%2e', `${DATA}/%2e%2e/%2e%2e/package.json`],
    ['%2f', `${DATA}%2f..%2fpackage.json`],
    ['đường tuyệt đối', '/etc/passwd.json'],
    ['đường tuyệt đối Windows', 'C:\\Windows\\win.json'],
    ['C:/', 'C:/x/packages/content/data/a.json'],
    ['dấu \\', `${DATA}\\fx\\a.json`],
    ['ngoài whitelist', 'packages/shared/src/props.dienvo.layout.json'],
    ['ngoài whitelist (tiền tố giả)', 'packages/content/data2/a.json'],
    ['không phải .json', `${DATA}/fx/a.ts`],
    ['dữ liệu luật chơi (không nạp nóng)', `${DATA}/monsters.json`],
    ['dữ liệu idle', `${DATA}/idle/stages.json`],
    ['thư mục con lạ trong fx', `${DATA}/fx/sub/a.json`],
    ['i18n ngôn ngữ khác', `${DATA}/i18n/en.json`],
    ['chỉ .json', `${DATA}/.json`],
    ['đoạn rỗng', `${DATA}//fx/a.json`],
    ['đoạn .', `${DATA}/./fx/a.json`],
    ['NUL', `${DATA}/fx/a.json\0`],
    ['luồng NTFS', `${DATA}/fx/a.json:x.json`],
    ['khoảng trắng', `${DATA}/fx/a .json`],
    ['không phải chuỗi', 42],
    ['rỗng', ''],
  ])('từ chối: %s', (_why, raw) => {
    expect(dataPathOf(root, raw)).toHaveProperty('err');
  });

  it('file phải có thật và đường thật (realpath) nằm trong thư mục dữ liệu: symlink/junction ra ngoài bị chặn', (ctx) => {
    expect(realInside(root, path.resolve(root, FX))).toBe(fs.realpathSync(path.resolve(root, FX)));
    expect(realInside(root, path.resolve(root, `${DATA}/khong_co.json`))).toBeNull();
    const link = path.join(root, DATA, 'ra');
    try {
      fs.symlinkSync(outside, link, 'junction');
    } catch {
      ctx.skip();
      return;
    }
    // tên qua được luật tên nếu junction đặt đúng chỗ (fx/<x>.json là file nên chỉ symlink file được; junction thì kiểm realInside trực tiếp)
    expect(realInside(root, path.resolve(root, `${DATA}/ra/secret.json`))).toBeNull();
    const fileLink = path.join(root, DATA, 'fx', 'ln.json');
    try {
      fs.symlinkSync(path.join(outside, 'secret.json'), fileLink, 'file');
    } catch {
      return; // symlink file cần quyền Developer Mode trên Windows
    }
    const p = dataPathOf(root, `${DATA}/fx/ln.json`);
    expect(p).toHaveProperty('abs');
    expect(realInside(root, (p as { abs: string }).abs, `${DATA}/fx/ln.json`)).toBeNull();
    fs.rmSync(fileLink);
  });

  it('khớp đúng hoa/thường với tên trên đĩa (NTFS mở VI.json thành vi.json)', () => {
    const rel = `${DATA}/i18n/vi.json`;
    expect(realInside(root, path.resolve(root, rel), rel)).not.toBeNull();
    const up = `${DATA}/i18n/VI.json`;
    expect(dataPathOf(root, up)).toHaveProperty('err');
    // kể cả khi bỏ qua kiểm tên: đường thật khác `rel` → null
    expect(realInside(root, path.resolve(root, up), up)).toBeNull();
    expect(realInside(root, path.resolve(root, `${DATA}/FX/a.json`), `${DATA}/FX/a.json`)).toBeNull();
  });
});

describe('cổng JSON sống: chỉ máy này', () => {
  it('loopback theo địa chỉ socket', () => {
    for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) expect(isLoopback(a)).toBe(true);
    for (const a of [undefined, '192.168.1.5', '::ffff:192.168.1.5', '10.0.0.1', '127.0.0.2', '0.0.0.0']) expect(isLoopback(a)).toBe(false);
  });

  it('Host/Origin phải là localhost (chặn DNS rebinding, trang lạ)', () => {
    for (const h of ['localhost:5391', '127.0.0.1:5391', '[::1]:5391', 'localhost', 'LOCALHOST:1']) expect(localHost(h), h).toBe(true);
    for (const h of [undefined, '', 'evil.com', 'localhost.evil.com:5391', '127.0.0.1.nip.io', '192.168.1.5:5391', 'localhost:5391 ', 'a@localhost']) expect(localHost(h), String(h)).toBe(false);
    expect(localOrigin(undefined)).toBe(true);
    expect(localOrigin(undefined, true)).toBe(false);
    for (const o of ['http://localhost:5391', 'http://127.0.0.1:5391', 'http://[::1]:5391']) expect(localOrigin(o, true), o).toBe(true);
    for (const o of ['null', 'http://evil.com', 'http://localhost.evil.com', 'file://', 'http://localhost:5391/x', 'chrome-extension://abc']) expect(localOrigin(o, true), o).toBe(false);
    // cùng origin với Host: trang localhost ở CỔNG KHÁC (dev server khác, vite preview, server game) bị chặn
    expect(localOrigin('http://localhost:5391', true, 'localhost:5391')).toBe(true);
    expect(localOrigin('http://localhost:5391', true, 'LOCALHOST:5391')).toBe(true);
    expect(localOrigin('http://localhost:4173', true, 'localhost:5391')).toBe(false);
    expect(localOrigin('http://127.0.0.1:5391', true, 'localhost:5391')).toBe(false);
  });

  it('cổng: không phải loopback / Host lạ / Origin lạ / POST thiếu Origin → từ chối', () => {
    const req = (remote: string, headers: Record<string, string>) => ({ socket: { remoteAddress: remote }, headers }) as unknown as IncomingMessage;
    const h = { host: 'localhost:5391', origin: 'http://localhost:5391' };
    expect(liveGate(req('127.0.0.1', h), true)).toBeNull();
    expect(liveGate(req('192.168.1.5', h), true)).toMatch(/máy này/);
    // header giả không giúp được: chỉ tin địa chỉ socket
    expect(liveGate(req('192.168.1.5', { ...h, 'x-forwarded-for': '127.0.0.1' }), true)).toMatch(/máy này/);
    expect(liveGate(req('127.0.0.1', { ...h, host: 'evil.com' }), true)).toMatch(/Host/);
    expect(liveGate(req('127.0.0.1', { ...h, origin: 'http://evil.com' }), false)).toMatch(/Origin/);
    expect(liveGate(req('127.0.0.1', { host: h.host }), true)).toMatch(/Origin/);
    expect(liveGate(req('127.0.0.1', { host: h.host }), false)).toBeNull();
    expect(liveGate(req('127.0.0.1', { ...h, origin: 'http://localhost:4173' }), true)).toMatch(/Origin/);
    expect(liveGate(req('127.0.0.1', { ...h, 'sec-fetch-site': 'same-origin' }), true)).toBeNull();
    expect(liveGate(req('127.0.0.1', { ...h, 'sec-fetch-site': 'same-site' }), true)).toMatch(/Sec-Fetch-Site/);
    expect(liveGate(req('127.0.0.1', { ...h, 'sec-fetch-site': 'cross-site' }), false)).toMatch(/Sec-Fetch-Site/);
    expect(liveGate(req('127.0.0.1', { host: h.host, 'sec-fetch-site': 'none' }), false)).toBeNull();
    expect(liveGate(req('127.0.0.1', { ...h, 'sec-fetch-site': 'none' }), true)).toMatch(/Sec-Fetch-Site/);
  });
});

describe('cổng JSON sống: ghi', () => {
  it('giữ định dạng: thụt lề của file gốc + xuống dòng cuối như gốc', () => {
    expect(formatLike(ORIG_FX, { a: [1] })).toBe('{\n "a": [\n  1\n ]\n}\n');
    expect(formatLike('[\n  1\n]', [2])).toBe('[\n  2\n]');
    expect(formatLike('{\n\t"a": 1\n}\n', { a: 2 })).toBe('{\n\t"a": 2\n}\n');
    expect(formatLike('{}\n', { a: 2 })).toBe('{\n  "a": 2\n}\n');
  });

  it('giữ số `X.0` của file gốc (Python json.dump) ở đúng chỗ; số đổi thật thì viết số mới', () => {
    const raw = '{\n "a": 1.0,\n "b": [0.0, 2, 1e-3],\n "c": {\n  "d": 3.50\n },\n "e~/f": 4.0\n}\n';
    expect([...floatPaths(raw)].sort()).toEqual(['/a', '/b/0', '/b/2', '/c/d', '/e~0~1f']);
    expect(formatLike(raw, JSON.parse(raw))).toBe('{\n "a": 1.0,\n "b": [\n  0.0,\n  2,\n  0.001\n ],\n "c": {\n  "d": 3.5\n },\n "e~/f": 4.0\n}\n');
    expect(formatLike(raw, { a: 2, b: [], c: {}, n: null })).toBe('{\n "a": 2.0,\n "b": [],\n "c": {},\n "n": null\n}\n');
    expect(formatLike(raw, { a: 2.5 })).toBe('{\n "a": 2.5\n}\n');
    expect(floatPaths('{hỏng')).toEqual(new Set());
    expect(sameJson({ a: [1, { b: 2 }], c: 'x' }, { c: 'x', a: [1, { b: 2 }] })).toBe(true);
    expect(sameJson({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameJson([1], { 0: 1 })).toBe(false);
  });

  it('timeline FX thật (packages/content/data/fx): đọc rồi ghi lại không sửa gì ra đúng từng byte ở gần như mọi file', () => {
    const dir = path.resolve(__dirname, '../../packages/content/data/fx');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    const same = files.filter((f) => {
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      return formatLike(raw, JSON.parse(raw)) === raw;
    });
    // còn lại: vài file viết gọn tay (mảng một dòng) bị trải ra khi ghi; 390/396 lúc viết test
    expect(same.length / files.length).toBeGreaterThan(0.95);
  });

  it('bộ chỉnh sự kiện FX (DV2-3b): sửa MỘT trường của một sự kiện rồi ghi → diff đúng một dòng, phần còn lại y từng byte', () => {
    const dir = path.resolve(__dirname, '../../packages/content/data/fx');
    let n = 0;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      const json = JSON.parse(raw) as { events: Record<string, unknown>[] };
      if (formatLike(raw, json) !== raw) continue;
      const i = json.events.findIndex((e) => typeof e.alpha === 'number' || typeof e.t === 'number');
      if (i < 0) continue;
      const ev = json.events[i]!;
      const key = typeof ev.alpha === 'number' ? 'alpha' : 't';
      ev[key] = Math.round(((ev[key] as number) + 0.13) * 1000) / 1000;
      const a = raw.split('\n');
      const b = formatLike(raw, json).split('\n');
      expect(b.length, f).toBe(a.length);
      expect(a.filter((l, j) => l !== b[j]).length, f).toBe(1);
      n++;
    }
    expect(n).toBeGreaterThan(300);
  });

  it('giữ kiểu cấp trên cùng và id', () => {
    expect(shapeError({ a: 1 }, [1])).toMatch(/object/);
    expect(shapeError([1], { a: 1 })).toMatch(/array/);
    expect(shapeError({ skill: 'a' }, { skill: 'b' })).toMatch(/skill/);
    expect(shapeError({ id: 'a' }, {})).toMatch(/id/);
    expect(shapeError({ skill: 'a', x: 1 }, { skill: 'a', x: 2 })).toBeNull();
  });

  it('ghi nguyên tử, không để file tạm; nội dung y hệt thì không ghi', async () => {
    const before = fs.statSync(path.join(root, FX)).mtimeMs;
    expect(await ok({ skill: 'a', events: [{ t: 0 }] })).toEqual([200, { ok: true, path: FX, bytes: ORIG_FX.length, unchanged: true }]);
    expect(fs.statSync(path.join(root, FX)).mtimeMs).toBe(before);
    const [code, body] = await ok({ skill: 'a', events: [{ t: 0.5 }] });
    expect(code).toBe(200);
    expect(body).toMatchObject({ ok: true, unchanged: false });
    expect(fs.readFileSync(path.join(root, FX), 'utf8')).toBe('{\n "skill": "a",\n "events": [\n  {\n   "t": 0.5\n  }\n ]\n}\n');
    expect(fs.readdirSync(path.join(root, DATA, 'fx')).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    fs.writeFileSync(path.join(root, FX), ORIG_FX);
  });

  it('từ chối: JSON hỏng, thân sai dạng, quá trần, đổi kiểu/id, validator báo sai, file không có, đường dẫn xấu', async () => {
    const enc = (o: unknown) => Buffer.from(JSON.stringify(o));
    expect((await writeLive(root, () => null, Buffer.from('{hỏng')))[0]).toBe(400);
    expect((await writeLive(root, () => null, enc([1])))[0]).toBe(400);
    expect((await writeLive(root, () => null, enc({ path: FX })))[0]).toBe(400);
    expect((await writeLive(root, () => null, null))[0]).toBe(413);
    expect((await ok([1]))[0]).toBe(400);
    expect((await ok({ skill: 'b', events: [] }))[0]).toBe(400);
    expect(await ok({ skill: 'a', events: 'x' }, () => 'thiếu skill/events')).toEqual([400, { err: 'thiếu skill/events' }]);
    expect((await writeLive(root, () => null, enc({ path: `${DATA}/fx/khong_co.json`, json: {} })))[0]).toBe(404);
    expect((await writeLive(root, () => null, enc({ path: `${DATA}/../../package.json`, json: {} })))[0]).toBe(400);
    expect(fs.readFileSync(path.join(root, FX), 'utf8')).toBe(ORIG_FX);
    expect(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).toBe('{}\n');
  });

  it('chặn JSON lồng quá sâu (độ sâu đo không đệ quy)', async () => {
    expect(jsonDepth(1)).toBe(0);
    expect(jsonDepth({ a: [1, { b: {} }] })).toBe(4);
    let deep: unknown = 0;
    for (let i = 0; i < 100_000; i++) deep = [deep];
    expect(jsonDepth(deep)).toBeGreaterThan(LIVE_MAX_DEPTH);
    let d: unknown = 0;
    for (let i = 0; i < LIVE_MAX_DEPTH; i++) d = [d];
    const [code, body] = await ok({ skill: 'a', events: d });
    expect(code).toBe(400);
    expect(body).toMatchObject({ err: expect.stringMatching(/lồng/) as unknown });
    expect(fs.readFileSync(path.join(root, FX), 'utf8')).toBe(ORIG_FX);
  });

  it('file đổi trên đĩa trong lúc chờ kiểm → 409, không đè bản sửa tay', async () => {
    const edited = ORIG_FX.replace('"t": 0', '"t": 1');
    const [code] = await ok({ skill: 'a', events: [{ t: 9 }] }, () => {
      fs.writeFileSync(path.join(root, FX), edited);
      return null;
    });
    expect(code).toBe(409);
    expect(fs.readFileSync(path.join(root, FX), 'utf8')).toBe(edited);
    fs.writeFileSync(path.join(root, FX), ORIG_FX);
  });

  it('validator ném (nạp module hỏng) → 500, không ném ra ngoài', async () => {
    const [code] = await ok({ skill: 'a', events: [{ t: 2 }] }, () => {
      throw new Error('hỏng');
    });
    expect(code).toBe(500);
    expect(fs.readFileSync(path.join(root, FX), 'utf8')).toBe(ORIG_FX);
  });
});

/** Gọi bộ xử lý như middleware connect: yêu cầu giả (luồng) + phản hồi giả. */
function call(o: { method: string; url?: string; remote?: string; headers?: Record<string, string>; body?: string }): Promise<{ code: number; body: { err?: string; ok?: boolean; json?: unknown } }> {
  return new Promise((resolve) => {
    const req = Object.assign(new EventEmitter(), {
      method: o.method,
      url: o.url ?? '/',
      socket: { remoteAddress: o.remote ?? '127.0.0.1' },
      headers: { host: 'localhost:5391', ...o.headers },
      destroy: () => undefined,
    }) as unknown as IncomingMessage;
    const headers = new Map<string, string>([['access-control-allow-origin', 'http://localhost:4173']]);
    const res = {
      statusCode: 0,
      headersSent: false,
      writableEnded: false,
      setHeader: (k: string, v: string) => headers.set(k.toLowerCase(), v),
      removeHeader: (k: string) => headers.delete(k.toLowerCase()),
      end(b: string) {
        res.headersSent = res.writableEnded = true;
        // middleware cors của Vite gắn ACAO trước: phản hồi của cổng phải gỡ nó
        expect(headers.has('access-control-allow-origin')).toBe(false);
        resolve({ code: res.statusCode, body: JSON.parse(b) as { err?: string } });
      },
    } as unknown as ServerResponse & { headersSent: boolean; writableEnded: boolean };
    liveJsonApi(root, () => null)(req, res);
    if (o.body !== undefined) {
      req.emit('data', Buffer.from(o.body));
      req.emit('end');
    }
  });
}

describe('cổng JSON sống: bộ xử lý HTTP', () => {
  const post = { 'content-type': 'application/json', 'x-dtl-lab': '1', origin: 'http://localhost:5391' };
  it('GET đọc file; POST ghi; phương thức khác 405', async () => {
    const g = await call({ method: 'GET', url: `/?path=${encodeURIComponent(FX)}` });
    expect(g).toEqual({ code: 200, body: { path: FX, json: { skill: 'a', events: [{ t: 0 }] } } });
    expect((await call({ method: 'GET', url: `/?path=${encodeURIComponent(`${DATA}/%2e%2e/x.json`)}` })).code).toBe(400);
    expect((await call({ method: 'OPTIONS' })).code).toBe(405);
    expect((await call({ method: 'PUT' })).code).toBe(405);
    const p = await call({ method: 'POST', headers: post, body: JSON.stringify({ path: FX, json: { skill: 'a', events: [] } }) });
    expect(p.code).toBe(200);
    expect(JSON.parse(fs.readFileSync(path.join(root, FX), 'utf8'))).toEqual({ skill: 'a', events: [] });
    fs.writeFileSync(path.join(root, FX), ORIG_FX);
  });

  it('POST: không phải loopback / thiếu header / thiếu Origin / content-length quá trần → từ chối, file không đổi', async () => {
    const body = JSON.stringify({ path: FX, json: { skill: 'a', events: [] } });
    expect((await call({ method: 'POST', remote: '192.168.1.5', headers: post, body })).code).toBe(403);
    expect((await call({ method: 'GET', remote: '10.0.0.2', url: `/?path=${FX}` })).code).toBe(403);
    expect((await call({ method: 'POST', headers: { ...post, 'x-dtl-lab': '0' }, body })).code).toBe(400);
    expect((await call({ method: 'POST', headers: { ...post, 'content-type': 'text/plain' }, body })).code).toBe(400);
    const { origin: _o, ...noOrigin } = post;
    expect((await call({ method: 'POST', headers: noOrigin, body })).code).toBe(403);
    expect((await call({ method: 'POST', headers: { ...post, origin: 'http://localhost:4173' }, body })).code).toBe(403);
    expect((await call({ method: 'POST', headers: { ...post, 'sec-fetch-site': 'same-site' }, body })).code).toBe(403);
    expect((await call({ method: 'POST', headers: { ...post, 'content-length': String(LIVE_MAX_BODY + 1) }, body })).code).toBe(413);
    expect((await call({ method: 'POST', headers: post, body: ' '.repeat(LIVE_MAX_BODY + 1) })).code).toBe(413);
    expect(fs.readFileSync(path.join(root, FX), 'utf8')).toBe(ORIG_FX);
  });
});
