import { describe, expect, it } from 'vitest';
import type { HotResult } from '@dtl/content/hot';
import { LiveData, editable, jsonDiff, keysOf, ptrLabel, ptrOf, setAt, sourcesOf, type LiveTransport } from './liveData';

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

  it('diff lá rồi áp lại ra đúng bản mới (thêm, sửa, xóa khóa, mảng đổi độ dài thay cả mảng)', () => {
    const a = { skill: 'x', events: [{ t: 0, s: 1 }, { t: 1 }], keep: true, gone: 1, list: [1, 2] };
    const b = { skill: 'x', events: [{ t: 0, s: 2 }, { t: 1, n: 'm' }], keep: true, list: [1, 2, 3], added: { z: 1 } };
    const ps = jsonDiff(a, b);
    expect(ps).toEqual([['/gone'], ['/events/0/s', 2], ['/events/1/n', 'm'], ['/list', [1, 2, 3]], ['/added', { z: 1 }]]);
    const doc = JSON.parse(JSON.stringify(a)) as unknown;
    for (const p of ps) setAt(doc, p);
    expect(doc).toEqual(b);
    expect(() => setAt({ a: 1 }, ['/x/y', 1])).toThrow();
    expect(() => setAt({ a: [1] }, ['/a/k', 1])).toThrow();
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
