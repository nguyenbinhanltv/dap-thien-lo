import { describe, expect, it } from 'vitest';
import { BATCH_GROUPS, CHECK_KEY, GROUP_STEPS, LIB_CHECK_MODULES, SOI_STEPS, batchOut, checkSteps, groupStates, loadRun, parseWarn, resultStatus, runCheck, saveRun, stepLabel, stepName, summarize, verdict, warnList, type CheckDeps, type CheckSample } from './check';
import { DV_ARENAS, type DvArena } from './scene';
import { DV_SECTIONS } from './modules';
import { STEP_SEC } from './transport';

const OK: CheckSample = { errors: [], drawCalls: 40, triangles: 9000, sceneError: '', arenaOk: true, panelOk: true };

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

describe('Kiểm toàn bộ: trình tự', () => {
  it('mọi đấu trường phát lại, mọi mục, rồi Chơi tay và mục của nó', () => {
    const names = checkSteps().map(stepName);
    for (const a of DV_ARENAS) expect(names).toContain(`arena:${a}`);
    for (const t of DV_SECTIONS) expect(names).toContain(`sec:${t}`);
    for (const m of LIB_CHECK_MODULES) expect(names).toContain(`lib:${m}`);
    // Thư viện kiểm ở sân khấu phát lại, trước Chơi tay
    expect(names.indexOf('lib:item')).toBeLessThan(names.indexOf('arena:action'));
    // Thanh tra (DV2-1b) sau Thư viện, trước Chơi tay
    expect(names.indexOf('insp')).toBeGreaterThan(names.indexOf('lib:item'));
    expect(names.indexOf('insp')).toBeLessThan(names.indexOf('arena:action'));
    // Bộ chỉnh A/B (DV2-1c) ngay sau Thanh tra, trước Chơi tay
    expect(names.indexOf('ab')).toBe(names.indexOf('insp') + 1);
    expect(names.indexOf('fx')).toBe(names.indexOf('ab') + 1);
    // Sự kiện FX (DV2-3b) ngay sau Phát FX
    expect(names.indexOf('fxedit')).toBe(names.indexOf('fx') + 1);
    expect(names.indexOf('ab')).toBeLessThan(names.indexOf('arena:action'));
    // Chơi tay đi sau mọi đấu trường phát lại (chỉ một lần tải lại trang)
    const iAct = names.indexOf('arena:action');
    expect(names.slice(0, iAct).every((n) => n !== 'arena:action')).toBe(true);
    // Phòng di chuyển (DV2-2c) ngay sau Chơi tay (cần ActionSim cục bộ), rồi các mục riêng của Chơi tay
    expect(names[iAct + 1]).toBe('loco');
    expect(names.slice(iAct + 2).every((n) => n.startsWith('sec:'))).toBe(true);
    expect(names.slice(iAct + 2)).toContain('sec:play');
  });
  it('Soi mỗi loại đối tượng rồi Thanh thời gian đi đầu (trước mọi đấu trường)', () => {
    const names = checkSteps().map(stepName);
    expect(names.slice(0, SOI_STEPS.length + 1)).toEqual([...SOI_STEPS.map((k) => `soi:${k}`), 'time']);
    for (const k of ['char', 'clip', 'skill', 'monster', 'boss', 'item']) expect(names).toContain(`soi:${k}`);
  });
});

