import { describe, expect, it } from 'vitest';
import { makeRng } from '../../idle/rng';
import { ACTION_DT } from '../types';
import { MinionField } from './field';

const ARENA = { cx: 3, cz: -2, half: 22 };

/** Bầy ngẫu nhiên có hạt: `n` con rải khắp sân (kể cả sát biên), bán kính thân lệch nhau. */
function scatter(n: number, seed = 5, cap = 512): MinionField {
  const f = new MinionField(cap, ARENA);
  const r = makeRng(seed);
  for (let i = 0; i < n; i++) {
    const x = ARENA.cx + (r() * 2 - 1) * (ARENA.half - 0.5);
    const z = ARENA.cz + (r() * 2 - 1) * (ARENA.half - 0.5);
    f.spawn(i % 3, x, z, 10, 0.3 + r() * 0.3, 3.5, 0, r() < 0.5 ? 1 : -1);
  }
  f.rebuild();
  return f;
}

const got = (f: MinionField, n: number): number[] => Array.from(f.out.subarray(0, n)).sort((a, b) => a - b);
const brute = (f: MinionField, test: (i: number) => boolean): number[] => {
  const o: number[] = [];
  for (let i = 0; i < f.hi; i++) if (f.alive[i] && test(i)) o.push(i);
  return o;
};

