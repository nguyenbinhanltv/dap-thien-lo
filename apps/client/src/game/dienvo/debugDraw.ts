// Lớp vẽ kiểm tra của mô-đun Nhân vật (DV2-2b): xương, mũi tên hông (ngọc) / ngực (kim) / hướng ngắm (mực), lưỡi kiếm, vết chân ghim trên sàn và
// vòng điểm ghim khi chân đang khóa. MỘT lưới đoạn thẳng (`LineSegments`) với bộ đệm cấp sẵn, ghi tại chỗ mỗi khung (không cấp phát), vẽ sau cùng
// (không thử độ sâu, renderOrder cao), không đổ bóng. Tắt hết thì lưới ẩn: không thêm draw call nào. Bật: đúng 1 draw call, số đo của phòng tập
// (chân, bộ đo) trừ ra bằng `cost()` để không lẫn vào số đo game. `__dienvo.debugDraw`. Không đỏ/cam (đỏ chỉ cho vạch báo của địch).
import * as THREE from 'three/webgpu';
import type { CharacterView, LabAnimPort } from '../character/view';
import { emptyLabPose, type LabPose } from '../character/animLayers';
import { markVfxMask } from '../../render/post';

export const DRAW_KINDS = ['bones', 'hip', 'chest', 'aim', 'blade', 'steps', 'pins'] as const;
export type DrawKind = (typeof DRAW_KINDS)[number];

/** Số đoạn tối đa của lưới (cấp một lần). */
export const DRAW_MAX_SEGS = 4096;
/** Vết chân nhớ mỗi nhân vật (vòng). */
export const STEP_KEEP = 16;

// màu tuyến tính, theo bảng Thủy Mặc: ngọc, kim, mực, ngà, bạc lưỡi kiếm
const COL: Readonly<Record<DrawKind, readonly [number, number, number]>> = {
  bones: [0.92, 0.88, 0.78],
  hip: [0.16, 0.55, 0.45],
  chest: [0.85, 0.66, 0.24],
  aim: [0.1, 0.09, 0.08],
  blade: [0.7, 0.8, 0.82],
  steps: [0.3, 0.28, 0.24],
  pins: [0.85, 0.66, 0.24],
};

/** Vết chân: lục giác (dọc bàn chân, ngang) dài 24 cm, rộng 9 cm. */
const FOOT: readonly (readonly [number, number])[] = [
  [0.12, 0],
  [0.06, 0.045],
  [-0.08, 0.04],
  [-0.12, 0],
  [-0.08, -0.04],
  [0.06, -0.045],
];

interface Step {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
interface Track {
  steps: Step[];
  next: number;
  lockR: boolean;
  lockL: boolean;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

export class DvDebugDraw {
  readonly on: Record<DrawKind, boolean> = { bones: false, hip: false, chest: false, aim: false, blade: false, steps: false, pins: false };
  readonly lines: THREE.LineSegments;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private n = 0;
  private readonly pose: LabPose = emptyLabPose();
  private readonly bones = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
  private readonly tracks = new WeakMap<CharacterView, Track>();
  private readonly ports = new WeakMap<CharacterView, LabAnimPort | null>();
  private readonly subs = new Set<() => void>();

  constructor(
    scene: THREE.Object3D,
    private readonly views: () => readonly CharacterView[],
  ) {
    this.pos = new Float32Array(DRAW_MAX_SEGS * 6);
    this.col = new Float32Array(DRAW_MAX_SEGS * 6);
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.colAttr = new THREE.BufferAttribute(this.col, 3);
    // usage tĩnh + `addUpdateRange` mỗi khung: three r178 chỉ đẩy phần đã ghi (usage động đẩy lại cả mảng, `no-dynamic-usage.test.ts`)
    g.setAttribute('position', this.posAttr);
    g.setAttribute('color', this.colAttr);
    g.setDrawRange(0, 0);
    const mat = new THREE.LineBasicNodeMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false });
    markVfxMask(mat);
    this.lines = new THREE.LineSegments(g, mat);
    this.lines.name = 'dv-debug-draw';
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 100000;
    this.lines.castShadow = this.lines.receiveShadow = false;
    this.lines.visible = false;
    // đánh dấu: không phải vật của game (bộ đo / meters trừ `cost()`)
    this.lines.userData.dvDebug = true;
    scene.add(this.lines);
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  /** Bật/tắt một loại (hoặc `'all'`). */
  set(kind: DrawKind | 'all', on: boolean): void {
    for (const k of kind === 'all' ? DRAW_KINDS : [kind]) this.on[k] = on;
    for (const f of this.subs) f();
  }

