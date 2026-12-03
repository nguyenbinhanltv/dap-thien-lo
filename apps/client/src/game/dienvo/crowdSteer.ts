// Biển Quái H0 (spike): lái bầy bằng CPU, đủ đơn giản để đo trung thực (KHÔNG phải luật chơi: H1 chuyển phần này vào `ActionSim` ở packages/shared).
// Mỗi con chạy về phía mục tiêu, tới vành thì lượn vòng; tách nhau bằng lưới đều (đếm rồi xếp theo ô, không cấp phát mỗi khung).
// Hàm thuần trên mảng phẳng, không three, để kiểm bằng test.

/** Lưới đều phủ hình vuông cạnh `2 × half` quanh tâm; ngoài rìa thì kẹp vào ô biên. */
export class CrowdGrid {
  readonly dim: number;
  /** `start[c]..start[c + 1]` là dải chỉ số trong `items` của ô `c`. */
  readonly start: Int32Array;
  readonly items: Int32Array;
  private readonly cellOf: Int32Array;
  private readonly fill: Int32Array;
  private cx = 0;
  private cz = 0;

  constructor(
    readonly capacity: number,
    readonly cell: number,
    readonly half: number,
  ) {
    this.dim = Math.max(1, Math.ceil((half * 2) / cell));
    this.start = new Int32Array(this.dim * this.dim + 1);
    this.fill = new Int32Array(this.dim * this.dim);
    this.items = new Int32Array(capacity);
    this.cellOf = new Int32Array(capacity);
  }

  /** Chỉ số ô (0..dim−1) theo một trục. */
  axis(v: number, c: number): number {
    const i = Math.floor((v - c + this.half) / this.cell);
    return i < 0 ? 0 : i >= this.dim ? this.dim - 1 : i;
  }

  /** Xếp `n` phần tử đầu vào lưới (sắp xếp đếm, O(n + số ô)). */
  build(x: Float32Array, z: Float32Array, n: number, cx: number, cz: number): void {
    this.cx = cx;
    this.cz = cz;
    const { start, fill, items, cellOf, dim } = this;
    start.fill(0);
    for (let i = 0; i < n; i++) {
      const c = this.axis(z[i]!, cz) * dim + this.axis(x[i]!, cx);
      cellOf[i] = c;
      start[c + 1]!++;
    }
    for (let c = 0; c < dim * dim; c++) {
      start[c + 1]! += start[c]!;
      fill[c] = start[c]!;
    }
    for (let i = 0; i < n; i++) items[fill[cellOf[i]!]!++] = i;
  }

  /** Ô của điểm (theo tâm của lần `build` gần nhất). */
  cellAt(x: number, z: number): number {
    return this.axis(z, this.cz) * this.dim + this.axis(x, this.cx);
  }
}

export interface SteerParams {
  /** Tốc độ chạy (m/s). */
  speed: number;
  /** Bán kính vành quanh mục tiêu: vào trong vành thì lượn vòng thay vì dồn vào tâm. */
  ring: number;
  /** Khoảng cách tách nhau (m) = cạnh ô lưới. */
  sep: number;
  /** Lực tách (m/s ở mức chồng hoàn toàn). */
  push: number;
  /** Độ bám hướng (1/giây): vận tốc tiến về vận tốc mong muốn. */
  accel: number;
}

export const STEER_DEFAULT: SteerParams = { speed: 2.6, ring: 2.2, sep: 1.25, push: 9, accel: 6 };

/** Trạng thái bầy (mảng phẳng, cấp một lần). `active[i] = 0` thì đứng yên (đang chết/tan) nhưng vẫn chiếm chỗ. */
export class CrowdSteer {
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly vx: Float32Array;
  readonly vz: Float32Array;
  readonly yaw: Float32Array;
  readonly active: Uint8Array;
  /** Chiều lượn vòng (+1/−1) của từng con. */
  readonly spin: Int8Array;
  readonly grid: CrowdGrid;

  constructor(
    readonly capacity: number,
    readonly p: SteerParams = STEER_DEFAULT,
    half = 40,
  ) {
    this.x = new Float32Array(capacity);
    this.z = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.yaw = new Float32Array(capacity);
    this.active = new Uint8Array(capacity);
    this.spin = new Int8Array(capacity).fill(1);
    this.grid = new CrowdGrid(capacity, p.sep, half);
  }

