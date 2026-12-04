import * as THREE from 'three/webgpu';
import { POSE_SWORD_DRAW, POSE_SWORD_SHEATHE, POSE_SWORD_SWAP } from '@dtl/shared';
import { buildFlySword } from '../core/models';
import { boneKey } from './ikpose';
import { proportionBones } from './hero';
import { FLAGS } from '../../base/flags';
import { type HitOpts } from '../combat/hitreact';
import { SkinnedCharacter, type SkinnedOpts } from './skinned';
import { SwordGlow } from '../fx/swordGlow';
import { SwordSocket, type SwordSocketDef } from './sword';
import { type BladeMount, bladeLocal, glowDims } from './swordModel';
import type { AnimState, PerformOpts } from './view';
import type { LongUyenSword } from '../../render/weapons/longUyen/sword';

/** Ngoại hình hiển thị của một người chơi (từ schema server: `g`; mỗi giới đúng một trang phục). */
export interface PlayerLook {
  g: string;
  /** Nhân vật của người đang chơi máy này (entities gán; không đến từ server): model của mình nạp texture đầy đủ, người khác bị chặn cỡ. */
  self?: boolean;
  /** Asset model kiếm đang cầm (prop_kiem_*, `swordModelOf`); thiếu = kiếm mặc định. */
  w?: string;
}

/**
 * Asset cần tải trước cho nhân vật mình lúc vào game: model v4 của giới tính + thư viện clip riêng (`tripoV4.ts` giữ cùng tên: tripoV4.test.ts kiểm khớp).
 */
export function playerPrefetchIds(g: string): string[] {
  if (g === 'f') return FLAGS.chrHi ? ['chr_v4_nu', 'anim_tripo_v4_nu'] : ['chr_v4_nu_lp', 'anim_tripo_v4_nu_lp'];
  if (g === 'lt') return FLAGS.chrHi ? ['chr_lam_thon', 'anim_tripo_lt'] : ['chr_lam_thon_lp', 'anim_tripo_lt_lp'];
  return FLAGS.chrHi ? ['chr_v4_nam', 'anim_tripo_v4_nam'] : ['chr_v4_nam_lp', 'anim_tripo_v4_nam_lp'];
}

/** Rảnh bao lâu (giây: không ra chiêu, không trúng đòn, không niệm chú) thì tra kiếm (M3-2). */
export const SHEATHE_AFTER = 5;
/** Còn thủ thế bao lâu (giây) sau lần giao chiến cuối khi đứng yên. */
const COMBAT_HOLD = 4;

/**
 * Người chơi dùng model có xương: thêm phi kiếm dưới chân khi ngự kiếm và các bộ đếm cho vệt/hạt theo nhân vật
 * (`steps`, `attacks`, `grounded`, `hasSword`) như model khối.
 */
/** Tỉ lệ lưỡi của Đao tu so với kiếm thường (x, y = bề ngang và bề dày, z = chiều dài). */

const _bpM = new THREE.Matrix4();
export class SkinnedPlayer extends SkinnedCharacter {
  readonly hasSword = true;
  steps = 0;
  grounded = true;
  private flySword: THREE.Group;
  private flyAura: THREE.Material;
  private stepPhase = -1;
  /** Clip nền của trạng thái `run` (theo `clipMap`), để đếm bước chân. */
  private readonly runClip: string;
  /** Kiếm trên lưng / trong tay (null nếu asset chưa tách kiếm: kiếm dính lưng như cũ). */
  private sword: SwordSocket | null;
  /** Giây kể từ lần giao chiến cuối (ra chiêu, trúng đòn, niệm chú). */
  private calm = Infinity;
  /** Vỏ sáng cường hóa của kiếm (tạo lười khi có kiếm ≥ +7). */
  private glow: SwordGlow | null = null;
  private glowStage = 0;
  /** Kiếm riêng (prop_kiem_*): mesh, chỗ gắn so với xương kiếm, số đo lưỡi cho vỏ sáng. */
  private blade: THREE.Object3D | null = null;
  /** Kiếm Long Uyên của Kiếm tu (null với Lâm Thồn / kiếm jian): hào quang theo rút/tra, `setCharge` cho PR9. */
  private lu: LongUyenSword | null = null;
  protected bladeHolder = new THREE.Group();
  /** Ngự kiếm (S3): ma trận (hệ `inner`) đè lên chỗ kiếm theo xương; null = kiếm theo xương như thường. */
  protected swordOverride: THREE.Matrix4 | null = null;
  /** Vỏ kiếm thủ tục: luôn ở lưng (theo xương lưng), kể cả khi kiếm đang trong tay. */
  protected scabbardHolder = new THREE.Group();
  protected hasScabbard = false;
  private bladeLocal = new THREE.Matrix4();
  private glowDims: { start: number; len: number } | undefined;
  /** Màu hào quang riêng của kiếm đang cầm; '' = mặc định. */
  private swordTint = '';
  /** Động tác rút/tra đang phát: đổi chỗ kiếm khi tới `at` (giây trong clip) hoặc khi động tác bị thay/hủy. */
  private swap: { id: string; at: number; drawn: boolean } | null = null;

