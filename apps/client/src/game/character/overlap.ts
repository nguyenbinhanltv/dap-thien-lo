// S2 (kế hoạch animation Tu Tiên): chuyển động phụ "follow-through" trên rig Tripo. Ban đầu cho tay áo, vạt áo, lưng áo; từ #C65 (đo trọng số da)
// chỉ còn chuỗi cổ/lưng trên vì xương Twist không mang đỉnh lưới nào — xem KT_OVERLAP.
// Rig Tripo không có xương vải/tóc riêng (lưới áo bám xương Twist của tay/chân), nên thay vì thêm xương, lớp này đặt một lò xo bậc hai lên chính các xương Twist đó:
// khi xương cha quay (hoặc thân đang tăng/giảm tốc) thì xương con quay NGƯỢC chiều rồi lắng lại → tay áo vung trễ nhịp, vạt áo bay theo.
// Chỉ chạy ở LOD0 (nhân vật gần camera), cộng thêm lên pose sau mixer; thuần toán học nên đo được trong test.
//
// #C56: hết "kẹt trần" khi chạy. Trước đây lò xo cản yếu (ζ≈0,25) cộng hưởng với nhịp vung tay của clip chạy (phát 2,2×), nhận thẳng gia tốc gốc
// không lọc và bị kẹp cứng ở `max` → ~24% khung chạy tay áo dính trần, rung bần bật. Giờ:
// - cản gần tới hạn (ζ≈0,6–0,7) nên không cộng hưởng; vẫn vung trễ rồi lắng;
// - tốc độ quay xương cha và vận tốc gốc được lọc thông thấp (bỏ nhiễu từng khung), gia tốc gốc có trần;
// - lực vung theo xương cha giảm dần theo tốc độ chạy (clip chạy đã vung tay nhanh, không khuếch đại thêm), bù bằng lực "kéo gió" theo vận tốc:
//   vạt/tay áo trễ về phía sau khi chạy, khi dừng/quay đầu thì bay về trước rồi lắng;
// - giới hạn mềm: tuyến tính tới `knee·max`, quá đó nén mượt (tanh) về `max` và trạng thái mất vận tốc hướng ra ngoài → không dính trần, không bật nảy.
import * as THREE from 'three/webgpu';
import { tunables, tuneRegistry } from '../../base/tune';

export interface OverlapDef {
  /** Tên xương nhận chuyển động trễ. */
  bone: string;
  /** Độ cứng lò xo (1/s²): tần số riêng ≈ √k / 2π. */
  k: number;
  /** Cản (1/s); tỉ số cản ζ = c / (2√k). */
  c: number;
  /** Hệ số khuếch đại tốc độ quay của xương cha (1 = trễ đúng bằng góc cha quay), khi đứng yên. */
  gain: number;
  /** Hệ số cho gia tốc dài của gốc nhân vật (m/s² → rad). */
  accel: number;
  /** Góc trễ tối đa hiển thị (rad): giới hạn mềm, không bao giờ chạm hẳn. */
  max: number;
  /** Góc trễ "kéo gió" theo vận tốc gốc (rad / (m/s)); 0 = không. */
  drag?: number;
}

/** Sáu núm của một xương lò xo (tiền tố `p`: `spine`/`neck`), giá trị gốc = một dòng `OverlapDef` cũ. */
function springKnobs<P extends string>(p: P, d: Omit<OverlapDef, 'bone'>, grp: string) {
  const n = (v: number, max: number, step: number, unit?: string, key = '') => ({ v, min: 0, max, step, unit, label: `dienvo.knob.${grp}.${p}${key}` });
  return {
    [`${p}K`]: n(d.k, 400, 1, '1/s²', 'K'),
    [`${p}C`]: n(d.c, 60, 0.5, '1/s', 'C'),
    [`${p}Gain`]: n(d.gain, 2, 0.01, undefined, 'Gain'),
    [`${p}Accel`]: n(d.accel, 0.2, 0.001, undefined, 'Accel'),
    [`${p}Max`]: n(d.max, 1, 0.01, 'rad', 'Max'),
    [`${p}Drag`]: n(d.drag ?? 0, 0.1, 0.001, undefined, 'Drag'),
  } as Record<`${P}${'K' | 'C' | 'Gain' | 'Accel' | 'Max' | 'Drag'}`, { v: number; min: number; max: number; step: number; unit?: string; label: string }>;
}

