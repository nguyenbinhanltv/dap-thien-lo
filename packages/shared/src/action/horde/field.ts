// Biển Quái: bầy quái lính dạng MẢNG PHẲNG (structure-of-arrays) + lưới đều để hỏi láng giềng và hỏi vùng (tròn / quạt / đường thẳng / vành).
// Không cấp phát trong bước: mọi bộ đệm cấp một lần theo `capacity`. Xác định: duyệt theo chỉ số ô nhớ, lưới xếp bằng sắp xếp đếm (thứ tự ổn định),
// không dùng đồng hồ hay Math.random. Không biết gì về sát thương/luật trận: `HordeSim` (sim.ts) lo phần đó.

export interface FieldArena {
  cx: number;
  cz: number;
  half: number;
}

/** Tham số lái của bầy. */
export interface FieldSteer {
  /** Độ bám hướng (1/giây): vận tốc tiến về vận tốc mong muốn. */
  accel: number;
  /** Lực tách (m/s ở mức chồng hoàn toàn). */
  push: number;
  /** Khoảng tách = (r_a + r_b) × hệ số này. */
  sepMul: number;
  /** Phần lượn ngang khi đang lao tới (bầy tỏa ra bọc quanh thay vì xếp hàng) và khi đã áp sát. */
  drift: number;
  orbit: number;
  /** Hệ số tắt dần mỗi bước của vận tốc bị đánh bật. */
  knockDamp: number;
  /** Phần chồng thân được sửa thẳng vào vị trí mỗi bước (0..0,5; mỗi con của một cặp nhận phần này). */
  hard: number;
}

export const FIELD_STEER: FieldSteer = { accel: 7, push: 8, sepMul: 1.12, drift: 0.18, orbit: 0.3, knockDamp: 0.78, hard: 0.4 };

/** Cạnh ô lưới (m): ≥ khoảng tách lớn nhất để tách nhau chỉ cần xét 3×3 ô. */
export const FIELD_CELL = 1.5;

export class MinionField {
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly vx: Float32Array;
  readonly vz: Float32Array;
  /** Vận tốc bị đánh bật (m/s), tắt dần. */
  readonly kx: Float32Array;
  readonly kz: Float32Array;
  readonly yaw: Float32Array;
  readonly rad: Float32Array;
  readonly spd: Float32Array;
  readonly hp: Int32Array;
  readonly type: Uint8Array;
  readonly alive: Uint8Array;
  /** Chiều lượn (+1/−1). */
  readonly spin: Int8Array;
  /** 1 = đang chạm người chơi ở bước vừa rồi (trong tầm cắn). */
  readonly touch: Uint8Array;
  /** Bước sớm nhất được cắn tiếp; bước cú cắn đang vung sẽ trúng (0 = không vung). */
  readonly biteAt: Int32Array;
  readonly biteDue: Int32Array;
  /** Mã phát bắn gần nhất đã trúng con này (kiếm bay không trúng lại cùng một con). */
  readonly shot: Int32Array;
  /** Số con đang sống và mốc ô nhớ cao nhất đang dùng (+1): mọi vòng lặp chạy 0..hi. */
  n = 0;
  hi = 0;
  /** Kết quả của lần hỏi vùng gần nhất (ô nhớ), dùng lại giữa các lần hỏi. */
  readonly out: Int32Array;
  /** Khoảng cách mép–điểm của kết quả `nearest` gần nhất. */
  nearD = 0;
  /** Tâm tốp dày nhất của lần `dense` gần nhất. */
  denseX = 0;
  denseZ = 0;
  readonly dim: number;
  private readonly start: Int32Array;
  private readonly fill: Int32Array;
  private readonly items: Int32Array;
  private readonly cellOf: Int32Array;
  /** Số con CÒN SỐNG của từng ô kể từ lần `rebuild` trước (`kill` trừ dần): `dense` chấm điểm bằng mảng này để không ngắm vào tốp vừa bị hạ. */
  private readonly live: Int32Array;
  private readonly keys: Uint32Array;
  private firstFree = 0;
  private readonly gx0: number;
  private readonly gz0: number;
  private readonly maxRad = 0.8;

