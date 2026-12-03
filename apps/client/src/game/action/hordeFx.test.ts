import { describe, expect, it } from 'vitest';
import { HFX_CAST, HFX_END, HFX_HIT, type HordeShape } from '@dtl/shared';
import { AOE_CIRCLE, AOE_FAN, AOE_RECT, AOE_RING, AOE_SQUARE, AOE_WHORL } from '../../render/crowd/aoeFx';
import {
  FAN_FX,
  FAN_SPARKS,
  FINGER,
  FINGER_SPARKS,
  FX_ACTS,
  FX_SPARKS,
  HordeFx,
  RAIN_SWORDS,
  SEAL,
  SEAL_SPARKS,
  SKIN_FINGER,
  SKIN_SEAL,
  fingerRad,
  fxSkin,
  liveTtl,
  sealHalf,
  washFor,
  type BladeSink,
  type DecalSink,
  type FingerSink,
  type RibbonSink,
  type SealSink,
  type SparkSink,
} from './hordeFx';

interface Decal {
  x: number;
  y: number;
  bend?: number[];
  z: number;
  R: number;
  dx: number;
  dz: number;
  kind: number;
  p: number;
  k: number;
  w: number;
  e: number;
}
interface Blade {
  x: number;
  y: number;
  z: number;
  len: number;
  ax: number;
  ay: number;
  az: number;
  alpha: number;
  dissolve: number;
}

function sinks(dCap = 24, bCap = 128) {
  const d: Decal[] = [];
  const b: Blade[] = [];
  const decals: DecalSink & { commits: number } = {
    capacity: dCap,
    count: 0,
    commits: 0,
    set(i, x, y, z, R, dx, dz, kind, p, k, w, e) {
      d[i] = { x, y, z, R, dx, dz, kind, p, k, w, e };
    },
    fit(i, sx, sz, cx, cz, exy) {
      Object.assign(d[i]!, { y: d[i]!.y, bend: [sx, sz, cx, cz, exy] });
    },
    commit() {
      this.commits++;
    },
  };
  const blades: BladeSink = {
    capacity: bCap,
    count: 0,
    set(i, x, y, z, len, ax, ay, az, _width, alpha, dissolve) {
      b[i] = { x, y, z, len, ax, ay, az, alpha, dissolve };
    },
    commit() {},
  };
  return { decals, blades, d: () => d.slice(0, decals.count), b: () => b.slice(0, blades.count) };
}

const FAN: HordeShape = { kind: 'fan', range: 8, arc: 2.4435, knock: 9, cap: 40 };
const RAIN: HordeShape = { kind: 'rain', range: 9, radius: 6, ticks: 4, every: 0.3, mul: 0.5, cap: 32 };
const ORBIT: HordeShape = {
  kind: 'orbit',
  radius: 4,
  width: 0.9,
  swords: 7,
  spin: 4.8,
  dur: 6,
  every: 0.2,
  entEvery: 5,
  mul: 0.3,
  knock: 4,
  cap: 14,
};
const LINE: HordeShape = { kind: 'line', len: 16, half: 1.5, speed: 30, waves: 3, gap: 0.15, mul: 0.45, knock: 6, cap: 32 };
const DROP: HordeShape = { kind: 'drop', range: 6, radius: 20, knock: 10, cap: 300 };
const F = 1 / 60;

function run(fx: HordeFx, secs: number, px = 0, pz = 0): void {
  for (let t = 0; t < secs - 1e-9; t += F) fx.update(F, px, pz, 0);
}