  /** Một bước lái cho `n` con đầu, mục tiêu ở (tx, tz). Không cấp phát. */
  step(dt: number, n: number, tx: number, tz: number): void {
    const { x, z, vx, vz, yaw, active, spin, grid, p } = this;
    grid.build(x, z, n, tx, tz);
    const { start, items, dim } = grid;
    const sep2 = p.sep * p.sep;
    const blend = Math.min(1, dt * p.accel);
    for (let i = 0; i < n; i++) {
      if (!active[i]) continue;
      const xi = x[i]!;
      const zi = z[i]!;
      let dx = tx - xi;
      let dz = tz - zi;
      const d = Math.hypot(dx, dz) || 1e-6;
      dx /= d;
      dz /= d;
      // ngoài vành: lao thẳng tới; trong vành: lượn vòng (tiếp tuyến) và hơi lùi ra để không dồn vào tâm
      const inRing = d < p.ring ? 1 : 0;
      const toward = inRing ? (d - p.ring) / p.ring : 1;
      const tan = inRing ? spin[i]! : 0.15 * spin[i]!;
      let wx = dx * toward - dz * tan;
      let wz = dz * toward + dx * tan;
      const wl = Math.hypot(wx, wz) || 1;
      wx = (wx / wl) * p.speed;
      wz = (wz / wl) * p.speed;
      // tách nhau: 3×3 ô quanh con này
      const gx = grid.axis(xi, tx);
      const gz = grid.axis(zi, tz);
      let px = 0;
      let pz = 0;
      for (let oz = gz > 0 ? gz - 1 : 0; oz <= gz + 1 && oz < dim; oz++) {
        for (let ox = gx > 0 ? gx - 1 : 0; ox <= gx + 1 && ox < dim; ox++) {
          const c = oz * dim + ox;
          for (let k = start[c]!; k < start[c + 1]!; k++) {
            const j = items[k]!;
            if (j === i) continue;
            const ex = xi - x[j]!;
            const ez = zi - z[j]!;
            const e2 = ex * ex + ez * ez;
            if (e2 >= sep2) continue;
            if (e2 < 1e-8) {
              // trùng chỗ: đẩy theo hướng cố định theo chỉ số để tách được (xác định, không ngẫu nhiên)
              px += i > j ? 1 : -1;
              continue;
            }
            const e = Math.sqrt(e2);
            const f = (p.sep - e) / (p.sep * e);
            px += ex * f;
            pz += ez * f;
          }
        }
      }
      wx += px * p.push;
      wz += pz * p.push;
      const nvx = vx[i]! + (wx - vx[i]!) * blend;
      const nvz = vz[i]! + (wz - vz[i]!) * blend;
      vx[i] = nvx;
      vz[i] = nvz;
      x[i] = xi + nvx * dt;
      z[i] = zi + nvz * dt;
      // quay mặt theo hướng chạy (trong vành thì nhìn mục tiêu), xoay dần
      const want = inRing ? Math.atan2(dx, dz) : Math.atan2(nvx, nvz);
      let dy = want - yaw[i]!;
      if (dy > Math.PI) dy -= Math.PI * 2;
      else if (dy < -Math.PI) dy += Math.PI * 2;
      yaw[i] = yaw[i]! + dy * Math.min(1, dt * 10);
    }
  }
}

/** PRNG xác định (mulberry32): cùng hạt giống thì bầy sinh/chết giống nhau giữa các lần đo. */
export function crowdRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cỡ bầy tối đa của spike (bộ đệm cấp sẵn chừng này bản thể). */
export const DV_CROWD_MAX = 1000;

/** Kẹp cỡ bầy vào 0..DV_CROWD_MAX (số nguyên). */
export function clampCrowd(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.min(DV_CROWD_MAX, Math.floor(n))) : 0;
}

/** Mức LOD có thật gần `want` nhất trong danh sách mức của asset. */
export function pickLod(levels: readonly number[], want: number): number {
  let best = levels[0] ?? 0;
  for (const l of levels) if (Math.abs(l - want) < Math.abs(best - want)) best = l;
  return best;
}