  constructor(
    o: SkinnedOpts,
    private runSteps: number,
    sword: SwordSocketDef | null = null,
    blade: BladeMount | null = null,
  ) {
    super(o);
    this.runClip = o.clipMap.run ?? 'run';
    // Tỉ lệ đọc từ trên (C2): chỉ thân người chơi; `?hero=0` tắt để so ảnh.
    if (FLAGS.hero) this.proportions = proportionBones(this.rig, boneKey);
    const fly = buildFlySword();
    this.flySword = fly.group;
    this.flyAura = fly.aura;
    this.root.add(this.flySword);
    this.sword = sword ? SwordSocket.create(this.rig, sword, () => this.rigChanged()) : null;
    if (this.sword && blade) {
      // Kiếm riêng theo trang bị: mesh không xương bám xương kiếm như vỏ sáng (cùng hệ `inner`).
      this.blade = blade.mesh;
      this.lu = blade.longUyen ?? null;
      this.swordTint = blade.tint ?? '';
      this.bladeLocal = bladeLocal(this.sword.glowLocal, blade.info, blade.old);
      this.glowDims = glowDims(blade.info, blade.old);
      this.bladeHolder.matrixAutoUpdate = false;
      this.bladeHolder.add(blade.mesh);
      this.inner.add(this.bladeHolder);
      this.bladeHolder.matrix.copy(this.sword.boneWorld).multiply(this.bladeLocal);
      if (blade.scabbard) {
        this.hasScabbard = true;
        this.scabbardHolder.matrixAutoUpdate = false;
        this.scabbardHolder.add(blade.scabbard);
        this.inner.add(this.scabbardHolder);
        this.syncScabbard();
      }
    }
  }