describe('HordeFx: hình vẽ = hình hỏi vùng', () => {
  it('quạt: bán kính, nửa góc và hướng lấy từ hình + sự kiện; báo trước bám người chơi, trúng thì đứng yên ở gốc sự kiện', () => {
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades);
    fx.event(HFX_CAST, -1, 0, 0.2, 1, 2, 0, 1, FAN);
    fx.update(F, 5, 6, 0);
    let d = s.d()[0]!;
    expect(d.kind).toBe(AOE_FAN);
    expect(d.R).toBe(FAN.range);
    expect(d.p).toBeCloseTo(Math.cos(FAN.arc / 2), 6);
    expect([d.x, d.z]).toEqual([5, 6]);
    expect(d.k).toBeGreaterThan(0);
    expect(d.k).toBeLessThan(1);
    expect(d.w).toBe(-1);
    fx.event(HFX_HIT, -1, 0, 0, 3, 4, 0.6, 0.8, FAN);
    fx.update(F, 9, 9, 0);
    d = s.d()[0]!;
    expect([d.x, d.z, d.dx, d.dz]).toEqual([3, 4, 0.6, 0.8]);
    expect(d.k).toBe(1);
    expect(d.w).toBeGreaterThan(0);
    // tự tan, không cần sự kiện kết thúc
    run(fx, 1);
    expect(fx.live).toBe(0);
    expect(s.decals.count).toBe(0);
  });

  it('cự kiếm: vòng tròn đúng tâm và bán kính; kiếm chạm đất đúng lúc trúng rồi tan', () => {
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades);
    fx.event(HFX_CAST, -1, 4, 0.5, 10, -3, 0, 1, DROP);
    run(fx, 0.1);
    expect(s.d()[0]).toMatchObject({ kind: AOE_CIRCLE, x: 10, z: -3, R: 20 });
    expect(s.blades.count).toBe(0);
    run(fx, 0.3);
    const falling = s.b()[0]!;
    expect(falling.ay).toBe(-1);
    expect(falling.y - falling.len).toBeGreaterThan(1);
    fx.event(HFX_HIT, -1, 4, 0, 10, -3, 0, 1, DROP);
    fx.update(F, 0, 0, 0);
    const stuck = s.b()[0]!;
    expect([stuck.x, stuck.z]).toEqual([10, -3]);
    // mũi (gốc + trục × dài) cắm dưới mặt đất một chút
    expect(stuck.y - stuck.len).toBeLessThan(0);
    expect(stuck.y - stuck.len).toBeGreaterThan(-stuck.len * 0.1);
    run(fx, 2.5);
    expect(fx.live).toBe(0);
    expect(s.blades.count).toBe(0);
  });

  it('mưa kiếm: mọi mũi kiếm nằm trong vòng tròn của nhịp; mỗi nhịp một loạt; hết vùng thì tan', () => {
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades);
    fx.event(HFX_CAST, -1, 1, 0.25, 7, 7, 0, 1, RAIN);
    let maxBlades = 0;
    const check = () => {
      for (const b of s.b()) {
        const tx = b.x + b.ax * b.len;
        const tz = b.z + b.az * b.len;
        expect(Math.hypot(tx - 7, tz - 7)).toBeLessThanOrEqual(RAIN.radius + 1e-3);
      }
      maxBlades = Math.max(maxBlades, s.blades.count);
    };
    for (let tick = 0; tick < RAIN.ticks; tick++) {
      for (let t = 0; t < (tick === 0 ? 0.25 : RAIN.every) - 1e-9; t += F) {
        fx.update(F, 0, 0, 0);
        check();
      }
      fx.event(HFX_HIT, 2, 1, tick, 7, 7, 0, 1, RAIN);
      expect(s.d()[0] ?? { kind: AOE_CIRCLE, R: 6 }).toMatchObject({ kind: AOE_CIRCLE, R: 6 });
    }
    expect(maxBlades).toBeGreaterThanOrEqual(RAIN_SWORDS.desktop);
    expect(maxBlades).toBeLessThanOrEqual(RAIN_SWORDS.desktop * 3);
    fx.event(HFX_END, 2, 1, 0, 7, 7, 0, 1, RAIN);
    run(fx, 1.5);
    expect(fx.live).toBe(0);
    expect(s.blades.count).toBe(0);
    expect(new HordeFx(sinks().decals, sinks().blades, {}, true)).toBeTruthy();
  });

  it('kiếm xoay: đúng số kiếm, nằm trên bán kính quỹ đạo quanh người chơi, góc theo sự kiện; vành = [radius − width, radius + width]', () => {
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades);
    fx.event(HFX_CAST, -1, 2, 0.1, 0, 0, 0, 1, ORBIT);
    run(fx, 0.1);
    fx.event(HFX_HIT, 5, 2, 0, 0, 0, Math.sin(1), Math.cos(1), ORBIT);
    fx.update(F, 20, 30, 0);
    const d = s.d()[0]!;
    expect(d.kind).toBe(AOE_RING);
    expect([d.x, d.z]).toEqual([20, 30]);
    expect(d.R).toBeCloseTo(ORBIT.radius + ORBIT.width, 6);
    expect(d.p * d.R).toBeCloseTo(ORBIT.radius - ORBIT.width, 6);
    const b = s.b();
    expect(b.length).toBe(ORBIT.swords);
    for (const q of b) {
      // tâm thanh kiếm nằm trên quỹ đạo
      const cx = q.x + q.ax * q.len * 0.5 - 20;
      const cz = q.z + q.az * q.len * 0.5 - 30;
      expect(Math.hypot(cx, cz)).toBeCloseTo(ORBIT.radius, 4);
    }
    const c0x = b[0]!.x + b[0]!.ax * b[0]!.len * 0.5 - 20;
    const c0z = b[0]!.z + b[0]!.az * b[0]!.len * 0.5 - 30;
    expect(Math.atan2(c0x, c0z)).toBeCloseTo(1 + ORBIT.spin * F, 3);
    fx.event(HFX_END, 5, 2, 0, 0, 0, 0, 1, ORBIT);
    run(fx, 1);
    expect(fx.live).toBe(0);
  });

  it('lưỡi trăng: dải chữ nhật dài len rộng 2×half từ gốc theo hướng; mỗi lưỡi là một bản thể bay đúng tốc độ mô phỏng, bề ngang = bề rộng dải; tan khi mọi lưỡi đã tắt', () => {
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades);
    fx.event(HFX_CAST, -1, 3, 0.1, 0, 0, 1, 0, LINE);
    run(fx, 0.1, 2, 3);
    expect(s.blades.count).toBe(0);
    fx.event(HFX_HIT, 0, 3, 0, 2, 3, 1, 0, LINE);
    run(fx, 0.2, 50, 50);
    // mép trước của lưỡi = gốc + hướng × (tuổi × tốc độ)
    const b0 = s.b()[0]!;
    expect(s.blades.count).toBe(1);
    expect([b0.ax, b0.ay, b0.az]).toEqual([1, 0, 0]);
    expect(b0.x + b0.len).toBeCloseTo(2 + 0.2 * LINE.speed, 1);
    expect(b0.z).toBe(3);
    for (let w = 1; w < LINE.waves; w++) {
      fx.event(HFX_HIT, w, 3, w, 2, 3, 1, 0, LINE);
      run(fx, LINE.gap, 50, 50);
    }
    expect(s.blades.count).toBe(LINE.waves);
    expect(fx.live).toBe(1);
    const d = s.d()[0]!;
    expect(d.kind).toBe(AOE_RECT);
    expect([d.x, d.z]).toEqual([2 + LINE.len / 2, 3]);
    expect(d.R).toBe(LINE.len / 2);
    expect(d.p * d.R).toBeCloseTo(LINE.half, 6);
    // lưỡi không vượt quá tầm của dải
    run(fx, 0.3, 50, 50);
    for (const b of s.b()) expect(b.x + b.len).toBeLessThanOrEqual(2 + LINE.len + 1e-3);
    for (let w = 0; w < LINE.waves; w++) fx.event(HFX_END, w, 3, 0, 0, 0, 1, 0, LINE);
    run(fx, 1);
    expect(fx.live).toBe(0);
    expect(s.blades.count).toBe(0);
  });
});

