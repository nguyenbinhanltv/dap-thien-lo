// Camera bám theo của chế độ chơi tay: hướng CỐ ĐỊNH về bắc (yaw π, W = lên màn hình), nghiêng 0,95 rad, cách 12 m × zoom (màn dọc xa hơn, `portraitMul`),
// nhìn trước 1,5 m theo hướng chạy; tâm và khoảng cách theo lò xo giảm chấn tới hạn (không vọt, không giật khi đổi hướng).
// Thỏa `StageCam` của `StagePresenter` (nảy đòn, lùi đợt) và `ZoomTarget` của `bindStageZoom` (lăn chuột, − / =, chụm ngón).
// Không có cận cảnh/cut-in 3D: người chơi đang tự điều khiển nên camera không được giành quyền nhìn.
import type { Cue } from '../idle/replay';
import { clampZoom, type DirectorPose } from '../idle/director';
import type { StageCam } from '../idle/stagePresenter';
import type { ZoomTarget } from '../idle/stageZoom';

export const FOLLOW = {
  /** Camera đứng phía nam nhìn về bắc (−z), như khung sân khấu idle. */
  yaw: Math.PI,
  pitch: 0.95,
  /** 12 m: người chơi cao ~15% chiều cao khung 1280×720 (PR8; 15 m cũ làm nhân vật và quái quá nhỏ). */
  dist: 12,
  /** Màn dọc: lùi thêm tối đa chừng này lần để bầy quái hai bên vẫn trong khung (FOV dọc cố định nên khung hẹp ngang); 390×844 = 15 m. */
  portraitMax: 1.25,
  fov: 40,
  /** Độ cao điểm nhìn so với mặt đất (m). */
  ty: 1.2,
  /** Nhìn trước theo hướng chạy (m). */
  lead: 1.5,
  /** Tần số riêng của lò xo tâm / khoảng cách (rad/s): ~0,5 s bắt kịp. */
  omega: 7,
  omegaDist: 6,
  /** Zoom gần nhất cho chế độ chơi tay (gần hơn thì bầy quái ra khỏi khung). */
  zoomMin: 0.6,
  /** Nhịp lùi khi sang đợt: giây và mét. */
  pullSec: 0.9,
  pullDist: 2.5,
  punchDecay: 14,
} as const;

/** Một bước lò xo giảm chấn tới hạn (tích phân ẩn, ổn định với mọi dt): trả [vị trí, vận tốc] mới. */
export function critSpring(x: number, v: number, goal: number, omega: number, dt: number): [number, number] {
  if (!(dt > 0)) return [x, v];
  const oo = omega * omega;
  const f = 1 + 2 * dt * omega;
  const hoo = dt * oo;
  const hhoo = dt * hoo;
  const inv = 1 / (f + hhoo);
  return [(f * x + dt * v + hhoo * goal) * inv, (v + hoo * (goal - x)) * inv];
}

export interface FollowTarget {
  x: number;
  z: number;
  /** Hướng mặt (quy ước game: atan2(dx, dz)). */
  yaw: number;
  moving: boolean;
}

/** Hệ số lùi camera theo tỉ lệ khung (rộng/cao): ngang = 1; dọc lùi theo căn bậc hai, kẹp ở `portraitMax` (390×844: kẹp 1,25). */
export function portraitMul(aspect: number): number {
  if (!(aspect > 0) || aspect >= 1) return 1;
  return Math.min(FOLLOW.portraitMax, Math.sqrt(1 / aspect));
}

/** Tư thế đích (chưa làm mượt) cho mục tiêu và zoom: tâm nhìn trước `lead` m khi đang chạy. */
export function followPose(t: FollowTarget, zoom = 1, aspect = 16 / 9, far = 1): DirectorPose {
  const lead = t.moving ? FOLLOW.lead : 0;
  return {
    tx: t.x + Math.sin(t.yaw) * lead,
    ty: FOLLOW.ty,
    tz: t.z + Math.cos(t.yaw) * lead,
    dist: FOLLOW.dist * portraitMul(aspect) * Math.max(FOLLOW.zoomMin, clampZoom(zoom)) * far,
    yaw: FOLLOW.yaw,
    pitch: FOLLOW.pitch,
    fov: FOLLOW.fov,
  };
}

export class FollowCam implements StageCam, ZoomTarget {
  pose: DirectorPose;
  private vx = 0;
  private vz = 0;
  private vd = 0;
  private zoomTo = 1;
  private punchAmp = 0;
  private pullT = 0;
  private started = false;
  /** Tỉ lệ khung hiện tại (rộng/cao), sân khấu cập nhật mỗi khung. */
  aspect = 16 / 9;
  /** Nhân khoảng cách (cờ thử `?zoom=`, khung xa của Biển Quái); 1 = mặc định. */
  far = 1;

  constructor(start: { x: number; z: number } = { x: 0, z: 0 }) {
    this.pose = followPose({ ...start, yaw: 0, moving: false });
  }

  get zoom(): number {
    return this.zoomTo;
  }
  setZoom(z: number, instant = false): void {
    this.zoomTo = Math.max(FOLLOW.zoomMin, clampZoom(z));
    if (instant) this.pose.dist = FOLLOW.dist * portraitMul(this.aspect) * this.zoomTo * this.far;
  }

  /** Nhảy thẳng tới mục tiêu (đầu trận, đổi trận): không trượt từ chỗ cũ. */
  snap(t: FollowTarget): void {
    this.pose = followPose(t, this.zoomTo, this.aspect, this.far);
    this.vx = this.vz = this.vd = 0;
    this.started = true;
  }

  update(dt: number, t: FollowTarget): DirectorPose {
    if (!this.started) this.snap(t);
    const goal = followPose(t, this.zoomTo, this.aspect, this.far);
    const p = this.pose;
    [p.tx, this.vx] = critSpring(p.tx, this.vx, goal.tx, FOLLOW.omega, dt);
    [p.tz, this.vz] = critSpring(p.tz, this.vz, goal.tz, FOLLOW.omega, dt);
    this.pullT = Math.max(0, this.pullT - dt);
    const pull = this.pullT > 0 ? Math.sin((this.pullT / FOLLOW.pullSec) * Math.PI) * FOLLOW.pullDist : 0;
    this.punchAmp *= Math.exp(-dt * FOLLOW.punchDecay);
    let d: number;
    [d, this.vd] = critSpring(p.dist, this.vd, goal.dist + pull, FOLLOW.omegaDist, dt);
    p.dist = d;
    return { ...p, dist: Math.max(4, d - this.punchAmp) };
  }

  // ---- StageCam ----
  closeup(): boolean {
    return false;
  }
  wavePull(): void {
    this.pullT = FOLLOW.pullSec;
  }
  punch(amp: number): void {
    // nảy nhẹ hơn khung đạo diễn: bầy đông nên đòn trúng dồn dập
    this.punchAmp = Math.max(this.punchAmp, amp * 0.5);
  }
  onCue(_c: Cue): void {}
  cutin3d(): boolean {
    return false;
  }
}