/**
 * `OverlapDef` đọc từ object núm `T` (khóa `<p>K`, `<p>C`…). Có sổ núm (phòng tập dev) thì đọc SỐNG qua getter (sửa núm là lò xo đổi ngay);
 * ngoài phòng tập / bản build là object thường chép một lần (không getter trên đường nóng).
 */
function springDef(bone: string, T: Readonly<Record<string, number>>, p: string): OverlapDef {
  const kK = `${p}K`;
  const kC = `${p}C`;
  const kG = `${p}Gain`;
  const kA = `${p}Accel`;
  const kM = `${p}Max`;
  const kD = `${p}Drag`;
  if (!import.meta.env.DEV || !tuneRegistry) return { bone, k: T[kK]!, c: T[kC]!, gain: T[kG]!, accel: T[kA]!, max: T[kM]!, drag: T[kD]! };
  return {
    bone,
    get k() {
      return T[kK]!;
    },
    get c() {
      return T[kC]!;
    },
    get gain() {
      return T[kG]!;
    },
    get accel() {
      return T[kA]!;
    },
    get max() {
      return T[kM]!;
    },
    get drag() {
      return T[kD]!;
    },
  };
}

/**
 * Kiếm tu (bộ kt, nam/nữ, cả bản lp): CHỈ chuỗi cổ/lưng trên. #C65: đo trọng số da của `chr_v4_nam`, `chr_v4_nu`, `chr_v4_nam_lp`, `chr_v4_nu_lp`
 * (LOD0): mọi xương Twist (`*_ForearmTwist01/02`, `*_UpperarmTwist01/02`, `*_ThighTwist01/02`, `NeckTwist01/02`) = 0 trọng số và là xương lá
 * (trừ NeckTwist02, cha của Head) → 8 lò xo tay áo/vạt áo cũ (S2/#C56) không bao giờ lên lưới, chỉ tốn CPU nên đã bỏ. Tay áo/vạt thật sự bay
 * cần chuyển trọng số da trong Blender (việc asset), không làm bằng code.
 * - `Spine02`: vai + ngực + cả hai tay (và kiếm trên tay) nảy trễ nhẹ khi quay người/bật chạy/dừng.
 * - `NeckTwist02` (con là Head): đầu + tóc trễ nhịp rồi lắng.
 * Cản ζ≈0,6 như #C56. Từ #C65 dựng lại ma trận (`rebuild`) nên độ trễ hiện cả lúc đứng ra chiêu (trước đây chỉ hiện khi lớp độ đổ khinh công dựng lại).
 * Núm sống theo từng xương: nhóm `anim.springKt` (DV2-2b).
 */
export const KT_SPRING = tunables('anim.springKt', {
  ...springKnobs('spine', { k: 55, c: 9, gain: 0.35, accel: 0.025, max: 0.18, drag: 0.008 }, 'springKt'),
  ...springKnobs('neck', { k: 90, c: 11, gain: 0.5, accel: 0.02, max: 0.3, drag: 0.012 }, 'springKt'),
});
export const KT_OVERLAP: readonly OverlapDef[] = [springDef('Spine02', KT_SPRING, 'spine'), springDef('NeckTwist02', KT_SPRING, 'neck')];