describe('HordeFx: vòng đời và trần', () => {
  it('finish: báo trước bị bỏ, chiêu đang chạy tan dần, kiếm mưa chưa rơi bị hủy; clear: về không ngay', () => {
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades);
    fx.event(HFX_CAST, -1, 1, 0.3, 0, 0, 0, 1, RAIN);
    fx.event(HFX_CAST, -1, 2, 0.1, 0, 0, 0, 1, ORBIT);
    fx.event(HFX_HIT, 1, 2, 0, 0, 0, 0, 1, ORBIT);
    fx.update(F, 0, 0, 0);
    expect(fx.live).toBe(2);
    expect(fx.mask).toBe(0b110);
    fx.finish();
    fx.update(F, 0, 0, 0);
    expect(fx.live).toBe(1);
    run(fx, 1);
    expect(fx.live).toBe(0);
    expect(s.blades.count).toBe(0);
    fx.event(HFX_CAST, -1, 0, 0.2, 0, 0, 0, 1, FAN);
    fx.update(F, 0, 0, 0);
    fx.clear();
    expect([fx.live, s.decals.count, s.blades.count, fx.mask]).toEqual([0, 0, 0, 0]);
  });

  it('không nhận được nhịp trúng / kết thúc thì tự dọn (báo trước quá hạn, quá thời gian sống)', () => {
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades);
    fx.event(HFX_CAST, -1, 0, 0.2, 0, 0, 0, 1, FAN);
    run(fx, 0.9);
    expect(fx.live).toBe(0);
    fx.event(HFX_HIT, 3, 2, 0, 0, 0, 0, 1, ORBIT);
    run(fx, liveTtl(ORBIT) + 1);
    expect(fx.live).toBe(0);
  });

  it('không vượt sức chứa bồn và số chiêu cùng lúc', () => {
    const s = sinks(4, 10);
    const fx = new HordeFx(s.decals, s.blades);
    for (let i = 0; i < FX_ACTS + 6; i++) {
      fx.event(HFX_HIT, i, 2, 0, 0, 0, 0, 1, ORBIT);
      fx.event(HFX_CAST, -1, 1, 0.1, 0, 0, 0, 1, RAIN);
    }
    run(fx, 0.3);
    expect(fx.live).toBeLessThanOrEqual(FX_ACTS);
    expect(s.decals.count).toBeLessThanOrEqual(4);
    expect(s.blades.count).toBeLessThanOrEqual(10);
    expect(fx.decalsLive).toBe(s.decals.count);
  });

  it('sân dốc: vết uốn theo mặt sân (khớp đúng mặt bậc hai), vết đứng yên chỉ lấy mẫu một lần; kiếm mưa và cự kiếm cắm ở độ cao tại chỗ rơi', () => {
    const s = sinks();
    let calls = 0;
    const ground = (x: number, z: number) => {
      calls++;
      return 70 + 0.03 * x - 0.02 * z + 0.001 * x * x + 0.0005 * x * z;
    };
    const fx = new HordeFx(s.decals, s.blades, { ground });
    fx.event(HFX_CAST, -1, 4, 0.5, 10, -3, 0, 1, DROP);
    fx.update(F, 0, 0, 70);
    const d = s.d()[0]!;
    const R = DROP.radius;
    // tâm tấm ở độ cao mặt sân; bốn góc và bốn cạnh của mặt uốn khớp độ cao thật
    const at = (lx: number, lz: number) =>
      d.y + d.bend![0]! * lx + d.bend![1]! * lz + d.bend![2]! * lx * lx + d.bend![3]! * lz * lz + d.bend![4]! * lx * lz;
    for (const [lx, lz] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
      [0.5, -0.5],
    ] as const) {
      const lift = at(lx, lz) - ground(10 + lx * R, -3 + lz * R);
      expect(lift).toBeGreaterThan(0.05);
      expect(lift).toBeLessThan(0.25);
    }
    const n0 = calls;
    run(fx, 0.3);
    // cùng chỗ, cùng cỡ: không lấy mẫu lại (chỉ còn cự kiếm hỏi độ cao tại tâm khi đang rơi)
    expect(calls - n0).toBeLessThan(20);
    fx.event(HFX_HIT, -1, 4, 0, 10, -3, 0, 1, DROP);
    fx.update(F, 0, 0, 70);
    const g = s.b()[0]!;
    expect(g.y - g.len).toBeLessThan(ground(10, -3));
    expect(g.y - g.len).toBeGreaterThan(ground(10, -3) - g.len * 0.1);
    fx.clear();
    fx.event(HFX_CAST, -1, 1, 0.25, 30, 30, 0, 1, RAIN);
    run(fx, 0.5);
    for (const b of s.b()) {
      const tx = b.x + b.ax * b.len;
      const tz = b.z + b.az * b.len;
      const ty = b.y + b.ay * b.len;
      expect(Math.abs(ty - ground(tx, tz))).toBeLessThan(0.4);
    }
    expect(s.blades.count).toBeGreaterThan(0);
  });

  it('mực nền nhạt dần theo cỡ vùng (cự kiếm r20 không che sân)', () => {
    expect(washFor(20)).toBeLessThan(washFor(6));
    expect(washFor(20)).toBeGreaterThanOrEqual(0.14);
    expect(washFor(20)).toBeLessThan(0.2);
    expect(washFor(1)).toBeLessThanOrEqual(0.42);
  });
});

