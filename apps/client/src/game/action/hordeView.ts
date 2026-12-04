// Trình bày bầy quái lính của Biển Quái (`?play=horde`, docs/handbook/horde.md): đọc `HordeSim` (packages/shared/src/action/horde) và vẽ quái lính bằng
// `CrowdMesh` (VAT, MỘT draw call mỗi loại quái) + một lưới bóng chạm đất cho cả bầy. Tinh anh, Ải Chủ và người chơi vẫn đi đường model có xương sẵn có
// (`StagePresenter`). Chỉ là hình: không đổi mô phỏng, không gửi gì lên server.
//  - Nạp: nướng VAT + biên dịch trước pipeline (`eng.warmObject`) TRƯỚC khi trận chạy (`ready`), nên con quái đầu tiên xuất hiện không khựng.
//  - Mỗi bước mô phỏng (`onStep`): đọc `HordeEvents` (sinh, trúng đòn/chết, cắn, kiếm bay) → bể bản thể (`MinionPool`), số chí mạng (có trần), lưỡi kiếm bay.
//  - Chiêu trong bộ chiêu bầy (H4): sự kiện `HEV_FX` → `HordeFx` (vết mực + chỉ vàng đúng hình hỏi vùng, mưa kiếm, kiếm xoay, cự kiếm; hai draw call).
//  - Mỗi khung (`update`): bám vị trí mô phỏng có làm mượt, chớp trúng đòn, xác bật lùi + tan mực, ghi bộ đệm bản thể (không cấp phát).
//  - Tóe mực khi chết (#C21, `InkSplats`, một draw): mỗi con chết để lại chấm mực loang tròn sát đất lúc xác đổ; loạt ≥ 10 con trong một bước văng
//    thêm vài sợi mực theo hướng bật lùi. Bộ đệm vòng có trần (máy yếu ít hơn), không cấp phát mỗi lần chết.
// Quái lính KHÔNG có nhãn, thanh máu hay vạch báo; số sát thương chỉ hiện khi chí mạng.
import * as THREE from 'three/webgpu';
import { HEF_KILL, HEV_BITE, HEV_FX, HEV_HIT, HEV_SHOT, HEV_SPAWN, SEA_CAPACITY, SEA_SWORD, clampHordeShape, type HordeShape, type HordeSim, type HordeSpec } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import { logger } from '../../base/log';
import type { Game } from '../engine';
import { claimedSkillFx } from '../fx/fxClaim';
import { longUyenFx, swordOfModel } from '../fx/longUyenFx';
import { AoeBlades, AoeDecals, AoeFingers, AoePetals, AoeRibbons, AoeSeals, AoeSparks } from '../../render/crowd/aoeFx';
import { CrowdShadow } from '../../render/crowd/crowdShadow';
import { InkSplats } from '../../render/crowd/inkSplats';
import { THUYMAC } from '../../render/style/thuymac/env';
import { longUyenCast } from '../../render/vfx/longUyenCast';
import { CROWD_BITE, CROWD_DEATH, CROWD_RUN, crowdCapable, loadCrowdKit, type CrowdKit } from './crowdKit';
import { hordeLod } from './crowdLod';
import { FX_SPARKS, fxSkin, HordeFx } from './hordeFx';
import { MinionPool, capCorpses } from './minionPool';

const log = logger('horde');

/** Loại quái thế chỗ khi quái lính của Ải chưa có model có xương. */
export const HORDE_FALLBACK_MON = 'mon_soi_xam';
/** Quái lính vẽ nhỏ hơn quái thường cùng loại (bậc "lính" của Biển Quái). */
export const HORDE_MINION_SCALE = 0.62;
/** Chỗ dư cho xác đang tan ngoài trần quái sống: trần CHUNG cho mọi loại quái (`capCorpses`, H5), không phải mỗi bể một phần. */
const DYING_ROOM = 96;
/** Chờ biên dịch trước tối đa bấy nhiêu ms rồi cho trận chạy. */
const WARM_TIMEOUT_MS = 8000;
/** Lưỡi kiếm bay (đòn thường tự bắn): cỡ và thời gian tan. */
const SHOT_FX = { size0: 0.42, size1: 0.6, linger: 0.16, chest: 1.1 } as const;
/**
 * Sức chứa lưới VFX chiêu vùng; lõi cộng (#C4): dải lụa + tia/đốm (pool của `HordeFx` + một lõi ngực mỗi chiêu quạt). Dải lụa 28: vương miện kiếm (#C28, 7)
 * + ba trăng đứng (9) + ấn mây (3) + quạt (2) cùng lúc vẫn còn chỗ.
 */