/**
 * #C62: Lâm Thồn. Rig Tripo của nàng (cùng 78 xương) KHÔNG có xương tóc/vải, và đo trọng số da cho thấy mọi xương Twist (tay áo, vạt, cổ) đều 0 trọng số,
 * tóc buộc cứng vào `Head` (~0,95) tới ngang vai — cả ở model Kiếm tu nam (lò xo tay áo/vạt của KT_OVERLAP là xương lá không da nên không hiện trên lưới).
 * Phần nhìn thấy được duy nhất là chuỗi cổ/lưng trên: `NeckTwist02` (con là Head → cả đầu + tóc) và `Spine02` (vai, ngực).
 * Nên Lâm Thồn chỉ nhận hai lò xo này: đầu + tóc trễ nhịp khi quay người/dừng/bật chạy rồi lắng, thân trên nảy nhẹ. Cản ζ≈0,62 như #C56, góc tối đa nhỏ hơn
 * cổ Kiếm tu (0,22 so với 0,3 rad) vì lệch đầu kéo cả mặt và đuôi tóc sau gáy (không đâm vào vai); "kéo gió" rất nhẹ để chạy không ngửa đầu.
 * Núm sống theo từng xương: nhóm `anim.springLt` (DV2-2b).
 */
export const LT_SPRING = tunables('anim.springLt', {
  ...springKnobs('spine', { k: 55, c: 9, gain: 0.32, accel: 0.022, max: 0.14, drag: 0.005 }, 'springLt'),
  ...springKnobs('neck', { k: 78, c: 11, gain: 0.5, accel: 0.02, max: 0.22, drag: 0.006 }, 'springLt'),
});
export const LT_OVERLAP: readonly OverlapDef[] = [springDef('Spine02', LT_SPRING, 'spine'), springDef('NeckTwist02', LT_SPRING, 'neck')];

/** Hằng tinh chỉnh chung (xuất để test/đo); núm sống ở phòng tập (nhóm `anim.spring`, `base/tune.ts`), ngoài phòng tập là hằng. */
export const OVERLAP_TUNE = tunables('anim.spring', {
  /** Hằng thời gian lọc tốc độ quay xương cha (s). */
  spinTau: { v: 0.045, min: 0.005, max: 0.3, step: 0.005, unit: 's', label: 'dienvo.knob.spring.spinTau' },
  /** Trần tốc độ quay xương cha đưa vào lò xo (rad/s): một khung lật hướng/teleport không đá tay áo lên trần. */
  spinMax: { v: 14, min: 1, max: 40, step: 0.5, unit: 'rad/s', label: 'dienvo.knob.spring.spinMax' },
  /** Hằng thời gian lọc vận tốc gốc (s); gia tốc lấy từ vận tốc đã lọc. */
  velTau: { v: 0.07, min: 0.005, max: 0.4, step: 0.005, unit: 's', label: 'dienvo.knob.spring.velTau' },
  /** Trần gia tốc gốc (m/s²). */
  accelMax: { v: 35, min: 1, max: 100, step: 1, unit: 'm/s²', label: 'dienvo.knob.spring.accelMax' },
  /** Vận tốc gốc trên ngưỡng này (m/s) coi là dịch chuyển tức thời (lướt/đặt lại): bỏ qua khung đó. */
  teleport: { v: 25, min: 5, max: 100, step: 1, unit: 'm/s', label: 'dienvo.knob.spring.teleport' },
  /** Lực vung theo xương cha nhân 1 / (1 + speedFade·tốc độ). */
  speedFade: { v: 0.12, min: 0, max: 1, step: 0.01, label: 'dienvo.knob.spring.speedFade' },
  /** Tỉ lệ trần kéo gió so với `max`. */
  dragCap: { v: 0.45, min: 0, max: 1, step: 0.01, label: 'dienvo.knob.spring.dragCap' },
  /** Giới hạn mềm: tuyến tính tới knee·max, rồi nén tanh về max. */
  knee: { v: 0.6, min: 0.1, max: 0.95, step: 0.01, label: 'dienvo.knob.spring.knee' },
});