describe('horde: MinionField (ô nhớ + lưới)', () => {
  it('sinh vào ô trống thấp nhất, chết thì trả ô, hi co lại, đầy thì −1', () => {
    const f = new MinionField(4, ARENA);
    expect([0, 1, 2, 3].map(() => f.spawn(0, 0, 0, 1, 0.4, 3, 0, 1))).toEqual([0, 1, 2, 3]);
    expect(f.spawn(0, 0, 0, 1, 0.4, 3, 0, 1)).toBe(-1);
    f.kill(1);
    f.kill(3);
    f.kill(3);
    expect([f.n, f.hi]).toEqual([2, 3]);
    expect(f.spawn(1, 1, 1, 5, 0.4, 3, 0, -1)).toBe(1);
    expect(f.spawn(1, 1, 1, 5, 0.4, 3, 0, -1)).toBe(3);
    expect([f.n, f.hi, f.hp[1], f.type[1], f.spin[1]]).toEqual([4, 4, 5, 1, -1]);
  });

  it('hỏi vùng tròn / vành / quạt / đường thẳng khớp duyệt toàn bộ (300 con, nhiều vị trí kể cả ngoài sân)', () => {
    const f = scatter(300);
    const r = makeRng(99);
    for (let q = 0; q < 60; q++) {
      const cx = ARENA.cx + (r() * 2 - 1) * (ARENA.half + 3);
      const cz = ARENA.cz + (r() * 2 - 1) * (ARENA.half + 3);
      const rad = 0.5 + r() * 9;
      expect(got(f, f.circle(cx, cz, rad))).toEqual(brute(f, (i) => Math.hypot(f.x[i]! - cx, f.z[i]! - cz) <= rad + f.rad[i]!));
      const r0 = rad * 0.5;
      expect(got(f, f.ring(cx, cz, r0, rad))).toEqual(
        brute(f, (i) => {
          const d = Math.hypot(f.x[i]! - cx, f.z[i]! - cz);
          return d <= rad + f.rad[i]! && d >= r0 - f.rad[i]!;
        }),
      );
      const a = r() * Math.PI * 2;
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      const cosHalf = Math.cos((0.3 + r() * 1.2) / 2);
      expect(got(f, f.fan(cx, cz, dx, dz, rad, cosHalf))).toEqual(
        brute(f, (i) => {
          const ex = f.x[i]! - cx;
          const ez = f.z[i]! - cz;
          const d = Math.hypot(ex, ez);
          return d <= rad + f.rad[i]! && (d < 1e-6 || (ex * dx + ez * dz) / d >= cosHalf);
        }),
      );
      const len = 1 + r() * 14;
      const half = 0.3 + r() * 1.5;
      expect(got(f, f.line(cx, cz, dx, dz, len, half))).toEqual(
        brute(f, (i) => {
          const rx = f.x[i]! - cx;
          const rz = f.z[i]! - cz;
          const along = rx * dx + rz * dz;
          return along >= -f.rad[i]! && along <= len + f.rad[i]! && Math.abs(rx * dz - rz * dx) <= half + f.rad[i]!;
        }),
      );
    }
  });

  it('gần nhất khớp duyệt toàn bộ (hòa: ô nhớ nhỏ), ngoài tầm trả −1; con đã chết không còn được trả', () => {
    const f = scatter(200, 11);
    const r = makeRng(3);
    for (let q = 0; q < 80; q++) {
      const px = ARENA.cx + (r() * 2 - 1) * ARENA.half;
      const pz = ARENA.cz + (r() * 2 - 1) * ARENA.half;
      const maxR = 0.2 + r() * 8;
      let best = -1;
      let bd = Number.POSITIVE_INFINITY;
      for (let i = 0; i < f.hi; i++) {
        if (!f.alive[i]) continue;
        const d = Math.hypot(f.x[i]! - px, f.z[i]! - pz) - f.rad[i]!;
        if (d <= maxR && d < bd) {
          bd = d;
          best = i;
        }
      }
      const j = f.nearest(px, pz, maxR);
      expect(j).toBe(best);
      if (j >= 0) {
        expect(f.nearD).toBeCloseTo(bd, 5);
        f.kill(j);
        expect(f.nearest(px, pz, maxR)).not.toBe(j);
      }
    }
  });

  it('sortOut: gần tâm trước, không mất phần tử', () => {
    const f = scatter(300, 21);
    const n = f.circle(ARENA.cx, ARENA.cz, 12);
    const before = got(f, n);
    f.sortOut(n, ARENA.cx, ARENA.cz);
    expect(got(f, n)).toEqual(before);
    for (let k = 1; k < n; k++) {
      const a = f.out[k - 1]!;
      const b = f.out[k]!;
      expect(Math.hypot(f.x[a]! - ARENA.cx, f.z[a]! - ARENA.cz)).toBeLessThanOrEqual(Math.hypot(f.x[b]! - ARENA.cx, f.z[b]! - ARENA.cz) + 2e-3);
    }
  });

  it('lái: bầy dồn về mục tiêu, tách nhau, ở trong sân, không chui vào thân mục tiêu; con áp sát mang cờ touch', () => {
    const f = scatter(300, 8);
    const tx = ARENA.cx + 4;
    const tz = ARENA.cz - 3;
    for (let s = 0; s < 30 * 14; s++) {
      f.step(ACTION_DT, tx, tz, 0.45, 0.3, true);
      f.rebuild();
    }
    let far = 0;
    let touching = 0;
    let deep = 0;
    for (let i = 0; i < f.hi; i++) {
      const d = Math.hypot(f.x[i]! - tx, f.z[i]! - tz);
      expect(Number.isFinite(d)).toBe(true);
      expect(d).toBeGreaterThanOrEqual(0.45 + f.rad[i]! - 1e-3);
      expect(Math.abs(f.x[i]! - ARENA.cx)).toBeLessThanOrEqual(ARENA.half);
      expect(Math.abs(f.z[i]! - ARENA.cz)).toBeLessThanOrEqual(ARENA.half);
      if (d > 9) far++;
      if (f.touch[i]) touching++;
      // chồng sâu: tâm hai con gần hơn 45% tổng bán kính
      for (let j = i + 1; j < f.hi; j++) if (Math.hypot(f.x[i]! - f.x[j]!, f.z[i]! - f.z[j]!) < (f.rad[i]! + f.rad[j]!) * 0.45) deep++;
    }
    expect(far).toBe(0);
    expect(touching).toBeGreaterThanOrEqual(3);
    expect(touching).toBeLessThan(40);
    // 300 con ép quanh một điểm đứng yên 14 giây (44 850 cặp): chỉ còn vài chục cặp chồng sâu
    expect(deep).toBeLessThan(30);
  });

  it('xác định: cùng dữ liệu vào thì cùng vị trí sau 200 bước', () => {
    const run = (): number[] => {
      const f = scatter(150, 31);
      for (let s = 0; s < 200; s++) {
        f.step(ACTION_DT, ARENA.cx + Math.sin(s / 20) * 5, ARENA.cz, 0.45, 0.3, true);
        f.rebuild();
      }
      return [...f.x.subarray(0, f.hi), ...f.z.subarray(0, f.hi), ...f.yaw.subarray(0, f.hi)];
    };
    expect(run()).toEqual(run());
  });
});

