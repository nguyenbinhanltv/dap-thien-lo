import { describe, expect, it, vi } from 'vitest';
import { HELP, helpRows, makeDvApi, type ApiCtx, type ApiDeps } from './api';
import { DV_API_VERSION, DvApiError } from './apiTypes';
import { DV_MODULES } from './modules';
import { selKey, type DvLibrary, type LibItem } from './library';
import type { DvKind } from './selection';
import type { LogRow } from './eventLog';

type Knob = { v: number; base: number; min: number; max: number };

/** Sổ núm giả: kẹp min/max như sổ thật. */
function fakeTune(defs: Record<string, Record<string, Knob>>) {
  const g = structuredClone(defs);
  return {
    groups: (p = '') => Object.keys(g).filter((k) => k.startsWith(p)),
    list: (n: string) => Object.entries(g[n] ?? {}).map(([key, k]) => ({ key, v: k.v, base: k.base, kind: 'num', min: k.min, max: k.max, dirty: k.v !== k.base })),
    get: (n: string, k: string) => g[n]![k]!.v,
    set: (n: string, k: string, v: number) => {
      if (typeof v !== 'number') throw new Error(`'${k}' cần số`);
      const o = g[n]![k]!;
      o.v = Math.min(o.max, Math.max(o.min, v));
    },
    reset: vi.fn((n: string, k?: string) => {
      for (const [key, o] of Object.entries(g[n] ?? {})) if (!k || key === k) o.v = o.base;
    }),
    resetAll: vi.fn(),
    dirty: () => [],
  };
}

const item = (kind: DvKind, id: string, owner?: string): LibItem => ({ key: selKey({ kind, id, ...(owner ? { owner } : {}) }), kind, id, owner, label: id, sub: '', hay: id });

function lib(): DvLibrary {
  const l = Object.fromEntries(DV_MODULES.map((m) => [m, []])) as unknown as DvLibrary;
  l.skill = [{ key: 'kt', label: 'kt', items: [item('skill', 'kiem_1', 'kiem_tu')] }];
  l.monster = [{ key: 'm', label: 'm', items: [item('monster', 'soi_xam'), item('boss', 'ac_1')] }];
  l.char = [{ key: 'c', label: 'c', items: [item('clip', 'base_guard', 'tuyet_thuc'), item('clip', 'base_run', 'tuyet_thuc')] }];
  return l;
}

const row = (i: number, t: number, k: LogRow['k'] = 'cast'): LogRow => ({ i, t, frame: Math.round(t * 60), k, group: k === 'death' ? 'death' : 'cast', src: 0, dst: 1, skill: '', v: 0, crit: false, kill: false, boss: false, who: '', whom: '' });

