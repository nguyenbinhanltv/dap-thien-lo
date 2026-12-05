// Bể bản thể của MỘT loại quái lính ở sân khấu Biển Quái: nối ô nhớ của `MinionField` (mô phỏng 30 Hz) với bản thể của `CrowdMesh` (vẽ mỗi khung).
// Phần thuần (không import three): ghi thẳng vào ba mảng của bầy (tư thế, hoạt ảnh, hiệu ứng) qua mặt `CrowdSink`, nên test node chạy được.
// Bản thể luôn dồn kín [0, n): bỏ một bản thể thì chép bản thể cuối vào chỗ trống (`move`). Quái chết đã rời `MinionField` ngay trong bước mô phỏng,
// nên bể tự giữ xác: bật lùi theo hướng đòn, phát clip chết và tan mực rồi mới trả ô. Không cấp phát trong vòng mỗi khung.
import { tunables } from '../../base/tune';

/** Mặt ghi của `CrowdMesh` mà bể cần. */
export interface CrowdSink {
  readonly capacity: number;
  readonly pose: Float32Array;
  readonly fx: Float32Array;
  count: number;
  setClip(i: number, clip: number, speed?: number, phase?: number): void;
  move(from: number, to: number): void;
}

/** Mặt đọc của `MinionField` mà bể cần. */
export interface FieldView {
  readonly alive: Uint8Array;
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly yaw: Float32Array;
}

export const POOL_RUN = 0;
export const POOL_BITE = 1;
/** Vừa sinh: hiện dần từ mực (tan ngược). */
export const POOL_RISE = 2;
export const POOL_DYING = 3;

/**
 * Hằng số hình của quái lính (chỉ trình bày; chỉnh sống ở Diễn Võ Trường, mô-đun Quái, nhóm `mon.minion`). `dieSec` còn quyết nhịp clip chết lúc
 * dựng bể (`dieRate`), nên đổi núm này chỉ áp đủ cho bể dựng sau đó.
 */
export const MINION_FX = tunables('mon.minion', {
  /** Chớp trúng đòn (giây), khớp `TM_HURT_DUR`. */
  flashSec: { v: 0.22, min: 0.02, max: 1, step: 0.01, unit: 's', label: 'dienvo.knob.minion.flashSec' },
  /** Hiện dần lúc sinh (giây). */
  riseSec: { v: 0.3, min: 0.02, max: 2, step: 0.01, unit: 's', label: 'dienvo.knob.minion.riseSec' },
  /** Từ lúc chết tới lúc trả ô (giây): clip chết phát nhanh, mực tan từ `dissolveFrom` phần đầu. */
  dieSec: { v: 0.62, min: 0.1, max: 3, step: 0.02, unit: 's', label: 'dienvo.knob.minion.dieSec' },
  dissolveFrom: { v: 0.3, min: 0, max: 0.95, step: 0.01, label: 'dienvo.knob.minion.dissolveFrom' },
  /** Vận tốc bật lùi của xác (m/s) và hệ số hãm (1/giây). */
  knock: { v: 6.5, min: 0, max: 20, step: 0.1, unit: 'm/s', label: 'dienvo.knob.minion.knock' },
  knockDamp: { v: 7, min: 0.5, max: 30, step: 0.5, unit: '1/s', label: 'dienvo.knob.minion.knockDamp' },
  /** Hệ số bám theo vị trí mô phỏng (1/giây): mô phỏng 30 Hz, vẽ 60+ Hz. */
  follow: { v: 22, min: 1, max: 60, step: 1, unit: '1/s', label: 'dienvo.knob.minion.follow' },
  /** Tốc độ quay mặt (1/giây). */
  turn: { v: 14, min: 1, max: 60, step: 1, unit: '1/s', label: 'dienvo.knob.minion.turn' },
});

export interface MinionPoolOpts {
  /** Chỉ số clip trong VAT. */
  clips: { run: number; bite: number; death: number };
  /** Thời lượng clip (giây). */
  clipDur: readonly [number, number, number];
  /** Cỡ vẽ của một con (đã nhân cỡ model). */
  scale: number;
  /** Tốc độ phát clip chạy. */
  runRate: number;
  /** Số ngẫu nhiên 0..1 chỉ dùng cho hình (lệch nhịp, lệch cỡ); KHÔNG phải PRNG của mô phỏng. */
  rng: () => number;
}

const TAU = Math.PI * 2;

export class MinionPool {
  /** Số bản thể đang dùng (sống + xác đang tan). */
  n = 0;
  /** Số xác đang tan. */
  dying = 0;
  /** Ô nhớ mô phỏng của bản thể (−1 = xác, không còn nối). */
  readonly slot: Int16Array;
  readonly state: Uint8Array;
  readonly timer: Float32Array;
  private readonly kx: Float32Array;
  private readonly kz: Float32Array;
  private readonly dieRate: number;