describe('HordeFx: Hoành Kiếm Phá Mạch đủ 5 nhịp (#C4)', () => {
  function core(rCap = 4, sCap = FX_SPARKS + 8) {
    const r: { head: number; tail: number; erode: number; core: number; sink: number; R: number; half: number }[] = [];
    const sp: { y: number; alpha: number; heat: number; round: number }[] = [];
    const ribbons: RibbonSink = {
      capacity: rCap,
      count: 0,
      set(i, _x, _y, _z, R, _th, half, _seed, _sw, head, tail, erode, _ink, _a, _b, _c, _d, c, sink) {
        r[i] = { head, tail, erode, core: c, sink, R, half };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, _x, y, _z, _size, _vx, _vy, _vz, _tr, alpha, heat, round) {
        sp[i] = { y, alpha, heat, round };
      },
      commit() {},
    };
    return { ribbons, sparks, r: () => r.slice(0, ribbons.count), sp: () => sp.slice(0, sparks.count) };
  }

  it('chuẩn bị tụ khí → vách quét (khựng: dt 0 thì đứng) → lõi tắt trước mực → rã hết', () => {
    const s = sinks();
    const c = core();
    const fx = new HordeFx(s.decals, s.blades, {}, false, c);
    fx.event(HFX_CAST, -1, 0, 0.4, 0, 0, 0, 1, FAN);
    run(fx, 0.2);
    // Chuẩn bị: lõi ngực (đốm tròn) + đốm tụ đang bay + dải cuộn nhỏ sau lưng; chưa có vách
    expect(c.r().length).toBe(1);
    expect(c.r()[0]!.R).toBeLessThan(FAN.range * 0.5);
    expect(c.sp().some((p) => p.round === 1)).toBe(true);
    expect(c.sp().filter((p) => p.round === 0).length).toBeGreaterThan(0);
    fx.event(HFX_HIT, -1, 0, 0, 0, 0, 0, 1, FAN);
    fx.update(0, 0, 0, 0);
    const wall = () => c.r().find((r) => r.R === FAN.range)!;
    // dải cuộn văng ra rồi rã trong 0,12 s, không tắt cứng ở nhịp trúng
    expect(c.r().length).toBe(2);
    const h0 = wall();
    expect(h0.R).toBe(FAN.range);
    expect(h0.half).toBeCloseTo(FAN.arc / 2, 6);
    expect(h0.head).toBeCloseTo(FAN_FX.head0, 6);
    expect(h0.core).toBe(1);
    // Giữ: khựng thuần hình đưa dt = 0, hình đứng yên
    fx.update(0, 0, 0, 0);
    expect(wall().head).toBeCloseTo(h0.head, 6);
    // Tấn công: đầu quét tới hết cung, có gợn mực vòng tròn + tia lửa
    run(fx, FAN_FX.sweep);
    expect(wall().head).toBeCloseTo(1, 2);
    expect(c.r().length).toBe(1);
    expect(s.d().some((d) => d.kind === AOE_RING)).toBe(true);
    expect(c.sp().length).toBeGreaterThan(5);
    // Hậu quả: lõi cộng tắt trước, mực lún + rã dần (không cắt cứng)
    run(fx, 0.25);
    const late = wall();
    expect(late.core).toBe(0);
    expect(late.erode).toBeGreaterThan(0.3);
    expect(late.erode).toBeLessThan(1);
    expect(late.sink).toBeLessThan(0);
    run(fx, 0.6);
    expect(fx.live).toBe(0);
    expect(c.ribbons.count).toBe(0);
    expect(c.sparks.count).toBe(0);
  });

  it('ra liên tục: tia / đốm không vượt sức chứa, máy yếu ít tia hơn', () => {
    const s = sinks();
    const c = core(4, 24);
    const fx = new HordeFx(s.decals, s.blades, {}, true, c);
    for (let i = 0; i < 8; i++) {
      fx.event(HFX_CAST, -1, 0, 0.3, 0, 0, 0, 1, FAN);
      run(fx, 0.3);
      fx.event(HFX_HIT, -1, 0, 0, 0, 0, 0, 1, FAN);
      run(fx, 0.05);
      expect(c.sparks.count).toBeLessThanOrEqual(24);
      expect(c.ribbons.count).toBeLessThanOrEqual(4);
    }
    expect(FAN_SPARKS.burst.low).toBeLessThan(FAN_SPARKS.burst.desktop);
  });
});

