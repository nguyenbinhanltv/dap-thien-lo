import { describe, expect, it } from 'vitest';
import { compareBaseline, idleMark, locoMark, monSkew, parseBaseline, regressMarkdown, REGRESS_TOL, relTol, type DvBaseline } from './dvBaseline';

const base = (): DvBaseline => ({
  v: 1,
  renderer: 'webgpu',
  at: '2026-12-05T00:00:00.000Z',
  commit: 'abc1234',
  note: '',
  full: false,
  skills: {
    a: { l235: 3, l250: 0.4, draw: 60, draw0: 40, busy: 2, jobs: 1, drops: 0 },
    b: { l235: 1, l250: 0.1, draw: 50, draw0: 40, busy: 0, jobs: 0, drops: 0 },
  },
  c80: { l250: 0.44, l235: 5.5 },
  mons: { 'monster:m1': { skew: 30, flags: [] }, 'boss:b1': { skew: 150, flags: ['skew'] } },
  monOver: { horde: ['boss:b1'], action: [] },
  loco: { straight: { slip: 0.05, lean: 4, chest: NaN }, castAim: { slip: 0.06, lean: 5, chest: 8 } },
  idle: { frames: 1200, drawP95: 79, drawMax: 109, cpuAvg: 3, cpuP95: 5 },
});

describe('compareBaseline', () => {
  it('cùng mốc: không có dòng nào', () => {
    const r = compareBaseline(base(), base());
    expect(r.rows).toEqual([]);
    expect(r.regress).toBe(0);
  });

  it('dao động trong ngưỡng không phải lùi', () => {
    const c = base();
    c.skills.a!.l250 += REGRESS_TOL.l250 - 0.01;
    c.skills.a!.l235 += REGRESS_TOL.l235 - 0.1;
    c.skills.a!.draw += REGRESS_TOL.draw;
    c.idle!.cpuP95 += REGRESS_TOL.idleCpuMs - 0.1;
    c.loco.castAim!.lean += REGRESS_TOL.leanDeg - 0.1;
    expect(compareBaseline(base(), c).regress).toBe(0);
  });

  it('đánh dấu lùi từng nhóm quá ngưỡng', () => {
    const c = base();
    c.skills.a!.l250 = 0.9;
    c.skills.b!.draw = 70;
    c.skills.b!.drops = 2;
    c.c80 = { l250: 0.7, l235: 5.6 };
    c.mons['monster:m1'] = { skew: 60, flags: ['size'] };
    c.monOver.action = ['monster:m1'];
    c.loco.straight!.slip = 0.1;
    c.loco.castAim!.chest = 12;
    c.idle!.drawP95 = 95;
    c.idle!.cpuP95 = 8;
    const r = compareBaseline(base(), c);
    const lines = r.rows.filter((x) => x.kind === 'regress').map((x) => `${x.group}:${x.key}:${x.metric}`);
    expect(lines).toEqual([
      'skill:a:chói ≥250 %',
      'skill:b:draw đỉnh',
      'skill:b:pool bỏ ô',
      'c80::chói ≥250 %',
      'mon:monster:m1:lệch khung trúng ms',
      'mon:monster:m1:cờ size',
      'mon:monster:m1:tràn khung action',
      'loco:castAim:ngực − mục tiêu °',
      'loco:straight:trôi chân',
      'idle::draw p95',
      'idle::CPU p95 ms',
    ]);
    const d = r.rows.find((x) => x.group === 'skill' && x.key === 'a')!;
    expect(d.delta).toBe(0.5);
    expect(d.base).toBe(0.4);
    expect(d.cur).toBe(0.9);
  });

  it('tốt lên, mục mới, mục mất không tính là lùi', () => {
    const c = base();
    c.skills.a!.draw = 50;
    delete (c.skills as Record<string, unknown>).b;
    c.skills.z = { l235: 9, l250: 9, draw: 999, draw0: 0, busy: 0, jobs: 0, drops: 9 };
    c.mons['boss:b1'] = { skew: 150, flags: [] };
    const r = compareBaseline(base(), c);
    expect(r.regress).toBe(0);
    expect(r.better).toBe(2);
    expect(r.added).toBe(1);
    expect(r.gone).toBe(1);
  });

  it('NaN/null không so (kịch bản không có khung chém, quái không đo được lệch)', () => {
    const c = base();
    c.loco.straight!.chest = 50;
    c.mons['monster:m1']!.skew = null;
    expect(compareBaseline(base(), c).rows).toEqual([]);
  });

  it('ghi chú khi khác renderer / bản ngắn-đủ', () => {
    const c = base();
    c.renderer = 'webgl2';
    c.full = true;
    expect(compareBaseline(base(), c).notes).toHaveLength(2);
  });

  it('ngưỡng tùy chọn', () => {
    const c = base();
    c.skills.a!.draw += 3;
    expect(compareBaseline(base(), c, { ...REGRESS_TOL, draw: 2 }).regress).toBe(1);
  });

  it('ngưỡng chói có phần tỉ lệ: chiêu chói nhiều dao động lớn không thành lùi, chiêu sạch vẫn bắt được', () => {
    expect(relTol(2, 0.2, 80)).toBe(18);
    expect(relTol(0.3, 0.4, null)).toBe(0.3);
    const b = base();
    b.skills.a = { ...b.skills.a!, l235: 77, l250: 19.9 };
    const c = base();
    c.skills.a = { ...c.skills.a!, l235: 86.3, l250: 26.5 };
    // dao động đo được giữa ba lượt liền (05/12): không lùi
    expect(compareBaseline(b, c).regress).toBe(0);
    c.skills.a!.l250 = 40;
    expect(compareBaseline(b, c).rows.find((x) => x.kind === 'regress')?.tol).toBe(8.26);
    // chiêu sạch (≥250 0,1 %): +0,5 điểm đã là lùi
    const d = base();
    d.skills.b!.l250 = 0.6;
    expect(compareBaseline(base(), d).regress).toBe(1);
  });
});