  constructor(
    private readonly mesh: CrowdSink,
    /** Ô nhớ mô phỏng → bản thể trong bể của loại nó (−1 = không vẽ); dùng chung giữa các bể. */
    private readonly slotInst: Int16Array,
    private readonly o: MinionPoolOpts,
  ) {
    const c = mesh.capacity;
    this.slot = new Int16Array(c).fill(-1);
    this.state = new Uint8Array(c);
    this.timer = new Float32Array(c);
    this.kx = new Float32Array(c);
    this.kz = new Float32Array(c);
    // clip chết phát vừa hết trong `dieSec` (không chậm hơn nhịp gốc)
    this.dieRate = Math.max(1, o.clipDur[2] / MINION_FX.dieSec);
  }

  /** Sinh một con ở ô nhớ `slot`. Bể đầy thì cướp chỗ một xác đang tan; không còn thì bỏ (−1, con này không được vẽ). */
  spawn(slot: number, x: number, y: number, z: number, yaw: number): number {
    if (this.slotInst[slot]! >= 0) return this.slotInst[slot]!;
    if (this.n >= this.mesh.capacity && !this.evict()) return -1;
    const k = this.n++;
    const m = this.mesh;
    const r = this.o.rng;
    this.slot[k] = slot;
    this.slotInst[slot] = k;
    this.state[k] = POOL_RISE;
    this.timer[k] = MINION_FX.riseSec;
    this.kx[k] = 0;
    this.kz[k] = 0;
    const p = k * 4;
    m.pose[p] = x;
    m.pose[p + 1] = y;
    m.pose[p + 2] = z;
    m.pose[p + 3] = yaw;
    m.fx[p] = 0;
    m.fx[p + 1] = 1;
    m.fx[p + 2] = this.o.scale * (0.9 + r() * 0.2);
    m.fx[p + 3] = r();
    m.setClip(k, this.o.clips.run, this.o.runRate * (0.92 + r() * 0.16), r() * this.o.clipDur[0]);
    m.count = this.n;
    return k;
  }

  /** Trúng đòn: chớp; chết thì tách khỏi ô nhớ, bật lùi theo (dx, dz) và bắt đầu tan. */
  hit(k: number, kill: boolean, dx: number, dz: number): void {
    if (k < 0 || k >= this.n) return;
    this.mesh.fx[k * 4] = 1;
    if (kill) this.die(k, dx, dz);
  }

  /** Bắt đầu cắn: phát clip cắn một lần rồi về chạy. */
  bite(k: number): void {
    if (k < 0 || k >= this.n || this.state[k]! >= POOL_DYING) return;
    this.state[k] = POOL_BITE;
    this.timer[k] = this.o.clipDur[1];
    this.mesh.fx[k * 4 + 1] = 0;
    this.mesh.setClip(k, this.o.clips.bite);
  }

  /** Tách bản thể đang nối với ô nhớ `slot` thành xác (ô nhớ sắp được dùng lại, hoặc con này chết mà không có sự kiện). */
  orphan(slot: number): void {
    const k = this.slotInst[slot]!;
    if (k >= 0 && k < this.n && this.slot[k] === slot) this.die(k, 0, 0);
    else this.slotInst[slot] = -1;
  }

  private die(k: number, dx: number, dz: number): void {
    if (this.state[k]! >= POOL_DYING) return;
    const s = this.slot[k]!;
    if (s >= 0) this.slotInst[s] = -1;
    this.slot[k] = -1;
    this.state[k] = POOL_DYING;
    this.timer[k] = MINION_FX.dieSec;
    this.kx[k] = dx * MINION_FX.knock;
    this.kz[k] = dz * MINION_FX.knock;
    this.dying++;
    this.mesh.setClip(k, this.o.clips.death, this.dieRate);
  }

  private evict(): boolean {
    for (let k = 0; k < this.n; k++) {
      if (this.state[k]! >= POOL_DYING) {
        this.free(k);
        return true;
      }
    }
    return false;
  }

  private free(k: number): void {
    const last = this.n - 1;
    const s = this.slot[k]!;
    if (s >= 0) this.slotInst[s] = -1;
    if (this.state[k]! >= POOL_DYING) this.dying--;
    if (k !== last) {
      this.mesh.move(last, k);
      const ls = this.slot[last]!;
      this.slot[k] = ls;
      this.state[k] = this.state[last]!;
      this.timer[k] = this.timer[last]!;
      this.kx[k] = this.kx[last]!;
      this.kz[k] = this.kz[last]!;
      if (ls >= 0) this.slotInst[ls] = k;
    }
    this.slot[last] = -1;
    this.n = last;
    this.mesh.count = last;
  }

