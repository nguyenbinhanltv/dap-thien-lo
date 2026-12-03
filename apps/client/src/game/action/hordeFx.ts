// VFX của bộ chiêu vùng Biển Quái (H4, docs/handbook/horde.md): đọc sự kiện `HEV_FX` của `HordeSim` (ra chiêu / từng nhịp trúng / kết thúc) và điều khiển
// hai lưới instanced của `render/crowd/aoeFx.ts` (vết mực + chỉ vàng sát đất, lưỡi kiếm). Hình vẽ lấy THẲNG từ hình hỏi vùng của mô phỏng (`HordeShape`) và
// tâm / hướng của chính sự kiện: thấy gì trúng nấy. Mỗi chiêu ba pha: báo trước (từ lúc ra chiêu tới nhịp đầu) → trúng (sóng vàng, kiếm cắm) → tan bằng nhiễu.
// Lớp này thuần logic (không đụng three): ghi vào hai "bồn" `DecalSink` / `BladeSink` nên test được bằng bồn giả. Không cấp phát mỗi khung.
import { HFX_CAST, HFX_END, HFX_HIT, type HordeShape } from '@dtl/shared';
import { AOE_CIRCLE, AOE_FAN, AOE_RECT, AOE_RING, BLADE_CRESCENT } from '../../render/crowd/aoeFx';

export interface DecalSink {
  readonly capacity: number;
  count: number;
  set(i: number, x: number, y: number, z: number, R: number, dx: number, dz: number, kind: number, p: number, k: number, w: number, e: number, seed: number, wash: number, alpha: number, line: number): void;
  /** Uốn vết `i` theo mặt sân (sau `set`): y += sx·lx + sz·lz + cx·lx² + cz·lz² + exy·lx·lz với lx, lz ∈ [−1, 1] là tọa độ trong tấm. */
  fit(i: number, sx: number, sz: number, cx: number, cz: number, exy: number): void;
  commit(): void;
}
export interface BladeSink {
  readonly capacity: number;
  count: number;
  set(i: number, x: number, y: number, z: number, len: number, ax: number, ay: number, az: number, width: number, alpha: number, dissolve: number, seed: number, glow: number): void;
  commit(): void;
}

export interface HordeFxHooks {
  /** Độ cao mặt sân tại (x, z). Có thì vết uốn theo sân và kiếm cắm đúng mặt đất tại chỗ rơi; không có thì mọi thứ nằm ở `gy` của `update`. */
  ground?(x: number, z: number): number;
  /** Nhịp trúng lớn (quạt, cự kiếm): rung camera theo cỡ vùng `R` (m). */
  impact?(kind: HordeShape['kind'], R: number): void;
}

/** Số chiêu vùng cùng lúc và số kiếm mưa cùng lúc tối đa. */
export const FX_ACTS = 16;
export const FX_DROPS = 96;
/** Số kiếm rơi mỗi nhịp mưa kiếm (desktop / máy yếu). */
export const RAIN_SWORDS = { desktop: 12, low: 7 } as const;
/** Độ cao vết so với mặt đất: trên bóng bầy quái (0,04 m) và trên mặt giấy của bãi Biển Quái H3 (0,06 m). */
const DECAL_Y = 0.12;
/** Vết nhô thêm theo cỡ (m mỗi m bán kính). */
const DECAL_LIFT = 0.004;
/** Mưa kiếm: thời gian rơi, cắm, tan (giây), độ cao bắt đầu rơi, cỡ kiếm (m). */
const RAIN = { fall: 0.22, stick: 0.28, fade: 0.3, height: 11, len: 1.9, width: 0.34 } as const;
/** Kiếm xoay quỹ đạo: cỡ và độ cao (m). */
const ORBIT = { len: 1.7, width: 0.3, y: 1.0, fade: 0.35 } as const;
/** Cự kiếm: thời gian rơi, cắm, tan (giây), độ cao bắt đầu rơi (m), độ dày nét vàng. */
const GIANT = { fall: 0.3, stick: 0.45, fade: 0.5, height: 30, glow: 0.3 } as const;
/** Lưỡi trăng của chiêu `line`: độ cao bay (m), thời gian tan sau khi hết tầm (giây), số lưỡi tối đa mỗi lần ra chiêu. */
const CRESCENT = { y: 0.9, fade: 0.12, max: 8 } as const;
/** Thời gian sóng trúng và tan của vết theo loại hình (giây). */
const WAVE = { fan: 0.16, rain: 0.22, drop: 0.3, orbit: 0, line: 0 } as const;
const FADE = { fan: 0.45, rain: 0.5, drop: 0.75, orbit: 0.35, line: 0.4 } as const;

