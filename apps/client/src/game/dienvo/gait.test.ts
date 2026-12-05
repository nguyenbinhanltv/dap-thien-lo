import { describe, expect, it } from 'vitest';
import { emptyGaitRead, type GaitRead } from '../character/animLayers';
import { GaitLog, bobStats, digest, leanStats, mergeSlip, mergeSummaries, pct, reachStats, seriesAt, stanceSlip, steadyMask, strikeRows, summarize, type GaitSeries } from './gait';

/** Dựng nhật ký tổng hợp: `f(i, g)` đặt số đọc khung i (đã có ok, chạy, gốc đi +z 0,1 m/khung = 6 m/s). */
function synth(n: number, f: (i: number, g: GaitRead) => void, o: { smov?: (i: number) => boolean; steps?: (i: number) => number } = {}): GaitLog {
  const log = new GaitLog(n + 4);
  const g = emptyGaitRead();
  for (let i = 0; i < n; i++) {
    g.ok = true;
    g.run = 1;
    g.walk = 0;
    g.root.x = 0;
    g.root.y = 0;
    g.root.z = i * 0.1;
    g.hips.x = 0;
    g.hips.y = 1;
    g.hips.z = g.root.z;
    g.head.x = 0;
    g.head.y = 1.6;
    g.head.z = g.root.z;
    g.pinR.locked = g.pinL.locked = false;
    g.pinR.w = g.pinL.w = 0;
    g.pinR.lift = g.pinL.lift = 0.2;
    g.pinR.fwd = g.pinL.fwd = 1;
    f(i, g);
    log.push(g, o.smov ? o.smov(i) : true, o.steps ? o.steps(i) : Math.floor(i / 2), 1000 / 60, (i * 1000) / 60);
  }
  return log;
}

describe('gait: trôi chân đứng (stance.mjs)', () => {
  it('chân ghim đứng yên → trôi 0, đứng 100 %; chân trôi nửa tốc độ thân → 0,5, đứng 0 %', () => {
    const log = synth(40, (i, g) => {
      // R: chân đứng theo clip (nhấc < 4,5 cm, cổ chân lùi), đứng yên tại z = 0
      g.pinR.lift = 0;
      g.pinR.fwd = -0.1;
      g.rf.z = 0;
      // L: cũng là chân đứng nhưng trôi theo thân một nửa
      g.pinL.lift = 0.01;
      g.pinL.fwd = 0;
      g.lf.z = i * 0.05;
    });
    const s = stanceSlip(log);
    // khung ổn định từ khung 14 (đã di chuyển 15 khung); cần cả i−1 và i+1 → i = 15..38
    expect(s.R.n).toBe(24);
    expect(s.R.slip).toBe(0);
    expect(s.R.planted).toBe(1);
    expect(s.L.slip).toBeCloseTo(0.5, 9);
    expect(s.L.planted).toBe(0);
    // gộp hai lần = cộng quãng (cùng tỉ lệ)
    expect(mergeSlip([s.L, s.L]).slip).toBeCloseTo(0.5, 9);
    expect(mergeSlip([s.R, s.L]).n).toBe(48);
  });

  it('khung chân nhấc / cổ chân tới / thân khựng (< 1 mm) / chưa đủ 15 khung di chuyển không tính', () => {
    const log = synth(
      40,
      (i, g) => {
        g.pinR.lift = i % 2 ? 0.1 : 0;
        g.pinR.fwd = -1;
        g.rf.z = i * 0.03;
        if (i >= 30) g.root.z = 3; // khựng hình: thân đứng
      },
      { smov: (i) => i >= 10 },
    );
    const m = steadyMask(log);
    expect(m[23]).toBe(0);
    expect(m[24]).toBe(1);
    const s = stanceSlip(log);
    // khung 25..28 (chẵn: 26, 28) và khung 29 đi tới 30 (z: 2,9 → 3) còn đi 0,1; từ 30 thân đứng
    expect(s.R.n).toBe(2);
    expect(s.R.slip).toBeCloseTo(0.3, 9);
  });
});

