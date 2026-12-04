import { describe, expect, it } from 'vitest';
import { HFX_CAST, HFX_END, HFX_HIT, type HordeShape } from '@dtl/shared';
import { AOE_CIRCLE, AOE_CRACK, AOE_FAN, AOE_PLUM, AOE_RECT, AOE_RING, AOE_SQUARE, AOE_WHORL } from '../../render/crowd/aoeFx';
import {
  CROWN,
  CROWN_SPARKS,
  DOME,
  DOME_BANDS,
  DOME_SPARKS,
  SKIN_DOME,
  domeLean,
  domeRho,
  SKIN_CROWN,
  MOON,
  SKIN_DEFAULT,
  moonFwd,
  moonR,
  moonRibbons,
  PLUM,
  SKIN_PLUM,
  plumIn,
  type PetalSink,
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
  SKIN_SKY,
  SKIN_STORM,
  SKY,
  SKY_SPARKS,
  SKY_SPLASH_EVERY,
  skyLean,
  STORM,
  STORM_SPARKS,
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

describe('HordeFx: Hô Phong Hoán Vũ "lốc mưa xiên" đủ 5 nhịp (#C11)', () => {
  const STORM_RAIN: HordeShape = { kind: 'rain', range: 8, radius: 6, ticks: 8, every: 0.5, mul: 1, cap: 20 };
  const WAIT = 0.36;
  function storm(rCap = 8, sCap = FX_SPARKS + 8) {
    const r: { R: number; theta: number; half: number; tail: number; erode: number; ink: number; core: number; sink: number; leanX: number; jade: number }[] = [];
    const sp: { x: number; y: number; z: number; vx: number; vy: number; alpha: number; round: number; jade: number }[] = [];
    const ribbons: RibbonSink = {
      capacity: rCap,
      count: 0,
      set(i, _x, _y, _z, R, theta, half, _seed, _sw, _head, tail, erode, ink, _a, _b, _c, _d, core, sink, _bleed, leanX = 0, _lz = 0, jade = 0) {
        r[i] = { R, theta, half, tail, erode, ink, core, sink, leanX, jade };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, x, y, z, _size, vx, vy, _vz, _tr, alpha, _heat, round, jade = 0) {
        sp[i] = { x, y, z, vx, vy, alpha, round, jade };
      },
      commit() {},
    };
    return { ribbons, sparks, r: () => r.slice(0, ribbons.count), sp: () => sp.slice(0, sparks.count) };
  }
  const hitAll = (fx: HordeFx, from: number, to: number, ki = 2) => {
    for (let v = from; v < to; v++) {
      fx.event(HFX_HIT, 0, ki, v, 3, 4, 1, 0, STORM_RAIN);
      if (v + 1 >= STORM_RAIN.ticks) fx.event(HFX_END, 0, ki, v, 3, 4, 1, 0, STORM_RAIN);
      else run(fx, STORM_RAIN.every);
    }
  };

  it('chỉ Hô Phong Hoán Vũ có bóng lốc mưa; Thiên Kiếm Vũ giữ mưa kiếm', () => {
    expect(fxSkin('skl_ho_phong_hoan_vu')).toBe(SKIN_STORM);
    expect(fxSkin('skl_thien_kiem_vu')).not.toBe(SKIN_STORM);
    const s = sinks();
    const c = storm();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => 0 }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 3, 4, 1, 0, STORM_RAIN);
    run(fx, WAIT);
    expect(c.ribbons.count).toBe(0);
    expect(s.b().length).toBe(RAIN_SWORDS.desktop);
  });

  it('phễu hiện dưới lên → khựng đứng → mưa ngọc xiên + giọt bắn + gợn mực mỗi nhịp → tạnh, phễu nhấc lên rã hết', () => {
    const s = sinks();
    const c = storm();
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 2 ? SKIN_STORM : 0) }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 3, 4, 1, 0, STORM_RAIN);
    // Chuẩn bị: năm dải phễu nghiêng (gió theo hướng ngắm, x dương), ngọc; dải trên còn ẩn (rã ngược), phễu hẹp; đốm tụ; KHÔNG có kiếm
    fx.update(F, 0, 0, 0);
    let rb = c.r();
    expect(rb.length).toBe(STORM.bands.length);
    expect(rb.every((r) => r.half === Math.PI && r.jade === STORM.jade && r.leanX === STORM.lean)).toBe(true);
    expect(rb[2]!.erode).toBe(1);
    expect(rb[0]!.R).toBeLessThan(STORM_RAIN.radius);
    run(fx, 0.1);
    expect(c.sp().some((p) => p.round === 0 && p.jade > 0.5)).toBe(true);
    expect(s.b().length).toBe(0);
    // Báo hiệu: vòng vùng trúng đúng bán kính; phễu gần đủ, dải trên đang hiện, chỉ ngọc sáng dần
    expect(s.d().find((d) => d.kind === AOE_CIRCLE)!.R).toBe(STORM_RAIN.radius);
    run(fx, WAIT - 0.1 - F);
    rb = c.r();
    expect(rb[0]!.erode).toBe(0);
    expect(rb[2]!.erode).toBeLessThan(0.5);
    expect(rb[0]!.core).toBeGreaterThan(0.7);
    // Giữ: nhịp đầu trong khung khựng (dt 0): phễu bật phình, mưa đã ở giữa không trung; khung sau vẫn đứng
    fx.event(HFX_HIT, 0, 2, 0, 3, 4, 1, 0, STORM_RAIN);
    fx.update(0, 0, 0, 0);
    const hit = c.r();
    expect(hit[0]!.R).toBeCloseTo(STORM_RAIN.radius * STORM.bulge, 6);
    expect(hit[0]!.core).toBe(1);
    const rain0 = c.sp().filter((p) => p.vy === -STORM.fallV);
    expect(rain0.length).toBeGreaterThan(0);
    fx.update(0, 0, 0, 0);
    expect(c.r()[1]!.theta).toBeCloseTo(hit[1]!.theta, 9);
    // Tấn công: vệt mưa xiên theo gió (vx trung bình > 0), giọt bắn ngọc ở chỗ chạm, gợn mực tròn trong vùng
    run(fx, 0.2);
    const streaks = c.sp().filter((p) => p.vy === -STORM.fallV);
    expect(streaks.length).toBeGreaterThan(3);
    expect(streaks.reduce((a, p) => a + p.vx, 0) / streaks.length).toBeGreaterThan(1);
    expect(streaks.every((p) => Math.hypot(p.x - 3, p.z - 4) < STORM_RAIN.radius + 4)).toBe(true);
    expect(c.sp().some((p) => p.vy > 0 && p.jade > 0.5)).toBe(true);
    // lớp mực của mưa: mỗi vệt ngọc có một nét mực trộn thường trên lưới lưỡi kiếm (không có kiếm)
    expect(s.b().length).toBeGreaterThan(0);
    expect(s.b().every((b) => b.ay < -0.8)).toBe(true);
    const ring = s.d().find((d) => d.kind === AOE_RING)!;
    expect(ring.R).toBeGreaterThan(STORM_RAIN.radius * 0.15);
    expect(ring.R).toBeLessThan(STORM_RAIN.radius);
    expect(c.r()[0]!.R).toBeCloseTo(STORM_RAIN.radius, 1);
    // mưa liên tục qua các nhịp (không có quãng trống giữa nhịp)
    run(fx, 0.3 - F);
    for (let v = 1; v < 4; v++) {
      fx.event(HFX_HIT, 0, 2, v, 3, 4, 1, 0, STORM_RAIN);
      for (let t = 0; t < STORM_RAIN.every - 1e-9; t += 0.1) {
        run(fx, 0.1);
        expect(c.sp().filter((p) => p.vy === -STORM.fallV).length).toBeGreaterThan(0);
      }
    }
    hitAll(fx, 4, STORM_RAIN.ticks);
    // Hậu quả: phễu nhấc lên, rã dần (không cắt cứng), lõi tắt; mưa thưa dần rồi tạnh
    run(fx, STORM.out * 0.5);
    const late = c.r();
    expect(late[0]!.sink).toBeGreaterThan(0);
    expect(late[0]!.erode).toBeGreaterThan(0.3);
    expect(late[0]!.erode).toBeLessThan(1);
    expect(late[0]!.core).toBeLessThan(0.3);
    run(fx, STORM.out);
    expect(fx.live).toBe(0);
    expect(c.ribbons.count).toBe(0);
    run(fx, 0.6);
    expect(c.sparks.count).toBe(0);
  });

  it('hủy giữa lúc báo trước: phễu rã trong STORM.abort giây; thiếu bồn dải lụa thì về mưa kiếm', () => {
    const s = sinks();
    const c = storm();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_STORM }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 3, 4, 1, 0, STORM_RAIN);
    run(fx, 0.2);
    fx.finish();
    fx.update(F, 0, 0, 0);
    const r0 = c.r()[0]!;
    expect(r0.erode).toBeGreaterThan(0);
    expect(r0.erode).toBeLessThan(1);
    run(fx, STORM.abort + 0.05);
    expect(c.ribbons.count).toBe(0);
    expect(fx.live).toBe(0);
    const s2 = sinks();
    const fx2 = new HordeFx(s2.decals, s2.blades, { skin: () => SKIN_STORM }, false, { seals: sealsOnly() });
    fx2.event(HFX_CAST, -1, 2, WAIT, 3, 4, 1, 0, STORM_RAIN);
    run(fx2, WAIT);
    expect(s2.b().length).toBe(RAIN_SWORDS.desktop);
  });

  it('hết trận giữa cơn mưa: vệt hẹn trước bỏ, vệt đang rơi chạm đất xong là tạnh; máy yếu không có gợn mực', () => {
    const s = sinks();
    const c = storm();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_STORM }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 3, 4, 1, 0, STORM_RAIN);
    run(fx, WAIT);
    fx.event(HFX_HIT, 0, 2, 0, 3, 4, 1, 0, STORM_RAIN);
    run(fx, 0.1);
    fx.finish();
    run(fx, STORM.fall * 1.2 + 0.05);
    expect(c.sp().filter((p) => p.vy === -STORM.fallV).length).toBe(0);
    expect(s.b().length).toBe(0);
    const s2 = sinks();
    const c2 = storm();
    const lo = new HordeFx(s2.decals, s2.blades, { skin: () => SKIN_STORM }, true, c2);
    lo.event(HFX_CAST, -1, 2, WAIT, 3, 4, 1, 0, STORM_RAIN);
    run(lo, WAIT);
    lo.event(HFX_HIT, 0, 2, 0, 3, 4, 1, 0, STORM_RAIN);
    run(lo, 0.2);
    expect(s2.d().some((d) => d.kind === AOE_RING)).toBe(false);
    expect(c2.r().length).toBe(STORM.bands.length);
  });

  it('ra liên tục (máy yếu) cùng quạt: dải lụa, tia và vết không vượt sức chứa', () => {
    const s = sinks();
    const c = storm(8, 40);
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 2 ? SKIN_STORM : 0) }, true, c);
    for (let i = 0; i < 3; i++) {
      fx.event(HFX_CAST, -1, 2, WAIT, i, 0, 1, 0, STORM_RAIN);
      fx.event(HFX_CAST, -1, 0, 0.3, 0, 0, 0, 1, FAN);
      run(fx, 0.3);
      fx.event(HFX_HIT, -1, 0, 0, 0, 0, 0, 1, FAN);
      run(fx, WAIT - 0.3);
      hitAll(fx, 0, 3);
      expect(c.ribbons.count).toBeLessThanOrEqual(8);
      expect(c.sparks.count).toBeLessThanOrEqual(40);
      expect(s.decals.count).toBeLessThanOrEqual(s.decals.capacity);
    }
    expect(STORM_SPARKS.rain.low).toBeLessThan(STORM_SPARKS.rain.desktop);
  });
});