describe('Kiểm toàn bộ: phán', () => {
  it('bước sạch thì qua', () => {
    expect(verdict({ kind: 'arena', arena: 'dummy' }, OK)).toMatchObject({ step: 'arena:dummy', ok: true, why: [] });
  });
  it('lỗi console, khung trống, lỗi dựng trận, sai đấu trường, mục không hiện', () => {
    const r = verdict({ kind: 'arena', arena: 'boss' }, { errors: ['x'], drawCalls: 0, triangles: 10, sceneError: 'dienvo.err.boss', arenaOk: false, panelOk: false });
    expect(r.ok).toBe(false);
    expect(r.why).toEqual(['errors', 'blank', 'scene', 'arena', 'panel']);
    expect(verdict({ kind: 'sec', sec: 'hud' }, { ...OK, triangles: 0 }).why).toEqual(['blank']);
  });
  it('Soi sai/lỗi dựng và Bước không cộng đúng một khung', () => {
    expect(verdict({ kind: 'soi', sel: 'skill' }, { ...OK, soiOk: false }).why).toEqual(['soi']);
    expect(verdict({ kind: 'time' }, { ...OK, timeOk: false })).toMatchObject({ step: 'time', ok: false, why: ['time'] });
    expect(verdict({ kind: 'time' }, { ...OK, timeOk: true }).ok).toBe(true);
  });
  it('tóm tắt đếm bước qua/hỏng và tổng lỗi', () => {
    const rs = [verdict({ kind: 'sec', sec: 'fx' }, OK), verdict({ kind: 'sec', sec: 'ui' }, { ...OK, errors: ['a', 'b'] })];
    const s = summarize(rs);
    expect(s).toMatchObject({ total: 2, passed: 1, errors: 2 });
    expect(s.failed.map((f) => f.step)).toEqual(['sec:ui']);
  });
});

describe('Kiểm toàn bộ: tiến độ qua lần tải lại', () => {
  it('lưu/đọc/xóa; dữ liệu hỏng = null; kho ném lỗi không vỡ', () => {
    const s = mem();
    expect(loadRun(s)).toBeNull();
    saveRun({ next: 3, results: [] }, s);
    expect(loadRun(s)).toEqual({ next: 3, results: [] });
    s.setItem(CHECK_KEY, '{bad');
    expect(loadRun(s)).toBeNull();
    saveRun(null, s);
    expect(s.m.has(CHECK_KEY)).toBe(false);
    const boom = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(loadRun(boom)).toBeNull();
    expect(() => saveRun({ next: 0, results: [] }, boom)).not.toThrow();
    expect(loadRun(null)).toBeNull();
  });
});