  get any(): boolean {
    return DRAW_KINDS.some((k) => this.on[k]);
  }

  /** Draw call lưới này thêm vào khung vừa vẽ (0 khi tắt hết / không có gì để vẽ). */
  cost(): number {
    return this.lines.visible ? 1 : 0;
  }

  /** Số đoạn đang vẽ + draw call. */
  stats(): { segs: number; draws: number } {
    return { segs: this.lines.visible ? this.n : 0, draws: this.cost() };
  }

  private port(v: CharacterView): LabAnimPort | null {
    let p = this.ports.get(v);
    if (p === undefined) {
      p = v.labAnim?.() ?? null;
      this.ports.set(v, p);
    }
    return p;
  }

  private seg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: readonly [number, number, number]): void {
    if (this.n >= DRAW_MAX_SEGS) return;
    const i = this.n * 6;
    const p = this.pos;
    p[i] = ax;
    p[i + 1] = ay;
    p[i + 2] = az;
    p[i + 3] = bx;
    p[i + 4] = by;
    p[i + 5] = bz;
    const q = this.col;
    q[i] = q[i + 3] = c[0];
    q[i + 1] = q[i + 4] = c[1];
    q[i + 2] = q[i + 5] = c[2];
    this.n++;
  }

  /** Mũi tên nằm ngang từ (x, y, z) theo yaw `yaw` dài `len` (hai nét đầu mũi). */
  private arrow(x: number, y: number, z: number, yaw: number, len: number, c: readonly [number, number, number]): void {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const tx = x + dx * len;
    const tz = z + dz * len;
    this.seg(x, y, z, tx, y, tz, c);
    const h = Math.min(0.12, len * 0.25);
    const a0 = yaw + Math.PI - 0.45;
    const a1 = yaw + Math.PI + 0.45;
    this.seg(tx, y, tz, tx + Math.sin(a0) * h, y, tz + Math.cos(a0) * h, c);
    this.seg(tx, y, tz, tx + Math.sin(a1) * h, y, tz + Math.cos(a1) * h, c);
  }