describe('HordeFx: Mai Hoa Phong Ấn "hoa mai năm cánh" đủ 5 nhịp (#C14)', () => {
  const PLUM_ORBIT: HordeShape = { kind: 'orbit', radius: 3.5, width: 0.9, swords: 6, spin: 5.4, dur: 5, every: 0.2, entEvery: 5, mul: 0.35, knock: 3, cap: 12 };
  const WAIT = 0.2;
  function petals(pCap = 15, sCap = FX_SPARKS + 8) {
    const p: { x: number; y: number; z: number; len: number; ay: number; ny: number; erode: number; core: number; hot: number; jade: number }[] = [];
    const sp: { vx: number; vy: number; vz: number; round: number; jade: number }[] = [];
    const petalSink: PetalSink = {
      capacity: pCap,
      count: 0,
      set(i, x, y, z, len, _ax, ay, _az, _cup, _nx, ny, _nz, _curl, _ink, erode, _seed, core, hot, jade) {
        p[i] = { x, y, z, len, ay, ny, erode, core, hot, jade };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, _x, _y, _z, _size, vx, vy, vz, _tr, _alpha, _heat, round, jade = 0) {
        sp[i] = { vx, vy, vz, round, jade };
      },
      commit() {},
    };
    return { petals: petalSink, sparks, p: () => p.slice(0, petalSink.count), sp: () => sp.slice(0, sparks.count) };
  }
  const ticks = (fx: HordeFx, from: number, to: number, ki = 2) => {
    for (let v = from; v < to; v++) {
      fx.event(HFX_HIT, 0, ki, v, 0, 0, 0, 1, PLUM_ORBIT);
      run(fx, PLUM_ORBIT.every);
    }
  };

  it('chỉ Mai Hoa Phong Ấn có bóng hoa mai; Phi Kiếm Truy Hồn giữ vòng kiếm xoay', () => {
    expect(fxSkin('skl_mai_hoa_phong_an')).toBe(SKIN_PLUM);
    expect(fxSkin('skl_phi_kiem_truy_hon')).not.toBe(SKIN_PLUM);
    const s = sinks();
    const c = petals();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => 0 }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, PLUM_ORBIT);
    run(fx, 0.1);
    expect(c.petals.count).toBe(0);
    expect(s.b().length).toBe(PLUM_ORBIT.swords);
  });

  it('nụ hiện ở ngực → hé → khựng đứng → bung phủ dải trúng, vòng nghiêng xoay + gợn mực + phấn → cánh rơi nằm đất, rã; ấn hoa mai in rồi rã hết', () => {
    const s = sinks();
    const c = petals();
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 2 ? SKIN_PLUM : 0) }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, PLUM_ORBIT);
    // Chuẩn bị: năm cánh nụ khép (trục gần đứng), sát người, đang hiện (rã ngược); đốm tụ ngọc + vàng; không có kiếm xoay
    fx.update(F, 0, 0, 0);
    let pp = c.p();
    expect(pp.length).toBe(PLUM.petals);
    expect(pp.every((p) => p.ay > 0.85 && Math.hypot(p.x, p.z) < 0.5 && p.y > 1)).toBe(true);
    expect(pp[0]!.erode).toBeGreaterThan(0.5);
    expect(s.b().length).toBe(0);
    run(fx, 0.06);
    expect(c.sp().some((p) => p.round === 0 && p.jade > 0.5)).toBe(true);
    expect(c.sp().some((p) => p.jade === 0)).toBe(true);
    // Báo hiệu: vành dải trúng; nụ hé (trục ngả ra), đã hiện đủ
    run(fx, WAIT - 0.06 - 2 * F);
    pp = c.p();
    expect(s.d().find((d) => d.kind === AOE_RING)!.R).toBeGreaterThan(PLUM_ORBIT.radius);
    expect(pp[0]!.erode).toBe(0);
    expect(pp[0]!.ay).toBeLessThan(0.85);
    // Giữ: nhịp đầu trong khung khựng (dt 0): đầu cánh chớp giấy trắng, hoa đứng yên
    fx.event(HFX_HIT, 0, 2, 0, 0, 0, 0, 1, PLUM_ORBIT);
    fx.update(0, 0, 0, 0);
    const hit = c.p();
    expect(hit[0]!.hot).toBe(1);
    fx.update(0, 0, 0, 0);
    expect(c.p()[1]!.x).toBeCloseTo(hit[1]!.x, 9);
    // Tấn công: cánh bung phủ đúng dải trúng (gốc ở r − width, dài 2·width), vòng nghiêng (cánh không cùng độ cao), gợn mực, phấn bắn ra
    run(fx, 0.12);
    expect(s.d().some((d) => d.kind === AOE_RING && d.R < PLUM_ORBIT.radius)).toBe(true);
    expect(c.sp().filter((p) => p.round === 0 && Math.hypot(p.vx, p.vz) > 5).length).toBeGreaterThan(5);
    ticks(fx, 1, 5);
    pp = c.p();
    for (const p of pp) {
      expect(Math.hypot(p.x, p.z)).toBeCloseTo(plumIn(PLUM_ORBIT), 0);
      // đầu cánh chạm đúng mép ngoài dải trúng
      expect(plumIn(PLUM_ORBIT) + p.len).toBeCloseTo(PLUM_ORBIT.radius + PLUM_ORBIT.width, 1);
      expect(p.hot).toBe(0);
    }
    const ys = pp.map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.3);
    expect(Math.min(...ys)).toBeGreaterThan(0.1);
    // hoa xoay theo giây hình
    const a0 = Math.atan2(pp[0]!.x, pp[0]!.z);
    run(fx, 0.1);
    expect(Math.atan2(c.p()[0]!.x, c.p()[0]!.z)).not.toBeCloseTo(a0, 2);
    // Hậu quả: cánh rơi nằm phẳng sát đất, trôi ra ngoài, rã dần (không cắt cứng); ấn hoa mai in đúng tâm
    fx.event(HFX_END, 0, 2, 25, 0, 0, 0, 1, PLUM_ORBIT);
    run(fx, PLUM.fall + PLUM.stagger * 5);
    pp = c.p();
    expect(pp.every((p) => p.y < 0.2 && p.ny > 0.95)).toBe(true);
    expect(Math.hypot(pp[0]!.x, pp[0]!.z)).toBeGreaterThan(plumIn(PLUM_ORBIT) + 0.3);
    expect(pp[0]!.erode).toBeGreaterThan(0);
    expect(pp[0]!.erode).toBeLessThan(1);
    const print = s.d().find((d) => d.kind === AOE_PLUM)!;
    expect(print.R).toBeCloseTo(PLUM_ORBIT.radius + PLUM_ORBIT.width + PLUM.drift, 6);
    expect(print.e).toBe(0);
    expect(s.d().some((d) => d.kind === AOE_RING)).toBe(false);
    run(fx, 0.6);
    expect(s.d().find((d) => d.kind === AOE_PLUM)!.e).toBeGreaterThan(0.2);
    run(fx, PLUM.out);
    expect(fx.live).toBe(0);
    expect(c.petals.count).toBe(0);
    expect(s.decals.count).toBe(0);
  });

  it('hủy giữa lúc báo trước: nụ rã trong PLUM.abort giây; thiếu bồn cánh thì về vòng kiếm', () => {
    const s = sinks();
    const c = petals();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_PLUM }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, PLUM_ORBIT);
    run(fx, 0.15);
    fx.finish();
    fx.update(F, 0, 0, 0);
    const p0 = c.p()[0]!;
    expect(p0.erode).toBeGreaterThan(0);
    expect(p0.erode).toBeLessThan(1);
    run(fx, PLUM.abort + 0.05);
    expect(c.petals.count).toBe(0);
    expect(fx.live).toBe(0);
    const s2 = sinks();
    const fx2 = new HordeFx(s2.decals, s2.blades, { skin: () => SKIN_PLUM }, false, { seals: sealsOnly() });
    fx2.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, PLUM_ORBIT);
    run(fx2, 0.1);
    expect(s2.b().length).toBe(PLUM_ORBIT.swords);
  });

  it('ra liên tục (máy yếu): cánh, tia và vết không vượt sức chứa; máy yếu không có gợn mực', () => {
    const s = sinks();
    const c = petals(15, 24);
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_PLUM }, true, c);
    for (let i = 0; i < 6; i++) {
      fx.event(HFX_CAST, -1, i % 3, WAIT, i, 0, 0, 1, PLUM_ORBIT);
      run(fx, WAIT);
      fx.event(HFX_HIT, i % 3, i % 3, 0, i, 0, 0, 1, PLUM_ORBIT);
      run(fx, 0.1);
      expect(s.d().filter((d) => d.kind === AOE_RING && d.R < PLUM_ORBIT.radius).length).toBe(0);
      ticks(fx, 1, 3, i % 3);
      expect(c.petals.count).toBeLessThanOrEqual(15);
      expect(c.sparks.count).toBeLessThanOrEqual(24);
      expect(s.decals.count).toBeLessThanOrEqual(s.decals.capacity);
    }
  });
});

