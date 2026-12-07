import { describe, expect, it } from 'vitest';
import { memKnobSource } from '../../ui/dienvo/inspect/source';
import { abCheck } from '../../ui/dienvo/inspect/selfCheck';
import { UndoStack } from './undo';
import {
  AB_KEY,
  DvPresets,
  PRESET_KEY,
  abKey,
  applySnap,
  decodeSnap,
  encodeSnap,
  knobFits,
  parseSnap,
  parseSel,
  patchText,
  scenarioUrl,
  snapshot,
  urlState,
  type PresetLive,
  type TuneSnap,
} from './presets';
import { DEFAULT_SCENARIO, scenarioFromQuery } from './scene';
import type { JsonPatch } from './liveData';

const defs = () =>
  memKnobSource({
    'anim.footPin': {
      liftOn: { v: 0.045, min: 0, max: 0.2, step: 0.005 },
      on: { v: true },
      pos: { v: [0, 1, 0], min: -5, max: 5 },
    },
    'vfx.demo': {
      tint: { v: 0xae8b49, kind: 'color' },
      mode: { v: 'ink', options: ['ink', 'gold'] },
    },
  });

const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

/** JSON sống giả: lưu thay đổi theo file. */
const fakeLive = (): PresetLive & { files: Map<string, JsonPatch[]> } => {
  const files = new Map<string, JsonPatch[]>();
  return {
    files,
    dirtyPaths: () => [...files.keys()],
    patches: (p) => files.get(p) ?? [],
    setPatches: async (p, ps) => {
      if (ps.length) files.set(p, [...ps]);
      else files.delete(p);
      return [];
    },
    revert: (p) => void files.delete(p),
  };
};

const mk = (o: { store?: ReturnType<typeof memStore>; live?: PresetLive } = {}) => {
  const src = defs();
  const undo = new UndoStack();
  const store = o.store ?? memStore();
  const p = new DvPresets({ src: () => src, undo, live: o.live ?? null, store, wait: async () => {} });
  return { src, undo, store, p };
};