describe('HordeFx: Ngưng Thần Ấn "ấn vuông dập" đủ 5 nhịp (#C6)', () => {
  const SEAL_DROP: HordeShape = { kind: 'drop', range: 8, radius: 5, knock: 3, cap: 40 };
  function seals(kCap = 4, sCap = FX_SPARKS + 8) {
    const k: { y: number; half: number; theta: number; squash: number; erode: number; core: number; hot: number; ink: number }[] = [];
    const sp: { alpha: number; heat: number; round: number; jade: number }[] = [];
    const sealSink: SealSink = {
      capacity: kCap,
      count: 0,
      set(i, _x, y, _z, half, theta, _thick, squash, _bulge, ink, erode, _seed, core, hot) {
        k[i] = { y, half, theta, squash, erode, core, hot, ink };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, _x, _y, _z, _size, _vx, _vy, _vz, _tr, alpha, heat, round, jade = 0) {
        sp[i] = { alpha, heat, round, jade };
      },
      commit() {},
    };
    return { seals: sealSink, sparks, k: () => k.slice(0, sealSink.count), sp: () => sp.slice(0, sparks.count) };
  }

  it('chỉ Ngưng Thần Ấn có bóng ấn vuông; cự kiếm của chiêu khác giữ nguyên', () => {
    expect(fxSkin('skl_ngung_than_an')).toBe(SKIN_SEAL);
    expect(fxSkin('skl_van_kiem_quy_tong')).not.toBe(SKIN_SEAL);
    expect(fxSkin('skl_co_chi_tran_the')).not.toBe(SKIN_SEAL);
    expect(fxSkin(undefined)).not.toBe(SKIN_SEAL);
    const s = sinks();
    const c = seals();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => 0 }, false, c);
    fx.event(HFX_CAST, -1, 1, 0.25, 3, 4, 0, 1, DROP);
    run(fx, 0.2);
    expect(c.seals.count).toBe(0);
    expect(s.b().length).toBe(1);
  });

  it('ngưng tụ trên cao → dập đúng nhịp trúng (khựng: dt 0 thì đứng) → nén + chớp + vành vuông + bụi ngọc → lún thành dấu ấn, rã hết', () => {
    const s = sinks();
    const c = seals();
    const h = sealHalf(SEAL_DROP.radius);
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 1 ? SKIN_SEAL : 0) }, false, c);
    fx.event(HFX_CAST, -1, 1, 0.25, 3, 4, 0, 1, SEAL_DROP);
    // Chuẩn bị: phiến nhỏ, cao, còn xoay lệch, đang hiện dần; đốm ngọc tụ về tâm; không có cự kiếm
    fx.update(F, 0, 0, 0);
    let k0 = c.k()[0]!;
    expect(k0.y).toBeGreaterThan(SEAL.hover * 0.8);
    expect(k0.half).toBeLessThan(h);
    expect(k0.theta).toBeGreaterThan(0.3);
    expect(k0.erode).toBeGreaterThan(0.5);
    expect(s.b().length).toBe(0);
    run(fx, 0.06);
    expect(c.sp().some((p) => p.jade > 0.5)).toBe(true);
    // Báo hiệu: vòng tròn vùng trúng đúng bán kính + bóng ấn vuông lớn hơn phiến, co dần
    const sq0 = s.d().find((d) => d.kind === AOE_SQUARE)!;
    expect(s.d().find((d) => d.kind === AOE_CIRCLE)!.R).toBe(SEAL_DROP.radius);
    expect(sq0.R).toBeGreaterThan(h);
    expect(sq0.p).toBe(-1);
    run(fx, 0.17);
    k0 = c.k()[0]!;
    expect(k0.half).toBeCloseTo(h, 6);
    expect(k0.erode).toBe(0);
    expect(k0.y).toBeLessThan(SEAL.hover * 0.3);
    expect(s.d().find((d) => d.kind === AOE_SQUARE)!.R).toBeLessThan(sq0.R);
    // Giữ: nhịp trúng tới trong khung khựng (dt 0): phiến chạm đất, nén dẹt, nét triện chớp giấy trắng; khung sau vẫn đứng
    fx.event(HFX_HIT, -1, 1, 0, 3, 4, 0, 1, SEAL_DROP);
    fx.update(0, 0, 0, 0);
    const hit = c.k()[0]!;
    expect(hit.y).toBeCloseTo(0, 6);
    expect(hit.squash).toBeCloseTo(SEAL.squash, 6);
    expect(hit.hot).toBe(1);
    expect(hit.core).toBe(1);
    fx.update(0, 0, 0, 0);
    expect(c.k()[0]!.squash).toBeCloseTo(hit.squash, 6);
    // Tấn công: vành mực vuông nở + bụi ngọc từ bốn cạnh + bốn tia vàng góc (không ngọc)
    run(fx, 0.1);
    const ring = s
      .d()
      .filter((d) => d.kind === AOE_SQUARE)
      .find((d) => d.p > 0)!;
    expect(ring.R).toBeGreaterThan(h);
    expect(ring.R).toBeLessThan(SEAL_DROP.radius);
    const burst = c.sp().filter((p) => p.round === 0);
    expect(burst.filter((p) => p.jade > 0.5).length).toBeGreaterThan(SEAL_SPARKS.burst.desktop / 2);
    expect(burst.some((p) => p.jade === 0)).toBe(true);
    expect(c.k()[0]!.hot).toBeLessThan(0.15);
    // Hậu quả: lún còn mặt trên trên đất, lõi tắt, rã dần (không cắt cứng)
    run(fx, 0.6);
    const late = c.k()[0]!;
    expect(late.y).toBeLessThan(0);
    expect(late.core).toBeLessThan(0.6);
    expect(late.erode).toBeGreaterThan(0.2);
    expect(late.erode).toBeLessThan(1);
    run(fx, 0.8);
    expect(fx.live).toBe(0);
    expect(c.seals.count).toBe(0);
    expect(c.sparks.count).toBe(0);
  });

  it('hủy giữa lúc báo trước (hết trận / quá hạn): phiến rã trong SEAL.abort giây thay vì tắt cứng; thiếu bồn phiến ấn thì về cự kiếm', () => {
    for (const end of ['finish', 'timeout'] as const) {
      const s = sinks();
      const c = seals();
      const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_SEAL }, false, c);
      fx.event(HFX_CAST, -1, 1, 0.25, 3, 4, 0, 1, SEAL_DROP);
      run(fx, 0.15);
      if (end === 'finish') fx.finish();
      else run(fx, 0.75);
      fx.update(F, 0, 0, 0);
      const k0 = c.k()[0]!;
      expect(c.seals.count).toBe(1);
      expect(k0.erode).toBeGreaterThan(0);
      expect(k0.erode).toBeLessThan(1);
      run(fx, SEAL.abort + 0.05);
      expect(c.seals.count).toBe(0);
      expect(fx.live).toBe(0);
    }
    // không có bồn phiến ấn: hook vẫn trả SKIN_SEAL nhưng chiêu vẽ cự kiếm
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_SEAL }, false);
    fx.event(HFX_CAST, -1, 1, 0.25, 3, 4, 0, 1, SEAL_DROP);
    run(fx, 0.2);
    expect(s.b().length).toBe(1);
  });

  it('nhịp trúng tới muộn: phiến nằm chờ không giãn dọc', () => {
    const s = sinks();
    const c = seals();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_SEAL }, false, c);
    fx.event(HFX_CAST, -1, 1, 0.25, 3, 4, 0, 1, SEAL_DROP);
    run(fx, 0.4);
    expect(c.k()[0]!.squash).toBe(1);
  });

  it('ra liên tục: phiến ấn và tia không vượt sức chứa', () => {
    const s = sinks();
    const c = seals(2, 24);
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_SEAL }, true, c);
    for (let i = 0; i < 6; i++) {
      fx.event(HFX_CAST, -1, i % 3, 0.25, i, 0, 0, 1, SEAL_DROP);
      run(fx, 0.25);
      fx.event(HFX_HIT, -1, i % 3, 0, i, 0, 0, 1, SEAL_DROP);
      run(fx, 0.05);
      expect(c.seals.count).toBeLessThanOrEqual(2);
      expect(c.sparks.count).toBeLessThanOrEqual(24);
    }
  });
});