  constructor(
    readonly capacity: number,
    readonly arena: FieldArena,
    readonly steer: FieldSteer = FIELD_STEER,
    readonly cell = FIELD_CELL,
  ) {
    // `sortOut` gói ô nhớ vào 16 bit thấp của khóa
    if (!(capacity > 0 && capacity <= 65536)) throw new Error('MinionField: capacity phải trong 1..65536');
    const c = capacity;
    this.x = new Float32Array(c);
    this.z = new Float32Array(c);
    this.vx = new Float32Array(c);
    this.vz = new Float32Array(c);
    this.kx = new Float32Array(c);
    this.kz = new Float32Array(c);
    this.yaw = new Float32Array(c);
    this.rad = new Float32Array(c);
    this.spd = new Float32Array(c);
    this.hp = new Int32Array(c);
    this.type = new Uint8Array(c);
    this.alive = new Uint8Array(c);
    this.spin = new Int8Array(c);
    this.touch = new Uint8Array(c);
    this.biteAt = new Int32Array(c);
    this.biteDue = new Int32Array(c);
    this.shot = new Int32Array(c);
    this.out = new Int32Array(c);
    this.keys = new Uint32Array(c);
    const span = (arena.half + 1) * 2;
    this.dim = Math.max(1, Math.ceil(span / cell));
    this.gx0 = arena.cx - span / 2;
    this.gz0 = arena.cz - span / 2;
    this.start = new Int32Array(this.dim * this.dim + 1);
    this.fill = new Int32Array(this.dim * this.dim);
    this.items = new Int32Array(c);
    this.cellOf = new Int32Array(c).fill(-1);
    this.live = new Int32Array(this.dim * this.dim);
  }

  /** Chỉ số ô theo trục x / z (kẹp vào biên lưới). */
  ax(v: number): number {
    const i = Math.floor((v - this.gx0) / this.cell);
    return i < 0 ? 0 : i >= this.dim ? this.dim - 1 : i;
  }
  az(v: number): number {
    const i = Math.floor((v - this.gz0) / this.cell);
    return i < 0 ? 0 : i >= this.dim ? this.dim - 1 : i;
  }

  /** Sinh một con vào ô nhớ trống thấp nhất; −1 nếu đầy. Con mới vào lưới ở lần `rebuild` kế. */
  spawn(type: number, x: number, z: number, hp: number, rad: number, spd: number, yaw: number, spin: number): number {
    let i = this.firstFree;
    const { alive, capacity } = this;
    while (i < capacity && alive[i]) i++;
    if (i >= capacity) return -1;
    this.firstFree = i + 1;
    alive[i] = 1;
    this.type[i] = type;
    this.x[i] = x;
    this.z[i] = z;
    this.vx[i] = 0;
    this.vz[i] = 0;
    this.kx[i] = 0;
    this.kz[i] = 0;
    this.yaw[i] = yaw;
    this.rad[i] = rad;
    this.spd[i] = spd;
    this.hp[i] = hp;
    this.spin[i] = spin >= 0 ? 1 : -1;
    this.touch[i] = 0;
    this.biteAt[i] = 0;
    this.biteDue[i] = 0;
    this.shot[i] = 0;
    this.n++;
    // chưa vào lưới tới lần `rebuild` kế
    this.cellOf[i] = -1;
    if (i >= this.hi) this.hi = i + 1;
    return i;
  }

  kill(i: number): void {
    if (!this.alive[i]) return;
    this.alive[i] = 0;
    this.n--;
    const c = this.cellOf[i]!;
    if (c >= 0) {
      this.live[c]!--;
      this.cellOf[i] = -1;
    }
    if (i < this.firstFree) this.firstFree = i;
    while (this.hi > 0 && !this.alive[this.hi - 1]) this.hi--;
  }