describe('HordeFx: Kiếm Khí Trảm "ba trăng đứng nối đuôi" đủ 5 nhịp (#C17)', () => {
  const WAIT = 0.28;
  function moon(rCap = 20, sCap = FX_SPARKS + 8) {
    const r: { x: number; y: number; z: number; R: number; theta: number; erode: number; ink: number; core: number; sink: number; stand: number; sw: number }[] = [];
    const sp: { x: number; z: number; round: number }[] = [];
    const ribbons: RibbonSink = {
      capacity: rCap,
      count: 0,
      set(i, x, y, z, R, theta, _half, _seed, sw, _head, _tail, erode, ink, _a, _b, _c, _d, core, sink, _bleed, _lx = 0, _lz = 0, _jade = 0, stand = 0) {
        r[i] = { x, y, z, R, theta, erode, ink, core, sink, stand, sw };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, x, _y, z, _size, _vx, _vy, _vz, _tr, _alpha, _heat, round) {
        sp[i] = { x, z, round };
      },
      commit() {},
    };
    return { ribbons, sparks, r: () => r.slice(0, ribbons.count), sp: () => sp.slice(0, sparks.count) };
  }
  /** Ba lưỡi rời gốc (2, 3) cách nhau `gap`, hướng +x. */
  const launch = (fx: HordeFx) => {
    for (let w = 0; w < LINE.waves; w++) {
      fx.event(HFX_HIT, w, 3, w, 2, 3, 1, 0, LINE);
      if (w + 1 < LINE.waves) run(fx, LINE.kind === 'line' ? LINE.gap : 0, 50, 50);
    }
  };
  const T = LINE.kind === 'line' ? LINE.len / LINE.speed : 0;

  it('mọi chiêu line nhận bóng trăng đứng khi có bồn dải lụa; thiếu bồn thì giữ lưỡi trăng phẳng', () => {
    const s = sinks();
    const c = moon();
    const fx = new HordeFx(s.decals, s.blades, {}, false, c);
    fx.event(HFX_CAST, -1, 3, WAIT, 2, 3, 1, 0, LINE);
    fx.update(F, 2, 3, 0);
    expect(c.ribbons.count).toBe(1);
    expect(c.r()[0]!.stand).toBe(1);
    // bóng riêng theo mã chiêu không đổi: lưỡi trăng không lấy bóng của chiêu nào khác
    expect(fxSkin('skl_kiem_khi_tram')).toBe(SKIN_DEFAULT);
  });

  it('trồi lên ở Chuẩn bị → khựng đứng → ba lưỡi bay đúng tốc độ + bóng lưu + rãnh mực + tia + gợn → dừng cuối tầm, lún, rã hết', () => {
    const s = sinks();
    const c = moon();
    const fx = new HordeFx(s.decals, s.blades, {}, false, c);
    fx.event(HFX_CAST, -1, 3, WAIT, 2, 3, 1, 0, LINE);
    // Chuẩn bị: một lưỡi nhỏ trước người, còn chìm + rã ngược; đốm tụ về ngực; dải báo hiệu đúng hình
    fx.update(F, 2, 3, 0);
    let r0 = c.r()[0]!;
    expect(r0.R).toBeLessThan(moonR(1.5));
    expect(r0.erode).toBeGreaterThan(0.5);
    expect(r0.x).toBeGreaterThan(2);
    expect(r0.y).toBeLessThan(MOON.y);
    run(fx, 0.1, 2, 3);
    expect(c.sp().some((p) => p.round === 0)).toBe(true);
    expect(s.d().find((d) => d.kind === AOE_RECT)!.R).toBe(8);
    run(fx, WAIT - 0.1 - F, 2, 3);
    r0 = c.r()[0]!;
    expect(r0.erode).toBeLessThan(0.05);
    expect(r0.R).toBeCloseTo(moonR(1.5), 6);
    // Giữ: nhịp đầu trong khung khựng (dt 0): lưỡi đầu rời đúng chỗ đã trồi lên (không giật lùi), phình + lõi đầy; khung sau vẫn đứng
    const fwd = moonFwd(1.5);
    const formX = r0.x;
    fx.event(HFX_HIT, 0, 3, 0, 2, 3, 1, 0, LINE);
    fx.update(0, 50, 50, 0);
    const hit = c.r();
    expect(hit.length).toBe(1);
    expect(hit[0]!.R).toBeCloseTo(moonR(1.5) * (1 + MOON.pop), 6);
    expect(hit[0]!.core).toBe(1);
    expect(hit[0]!.x).toBeCloseTo(formX, 6);
    expect(hit[0]!.x).toBeCloseTo(2 + fwd, 6);
    expect(hit[0]!.z).toBe(3);
    fx.update(0, 50, 50, 0);
    expect(c.r()[0]!.x).toBeCloseTo(2 + fwd, 6);
    // gợn mực ở gốc
    expect(s.d().some((d) => d.kind === AOE_RING && d.x === 2 && d.z === 3)).toBe(true);
    // Tấn công: lưỡi đầu bay đúng quãng mô phỏng; bóng lưu trễ phía sau (cùng hướng, lõi yếu hơn); rãnh mực theo lưỡi đầu
    run(fx, 0.2, 50, 50);
    const lead = c.r().filter((r) => r.ink > 0.5)[0]!;
    expect(lead.x).toBeCloseTo(2 + fwd + 0.2 * LINE.speed, 1);
    expect(lead.theta).toBeCloseTo(Math.PI / 2, 6);
    const ghosts = c.r().filter((r) => r.ink < 0.5);
    expect(ghosts.length).toBe(MOON.ghosts.length);
    expect(ghosts.every((g) => g.x < lead.x && g.core < lead.core)).toBe(true);
    const groove = s.b()[0]!;
    expect(s.b().length).toBe(1);
    expect([groove.x, groove.z, groove.ax]).toEqual([2, 3, 1]);
    expect(groove.len).toBeCloseTo(fwd + 0.2 * LINE.speed, 1);
    expect(c.sp().length).toBeGreaterThan(0);
    for (let w = 1; w < LINE.waves; w++) {
      fx.event(HFX_HIT, w, 3, w, 2, 3, 1, 0, LINE);
      run(fx, 0.05, 50, 50);
    }
    // ba lưỡi đổi chiều nét xen kẽ, không lưỡi nào vượt tầm
    const blades = c.r().filter((r) => r.ink > 0.5);
    expect(blades.length).toBe(LINE.waves);
    expect(new Set(blades.map((b) => b.sw)).size).toBe(2);
    run(fx, T, 50, 50);
    for (const r of c.r()) expect(r.x).toBeLessThanOrEqual(2 + LINE.len + 1e-6);
    // Hậu quả: lưỡi dừng cuối tầm thì lún + rã (không cắt cứng); rãnh mực đủ dải
    const late = c.r().filter((r) => r.erode > 0 && r.ink > 0.5);
    expect(late.length).toBeGreaterThan(0);
    expect(late.every((r) => r.sink <= 0 && r.erode < 1)).toBe(true);
    expect(s.b()[0]!.len).toBeCloseTo(LINE.len, 1);
    for (let w = 0; w < LINE.waves; w++) fx.event(HFX_END, w, 3, 0, 0, 0, 1, 0, LINE);
    run(fx, MOON.out * 0.5, 50, 50);
    expect(s.b()[0]!.dissolve).toBeGreaterThan(0.3);
    expect(s.b()[0]!.dissolve).toBeLessThan(1);
    run(fx, MOON.out, 50, 50);
    expect(fx.live).toBe(0);
    expect(c.ribbons.count).toBe(0);
    expect(s.blades.count).toBe(0);
  });

  it('hủy giữa lúc báo trước: lưỡi trồi rã trong MOON.abort giây', () => {
    const s = sinks();
    const c = moon();
    const fx = new HordeFx(s.decals, s.blades, {}, false, c);
    fx.event(HFX_CAST, -1, 3, WAIT, 2, 3, 1, 0, LINE);
    run(fx, 0.2, 2, 3);
    fx.finish();
    fx.update(F, 2, 3, 0);
    expect(c.r()[0]!.erode).toBeGreaterThan(0);
    run(fx, MOON.abort + 0.05, 2, 3);
    expect(c.ribbons.count).toBe(0);
    expect(fx.live).toBe(0);
  });

  it('bồn dải lụa chật: đủ ba lưỡi chính, bóng lưu bị bỏ trước', () => {
    const s = sinks();
    const c = moon(4);
    const fx = new HordeFx(s.decals, s.blades, {}, false, c);
    fx.event(HFX_CAST, -1, 3, WAIT, 2, 3, 1, 0, LINE);
    run(fx, WAIT, 2, 3);
    launch(fx);
    run(fx, 0.1, 50, 50);
    expect(c.ribbons.count).toBe(4);
    expect(c.r().filter((r) => r.ink > 0.5).length).toBe(LINE.kind === 'line' ? LINE.waves : 0);
  });

  it('ra liên tục chồng nhau (máy yếu và desktop): dải lụa, tia, lưỡi, vết không vượt sức chứa; máy yếu ít bóng lưu, không gợn', () => {
    for (const low of [false, true]) {
      const s = sinks();
      const c = moon(20, 40);
      const fx = new HordeFx(s.decals, s.blades, {}, low, c);
      for (let i = 0; i < 4; i++) {
        fx.event(HFX_CAST, -1, 3, WAIT, i, 0, 1, 0, LINE);
        run(fx, WAIT);
        launch(fx);
        run(fx, 0.2);
        expect(c.ribbons.count).toBeLessThanOrEqual(20);
        expect(c.sparks.count).toBeLessThanOrEqual(40);
        expect(s.decals.count).toBeLessThanOrEqual(s.decals.capacity);
        if (low) expect(s.d().some((d) => d.kind === AOE_RING)).toBe(false);
      }
      // bóng lưu ghi SAU mọi lưỡi chính: bồn chật thì mất bóng lưu, không mất lưỡi
      expect(moonRibbons(LINE.kind === 'line' ? LINE.waves : 0, low)).toBe(low ? 6 : 9);
    }
  });
});

