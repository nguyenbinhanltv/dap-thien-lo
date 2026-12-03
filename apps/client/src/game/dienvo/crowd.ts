// Biển Quái H0 (spike vẽ bầy, cổng G1): `?dienvo=1&crowd=<n>&crowdMon=<id quái>&crowdLod=<0|1|2>` hoặc núm ở thẻ Chơi tay sinh n con quái GIẢ quanh mục tiêu
// (người chơi ở đấu trường Chơi tay, điểm nhìn của camera ở sân khấu phát lại). Chỉ để đo: KHÔNG phải thực thể của `ActionSim`, không va chạm, không sát thương,
// không đổi packages/shared hay server. Quái vẽ bằng `render/crowd` (VAT + một draw call), lái bằng `crowdSteer.ts`, trúng đòn/chết giả theo nhịp cố định
// để chạy cả đường chớp mực và tan mực. Toàn bộ chi phí (lái + ghi bộ đệm + tải lên GPU) nằm trong `Game.frame()` qua móc `eng.devTick`, nên công cụ đo thấy hết.
import type * as THREE from 'three/webgpu';
import { MONSTER } from '@dtl/content';
import type { Game } from '../engine';
import { assets, type AssetHandle } from '../core/assets';
import { groundAt } from '../../base/levelCtx';
import { FLAGS } from '../../base/flags';
import { MONSTER_SKINS } from '../character/monsterSkins';
import { MQ_LIB, pelvisScaledClips } from '../character/mannequinMonster';
import type { DirectorPose } from '../idle/director';
import { CrowdMesh } from '../../render/crowd/crowdMesh';
import { bakeVat, type Vat } from '../../render/crowd/vatBake';
import { tmBodyHex } from '../../render/style/thuymac/monsterInk';
import { clampCrowd, crowdRng, CrowdSteer, DV_CROWD_MAX, pickLod, STEER_DEFAULT } from './crowdSteer';
import type { DvCamHost } from './camera';

export const DV_CROWD_SIZES = [0, 150, 300, 500, 1000] as const;
export const DV_CROWD_MON = 'mon_soi_xam';
/** Camera xa của Biển Quái: nhân khoảng cách camera gốc (núm "Camera xa"). */
export const DV_CROWD_FAR = 1.7;

const RUN = 0;
const BITE = 1;
const DEATH = 2;
const ST_RUN = 0;
const ST_BITE = 1;
const ST_DYING = 2;
const ST_FADE = 3;
/** Thời gian tan mực sau clip chết (giây). */
const FADE_SEC = 0.6;
/** Thời gian chớp trúng đòn (giây), khớp `TM_HURT_DUR`. */
const FLASH_SEC = 0.22;
/** Nhịp trúng đòn giả (giây) và tỉ lệ bầy trúng mỗi nhịp; một phần trong đó chết. */
const HIT_EVERY = 0.1;
const HIT_SHARE = 0.02;
const DIE_SHARE = 0.35;

export interface CrowdStats {
  n: number;
  mon: string;
  lod: number;
  verts: number;
  triangles: number;
  frames: number;
  vat: { width: number; height: number; bytes: number; normals: boolean };
  /** Nướng VAT (ms) và tổng từ lúc gọi tới lúc vẽ được (ms, gồm nạp asset). */
  bakeMs: number;
  loadMs: number;
  /** Chi phí CPU của bầy mỗi khung (lái + ghi bộ đệm), trung bình và lớn nhất từ lần `resetStats()` gần nhất (ms). */
  tickMs: number;
  tickMax: number;
  /** Byte bộ đệm bản thể tải lên GPU mỗi khung. */
  uploadBytes: number;
  far: boolean;
}