describe('regressMarkdown', () => {
  it('bảng có dòng lùi trước, có ngưỡng ghi rõ', () => {
    const c = base();
    c.skills.a!.l250 = 1;
    c.skills.b!.draw = 40;
    const md = regressMarkdown(compareBaseline(base(), c), { baseFile: 'x.json', base: base() });
    expect(md).toContain('**1 lùi**');
    expect(md).toContain('+0.3 điểm %');
    const body = md.split('\n').filter((l) => l.startsWith('| LÙI') || l.startsWith('| tốt lên'));
    expect(body[0]).toMatch(/^\| LÙI \| Chiêu \| a \| chói ≥250 % \| 0.4 \| 1 \| \+0.6 \| 0.46 \|$/);
    expect(body[1]).toMatch(/^\| tốt lên/);
  });

  it('không lệch thì ghi một dòng', () => {
    expect(regressMarkdown(compareBaseline(base(), base()), { baseFile: 'x.json', base: base() })).toContain('Không có dòng nào lệch quá ngưỡng.');
  });
});

describe('dựng mốc', () => {
  it('parseBaseline: đúng phiên bản thì đọc, hỏng/sai thì null', () => {
    expect(parseBaseline(JSON.stringify(base()))?.renderer).toBe('webgpu');
    expect(parseBaseline('{')).toBeNull();
    expect(parseBaseline(JSON.stringify({ ...base(), v: 2 }))).toBeNull();
  });

  it('locoMark lấy max R/L, max tới/lùi; thiếu thì NaN', () => {
    expect(locoMark({ slipR: 0.04, slipL: 0.07, leanFwd: 3, leanBack: 5, chestRun: 6 })).toEqual({ slip: 0.07, lean: 5, chest: 6 });
    const m = locoMark({ slipR: NaN, slipL: 0.02, leanFwd: 3, leanBack: NaN, chestRun: NaN });
    expect(m.slip).toBe(0.02);
    expect(m.lean).toBe(3);
    expect(m.chest).toBeNaN();
  });

  it('monSkew lấy |lệch| lớn nhất, không có thì null', () => {
    expect(monSkew({ basic: { skew: -40 }, special: { skew: 20 } })).toBe(40);
    expect(monSkew({ basic: { skew: null } })).toBeNull();
    expect(monSkew({})).toBeNull();
  });

  it('idleMark: p95 như shots idlestage', () => {
    const f = Array.from({ length: 100 }, (_, i) => [i / 10, 50 + i, 1000]);
    const m = idleMark(f);
    expect(m.frames).toBe(100);
    expect(m.drawP95).toBe(145);
    expect(m.drawMax).toBe(149);
    expect(m.cpuP95).toBe(9.5);
    expect(m.cpuAvg).toBe(4.95);
  });
});