/** Một bước lò xo bậc hai tích phân kiểu semi-implicit: trả (x, v) mới. */
export function springStep(x: number, v: number, impulse: number, k: number, c: number, dt: number): [number, number] {
  let nx = x + impulse;
  let nv = v;
  nv += (-k * nx - c * nv) * dt;
  nx += nv * dt;
  return [nx, nv];
}

/** Giới hạn mềm: |x| ≤ knee·max giữ nguyên, quá đó nén tanh tiệm cận max (liên tục, đạo hàm liên tục tại knee). */
export function softLimit(len: number, max: number, knee = OVERLAP_TUNE.knee): number {
  const k = knee * max;
  if (len <= k) return len;
  const r = max - k;
  return k + r * Math.tanh((len - k) / r);
}

interface State {
  def: OverlapDef;
  bone: THREE.Object3D;
  parent: THREE.Object3D;
  prevQ: THREE.Quaternion;
  /** Góc trễ (vector quay, hệ thế giới) và tốc độ của nó. */
  lag: THREE.Vector3;
  vel: THREE.Vector3;
  /** Tốc độ quay xương cha đã lọc (rad/s, hệ thế giới). */
  spin: THREE.Vector3;
  /** Góc trễ đang hiển thị sau giới hạn mềm (rad), để đo. */
  shown: number;
  has: boolean;
  /** Quay gốc của xương (sau mixer, chưa cộng độ trễ) và quay đã ghi ra: nếu bone.quaternion vẫn bằng `out` thì mixer chưa chạy lại, `base` còn đúng. */
  base: THREE.Quaternion;
  out: THREE.Quaternion;
}

const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _d = new THREE.Vector3();
const _a = new THREE.Vector3();
const _w = new THREE.Vector3();
const _ql = new THREE.Quaternion();
const _imp = new THREE.Vector3();
const _tg = new THREE.Vector3();

/** Hệ lò xo phụ của một nhân vật. `rig`: cây xương của bản sao. */
export class OverlapSecondary {
  private states: State[] = [];
  private prevRoot = new THREE.Vector3();
  /** Vận tốc gốc đã lọc (m/s) và gia tốc suy ra từ nó. */
  private rootVel = new THREE.Vector3();
  private hasRoot = false;
  /** Cường độ chung (0 = tắt), kéo xuống khi nhân vật xa/ẩn. */
  strength = 1;
  /**
   * #C62: xương gốc (không có tổ tiên cũng trong danh sách) cần dựng lại `matrixWorld` cả cây con sau khi cộng độ trễ. Lớp này chạy SAU
   * `rig.updateMatrixWorld` của mixer và rig đã tách khỏi cảnh (renderer không cập nhật), nên nếu không dựng lại thì xương con (Head dưới NeckTwist02,
   * vai/tay dưới Spine02) giữ ma trận cũ: lò xo không lên lưới, hoặc chỉ lên một phần (xé ở cổ). Rỗng = không dựng lại (chỉ dùng trong test/đo A/B).
   */
  private tops: THREE.Object3D[] = [];

  /** `rebuild`: dựng lại ma trận cây con của các xương bị sửa ngay trong `apply` để độ trễ thật sự hiện trên lưới. */
  constructor(rig: THREE.Object3D, defs: readonly OverlapDef[] = KT_OVERLAP, rebuild = false) {
    for (const def of defs) {
      const bone = rig.getObjectByName(def.bone);
      if (!bone?.parent) continue;
      this.states.push({
        def,
        bone,
        parent: bone.parent,
        prevQ: new THREE.Quaternion(),
        lag: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        shown: 0,
        has: false,
        base: new THREE.Quaternion(),
        out: new THREE.Quaternion(0, 0, 0, 0),
      });
    }
    if (rebuild)
      for (const s of this.states) {
        let p = s.parent as THREE.Object3D | null;
        while (p && !this.states.some((o) => o.bone === p)) p = p.parent;
        if (!p) this.tops.push(s.bone);
      }
  }

