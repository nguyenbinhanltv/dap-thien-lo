import { describe, expect, it } from 'vitest';
import { hordeGate, summarize, type HordeRow } from './horde';

const row = (o: Partial<HordeRow>): HordeRow => ({
  renderer: 'webgpu',
  backend: 'webgpu',
  view: 'desktop',
  viewport: '1280x720',
  quality: 'medium',
  crowd: 300,
  frames: 100,
  cpuAvgMs: 3,
  cpuP95Ms: 4,
  cpuMaxMs: 6,
  drawMax: 80,
  drawMedian: 70,
  trisMax: 900_000,
  fps: 60,
  throttle: 1,
  slowCpuAvgMs: null,
  slowCpuP95Ms: null,
  slowFps: null,
  crowdTickMs: 0.3,
  lod: 1,
  crowdTris: 2761,
  bakeMs: 50,
  loadMs: 80,
  vat: null,
  uploadBytes: 32000,
  file: 'x.png',
  lum: 150,
  std: 30,
  black: null,
  errors: [],
  ...o,
});

describe('pnpm shots horde: gộp mẫu và cổng G1', () => {
  it('gộp mẫu khung: trung bình, p95, max, draw, fps', () => {
    const f = Array.from({ length: 100 }, (_, i) => [i + 1, 60 + (i % 3), 1000 * i]);
    const s = summarize(f, 300, 5);
    expect(s).toMatchObject({ frames: 100, cpuAvgMs: 50.5, cpuP95Ms: 96, cpuMaxMs: 100, drawMax: 62, trisMax: 99000, fps: 60 });
    expect(summarize([], 0, 5)).toMatchObject({ frames: 0, cpuAvgMs: 0, cpuP95Ms: 0, drawMax: 0, fps: 0 });
  });

  it('desktop 300 con: đạt khi draw < 150 và CPU p95 < 8 ms', () => {
    expect(hordeGate([row({})])[0]!.pass).toBe(true);
    expect(hordeGate([row({ drawMax: 150 })])[0]!.pass).toBe(false);
    expect(hordeGate([row({ cpuP95Ms: 8 })])[0]!.pass).toBe(false);
  });

  it('phone 150 con: xét theo preset; số bóp CPU chỉ là dòng tham khảo kèm phần bầy cộng thêm', () => {
    const p = { view: 'phone', crowd: 150, viewport: '390x844' };
    expect(hordeGate([row({ ...p, cpuP95Ms: 3 })])).toHaveLength(1);
    expect(hordeGate([row({ ...p, cpuP95Ms: 12 })])[0]!.pass).toBe(false);
    const g = hordeGate([
      row({ view: 'phone', crowd: 0, throttle: 4, slowCpuAvgMs: 18, slowCpuP95Ms: 22 }),
      row({ ...p, cpuP95Ms: 3, throttle: 4, slowCpuAvgMs: 18.4, slowCpuP95Ms: 23 }),
    ]);
    expect(g.map((x) => [x.pass, x.info ?? false])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(g[1]!.detail).toContain('bầy cộng thêm 0.4 ms');
  });

  it('cỡ bầy khác ngưỡng thì không xét', () => {
    expect(hordeGate([row({ crowd: 500 }), row({ view: 'phone', crowd: 300 })])).toEqual([]);
  });
});
