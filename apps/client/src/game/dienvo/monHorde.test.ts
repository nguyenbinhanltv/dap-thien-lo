import { describe, expect, it } from 'vitest';
import { HitReact, HIT_REACT } from '../combat/hitreact';
import { applyFeel, FEEL_DEFAULT } from './monFeel';
import { DvMonHorde, frameCpuMeter, g1Verdict, G1_GATE, type MonHordeHost } from './monHorde';

const fill = (n: number, v: number): Float32Array => new Float32Array(n).fill(v);

describe('g1Verdict: cổng G1 trong phòng', () => {
  it('desktop: đủ 300 con, draw p95 < 150, CPU p95 < 8 ms → đạt', () => {
    const r = g1Verdict('desktop', 'mon_soi_xam', fill(100, 4), fill(100, 90), fill(100, 300));
    expect(r).toMatchObject({ crowd: 300, frames: 100, drawP95: 90, cpuP95: 4, ok: true, pass: { crowd: true, draw: true, cpu: true } });
  });

  it('desktop trượt từng tiêu chí: thiếu quái (lấy nhỏ nhất trong lần đo), draw, CPU', () => {
    const crowd = fill(100, 300);
    crowd[5] = 120;
    expect(g1Verdict('desktop', 'm', fill(100, 4), fill(100, 90), crowd).pass.crowd).toBe(false);
    expect(g1Verdict('desktop', 'm', fill(100, 4), fill(100, G1_GATE.desktop.draw), fill(100, 300)).pass.draw).toBe(false);
    const cpu = fill(100, 4);
    for (let i = 0; i < 10; i++) cpu[i] = 9;
    const r = g1Verdict('desktop', 'm', cpu, fill(100, 90), fill(100, 300));
    expect(r.cpuP95).toBe(9);
    expect(r.ok).toBe(false);
    // không có mẫu: không đạt
    expect(g1Verdict('desktop', 'm', [], [], []).ok).toBe(false);
  });

  it('phone: 150 con, CPU p95 < 12 ms, không xét draw', () => {
    const r = g1Verdict('phone', 'm', fill(50, 11), fill(50, 400), fill(50, 150));
    expect(r.pass.draw).toBeNull();
    expect(r.ok).toBe(true);
  });
});

describe('frameCpuMeter', () => {
  it('bọc `frame()` của engine, ghi ms CPU của khung, trả lại hàm gốc khi gỡ', () => {
    let n = 0;
    const eng = {
      frame() {
        n++;
        const t = performance.now();
        while (performance.now() - t < 2);
      },
    };
    const orig = eng.frame;
    const m = frameCpuMeter(eng as never);
    expect(eng.frame).not.toBe(orig);
    eng.frame();
    expect(n).toBe(1);
    expect(m.last()).toBeGreaterThanOrEqual(1.5);
    m.dispose();
    expect(eng.frame).toBe(orig);
  });
});

describe('DvMonHorde', () => {
  const host = (): MonHordeHost & { calls: [number, string | undefined][] } => {
    const calls: [number, string | undefined][] = [];
    const crowd = {
      n: 0,
      mon: 'mon_soi_xam',
      error: null as string | null,
      loading: false,
      set: async (n: number, mon?: string) => {
        calls.push([n, mon]);
        crowd.n = n;
        if (mon) crowd.mon = mon;
      },
      onChange: () => () => undefined,
    };
    return {
      calls,
      crowd,
      probe: { running: false, run: async () => ({ data: { cpu: fill(60, 3), draw: fill(60, 40), crowd: fill(60, crowd.n) } }) },
      mon: () => 'boss_kiem_khoi',
      view: () => 'desktop',
    };
  };

  it('sinh bầy của quái đang soi, đo G1 qua bộ đo', async () => {
    const h = host();
    const d = new DvMonHorde(h);
    expect(await d.spawn(300)).toBe(true);
    expect(h.calls).toEqual([[300, 'boss_kiem_khoi']]);
    const r = await d.measure(100);
    expect(r).toMatchObject({ mon: 'boss_kiem_khoi', crowd: 300, ok: true });
    expect(d.result).toBe(r);
    // sinh lại thì xóa kết quả cũ
    await d.spawn(0);
    expect(d.result).toBeNull();
  });
});

describe('applyFeel: thử cảm giác trúng đòn trên lớp HitReact của game', () => {
  it('khựng giữ clip đứng; đẩy lùi theo hướng; cả bộ báo cần phát clip trúng đòn', () => {
    const h = new HitReact([], false);
    expect(applyFeel(h, 'stop', { x: 1, z: 0 })).toBe(false);
    expect(h.stopped).toBe(true);
    h.reset();
    applyFeel(h, 'knock', { x: 1, z: 0 }, { ...FEEL_DEFAULT, mass: 1 });
    h.update(HIT_REACT.knockRise);
    expect(h.kx).toBeGreaterThan(0.1);
    expect(Math.abs(h.kz)).toBeLessThan(1e-6);
    h.reset();
    expect(applyFeel(h, 'all', { x: 0, z: 1 })).toBe(true);
  });

  it('núm mon.hitReact áp ngay (biên độ đẩy lùi đọc mỗi lần trúng)', () => {
    const h = new HitReact([], false);
    const was = HIT_REACT.knockAmp;
    try {
      HIT_REACT.knockAmp = 0.5;
      applyFeel(h, 'knock', { x: 0, z: 1 });
      h.update(HIT_REACT.knockRise);
      expect(h.kz).toBeCloseTo(0.5 * h.feel.knock, 3);
    } finally {
      HIT_REACT.knockAmp = was;
    }
  });
});