/** Bồn phiến ấn rỗng: có bồn ấn nhưng KHÔNG có bồn ngón tay. */
function sealsOnly(): SealSink {
  return { capacity: 2, count: 0, set() {}, commit() {} };
}

describe('HordeFx: Thiên Kiếm Vũ "kim trời từ ấn mây" đủ 5 nhịp (#C25)', () => {
  const WAIT = 0.42;
  function sky(rCap = 20, sCap = FX_SPARKS + 8) {
    const r: {
      x: number;
      z: number;
      R: number;
      theta: number;
      head: number;
      erode: number;
      core: number;
      sink: number;
      yIn: number;
      yOut: number;
      leanZ: number;
      jade: number;
    }[] = [];
    const sp: { y: number; vy: number; heat: number; round: number }[] = [];
    const ribbons: RibbonSink = {
      capacity: rCap,
      count: 0,
      set(i, x, _y, z, R, theta, _half, _seed, _sw, head, _tail, erode, _ink, _ri, _ro, yIn, yOut, core, sink, _bleed, _lx = 0, leanZ = 0, jade = 0) {
        r[i] = { x, z, R, theta, head, erode, core, sink, yIn, yOut, leanZ, jade };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, _x, y, _z, _size, _vx, vy, _vz, _tr, _alpha, heat, round) {
        sp[i] = { y, vy, heat, round };
      },
      commit() {},
    };
    return { ribbons, sparks, r: () => r.slice(0, ribbons.count), sp: () => sp.slice(0, sparks.count) };
  }

  it('chỉ Thiên Kiếm Vũ có bóng ấn mây; Hô Phong Hoán Vũ giữ lốc mưa; thiếu bồn dải lụa thì về mưa kiếm cũ', () => {
    expect(fxSkin('skl_thien_kiem_vu')).toBe(SKIN_SKY);
    expect(fxSkin('skl_ho_phong_hoan_vu')).toBe(SKIN_STORM);
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_SKY }, false, { seals: sealsOnly() });
    fx.event(HFX_CAST, -1, 1, WAIT, 3, 4, 1, 0, RAIN);
    run(fx, WAIT);
    expect(s.b().length).toBe(RAIN_SWORDS.desktop);
    // mưa kiếm cũ rơi gần thẳng đứng (không trượt về camera)
    expect(s.b().every((b) => Math.abs(b.az) < 0.2 && b.ay < -0.9)).toBe(true);
  });

  it('ấn vẽ vòng ở Chuẩn bị → khựng đứng → kiếm rơi xuyên ấn, cắm tóe mực + tia, ấn nhún mỗi nhịp → ấn nhấc lên rã hết', () => {
    const s = sinks();
    const c = sky();
    const splash: [number, number][] = [];
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 1 ? SKIN_SKY : 0), splash: (x, z) => void splash.push([x, z]) }, false, c);
    fx.update(F, 0, 0, 0);
    fx.event(HFX_CAST, -1, 1, WAIT, 3, 4, 1, 0, RAIN);
    // Chuẩn bị: mây hiện trước, vòng vàng đang được cọ vẽ (đầu nét < 1), dải nằm ngang ở độ cao ấn, trượt về camera (+z); đốm tụ bốc từ ngực lên
    run(fx, 0.08);
    let rb = c.r();
    expect(rb.length).toBeGreaterThanOrEqual(2);
    expect(rb.every((r) => r.yIn === r.yOut && r.yIn > SKY.h - 1 && r.leanZ === SKY.lean && r.jade === 0)).toBe(true);
    expect(rb[1]!.head).toBeGreaterThan(0);
    expect(rb[1]!.head).toBeLessThan(1);
    expect(rb.every((r) => r.x === 3 && r.z === 4)).toBe(true);
    expect(c.sp().filter((p) => p.round === 0 && p.y > 1.4).length).toBeGreaterThan(0);
    expect(s.b().length).toBe(0);
    // Báo hiệu: đủ ba vòng, vòng vàng vẽ xong, lõi sáng dần; vòng vùng trúng đúng bán kính; kiếm rơi từ trong vòng ấn theo đường trượt về camera
    run(fx, WAIT - 0.08 - 2 * F);
    rb = c.r();
    expect(rb.length).toBe(SKY.rings.length);
    expect(rb[1]!.head).toBe(1);
    expect(rb[1]!.core).toBeGreaterThan(0.6);
    expect(s.d().find((d) => d.kind === AOE_CIRCLE)!.R).toBe(RAIN.radius);
    const falling = s.b();
    expect(falling.length).toBe(RAIN_SWORDS.desktop);
    for (const b of falling) {
      // rơi chủ yếu dọc, nghiêng về camera (+z → trục kiếm z âm): đường trượt nằm trong mặt phẳng y–z nên trên màn vẫn thẳng đứng
      expect(b.ay).toBeLessThan(-0.75);
      expect(b.az).toBeLessThan(0);
      // chuôi nằm trong cột ấn (quanh tâm ấn đã trượt về camera theo độ cao), co dần lên phía ấn
      expect(Math.hypot(b.x - 3, b.z - (4 + SKY.lean * b.y))).toBeLessThan(RAIN.radius * (1 - (1 - SKY.spread) * Math.min(1, b.y / (SKY.h + SKY.over))) + 0.6);
    }
    run(fx, 2 * F);
    // Giữ: nhịp đầu trong khung khựng (dt 0): ấn chớp, chưa nhún, tia vàng bắn ngang từ vành; khung sau vẫn đứng
    fx.event(HFX_HIT, 0, 1, 0, 3, 4, 1, 0, RAIN);
    fx.update(0, 0, 0, 0);
    const hold = c.r();
    expect(hold[1]!.core).toBe(1);
    expect(hold[1]!.sink).toBeCloseTo(0, 9);
    expect(c.sp().some((p) => p.heat > 0.7 && p.y > SKY.h - 1)).toBe(true);
    fx.update(0, 0, 0, 0);
    expect(c.r()[1]!.theta).toBeCloseTo(hold[1]!.theta, 9);
    // Tấn công: mỗi kiếm cắm đúng một lần tóe mực trong vùng + tia bật lên; ấn nhún xuống
    run(fx, 0.1);
    expect(splash.length).toBe(RAIN_SWORDS.desktop / SKY_SPLASH_EVERY.desktop);
    expect(splash.every(([x, z]) => Math.hypot(x - 3, z - 4) <= RAIN.radius)).toBe(true);
    expect(c.sp().some((p) => p.vy > 0 && p.y < 2)).toBe(true);
    expect(c.r()[1]!.sink).toBeLessThan(0);
    const n0 = splash.length;
    run(fx, 0.1);
    expect(splash.length).toBe(n0);
    for (let v = 1; v < RAIN.ticks; v++) {
      run(fx, v === 1 ? 0.1 : 0.3);
      fx.event(HFX_HIT, 0, 1, v, 3, 4, 1, 0, RAIN);
    }
    run(fx, 0.3);
    fx.event(HFX_END, 0, 1, 3, 3, 4, 1, 0, RAIN);
    expect(splash.length).toBe((RAIN_SWORDS.desktop * RAIN.ticks) / SKY_SPLASH_EVERY.desktop);
    // Hậu quả: ấn nhấc lên, rã dần (không cắt cứng), lõi tắt dần
    run(fx, SKY.out * 0.5);
    const late = c.r();
    expect(late[1]!.sink).toBeGreaterThan(0);
    expect(late[1]!.erode).toBeGreaterThan(0.3);
    expect(late[1]!.erode).toBeLessThan(1);
    expect(late[1]!.core).toBeLessThan(0.3);
    run(fx, SKY.out + 0.6);
    expect(fx.live).toBe(0);
    expect(c.ribbons.count).toBe(0);
    expect(s.blades.count).toBe(0);
  });

  it('vùng ở nửa xa khung (phía bắc người chơi): ấn trượt về camera nhiều hơn để không lọt mép trên', () => {
    expect(skyLean(3, 9)).toBe(SKY.lean);
    expect(skyLean(-4.5, 9)).toBeCloseTo(SKY.lean + SKY.leanFar / 2, 9);
    expect(skyLean(-20, 9)).toBe(SKY.lean + SKY.leanFar);
    const s = sinks();
    const c = sky();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_SKY }, false, c);
    fx.update(F, 0, 0, 0);
    fx.event(HFX_CAST, -1, 1, WAIT, 0, -9, 0, -1, RAIN);
    run(fx, 0.2);
    expect(c.r().every((r) => r.leanZ === SKY.lean + SKY.leanFar)).toBe(true);
    expect(s.b().every((b) => b.az < 0)).toBe(true);
  });

  it('hủy giữa lúc báo trước: ấn rã trong SKY.abort giây, đốm tụ chưa bay bị bỏ; máy yếu tóe mực ít hơn, ít tia hơn, bỏ vầng mây', () => {
    const s = sinks();
    const c = sky();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_SKY }, false, c);
    fx.event(HFX_CAST, -1, 1, WAIT, 3, 4, 1, 0, RAIN);
    run(fx, 0.15);
    fx.finish();
    fx.update(F, 0, 0, 0);
    const r0 = c.r()[0]!;
    expect(r0.erode).toBeGreaterThan(0);
    expect(r0.erode).toBeLessThan(1);
    run(fx, SKY.abort + 0.05);
    expect(c.ribbons.count).toBe(0);
    expect(fx.live).toBe(0);
    const s2 = sinks();
    const c2 = sky(20, 40);
    let n = 0;
    const lo = new HordeFx(s2.decals, s2.blades, { skin: () => SKIN_SKY, splash: () => void n++ }, true, c2);
    lo.event(HFX_CAST, -1, 1, WAIT, 3, 4, 1, 0, RAIN);
    run(lo, WAIT + 0.1);
    expect(n).toBe(Math.ceil(RAIN_SWORDS.low / SKY_SPLASH_EVERY.low));
    // máy yếu bỏ vầng mây: chỉ vòng ấn vàng + vòng trong
    expect(c2.r().length).toBe(SKY.rings.filter((r) => r.core > 0).length);
    expect(c2.sparks.count).toBeLessThanOrEqual(40);
    expect(SKY_SPARKS.land.low).toBeLessThan(SKY_SPARKS.land.desktop);
  });
});

