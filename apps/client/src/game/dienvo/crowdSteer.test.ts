import { describe, expect, it } from 'vitest';
import { clampCrowd, CrowdGrid, crowdRng, CrowdSteer, pickLod, STEER_DEFAULT } from './crowdSteer';

describe('lưới đều của bầy (Biển Quái H0)', () => {
  it('mọi phần tử nằm đúng một ô, ô chứa đúng phần tử của nó', () => {
    const g = new CrowdGrid(8, 1, 4);
    const x = Float32Array.from([0.1, 0.2, -3.9, 3.9, 0.5, 100, -100, 1.5]);
    const z = Float32Array.from([0.1, 0.3, -3.9, 3.9, 1.5, 100, -100, 0.5]);
    g.build(x, z, 8, 0, 0);
    expect(g.dim).toBe(8);
    expect(g.start[g.dim * g.dim]).toBe(8);
    const seen: number[] = [];
    for (let c = 0; c < g.dim * g.dim; c++) {
      for (let k = g.start[c]!; k < g.start[c + 1]!; k++) {
        const i = g.items[k]!;
        seen.push(i);
        expect(g.cellAt(x[i]!, z[i]!)).toBe(c);
      }
    }
    expect(seen.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // cùng ô: hai con sát nhau; ngoài rìa: kẹp vào ô biên
    expect(g.cellAt(0.1, 0.1)).toBe(g.cellAt(0.2, 0.3));
    expect(g.cellAt(100, 100)).toBe(g.dim * g.dim - 1);
    expect(g.cellAt(-100, -100)).toBe(0);
  });

  it('chỉ xếp n phần tử đầu', () => {
    const g = new CrowdGrid(4, 1, 2);
    g.build(Float32Array.from([0, 0, 0, 0]), Float32Array.from([0, 0, 0, 0]), 2, 0, 0);
    expect(g.start[g.dim * g.dim]).toBe(2);
  });
});

describe('lái bầy (Biển Quái H0)', () => {
  const far = (s: CrowdSteer, i: number, tx = 0, tz = 0) => Math.hypot(s.x[i]! - tx, s.z[i]! - tz);

  it('con ở xa chạy về phía mục tiêu với tốc độ không quá tốc độ chạy', () => {
    const s = new CrowdSteer(4);
    s.x[0] = 20;
    s.active[0] = 1;
    const d0 = far(s, 0);
    for (let k = 0; k < 60; k++) s.step(1 / 60, 1, 0, 0);
    const moved = d0 - far(s, 0);
    expect(moved).toBeGreaterThan(1.5);
    expect(moved).toBeLessThanOrEqual(STEER_DEFAULT.speed + 1e-3);
    expect(Math.hypot(s.vx[0]!, s.vz[0]!)).toBeLessThanOrEqual(STEER_DEFAULT.speed + 1e-3);
  });

  it('tới vành thì lượn vòng, không dồn vào tâm', () => {
    const s = new CrowdSteer(4);
    s.x[0] = 6;
    s.active[0] = 1;
    for (let k = 0; k < 60 * 12; k++) s.step(1 / 60, 1, 0, 0);
    const d = far(s, 0);
    expect(d).toBeGreaterThan(STEER_DEFAULT.ring * 0.5);
    expect(d).toBeLessThan(STEER_DEFAULT.ring * 1.6);
  });

  it('hai con chồng nhau bị đẩy ra tới khoảng cách tách', () => {
    const s = new CrowdSteer(4);
    s.x[0] = 10;
    s.x[1] = 10;
    s.z[1] = 0.05;
    s.active[0] = s.active[1] = 1;
    for (let k = 0; k < 90; k++) s.step(1 / 60, 2, 0, 0);
    expect(Math.hypot(s.x[0]! - s.x[1]!, s.z[0]! - s.z[1]!)).toBeGreaterThan(STEER_DEFAULT.sep * 0.6);
  });

  it('hai con trùng hẳn một điểm vẫn tách được (không NaN)', () => {
    const s = new CrowdSteer(4);
    s.x[0] = s.x[1] = 8;
    s.active[0] = s.active[1] = 1;
    for (let k = 0; k < 30; k++) s.step(1 / 60, 2, 0, 0);
    expect(Number.isFinite(s.x[0]!) && Number.isFinite(s.z[1]!)).toBe(true);
    expect(Math.hypot(s.x[0]! - s.x[1]!, s.z[0]! - s.z[1]!)).toBeGreaterThan(0.05);
  });

  it('con không hoạt động (đang chết) đứng yên', () => {
    const s = new CrowdSteer(4);
    s.x[0] = 9;
    s.active[0] = 0;
    s.step(1 / 60, 1, 0, 0);
    expect(s.x[0]).toBe(9);
  });

  it('bầy 300 con: sau 10 giây dồn quanh vành mà vẫn giữ khoảng cách (không chồng đống)', () => {
    const n = 300;
    const s = new CrowdSteer(n);
    const r = crowdRng(7);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = 4 + r() * 12;
      s.x[i] = Math.sin(a) * d;
      s.z[i] = Math.cos(a) * d;
      s.active[i] = 1;
    }
    for (let k = 0; k < 600; k++) s.step(1 / 60, n, 0, 0);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (let j = 0; j < n; j++) if (j !== i) best = Math.min(best, Math.hypot(s.x[i]! - s.x[j]!, s.z[i]! - s.z[j]!));
      sum += best;
      expect(Number.isFinite(s.yaw[i]!)).toBe(true);
    }
    expect(sum / n).toBeGreaterThan(STEER_DEFAULT.sep * 0.3);
  });
});

describe('tham số bầy', () => {
  it('PRNG xác định theo hạt giống, trong [0, 1)', () => {
    const a = crowdRng(42);
    const b = crowdRng(42);
    const xs = Array.from({ length: 50 }, () => a());
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()));
    expect(xs.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(xs).size).toBeGreaterThan(45);
  });

  it('kẹp cỡ bầy và chọn LOD gần nhất có thật', () => {
    expect(clampCrowd(-5)).toBe(0);
    expect(clampCrowd(300.9)).toBe(300);
    expect(clampCrowd(99999)).toBe(1000);
    expect(clampCrowd(Number.NaN)).toBe(0);
    expect(pickLod([0, 1, 2], 1)).toBe(1);
    expect(pickLod([0], 2)).toBe(0);
    expect(pickLod([0, 1], 2)).toBe(1);
    expect(pickLod([], 1)).toBe(0);
  });
});