  /** Xếp các con đang sống vào lưới (sắp xếp đếm, O(hi + số ô)). Gọi sau khi di chuyển; các lần hỏi vùng đọc lưới này. */
  rebuild(): void {
    const { start, fill, items, cellOf, live, dim, alive, x, z, hi } = this;
    start.fill(0);
    for (let i = 0; i < hi; i++) {
      if (!alive[i]) continue;
      const c = this.az(z[i]!) * dim + this.ax(x[i]!);
      cellOf[i] = c;
      start[c + 1]!++;
    }
    const cells = dim * dim;
    for (let c = 0; c < cells; c++) {
      live[c] = start[c + 1]!;
      start[c + 1]! += start[c]!;
      fill[c] = start[c]!;
    }
    for (let i = 0; i < hi; i++) if (alive[i]) items[fill[cellOf[i]!]!++] = i;
  }

  /**
   * Một bước lái: lao về (tx, tz), tỏa ngang, tách nhau qua lưới 3×3 ô (đọc lưới của lần `rebuild` trước), cộng vận tốc bị đánh bật, kẹp trong sân,
   * không chui vào thân mục tiêu (bán kính `tr`); đặt `touch` cho con trong tầm `reach` tính từ mép. `chase` = false: đứng lảng vảng (người chơi gục).
   */
  step(dt: number, tx: number, tz: number, tr: number, reach: number, chase: boolean): void {
    const { x, z, vx, vz, kx, kz, yaw, rad, spd, alive, spin, touch, start, items, dim, steer, hi } = this;
    const blend = Math.min(1, dt * steer.accel);
    const A = this.arena;
    for (let i = 0; i < hi; i++) {
      if (!alive[i]) continue;
      const xi = x[i]!;
      const zi = z[i]!;
      const ri = rad[i]!;
      let dx = tx - xi;
      let dz = tz - zi;
      const d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
      dx /= d;
      dz /= d;
      const near = d - ri - tr <= reach;
      touch[i] = near && chase ? 1 : 0;
      const sp = spin[i]!;
      let wx: number;
      let wz: number;
      if (!chase) {
        wx = -dz * sp * 0.4;
        wz = dx * sp * 0.4;
      } else if (near) {
        wx = -dz * sp * steer.orbit;
        wz = dx * sp * steer.orbit;
      } else {
        wx = dx - dz * sp * steer.drift;
        wz = dz + dx * sp * steer.drift;
        const wl = Math.sqrt(wx * wx + wz * wz) || 1;
        wx /= wl;
        wz /= wl;
      }
      const s = spd[i]!;
      wx *= s;
      wz *= s;
      // tách nhau: 3×3 ô quanh con này
      const gx = this.ax(xi);
      const gz = this.az(zi);
      let px = 0;
      let pz = 0;
      // phần chồng thân thật sự: sửa thẳng vào vị trí (mỗi con nhận nửa phần của mình), để bầy ép vào người chơi không nén thành một khối
      let hx = 0;
      let hz = 0;
      const z1 = gz + 1 < dim ? gz + 1 : dim - 1;
      const x1 = gx + 1 < dim ? gx + 1 : dim - 1;
      for (let oz = gz > 0 ? gz - 1 : 0; oz <= z1; oz++) {
        for (let ox = gx > 0 ? gx - 1 : 0; ox <= x1; ox++) {
          const c = oz * dim + ox;
          const end = start[c + 1]!;
          for (let k = start[c]!; k < end; k++) {
            const j = items[k]!;
            if (j === i || !alive[j]) continue;
            const ex = xi - x[j]!;
            const ez = zi - z[j]!;
            const sep = (ri + rad[j]!) * steer.sepMul;
            const e2 = ex * ex + ez * ez;
            if (e2 >= sep * sep) continue;
            if (e2 < 1e-8) {
              // trùng chỗ: đẩy theo hướng cố định theo chỉ số (xác định, không ngẫu nhiên)
              px += i > j ? 1 : -1;
              continue;
            }
            const e = Math.sqrt(e2);
            const f = (sep - e) / (sep * e);
            px += ex * f;
            pz += ez * f;
            const over = ri + rad[j]! - e;
            if (over > 0) {
              hx += (ex / e) * over;
              hz += (ez / e) * over;
            }
          }
        }
      }
      // bị chặn phía trước (phần chồng đẩy ngược hướng tới mục tiêu): bớt lao tới, xếp sau thay vì ép vào
      const block = -(hx * dx + hz * dz);
      if (block > 0) {
        const k = block > 0.2 ? 0.2 : 1 - block * 4;
        wx *= k;
        wz *= k;
      }
      wx += px * steer.push;
      wz += pz * steer.push;
      const nvx = vx[i]! + (wx - vx[i]!) * blend;
      const nvz = vz[i]! + (wz - vz[i]!) * blend;
      vx[i] = nvx;
      vz[i] = nvz;
      let nx = xi + (nvx + kx[i]!) * dt + hx * steer.hard;
      let nz = zi + (nvz + kz[i]!) * dt + hz * steer.hard;
      kx[i] = kx[i]! * steer.knockDamp;
      kz[i] = kz[i]! * steer.knockDamp;
      // không chui vào thân mục tiêu
      const ox = nx - tx;
      const oz2 = nz - tz;
      const o2 = ox * ox + oz2 * oz2;
      const min = ri + tr;
      if (o2 < min * min && o2 > 1e-10) {
        const o = Math.sqrt(o2);
        nx = tx + (ox / o) * min;
        nz = tz + (oz2 / o) * min;
      }
      const lim = A.half - ri;
      nx = nx < A.cx - lim ? A.cx - lim : nx > A.cx + lim ? A.cx + lim : nx;
      nz = nz < A.cz - lim ? A.cz - lim : nz > A.cz + lim ? A.cz + lim : nz;
      x[i] = nx;
      z[i] = nz;
      // quay mặt: áp sát thì nhìn mục tiêu, còn lại theo hướng chạy; xoay dần
      const want = near || !chase ? Math.atan2(dx, dz) : Math.atan2(nvx, nvz);
      let dy = want - yaw[i]!;
      if (dy > Math.PI) dy -= Math.PI * 2;
      else if (dy < -Math.PI) dy += Math.PI * 2;
      yaw[i] = yaw[i]! + dy * Math.min(1, dt * 10);
    }
  }