  get count(): number {
    return this.states.length;
  }

  /** Độ lớn lớn nhất của góc trễ đang hiển thị (rad), để test/đo. */
  peak(): number {
    let m = 0;
    for (const s of this.states) m = Math.max(m, s.shown);
    return m;
  }

  /** Về nghỉ (đổi LOD, ẩn): xóa trạng thái, lần sau bắt đầu lại từ khung đầu. */
  reset(): void {
    this.hasRoot = false;
    this.rootVel.set(0, 0, 0);
    for (const s of this.states) {
      s.lag.set(0, 0, 0);
      s.vel.set(0, 0, 0);
      s.spin.set(0, 0, 0);
      s.shown = 0;
      s.has = false;
    }
  }

  /**
   * Sau khi mixer/IK đã đặt pose của khung này: cộng độ trễ lên từng xương. `rootPos`: vị trí thế giới của gốc nhân vật (đo vận tốc/gia tốc).
   * `write` = false (lớp `spring` tắt ở phòng tập, DV2-2b): lò xo vẫn chạy nhưng xương giữ đúng pose gốc, bật lại là hiện ngay độ trễ đang có.
   * `dt` ≈ 0 (khựng hình, Dừng): không bước lò xo, chỉ ghi lại độ trễ đang có khi mixer vừa ghi lại xương hoặc `write` vừa đổi.
   * Trả true nếu có xương bị sửa (bên gọi cần báo `rigChanged`).
   */
  apply(dt: number, rootPos: THREE.Vector3, write = true): boolean {
    if (this.strength <= 0 || !this.states.length) return false;
    if (dt <= 1e-5) return this.hold(write);
    this.wrote = write;
    const T = OVERLAP_TUNE;
    const h = Math.min(dt, 1 / 30);
    // vận tốc gốc lọc thông thấp → gia tốc (có trần); bước nhảy quá lớn (lướt/đặt lại) thì bỏ qua khung đó
    _a.set(0, 0, 0);
    if (this.hasRoot) {
      _d.copy(rootPos).sub(this.prevRoot).divideScalar(dt);
      _d.y = 0;
      if (_d.length() < T.teleport) {
        _w.copy(this.rootVel);
        this.rootVel.lerp(_d, 1 - Math.exp(-dt / T.velTau));
        _a.copy(this.rootVel).sub(_w).divideScalar(dt);
        const al = _a.length();
        if (al > T.accelMax) _a.multiplyScalar(T.accelMax / al);
      }
    } else {
      this.rootVel.set(0, 0, 0);
      this.hasRoot = true;
    }
    this.prevRoot.copy(rootPos);
    const speed = this.rootVel.length();
    const spinK = 1 / (1 + T.speedFade * speed);
    const spinA = 1 - Math.exp(-dt / T.spinTau);
    let changed = false;
    for (const s of this.states) {
      const def = s.def;
      // mixer có chạy lại khung này không? (bone.quaternion khác cái mình ghi lần trước)
      if (!s.bone.quaternion.equals(s.out)) s.base.copy(s.bone.quaternion);
      s.parent.getWorldQuaternion(_q);
      if (!s.has) {
        s.prevQ.copy(_q);
        s.has = true;
        continue;
      }
      // quay của xương cha trong khung này (hệ thế giới): dq = q · prevQ⁻¹ → tốc độ quay (rad/s), có trần rồi lọc thông thấp
      _qi.copy(s.prevQ).invert();
      _ql.copy(_q).multiply(_qi);
      s.prevQ.copy(_q);
      if (_ql.w < 0) _ql.set(-_ql.x, -_ql.y, -_ql.z, -_ql.w);
      const half = Math.sqrt(_ql.x * _ql.x + _ql.y * _ql.y + _ql.z * _ql.z);
      _w.set(0, 0, 0);
      if (half > 1e-6) {
        const rate = Math.min((2 * Math.atan2(half, _ql.w)) / dt, T.spinMax);
        _w.set(_ql.x, _ql.y, _ql.z).multiplyScalar(rate / half);
      }
      s.spin.lerp(_w, spinA);
      // xung: xương cha quay thì con ở lại (ngược chiều); gia tốc dài đẩy vạt/tay áo về sau chuyển động (quay quanh trục ⟂ gia tốc và +Y)
      _imp.copy(s.spin).multiplyScalar(-def.gain * spinK * h);
      _imp.x += def.accel * _a.z * h;
      _imp.z -= def.accel * _a.x * h;
      // đích "kéo gió": trễ về phía sau theo vận tốc, có trần
      const drag = def.drag ?? 0;
      _tg.set(drag * this.rootVel.z, 0, -drag * this.rootVel.x);
      const tl = _tg.length();
      const tMax = T.dragCap * def.max;
      if (tl > tMax) _tg.multiplyScalar(tMax / tl);
      for (const ax of ['x', 'y', 'z'] as const) {
        const [nx, nv] = springStep(s.lag[ax] - _tg[ax], s.vel[ax], _imp[ax], def.k, def.c, h);
        s.lag[ax] = nx + _tg[ax];
        s.vel[ax] = nv;
      }
      // chặn an toàn trạng thái (1,3·max) và bỏ vận tốc hướng ra ngoài để không "dính trần"; hiển thị qua giới hạn mềm
      const len = s.lag.length();
      const hard = 1.3 * def.max;
      if (len > hard) {
        s.lag.multiplyScalar(hard / len);
        _d.copy(s.lag).divideScalar(hard);
        const out = s.vel.dot(_d);
        if (out > 0) s.vel.addScaledVector(_d, -out);
      }
      s.shown = softLimit(Math.min(len, hard), def.max);
      if (this.put(s, write)) changed = true;
    }
    if (changed) for (const b of this.tops) b.updateMatrixWorld(true);
    return changed;
  }

