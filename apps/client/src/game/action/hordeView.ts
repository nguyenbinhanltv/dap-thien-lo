// Trình bày bầy quái lính của Biển Quái (`?play=horde`, docs/handbook/horde.md): đọc `HordeSim` (packages/shared/src/action/horde) và vẽ quái lính bằng
// `CrowdMesh` (VAT, MỘT draw call mỗi loại quái) + một lưới bóng chạm đất cho cả bầy. Tinh anh, Ải Chủ và người chơi vẫn đi đường model có xương sẵn có
// (`StagePresenter`). Chỉ là hình: không đổi mô phỏng, không gửi gì lên server.
//  - Nạp: nướng VAT + biên dịch trước pipeline (`eng.warmObject`) TRƯỚC khi trận chạy (`ready`), nên con quái đầu tiên xuất hiện không khựng.
//  - Mỗi bước mô phỏng (`onStep`): đọc `HordeEvents` (sinh, trúng đòn/chết, cắn, kiếm bay) → bể bản thể (`MinionPool`), số chí mạng (có trần), lưỡi kiếm bay.
//  - Mỗi khung (`update`): bám vị trí mô phỏng có làm mượt, chớp trúng đòn, xác bật lùi + tan mực, ghi bộ đệm bản thể (không cấp phát).
// Quái lính KHÔNG có nhãn, thanh máu hay vạch báo; số sát thương chỉ hiện khi chí mạng.
import * as THREE from 'three/webgpu';
import { HEF_CRIT, HEF_KILL, HEV_BITE, HEV_HIT, HEV_SHOT, HEV_SPAWN, SEA_CAPACITY, SEA_SWORD, type HordeSim, type HordeSpec } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import { logger } from '../../base/log';
import type { Game } from '../engine';
import { longUyenFx, swordOfModel } from '../fx/longUyenFx';
import { CrowdShadow } from '../../render/crowd/crowdShadow';
import { THUYMAC } from '../../render/style/thuymac/env';
import { longUyenCast } from '../../render/vfx/longUyenCast';
import { CROWD_BITE, CROWD_DEATH, CROWD_RUN, crowdCapable, loadCrowdKit, type CrowdKit } from './crowdKit';
import { hordeLod } from './crowdLod';
import { MinionPool } from './minionPool';

const log = logger('horde');

/** Loại quái thế chỗ khi quái lính của Ải chưa có model có xương. */
export const HORDE_FALLBACK_MON = 'mon_soi_xam';
/** Quái lính vẽ nhỏ hơn quái thường cùng loại (bậc "lính" của Biển Quái). */
export const HORDE_MINION_SCALE = 0.62;
/** Chỗ dư cho xác đang tan ngoài trần quái sống. */
const DYING_ROOM = 96;
/** Chờ biên dịch trước tối đa bấy nhiêu ms rồi cho trận chạy. */
const WARM_TIMEOUT_MS = 8000;
/** Trần số chí mạng: nạp `rate` số mỗi giây, dồn tối đa `burst`. */
const CRIT_NUMS = { rate: 10, burst: 4 } as const;
/** Lưỡi kiếm bay (đòn thường tự bắn): cỡ và thời gian tan. */
const SHOT_FX = { size0: 0.42, size1: 0.6, linger: 0.16, chest: 1.1 } as const;

export interface HordeViewStats {
  ready: boolean;
  error: string | null;
  /** Bản thể đang vẽ (sống + xác đang tan) và riêng số xác. */
  drawn: number;
  dying: number;
  /** Số draw call của bầy (một mỗi loại quái + một lưới bóng). */
  draws: number;
  kits: { mon: string; lod: number; triangles: number; verts: number; bakeMs: number; vatBytes: number }[];
  /** Nạp + nướng + biên dịch trước (ms). */
  loadMs: number;
  /** Chi phí CPU của lớp trình bày bầy mỗi khung (ms): trung bình và lớn nhất từ lần `resetStats()` gần nhất. */
  tickMs: number;
  tickMax: number;
  /** Sự kiện trình bày bị bỏ vì tràn bộ đệm (từ đầu trận). */
  dropped: number;
}