  /** Đẩy quái lính ra khỏi một thân tròn lớn (tinh anh, Ải Chủ). */
  pushOut(cx: number, cz: number, r: number): void {
    const n = this.circle(cx, cz, r);
    const { out, x, z, rad } = this;
    for (let k = 0; k < n; k++) {
      const i = out[k]!;
      const dx = x[i]! - cx;
      const dz = z[i]! - cz;
      const d = Math.sqrt(dx * dx + dz * dz);
      const min = r + rad[i]!;
      if (d >= min || d < 1e-6) continue;
      x[i] = cx + (dx / d) * min;
      z[i] = cz + (dz / d) * min;
    }
  }

  // ---- hỏi vùng: ghi ô nhớ vào `out`, trả số lượng. Thứ tự: theo ô lưới (hàng z rồi cột x), trong ô theo chỉ số tăng dần ----

  /** Quái lính có thân chạm hình tròn tâm (cx, cz) bán kính `r`. */
  circle(cx: number, cz: number, r: number): number {
    const { x, z, rad, alive, start, items, dim, out } = this;
    const pad = r + this.maxRad;
    const x0 = this.ax(cx - pad);
    const x1 = this.ax(cx + pad);
    const z0 = this.az(cz - pad);
    const z1 = this.az(cz + pad);
    let n = 0;
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        const c = gz * dim + gx;
        const end = start[c + 1]!;
        for (let k = start[c]!; k < end; k++) {
          const j = items[k]!;
          if (!alive[j]) continue;
          const dx = x[j]! - cx;
          const dz = z[j]! - cz;
          const rr = r + rad[j]!;
          if (dx * dx + dz * dz <= rr * rr) out[n++] = j;
        }
      }
    }
    return n;
  }

  /** Vành (quỹ đạo kiếm xoay): thân chạm dải bán kính r0..r1 quanh tâm. */
  ring(cx: number, cz: number, r0: number, r1: number): number {
    const n = this.circle(cx, cz, r1);
    const { out, x, z, rad } = this;
    let m = 0;
    for (let k = 0; k < n; k++) {
      const j = out[k]!;
      const dx = x[j]! - cx;
      const dz = z[j]! - cz;
      const inner = r0 - rad[j]!;
      if (inner <= 0 || dx * dx + dz * dz >= inner * inner) out[m++] = j;
    }
    return m;
  }

  /** Quạt (nón): trong tầm `r` (tính tới mép thân) từ gốc và lệch hướng (dx, dz) không quá nửa góc có cos = `cosHalf`. */
  fan(ox: number, oz: number, dx: number, dz: number, r: number, cosHalf: number): number {
    const n = this.circle(ox, oz, r);
    const { out, x, z } = this;
    let m = 0;
    for (let k = 0; k < n; k++) {
      const j = out[k]!;
      const ex = x[j]! - ox;
      const ez = z[j]! - oz;
      const d = Math.sqrt(ex * ex + ez * ez);
      if (d < 1e-6 || (ex * dx + ez * dz) / d >= cosHalf) out[m++] = j;
    }
    return m;
  }

  /** Đường thẳng: từ gốc theo hướng đơn vị (dx, dz), dài `len`, nửa bề rộng `half` (cộng bán kính thân). */
  line(ox: number, oz: number, dx: number, dz: number, len: number, half: number): number {
    const { x, z, rad, alive, start, items, dim, out } = this;
    const ex = ox + dx * len;
    const ez = oz + dz * len;
    const pad = half + this.maxRad;
    const x0 = this.ax(Math.min(ox, ex) - pad);
    const x1 = this.ax(Math.max(ox, ex) + pad);
    const z0 = this.az(Math.min(oz, ez) - pad);
    const z1 = this.az(Math.max(oz, ez) + pad);
    let n = 0;
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        const c = gz * dim + gx;
        const end = start[c + 1]!;
        for (let k = start[c]!; k < end; k++) {
          const j = items[k]!;
          if (!alive[j]) continue;
          const rx = x[j]! - ox;
          const rz = z[j]! - oz;
          const rj = rad[j]!;
          const along = rx * dx + rz * dz;
          if (along < -rj || along > len + rj) continue;
          const perp = rx * dz - rz * dx;
          if ((perp < 0 ? -perp : perp) <= half + rj) out[n++] = j;
        }
      }
    }
    return n;
  }

  /** Con gần (x, z) nhất có mép trong `maxR`; −1 nếu không có. Hòa thì ô nhớ nhỏ hơn. Khoảng cách mép ghi vào `nearD`. */
  nearest(px: number, pz: number, maxR: number): number {
    const { x, z, rad, alive, start, items, dim } = this;
    const pad = maxR + this.maxRad;
    const x0 = this.ax(px - pad);
    const x1 = this.ax(px + pad);
    const z0 = this.az(pz - pad);
    const z1 = this.az(pz + pad);
    let best = -1;
    let bd = maxR;
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        const c = gz * dim + gx;
        const end = start[c + 1]!;
        for (let k = start[c]!; k < end; k++) {
          const j = items[k]!;
          if (!alive[j]) continue;
          const dx = x[j]! - px;
          const dz = z[j]! - pz;
          const d = Math.sqrt(dx * dx + dz * dz) - rad[j]!;
          if (d < bd || (d === bd && (best < 0 || j < best))) {
            if (d > maxR) continue;
            bd = d;
            best = j;
          }
        }
      }
    }
    this.nearD = bd;
    return best;
  }

  /**
   * Tốp quái dày nhất quanh (px, pz): xét mọi ô lưới có quái nằm trong `range`, chấm điểm bằng số quái trong khối ô vuông nửa cạnh ≈ `rad` quanh ô đó
   * (đếm số con còn sống theo ô của lần `rebuild` trước, không duyệt từng con), hòa thì ô có chỉ số nhỏ hơn. Tâm = trọng tâm các con đang sống trong 3×3 ô quanh ô thắng,
   * kẹp vào trong `range`; ghi vào `denseX` / `denseZ`. Trả điểm (0 = không có quái trong tầm). Không cấp phát.
   */
  dense(px: number, pz: number, range: number, rad: number): number {
    const { start, items, live, dim, cell, alive, x, z } = this;
    const k = Math.max(1, Math.min(4, Math.round(rad / cell)));
    const x0 = this.ax(px - range);
    const x1 = this.ax(px + range);
    const z0 = this.az(pz - range);
    const z1 = this.az(pz + range);
    const reach = range + cell * 0.71;
    const r2 = reach * reach;
    let best = 0;
    let bx = -1;
    let bz = -1;
    for (let gz = z0; gz <= z1; gz++) {
      const cz = this.gz0 + (gz + 0.5) * cell - pz;
      for (let gx = x0; gx <= x1; gx++) {
        const c = gz * dim + gx;
        if (live[c]! <= 0) continue;
        const cx = this.gx0 + (gx + 0.5) * cell - px;
        if (cx * cx + cz * cz > r2) continue;
        let sum = 0;
        const b0 = gz - k < 0 ? 0 : gz - k;
        const b1 = gz + k >= dim ? dim - 1 : gz + k;
        const a0 = gx - k < 0 ? 0 : gx - k;
        const a1 = gx + k >= dim ? dim - 1 : gx + k;
        for (let oz = b0; oz <= b1; oz++) {
          const row = oz * dim;
          for (let ox = a0; ox <= a1; ox++) sum += live[row + ox]!;
        }
        if (sum > best) {
          best = sum;
          bx = gx;
          bz = gz;
        }
      }
    }
    if (best === 0) return 0;
    let sx = 0;
    let sz = 0;
    let m = 0;
    const b1 = bz + 1 >= dim ? dim - 1 : bz + 1;
    const a1 = bx + 1 >= dim ? dim - 1 : bx + 1;
    for (let oz = bz > 0 ? bz - 1 : 0; oz <= b1; oz++) {
      for (let ox = bx > 0 ? bx - 1 : 0; ox <= a1; ox++) {
        const c = oz * dim + ox;
        const end = start[c + 1]!;
        for (let q = start[c]!; q < end; q++) {
          const j = items[q]!;
          if (!alive[j]) continue;
          sx += x[j]!;
          sz += z[j]!;
          m++;
        }
      }
    }
    let tx = m > 0 ? sx / m : this.gx0 + (bx + 0.5) * cell;
    let tz = m > 0 ? sz / m : this.gz0 + (bz + 0.5) * cell;
    const dx = tx - px;
    const dz = tz - pz;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > range && d > 1e-6) {
      tx = px + (dx / d) * range;
      tz = pz + (dz / d) * range;
    }
    this.denseX = tx;
    this.denseZ = tz;
    return best;
  }

  /** Xếp `n` kết quả đầu của `out` theo khoảng cách tới (cx, cz) tăng dần (hòa: ô nhớ nhỏ trước). Không cấp phát. */
  sortOut(n: number, cx: number, cz: number): void {
    const { keys, out, x, z } = this;
    keys.fill(0xffffffff);
    for (let k = 0; k < n; k++) {
      const j = out[k]!;
      const dx = x[j]! - cx;
      const dz = z[j]! - cz;
      const q = Math.min(65535, Math.floor(Math.sqrt(dx * dx + dz * dz) * 1024));
      keys[k] = ((q << 16) | j) >>> 0;
    }
    keys.sort();
    for (let k = 0; k < n; k++) out[k] = keys[k]! & 0xffff;
  }
}