  /** Lần ghi gần nhất có cộng độ trễ không (`apply(…, write)`). */
  private wrote = true;

  /** Ghi xương của `s`: pose gốc · độ trễ đang hiện (`write` = false hoặc trễ rất nhỏ: pose gốc). `_q` = quay thế giới của xương cha. Không cấp phát. */
  private put(s: State, write: boolean): boolean {
    const l = write ? s.shown * this.strength : 0;
    const len = s.lag.length();
    if (l < 1e-4 || len < 1e-9) {
      const changed = !s.bone.quaternion.equals(s.base);
      if (changed) s.bone.quaternion.copy(s.base);
      s.out.copy(s.bone.quaternion);
      return changed;
    }
    // góc trễ hệ thế giới → hệ của xương cha → nhân trước vào quay cục bộ
    _d.copy(s.lag).divideScalar(len);
    _ql.setFromAxisAngle(_d, l);
    _qi.copy(_q).invert();
    _ql.premultiply(_qi).multiply(_q);
    s.bone.quaternion.copy(s.base).premultiply(_ql);
    s.out.copy(s.bone.quaternion);
    return true;
  }

  /** Khung không bước (dt ≈ 0): chỉ ghi lại khi mixer vừa ghi đè xương (quay khác `out`) hoặc cờ ghi đổi; còn lại để nguyên. */
  private hold(write: boolean): boolean {
    const flip = write !== this.wrote;
    this.wrote = write;
    let changed = false;
    for (const s of this.states) {
      if (!s.has) continue;
      const fresh = !s.bone.quaternion.equals(s.out);
      if (!fresh && !flip) continue;
      if (fresh) s.base.copy(s.bone.quaternion);
      s.parent.getWorldQuaternion(_q);
      if (this.put(s, write)) changed = true;
    }
    if (changed) for (const b of this.tops) b.updateMatrixWorld(true);
    return changed;
  }
}