const CAST = 0;
const LIVE = 1;
const END = 2;

interface Act {
  on: boolean;
  shape: HordeShape;
  ki: number;
  slot: number;
  state: number;
  /** Giây đã qua trong trạng thái hiện tại và từ lúc vào LIVE. */
  t: number;
  age: number;
  wait: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** Tuổi sóng trúng gần nhất (giây; < 0 = không có) và thời gian sóng đi hết hình. */
  w: number;
  wDur: number;
  /** `line`: số lưỡi đã rời gốc / đã tắt. */
  waves: number;
  ends: number;
  seed: number;
  /** `orbit`: góc thanh kiếm số 0 (rad). */
  ang: number;
  /** `line`: tuổi (giây; < 0 = chưa rời gốc) và gốc của từng lưỡi trăng. */
  wt: Float32Array;
  wx: Float32Array;
  wz: Float32Array;
  /** Mặt uốn đã lấy mẫu cho vết của chiêu: [x, z, R, h0, sx, sz, cx, cz, exy]; `fitOk` = còn dùng được. */
  fit: Float64Array;
  fitOk: boolean;
}

/** Độ đậm mực nền theo cỡ vùng: vùng càng lớn càng nhạt (cự kiếm r20 không được che sân). */
export const washFor = (R: number): number => Math.max(0.14, Math.min(0.42, 0.5 / (1 + R * 0.1)));
/** Thời gian sống tối đa của một chiêu ở trạng thái LIVE (giây): quá mốc này tự tan dù không nhận được `HFX_END` (hết ô vùng, lỡ sự kiện). */
export function liveTtl(sh: HordeShape): number {
  switch (sh.kind) {
    case 'fan':
      return WAVE.fan;
    case 'drop':
      return Math.max(WAVE.drop, GIANT.stick);
    case 'rain':
      return (sh.ticks - 1) * sh.every + 0.45;
    case 'orbit':
      return sh.dur + 0.5;
    case 'line':
      return (sh.waves - 1) * sh.gap + sh.len / sh.speed + 0.5;
  }
}

export class HordeFx {
  private readonly acts: Act[] = [];
  private readonly dropX = new Float32Array(FX_DROPS);
  private readonly dropZ = new Float32Array(FX_DROPS);
  /** Mốc đồng hồ lúc kiếm chạm đất (−1 = ô trống). */
  private readonly dropAt = new Float64Array(FX_DROPS).fill(-1);
  private readonly dropTx = new Float32Array(FX_DROPS);
  private readonly dropTz = new Float32Array(FX_DROPS);
  private readonly dropSeed = new Float32Array(FX_DROPS);
  /** Độ cao mặt sân tại chỗ kiếm rơi (NaN = dùng `gy` của khung). */
  private readonly dropY = new Float32Array(FX_DROPS).fill(NaN);
  private gy = 0;
  private dropNext = 0;
  private clock = 0;
  private seed = 20261203;
  private readonly rainN: number;
  /** Số vết và số lưỡi kiếm ở khung vừa ghi. */
  decalsLive = 0;
  bladesLive = 0;

