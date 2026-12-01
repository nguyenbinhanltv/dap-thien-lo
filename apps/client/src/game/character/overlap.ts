// S2 (kế hoạch animation Tu Tiên): chuyển động phụ "follow-through" cho tay áo, vạt áo dưới và lưng áo trên rig Tripo.
// Rig Tripo không có xương vải/tóc riêng (lưới áo bám xương Twist của tay/chân), nên thay vì thêm xương, lớp này đặt một lò xo bậc hai lên chính các xương Twist đó:
// khi xương cha quay (hoặc thân đang tăng/giảm tốc) thì xương con quay NGƯỢC chiều rồi lắng lại → tay áo vung trễ nhịp, vạt áo bay theo.
// Chỉ chạy ở LOD0 (nhân vật gần camera), cộng thêm lên pose sau mixer; thuần toán học nên đo được trong test.
import * as THREE from 'three/webgpu';

export interface OverlapDef {
  /** Tên xương nhận chuyển động trễ. */
  bone: string;
  /** Độ cứng lò xo (1/s²): tần số riêng ≈ √k / 2π. */
  k: number;
  /** Cản (1/s). */
  c: number;
  /** Hệ số khuếch đại tốc độ quay của xương cha (1 = trễ đúng bằng góc cha quay). */
  gain: number;
  /** Hệ số cho gia tốc dài của gốc nhân vật (m/s² → rad). */
  accel: number;
  /** Góc trễ tối đa (rad). */
  max: number;
}

const sleeve = (bone: string): OverlapDef => ({ bone, k: 120, c: 5.5, gain: 0.9, accel: 0.02, max: 0.75 });
const hem = (bone: string): OverlapDef => ({ bone, k: 70, c: 4.2, gain: 0.7, accel: 0.05, max: 0.6 });

/** Xương nhận lò xo trên rig Tripo: tay áo (hai bên × hai đốt xoắn), vạt dưới (xoắn đùi), lưng áo/tóc sau (xương sống trên, nhẹ). */
export const KT_OVERLAP: readonly OverlapDef[] = [
  sleeve('L_ForearmTwist01'),
  sleeve('R_ForearmTwist01'),
  sleeve('L_ForearmTwist02'),
  sleeve('R_ForearmTwist02'),
  sleeve('L_UpperarmTwist02'),
  sleeve('R_UpperarmTwist02'),
  hem('L_ThighTwist02'),
  hem('R_ThighTwist02'),
  { bone: 'Spine02', k: 55, c: 4, gain: 0.35, accel: 0.04, max: 0.18 },
  { bone: 'NeckTwist02', k: 90, c: 5, gain: 0.5, accel: 0.03, max: 0.3 },
];

/** Một bước lò xo bậc hai tích phân kiểu semi-implicit: trả (x, v) mới. */
export function springStep(x: number, v: number, impulse: number, k: number, c: number, dt: number): [number, number] {
  let nx = x + impulse;
  let nv = v;
  nv += (-k * nx - c * nv) * dt;
  nx += nv * dt;
  return [nx, nv];
}

interface State {
  def: OverlapDef;
  bone: THREE.Object3D;
  parent: THREE.Object3D;
  prevQ: THREE.Quaternion;
  /** Góc trễ (vector quay, hệ thế giới) và tốc độ của nó. */
  lag: THREE.Vector3;
  vel: THREE.Vector3;
  has: boolean;
  /** Quay gốc của xương (sau mixer, chưa cộng độ trễ) và quay đã ghi ra: nếu bone.quaternion vẫn bằng `out` thì mixer chưa chạy lại, `base` còn đúng. */
  base: THREE.Quaternion;
  out: THREE.Quaternion;
}

const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _d = new THREE.Vector3();
const _a = new THREE.Vector3();
const _ql = new THREE.Quaternion();
const _imp = new THREE.Vector3();

/** Hệ lò xo phụ của một nhân vật. `rig`: cây xương của bản sao. */
export class OverlapSecondary {
  private states: State[] = [];
  private prevRoot = new THREE.Vector3();
  private rootVel = new THREE.Vector3();
  private hasRoot = false;
  /** Cường độ chung (0 = tắt), kéo xuống khi nhân vật xa/ẩn. */
  strength = 1;