describe('Kiểm toàn bộ: bộ chạy', () => {
  const deps = (action: boolean, log: string[], errs: string[][] = [], clockStep = STEP_SEC, inspOk = true, abOk = true, monOk = true): CheckDeps => {
    let arena: DvArena = action ? 'action' : 'dummy';
    let soi = false;
    return {
      soi: async (k) => {
        log.push(`soi:${k}`);
        soi = true;
      },
      soiOk: () => soi,
      stepClock: async () => clockStep,
      inSoi: () => soi,
      actionMode: action,
      setArena: async (a) => {
        log.push(`set:${a}`);
        arena = a;
        soi = false;
      },
      setSec: (t) => void log.push(`sec:${t}`),
      running: () => ({ arena, error: '' }),
      panelShown: () => true,
      pickLib: async (m) => void log.push(`lib:${m}`),
      libShown: () => true,
      inspect: async () => {
        log.push('insp');
        return inspOk;
      },
      ab: async () => {
        log.push('ab');
        return abOk;
      },
      anim: async () => {
        log.push('anim');
        return true;
      },
      layers: async () => {
        log.push('layers');
        return true;
      },
      mon: async () => {
        log.push('mon');
        return monOk;
      },
      meters: () => ({ drawCalls: 10, triangles: 100 }),
      takeErrors: () => errs.shift() ?? [],
      warmAction: () => void log.push('warm'),
      wait: async () => {},
    };
  };
  const iAct = checkSteps().findIndex((s) => s.kind === 'arena' && s.arena === 'action');

  it('ở sân khấu phát lại: chạy tới Chơi tay, lưu tiến độ rồi dừng để tải lại', async () => {
    const s = mem();
    const log: string[] = [];
    const out = await runCheck(deps(false, log), { next: 0, results: [] }, undefined, s);
    expect(out).toBeNull();
    expect(log.at(-1)).toBe('set:action');
    const saved = loadRun(s)!;
    expect(saved.next).toBe(iAct);
    expect(saved.results.length).toBe(iAct);
    expect(saved.results.every((r) => r.ok)).toBe(true);
    // Soi đi trước; đấu trường đầu dựng lại (rời Soi) đúng một lần
    expect(log.slice(0, SOI_STEPS.length)).toEqual(SOI_STEPS.map((k) => `soi:${k}`));
    expect(log.filter((l) => l === 'set:dummy')).toHaveLength(1);
    expect(log).toContain('lib:skill');
    // clip ba model (DV2-2a) chạy ngay sau Soi, trước các đấu trường
    expect(log[SOI_STEPS.length]).toBe('anim');
    // lớp xử lý sau mixer (DV2-2b) ngay sau clip
    expect(log[SOI_STEPS.length + 1]).toBe('layers');
    // mô-đun Quái (DV2-4a) ngay sau lớp xử lý
    expect(log[SOI_STEPS.length + 2]).toBe('mon');
    expect(log.indexOf('insp')).toBeGreaterThan(log.indexOf('lib:item'));
  });

  it('bước Thanh tra hỏng (núm không về gốc / bộ đo không có số) thì báo "panel"', async () => {
    const s = mem();
    await runCheck(deps(false, [], [], STEP_SEC, false), { next: 0, results: [] }, undefined, s);
    const r = loadRun(s)!.results.find((x) => x.step === 'insp')!;
    expect(r.ok).toBe(false);
    expect(r.why).toEqual(['panel']);
  });

  it('bước Bộ chỉnh hỏng (A/B không đúng giá trị / xuất không khứ hồi) thì báo "panel"', async () => {
    const s = mem();
    const log: string[] = [];
    await runCheck(deps(false, log, [], STEP_SEC, true, false), { next: 0, results: [] }, undefined, s);
    expect(log.indexOf('ab')).toBe(log.indexOf('insp') + 1);
    const r = loadRun(s)!.results.find((x) => x.step === 'ab')!;
    expect(r.ok).toBe(false);
    expect(r.why).toEqual(['panel']);
  });

  it('bước Quái hỏng (mẫu không tải/đo được hoặc có lỗi console) thì báo "panel"; từ Chơi tay thì tải lại vào Soi quái', async () => {
    const s = mem();
    await runCheck(deps(false, [], [], STEP_SEC, true, true, false), { next: 0, results: [] }, undefined, s);
    const r = loadRun(s)!.results.find((x) => x.step === 'mon')!;
    expect(r.ok).toBe(false);
    expect(r.why).toEqual(['panel']);
    expect(stepLabel('mon')).toContain('Quái');
    const iMon = checkSteps().findIndex((x) => x.kind === 'mon');
    const log: string[] = [];
    const s2 = mem();
    expect(await runCheck(deps(true, log), { next: iMon, results: [] }, undefined, s2)).toBeNull();
    expect(log).toEqual(['soi:monster']);
    expect(loadRun(s2)).toEqual({ next: iMon, results: [] });
  });

  it('bước Phát FX: chạy sau Bộ chỉnh; Chạy hết rút gọn hỏng thì báo "panel"', async () => {
    const s = mem();
    const log: string[] = [];
    const d = deps(false, log);
    d.fx = async () => {
      log.push('fx');
      return false;
    };
    await runCheck(d, { next: 0, results: [] }, undefined, s);
    expect(log.indexOf('fx')).toBe(log.indexOf('ab') + 1);
    const r = loadRun(s)!.results.find((x) => x.step === 'fx')!;
    expect(r.ok).toBe(false);
    expect(r.why).toEqual(['panel']);
  });

  it('bước Sự kiện FX: chạy sau Phát FX; sửa/hoàn tác/lưu thử hỏng thì báo "panel", thiếu thì qua', async () => {
    const s = mem();
    const log: string[] = [];
    const d = deps(false, log);
    d.fx = async () => {
      log.push('fx');
      return true;
    };
    d.fxedit = async () => {
      log.push('fxedit');
      return false;
    };
    await runCheck(d, { next: 0, results: [] }, undefined, s);
    expect(log.indexOf('fxedit')).toBe(log.indexOf('fx') + 1);
    const r = loadRun(s)!.results.find((x) => x.step === 'fxedit')!;
    expect(r.ok).toBe(false);
    expect(r.why).toEqual(['panel']);
    const s2 = mem();
    await runCheck(deps(false, []), { next: 0, results: [] }, undefined, s2);
    expect(loadRun(s2)!.results.find((x) => x.step === 'fxedit')!.ok).toBe(true);
  });

  it('từ Chơi tay: bước Soi lưu tiến độ rồi dừng để tải lại sang sân khấu phát lại', async () => {
    const s = mem();
    const log: string[] = [];
    const out = await runCheck(deps(true, log), { next: 0, results: [] }, undefined, s);
    expect(out).toBeNull();
    expect(log).toEqual(['soi:char']);
    expect(loadRun(s)).toEqual({ next: 0, results: [] });
  });

  it('Bước cộng sai độ dài khung thì bước Thanh thời gian hỏng', async () => {
    const s = mem();
    const iTime = checkSteps().findIndex((x) => x.kind === 'time');
    await runCheck(deps(false, [], [], 2 * STEP_SEC), { next: iTime, results: [] }, undefined, s);
    expect(loadRun(s)!.results[0]).toMatchObject({ step: 'time', ok: false, why: ['time'] });
  });

  it('sau khi tải lại vào Chơi tay: chạy tiếp tới hết, xóa tiến độ, trả đủ kết quả', async () => {
    const s = mem();
    const log: string[] = [];
    const steps: number[] = [];
    const out = await runCheck(deps(true, log), { next: iAct, results: [] }, (r) => steps.push(r.next), s);
    expect(out!.length).toBe(checkSteps().length - iAct);
    expect(out![0]!.step).toBe('arena:action');
    expect(log).toContain('warm');
    expect(steps.at(-1)).toBe(checkSteps().length);
    expect(s.m.has(CHECK_KEY)).toBe(false);
  });

  it('lỗi console gom ở bước nào thì ghi vào bước đó', async () => {
    const s = mem();
    // lần gọi đầu (xóa lỗi cũ trước khi chạy) + bước 1 sạch + bước 2 có lỗi
    const out = await runCheck(deps(true, [], [['cũ'], [], ['boom']]), { next: iAct, results: [] }, undefined, s);
    expect(out![0]!.ok).toBe(true);
    expect(out![1]!.why).toEqual(['errors']);
  });

  it('bước Vật phẩm (DV2-6a) chạy sau Sự kiện FX, trước Chơi tay; thiếu thì qua', async () => {
    const names = checkSteps().map(stepName);
    expect(names.indexOf('item')).toBe(names.indexOf('fxedit') + 1);
    expect(names.indexOf('item')).toBeLessThan(names.indexOf('arena:action'));
    const s = mem();
    await runCheck(deps(false, []), { next: 0, results: [] }, undefined, s);
    expect(loadRun(s)!.results.find((x) => x.step === 'item')!.ok).toBe(true);
  });

  it('bản đủ: cờ `full` của lượt tới mọi bước hàng loạt, giữ qua lần tải lại; cảnh báo vào kết quả', async () => {
    const s = mem();
    const got: Record<string, boolean> = {};
    const d = deps(false, []);
    d.fx = async (full) => {
      got.fx = full;
      return { ok: true, warn: ['glare:2'] };
    };
    d.mon = async (full) => {
      got.mon = full;
      return { ok: true, warn: ['skew:1', 'over:3'] };
    };
    d.anim = async (full) => ((got.anim = full), true);
    d.item = async (full) => ((got.item = full), true);
    expect(await runCheck(d, { next: 0, results: [], full: true }, undefined, s)).toBeNull();
    expect(got).toEqual({ anim: true, mon: true, fx: true, item: true });
    const saved = loadRun(s)!;
    expect(saved.full).toBe(true);
    expect(saved.results.find((x) => x.step === 'fx')!.warn).toEqual(['glare:2']);
    // sau khi tải lại vào Chơi tay: phòng di chuyển nhận bản đủ
    const d2 = deps(true, []);
    d2.loco = async (full) => ((got.loco = full), { ok: true, warn: ['gait:1'] });
    const out = (await runCheck(d2, saved, undefined, s))!;
    expect(got.loco).toBe(true);
    const sum = summarize(out, { full: true });
    expect(sum.full).toBe(true);
    expect(sum.warned).toBe(3);
    expect(sum.groups.find((g) => g.group === 'skill')).toEqual({ group: 'skill', status: 'warn', warn: ['glare:2'] });
    expect(sum.groups.find((g) => g.group === 'mon')!.warn).toEqual(['skew:1', 'over:3']);
    expect(sum.groups.find((g) => g.group === 'loco')!.status).toBe('warn');
    expect(sum.groups.find((g) => g.group === 'item')!.status).toBe('pass');
  });

  it('chỉ hàng loạt: đúng các bước của nhóm + Chơi tay để vào sân có ActionSim', async () => {
    const names = checkSteps('batch').map(stepName);
    expect(names).toEqual(['item', 'anim', 'layers', 'mon', 'fx', 'fxedit', 'arena:action', 'loco']);
    for (const g of BATCH_GROUPS) for (const st of GROUP_STEPS[g]) expect(names).toContain(st);
    const s = mem();
    const log: string[] = [];
    expect(await runCheck(deps(false, log), { next: 0, results: [], scope: 'batch' }, undefined, s)).toBeNull();
    expect(log).toEqual(['anim', 'layers', 'mon', 'set:action']);
    expect(loadRun(s)!.next).toBe(names.indexOf('arena:action'));
    expect(loadRun(s)!.scope).toBe('batch');
  });
});