export class HordeView {
  /** Đã nạp xong (kể cả khi lỗi: trận vẫn chạy, chỉ thiếu hình quái lính). */
  ready = false;
  error: string | null = null;
  private kits: CrowdKit[] = [];
  private pools: MinionPool[] = [];
  /** Loại quái lính (chỉ số trong kế hoạch) → bể. */
  private typePool: number[] = [];
  private readonly slotInst = new Int16Array(SEA_CAPACITY).fill(-1);
  private readonly slotPool = new Uint8Array(SEA_CAPACITY);
  private shadow: CrowdShadow | null = null;
  private disposed = false;
  private loadMs = 0;
  private tickSum = 0;
  private tickN = 0;
  private tickMax = 0;
  private nums: number = CRIT_NUMS.burst;
  private dropped = 0;
  private seed = 20261203;
  private readonly rng = (): number => {
    // LCG chỉ cho hình (lệch nhịp/cỡ); mô phỏng có PRNG riêng
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 0) / 4294967296;
  };
  private readonly lod: number;

  /** Trần quái sống lúc dựng (sức chứa bộ đệm): kế hoạch sau không vượt mức này thì dùng lại được bầy. */
  private readonly capAlive: number;
  /** Bán kính bóng của từng bể (m). */
  private poolR: number[] = [];
  /** Gốc chứa mọi lưới của bầy (bầy + bóng): một nhóm để biên dịch trước và gắn/gỡ khỏi cảnh. */
  private readonly root = new THREE.Group();

  constructor(
    private readonly eng: Game,
    private spec: HordeSpec,
    private readonly low: boolean,
  ) {
    this.capAlive = Math.min(SEA_CAPACITY, spec.aliveMax);
    this.lod = hordeLod(low, spec.aliveMax);
    this.root.name = 'horde';
    void this.load();
  }

  /** Kế hoạch mới có dùng lại được bầy đã nạp không (cùng danh sách loại quái, cùng mức LOD, trần không vượt sức chứa lúc dựng). */
  fits(spec: HordeSpec, low: boolean): boolean {
    if (this.disposed || this.error) return false;
    if (low !== this.low || spec.types.length !== this.spec.types.length || spec.aliveMax > this.capAlive || hordeLod(low, spec.aliveMax) !== this.lod) return false;
    return spec.types.every((t, i) => t.enemy.id === this.spec.types[i]!.enemy.id && t.r === this.spec.types[i]!.r && t.speed === this.spec.types[i]!.speed);
  }

  /** Trận mới trên cùng bầy: bỏ mọi bản thể. */
  reset(spec: HordeSpec): void {
    this.spec = spec;
    for (const p of this.pools) p.clear();
    this.slotInst.fill(-1);
    if (this.shadow) this.shadow.count = 0;
    this.nums = CRIT_NUMS.burst;
    this.dropped = 0;
  }

  private async load(): Promise<void> {
    const t0 = performance.now();
    const { eng, spec, root } = this;
    try {
      const cap = this.capAlive + DYING_ROOM;
      const mons: string[] = [];
      const poolType: number[] = [];
      spec.types.forEach((t, ti) => {
        const mon = crowdCapable(t.enemy.id) ? t.enemy.id : HORDE_FALLBACK_MON;
        let i = mons.indexOf(mon);
        if (i < 0) {
          i = mons.push(mon) - 1;
          poolType.push(ti);
        }
        this.typePool.push(i);
      });
      const done = await Promise.allSettled(mons.map((m) => loadCrowdKit(m, this.lod, cap, () => !this.disposed && !eng.disposed)));
      const kits = done.map((d) => (d.status === 'fulfilled' ? d.value : null));
      const failed = done.find((d): d is PromiseRejectedResult => d.status === 'rejected');
      if (failed || this.disposed || eng.disposed || kits.some((k) => !k)) {
        // một loại hỏng (hoặc chủ đã bỏ): nhả các loại đã nạp xong, không để rò asset/VAT
        for (const k of kits) k?.dispose();
        if (failed) throw failed.reason;
        return;
      }
      this.kits = kits as CrowdKit[];
      // tổng bản thể của mọi loại không vượt trần sống + chỗ dư cho xác
      const shadow = new CrowdShadow({ capacity: cap, tint: FLAGS.thuymac ? THUYMAC.ink : '#0c0d10' });
      this.shadow = shadow;
      // biên dịch trước pipeline của bầy (và bóng) trên đường nạp: hai bản thể cỡ 0 để lưới "hiện" trong lượt biên dịch
      for (const k of this.kits) {
        k.mesh.fx[2] = 0;
        k.mesh.fx[6] = 0;
        k.mesh.count = 2;
        k.mesh.commit();
        root.add(k.mesh.mesh);
      }
      shadow.count = 2;
      root.add(shadow.mesh);
      // có trần chờ: hàng đợi biên dịch kẹt (tab nền) thì vẫn cho trận chạy. Lượt biên dịch tới muộn vẫn biên dịch đúng nhóm này
      // (`compileObject` gỡ nhóm khỏi cảnh sau phần đồng bộ, nên gắn lại khi nó xong).
      const warm = eng.warmObject(root);
      let late = false;
      await Promise.race([warm, new Promise<void>((r) => setTimeout(() => ((late = true), r()), WARM_TIMEOUT_MS))]);
      if (this.disposed || eng.disposed) return;
      if (late) void warm.then(() => !this.disposed && !eng.disposed && eng.scene.add(root));
      this.kits.forEach((k, i) => {
        k.mesh.count = 0;
        const T = spec.types[poolType[i]!];
        const scale = k.scale * HORDE_MINION_SCALE;
        this.poolR.push((T?.r ?? 0.4) * 1.7);
        this.pools.push(
          new MinionPool(k.mesh, this.slotInst, {
            clips: { run: CROWD_RUN, bite: CROWD_BITE, death: CROWD_DEATH },
            clipDur: k.clipDur,
            scale,
            // nhịp clip chạy khớp tốc độ lao của quái lính, kẹp để không giật khi lệch nhiều
            runRate: Math.max(0.7, Math.min(2, (T?.speed ?? 3.7) / (k.refSpeed * scale))),
            rng: this.rng,
          }),
        );
      });
      shadow.count = 0;
      eng.scene.add(root);
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      log.warn('không dựng được bầy quái lính:', e);
    } finally {
      this.loadMs = performance.now() - t0;
      this.ready = true;
    }
  }

  /** Sau MỖI bước mô phỏng: đọc sự kiện của bước đó (bộ đệm bị xóa ở bước kế). */
  onStep(sim: HordeSim): void {
    const ev = sim.events;
    this.dropped = ev.dropped;
    if (this.pools.length === 0 || ev.n === 0) return;
    const { kind, slot, type, flags, v, x, z, dx, dz } = ev;
    const { slotInst, slotPool, pools } = this;
    const me = sim.ent(0);
    const gy = me ? groundAt(me.x, me.z) : 0;
    for (let i = 0; i < ev.n; i++) {
      const k = kind[i]!;
      const s = slot[i]!;
      if (k === HEV_SPAWN) {
        if (slotInst[s]! >= 0) pools[slotPool[s]!]!.orphan(s);
        const pi = this.typePool[type[i]!] ?? 0;
        slotPool[s] = pi;
        const px = x[i]!;
        const pz = z[i]!;
        pools[pi]!.spawn(s, px, gy, pz, me ? Math.atan2(me.x - px, me.z - pz) : 0);
      } else if (k === HEV_HIT) {
        const inst = slotInst[s]!;
        if (inst < 0) continue;
        const fl = flags[i]!;
        pools[slotPool[s]!]!.hit(inst, (fl & HEF_KILL) !== 0, dx[i]!, dz[i]!);
        if (fl & HEF_CRIT && this.nums >= 1) {
          this.nums--;
          _v.set(x[i]!, gy + 1.1, z[i]!);
          this.eng.dmg?.spawn(`${Math.round(v[i]!)}!`, _v, 'crit');
        }
      } else if (k === HEV_BITE) {
        const inst = slotInst[s]!;
        if (inst >= 0) pools[slotPool[s]!]!.bite(inst);
      } else if (k === HEV_SHOT) {
        this.shot(x[i]!, gy, z[i]!, dx[i]!, dz[i]!);
      }
    }
  }

  /** Lưỡi kiếm bay của đòn thường tự bắn: dùng lại lưỡi trăng Long Uyên (bể instanced sẵn có), bay hết tầm với đúng tốc độ của mô phỏng. */
  private shot(x: number, y: number, z: number, dx: number, dz: number): void {
    const vfx = this.eng.vfx;
    if (!vfx) return;
    const sword = swordOfModel(this.eng.ents?.players.get(this.eng.sid)?.model);
    // gắn hệ VFX Long Uyên vào nhóm VFX của cảnh (engine cập nhật mỗi khung khi đã có)
    longUyenFx(vfx.group);
    const range = this.spec.sword.range || SEA_SWORD.range;
    const speed = this.spec.sword.speed || SEA_SWORD.speed;
    _a.set(x + dx * 0.6, y + SHOT_FX.chest, z + dz * 0.6);
    _b.set(x + dx * range, y + SHOT_FX.chest, z + dz * range);
    longUyenCast().spawnCrescent({
      from: _a,
      to: _b,
      delay: 0,
      travel: range / speed,
      linger: SHOT_FX.linger,
      size0: SHOT_FX.size0,
      size1: SHOT_FX.size1,
      roll: (this.rng() - 0.5) * 0.5,
      dir: this.rng() < 0.5 ? 1 : -1,
      style: sword?.style ?? 'thuymac',
      rate: 1,
      seed: this.rng(),
    });
  }

  /** Mỗi khung (giây thật): bể bản thể bám mô phỏng, bóng, tải bộ đệm lên GPU. */
  update(dt: number, sim: HordeSim): void {
    if (this.pools.length === 0) return;
    const t0 = performance.now();
    const me = sim.ent(0);
    const gy = me ? groundAt(me.x, me.z) : 0;
    this.nums = Math.min(CRIT_NUMS.burst, this.nums + dt * CRIT_NUMS.rate);
    const sh = this.shadow;
    const sd = sh?.data;
    let ns = 0;
    for (let i = 0; i < this.pools.length; i++) {
      const pool = this.pools[i]!;
      const mesh = this.kits[i]!.mesh;
      mesh.advance(dt);
      if (pool.n === 0) continue;
      pool.update(dt, sim.field, gy);
      if (sd) {
        const { pose, fx } = mesh;
        const r = this.poolR[i]!;
        for (let k = 0; k < pool.n && ns < sh.capacity; k++) {
          const p = k * 4;
          const o = ns * 4;
          sd[o] = pose[p]!;
          sd[o + 1] = gy + 0.04;
          sd[o + 2] = pose[p + 2]!;
          sd[o + 3] = r * (1 - fx[p + 1]!);
          ns++;
        }
      }
      mesh.commit();
    }
    if (sh) {
      sh.count = ns;
      if (ns > 0) sh.commit();
    }
    const cost = performance.now() - t0;
    this.tickSum += cost;
    this.tickN++;
    if (cost > this.tickMax) this.tickMax = cost;
  }

  resetStats(): void {
    this.tickSum = 0;
    this.tickN = 0;
    this.tickMax = 0;
  }

  stats(): HordeViewStats {
    let drawn = 0;
    let dying = 0;
    for (const p of this.pools) {
      drawn += p.n;
      dying += p.dying;
    }
    return {
      ready: this.ready,
      error: this.error,
      drawn,
      dying,
      draws: this.pools.filter((p) => p.n > 0).length + (drawn > 0 && this.shadow ? 1 : 0),
      kits: this.kits.map((k) => ({ mon: k.mon, lod: k.lod, triangles: k.vat.triangles, verts: k.vat.layout.verts, bakeMs: k.vat.bakeMs, vatBytes: k.vat.bytes })),
      loadMs: this.loadMs,
      tickMs: this.tickN ? this.tickSum / this.tickN : 0,
      tickMax: this.tickMax,
      dropped: this.dropped,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.root.removeFromParent();
    for (const k of this.kits) k.dispose();
    this.kits = [];
    this.pools = [];
    this.shadow?.dispose();
    this.shadow = null;
  }
}

const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
