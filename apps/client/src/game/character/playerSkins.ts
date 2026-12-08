import * as THREE from 'three/webgpu';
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
  /** Vỏ kiếm thủ tục: luôn ở lưng (theo xương lưng), kể cả khi kiếm đang trong tay. */
  protected scabbardHolder = new THREE.Group();
  protected hasScabbard = false;
  private bladeLocal = new THREE.Matrix4();
  private glowDims: { start: number; len: number } | undefined;
  /** Màu hào quang riêng của kiếm đang cầm; '' = mặc định. */
  private swordTint = '';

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
    if (this.performing(id)) this.engage();
    return ok;
  }

  override hitReact(o: HitOpts): void {
    super.hitReact(o);
    this.engage();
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
    this.engage();
    super.attack();
    this.attacks++;
  }

  /**
   * Vào giao chiến (ra chiêu hoặc trúng đòn): kiếm vào tay ngay. Động tác rút/tra kiếm bằng pose IK cánh tay phải đã gỡ cùng pose IK (07/12):
   * kiếm đổi chỗ tức thì. Clip Tripo vào sân/thắng của Kiếm tu đổi kiếm ở mốc trong clip (`setSwordDrawn`).
   */
  protected engage(): void {
    this.calm = 0;
    this.sword?.set(true);
  }

  /**
   * Đổi kiếm theo mốc trong clip (rút ở `cue_enter`, tra ở `cue_win`; `TripoV4Player`): rút = vào giao chiến như `engage`; tra = kiếm lên lưng ngay
   * (đồng hồ rảnh giữ nguyên, không tự rút lại).
   */
  protected setSwordDrawn(drawn: boolean): void {
    if (drawn) this.engage();
    else this.sword?.set(false);
  }

  /** Phòng thử (hàng soi clip, `ClipLab`): kiếm ở tay như khi game phát clip đòn/chiêu; gọi mỗi khung để không tự tra. */
  holdSword(): void {
    this.engage();
  }

  /** Rảnh đủ lâu thì tra kiếm (ngự kiếm, thiền: tra ngay); kiếm đổi chỗ tức thì. */
  private updateSword(dt: number, a: AnimState): void {
    const s = this.sword;
    if (!s) return;
    if (a.dead) {
      this.calm = Infinity;
      return;
    }
    this.calm = a.casting ? 0 : this.calm + dt;
    if (!s.drawn) return;
    if (a.flying || a.meditating) {
      s.set(false);
      return;
    }
    if (this.calm < SHEATHE_AFTER || a.airborne) return;
    s.set(false);
  }

  override update(dt: number, a: AnimState): void {
    // Vừa ra chiêu/trúng đòn/niệm chú trong khoảng gần thì đứng thủ thế (clip `combat_idle` của K-3).
    this.combatBias = this.calm < COMBAT_HOLD && !!this.sword?.drawn;
    super.update(dt, a);
    this.updateSword(dt, a);
    if (this.blade && this.sword) {
      this.bladeHolder.matrix.copy(this.sword.boneWorld).multiply(this.bladeLocal);
      if (this.hasScabbard) this.syncScabbard();
      this.bladeHolder.matrixWorldNeedsUpdate = true;
      if (this.lu) {
        this.lu.setDrawn(this.sword.drawn);
        this.lu.update(dt);
      }
    }
    if (this.glow?.active && this.sword) this.glow.update(dt, this.sword.boneWorld);
    this.grounded = !a.flying && !a.airborne;
    this.flySword.visible = a.flying && !a.sky && !a.dead;
    // Bước chân theo pha clip chạy: mỗi `1 / runSteps` vòng là một lần chân chạm đất.
    // Tên clip theo bảng clip của model (`runClip`), không viết cứng `run` (#C52).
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