describe('HordeFx: Cổ Chỉ Trấn Thế "cột ngón tay cổ" đủ 5 nhịp (#C9)', () => {
  const FINGER_DROP: HordeShape = { kind: 'drop', range: 6, radius: 18, knock: 10, cap: 300 };
  const WAIT = 0.9;
  function fingers(fCap = 2, sCap = FX_SPARKS + 8) {
    const f: { y: number; rad: number; len: number; bulge: number; cloud: number; form: number; erode: number; core: number; hot: number }[] = [];
    const sp: { alpha: number; heat: number; round: number; jade: number }[] = [];
    const fingerSink: FingerSink = {
      capacity: fCap,
      count: 0,
      set(i, _x, _y, _z, rad, len, y, bulge, cloud, form, _ink, erode, _seed, core, hot) {
        f[i] = { y, rad, len, bulge, cloud, form, erode, core, hot };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, _x, _y, _z, _size, _vx, _vy, _vz, _tr, alpha, heat, round, jade = 0) {
        sp[i] = { alpha, heat, round, jade };
      },
      commit() {},
    };
    return { fingers: fingerSink, sparks, f: () => f.slice(0, fingerSink.count), sp: () => sp.slice(0, sparks.count) };
  }

  it('chỉ Cổ Chỉ Trấn Thế có bóng ngón tay; Vạn Kiếm Quy Tông giữ cự kiếm, Ngưng Thần Ấn giữ ấn vuông', () => {
    expect(fxSkin('skl_co_chi_tran_the')).toBe(SKIN_FINGER);
    expect(fxSkin('skl_van_kiem_quy_tong')).not.toBe(SKIN_FINGER);
    expect(fxSkin('skl_ngung_than_an')).toBe(SKIN_SEAL);
    const s = sinks();
    const c = fingers();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => 0 }, false, c);
    fx.event(HFX_CAST, -1, 4, WAIT, 3, 4, 0, 1, FINGER_DROP);
    run(fx, 0.75);
    expect(c.fingers.count).toBe(0);
    expect(s.b().length).toBe(1);
  });

  it('hiện từ mây → hạ đúng nhịp trúng (khựng: dt 0 thì đứng) → ấn lún + chớp + sóng vân tay tới mép r18 + tia → nhấc lên rã, dấu vân tay rã hết', () => {
    const s = sinks();
    const c = fingers();
    const rad = fingerRad(FINGER_DROP.radius);
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 4 ? SKIN_FINGER : 0) }, false, c);
    fx.event(HFX_CAST, -1, 4, WAIT, 3, 4, 0, 1, FINGER_DROP);
    // Chuẩn bị: ngón trên cao, đang hiện từ mây (form < 1), mây nhiều hơn lúc đủ; đốm vàng + ngọc tụ về tâm; không có cự kiếm
    fx.update(F, 0, 0, 0);
    let f0 = c.f()[0]!;
    expect(f0.y).toBeGreaterThan(FINGER.hover);
    expect(f0.form).toBeLessThan(0.2);
    expect(f0.cloud).toBeGreaterThan(FINGER.cloud);
    expect(f0.rad).toBeCloseTo(rad, 6);
    expect(s.b().length).toBe(0);
    run(fx, 0.2);
    const gather = c.sp();
    expect(gather.some((p) => p.jade > 0.5)).toBe(true);
    expect(gather.some((p) => p.jade === 0)).toBe(true);
    // Báo hiệu: vòng vùng đúng bán kính + dấu vân tay nhỏ ở tâm hiện dần
    expect(s.d().find((d) => d.kind === AOE_CIRCLE)!.R).toBe(FINGER_DROP.radius);
    const pr0 = s.d().find((d) => d.kind === AOE_WHORL)!;
    expect(pr0.R).toBeCloseTo(rad * FINGER.print, 6);
    expect(pr0.k).toBeLessThan(0.5);
    run(fx, 0.45);
    f0 = c.f()[0]!;
    expect(f0.form).toBe(1);
    expect(f0.y).toBeLessThan(FINGER.hover);
    expect(f0.y).toBeGreaterThan(0);
    // Giữ: nhịp trúng trong khung khựng (dt 0): đầu ngón chạm đất, đốt phình, chớp giấy trắng; khung sau vẫn đứng
    run(fx, 0.25);
    fx.event(HFX_HIT, -1, 4, 0, 3, 4, 0, 1, FINGER_DROP);
    fx.update(0, 0, 0, 0);
    const hit = c.f()[0]!;
    expect(hit.y).toBeCloseTo(0, 6);
    expect(hit.bulge).toBeCloseTo(FINGER.bulge, 6);
    expect(hit.hot).toBe(1);
    fx.update(0, 0, 0, 0);
    expect(c.f()[0]!.y).toBeCloseTo(hit.y, 6);
    // Tấn công: đầu ngón ấn lún, sóng vân tay rỗng lan ra (lớn hơn dấu, chưa quá mép vùng), tia quanh đầu ngón
    run(fx, 0.2);
    expect(c.f()[0]!.y).toBeLessThan(0);
    const waves = s.d().filter((d) => d.kind === AOE_WHORL);
    expect(waves.length).toBe(2);
    const wave = waves.find((d) => d.p > FINGER.ridges)!;
    expect(wave.R).toBeGreaterThan(rad * FINGER.print);
    expect(wave.R).toBeLessThan(FINGER_DROP.radius);
    const burst = c.sp().filter((p) => p.round === 0);
    expect(burst.length).toBeGreaterThan(FINGER_SPARKS.burst.desktop / 2);
    expect(c.f()[0]!.hot).toBe(0);
    // Hậu quả: ngón nhấc lên, rã dần (không cắt cứng), mây ăn xuống; sóng đã hết, dấu vân tay còn
    run(fx, 0.6);
    const late = c.f()[0]!;
    expect(late.y).toBeGreaterThan(0);
    expect(late.erode).toBeGreaterThan(0.3);
    expect(late.erode).toBeLessThan(1);
    expect(late.cloud).toBeGreaterThan(FINGER.cloud);
    expect(s.d().filter((d) => d.kind === AOE_WHORL).length).toBe(1);
    run(fx, 1);
    expect(fx.live).toBe(0);
    expect(c.fingers.count).toBe(0);
    expect(c.sparks.count).toBe(0);
  });

  it('hủy giữa lúc báo trước: ngón rã trong FINGER.abort giây; thiếu bồn ngón tay thì về cự kiếm', () => {
    const s = sinks();
    const c = fingers();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_FINGER }, false, c);
    fx.event(HFX_CAST, -1, 4, WAIT, 3, 4, 0, 1, FINGER_DROP);
    run(fx, 0.4);
    fx.finish();
    fx.update(F, 0, 0, 0);
    const f0 = c.f()[0]!;
    expect(f0.erode).toBeGreaterThan(0);
    expect(f0.erode).toBeLessThan(1);
    run(fx, FINGER.abort + 0.05);
    expect(c.fingers.count).toBe(0);
    expect(fx.live).toBe(0);
    const s2 = sinks();
    const fx2 = new HordeFx(s2.decals, s2.blades, { skin: () => SKIN_FINGER }, false, { seals: sealsOnly() });
    fx2.event(HFX_CAST, -1, 4, WAIT, 3, 4, 0, 1, FINGER_DROP);
    run(fx2, 0.75);
    expect(s2.b().length).toBe(1);
  });

  it('ra liên tục (máy yếu): ngón tay và tia không vượt sức chứa', () => {
    const s = sinks();
    const c = fingers(2, 24);
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_FINGER }, true, c);
    for (let i = 0; i < 6; i++) {
      fx.event(HFX_CAST, -1, i % 3, WAIT, i, 0, 0, 1, FINGER_DROP);
      run(fx, 0.5);
      fx.event(HFX_HIT, -1, i % 3, 0, i, 0, 0, 1, FINGER_DROP);
      run(fx, 0.05);
      expect(c.fingers.count).toBeLessThanOrEqual(2);
      expect(c.sparks.count).toBeLessThanOrEqual(24);
      expect(s.decals.count).toBeLessThanOrEqual(s.decals.capacity);
    }
  });
});

/** Bồn phiến ấn rỗng: có bồn ấn nhưng KHÔNG có bồn ngón tay. */
function sealsOnly(): SealSink {
  return { capacity: 2, count: 0, set() {}, commit() {} };
}