describe('gait: độ duỗi + hạ hông + nhún chậu (reach.mjs)', () => {
  it('đếm khung ghim duỗi hết tầm (≥ 0,999) và gần thẳng (≥ 0,985); hạ hông theo cm', () => {
    const log = synth(30, (i, g) => {
      g.pinR.locked = true;
      g.pinR.w = 1;
      g.reachR = 1;
      g.pinL.locked = true;
      g.pinL.w = i % 2 ? 0.004 : 1; // trọng số làm tròn 2 số = 0 → không phải chân ghim
      g.reachL = 0.99;
      g.drop = i % 3 === 0 ? 0.02 : 0;
    });
    const r = reachStats(log);
    // khung ổn định 14..29 = 16 khung; R ghim cả 16, L ghim ở khung chẵn (8)
    expect(r.loco).toBe(16);
    expect(r.pinned).toBe(24);
    expect(r.clamp).toBe(16);
    expect(r.straight).toBe(24);
    expect(r.drops.filter((d) => d > 0)).toEqual([2, 2, 2, 2, 2]);
    expect(r.dropOn).toBe(5);
  });

  it('nhún chậu: sóng sin biên độ 1 cm → sd ≈ 0,707 cm, đỉnh − đáy ≈ 2 cm, chỉ từ khung 30 di chuyển', () => {
    const log = synth(30 + 120, (i, g) => {
      g.hips.y = 1 + 0.01 * Math.sin((i * 2 * Math.PI) / 20);
    });
    const b = bobStats(log);
    expect(b.n).toBe(121);
    expect(b.sd).toBeCloseTo(0.707, 2);
    expect(b.p2p).toBeCloseTo(2, 1);
    expect(b.mean).toBeCloseTo(100, 1);
    // bước lớn nhất của sin(2π i/20) biên độ 10 mm ≈ 10·2π/20 ≈ 3,1 mm
    expect(b.stepP99).toBeGreaterThan(2.5);
    expect(b.stepP99).toBeLessThan(3.2);
  });
});

describe('gait: độ đổ thân + giật (lean.mjs)', () => {
  it('đầu trước chậu 0,1 m trên cao 0,5 m khi chạy tới → đổ ≈ 11,3°, ngăn tới; pop 0 khi đổ không đổi', () => {
    const log = synth(20, (_i, g) => {
      g.head.y = 1.5;
      g.head.z = g.root.z + 0.1;
      g.shoulder = 0;
    });
    const l = leanStats(log);
    expect(l.fwd.n).toBe(18);
    expect(l.fwd.mv[0]).toBeCloseTo((Math.atan2(0.1, 0.5) * 180) / Math.PI, 6);
    expect(l.strafe.n + l.back.n).toBe(0);
    expect(Math.max(...l.pops)).toBeCloseTo(0, 9);
  });

  it('chạy lùi (vai ngược hướng chạy) vào ngăn lùi; đổ nhảy 5° ở một khung → pop ≈ 5°', () => {
    const log = synth(20, (i, g) => {
      g.shoulder = Math.PI;
      const a = ((i === 10 ? 5 : 0) * Math.PI) / 180;
      g.head.y = 1 + 0.6 * Math.cos(a);
      g.head.x = 0.6 * Math.sin(a);
    });
    const l = leanStats(log);
    expect(l.back.n).toBe(18);
    expect(pct(l.pops, 1)).toBeCloseTo(5, 4);
  });

  it('thân đi < 1 m/s hoặc không phát clip chạy: không tính', () => {
    const slow = synth(20, (i, g) => {
      g.root.z = i * 0.01;
    });
    expect(leanStats(slow).fwd.n).toBe(0);
    const walk = synth(20, (_i, g) => {
      g.run = 0;
      g.walk = 1;
    });
    expect(leanStats(walk).fwd.n).toBe(0);
  });
});