const AOE_CAP = { decals: 24, blades: 128, ribbons: 28, sparks: FX_SPARKS + 8, seals: 4, fingers: 2, petals: 15 } as const;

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
  /** Tóe mực khi chết (#C21): số vết / sợi đang trong bộ đệm vòng (0 = lưới ẩn), tổng vết / sợi đã sinh. */
  splats: { live: number; made: number; strands: number; stamps: number };
  /** VFX chiêu vùng (H4): số chiêu đang vẽ, số vết sát đất, số lưỡi kiếm (mỗi lưới một draw call khi có bản thể). */
  fx: { acts: number; decals: number; blades: number; ribbons: number; sparks: number; seals: number; fingers: number; petals: number; mask: number; kit: (string | null)[]; list: string[] };
}

export class HordeView {
  /** Đã nạp xong (kể cả khi lỗi: trận vẫn chạy, chỉ thiếu hình quái lính). */
  ready = false;
  error: string | null = null;
  private kits: CrowdKit[] = [];
  private pools: MinionPool[] = [];
  /** Bộ đệm cấp sẵn cho `capCorpses` (thời gian còn lại của xác mọi bể). */
  private corpseScratch = new Float32Array(0);
  /** Loại quái lính (chỉ số trong kế hoạch) → bể. */
  private typePool: number[] = [];
  private readonly slotInst = new Int16Array(SEA_CAPACITY).fill(-1);
  private readonly slotPool = new Uint8Array(SEA_CAPACITY);
  private shadow: CrowdShadow | null = null;
  private splats: InkSplats | null = null;
  private decals: AoeDecals | null = null;
  private blades: AoeBlades | null = null;
  private ribbons: AoeRibbons | null = null;
  private sparks: AoeSparks | null = null;
  private seals: AoeSeals | null = null;
  private fingers: AoeFingers | null = null;
  private petals: AoePetals | null = null;
  private fx: HordeFx | null = null;
  /** Chiêu mà lớp này đã nhận vẽ thay VFX mặc định (`claimedSkillFx`). */
  private claimed: string[] = [];
  private ended = false;
  private disposed = false;
  private loadMs = 0;
  private tickSum = 0;
  private tickN = 0;
  private tickMax = 0;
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
    this.splats?.clear();
    this.dropped = 0;
    this.fx?.clear();
    this.ended = false;
    this.claim();
  }

  /** Nhận vẽ các chiêu của bộ chiêu bầy thay VFX mặc định (chỉ khi lưới VFX chiêu vùng đã dựng xong). */
  private claim(): void {
    this.unclaim();
    if (!this.fx) return;
    for (const k of this.spec.kit ?? []) {
      if (!k || typeof k.skill !== 'string' || !clampHordeShape(k.shape)) continue;
      claimedSkillFx.add(k.skill);
      this.claimed.push(k.skill);
    }
  }

  private unclaim(): void {
    for (const id of this.claimed) claimedSkillFx.delete(id);
    this.claimed.length = 0;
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
      // tóe mực khi chết (#C21): một lưới vết sát đất, biên dịch trước cùng bầy (loạt chết đầu tiên không khựng)
      const splats = new InkSplats({ low: this.low, ink: FLAGS.thuymac ? THUYMAC.ink : '#101418', paper: FLAGS.thuymac ? THUYMAC.paper : '#fbf6e8', rng: this.rng });
      this.splats = splats;
      splats.warm();
      root.add(splats.mesh);
      // VFX chiêu vùng: hai lưới instanced, biên dịch trước cùng bầy (chiêu đầu tiên không khựng)
      const tint = { ink: FLAGS.thuymac ? THUYMAC.ink : '#101418', gold: FLAGS.thuymac ? THUYMAC.gold : '#e8d48a', vfxMask: true };
      // vết sát đất KHÔNG vào mặt nạ VFX của Họa Cảnh: mặt nạ phủ cả ô vuông của vết (kể cả chỗ alpha ~0) làm mặt sân trong ô sáng hẳn lên
      const decals = new AoeDecals({ capacity: AOE_CAP.decals, ...tint, vfxMask: false });
      const blades = new AoeBlades({ capacity: AOE_CAP.blades, ...tint });
      // lõi cộng (#C4): dải lụa (mực + lõi cộng, hai draw) và tia / đốm cộng (một draw); chỉ vẽ khi có bản thể
      // lõi cộng: vàng cổ sáng + giấy trắng (không đỏ / cam); dải mực KHÔNG vào mặt nạ VFX (như vết: mặt nạ phủ cả dải kể cả chỗ alpha ~0)
      const core = FLAGS.thuymac ? { gold: THUYMAC.goldHot, paper: THUYMAC.paper, jade: THUYMAC.jadeHot } : { gold: '#e8d48a', paper: '#fbf6e8', jade: '#9fd4bc' };
      const ribbons = new AoeRibbons({ capacity: AOE_CAP.ribbons, ...tint, vfxMask: false, paper: core.paper, coreGold: core.gold, jade: core.jade });
      const sparks = new AoeSparks({ capacity: AOE_CAP.sparks, ...core });
      // phiến ấn triện của Ngưng Thần Ấn (#C6): khối mực + lõi cộng (nét triện ngọc, khung vàng cổ), hai draw chỉ khi có ấn
      const seals = new AoeSeals({ capacity: AOE_CAP.seals, ...tint, vfxMask: false, paper: core.paper, coreGold: core.gold, jade: core.jade });
      // cột ngón tay của Cổ Chỉ Trấn Thế (#C9): thân mực + lõi cộng (nếp đốt vàng, viền móng ngọc, chớp đầu ngón), hai draw chỉ khi có ngón
      const fingers = new AoeFingers({ capacity: AOE_CAP.fingers, ...tint, vfxMask: false, paper: core.paper, coreGold: core.gold, jade: core.jade });
      this.decals = decals;
      this.blades = blades;
      this.ribbons = ribbons;
      this.sparks = sparks;
      this.seals = seals;
      // cánh hoa mai của Mai Hoa Phong Ấn (#C14): mực-ngọc + lõi cộng (chỉ ngọc viền, gân vàng, chớp đầu cánh), hai draw chỉ khi có cánh
      const petals = new AoePetals({ capacity: AOE_CAP.petals, ...tint, vfxMask: false, paper: core.paper, coreGold: core.gold, jade: core.jade });
      this.fingers = fingers;
      this.petals = petals;
      petals.count = 2;
      decals.count = 2;
      blades.count = 2;
      ribbons.count = 2;
      sparks.count = 2;
      seals.count = 2;
      fingers.count = 2;
      root.add(decals.mesh, blades.mesh, ...ribbons.meshes, sparks.mesh, ...seals.meshes, ...fingers.meshes, ...petals.meshes);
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
      this.corpseScratch = new Float32Array(this.pools.length * cap);
      shadow.count = 0;
      splats.clear();
      decals.count = 0;
      blades.count = 0;
      ribbons.count = 0;
      sparks.count = 0;
      seals.count = 0;
      fingers.count = 0;
      petals.count = 0;
      // rung / khựng / tiếng của nhịp trúng do lớp nhịp (`hordeFeel.ts`, đọc cùng sự kiện `HEV_FX`) lo: một nguồn rung duy nhất
      // kiếm mưa của Thiên Kiếm Vũ cắm đất (#C25): tóe mực nhỏ trên cùng lưới tóe mực của quái chết (không thêm draw)
      const splash = (x: number, z: number) => this.splats?.stamp(x, z, groundAt);
      this.fx = new HordeFx(decals, blades, { ground: groundAt, skin: (ki) => fxSkin(this.spec.kit?.[ki]?.skill), splash }, this.low, { ribbons, sparks, seals, fingers, petals });
      this.claim();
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
    const fx = this.fx;
    const { kind, slot, type, flags, v, x, z, dx, dz } = ev;
    const { slotInst, slotPool, pools } = this;
    const me = sim.ent(0);
    const gy = me ? groundAt(me.x, me.z) : 0;
    const splats = this.splats;
    // tâm sóng mực của loạt chết lớn = người chơi (#C37)
    if (me) splats?.begin(me.x, me.z);
    else splats?.begin();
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
        const kill = (fl & HEF_KILL) !== 0;
        pools[slotPool[s]!]!.hit(inst, kill, dx[i]!, dz[i]!);
        if (kill && splats) splats.death(x[i]!, z[i]!, dx[i]!, dz[i]!, groundAt);
      } else if (k === HEV_BITE) {
        const inst = slotInst[s]!;
        if (inst >= 0) pools[slotPool[s]!]!.bite(inst);
      } else if (k === HEV_SHOT) {
        this.shot(x[i]!, gy, z[i]!, dx[i]!, dz[i]!);
      } else if (k === HEV_FX && fx) {
        const shape: HordeShape | null = sim.kitShape(type[i]!);
        if (shape) fx.event(flags[i]!, s, type[i]!, v[i]!, x[i]!, z[i]!, dx[i]!, dz[i]!, shape);
      }
    }
    splats?.end(groundAt);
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
    const sh = this.shadow;
    const sd = sh?.data;
    let ns = 0;
    // trần xác chung cho mọi loại quái: tổng bản thể ≤ trần sống + DYING_ROOM (tam giác có trần theo cấu trúc)
    capCorpses(this.pools, DYING_ROOM, this.corpseScratch);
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
    this.splats?.update(dt);
    const fx = this.fx;
    if (fx) {
      if (sim.ended && !this.ended) {
        this.ended = true;
        fx.finish();
      }
      // hình gắn theo người chơi bám vị trí ĐANG VẼ của nhân vật (model đã nội suy), không phải vị trí mô phỏng
      const av = this.eng.ents?.players.get(this.eng.sid);
      fx.update(dt, av ? av.x : (me?.x ?? 0), av ? av.z : (me?.z ?? 0), gy);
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

  /** Mặt nạ bit các mục bộ chiêu đang có VFX (rẻ, gọi được mỗi khung; công cụ đo). `cast`: chỉ các mục đang báo trước. */
  fxMask(cast = false): number {
    return (cast ? this.fx?.castMask : this.fx?.mask) ?? 0;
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
      draws: this.pools.filter((p) => p.n > 0).length + (drawn > 0 && this.shadow ? 1 : 0) + ((this.splats?.live ?? 0) > 0 ? 1 : 0) + ((this.fx?.decalsLive ?? 0) > 0 ? 1 : 0) + ((this.fx?.bladesLive ?? 0) > 0 ? 1 : 0) + ((this.fx?.ribbonsLive ?? 0) > 0 ? 2 : 0) + ((this.fx?.sparksLive ?? 0) > 0 ? 1 : 0) + ((this.fx?.sealsLive ?? 0) > 0 ? 2 : 0) + ((this.fx?.fingersLive ?? 0) > 0 ? 2 : 0) + ((this.fx?.petalsLive ?? 0) > 0 ? 2 : 0),
      kits: this.kits.map((k) => ({ mon: k.mon, lod: k.lod, triangles: k.vat.triangles, verts: k.vat.layout.verts, bakeMs: k.vat.bakeMs, vatBytes: k.vat.bytes })),
      loadMs: this.loadMs,
      tickMs: this.tickN ? this.tickSum / this.tickN : 0,
      tickMax: this.tickMax,
      dropped: this.dropped,
      splats: { live: this.splats?.live ?? 0, made: this.splats?.splats ?? 0, strands: this.splats?.strands ?? 0, stamps: this.splats?.stamps ?? 0 },
      fx: {
        acts: this.fx?.live ?? 0,
        decals: this.fx?.decalsLive ?? 0,
        blades: this.fx?.bladesLive ?? 0,
        ribbons: this.fx?.ribbonsLive ?? 0,
        sparks: this.fx?.sparksLive ?? 0,
        seals: this.fx?.sealsLive ?? 0,
        fingers: this.fx?.fingersLive ?? 0,
        petals: this.fx?.petalsLive ?? 0,
        mask: this.fx?.mask ?? 0,
        list: this.fx?.list() ?? [],
        kit: (this.spec.kit ?? []).map((k) => (k ? (clampHordeShape(k.shape)?.kind ?? null) : null)),
      },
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
    this.splats?.dispose();
    this.splats = null;
    this.unclaim();
    this.fx = null;
    this.decals?.dispose();
    this.blades?.dispose();
    this.ribbons?.dispose();
    this.sparks?.dispose();
    this.seals?.dispose();
    this.fingers?.dispose();
    this.petals?.dispose();
    this.decals = null;
    this.blades = null;
    this.ribbons = null;
    this.sparks = null;
    this.seals = null;
    this.fingers = null;
    this.petals = null;
  }
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