  /** Một khung: bám vị trí mô phỏng (làm mượt), chớp tắt dần, xác bật lùi + tan rồi trả ô. `y` = độ cao mặt sân. */
  update(dt: number, f: FieldView, y: number): void {
    const m = this.mesh;
    const { pose, fx } = m;
    const { slot, state, timer, kx, kz } = this;
    const fl = dt / MINION_FX.flashSec;
    const a = 1 - Math.exp(-dt * MINION_FX.follow);
    const at = 1 - Math.exp(-dt * MINION_FX.turn);
    const damp = Math.exp(-dt * MINION_FX.knockDamp);
    // đọc núm một lần mỗi khung (vòng dưới chạy cho từng con)
    const dieSec = MINION_FX.dieSec;
    const dFrom = MINION_FX.dissolveFrom;
    const dSpan = 1 - dFrom;
    const riseSec = MINION_FX.riseSec;
    // duyệt ngược: trả ô chép bản thể cuối (đã xử lý) vào chỗ trống
    for (let k = this.n - 1; k >= 0; k--) {
      const p = k * 4;
      const h = fx[p]! - fl;
      fx[p] = h > 0 ? h : 0;
      const st = state[k]!;
      if (st === POOL_DYING) {
        const left = timer[k]! - dt;
        if (left <= 0) {
          this.free(k);
          continue;
        }
        timer[k] = left;
        pose[p] = pose[p]! + kx[k]! * dt;
        pose[p + 2] = pose[p + 2]! + kz[k]! * dt;
        kx[k] = kx[k]! * damp;
        kz[k] = kz[k]! * damp;
        const u = 1 - left / dieSec;
        fx[p + 1] = u <= dFrom ? 0 : (u - dFrom) / dSpan;
        continue;
      }
      const s = slot[k]!;
      if (s < 0 || !f.alive[s]) {
        // chết mà không có sự kiện (núm dev hạ hết quái, bộ đệm sự kiện tràn): vẫn tan như thường
        this.die(k, 0, 0);
        continue;
      }
      if (st !== POOL_RUN) {
        const left = timer[k]! - dt;
        timer[k] = left;
        if (st === POOL_RISE) fx[p + 1] = left > 0 ? left / riseSec : 0;
        if (left <= 0) {
          state[k] = POOL_RUN;
          if (st === POOL_BITE) m.setClip(k, this.o.clips.run, this.o.runRate);
        }
      }
      pose[p] = pose[p]! + (f.x[s]! - pose[p]!) * a;
      pose[p + 1] = y;
      pose[p + 2] = pose[p + 2]! + (f.z[s]! - pose[p + 2]!) * a;
      let d = (f.yaw[s]! - pose[p + 3]!) % TAU;
      if (d > Math.PI) d -= TAU;
      else if (d < -Math.PI) d += TAU;
      pose[p + 3] = pose[p + 3]! + d * at;
    }
  }

  /** Ghi thời gian còn lại của mọi xác đang tan vào `out` từ chỉ số `off`; trả số xác đã ghi. */
  dyingTimers(out: Float32Array, off: number): number {
    let m = 0;
    for (let k = 0; k < this.n && off + m < out.length; k++) if (this.state[k]! >= POOL_DYING) out[off + m++] = this.timer[k]!;
    return m;
  }

  /** Trả ô ngay cho tối đa `budget` xác có thời gian còn lại ≤ `th` (xác cũ nhất); trả số xác đã bỏ. */
  dropDying(th: number, budget: number): number {
    let freed = 0;
    // duyệt ngược: `free` chép bản thể cuối (đã duyệt) vào chỗ trống
    for (let k = this.n - 1; k >= 0 && freed < budget; k--) {
      if (this.state[k]! >= POOL_DYING && this.timer[k]! <= th) {
        this.free(k);
        freed++;
      }
    }
    return freed;
  }

  /** Bỏ hết (đổi trận). */
  clear(): void {
    for (let k = 0; k < this.n; k++) {
      const s = this.slot[k]!;
      if (s >= 0) this.slotInst[s] = -1;
      this.slot[k] = -1;
    }
    this.n = 0;
    this.dying = 0;
    this.mesh.count = 0;
  }
}

/**
 * Trần xác đang tan dùng CHUNG cho mọi bể (mọi loại quái lính): tổng vượt `cap` thì bỏ ngay các xác cũ nhất (ít thời gian còn lại nhất), bất kể loại.
 * Trước H5 mỗi bể có chỗ dư riêng nên với hai–ba loại quái số bản thể vẽ được tới 2–3 × (trần sống + 96); giờ tổng luôn ≤ trần sống + `cap`.
 * `scratch` cấp sẵn (≥ tổng sức chứa các bể), không cấp phát mỗi khung. Trả số xác đã bỏ.
 */
export function capCorpses(pools: readonly MinionPool[], cap: number, scratch: Float32Array): number {
  let total = 0;
  for (const p of pools) total += p.dying;
  const excess = total - cap;
  if (excess <= 0) return 0;
  let m = 0;
  for (const p of pools) m += p.dyingTimers(scratch, m);
  // sắp cả bộ đệm (phần thừa = +∞ nằm cuối) thay vì `subarray`: không tạo đối tượng view mỗi khung
  scratch.fill(Number.POSITIVE_INFINITY, m);
  scratch.sort();
  const th = scratch[Math.min(m, excess) - 1]!;
  let freed = 0;
  for (const p of pools) {
    if (freed >= excess) break;
    freed += p.dropDying(th, excess - freed);
  }
  return freed;
}