describe('bộ chỉnh A/B (presets.ts)', () => {
  it('ảnh chụp chỉ giữ núm lệch gốc, áp lại thì núm khác về gốc', () => {
    const src = defs();
    src.set('anim.footPin', 'liftOn', 0.1);
    src.set('vfx.demo', 'mode', 'gold');
    const s = snapshot(src);
    expect(s).toEqual({ k: { 'anim.footPin': { liftOn: 0.1 }, 'vfx.demo': { mode: 'gold' } } });
    src.reset('anim.footPin');
    src.set('anim.footPin', 'on', false);
    const r = applySnap(src, s);
    expect(r.skipped).toEqual([]);
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.1);
    expect(src.get('anim.footPin', 'on')).toBe(true);
    expect(src.get('vfx.demo', 'mode')).toBe('gold');
  });

  it('giá trị lạ: núm/nhóm không còn, sai kiểu, ngoài min–max, ngoài danh sách → bỏ qua có lý do, không ném, không kẹp', () => {
    const src = defs();
    const snap: TuneSnap = {
      k: {
        'anim.footPin': { liftOn: 9, gone: 1, on: 'x' as unknown as boolean, pos: [0, 99, 0] },
        'vfx.demo': { mode: 'jade', tint: 0x123456 },
        'anim.old': { a: 1 },
      },
    };
    const r = applySnap(src, snap);
    expect(r.skipped.length).toBe(6);
    expect(r.skipped.join('\n')).toMatch(/anim\.old: nhóm không còn/);
    expect(r.skipped.join('\n')).toMatch(/anim\.footPin\.gone: núm không còn/);
    expect(r.skipped.join('\n')).toMatch(/liftOn: ngoài min–max/);
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.045);
    expect(src.get('anim.footPin', 'pos')).toEqual([0, 1, 0]);
    expect(src.get('vfx.demo', 'mode')).toBe('ink');
    // giá trị hợp lệ trong cùng ảnh vẫn được áp
    expect(src.get('vfx.demo', 'tint')).toBe(0x123456);
    expect(knobFits({ v: 0xffffff, kind: 'color' }, 1.5)).toBe('sai kiểu');
    expect(knobFits({ v: 1 }, Number.NaN)).toBe('sai kiểu');
  });

  it('lưu / đọc lại / đổi tên / nhân bản / xóa, localStorage hỏng thì về rỗng', async () => {
    const { src, p, store } = mk();
    src.set('anim.footPin', 'liftOn', 0.1);
    expect(p.save('  ')).toBeNull();
    p.save('mạnh');
    expect(p.list().map((x) => x.name)).toEqual(['mạnh']);
    // đọc lại từ kho
    const p2 = new DvPresets({ src: () => src, undo: new UndoStack(), store });
    expect(p2.get('mạnh')!.snap).toEqual({ k: { 'anim.footPin': { liftOn: 0.1 } } });
    expect(p.duplicate('mạnh')!.name).toBe('mạnh (2)');
    expect(p.duplicate('mạnh (2)')!.name).toBe('mạnh (3)');
    expect(p.rename('mạnh (3)', 'mạnh')).toBe(false); // trùng tên
    expect(p.rename('mạnh (3)', 'nhẹ')).toBe(true);
    expect(p.remove('mạnh (2)')).toBe(true);
    expect(p.list().map((x) => x.name)).toEqual(['mạnh', 'nhẹ']);
    src.reset('anim.footPin');
    await p.apply('nhẹ');
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.1);

    store.m.set(PRESET_KEY, '{hỏng');
    store.m.set(AB_KEY, '[1,2]');
    const p3 = new DvPresets({ src: () => src, undo: new UndoStack(), store });
    expect(p3.list()).toEqual([]);
    expect(p3.ab.active).toBeNull();
    store.m.set(PRESET_KEY, JSON.stringify([{ name: 'x', snap: { k: { g: { a: 1, b: { bad: 1 } } } } }, { name: 5 }, null]));
    expect(new DvPresets({ src: () => src, undo: new UndoStack(), store }).list()).toEqual([{ name: 'x', snap: { k: { g: { a: 1 } } }, at: 0 }]);
  });

  it('A/B: đổi núm → lưu A → đặt lại → lưu B → `\\` qua lại đúng giá trị; mỗi lần đổi là một bước hoàn tác', async () => {
    const { src, p, undo } = mk();
    src.set('anim.footPin', 'liftOn', 0.1);
    p.capture('A');
    src.reset('anim.footPin');
    p.capture('B');
    expect(p.ab.active).toBe('B');
    expect(await p.toggle()).toBe('A');
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.1);
    expect(undo.depth).toBe(1);
    expect(await p.toggle()).toBe('B');
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.045);
    expect(undo.depth).toBe(2);
    // hoàn tác lần đổi khe = về đúng trạng thái trước đó
    undo.undo();
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.1);
    undo.redo();
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.045);
    // sửa khi đang ở B được giữ vào B trước khi đổi sang A
    src.set('vfx.demo', 'mode', 'gold');
    await p.toggle();
    expect(src.get('vfx.demo', 'mode')).toBe('ink');
    expect(p.ab.B).toEqual({ k: { 'vfx.demo': { mode: 'gold' } } });
    await p.toggle();
    expect(src.get('vfx.demo', 'mode')).toBe('gold');
  });

  it('A/B: khe đích trống thì không làm gì; gán bộ chỉnh có tên vào khe', async () => {
    const { src, p } = mk();
    expect(await p.toggle()).toBeNull();
    src.set('anim.footPin', 'on', false);
    p.save('tắt');
    src.reset('anim.footPin');
    p.capture('A');
    expect(await p.toggle()).toBeNull(); // B trống
    expect(p.assign('B', 'tắt')).toBe(true);
    expect(p.ab.names.B).toBe('tắt');
    expect(await p.toggle()).toBe('B');
    expect(src.get('anim.footPin', 'on')).toBe(false);
  });

  it('khóa `\\` (cả theo `code`), không tính khi có Ctrl/Alt', () => {
    const e = { key: '\\', code: 'Backslash', ctrlKey: false, metaKey: false, altKey: false };
    expect(abKey(e)).toBe(true);
    expect(abKey({ ...e, key: '|' })).toBe(true);
    expect(abKey({ ...e, ctrlKey: true })).toBe(false);
    expect(abKey({ ...e, key: 'a', code: 'KeyA' })).toBe(false);
  });

  it('JSON sống đi cùng bộ chỉnh: chụp thay đổi, áp lại thì file khác bỏ sửa', async () => {
    const live = fakeLive();
    const { src, p } = mk({ live });
    live.files.set('packages/content/data/fx/a.json', [['/events/0/scale', 2]]);
    p.capture('A');
    expect(p.ab.A!.j).toEqual({ 'packages/content/data/fx/a.json': [['/events/0/scale', 2]] });
    live.files.clear();
    live.files.set('packages/content/data/fx/b.json', [['/palette', 'loi']]);
    src.set('anim.footPin', 'on', false);
    p.capture('B');
    await p.toggle();
    expect([...live.files.keys()]).toEqual(['packages/content/data/fx/a.json']);
    expect(src.get('anim.footPin', 'on')).toBe(true);
  });

  it('so A/B bằng bộ đo: chạy A rồi B cùng kịch bản, A = khe A, B = khe B; xong trả về trạng thái trước', async () => {
    const { src, p } = mk();
    src.set('anim.footPin', 'liftOn', 0.1);
    p.capture('A');
    src.reset('anim.footPin');
    p.capture('B');
    src.set('vfx.demo', 'mode', 'gold');
    const seen: number[] = [];
    let restarts = 0;
    let pinned = false;
    const runs: { v: number }[] = [];
    const probe = {
      clear: () => void runs.splice(0),
      pinA: (on?: boolean) => void (pinned = !!on),
      run: async () => {
        seen.push(src.get('anim.footPin', 'liftOn') as number);
        runs.push({ v: seen.at(-1)! });
        return { id: runs.length, ms: 1, data: {} };
      },
      summary: () => [{ name: 'frame', unit: 'ms', a: null, b: null }],
    };
    const r = await p.compare(probe as never, 10, () => void restarts++);
    expect(r).not.toBeNull();
    expect(seen).toEqual([0.1, 0.045]);
    expect(restarts).toBe(2);
    expect(pinned).toBe(false);
    expect(src.get('vfx.demo', 'mode')).toBe('gold');
    expect(src.get('anim.footPin', 'liftOn')).toBe(0.045);
  });
});

