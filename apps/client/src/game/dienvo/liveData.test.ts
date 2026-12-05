import { describe, expect, it } from 'vitest';
import type { HotResult } from '@dtl/content/hot';
import { LiveData, editable, jsonDiff, jsonEqual, keysOf, ptrLabel, ptrOf, safePtr, setAt, sourcesOf, type LiveTransport } from './liveData';

const P = 'packages/content/data/fx/fx_blink.json';

/** Đĩa giả + bộ vá giả (ghi lại mọi lần vá dữ liệu đang chạy). */
const rig = (disk: Record<string, unknown>, reject?: (json: unknown) => boolean) => {
  const writes: { path: string; json: unknown }[] = [];
  const patched: { path: string; json: unknown }[] = [];
  const io: LiveTransport = {
    read: async (p) => {
      if (!(p in disk)) throw new Error('không có file');
      return JSON.parse(JSON.stringify(disk[p])) as unknown;
    },
    write: async (p, json) => {
      writes.push({ path: p, json });
      disk[p] = json;
      return { ok: true };
    },
  };
  const patch = (path: string, json: unknown): HotResult => {
    if (reject?.(json)) return { ok: false, kind: 'fx', path, note: 'từ chối' };
    patched.push({ path, json });
    return { ok: true, kind: 'fx', path };
  };
  return { live: new LiveData(io, patch), writes, patched, disk };
};