  /**
   * Ngự kiếm (S3): chỗ chuôi kiếm hiện theo xương (tay hoặc lưng) và chỗ tra vỏ, hệ `inner` (đơn vị model), cùng `offset` = bladeLocal bỏ phần khung chuôi:
   * ma trận đè = (khung chuôi mong muốn) × offset. Null nếu model không có kiếm riêng.
   */
  protected swordFrames(): { grip: THREE.Vector3; sheath: THREE.Vector3; offset: THREE.Matrix4 } | null {
    if (!this.sword || !this.blade) return null;
    const g = this.sword.glowLocal;
    const grip = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(this.sword.boneWorld).multiply(g));
    const sheath = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(this.sword.backWorld).multiply(this.sword.backLocal).multiply(g));
    const offset = new THREE.Matrix4().copy(g).invert().multiply(this.bladeLocal);
    return { grip, sheath, offset };
  }

  /** Đặt kiếm vào tay / tra vỏ ngay, không động tác (ngự kiếm xong: kiếm đã bay về vỏ). */
  protected setSwordDrawn(on: boolean): void {
    this.swap = null;
    this.sword?.set(on);
    this.calm = on ? 0 : Infinity;
  }

  /** Vỏ bám xương lưng ở chỗ kiếm nằm khi tra (cùng khung với kiếm). */
  private syncScabbard(): void {
    if (!this.sword) return;
    this.scabbardHolder.matrix.copy(this.sword.backWorld).multiply(this.sword.backLocal).multiply(this.bladeLocal);
    this.scabbardHolder.matrixWorldNeedsUpdate = true;
  }

  /** Bậc phát sáng của kiếm (0/1/2). Cần model có xương kiếm tách riêng; LOD xa tắt. */
  setWeaponGlow(stage: number): void {
    if (stage === this.glowStage) return;
    this.glowStage = stage;
    this.applyGlow();
  }

  /** Bậc phát sáng đang áp (cường hóa). */
  private glowTarget(): number {
    return this.glowStage;
  }

  private applyGlow(): void {
    if (!this.sword) return;
    const stage = this.glowTarget();
    if (!this.glow && stage > 0) {
      this.glow = new SwordGlow(this.sword.glowLocal, this.glowDims);
      // Cùng hệ với cây xương (rig nằm ngoài cảnh nhưng trùng hệ của `inner`).
      this.inner.add(this.glow.group);
    }
    const tint = this.swordTint;
    this.glow?.setTint(tint ? new THREE.Color(tint).getHex() : null);
    this.glow?.setStage(this.lod >= 2 ? 0 : stage);
  }

  /** Kiếm đang ở tay (đã rút xong). */
  /**
   * Gốc và mũi lưỡi kiếm trong tọa độ thế giới (từ xương `dtl_sword`, K-6: vệt kiếm bám mũi kiếm).
   * False nếu không có xương kiếm hoặc kiếm đang trên lưng.
   */
  bladePoints(base: THREE.Vector3, tip: THREE.Vector3): boolean {
    const s = this.sword;
    if (!s || !s.drawn) return false;
    const d = this.glowDims ?? { start: 0.18, len: 0.8 };
    // Không gọi updateWorldMatrix ở đây: engine cập nhật ma trận một lần trước khi vẽ (matrixWorldAutoUpdate = false); dùng ma trận khung trước (lệch ≤ 1 khung).
    _bpM.copy(s.boneWorld).multiply(s.glowLocal);
    base.set(0, 0, d.start).applyMatrix4(_bpM).applyMatrix4(this.inner.matrixWorld);
    tip
      .set(0, 0, d.start + d.len)
      .applyMatrix4(_bpM)
      .applyMatrix4(this.inner.matrixWorld);
    return true;
  }

  get swordDrawn(): boolean {
    return this.sword?.drawn ?? false;
  }

  /** Ra chiêu: kiếm vào tay nếu động tác thật sự phát (bay, trên không, chết thì server không cho ra chiêu). */
  override perform(id: string, o?: PerformOpts): boolean {
    const ok = super.perform(id, o);
    if (this.performing(id)) this.engage(true);
    return ok;
  }

  override hitReact(o: HitOpts): void {
    super.hitReact(o);
    this.engage(false);
  }

  /** LOD xa: bỏ hào quang phi kiếm (một draw call trong suốt), giữ thân kiếm. */
  protected override onLod(level: number): void {
    const aura = this.flySword?.children[1];
    if (aura) aura.visible = level < 2;
    this.glow?.setStage(level >= 2 ? 0 : this.glowTarget());
    // Kiếm riêng chỉ ở LOD0 (LOD1/2 còn kiếm cũ trong lưới): chặn số draw call thêm ở mức `LOD0_MAX` người.
    // (onLod chạy trong constructor cha, trước khi trường của lớp này được khởi tạo.)
    if (this.bladeHolder) this.bladeHolder.visible = level < 1;
    if (this.scabbardHolder) this.scabbardHolder.visible = level < 1;
  }

  /** Đòn không có động tác riêng (clip `attack` của asset); động tác chiêu tự đếm trong `perform`. */
  override attack(): void {
    this.engage(true);
    super.attack();
    this.attacks++;
  }

  /**
   * Vào giao chiến: ra chiêu thì kiếm vào tay ngay (động tác chiêu bắt đầu ngay khi bấm phím, M3-4, nên không chen
   * động tác rút); trúng đòn thì rút bằng động tác ngắn của tay phải (`rut_kiem`), không phát được thì cầm ngay.
   */
  protected engage(skill: boolean): void {
    this.calm = 0;
    const s = this.sword;
    if (!s) return;
    if (this.swap?.drawn) {
      if (skill) {
        this.swap = null;
        s.set(true);
      }
      return;
    }
    this.swap = null;
    if (s.drawn) return;
    if (!skill && this.gesture(POSE_SWORD_DRAW)) this.swap = { id: POSE_SWORD_DRAW, at: POSE_SWORD_SWAP[POSE_SWORD_DRAW]!, drawn: true };
    else s.set(true);
  }

  /** Đổi chỗ kiếm theo động tác đang phát; rảnh đủ lâu thì tra kiếm (ngự kiếm, thiền: tra ngay, không động tác). */
  private updateSword(dt: number, a: AnimState): void {
    const s = this.sword;
    if (!s) return;
    if (this.swap) {
      const t = this.performTime(this.swap.id);
      if (t === null || t >= this.swap.at) {
        s.set(this.swap.drawn);
        this.swap = null;
      }
    }
    if (a.dead) {
      this.calm = Infinity;
      return;
    }
    this.calm = a.casting ? 0 : this.calm + dt;
    if (!s.drawn || this.swap) return;
    if (a.flying || a.meditating) {
      s.set(false);
      return;
    }
    if (this.calm < SHEATHE_AFTER || a.airborne) return;
    if (this.gesture(POSE_SWORD_SHEATHE)) this.swap = { id: POSE_SWORD_SHEATHE, at: POSE_SWORD_SWAP[POSE_SWORD_SHEATHE]!, drawn: false };
    else if (!this.performing(POSE_SWORD_SHEATHE)) s.set(false);
  }

  override update(dt: number, a: AnimState): void {
    // Vừa ra chiêu/trúng đòn/niệm chú trong khoảng gần thì đứng thủ thế (clip `combat_idle` của K-3).
    this.combatBias = this.calm < COMBAT_HOLD && !!this.sword?.drawn;
    super.update(dt, a);
    this.updateSword(dt, a);
    if (this.blade && this.sword) {
      this.bladeHolder.matrix.copy(this.sword.boneWorld).multiply(this.bladeLocal);
      if (this.hasScabbard) this.syncScabbard();
      if (this.swordOverride) this.bladeHolder.matrix.copy(this.swordOverride);
      this.bladeHolder.matrixWorldNeedsUpdate = true;
      if (this.lu) {
        this.lu.setDrawn(this.sword.drawn || !!this.swordOverride);
        this.lu.update(dt);
      }
    }
    if (this.glow?.active && this.sword) this.glow.update(dt, this.sword.boneWorld);
    this.grounded = !a.flying && !a.airborne;
    this.flySword.visible = a.flying && !a.sky && !a.dead;
    // Bước chân theo pha clip chạy: mỗi `1 / runSteps` vòng là một lần chân chạm đất.
    // Tên clip theo bảng clip của model (Kiếm tu chạy bằng `kt_run`, không phải `run`: trước #C52 không đếm được bước nào).
    const run = this.state === 'run' ? this.actionOf(this.runClip) : null;
    if (run) {
      const phase = Math.floor((run.time / run.getClip().duration) * this.runSteps) % this.runSteps;
      if (this.stepPhase >= 0 && phase !== this.stepPhase) this.steps++;
      this.stepPhase = phase;
    } else {
      this.stepPhase = -1;
    }
  }

  /** Kiếm Long Uyên đang gắn (Kiếm tu), null nếu nhân vật dùng kiếm khác. PR9: `longUyen?.setCharge(v)`. */
  get longUyen(): LongUyenSword | null {
    return this.lu;
  }

  override dispose(): void {
    super.dispose();
    this.lu?.dispose();
    this.flyAura.dispose();
    this.glow?.dispose();
  }
}