describe('bước Bộ chỉnh của Kiểm toàn bộ (abCheck)', () => {
  it('qua với nguồn thật; trả núm, khe, ngăn hoàn tác về như trước', async () => {
    const { src, p, undo } = mk();
    src.set('vfx.demo', 'mode', 'gold');
    p.capture('B');
    const ab0 = JSON.stringify(p.ab);
    let pending: Promise<unknown> = Promise.resolve();
    const r = await abCheck({
      p,
      src,
      undo,
      press: () => void (pending = p.toggle()),
      url: () => scenarioUrl('http://localhost:5391/dienvo', DEFAULT_SCENARIO, null, p.snapshot()),
      wait: () => pending.then(() => undefined),
    });
    expect(r).toEqual({ ok: true, why: [], knob: 'anim.footPin/liftOn' });
    expect(src.get('vfx.demo', 'mode')).toBe('gold');
    expect(src.isDirty('anim.footPin', 'liftOn')).toBe(false);
    expect(JSON.stringify(p.ab)).toBe(ab0);
    expect(undo.depth).toBe(0);
  });

  it('hỏng khi phím không đổi khe', async () => {
    const { src, p, undo } = mk();
    const r = await abCheck({ p, src, undo, press: () => {}, url: () => 'http://localhost/', wait: async () => {} });
    expect(r.ok).toBe(false);
    expect(r.why).toContain('to-a');
  });
});