describe('JSON sống (liveData.ts)', () => {
  it('con trỏ JSON khứ hồi (RFC 6901: ~ và /), nhãn đọc được', () => {
    expect(ptrOf(['events', 2, 'a/b', 'c~d'])).toBe('/events/2/a~1b/c~0d');
    expect(keysOf('/events/2/a~1b/c~0d')).toEqual(['events', '2', 'a/b', 'c~d']);
    expect(ptrLabel('/events/2/scale')).toBe('events[2].scale');
    expect(ptrLabel('')).toBe('(cả file)');
  });

  it('diff lá rồi áp lại ra đúng bản mới (sửa, xóa khóa, mảng đổi độ dài thay cả mảng); khóa mới trong đối tượng bị từ chối', () => {
    const a = { skill: 'x', events: [{ t: 0, s: 1 }, { t: 1 }], keep: true, gone: 1, list: [1, 2] };
    const b = { skill: 'x', events: [{ t: 0, s: 2 }, { t: 1 }], keep: true, list: [1, 2, 3] };
    const ps = jsonDiff(a, b);
    expect(ps).toEqual([['/gone'], ['/events/0/s', 2], ['/list', [1, 2, 3]]]);
    const doc = JSON.parse(JSON.stringify(a)) as unknown;
    for (const p of ps) setAt(doc, p);
    expect(doc).toEqual(b);
    // diff vẫn thấy khóa thêm, nhưng setAt không tạo khóa chưa có ở file gốc
    expect(jsonDiff({ a: 1 }, { a: 1, n: 2 })).toEqual([['/n', 2]]);
    expect(() => setAt({ a: 1 }, ['/n', 2])).toThrow(/không có khóa/);
    expect(() => setAt({ a: 1 }, ['/x/y', 1])).toThrow();
    expect(() => setAt({ a: [1] }, ['/a/k', 1])).toThrow();
    // mảng: sửa chỉ số có sẵn, nối cuối (= độ dài), không nhảy cóc / xóa ngoài mảng
    expect(setAt({ a: [1] }, ['/a/1', 2])).toEqual({ a: [1, 2] });
    expect(() => setAt({ a: [1] }, ['/a/3', 2])).toThrow();
    expect(() => setAt({ a: [1] }, ['/a/1'])).toThrow();
  });

  it('chặn ô nhiễm prototype: con trỏ có __proto__/constructor/prototype bị từ chối, chỉ đi qua thuộc tính riêng', () => {
    const before = Object.keys(Object.prototype).length;
    for (const ptr of ['/__proto__/x', '/a/__proto__/x', '/constructor/prototype/x', '/a/constructor', '/prototype', '/__proto__']) {
      expect(safePtr(ptr), ptr).toBe(false);
      expect(() => setAt({ a: { b: 1 } }, [ptr, 1]), ptr).toThrow(/con trỏ/);
    }
    expect(safePtr('/a/b')).toBe(true);
    expect(safePtr('')).toBe(true);
    expect(safePtr('a/b')).toBe(false);
    expect(safePtr(1)).toBe(false);
    // `toString` có trên prototype nhưng không phải khóa riêng: không đi qua được
    expect(() => setAt({ a: 1 }, ['/toString/x', 1])).toThrow();
    expect(() => setAt({ a: 1 }, ['/toString', 1])).toThrow();
    // JSON đã parse có `__proto__` là thuộc tính riêng: diff bỏ qua, không sinh con trỏ nguy hiểm
    const evil = JSON.parse('{"a":1,"__proto__":{"x":1},"constructor":{"prototype":{"y":2}}}') as unknown;
    expect(jsonDiff({ a: 1 }, evil)).toEqual([]);
    expect(jsonDiff(evil, { a: 2 })).toEqual([['/a', 2]]);
    expect(jsonEqual({ a: 1 }, JSON.parse('{"__proto__":1}'))).toBe(false);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(({} as Record<string, unknown>).y).toBeUndefined();
    expect(Object.keys(Object.prototype).length).toBe(before);
  });

  it('chỉ file nạp lại tức thì được trong data/ là sửa sống được; chiêu → file timeline FX', () => {
    expect(editable(P)).toBe(true);
    expect(editable('packages/content/data/monsters.json')).toBe(false);
    expect(editable('packages/shared/src/props.dienvo.layout.json')).toBe(false);
    expect(sourcesOf(null)).toEqual([]);
    expect(sourcesOf({ kind: 'monster', id: 'mon_soi_xam' })).toEqual([]);
    for (const p of sourcesOf({ kind: 'skill', id: 'fx_blink', owner: 'kiem_tu' })) expect(p).toMatch(/^packages\/content\/data\/fx\/fx_blink[^/]*\.json$/);
  });

  it('sửa → vá dữ liệu đang chạy (bản sao) → bản vá so với đĩa → lưu → sạch; hoàn lại về bản đĩa', async () => {
    const { live, writes, patched } = rig({ [P]: { skill: 'fx_blink', events: [{ t: 0, scale: 1 }] } });
    await live.edit(P, '/events/0/scale', 1.5);
    expect(live.patches(P)).toEqual([['/events/0/scale', 1.5]]);
    expect(live.dirtyPaths()).toEqual([P]);
    expect(patched.at(-1)!.json).toEqual({ skill: 'fx_blink', events: [{ t: 0, scale: 1.5 }] });
    expect(patched.at(-1)!.json).not.toBe(live.doc(P)!.cur);
    await expect(live.edit(P, '/nope/x', 1)).rejects.toThrow();
    expect(live.patches(P)).toEqual([['/events/0/scale', 1.5]]);
    const r = await live.save(P);
    expect(r.ok).toBe(true);
    expect(writes).toEqual([{ path: P, json: { skill: 'fx_blink', events: [{ t: 0, scale: 1.5 }] } }]);
    expect(live.dirtyPaths()).toEqual([]);
    await live.edit(P, '/events/0/scale', 3);
    live.revert(P);
    expect(live.patches(P)).toEqual([]);
    expect(patched.at(-1)!.json).toEqual({ skill: 'fx_blink', events: [{ t: 0, scale: 1.5 }] });
  });

  it('setPatches = bản đĩa + đúng các thay đổi; dữ liệu bị bộ vá từ chối thì giữ bản cũ', async () => {
    const { live } = rig({ [P]: { skill: 'fx_blink', events: [], a: 1, b: 1 } }, (j) => (j as { events?: unknown }).events === null);
    await live.edit(P, '/a', 5);
    expect(await live.setPatches(P, [['/b', 2]])).toEqual([]);
    expect(live.patches(P)).toEqual([['/b', 2]]);
    const skipped = await live.setPatches(P, [['/events', null]]);
    expect(skipped.join()).toMatch(/từ chối/);
    expect(live.patches(P)).toEqual([['/b', 2]]);
  });

  it('file đổi trên đĩa (dtl:data): file sạch theo bản mới, file đang sửa giữ sửa chưa lưu', async () => {
    const { live, patched } = rig({ [P]: { skill: 'fx_blink', events: [], a: 1 } });
    await live.load(P);
    live.onDisk(P, { skill: 'fx_blink', events: [], a: 2 });
    expect(live.doc(P)!.cur).toEqual({ skill: 'fx_blink', events: [], a: 2 });
    await live.edit(P, '/a', 9);
    live.onDisk(P, { skill: 'fx_blink', events: [], a: 3 });
    expect(live.patches(P)).toEqual([['/a', 9]]);
    expect(patched.at(-1)!.json).toEqual({ skill: 'fx_blink', events: [], a: 9 });
    // file chưa giữ: chỉ vá dữ liệu đang chạy
    live.onDisk('packages/content/data/fx/khac.json', { skill: 'khac', events: [] });
    expect(live.doc('packages/content/data/fx/khac.json')).toBeUndefined();
  });

  it('không đọc file ngoài loại sửa sống được', async () => {
    const { live } = rig({});
    await expect(live.load('packages/content/data/monsters.json')).rejects.toThrow(/không sửa được/);
  });
});