describe('HordeFx: Phi Kiếm Truy Hồn "vương miện kiếm ngang" đủ 5 nhịp (#C28)', () => {
  const WAIT = 0.2;
  function crown(rCap = 28, sCap = FX_SPARKS + 8) {
    const r: {
      x: number;
      z: number;
      R: number;
      theta: number;
      half: number;
      sweep: number;
      head: number;
      tail: number;
      erode: number;
      core: number;
      sink: number;
      yIn: number;
      yOut: number;
      stand: number;
      silk: number;
    }[] = [];
    const sp: { x: number; y: number; z: number; vx: number; vz: number; heat: number; round: number }[] = [];
    const ribbons: RibbonSink = {
      capacity: rCap,
      count: 0,
      set(i, x, _y, z, R, theta, half, _seed, sweep, head, tail, erode, _ink, _ri, _ro, yIn, yOut, core, sink, _bleed, _lx = 0, _lz = 0, _jade = 0, stand = 0, silk = 0) {
        r[i] = { x, z, R, theta, half, sweep, head, tail, erode, core, sink, yIn, yOut, stand, silk };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, x, y, z, _size, vx, _vy, vz, _tr, _alpha, heat, round) {
        sp[i] = { x, y, z, vx, vz, heat, round };
      },
      commit() {},
    };
    return { ribbons, sparks, r: () => r.slice(0, ribbons.count), sp: () => sp.slice(0, sparks.count) };
  }
  /** Tâm thân kiếm so với (px, pz) (lưỡi kiếm ghi từ chuôi theo trục). */
  const centre = (b: Blade, px = 0, pz = 0): [number, number] => [b.x + b.ax * b.len * 0.5 - px, b.z + b.az * b.len * 0.5 - pz];
  const N = ORBIT.kind === 'orbit' ? ORBIT.swords : 0;
  const RAD = ORBIT.kind === 'orbit' ? ORBIT.radius : 0;

  it('chỉ Phi Kiếm Truy Hồn có bóng vương miện; Mai Hoa Phong Ấn giữ hoa mai; thiếu bồn dải lụa thì về vòng kiếm xoay', () => {
    expect(fxSkin('skl_phi_kiem_truy_hon')).toBe(SKIN_CROWN);
    expect(fxSkin('skl_mai_hoa_phong_an')).toBe(SKIN_PLUM);
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_CROWN }, false, { seals: sealsOnly() });
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, ORBIT);
    run(fx, WAIT);
    fx.event(HFX_HIT, 0, 2, 0, 0, 0, 0, 1, ORBIT);
    fx.update(F, 0, 0, 0);
    expect(s.b().length).toBe(N);
    // kiếm xoay mặc định (cỡ cũ), không phải kiếm vương miện
    expect(s.b().every((b) => b.len !== CROWN.len)).toBe(true);
  });

  it('rút kiếm từ ngực → vòng lụa khép → khựng đứng + tia từ bảy kiếm → xoay kéo vòng lụa liền, mỗi nhịp sáng lại + tia + gợn → kiếm bay ra, vòng tháo, rã hết', () => {
    const s = sinks();
    const c = crown();
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 2 ? SKIN_CROWN : 0) }, false, c);
    fx.update(F, 0, 0, 0);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, ORBIT);
    // Chuẩn bị: kiếm đầu đang được rút ra (còn trong quỹ đạo, cao hơn hông), kiếm cuối chưa hiện; chưa có vệt lụa; lõi khí ở ngực
    run(fx, 0.05);
    let b = s.b();
    expect(b.length).toBe(N);
    const [x0, z0] = centre(b[0]!);
    expect(Math.hypot(x0, z0)).toBeLessThan(RAD * 0.85);
    expect(Math.hypot(x0, z0)).toBeGreaterThan(CROWN.from);
    expect(b[0]!.ay).toBeGreaterThan(0);
    expect(b[N - 1]!.alpha).toBe(0);
    expect(b[0]!.dissolve).toBeGreaterThan(0);
    expect(c.r().length).toBe(0);
    expect(c.sp().filter((p) => p.round === 1).length).toBe(1);
    // Báo hiệu: vành dải trúng nở; bảy vệt lụa đang kéo (thân chưa đủ), nằm ngang, mép ngoài cao hơn
    run(fx, WAIT - 0.05 - 2 * F);
    let rb = c.r();
    expect(rb.length).toBe(N);
    expect(rb.every((r) => r.head === 1 && r.tail > 0 && r.tail < 1 && r.stand === 0 && r.yOut > r.yIn)).toBe(true);
    expect(s.d().find((d) => d.kind === AOE_RING)!.k).toBe(1);
    b = s.b();
    for (const q of b) expect(Math.hypot(...centre(q))).toBeGreaterThan(RAD - 0.15);
    run(fx, 2 * F);
    // Giữ: nhịp đầu ở khung khựng (dt 0): vòng khép đủ, lõi chớp, kiếm đúng quỹ đạo + đúng góc mô phỏng, đầu nét mỗi vệt ngay dưới tâm kiếm của nó
    fx.event(HFX_HIT, 0, 2, 0, 0, 0, Math.sin(1), Math.cos(1), ORBIT);
    fx.update(0, 0, 0, 0);
    const hold = c.r();
    expect(hold.length).toBe(N);
    expect(hold.every((r) => r.core === 1 && r.tail === 1 && r.erode === 0 && r.silk === CROWN.silk)).toBe(true);
    b = s.b();
    for (let i = 0; i < N; i++) {
      const [x, z] = centre(b[i]!);
      expect(Math.hypot(x, z)).toBeCloseTo(RAD, 4);
      expect(b[i]!.ay).toBeCloseTo(0, 9);
      const ang = Math.atan2(x, z);
      expect(Math.cos(ang - (1 + (i / N) * Math.PI * 2))).toBeCloseTo(1, 6);
      const h = hold[i]!;
      expect(Math.cos(ang - (h.theta + h.half * h.sweep))).toBeCloseTo(1, 6);
      // bảy vệt chồng đuôi: mỗi vệt dài hơn khoảng cách hai kiếm (vòng liền)
      expect(2 * h.half).toBeGreaterThan((Math.PI * 2) / N);
    }
    // tia vàng tóe từ bảy kiếm, đứng yên trong khung khựng
    const burst = c.sp().filter((p) => p.round === 0);
    expect(burst.length).toBe(N * CROWN_SPARKS.burst.desktop);
    fx.update(0, 0, 0, 0);
    expect(c.r()[0]!.theta).toBeCloseTo(hold[0]!.theta, 9);
    expect(c.sp()[0]!.x).toBeCloseTo(burst[0]!.x, 9);
    // Tấn công: vòng xoay theo tốc độ mô phỏng, lõi về mức thường; vành dải trúng + gợn mực tròn
    run(fx, 0.15);
    rb = c.r();
    expect(Math.cos(rb[0]!.theta - (hold[0]!.theta + 4.8 * 0.15))).toBeCloseTo(1, 3);
    expect(rb[0]!.core).toBeLessThan(0.85);
    expect(s.d().filter((d) => d.kind === AOE_RING).length).toBe(2);
    // mỗi nhịp sau: lõi sáng lại, tia bật ở mũi vài kiếm
    for (let v = 1; v < 6; v++) {
      run(fx, 0.2 - 0.15 * (v === 1 ? 1 : 0));
      fx.event(HFX_HIT, 0, 2, v, 0, 0, Math.sin(1 + v), Math.cos(1 + v), ORBIT);
      fx.update(F, 0, 0, 0);
      expect(c.r()[0]!.core).toBeGreaterThan(0.9);
      // tia mới ở mũi kiếm: trên vòng quỹ đạo
      expect(c.sp().filter((p) => Math.abs(Math.hypot(p.x, p.z) - RAD) < 1.3).length).toBeGreaterThanOrEqual(CROWN_SPARKS.cut.desktop);
    }
    expect(s.d().filter((d) => d.kind === AOE_RING).length).toBe(1);
    // Hậu quả: người chơi chạy đi, vương miện tan TẠI CHỖ; kiếm vút ra ngoài (có vệt tia), vòng giãn, đứt thành vệt, chùng xuống, rã dần
    fx.event(HFX_END, 0, 2, 0, 0, 0, 0, 1, ORBIT);
    fx.update(F, 5, 5, 0);
    expect(c.sp().some((p) => Math.hypot(p.vx, p.vz) > 6)).toBe(true);
    run(fx, CROWN.out * 0.5, 5, 5);
    b = s.b();
    expect(b.length).toBe(N);
    for (const q of b) expect(Math.hypot(...centre(q))).toBeGreaterThan(RAD + 0.4);
    rb = c.r();
    expect(rb.length).toBe(N);
    expect(rb.every((r) => r.x === 0 && r.z === 0 && r.R > RAD && r.tail < 1 && r.sink < 0 && r.erode > 0.3 && r.erode < 1 && r.core < 0.3 && r.silk < CROWN.silk * 0.5)).toBe(true);
    const ring = s.d().find((d) => d.kind === AOE_RING)!;
    expect([ring.x, ring.z]).toEqual([0, 0]);
    expect(ring.e).toBeGreaterThan(0.3);
    run(fx, CROWN.out + 0.5, 5, 5);
    expect(fx.live).toBe(0);
    expect(c.ribbons.count).toBe(0);
    expect(s.blades.count).toBe(0);
  });

  it('máy yếu (#C37): lõi vòng lụa chỉ sáng ở khung chớp và đầu mỗi nhịp, tắt mềm về 0 giữa hai nhịp', () => {
    const s = sinks();
    const c = crown();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_CROWN }, true, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, ORBIT);
    run(fx, WAIT);
    fx.event(HFX_HIT, 0, 2, 0, 0, 0, 0, 1, ORBIT);
    fx.update(0, 0, 0, 0);
    expect(c.r()[0]!.core).toBe(1);
    // giữa nhịp (đã qua khung chớp, nhịp đã nguội): lõi 0
    run(fx, 0.15);
    expect(c.r().length).toBe(N);
    expect(c.r().every((r) => r.core === 0)).toBe(true);
    // nhịp mới: lõi sáng lại rồi giảm dần (không tắt cứng ngay)
    fx.event(HFX_HIT, 0, 2, 1, 0, 0, 0, 1, ORBIT);
    fx.update(F, 0, 0, 0);
    const k0 = c.r()[0]!.core;
    expect(k0).toBeGreaterThan(0.5);
    fx.update(F, 0, 0, 0);
    const k1 = c.r()[0]!.core;
    expect(k1).toBeGreaterThan(0);
    expect(k1).toBeLessThan(k0);
  });

  it('hủy giữa lúc báo trước: kiếm và vệt lụa rã trong CROWN.abort giây thay vì tắt cứng', () => {
    const s = sinks();
    const c = crown();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_CROWN }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, ORBIT);
    run(fx, 0.16);
    fx.finish();
    run(fx, CROWN.abort * 0.5);
    const r0 = c.r()[0]!;
    expect(r0.erode).toBeGreaterThan(0);
    expect(r0.erode).toBeLessThan(1);
    expect(s.b().every((b) => b.dissolve > 0.3)).toBe(true);
    run(fx, CROWN.abort);
    expect(fx.live).toBe(0);
    expect(c.ribbons.count).toBe(0);
  });

  it('bồn dải lụa chật thì bỏ cả vòng (không vẽ vòng thiếu vệt), kiếm vẫn đủ; máy yếu ít tia hơn, không gợn mực', () => {
    const s = sinks();
    const c = crown(5);
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_CROWN }, false, c);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, ORBIT);
    run(fx, WAIT);
    fx.event(HFX_HIT, 0, 2, 0, 0, 0, 0, 1, ORBIT);
    fx.update(F, 0, 0, 0);
    expect(c.r().length).toBe(0);
    expect(s.b().length).toBe(N);
    const s2 = sinks();
    const c2 = crown();
    const lo = new HordeFx(s2.decals, s2.blades, { skin: () => SKIN_CROWN }, true, c2);
    lo.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, ORBIT);
    run(lo, WAIT);
    lo.event(HFX_HIT, 0, 2, 0, 0, 0, 0, 1, ORBIT);
    lo.update(0, 0, 0, 0);
    expect(c2.sp().filter((p) => p.round === 0).length).toBe(N * CROWN_SPARKS.burst.low);
    run(lo, 0.1);
    expect(s2.d().filter((d) => d.kind === AOE_RING).length).toBe(1);
    expect(c2.r().length).toBe(N);
    expect(CROWN_SPARKS.cut.low).toBeLessThan(CROWN_SPARKS.cut.desktop);
  });

  it('bồn dải lụa vừa đủ: chiêu khác ra trước vẫn chừa chỗ, vòng vương miện không mất', () => {
    const s = sinks();
    const c = crown(9);
    // ô 0 = quạt (2 dải lúc báo trước + vách), ô 2 = vương miện; quạt nằm trước trong danh sách chiêu
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 2 ? SKIN_CROWN : 0) }, false, c);
    fx.event(HFX_CAST, -1, 0, 0.2, 0, 0, 0, 1, FAN);
    fx.event(HFX_CAST, -1, 2, WAIT, 0, 0, 0, 1, ORBIT);
    run(fx, WAIT);
    fx.event(HFX_HIT, 0, 2, 0, 0, 0, 0, 1, ORBIT);
    fx.update(F, 0, 0, 0);
    expect(c.r().filter((r) => r.silk === CROWN.silk).length).toBe(N);
    expect(c.ribbons.count).toBeLessThanOrEqual(9);
  });
});