describe('gait: ngực / lưỡi kiếm ở khung chém (cast60.mjs)', () => {
  it('khung chém = khung đầu có số bước ≥ bước ra chiêu + mốc trúng × 30; đo |ngực − ngắm|, lưỡi kiếm chỉ khi phần ngang > 0,3', () => {
    // mỗi khung một bước mô phỏng; mốc trúng 0,2 s = 6 bước → khung 5 + 6 = 11
    const log = synth(
      30,
      (i, g) => {
        g.chest = i === 11 ? (10 * Math.PI) / 180 : 0;
        g.blade = (-20 * Math.PI) / 180;
        g.bladeH = i === 11 ? 0.9 : 0.1;
      },
      { steps: (i) => i },
    );
    log.casts.push({ frame: 5, skill: 's', aim: 0, step: 5 });
    log.casts.push({ frame: 28, skill: 's', aim: 0, step: 28 }); // khung chém ngoài nhật ký: bỏ
    log.casts.push({ frame: 2, skill: 'lạ', aim: 0, step: 2 }); // chiêu không có mốc trúng: bỏ
    const rows = strikeRows(log, (id) => (id === 's' ? 0.2 : undefined));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.frame).toBe(11);
    expect(rows[0]!.chest).toBeCloseTo(10, 6);
    expect(rows[0]!.blade).toBeCloseTo(20, 6);
    expect(rows[0]!.moving).toBe(true);
  });

  it('đứng yên (gốc đi ≤ 0,3 m) → moving = false; chém < 3 khung sau ra chiêu thì bỏ', () => {
    const log = synth(20, (_i, g) => (g.root.z = 0), { steps: (i) => i });
    log.casts.push({ frame: 2, skill: 's', aim: Math.PI / 2, step: 2 });
    log.casts.push({ frame: 10, skill: 'q', aim: 0, step: 10 });
    const rows = strikeRows(log, (id) => (id === 's' ? 0.2 : 0.03));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.moving).toBe(false);
    expect(rows[0]!.chest).toBeCloseTo(90, 6);
    expect(rows[0]!.blade).toBeNull();
  });
});

describe('gait: tóm tắt + kênh mỗi khung', () => {
  it('summarize/digest/mergeSummaries: nhún chậu lấy của kịch bản straight', () => {
    const a = synth(60, (i, g) => (g.hips.y = 1 + 0.01 * Math.sin(i)));
    const b = synth(60, () => undefined);
    const sa = summarize(a, () => undefined);
    const sb = summarize(b, () => undefined);
    const m = mergeSummaries([
      { name: 'circle', s: sb },
      { name: 'straight', s: sa },
    ]);
    expect(m.frames).toBe(120);
    expect(m.bob).toBe(sa.bob);
    const d = digest(m);
    expect(d.frames).toBe(120);
    expect(d.bobSd).toBeGreaterThan(0.5);
    expect(Number.isNaN(d.chestRun)).toBe(true);
  });

  it('seriesAt: trôi chân mm (chân đứng lớn nhất), đổ khi chạy, NaN khi không áp dụng', () => {
    const log = synth(30, (i, g) => {
      g.pinL.lift = 0;
      g.pinL.fwd = -1;
      g.lf.z = i * 0.05;
      g.head.y = 1.5;
      g.head.z = g.root.z + 0.1;
      g.pinR.locked = true;
      g.pinR.w = 1;
      g.reachR = 0.97;
    });
    const mask = steadyMask(log);
    const out = {} as Record<GaitSeries, number>;
    const prev = { x: NaN, z: NaN };
    seriesAt(log, 0, (j) => mask[j] === 1, out, prev);
    expect(Number.isNaN(out.slip)).toBe(true);
    seriesAt(log, 20, (j) => mask[j] === 1, out, prev);
    expect(out.slip).toBeCloseTo(50, 6);
    expect(out.lean).toBeCloseTo((Math.atan2(0.1, 0.5) * 180) / Math.PI, 6);
    expect(out.reach).toBeCloseTo(0.97, 9);
    expect(out.hip).toBeCloseTo(100, 6);
    // chưa ổn định (khung 5): không có trôi chân nhưng vẫn có đổ/độ duỗi
    seriesAt(log, 5, (j) => mask[j] === 1, out, prev);
    expect(Number.isNaN(out.slip)).toBe(true);
    expect(out.reach).toBeCloseTo(0.97, 9);
  });

  it('GaitLog.push ghi tại chỗ, đầy thì bỏ khung mới', () => {
    const log = new GaitLog(2);
    const g = emptyGaitRead();
    expect(log.push(g, true, 0, 16, 0)).toBe(0);
    expect(log.push(g, true, 0, 16, 16)).toBe(1);
    expect(log.push(g, true, 0, 16, 32)).toBe(-1);
    expect(log.n).toBe(2);
    log.clear();
    expect(log.n).toBe(0);
  });
});