  constructor(
    private readonly decals: DecalSink,
    private readonly blades: BladeSink,
    private readonly hooks: HordeFxHooks = {},
    low = false,
  ) {
    this.rainN = low ? RAIN_SWORDS.low : RAIN_SWORDS.desktop;
    for (let i = 0; i < FX_ACTS; i++) {
      this.acts.push({ on: false, shape: { kind: 'fan', range: 1, arc: 1, knock: 0, cap: 1 }, ki: -1, slot: -1, state: CAST, t: 0, age: 0, wait: 0, x: 0, z: 0, dx: 0, dz: 1, w: -1, wDur: 0, waves: 0, ends: 0, seed: 0, ang: 0, wt: new Float32Array(CRESCENT.max).fill(-1), wx: new Float32Array(CRESCENT.max), wz: new Float32Array(CRESCENT.max), fit: new Float64Array(9), fitOk: false });
    }
  }

  /** LCG chỉ cho hình (vị trí kiếm rơi, hạt giống nhiễu); mô phỏng có PRNG riêng. */
  private rng(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 0) / 4294967296;
  }

  /** Danh sách chiêu đang vẽ dạng `loại:pha:giây` (công cụ chụp ghi kèm ảnh; không dùng trong vòng khung). */
  list(): string[] {
    return this.acts.filter((a) => a.on).map((a) => `${a.shape.kind}:${a.state === CAST ? 'cast' : a.state === LIVE ? 'live' : 'end'}:${a.t.toFixed(2)}`);
  }

  /** Số chiêu vùng đang vẽ. */
  get live(): number {
    let n = 0;
    for (const a of this.acts) if (a.on) n++;
    return n;
  }

  /** Mặt nạ bit theo chỉ số mục trong bộ chiêu của các chiêu đang vẽ (công cụ đo gắn nhãn khung). */
  get mask(): number {
    let m = 0;
    for (const a of this.acts) if (a.on && a.ki >= 0 && a.ki < 30) m |= 1 << a.ki;
    return m;
  }

  /** Như `mask` nhưng chỉ các mục đang ở pha BÁO TRƯỚC (vừa ra chiêu, chưa trúng): công cụ chụp bắt đúng đầu chiêu. */
  get castMask(): number {
    let m = 0;
    for (const a of this.acts) if (a.on && a.state === CAST && a.ki >= 0 && a.ki < 30) m |= 1 << a.ki;
    return m;
  }

  /** Bỏ mọi hiệu ứng (trận mới, trận kết thúc, hủy). */
  clear(): void {
    for (const a of this.acts) a.on = false;
    this.dropAt.fill(-1);
    this.decals.count = 0;
    this.blades.count = 0;
    this.decalsLive = 0;
    this.bladesLive = 0;
  }

  private open(shape: HordeShape, ki: number, x: number, z: number, dx: number, dz: number): Act {
    let a = this.acts.find((q) => !q.on);
    if (!a) {
      // hết ô: lấy lại chiêu đang tan lâu nhất, không có thì chiêu già nhất
      a = this.acts[0]!;
      for (const q of this.acts) {
        const better = q.state === END ? a.state !== END || q.t > a.t : a.state !== END && q.age > a.age;
        if (better) a = q;
      }
    }
    a.on = true;
    a.shape = shape;
    a.ki = ki;
    a.slot = -1;
    a.state = CAST;
    a.t = 0;
    a.age = 0;
    a.wait = 0;
    a.x = x;
    a.z = z;
    a.dx = dx;
    a.dz = dz;
    a.w = -1;
    a.wDur = 0;
    a.waves = 0;
    a.ends = 0;
    a.seed = this.rng();
    a.ang = Math.atan2(dx, dz);
    a.wt.fill(-1);
    a.fitOk = false;
    return a;
  }

  /** Một loạt kiếm mưa chạm đất sau `inSec` giây, rải đều trong vòng tròn (đúng vùng trúng của nhịp). */
  private rainBatch(x: number, z: number, radius: number, inSec: number): void {
    for (let i = 0; i < this.rainN; i++) {
      const s = this.dropNext;
      this.dropNext = (s + 1) % FX_DROPS;
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * radius * 0.96;
      this.dropX[s] = x + Math.cos(a) * r;
      this.dropZ[s] = z + Math.sin(a) * r;
      this.dropY[s] = this.hooks.ground ? this.hooks.ground(this.dropX[s]!, this.dropZ[s]!) : NaN;
      // lệch nhịp nhẹ trong loạt để không rơi thành một tấm
      this.dropAt[s] = this.clock + Math.max(0, inSec) + (this.rng() - 0.5) * 0.08;
      this.dropTx[s] = (this.rng() - 0.5) * 0.24;
      this.dropTz[s] = (this.rng() - 0.5) * 0.24;
      this.dropSeed[s] = this.rng();
    }
  }

  /**
   * Một sự kiện `HEV_FX` của bước mô phỏng vừa chạy. `shape` = hình ĐÃ KẸP của mục `ki` trong bộ chiêu (`HordeSim.kitShape`); `v` = giây tới lúc trúng
   * (`HFX_CAST`) hoặc thứ tự nhịp (`HFX_HIT`).
   */
  event(phase: number, slot: number, ki: number, v: number, x: number, z: number, dx: number, dz: number, shape: HordeShape): void {
    if (phase === HFX_CAST) {
      const a = this.open(shape, ki, x, z, dx, dz);
      a.wait = Math.max(0.02, v);
      if (shape.kind === 'rain') this.rainBatch(x, z, shape.radius, a.wait);
      return;
    }
    if (phase === HFX_HIT) {
      let a: Act | undefined;
      // nhịp sau của vùng đang chạy: khớp theo ô vùng (lưỡi trăng: mọi lưỡi của cùng một lần ra chiêu)
      for (const q of this.acts) {
        if (!q.on || q.ki !== ki || q.state !== LIVE) continue;
        if (shape.kind === 'line' ? q.waves < shape.waves : slot >= 0 && q.slot === slot) a = q;
      }
      if (!a) {
        // nhịp đầu: chiêu đang báo trước lâu nhất của mục này; lỡ sự kiện ra chiêu thì dựng thẳng
        for (const q of this.acts) if (q.on && q.ki === ki && q.state === CAST && (!a || q.t > a.t)) a = q;
        a ??= this.open(shape, ki, x, z, dx, dz);
        a.state = LIVE;
        a.t = 0;
        a.age = 0;
        a.slot = slot;
      }
      a.shape = shape;
      a.x = x;
      a.z = z;
      switch (shape.kind) {
        case 'fan':
        case 'drop':
          a.dx = dx;
          a.dz = dz;
          a.w = 0;
          a.wDur = shape.kind === 'fan' ? WAVE.fan : WAVE.drop;
          this.hooks.impact?.(shape.kind, shape.kind === 'fan' ? shape.range : shape.radius);
          break;
        case 'rain':
          a.w = 0;
          a.wDur = WAVE.rain;
          if (v + 1 < shape.ticks && slot >= 0) this.rainBatch(x, z, shape.radius, shape.every);
          break;
        case 'orbit':
          a.ang = Math.atan2(dx, dz);
          break;
        case 'line':
          a.dx = dx;
          a.dz = dz;
          if (a.waves < CRESCENT.max) {
            a.wt[a.waves] = 0;
            a.wx[a.waves] = x;
            a.wz[a.waves] = z;
          }
          a.waves++;
          a.w = 0;
          a.wDur = shape.len / shape.speed;
          break;
      }
      return;
    }
    if (phase === HFX_END) {
      for (const q of this.acts) {
        if (!q.on || q.ki !== ki || q.state !== LIVE) continue;
        if (shape.kind === 'line') {
          if (++q.ends >= shape.waves) this.fade(q);
          return;
        }
        if (q.slot === slot) {
          this.fade(q);
          return;
        }
      }
    }
  }

  /** Trận kết thúc (mô phỏng không phát `HFX_END` khi người chơi gục / hết quái): mọi chiêu đang chạy tan dần, kiếm mưa chưa rơi thì bỏ. */
  finish(): void {
    for (const a of this.acts) {
      if (!a.on) continue;
      if (a.state === CAST) a.on = false;
      else this.fade(a);
    }
    for (let s = 0; s < FX_DROPS; s++) if (this.dropAt[s]! > this.clock) this.dropAt[s] = -1;
  }

  private fade(a: Act): void {
    if (a.state === END) return;
    a.state = END;
    a.t = 0;
  }

  /**
   * Ghi vết của chiêu `a` vào ô `i`, uốn theo mặt sân quanh (x, z) trong ô vuông ±R: lấy mẫu 9 điểm độ cao (tâm, bốn cạnh, bốn góc) rồi khớp mặt bậc hai.
   * Mẫu được giữ lại tới khi vết dời quá 0,35 m hoặc đổi cỡ (vết đứng yên lấy mẫu đúng một lần).
   */
  private put(a: Act, i: number, x: number, z: number, R: number, dx: number, dz: number, kind: number, p: number, k: number, w: number, e: number, seed: number, wash: number, alpha: number, line: number): void {
    const dec = this.decals;
    const g = this.hooks.ground;
    if (!g) {
      dec.set(i, x, this.gy + DECAL_Y, z, R, dx, dz, kind, p, k, w, e, seed, wash, alpha, line);
      return;
    }
    const f = a.fit;
    if (!a.fitOk || Math.abs(x - f[0]!) + Math.abs(z - f[1]!) > 0.35 || Math.abs(R - f[2]!) > 0.2) {
      const h0 = g(x, z);
      const xp = g(x + R, z);
      const xm = g(x - R, z);
      const zp = g(x, z + R);
      const zm = g(x, z - R);
      f[0] = x;
      f[1] = z;
      f[2] = R;
      f[3] = h0;
      f[4] = (xp - xm) / 2;
      f[5] = (zp - zm) / 2;
      f[6] = (xp + xm) / 2 - h0;
      f[7] = (zp + zm) / 2 - h0;
      f[8] = (g(x + R, z + R) - g(x + R, z - R) - g(x - R, z + R) + g(x - R, z - R)) / 4;
      a.fitOk = true;
    }
    // vết lớn nhô thêm một chút: mặt bậc hai không bám hết gợn nhỏ của sân
    dec.set(i, x, f[3]! + DECAL_Y + R * DECAL_LIFT, z, R, dx, dz, kind, p, k, w, e, seed, wash, alpha, line);
    dec.fit(i, f[4]!, f[5]!, f[6]!, f[7]!, f[8]!);
  }

  /** Mỗi khung (giây thật): tiến các pha, bám người chơi (px, pz) cho hình gắn theo người, ghi bộ đệm hai lưới. `gy` = độ cao mặt đất tại người chơi. */
  update(dt: number, px: number, pz: number, gy: number): void {
    const d = Math.min(Math.max(dt, 0), 0.1);
    this.clock += d;
    this.gy = gy;
    const g = this.hooks.ground;
    const dec = this.decals;
    const bl = this.blades;
    let nd = 0;
    let nb = 0;
    for (const a of this.acts) {
      if (!a.on) continue;
      a.t += d;
      const sh = a.shape;
      if (a.state === CAST) {
        // báo trước quá hạn mà không có nhịp trúng (người chơi gục giữa lúc vung): bỏ
        if (a.t > a.wait + 0.6) {
          a.on = false;
          continue;
        }
      } else {
        a.age += d;
        if (a.w >= 0) a.w += d;
        if (a.state === LIVE) {
          if (a.age > liveTtl(sh)) this.fade(a);
        } else if (a.t >= FADE[sh.kind] && (sh.kind !== 'drop' || a.age > GIANT.stick + GIANT.fade)) {
          a.on = false;
          continue;
        }
      }
      const cast = a.state === CAST;
      const k = cast ? Math.min(1, a.t / a.wait) : 1;
      const e = a.state === END ? Math.min(1, a.t / FADE[sh.kind]) : 0;
      const w = !cast && a.w >= 0 && a.wDur > 0 && a.w <= a.wDur * 1.25 ? a.w / a.wDur : -1;
      if (nd < dec.capacity) {
        switch (sh.kind) {
          case 'fan': {
            const x = cast ? px : a.x;
            const z = cast ? pz : a.z;
            // quạt một nhịp: sau sóng trúng tự tan (không chờ END)
            const ef = cast ? 0 : Math.min(1, Math.max(0, a.age - 0.08) / FADE.fan);
            this.put(a, nd++, x, z, sh.range, a.dx, a.dz, AOE_FAN, Math.cos(sh.arc / 2), k, w, Math.max(e, ef), a.seed, washFor(sh.range), 1, 1);
            if (!cast && ef >= 1) a.on = false;
            break;
          }
          case 'drop': {
            const ef = cast ? 0 : Math.min(1, Math.max(0, a.age - 0.18) / FADE.drop);
            this.put(a, nd++, a.x, a.z, sh.radius, a.dx, a.dz, AOE_CIRCLE, 0, k, w, Math.max(e, ef), a.seed, washFor(sh.radius), 1, 1);
            if (!cast && ef >= 1 && a.age > GIANT.stick + GIANT.fade) a.on = false;
            break;
          }
          case 'rain':
            this.put(a, nd++, a.x, a.z, sh.radius, a.dx, a.dz, AOE_CIRCLE, 0, k, w, e, a.seed, washFor(sh.radius) * (cast ? 1 : 0.85), 1, cast ? 1 : 0.8);
            break;
          case 'orbit': {
            const R = sh.radius + sh.width;
            // vành bám người chơi; lúc báo trước vành nở từ trong ra
            const grow = cast ? 0.35 + 0.65 * k : 1;
            this.put(a, nd++, px, pz, R * grow, a.dx, a.dz, AOE_RING, (sh.radius - sh.width) / R, 1, -1, e, a.seed, cast ? 0.16 : 0.1, cast ? k : 1, cast ? 1 : 0.55);
            break;
          }
          case 'line': {
            const R = sh.len / 2;
            const ox = cast ? px : a.x;
            const oz = cast ? pz : a.z;
            this.put(a, nd++, ox + a.dx * R, oz + a.dz * R, R, a.dx, a.dz, AOE_RECT, sh.half / R, k, w, e, a.seed, washFor(sh.half * 2), 1, cast ? 1 : 0.7);
            break;
          }
        }
      }
      // lưỡi kiếm của chiêu
      if (sh.kind === 'orbit') {
        const n = sh.swords;
        if (!cast) a.ang += sh.spin * d;
        const grow = cast ? 0.25 + 0.75 * k : a.state === END ? 1 + 0.3 * e : 1;
        const rad = sh.radius * grow;
        const alpha = cast ? k : 1 - e;
        // lúc báo trước kiếm đã xoay (chậm dần đều tới tốc độ thật) để không giật khi nhịp đầu tới
        const base = cast ? a.ang - sh.spin * (a.wait - a.t) * 0.5 : a.ang;
        for (let i = 0; i < n && nb < bl.capacity; i++) {
          const th = base + (i / n) * Math.PI * 2;
          const sx = Math.sin(th);
          const sz = Math.cos(th);
          // trục kiếm = tiếp tuyến theo chiều xoay (mũi kiếm đi trước); góc tăng thì (sin, cos) quay theo (cos, −sin)
          const tx = Math.cos(th);
          const tz = -Math.sin(th);
          bl.set(nb++, px + sx * rad - tx * ORBIT.len * 0.5, gy + ORBIT.y, pz + sz * rad - tz * ORBIT.len * 0.5, ORBIT.len, tx, 0, tz, ORBIT.width, alpha, e, a.seed + i * 0.13, 1);
        }
      } else if (sh.kind === 'drop' && nb < bl.capacity) {
        const len = Math.max(4, Math.min(9, sh.radius * 0.45));
        const fall = Math.min(GIANT.fall, a.wait * 0.6);
        // mũi kiếm chạm đất đúng lúc trúng: rơi trong `fall` giây cuối của pha báo trước, cắm, rồi tan
        const h = cast ? (a.t >= a.wait - fall ? Math.max(0, (a.wait - a.t) / fall) * GIANT.height : -1) : 0;
        if (h >= 0) {
          const dis = cast ? 0 : Math.min(1, Math.max(0, a.age - GIANT.stick) / GIANT.fade);
          // trục chỉ xuống: chuôi ở trên, mũi cắm sâu 6% chiều dài
          bl.set(nb++, a.x, (g ? g(a.x, a.z) : gy) + h + len * 0.94, a.z, len, 0, -1, 0, len * 0.15, 1, dis, a.seed, GIANT.glow);
        }
      } else if (sh.kind === 'line' && !cast) {
        // lưỡi trăng: mép trước ở đúng quãng đường lưỡi của mô phỏng đã đi (tuổi × tốc độ), bề ngang = bề rộng dải trúng
        const T = sh.len / sh.speed;
        const L = sh.half;
        for (let i = 0; i < CRESCENT.max && i < a.waves; i++) {
          let t = a.wt[i]!;
          if (t < 0) continue;
          t += d;
          if (t > T + CRESCENT.fade) {
            a.wt[i] = -1;
            continue;
          }
          a.wt[i] = t;
          if (nb >= bl.capacity) continue;
          const dist = Math.min(sh.len, t * sh.speed) - L;
          const cx = a.wx[i]! + a.dx * dist;
          const cz = a.wz[i]! + a.dz * dist;
          bl.set(nb++, cx, (g ? g(cx, cz) : gy) + CRESCENT.y, cz, L, a.dx, 0, a.dz, sh.half * 2, Math.min(1, t / 0.04), t > T ? (t - T) / CRESCENT.fade : 0, a.seed + i * 0.21, BLADE_CRESCENT + 1);
        }
      }
    }
    // mưa kiếm: mỗi thanh rơi → cắm → tan theo đồng hồ riêng
    const at = this.dropAt;
    for (let s = 0; s < FX_DROPS; s++) {
      const land = at[s]!;
      if (land < 0) continue;
      const t = this.clock - land;
      if (t < -RAIN.fall) continue;
      if (t > RAIN.stick + RAIN.fade) {
        at[s] = -1;
        continue;
      }
      if (nb >= bl.capacity) continue;
      const h = t < 0 ? (-t / RAIN.fall) * RAIN.height : 0;
      const tx = this.dropTx[s]!;
      const tz = this.dropTz[s]!;
      const l = Math.sqrt(tx * tx + 1 + tz * tz);
      const ax = tx / l;
      const ay = -1 / l;
      const az = tz / l;
      const dis = t > RAIN.stick ? (t - RAIN.stick) / RAIN.fade : 0;
      // mũi ở (dropX, gy + h − 12% chiều dài chìm đất), chuôi lùi ngược trục
      const base = this.dropY[s]!;
      const tipY = (base === base ? base : gy) + h - RAIN.len * 0.12;
      bl.set(nb++, this.dropX[s]! - ax * RAIN.len, tipY - ay * RAIN.len, this.dropZ[s]! - az * RAIN.len, RAIN.len, ax, ay, az, RAIN.width, t < 0 ? Math.min(1, (t + RAIN.fall) / 0.06) : 1, dis, this.dropSeed[s]!, 1);
    }
    dec.count = nd;
    bl.count = nb;
    this.decalsLive = nd;
    this.bladesLive = nb;
    if (nd > 0) dec.commit();
    if (nb > 0) bl.commit();
  }
}