describe('HordeFx: Vạn Kiếm Quy Tông "cự kiếm đứng + vòm mực" đủ 5 nhịp (#C33)', () => {
  const WAIT = 0.75;
  function dome(rCap = 28, sCap = FX_SPARKS + 8) {
    const r: { x: number; z: number; R: number; head: number; erode: number; ink: number; yIn: number; yOut: number; core: number }[] = [];
    const sp: { x: number; y: number; z: number; size: number; alpha: number; heat: number; round: number }[] = [];
    const ribbons: RibbonSink = {
      capacity: rCap,
      count: 0,
      set(i, x, _y, z, R, _theta, _half, _seed, _sw, head, _tail, erode, ink, _ri, _ro, yIn, yOut, core) {
        r[i] = { x, z, R, head, erode, ink, yIn, yOut, core };
      },
      commit() {},
    };
    const sparks: SparkSink = {
      capacity: sCap,
      count: 0,
      set(i, x, y, z, size, _vx, _vy, _vz, _tr, alpha, heat, round) {
        sp[i] = { x, y, z, size, alpha, heat, round };
      },
      commit() {},
    };
    return { ribbons, sparks, r: () => r.slice(0, ribbons.count), sp: () => sp.slice(0, sparks.count) };
  }
  /** Mũi cự kiếm (đầu dưới) của lưỡi `b`. */
  const tip = (b: Blade) => ({ x: b.x + b.ax * b.len, y: b.y + b.ay * b.len, z: b.z + b.az * b.len });

  it('chỉ Vạn Kiếm Quy Tông có bóng vòm mực; Cổ Chỉ Trấn Thế giữ ngón tay; thiếu bồn dải lụa thì về cự kiếm cũ', () => {
    expect(fxSkin('skl_van_kiem_quy_tong')).toBe(SKIN_DOME);
    expect(fxSkin('skl_co_chi_tran_the')).toBe(SKIN_FINGER);
    const s = sinks();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_DOME }, false, { seals: sealsOnly() });
    fx.event(HFX_CAST, -1, 4, WAIT, 3, 4, 0, 1, DROP);
    run(fx, WAIT - 0.05);
    // cự kiếm cũ: rơi thẳng đứng từ trên cao
    expect(s.b().length).toBe(1);
    expect(Math.abs(s.b()[0]!.az)).toBeLessThan(1e-6);
  });

  it('hiện lơ lửng + tụ khí + ensō → nhấc rồi lao, cắm đúng nhịp trúng (khựng: dt 0 thì đứng) → vòm nở tới mép r20, nứt tỏa tia, tia + tóe mực → vòm rã, kiếm lún rã, hết sạch', () => {
    const s = sinks();
    const c = dome();
    const splash: [number, number][] = [];
    const fx = new HordeFx(s.decals, s.blades, { skin: (ki) => (ki === 4 ? SKIN_DOME : 0), splash: (x, z) => void splash.push([x, z]) }, false, c);
    fx.update(F, 3, 4, 0);
    fx.event(HFX_CAST, -1, 4, WAIT, 3, 4, 0, 1, DROP);
    // Chuẩn bị: kiếm đang hiện (rã ngược), mũi lơ lửng ~hover m, chuôi ngả về camera (+z); đốm tụ về chắn tay
    fx.update(F, 3, 4, 0);
    let b = s.b()[0]!;
    expect(s.b().length).toBe(1);
    expect(b.dissolve).toBeGreaterThan(0.6);
    expect(b.len).toBe(DOME.len);
    expect(tip(b).y).toBeCloseTo(DOME.hover / Math.sqrt(1 + DOME.lean ** 2), 3);
    expect(b.az).toBeLessThan(0);
    expect(c.sp().some((p) => p.round === 0)).toBe(true);
    run(fx, WAIT * 0.5, 3, 4);
    b = s.b()[0]!;
    expect(b.dissolve).toBeLessThan(0.15);
    // ensō nhỏ quanh chỗ cắm, sát đất, đang được vẽ
    const seal = c.r().find((r) => r.R === DOME.seal)!;
    expect(seal).toBeDefined();
    expect(seal.head).toBeGreaterThan(0);
    expect(seal.yIn).toBeLessThan(0.2);
    // Báo hiệu: nhấc lên lấy đà trước khi lao
    run(fx, WAIT * 0.25, 3, 4);
    expect(tip(s.b()[0]!).y).toBeGreaterThan(tip(b).y);
    run(fx, WAIT * 0.25 - F * 2, 3, 4);
    expect(tip(s.b()[0]!).y).toBeLessThan(DOME.hover * 0.5);
    // Giữ: nhịp trúng, khung đứng (dt 0): kiếm đã cắm sâu `sink`, vòm nhỏ r0 có lõi đầy ở tầng chân, sống + chắn tay chớp
    fx.event(HFX_HIT, 0, 4, 0, 3, 4, 0, 1, DROP);
    fx.update(0, 3, 4, 0);
    b = s.b()[0]!;
    expect(tip(b).y).toBeCloseTo(-DOME.sink / Math.sqrt(1 + DOME.lean ** 2), 3);
    expect(tip(b).x).toBeCloseTo(3, 6);
    let r = c.r();
    expect(r.length).toBe(DOME_BANDS.desktop.length);
    expect(r.every((q) => q.R === DOME.r0 && q.x === 3 && q.z === 4)).toBe(true);
    expect(r[0]!.core).toBe(1);
    expect(r.slice(1).every((q) => q.core === 0)).toBe(true);
    const flash = c.sp().filter((p) => p.round === 1 && p.heat === 1);
    expect(flash.length).toBe(1);
    expect(c.sp().filter((p) => p.round === 0 && p.heat === 1 && p.alpha === 1).length).toBe(1);
    expect(splash.length).toBe(DOME_SPARKS.splash.desktop);
    expect(s.d().filter((d) => d.kind === AOE_CRACK).length).toBe(1);
    // Tấn công: vòm nở tới `reach` phần bán kính vùng, cao kẹp `hMax`; sóng vàng mặt đất chạy cùng nhịp nở (ease-out) tới mép vùng; nứt mọc hết
    const reach = DROP.radius * DOME.reach.desktop;
    run(fx, DOME.grow * 0.5, 3, 4);
    const mid = c.r()[0]!;
    expect(mid.R).toBeCloseTo(domeRho(reach, DOME.grow * 0.5), 1);
    const circle = s.d().find((d) => d.kind === AOE_CIRCLE)!;
    expect(circle.w).toBeCloseTo(domeRho(DROP.radius, DOME.grow * 0.5) / DROP.radius, 1);
    expect(circle.w).toBeGreaterThan(mid.R / DROP.radius);
    run(fx, DOME.grow * 0.5, 3, 4);
    r = c.r();
    expect(r[0]!.R).toBeCloseTo(reach, 3);
    expect(Math.max(...r.map((q) => Math.max(q.yIn, q.yOut)))).toBeLessThanOrEqual(DOME.hMax + 1e-6);
    expect(r[0]!.core).toBeLessThan(0.3);
    const crack = s.d().find((d) => d.kind === AOE_CRACK)!;
    expect(crack.k).toBeGreaterThan(0.95);
    expect(crack.R).toBeCloseTo(DROP.radius * DOME.crack.R.desktop, 6);
    expect(crack.p).toBe(DOME.crack.rays);
    // Hậu quả: vòm rã hết trước khi kiếm rã; kiếm lún + rã; vết nứt rã chậm; rồi sạch
    run(fx, DOME.domeOut - DOME.grow + 0.02, 3, 4);
    expect(c.r().length).toBe(0);
    expect(s.b()[0]!.dissolve).toBe(0);
    fx.event(HFX_END, 0, 4, 0, 3, 4, 0, 1, DROP);
    run(fx, DOME.stick + DOME.erode * 0.5 - DOME.domeOut, 3, 4);
    b = s.b()[0]!;
    expect(b.dissolve).toBeGreaterThan(0.3);
    expect(tip(b).y).toBeLessThan(-DOME.sink / Math.sqrt(1 + DOME.lean ** 2));
    expect(s.d().find((d) => d.kind === AOE_CRACK)!.e).toBeGreaterThan(0.3);
    run(fx, DOME.life + 0.3, 3, 4);
    expect(s.decals.count + s.blades.count + c.ribbons.count).toBe(0);
    run(fx, 0.6, 3, 4);
    expect(c.sparks.count).toBe(0);
  });

  it('vùng ở nửa xa khung: chuôi ngả về camera nhiều hơn (không lên tới HUD trên); máy yếu hai tầng vòm, ít tia, ít tóe mực', () => {
    expect(domeLean(-6, 6)).toBeCloseTo(DOME.lean + DOME.leanFar, 6);
    expect(domeLean(3, 6)).toBeCloseTo(DOME.lean, 6);
    const s = sinks();
    const c = dome();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_DOME }, false, c);
    fx.update(F, 0, 0, 0);
    fx.event(HFX_CAST, -1, 4, WAIT, 0, -6, 0, 1, DROP);
    fx.update(F, 0, 0, 0);
    const far = s.b()[0]!;
    expect(far.az).toBeCloseTo(-(DOME.lean + DOME.leanFar) / Math.sqrt(1 + (DOME.lean + DOME.leanFar) ** 2), 4);
    const s2 = sinks();
    const c2 = dome();
    let n = 0;
    const lo = new HordeFx(s2.decals, s2.blades, { skin: () => SKIN_DOME, splash: () => void n++ }, true, c2);
    lo.event(HFX_CAST, -1, 4, WAIT, 0, 0, 0, 1, DROP);
    run(lo, WAIT);
    lo.event(HFX_HIT, 0, 4, 0, 0, 0, 0, 1, DROP);
    lo.update(0, 0, 0, 0);
    expect(c2.r().length).toBe(DOME_BANDS.low.length);
    run(lo, DOME.grow);
    expect(c2.r()[0]!.R).toBeCloseTo(DROP.radius * DOME.reach.low, 3);
    expect(n).toBe(DOME_SPARKS.splash.low);
    expect(DOME_SPARKS.burst.low).toBeLessThan(DOME_SPARKS.burst.desktop);
  });

  it('hủy giữa lúc báo trước: kiếm + ensō rã trong DOME.abort giây thay vì tắt cứng', () => {
    const s = sinks();
    const c = dome();
    const fx = new HordeFx(s.decals, s.blades, { skin: () => SKIN_DOME }, false, c);
    fx.event(HFX_CAST, -1, 4, WAIT, 0, 0, 0, 1, DROP);
    run(fx, WAIT * 0.6);
    fx.finish();
    run(fx, DOME.abort * 0.5);
    expect(s.b().length).toBe(1);
    expect(s.b()[0]!.dissolve).toBeGreaterThan(0.3);
    run(fx, DOME.abort * 0.6);
    expect(s.blades.count + c.ribbons.count).toBe(0);
  });
});