function setup(over: Partial<Record<keyof ApiCtx, unknown>> = {}) {
  const rows = [row(0, 0.5), row(1, 1.25, 'death'), row(2, 3)];
  const viewer = { busy: false, shown: { kind: 'skill', id: 'kiem_1', owner: 'kiem_tu' }, error: '' };
  const select = vi.fn(async (kind: DvKind, id: string, owner?: string) => {
    Object.assign(viewer, { shown: { kind, id, ...(owner ? { owner } : {}) } });
    return true;
  });
  const ctx = {
    stage: null,
    act: null,
    live: () => true,
    meters: () => ({ drawCalls: 10 }),
    time: { paused: false, rate: 1, clock: 1.23456, frames: 74, restart: vi.fn(async () => undefined) },
    shell: { mod: 'battle', setMod: vi.fn() },
    field: { mode: 'soi', set: vi.fn() },
    viewer,
    lib: lib(),
    select,
    probe: { run: vi.fn(async () => ({ ok: true })), summary: () => ({ a: null }), markdown: () => '| probe |' },
    tune: fakeTune({ 'cam.action': { dist: { v: 12, base: 12, min: 4, max: 40 } }, 'anim.x': { k: { v: 1, base: 1, min: 0, max: 2 } } }),
    presets: { list: () => [{ name: 'p1' }], get: (n: string) => (n === 'p1' ? {} : null), apply: vi.fn(async () => true), save: (n: string) => (n ? { name: n } : null), capture: vi.fn(), ab: { A: null, B: null }, use: vi.fn(), toggle: vi.fn(), snapshot: () => ({}), patchText: () => '' },
    mon: { sweep: vi.fn(async () => []), strike: () => null, attack: vi.fn(), horde: vi.fn(async () => null), state: () => ({ id: '' }), run: { running: false }, rows: [], summary: () => null, markdown: () => '' },
    fx: null,
    loco: null,
    scene: {},
    anim: {
      lab: { clipsOf: () => [] },
      tour: {
        start: vi.fn(async (_g: string, owner: string, names: readonly string[], deps: { select(n: string, o: string): Promise<unknown> }) => {
          for (const n of names) await deps.select(n, owner);
          return names.map((name) => ({ name, played: true, sec: 1 }));
        }),
      },
    },
    ...over,
  } as unknown as ApiCtx;
  const events = {
    busy: false,
    current: null,
    source: 'replay' as 'replay' | 'action' | null,
    rows: () => rows,
    seek: vi.fn(async (target: unknown, o?: { index?: boolean }) => ({ target, o })),
    now: () => 1,
    clear: vi.fn(),
  };
  const camRoom = {
    state: () => ({ subject: 'foe', measured: false, mon: 'ac_1', sel: null }),
    set: vi.fn(() => ({ on: true })),
    setAhead: vi.fn(),
    waitFit: vi.fn(),
    previewBoss: vi.fn(async () => ({ subject: 'foe', measured: false, mon: 'ac_1', sel: null })),
  };
  const shot = { take: vi.fn(async (o: unknown) => ({ dataUrl: 'data:', o })), blob: vi.fn() };
  const deps = {
    camRoom,
    events,
    shot,
    check: () => ({ started: true, total: 40 }),
    checkResult: () => null,
    scenarioUrl: () => '/dienvo',
    wait: async () => undefined,
    log: vi.fn(),
  } as unknown as ApiDeps;
  return { api: makeDvApi(ctx, deps), ctx, deps, events, camRoom, shot, select, viewer };
}

/** Bắt lỗi (đồng bộ hoặc Promise) và trả DvApiError. */
async function errOf(f: () => unknown): Promise<DvApiError> {
  try {
    await f();
  } catch (e) {
    expect(e).toBeInstanceOf(DvApiError);
    return e as DvApiError;
  }
  throw new Error('không ném lỗi');
}