export class DvCrowd {
  n = 0;
  mon = DV_CROWD_MON;
  lod = 1;
  far = false;
  error: string | null = null;
  loading = false;
  private mesh: CrowdMesh | null = null;
  private vat: Vat | null = null;
  private handle: AssetHandle | null = null;
  private lib: AssetHandle | null = null;
  private readonly steer = new CrowdSteer(DV_CROWD_MAX, STEER_DEFAULT);
  private readonly state = new Uint8Array(DV_CROWD_MAX);
  private readonly timer = new Float32Array(DV_CROWD_MAX);
  private rng = crowdRng(1);
  private hitAcc = 0;
  private clipDur = [0.6, 0.8, 1.4];
  private runRate = 1;
  private scale = 1;
  private baked = { mon: '', lod: -1 };
  private bakeMs = 0;
  private loadMs = 0;
  private tickSum = 0;
  private tickN = 0;
  private tickMax = 0;
  private gen = 0;
  private readonly farPose: DirectorPose = { tx: 0, ty: 0, tz: 0, dist: 0, yaw: 0, pitch: 0, fov: 0 };
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly eng: Game,
    /** Mục tiêu bầy đuổi theo (mét thế giới). */
    private readonly target: () => { x: number; z: number },
    private readonly cam: DvCamHost,
  ) {
    eng.devTick = (dt) => this.update(dt);
  }

  onChange(f: () => void): () => void {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  }
  private emit(): void {
    for (const f of this.listeners) f();
  }

  /** Đặt cỡ bầy (0 = tắt) và loại quái/LOD; nạp asset + nướng VAT khi đổi loại. */
  async set(n: number, mon = this.mon, lod = this.lod): Promise<void> {
    const want = clampCrowd(n);
    const gen = ++this.gen;
    this.error = null;
    if (want > 0 && (this.baked.mon !== mon || this.baked.lod !== lod || !this.mesh)) {
      this.loading = true;
      this.emit();
      try {
        await this.build(mon, lod, gen);
      } catch (e) {
        if (gen === this.gen) {
          this.error = e instanceof Error ? e.message : String(e);
          this.loading = false;
          this.emit();
        }
        return;
      }
      if (gen !== this.gen) return;
      this.loading = false;
    }
    this.mon = mon;
    this.lod = lod;
    this.respawnAll(want);
    this.resetStats();
    this.emit();
  }

  /** Camera xa (chỉ khi phòng tập chưa giữ camera tự do: `DvCamera` ghi đè cùng móc). */
  setFar(on: boolean): void {
    this.far = on;
    const k = DV_CROWD_FAR;
    const o = this.farPose;
    this.cam.setOverride(
      on
        ? (p) => {
            o.tx = p.tx;
            o.ty = p.ty;
            o.tz = p.tz;
            o.dist = p.dist * k;
            o.yaw = p.yaw;
            o.pitch = p.pitch;
            o.fov = p.fov;
            return o;
          }
        : null,
    );
    this.emit();
  }

  resetStats(): void {
    this.tickSum = 0;
    this.tickN = 0;
    this.tickMax = 0;
  }

  stats(): CrowdStats | null {
    const v = this.vat;
    if (!v || !this.mesh) return null;
    return {
      n: this.n,
      mon: this.mon,
      lod: this.lod,
      verts: v.layout.verts,
      triangles: v.triangles,
      frames: v.layout.frames,
      vat: { width: v.layout.width, height: v.layout.height, bytes: v.bytes, normals: !!v.nrm },
      bakeMs: this.bakeMs,
      loadMs: this.loadMs,
      tickMs: this.tickN ? this.tickSum / this.tickN : 0,
      tickMax: this.tickMax,
      uploadBytes: this.mesh.uploadBytes,
      far: this.far,
    };
  }

  dispose(): void {
    this.gen++;
    if (this.eng.devTick) this.eng.devTick = null;
    if (this.far) this.cam.setOverride(null);
    this.drop();
    this.listeners.clear();
  }

  private drop(): void {
    this.mesh?.dispose();
    this.mesh = null;
    this.vat?.dispose();
    this.vat = null;
    this.handle?.release();
    this.handle = null;
    this.lib?.release();
    this.lib = null;
    this.baked = { mon: '', lod: -1 };
    this.n = 0;
  }

  private async build(mon: string, lod: number, gen: number): Promise<void> {
    const t0 = performance.now();
    const skin = MONSTER_SKINS[mon];
    const def = MONSTER.get(mon);
    if (!skin || !def) throw new Error(`crowd: "${mon}" không có model có xương`);
    const [handle, lib] = await Promise.all([assets.acquire(skin.asset, { priority: 0 }), skin.mannequin ? assets.acquire(MQ_LIB, { priority: 0 }) : null]);
    if (gen !== this.gen || this.eng.disposed) {
      handle.release();
      lib?.release();
      return;
    }
    this.drop();
    this.handle = handle;
    this.lib = lib;
    const all = lib ? pelvisScaledClips(handle.scene, lib.scene, lib.animations) : handle.animations;
    const find = (name: string | undefined): THREE.AnimationClip | undefined => all.find((c) => c.name === name);
    const run = find(skin.clips.run);
    if (!run) throw new Error(`crowd: "${mon}" thiếu clip chạy`);
    const bite = find(skin.clips.attack) ?? run;
    const death = find(skin.clips.death) ?? run;
    const levels: number[] = [];
    let srcMat: THREE.Material | null = null;
    handle.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      levels.push(typeof m.userData.lod === 'number' ? m.userData.lod : 0);
      srcMat ??= (Array.isArray(m.material) ? m.material[0] : m.material) ?? null;
    });
    const use = pickLod(levels, lod);
    const vat = bakeVat({
      root: handle.scene,
      pick: (m) => (typeof m.userData.lod === 'number' ? m.userData.lod : 0) === use,
      clips: [
        { name: 'run', clip: run, loop: true },
        { name: 'bite', clip: bite, loop: false },
        { name: 'death', clip: death, loop: false },
      ],
      fps: 30,
    });
    this.vat = vat;
    this.bakeMs = vat.bakeMs;
    this.clipDur = [run.duration, bite.duration, death.duration];
    this.scale = def.scale;
    // nhịp clip chạy khớp tốc độ lái (như `refSpeed` của model thật), kẹp để không giật khi lệch nhiều
    this.runRate = Math.max(0.6, Math.min(1.8, STEER_DEFAULT.speed / (skin.refSpeed * def.scale)));
    const tm = FLAGS.thuymac;
    this.mesh = new CrowdMesh({
      vat,
      map: (srcMat as THREE.MeshStandardMaterial | null)?.map ?? null,
      capacity: DV_CROWD_MAX,
      tint: tm ? (skin.tmTint ?? tmBodyHex(skin.tint)) : skin.tint,
      thuymac: tm,
      vfxMask: FLAGS.da,
    });
    this.eng.scene.add(this.mesh.mesh);
    this.baked = { mon, lod };
    this.lod = use;
    this.loadMs = performance.now() - t0;
  }

  private respawnAll(n: number): void {
    const m = this.mesh;
    this.n = n;
    if (!m) return;
    this.rng = crowdRng(20261203);
    this.hitAcc = 0;
    const t = this.target();
    // rải đều trong vành quanh mục tiêu: diện tích đủ cho mỗi con một ô tách nhau
    const r0 = 3;
    const r1 = Math.sqrt(r0 * r0 + (n * STEER_DEFAULT.sep * STEER_DEFAULT.sep * 1.6) / Math.PI);
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(r0 * r0 + this.rng() * (r1 * r1 - r0 * r0));
      this.spawn(i, t.x + Math.sin(a) * r, t.z + Math.cos(a) * r);
    }
    m.count = n;
  }

  private spawn(i: number, x: number, z: number): void {
    const m = this.mesh!;
    const s = this.steer;
    const r = this.rng;
    s.x[i] = x;
    s.z[i] = z;
    s.vx[i] = 0;
    s.vz[i] = 0;
    s.yaw[i] = r() * Math.PI * 2;
    s.active[i] = 1;
    s.spin[i] = r() < 0.5 ? 1 : -1;
    this.state[i] = ST_RUN;
    this.timer[i] = r() * 1.5;
    const k = i * 4;
    m.fx[k] = 0;
    m.fx[k + 1] = 0;
    m.fx[k + 2] = this.scale * (0.9 + r() * 0.2);
    m.fx[k + 3] = r();
    m.setClip(i, RUN, this.runRate * (0.92 + r() * 0.16), r() * this.clipDur[RUN]!);
  }

  /** Một khung của bầy: lái, trúng đòn/chết giả, ghi bộ đệm bản thể. Không cấp phát. */
  update(dt: number): void {
    const m = this.mesh;
    const n = this.n;
    if (!m || n === 0) return;
    const t0 = performance.now();
    const s = this.steer;
    const r = this.rng;
    const { state, timer } = this;
    const t = this.target();
    const tx = t.x;
    const tz = t.z;
    const gy = groundAt(tx, tz);
    m.advance(dt);
    s.step(dt, n, tx, tz);

    // trúng đòn giả theo nhịp cố định: chớp mực, một phần chết (clip chết → tan mực → sinh lại ở rìa)
    this.hitAcc += dt;
    while (this.hitAcc >= HIT_EVERY) {
      this.hitAcc -= HIT_EVERY;
      const hits = Math.max(1, Math.round(n * HIT_SHARE));
      for (let h = 0; h < hits; h++) {
        const i = Math.floor(r() * n);
        if (state[i]! >= ST_DYING) continue;
        m.fx[i * 4] = 1;
        if (r() < DIE_SHARE) {
          state[i] = ST_DYING;
          timer[i] = this.clipDur[DEATH]!;
          s.active[i] = 0;
          m.setClip(i, DEATH);
        }
      }
    }

    const biteR2 = (STEER_DEFAULT.ring * 1.2) ** 2;
    const fl = dt / FLASH_SEC;
    const { pose, fx } = m;
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      const f = fx[k]! - fl;
      fx[k] = f > 0 ? f : 0;
      const st = state[i]!;
      timer[i] = timer[i]! - dt;
      if (st === ST_RUN) {
        const dx = s.x[i]! - tx;
        const dz = s.z[i]! - tz;
        if (timer[i]! <= 0 && dx * dx + dz * dz < biteR2) {
          state[i] = ST_BITE;
          timer[i] = this.clipDur[BITE]!;
          s.active[i] = 0;
          m.setClip(i, BITE);
        }
      } else if (st === ST_BITE) {
        if (timer[i]! <= 0) {
          state[i] = ST_RUN;
          timer[i] = 0.8 + r() * 1.2;
          s.active[i] = 1;
          m.setClip(i, RUN, this.runRate, r() * this.clipDur[RUN]!);
        }
      } else if (st === ST_DYING) {
        if (timer[i]! <= 0) {
          state[i] = ST_FADE;
          timer[i] = FADE_SEC;
        }
      } else {
        const left = timer[i]!;
        if (left <= 0) {
          const a = r() * Math.PI * 2;
          const d = 12 + r() * 6;
          this.spawn(i, tx + Math.sin(a) * d, tz + Math.cos(a) * d);
        } else fx[k + 1] = 1 - left / FADE_SEC;
      }
      pose[k] = s.x[i]!;
      pose[k + 1] = gy;
      pose[k + 2] = s.z[i]!;
      pose[k + 3] = s.yaw[i]!;
    }
    m.commit();
    const cost = performance.now() - t0;
    this.tickSum += cost;
    this.tickN++;
    if (cost > this.tickMax) this.tickMax = cost;
  }
}
