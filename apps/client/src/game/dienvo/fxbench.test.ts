import { describe, expect, it, vi } from 'vitest';

// fxbench kéo theo mô-đun đọc localStorage lúc nạp (âm thanh, cài đặt): môi trường node không có, cấp kho nhớ tạm trước mọi import
vi.hoisted(() => {
  if (typeof globalThis.localStorage !== 'undefined') return;
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
});

import { FX_TIMELINE } from '@dtl/content';
import { DV_FX_COUNTS, benchTargets, fxCatalog, fxPlan, playedTimeline, rowStatus, runMarkdown, runVerdict, type FxRunRow } from './fxbench';
import { buildLibrary } from './library';
import { fxEditSample } from './fxEditCheck';
import { FOLLOW_MAX, skillFrame, soiPlan } from './viewer';

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

describe('benchTargets', () => {
  const o = { x: 2, z: -1, yaw: 0 };

  it('hàng ngang: đúng số, cách người ra chiêu `dist` theo hướng nhìn, đối xứng, cách nhau 1,6 m', () => {
    const p = benchTargets(3, 'row', 5, o);
    expect(p).toHaveLength(3);
    for (const q of p) expect(near(q.z, o.z + 5)).toBe(true);
    expect(near(p[0]!.x + p[2]!.x, 2 * o.x)).toBe(true);
    expect(near(Math.abs(p[1]!.x - p[0]!.x), 1.6)).toBe(true);
  });

  it('vòng cung: mọi bia cách người ra chiêu đúng `dist`', () => {
    for (const q of benchTargets(5, 'arc', 6, o)) expect(near(Math.hypot(q.x - o.x, q.z - o.z), 6)).toBe(true);
  });

  it('30 bia: 3 hàng 10, hàng sau lùi 1,6 m; hướng nhìn xoay theo yaw', () => {
    const p = benchTargets(30, 'row', 4, o);
    expect(p).toHaveLength(30);
    expect(new Set(p.map((q) => q.z.toFixed(3))).size).toBe(3);
    expect(near(Math.max(...p.map((q) => q.z)), o.z + 4 + 2 * 1.6)).toBe(true);
    const r = benchTargets(1, 'row', 3, { x: 0, z: 0, yaw: Math.PI / 2 });
    expect(near(r[0]!.x, 3) && near(r[0]!.z, 0)).toBe(true);
  });

  it('số bia của thanh sân là 1/3/5/30', () => {
    expect([...DV_FX_COUNTS]).toEqual([1, 3, 5, 30]);
  });
});

describe('playedTimeline / fxPlan', () => {
  it('ưu tiên `__kiem` như SkillFx; chiêu không có timeline → undefined', () => {
    const kiem = [...FX_TIMELINE.keys()].find((k) => k.endsWith('__kiem'))!;
    const skill = kiem.slice(0, -'__kiem'.length);
    expect(playedTimeline(skill)).toBe(kiem);
    expect(playedTimeline('khong_co_chieu_nay')).toBeUndefined();
  });

  it('`__kiem` phát bằng startAt (mốc 0), có hàng sự kiện, độ dài ≥ đuôi kịch bản Kiếm tu', () => {
    const kiem = [...FX_TIMELINE.keys()].find((k) => k.endsWith('__kiem'))!;
    const p = fxPlan(kiem)!;
    expect(p.start).toBe(false);
    expect(p.hitAt).toEqual([0]);
    expect(p.rows.length).toBeGreaterThan(0);
    expect(p.dur).toBeGreaterThanOrEqual(2.6);
    for (let i = 1; i < p.rows.length; i++) expect(p.rows[i]!.t0).toBeGreaterThanOrEqual(p.rows[i - 1]!.t0);
  });

  it('timeline lạ → null; bậc thấp không thêm sự kiện', () => {
    expect(fxPlan('khong_co')).toBeNull();
    const id = [...FX_TIMELINE.keys()][0]!;
    expect(fxPlan(id, 0)!.rows.length).toBeLessThanOrEqual(fxPlan(id, 2)!.rows.length);
  });
});

describe('fxCatalog', () => {
  const lib = buildLibrary();

  it('đủ mọi timeline của chiêu trong Thư viện (không liệt kê tay), một bộ chiêu Kiếm tu (Lâm Thồn dùng chung, 08/12)', () => {
    const all = fxCatalog(lib);
    const want = lib.skill.flatMap((g) => g.items.flatMap((it) => it.fx ?? []));
    expect(all.map((x) => x.id)).toEqual(want);
    expect(new Set(all.map((x) => x.owner))).toEqual(new Set(['kiem_tu']));
    for (const x of all) expect(FX_TIMELINE.has(x.id)).toBe(true);
  });

  it('bản rút gọn: mỗi hướng tu một timeline (bản game phát)', () => {
    const q = fxCatalog(lib, true);
    expect(q.length).toBe(lib.skill.filter((g) => g.items.some((it) => it.fx?.length)).length);
    for (const x of q) expect(x.id).toBe(playedTimeline(x.skill) ?? x.id);
  });

  it('mẫu của bước Sự kiện FX có trong danh mục đủ mà Kiểm/shots dùng (bản rút gọn chỉ có `__kiem` không có sự kiện mesh)', () => {
    const s = fxEditSample(fxCatalog(lib));
    expect(s).not.toBeNull();
    expect((FX_TIMELINE.get(s!.id)!.events[s!.idx] as { type: string }).type).toBe('mesh');
  });
});