describe('mặt API agent __dienvo (DV2-6b)', () => {
  it('version + help: mọi lệnh có nhóm chuẩn, lọc theo chữ, in một lần', () => {
    const { api, deps } = setup();
    expect(api.version).toBe(DV_API_VERSION);
    expect(DV_API_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    const all = api.help();
    expect(all.length).toBe(HELP.length);
    expect(deps.log).toHaveBeenCalledTimes(1);
    for (const g of ['pick', 'knob', 'run', 'read', 'shot', 'camRoom', 'events'] as const) expect(all.some((r) => r.group === g)).toBe(true);
    expect(helpRows('tune.set').map((r) => r.cmd)).toEqual(['knob.set(group, key, v)']);
    expect(new Set(HELP.map((r) => r.cmd)).size).toBe(HELP.length);
  });

  it('lỗi có mã + tên lệnh, lời bắt đầu bằng [__dienvo.<lệnh>]', async () => {
    const { api } = setup();
    const e = await errOf(() => api.pick.monster('khong_co'));
    expect(e.code).toBe('not_found');
    expect(e.cmd).toBe('pick.monster');
    expect(e.message).toMatch(/^\[__dienvo\.pick\.monster\] /);
    expect((await errOf(() => api.pick.select('xx' as DvKind, 'a'))).code).toBe('bad_arg');
    expect((await errOf(() => api.pick.select('skill', ''))).code).toBe('bad_arg');
  });

  it('pick: chọn như Thư viện, chờ Soi dựng xong, báo không tải lại', async () => {
    const { api, select } = setup();
    const r = await api.pick.boss('ac_1');
    expect(select).toHaveBeenCalledWith('boss', 'ac_1', undefined);
    expect(r).toMatchObject({ sel: { kind: 'boss', id: 'ac_1' }, field: 'soi', module: 'battle', reload: false });
    const s = await api.pick.skill('kiem_1');
    expect(s.sel).toEqual({ kind: 'skill', id: 'kiem_1', owner: 'kiem_tu' });
  });

  it('pick ở Chơi tay: đối tượng = trang tải lại (không chờ Soi)', async () => {
    const { api } = setup({ act: {}, viewer: null });
    expect((await api.pick.monster('soi_xam')).reload).toBe(true);
  });

  it('pick: Soi dựng lỗi → failed; quá giờ → timeout', async () => {
    const { api, viewer } = setup();
    viewer.error = 'hỏng model';
    expect((await errOf(() => api.pick.monster('soi_xam'))).code).toBe('failed');
    const t = setup();
    t.select.mockImplementation(async () => true); // Soi không chuyển
    t.viewer.busy = true;
    expect((await errOf(() => t.api.pick.select('monster', 'soi_xam', undefined, { timeoutMs: 0 }))).code).toBe('timeout');
  });

  it('pick.field / module / list kiểm đối số', async () => {
    const { api, ctx } = setup();
    expect((await errOf(() => api.pick.field('xx' as never))).code).toBe('bad_arg');
    expect(await api.pick.field('action')).toBe('reload');
    expect(ctx.field.set).toHaveBeenCalledWith('action');
    expect((await errOf(() => api.pick.module('xx' as never))).code).toBe('bad_arg');
    expect(api.pick.list('boss').map((x) => x.id)).toEqual(['ac_1']);
    expect(api.pick.list(undefined, 'kiem').map((x) => x.id)).toEqual(['kiem_1']);
  });

  it('knob: list/get/set kẹp/reset; nhóm hay núm sai = not_found', async () => {
    const { api } = setup();
    expect(api.knob.groups('cam.')).toEqual(['cam.action']);
    expect(api.knob.list('cam.action')[0]).toMatchObject({ key: 'dist', v: 12, base: 12, min: 4, max: 40, dirty: false });
    expect(api.knob.set('cam.action', 'dist', 99)).toBe(40);
    expect(api.knob.get('cam.action', 'dist')).toBe(40);
    expect(api.knob.setMany({ 'cam.action': { dist: 20 } })).toEqual({ 'cam.action': { dist: 20 } });
    api.knob.reset('cam.action');
    expect(api.knob.get('cam.action', 'dist')).toBe(12);
    expect((await errOf(() => api.knob.list('cam.khong'))).code).toBe('not_found');
    expect((await errOf(() => api.knob.set('cam.action', 'khong', 1))).code).toBe('not_found');
    expect((await errOf(() => api.knob.set('cam.action', 'dist', 'a' as never))).code).toBe('bad_arg');
  });

  it('knob không có sổ núm (bản không phải dev) = unavailable', async () => {
    const { api } = setup({ tune: null });
    expect((await errOf(() => api.knob.groups())).code).toBe('unavailable');
  });

  it('knob.preset: không có bộ / khe trống / khe sai', async () => {
    const { api } = setup();
    expect((await errOf(() => api.knob.preset.apply('khong'))).code).toBe('not_found');
    expect(await api.knob.preset.apply('p1')).toBe(true);
    expect((await errOf(() => api.knob.preset.use('A'))).code).toBe('not_found');
    expect((await errOf(() => api.knob.preset.capture('C' as never))).code).toBe('bad_arg');
    expect(api.knob.preset.url()).toBe('/dienvo');
  });

  it('run: việc thiếu sân khấu báo unavailable rõ ràng', async () => {
    const { api } = setup();
    expect((await errOf(() => api.run.loco('straight'))).code).toBe('unavailable');
    expect((await errOf(() => api.run.skills())).code).toBe('unavailable');
    expect((await errOf(() => api.run.monAttack())).code).toBe('unavailable');
    expect((await errOf(() => api.run.horde(10))).code).toBe('unavailable');
    expect((await errOf(() => api.run.probe(0))).code).toBe('bad_arg');
    expect(await api.run.probe(500)).toEqual({ ok: true });
    expect(await api.run.check()).toMatchObject({ started: true, total: 40 });
  });

  it('read: state gom trạng thái, markdown loại sai = bad_arg', async () => {
    const { api } = setup();
    expect(api.read.state()).toMatchObject({ version: DV_API_VERSION, field: 'soi', module: 'battle', clock: 1.2346, frames: 74, stage: 'replay', busy: false });
    expect(api.read.markdown('probe')).toBe('| probe |');
    expect((await errOf(() => api.read.markdown('xx' as never))).code).toBe('bad_arg');
    expect((await errOf(() => api.read.markdown('loco'))).code).toBe('unavailable');
  });

  it('shot: chuyển đúng vùng; lỗi thành DvApiError', async () => {
    const { api, shot } = setup();
    await api.shot.cell({ scale: 0.5 });
    expect(shot.take).toHaveBeenLastCalledWith({ scale: 0.5, region: 'cell' });
    await api.shot.full();
    expect(shot.take).toHaveBeenLastCalledWith({ region: 'full' });
    shot.take.mockRejectedValueOnce(new Error('chụp: hết giờ'));
    const e = await errOf(() => api.shot.cell());
    expect(e.code).toBe('failed');
    expect(e.message).toContain('chụp: hết giờ');
  });

  it('camRoom.previewBoss chưa đo xong = timeout', async () => {
    const { api, camRoom } = setup();
    expect((await errOf(() => api.camRoom.previewBoss({ id: 'ac_1' }))).code).toBe('timeout');
    camRoom.previewBoss.mockResolvedValueOnce({ subject: 'foe', measured: true, mon: 'ac_1', sel: null });
    expect((await api.camRoom.previewBoss()).measured).toBe(true);
    camRoom.set.mockImplementationOnce(() => {
      throw new Error('phòng camera: chỉ có ở sân khấu phát lại');
    });
    expect((await errOf(() => api.camRoom.frame(true))).code).toBe('failed');
  });

  it('events: lọc nhóm, tua theo dòng (index) hoặc giây; ngoài tầm = not_found / bad_arg', async () => {
    const { api, events } = setup();
    expect(api.events.list({ groups: ['death'] }).map((r) => r.i)).toEqual([1]);
    expect(api.events.list({ max: 2 }).length).toBe(2);
    expect((await errOf(() => api.events.list({ groups: ['xx' as never] }))).code).toBe('bad_arg');
    await api.events.seek(1);
    expect(events.seek).toHaveBeenLastCalledWith(1, { index: true });
    await api.events.seek({ t: 2.5 });
    expect(events.seek).toHaveBeenLastCalledWith(2.5);
    expect((await errOf(() => api.events.seek(3))).code).toBe('not_found');
    expect((await errOf(() => api.events.seek(1.5))).code).toBe('not_found');
    expect((await errOf(() => api.events.seek({ t: -1 }))).code).toBe('bad_arg');
    events.busy = true;
    expect((await errOf(() => api.events.seek(0))).code).toBe('busy');
    events.source = null;
    expect((await errOf(() => api.events.seek(0))).code).toBe('unavailable');
  });

  it('read.clips / run.clipTour: danh mục theo model, phát lần lượt qua pick (Thư viện), model / clip sai và thiếu Soi báo rõ', async () => {
    const { api, select } = setup();
    const lt = api.read.clips('lt');
    expect(lt).toMatchObject({ model: 'lt', owner: 'tuyet_thuc', live: false });
    expect(lt.clips.map((c) => c.name)).toContain('base_guard');
    expect(api.read.clips().model).toBe('m');
    expect((await errOf(() => api.read.clips('x' as never))).code).toBe('bad_arg');
    const steps = await api.run.clipTour('lt', { names: ['base_guard', 'base_run'] });
    expect(steps.map((x) => x.name)).toEqual(['base_guard', 'base_run']);
    expect(select).toHaveBeenLastCalledWith('clip', 'base_run', 'tuyet_thuc');
    expect((await errOf(() => api.run.clipTour('lt', { names: ['khong_co'] }))).code).toBe('not_found');
    expect((await errOf(() => setup({ viewer: null }).api.run.clipTour('lt'))).code).toBe('unavailable');
  });
});