describe('xuất bản vá + URL kịch bản', () => {
  it('bản vá hằng số: file + TÊN.khóa = giá trị (màu hex, vec3, chuỗi), nhóm chưa có nguồn đánh dấu, JSON theo đường đọc được', () => {
    const src = defs();
    src.set('anim.footPin', 'liftOn', 0.05 + 0.005);
    src.set('anim.footPin', 'pos', [0, 1.25, -2]);
    src.set('vfx.demo', 'tint', 0x00ff88);
    src.set('vfx.demo', 'mode', 'gold');
    const snap: TuneSnap = { ...snapshot(src), j: { 'packages/content/data/fx/a.json': [['/events/2/scale', 1.4], ['/old']] } };
    const spec = (g: string, k: string) => src.groups().find((x) => x.id === g)?.specs[k];
    const txt = patchText(snap, spec);
    expect(txt.split('\n')).toEqual([
      'apps/client/src/game/character/ikpose.ts: FOOT_PIN.liftOn = 0.055',
      'apps/client/src/game/character/ikpose.ts: FOOT_PIN.pos = [0, 1.25, -2]',
      '?: vfx.demo.tint = 0x00ff88  (nhóm chưa ghi nguồn ở apps/client/src/game/dienvo/tuneSources.ts)',
      "?: vfx.demo.mode = 'gold'  (nhóm chưa ghi nguồn ở apps/client/src/game/dienvo/tuneSources.ts)",
      'packages/content/data/fx/a.json: events[2].scale = 1.4',
      'packages/content/data/fx/a.json: old (xóa)',
      '',
    ]);
    expect(patchText({ k: {} })).toBe('');
  });

  it('URL khứ hồi: kịch bản + lựa chọn + bộ chỉnh; URL cũ không có thì null; chuỗi hỏng thì null', () => {
    const s = { ...DEFAULT_SCENARIO, arena: 'monster' as const, monster: 'mon_soi_xam', count: 5 };
    const snap: TuneSnap = { k: { 'anim.footPin': { liftOn: 0.1, pos: [0, 1, 2] }, 'vfx.demo': { mode: 'tiếng Việt có dấu' } }, j: { 'packages/content/data/fx/a.json': [['/x', { a: [1] }]] } };
    const url = scenarioUrl('http://localhost:5391/?renderer=webgl2&tune=cu&sel=x', s, { kind: 'skill', id: 'kiem_1', owner: 'kiem_tu' }, snap);
    const u = new URL(url);
    expect(u.searchParams.get('renderer')).toBe('webgl2');
    expect(u.pathname).toBe('/dienvo');
    expect(u.searchParams.has('dienvo')).toBe(false);
    expect(scenarioFromQuery(u.search)).toEqual(s);
    const back = urlState(u.search);
    expect(back.sel).toEqual({ kind: 'skill', id: 'kiem_1', owner: 'kiem_tu' });
    // URL chỉ mang núm: sửa JSON sống không đi theo link
    expect(back.snap).toEqual({ k: snap.k });
    // `j` tự chèn vào URL cũng không bao giờ được áp
    const forged = new URL(url);
    forged.searchParams.set('tune', encodeSnap(snap));
    expect(decodeSnap(forged.searchParams.get('tune')!)?.j).toBeDefined();
    expect(urlState(forged.search).snap).toEqual({ k: snap.k });
    expect(u.searchParams.get('tune')).toMatch(/^[A-Za-z0-9_-]+$/);
    // không lệch gốc, không chọn: URL không có `tune`/`sel`
    const plain = new URL(scenarioUrl('http://localhost:5391/dienvo', s, null, { k: {} }));
    expect(plain.searchParams.has('tune')).toBe(false);
    expect(plain.searchParams.has('sel')).toBe(false);
    // URL cũ
    expect(urlState('?lab=boss&stage=ai_nk_1')).toEqual({ sel: null, snap: null });
    expect(decodeSnap('!!')).toBeNull();
    expect(decodeSnap(encodeSnap({ k: {} }).slice(0, 3))).toBeNull();
    expect(decodeSnap('x'.repeat(20_000))).toBeNull();
    expect(parseSel('skill:kiem_tu:a')).toEqual({ kind: 'skill', owner: 'kiem_tu', id: 'a' });
    expect(parseSel('monster:mon_a')).toEqual({ kind: 'monster', id: 'mon_a' });
    for (const bad of ['', 'lạ:a', 'skill', 'skill::a', 'a:b:c:d']) expect(parseSel(bad), bad).toBeNull();
  });
});

describe('dữ liệu lạ (localStorage/URL) không làm ô nhiễm prototype', () => {
  it('parseSnap bỏ khóa __proto__/constructor/prototype ở nhóm, núm, con trỏ JSON; file JSON phải sửa sống được', () => {
    const raw = JSON.parse(
      '{"k":{"__proto__":{"polluted":1},"constructor":{"x":1},"g":{"__proto__":2,"prototype":3,"ok":4}},' +
        '"j":{"packages/content/data/fx/a.json":[["/__proto__/x",1],["/a/constructor/prototype",1],["/ok",1]],' +
        '"packages/content/data/monsters.json":[["/0/hp",1]],"__proto__":[["/x",1]]}}',
    ) as unknown;
    const s = parseSnap(raw)!;
    expect(s.k).toEqual({ g: { ok: 4 } });
    expect(Object.keys(s.k)).toEqual(['g']);
    expect(s.j).toEqual({ 'packages/content/data/fx/a.json': [['/ok', 1]] });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    // qua URL cũng vậy (base64url của cùng JSON); URL không bao giờ mang `j`
    const viaUrl = decodeSnap(encodeSnap(raw as TuneSnap));
    expect(viaUrl?.k).toEqual({ g: { ok: 4 } });
    expect(urlState(`?tune=${encodeSnap(raw as TuneSnap)}`).snap).toEqual({ k: { g: { ok: 4 } } });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('bộ chỉnh lưu ở localStorage có khóa độc: nạp vẫn sạch', () => {
    const store = memStore();
    store.m.set(PRESET_KEY, '[{"name":"x","snap":{"k":{"__proto__":{"polluted":1},"g":{"a":1}}},"at":1}]');
    store.m.set(AB_KEY, '{"A":{"k":{"constructor":{"prototype":1}}},"B":null,"active":"A","names":{}}');
    const { p } = mk({ store });
    expect(p.list()).toEqual([{ name: 'x', snap: { k: { g: { a: 1 } } }, at: 1 }]);
    expect(p.ab.A).toEqual({ k: {} });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