describe('runVerdict / runMarkdown', () => {
  const row = (p: Partial<FxRunRow>): FxRunRow => ({
    id: 'a',
    skill: 's',
    owner: 'kiem_tu',
    played: true,
    errors: [],
    draw: 40,
    mesh: 3,
    particles: 10,
    kiem: 0,
    warmMs: 120,
    l235: 1.2,
    l250: 0.1,
    b235: 0,
    b250: 0,
    at: 0.36,
    busy: 12,
    jobs: 20,
    drops: 0,
    tris: 90_000,
    draw0: 30,
    samples: 40,
    thumb: '',
    flags: [],
    ...p,
  });

  it('đạt khi mọi dòng phát được và 0 lỗi; bảng rỗng không đạt', () => {
    expect(runVerdict([row({}), row({ id: 'b' })]).ok).toBe(true);
    expect(runVerdict([row({}), row({ played: false })])).toMatchObject({ ok: false, played: 1, total: 2 });
    expect(runVerdict([row({ errors: ['x', 'y'] })])).toMatchObject({ ok: false, errors: 2 });
    expect(runVerdict([]).ok).toBe(false);
  });

  it('DV2-3c: đếm dòng đo được, cờ nặng / chỉ cảnh báo; cờ không làm hỏng `ok`', () => {
    const v = runVerdict([row({}), row({ id: 'b', flags: ['glare'] }), row({ id: 'c', flags: ['hot'] }), row({ id: 'd', samples: 0, flags: ['noread'] })]);
    expect(v).toMatchObject({ ok: true, measured: 3, flagged: 2, warned: 1 });
    expect(rowStatus(row({}))).toBe('ok');
    expect(rowStatus(row({ flags: ['hot'] }))).toBe('warn');
    expect(rowStatus(row({ flags: ['drop'] }))).toBe('fail');
    expect(rowStatus(row({ played: false }))).toBe('fail');
  });

  it('markdown: tiêu đề + một dòng mỗi timeline; cột chói/pool/draw/cờ; cột ảnh khi có đường ảnh', () => {
    const md = runMarkdown([row({}), row({ id: 'b', played: false, flags: ['glare', 'drop'], drops: 3 })]).split('\n');
    expect(md).toHaveLength(4);
    expect(md[2]).toContain('| a |');
    expect(md[2]).toContain('1,20 %');
    expect(md[2]).toContain('30→40');
    expect(md[3]).toContain('chói, bỏ ô');
    expect(md[3]).toContain('12/20/3');
    expect(md[0]).not.toContain('ảnh');
    const withImg = runMarkdown([row({})], (r) => `thumb/${r.id}.jpg`).split('\n');
    expect(withImg[0]).toContain('ảnh chói nhất');
    expect(withImg[2]).toContain('![](thumb/a.jpg)');
  });
});

describe('soiPlan Phát FX', () => {
  it('chiêu ở chế độ Phát FX: chỉ người ra chiêu đứng yên (không quái mô phỏng)', async () => {
    const skill = lib0();
    const fx = await soiPlan({ kind: 'skill', id: skill.id, owner: skill.owner }, { dummies: 3, loop: true, fx: true });
    const sim = await soiPlan({ kind: 'skill', id: skill.id, owner: skill.owner }, { dummies: 3, loop: true });
    expect(sim.casts.length).toBeGreaterThan(0);
    expect(fx.casts).toEqual([]);
    expect(fx.rows).toEqual([]);
    const ev = fx.run.result.events;
    expect(ev.some((e) => e.e === 'cast' || e.e === 'hit')).toBe(false);
    expect(ev.filter((e) => e.e === 'spawn').every((e) => e.a === 0)).toBe(true);
  });
});

function lib0(): { id: string; owner: string } {
  const it = buildLibrary().skill.flatMap((g) => g.items).find((x) => x.fx?.length)!;
  return { id: it.id, owner: it.owner ?? 'kiem_tu' };
}

describe('skillFrame (camera Soi bám mục tiêu thật)', () => {
  const me = { x: 0, z: 0 };
  const face = { x: 0, z: 1 };

  it('mục tiêu bị đẩy lùi: khung giãn theo vị trí thật, điểm giữa dời theo', () => {
    const home = skillFrame(me, [{ x: 0, z: 4 }], face);
    const pushed = skillFrame(me, [{ x: 0, z: 14 }], face);
    expect(home.span).toBeCloseTo(4);
    expect(pushed.span).toBeCloseTo(14);
    expect(pushed.mid.z).toBeCloseTo(7);
  });

  it('có trần khoảng cách; mục tiêu lệch ngang cũng nằm trong bề rộng', () => {
    expect(skillFrame(me, [{ x: 0, z: 60 }], face).span).toBeCloseTo(FOLLOW_MAX);
    expect(skillFrame(me, [{ x: 6, z: 2 }], face).span).toBeCloseTo(12);
  });
});