describe('Kiểm toàn bộ: nhóm hàng loạt + cảnh báo (DV2-6a)', () => {
  it('mã cảnh báo', () => {
    expect(parseWarn('glare:2')).toEqual({ code: 'glare', n: 2 });
    expect(parseWarn('over')).toEqual({ code: 'over', n: 1 });
    expect(parseWarn('nope:1')).toBeNull();
    expect(warnList({ hot: 1, glare: 2, skew: 0 })).toEqual(['glare:2', 'hot:1']);
    expect(batchOut(true)).toEqual({ ok: true, warn: [] });
    expect(batchOut({ ok: false, warn: ['x'] })).toEqual({ ok: false, warn: ['x'] });
  });
  it('trạng thái bước và nhóm: hỏng > cảnh báo > đạt; nhóm chưa chạy = none; cảnh báo cộng dồn theo mã', () => {
    const a = verdict({ kind: 'anim' }, OK);
    const l = verdict({ kind: 'layers' }, OK, ['gait:1']);
    const fx = verdict({ kind: 'fx' }, OK, ['glare:1']);
    const fe = verdict({ kind: 'fxedit' }, OK, ['glare:2', 'hot:1']);
    const mon = verdict({ kind: 'mon' }, { ...OK, panelOk: false }, ['skew:1']);
    expect([a, l, mon].map(resultStatus)).toEqual(['pass', 'warn', 'fail']);
    expect(verdict({ kind: 'fx' }, OK, []).warn).toBeUndefined();
    const g = Object.fromEntries(groupStates([a, l, fx, fe, mon]).map((x) => [x.group, x]));
    expect(g.clip!.status).toBe('warn');
    expect(g.skill!.warn).toEqual(['glare:3', 'hot:1']);
    expect(g.mon!.status).toBe('fail');
    expect(g.loco!.status).toBe('none');
    expect(g.item!.steps).toEqual([]);
  });
});