describe('horde: MinionField.dense (tốp dày nhất)', () => {
  const pack = (f: MinionField, cx: number, cz: number, n: number, seed: number): void => {
    const r = makeRng(seed);
    for (let i = 0; i < n; i++) f.spawn(0, cx + (r() - 0.5) * 3, cz + (r() - 0.5) * 3, 10, 0.38, 3.5, 0, 1);
  };

  it('chọn tốp đông hơn trong tầm, tâm nằm trong tốp; ngoài tầm thì bỏ; sân trống trả 0; tâm kẹp trong tầm; cùng dữ liệu → cùng kết quả', () => {
    const f = new MinionField(512, ARENA);
    expect(f.dense(ARENA.cx, ARENA.cz, 9, 6)).toBe(0);
    pack(f, ARENA.cx + 6, ARENA.cz, 12, 1);
    pack(f, ARENA.cx - 5, ARENA.cz + 4, 40, 2);
    pack(f, ARENA.cx, ARENA.cz - 18, 120, 3);
    f.rebuild();
    const n = f.dense(ARENA.cx, ARENA.cz, 9, 3);
    expect(n).toBeGreaterThanOrEqual(30);
    expect(Math.hypot(f.denseX - (ARENA.cx - 5), f.denseZ - (ARENA.cz + 4))).toBeLessThan(1.6);
    const [x1, z1] = [f.denseX, f.denseZ];
    expect(f.dense(ARENA.cx, ARENA.cz, 9, 3)).toBe(n);
    expect([f.denseX, f.denseZ]).toEqual([x1, z1]);
    // tầm đủ xa mới thấy tốp 120 con
    expect(f.dense(ARENA.cx, ARENA.cz, 20, 3)).toBeGreaterThan(100);
    expect(Math.hypot(f.denseX - ARENA.cx, f.denseZ - (ARENA.cz - 18))).toBeLessThan(1.6);
    // tầm ngắn hơn khoảng cách tới mọi tốp: không có gì
    expect(f.dense(ARENA.cx, ARENA.cz, 1.5, 3)).toBe(0);
    // tốp nằm ở mép tầm: tâm trả về không vượt tầm
    expect(f.dense(ARENA.cx, ARENA.cz, 5.2, 3)).toBeGreaterThan(0);
    expect(Math.hypot(f.denseX - ARENA.cx, f.denseZ - ARENA.cz)).toBeLessThanOrEqual(5.2 + 1e-6);
    // con đã chết từ lần xếp lưới trước không kéo tâm
    for (let i = 0; i < f.hi; i++) if (f.alive[i] && Math.hypot(f.x[i]! - (ARENA.cx - 5), f.z[i]! - (ARENA.cz + 4)) < 3) f.kill(i);
    // tốp vừa bị hạ không còn được chấm điểm NGAY cả khi chưa xếp lại lưới (không ngắm vào xác)
    expect(f.dense(ARENA.cx, ARENA.cz, 9, 3)).toBe(12);
    expect(Math.hypot(f.denseX - (ARENA.cx + 6), f.denseZ - ARENA.cz)).toBeLessThan(1.6);
    f.rebuild();
    f.dense(ARENA.cx, ARENA.cz, 9, 3);
    expect(Math.hypot(f.denseX - (ARENA.cx + 6), f.denseZ - ARENA.cz)).toBeLessThan(1.6);
    // hạ hết: 0, kể cả khi lưới cũ còn ghi
    for (let i = f.hi - 1; i >= 0; i--) f.kill(i);
    expect(f.dense(ARENA.cx, ARENA.cz, 30, 3)).toBe(0);
  });
});