  constructor(rig: THREE.Object3D, defs: readonly OverlapDef[] = KT_OVERLAP) {
    for (const def of defs) {
      const bone = rig.getObjectByName(def.bone);
      if (!bone?.parent) continue;
      this.states.push({ def, bone, parent: bone.parent, prevQ: new THREE.Quaternion(), lag: new THREE.Vector3(), vel: new THREE.Vector3(), has: false, base: new THREE.Quaternion(), out: new THREE.Quaternion(0, 0, 0, 0) });
    }
  }

  get count(): number {
    return this.states.length;
  }

  /** Độ lớn lớn nhất của góc trễ hiện tại (rad), để test/đo. */
  peak(): number {
    let m = 0;
    for (const s of this.states) m = Math.max(m, s.lag.length());
    return m;
  }

  /** Về nghỉ (đổi LOD, ẩn): xóa trạng thái, lần sau bắt đầu lại từ khung đầu. */
  reset(): void {
    this.hasRoot = false;
    for (const s of this.states) {
      s.lag.set(0, 0, 0);
      s.vel.set(0, 0, 0);
      s.has = false;
    }
  }

  /**
   * Sau khi mixer/IK đã đặt pose của khung này: cộng độ trễ lên từng xương. `rootPos`: vị trí thế giới của gốc nhân vật (đo gia tốc).
   * Trả true nếu có xương bị sửa (bên gọi cần báo `rigChanged`).
   */
  apply(dt: number, rootPos: THREE.Vector3): boolean {
    if (dt <= 1e-5 || this.strength <= 0 || !this.states.length) return false;
    const h = Math.min(dt, 1 / 30);
    // gia tốc gốc: đạo hàm hai lần của vị trí
    if (this.hasRoot) {
      _d.copy(rootPos).sub(this.prevRoot).divideScalar(dt);
      _a.copy(_d).sub(this.rootVel).divideScalar(dt);
      this.rootVel.copy(_d);
    } else {
      this.rootVel.set(0, 0, 0);
      _a.set(0, 0, 0);
      this.hasRoot = true;
    }
    this.prevRoot.copy(rootPos);
    let changed = false;
    for (const s of this.states) {
      // mixer có chạy lại khung này không? (bone.quaternion khác cái mình ghi lần trước)
      if (!s.bone.quaternion.equals(s.out)) s.base.copy(s.bone.quaternion);
      s.parent.getWorldQuaternion(_q);
      if (!s.has) {
        s.prevQ.copy(_q);
        s.has = true;
        continue;
      }
      // quay của xương cha trong khung này (hệ thế giới): dq = q · prevQ⁻¹ → vector quay
      _qi.copy(s.prevQ).invert();
      _ql.copy(_q).multiply(_qi);
      s.prevQ.copy(_q);
      if (_ql.w < 0) _ql.set(-_ql.x, -_ql.y, -_ql.z, -_ql.w);
      const half = Math.sqrt(_ql.x * _ql.x + _ql.y * _ql.y + _ql.z * _ql.z);
      const ang = 2 * Math.atan2(half, _ql.w);
      _imp.set(0, 0, 0);
      if (half > 1e-6) _imp.set(_ql.x, _ql.y, _ql.z).multiplyScalar((-ang * s.def.gain) / half);
      // gia tốc dài ngược chiều đẩy: vạt/ tay áo bị kéo lại phía sau chuyển động (quay quanh trục vuông góc với gia tốc và +Y)
      _imp.x += s.def.accel * _a.z * h;
      _imp.z -= s.def.accel * _a.x * h;
      for (const ax of ['x', 'y', 'z'] as const) {
        const [nx, nv] = springStep(s.lag[ax], s.vel[ax], _imp[ax], s.def.k, s.def.c, h);
        s.lag[ax] = nx;
        s.vel[ax] = nv;
      }
      const len = s.lag.length();
      if (len > s.def.max) s.lag.multiplyScalar(s.def.max / len);
      const l = s.lag.length() * this.strength;
      if (l < 1e-4) {
        if (!s.bone.quaternion.equals(s.base)) {
          s.bone.quaternion.copy(s.base);
          changed = true;
        }
        s.out.copy(s.bone.quaternion);
        continue;
      }
      // góc trễ hệ thế giới → hệ của xương cha → nhân trước vào quay cục bộ
      _d.copy(s.lag).normalize();
      _ql.setFromAxisAngle(_d, l);
      _qi.copy(_q).invert();
      _ql.premultiply(_qi).multiply(_q);
      s.bone.quaternion.copy(s.base).premultiply(_ql);
      s.out.copy(s.bone.quaternion);
      changed = true;
    }
    return changed;
  }
}