  /** Vòng tròn nằm trên sàn. */
  private ring(x: number, y: number, z: number, r: number, c: readonly [number, number, number], n = 16): void {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      this.seg(x + Math.sin(a0) * r, y, z + Math.cos(a0) * r, x + Math.sin(a1) * r, y, z + Math.cos(a1) * r, c);
    }
  }

  /** Vết chân: hình bàn chân (lục giác dài 24 cm, rộng 9 cm) theo hướng `yaw`. */
  private foot(s: Step, c: readonly [number, number, number]): void {
    const fx = Math.sin(s.yaw);
    const fz = Math.cos(s.yaw);
    const rx = fz;
    const rz = -fx;
    const P = FOOT;
    for (let i = 0; i < P.length; i++) {
      const [f0, r0] = P[i]!;
      const [f1, r1] = P[(i + 1) % P.length]!;
      this.seg(s.x + fx * f0 + rx * r0, s.y, s.z + fz * f0 + rz * r0, s.x + fx * f1 + rx * r1, s.y, s.z + fz * f1 + rz * r1, c);
    }
  }

  private bonesOf(rig: THREE.Object3D): THREE.Object3D[] {
    let list = this.bones.get(rig);
    if (!list) {
      const l: THREE.Object3D[] = [];
      rig.traverse((b) => {
        if ((b as THREE.Bone).isBone && (b.parent as THREE.Bone | null)?.isBone) l.push(b);
      });
      list = l;
      this.bones.set(rig, list);
    }
    return list;
  }

  /** Ghi vết chân khi một chân vừa khóa (sườn lên của `locked`). */
  private track(v: CharacterView, pose: LabPose, y: number): Track {
    let t = this.tracks.get(v);
    if (!t) {
      t = { steps: [], next: 0, lockR: false, lockL: false };
      this.tracks.set(v, t);
    }
    if (pose.pinR.locked && !t.lockR) this.addStep(t, pose.pinR.x, y, pose.pinR.z, pose.hip);
    if (pose.pinL.locked && !t.lockL) this.addStep(t, pose.pinL.x, y, pose.pinL.z, pose.hip);
    t.lockR = pose.pinR.locked;
    t.lockL = pose.pinL.locked;
    return t;
  }

  private addStep(t: Track, x: number, y: number, z: number, yaw: number): void {
    const s = { x, y, z, yaw };
    if (t.steps.length < STEP_KEEP) t.steps.push(s);
    else t.steps[t.next] = s;
    t.next = (t.next + 1) % STEP_KEEP;
  }

  /** Xóa vết chân đã nhớ. */
  clearSteps(): void {
    for (const v of this.views()) this.tracks.delete(v);
  }

  /** Mỗi khung (sau `ents.update`, trước khi vẽ): dựng lại đoạn của mọi nhân vật đang hiện. */
  tick(): void {
    this.n = 0;
    const want = this.any;
    if (want) for (const v of this.views()) if (v.root.visible) this.drawView(v);
    const show = want && this.n > 0;
    this.lines.visible = show;
    if (!show) return;
    this.lines.geometry.setDrawRange(0, this.n * 2);
    this.posAttr.clearUpdateRanges();
    this.posAttr.addUpdateRange(0, this.n * 6);
    this.posAttr.needsUpdate = true;
    this.colAttr.clearUpdateRanges();
    this.colAttr.addUpdateRange(0, this.n * 6);
    this.colAttr.needsUpdate = true;
  }

  private drawView(v: CharacterView): void {
    const p = this.port(v);
    if (!p) return;
    const o = this.on;
    v.root.updateWorldMatrix(true, false);
    const rp = _a.setFromMatrixPosition(v.root.matrixWorld);
    const gx = rp.x;
    const gy = rp.y;
    const gz = rp.z;
    if (o.bones) {
      const sp = p.space;
      sp?.updateWorldMatrix(true, false);
      for (const b of this.bonesOf(p.rig)) {
        _a.setFromMatrixPosition(b.matrixWorld);
        _b.setFromMatrixPosition(b.parent!.matrixWorld);
        if (sp) {
          _a.applyMatrix4(sp.matrixWorld);
          _b.applyMatrix4(sp.matrixWorld);
        }
        this.seg(_b.x, _b.y, _b.z, _a.x, _a.y, _a.z, COL.bones);
      }
    }
    const pose = p.pose ? p.pose(this.pose) : null;
    const h = v.height;
    if (pose?.ok) {
      if (o.hip) this.arrow(gx, gy + h * 0.53, gz, pose.hip, 0.7, COL.hip);
      if (o.chest) this.arrow(gx, gy + h * 0.74, gz, pose.chest, 0.6, COL.chest);
      if (o.aim && pose.hasAim) this.arrow(gx, gy + h * 0.74, gz, pose.aim, 1.6, COL.aim);
    }
    if (o.blade && v.bladePoints?.(_a, _b)) this.seg(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, COL.blade);
    if (pose && (o.steps || o.pins)) {
      const y = gy + 0.012;
      const t = this.track(v, pose, y);
      if (o.steps) for (const s of t.steps) this.foot(s, COL.steps);
      if (o.pins) {
        this.pin(pose.pinR, y + 0.002);
        this.pin(pose.pinL, y + 0.002);
      }
    }
  }

  /** Vòng điểm ghim (kim) khi chân đang khóa; thêm vòng trong khi ghim đủ trọng số. */
  private pin(m: LabPose['pinR'], y: number): void {
    if (!m.locked) return;
    this.ring(m.x, y, m.z, 0.14, COL.pins);
    if (m.w > 0.98) this.ring(m.x, y, m.z, 0.08, COL.pins, 10);
  }

  dispose(): void {
    this.lines.removeFromParent();
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
    this.subs.clear();
  }
}
