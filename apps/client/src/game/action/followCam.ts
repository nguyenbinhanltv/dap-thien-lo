// Camera bám theo của chế độ chơi tay: hướng CỐ ĐỊNH về bắc (yaw π, W = lên màn hình), nghiêng 0,95 rad, cách 12 m × zoom (màn dọc xa hơn, `portraitMul`),
// nhìn trước 1,5 m theo hướng chạy; tâm và khoảng cách theo lò xo giảm chấn tới hạn (không vọt, không giật khi đổi hướng).
// Khung (#C35): tâm nhìn dời về phía camera để người chơi nằm ~42% chiều cao khung (thanh chiêu + Thanh Khoáng + dock che ~31% dưới màn ngang,
// ~36–38% màn dọc), quái lao tới từ phía camera và số sát thương của chúng còn nằm trên HUD; trận Ải Chủ khung kéo một phần về phía Ải Chủ.
// Thỏa `StageCam` của `StagePresenter` (nảy đòn, lùi đợt) và `ZoomTarget` của `bindStageZoom` (lăn chuột, − / =, chụm ngón).
// Không có cận cảnh/cut-in 3D: người chơi đang tự điều khiển nên camera không được giành quyền nhìn.
// Khung boss (camera/bossFrame.ts): Ải Chủ / tinh anh CAO đang giao chiến (`FollowTarget.tall`) thì khoảng cách nhân hệ số lùi (giải theo góc nghiêng,
// FOV, chỗ đứng của quái; trần `BOSS_FRAME.maxMul`) và tâm nhìn nâng chút ít; hệ số trượt riêng (ra nhanh, vào chậm) rồi mới qua lò xo khoảng cách.
import type { Cue } from '../idle/replay';
import { clampZoom, type DirectorPose } from '../idle/director';
import type { StageCam } from '../idle/stagePresenter';
import type { ZoomTarget } from '../idle/stageZoom';
import { stepTallMul, tallLift, tallMul, type TallFoe } from '../camera/bossFrame';
import { tunables } from '../../base/tune';

/**
 * Núm camera Chơi tay (Diễn Võ Trường, mô-đun Trận, phòng camera DV2-6b): khoảng cách / góc nghiêng / FOV gốc của `FOLLOW`. Giá trị gốc = số của
 * game; ngoài phòng tập và ở bản build là object hằng (FOLLOW đọc qua getter, không đổi gì).
 */
export const CAM_ACTION = tunables('cam.action', {
  /** 12 m: người chơi cao ~15% chiều cao khung 1280×720 (PR8; 15 m cũ làm nhân vật và quái quá nhỏ). */
  dist: { v: 12, min: 4, max: 40, step: 0.5, unit: 'm', label: 'dienvo.knob.camAction.dist' },
  pitch: { v: 0.95, min: 0.2, max: 1.5, step: 0.01, unit: 'rad', label: 'dienvo.knob.camAction.pitch' },
  /** FOV dọc (độ); màn dọc cũng dùng số này (`fovPortrait` = `fov`: không đổi theo tỉ lệ khung). */
  fov: { v: 40, min: 20, max: 80, step: 1, unit: '°', label: 'dienvo.knob.camAction.fov' },
});

/** Núm camera Biển Quái (khung xa `HORDE_FOLLOW`, phòng camera DV2-6b); giá trị gốc = bộ số H3. */
export const CAM_HORDE = tunables('cam.horde', {
  dist: { v: 26, min: 8, max: 60, step: 0.5, unit: 'm', label: 'dienvo.knob.camHorde.dist' },
  pitch: { v: 1.0, min: 0.2, max: 1.5, step: 0.01, unit: 'rad', label: 'dienvo.knob.camHorde.pitch' },
  fov: { v: 40, min: 20, max: 80, step: 1, unit: '°', label: 'dienvo.knob.camHorde.fov' },
});

export const FOLLOW = {
  /** Camera đứng phía nam nhìn về bắc (−z), như khung sân khấu idle. */
  yaw: Math.PI,
  /** Góc nghiêng / khoảng cách / FOV đọc sống từ núm `cam.action` (getter: chỉnh ở phòng tập thấy ngay; ngoài phòng tập là hằng 0,95 / 12 / 40). */
  get pitch(): number {
    return CAM_ACTION.pitch;
  },
  get dist(): number {
    return CAM_ACTION.dist;
  },
  /** Màn dọc: lùi thêm tối đa chừng này lần để bầy quái hai bên vẫn trong khung (FOV dọc cố định nên khung hẹp ngang); 390×844 = 15 m. */
  portraitMax: 1.25,
  get fov(): number {
    return CAM_ACTION.fov;
  },
  /** Độ cao điểm nhìn so với mặt đất (m). */
  ty: 1.2,
  /** Nhìn trước theo hướng chạy (m). */
  lead: 1.5,
  /** Tần số riêng của lò xo tâm / khoảng cách (rad/s): ~0,5 s bắt kịp. */
  omega: 7,
  omegaDist: 6,
  /** Zoom gần nhất cho chế độ chơi tay (gần hơn thì bầy quái ra khỏi khung). */
  zoomMin: 0.6,
  /** Zoom xa nhất (= `ZOOM.max` của sân khấu idle). */
  zoomMax: 1.3,
  /** FOV dọc khi màn dọc hẳn (rộng/cao ≤ 0,5); bằng `fov` = không đổi theo tỉ lệ khung. */
  get fovPortrait(): number {
    return CAM_ACTION.fov;
  },
  /**
   * Dời tâm nhìn về phía camera (m) ở MỌI tỉ lệ khung (#C35): 1,1 m đưa ngực người chơi từ 51% lên ~42% chiều cao khung 1280×720, thấy thêm ~1,3 m
   * mặt đất phía camera trên mép thanh chiêu (~69%), đổi lại bớt ~1 m phía xa (mép trên khung từ ~8,5 m còn ~7 m về bắc; bầy đuổi từ mọi phía nên hai phía cân hơn).
   */
  drop: 1.1,
  /** Màn dọc hẳn: dời THÊM chừng này mét (cụm cần ảo + nút chiêu che ~36–38% dưới): 390×844 tổng 1,5 m, ngực người chơi ~40%. 0 = tắt. */
  portraitDrop: 0.4,
  /**
   * Trận có Ải Chủ (`FollowTarget.focus`): tâm nhìn kéo về phía Ải Chủ chừng này phần khoảng cách, kẹp theo trục: về phía xa (bắc) tối đa `focusFar` m,
   * về phía camera (nam) `focusNear` m, ngang `focusSide` m; khoảng cách lùi ×`focusPull`. Ải Chủ to chỉ lọt một phần khung (đỉnh đầu cụt ở phía bắc,
   * nửa thân dưới thanh chiêu ở phía nam); người chơi luôn còn trên mép HUD. 0 = tắt (Biển Quái).
   */
  focusW: 0.4,
  focusFar: 2,
  focusNear: 1.2,
  focusSide: 2.5,
  focusPull: 1.1,
  /** Nhịp lùi khi sang đợt: giây và mét. */
  pullSec: 0.9,
  pullDist: 2.5,
  punchDecay: 14,
} as const;

/** Bộ số của camera bám theo (chơi tay mặc định `FOLLOW`, Biển Quái `HORDE_FOLLOW`). */
export type FollowProfile = { readonly [K in keyof typeof FOLLOW]: number };

/**
 * Khung XA của Biển Quái (`?play=horde`, docs/handbook/horde.md mục H3): nhìn 3/4 từ trên, nghiêng 1,0 rad (≈ 57°), cách 26 m; lăn chuột / chụm ngón
 * đổi trong 18–32 m. Ở 1280×720 khung phủ ≈ 34 m ngang × 25 m sâu quanh người chơi (vòng sinh quái 13–17 m nằm gọn theo chiều ngang, `followGroundSpan`).
 * Màn dọc (390×844): lùi ×1,38 và mở FOV dọc tới 54° để bề ngang còn ≈ 17 m (FOV dọc cố định thì chỉ ≈ 9 m ngang); tâm nhìn dời 4,5 m về phía camera
 * để người chơi nằm ở ≈ 40% chiều cao khung (cụm cần ảo + nút chiêu che 40% dưới), còn thấy ≈ 25 m về bắc và ≈ 19 m về nam.
 */
export const HORDE_FOLLOW: FollowProfile = {
  ...FOLLOW,
  // góc nghiêng / khoảng cách / FOV đọc sống từ núm `cam.horde` (getter đặt SAU `...FOLLOW` nên thay bản sao giá trị của FOLLOW)
  get pitch(): number {
    return CAM_HORDE.pitch;
  },
  get dist(): number {
    return CAM_HORDE.dist;
  },
  get fov(): number {
    return CAM_HORDE.fov;
  },
  portraitMax: 1.38,
  fovPortrait: 54,
  // khung xa Biển Quái giữ nguyên bộ số H3: không dời ở màn ngang, không kéo theo Ải Chủ (Ải Chủ Biển Quái đi giữa bầy)
  drop: 0,
  portraitDrop: 4.5,
  focusW: 0,
  lead: 2.5,
  zoomMin: 18 / 26,
  zoomMax: 32 / 26,
  pullDist: 3,
};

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
  /** Ải Chủ còn sống (chơi tay): khung kéo một phần về phía nó (`focusW`); không có = khung theo người chơi. */
  focus?: { x: number; z: number } | null;
  /** Quái cao đang giao chiến (khung boss, bossFrame.ts): camera lùi để thấy trọn đỉnh đầu; mảng tái dùng, chỉ đọc `tallN` phần tử đầu. */
  tall?: readonly TallFoe[] | null;
  tallN?: number;
}

/**
 * Hệ số lùi ĐÍCH của khung boss cho tư thế gốc `p` (chưa áp, `p.dist` đã gồm zoom `zoomK`): tính trên khoảng cách zoom 1 nên người chơi zoom gần /
 * xa vẫn giữ tỉ lệ của mình. Không có quái cao = 1.
 */
export function followTallMul(p: DirectorPose, t: FollowTarget, zoomK: number): number {
  const foes = t.tall;
  return foes ? tallMul(p, foes, p.dist / zoomK, t.tallN ?? foes.length) : 1;
}

/** Áp hệ số lùi `mul` lên tư thế gốc `p` (ghi đè `dist`, `ty`): khoảng cách × `mul`, tâm nhìn nâng theo phần lùi thêm (tính trên khoảng cách zoom 1). */
export function applyTall(p: DirectorPose, mul: number, zoomK: number): DirectorPose {
  if (mul === 1) return p;
  p.ty += tallLift(mul, p.dist / zoomK);
  p.dist *= mul;
  return p;
}

/** Hệ số lùi camera theo tỉ lệ khung (rộng/cao): ngang = 1; dọc lùi theo căn bậc hai, kẹp ở `portraitMax` (390×844: kẹp 1,25). */
export function portraitMul(aspect: number, prof: FollowProfile = FOLLOW): number {
  if (!(aspect > 0) || aspect >= 1) return 1;
  return Math.min(prof.portraitMax, Math.sqrt(1 / aspect));
}

/** FOV dọc theo tỉ lệ khung: `fov` khi ngang, tăng đều tới `fovPortrait` khi rộng/cao xuống 0,5. */
export function followFov(aspect: number, prof: FollowProfile = FOLLOW): number {
  return prof.fov + (prof.fovPortrait - prof.fov) * portraitK(aspect);
}

/** Mức "dọc" của khung 0..1: 0 khi ngang/vuông, 1 khi rộng/cao ≤ 0,5 (FOV và tâm nhìn của màn dọc đổi đều theo mức này, xoay máy không nhảy). */
function portraitK(aspect: number): number {
  return !(aspect > 0) || aspect >= 1 ? 0 : Math.min(1, (1 - aspect) / 0.5);
}

/** Hệ số zoom đã kẹp theo bộ số. */
export function followZoom(zoom: number, prof: FollowProfile = FOLLOW): number {
  return Math.min(prof.zoomMax, Math.max(prof.zoomMin, clampZoom(zoom)));
}

/**
 * Phần mặt đất lọt khung quanh người chơi (m) ở tư thế đứng yên: nửa bề ngang tại chỗ người chơi, tầm nhìn về bắc (phía trên màn hình) và về nam.
 * Dùng để chốt và kiểm bộ số (test), không dùng lúc chạy.
 */
export function followGroundSpan(aspect: number, zoom = 1, prof: FollowProfile = FOLLOW): { halfW: number; north: number; south: number } {
  const p = followPose({ x: 0, z: 0, yaw: 0, moving: false }, zoom, aspect, 1, prof);
  const half = (p.fov * Math.PI) / 360;
  const h = p.ty + Math.sin(p.pitch) * p.dist;
  const back = Math.cos(p.pitch) * p.dist;
  const up = p.pitch - half;
  // tâm nhìn lệch về phía camera `drop` mét so với người chơi (màn dọc)
  const drop = Math.hypot(p.tx, p.tz);
  return { halfW: Math.hypot(p.dist, drop * Math.cos(p.pitch)) * Math.tan(half) * aspect, north: (up > 0.01 ? h / Math.tan(up) - back : Infinity) - drop, south: back - h / Math.tan(p.pitch + half) + drop };
}

/** Tư thế đích (chưa làm mượt) cho mục tiêu và zoom: tâm nhìn trước `lead` m khi đang chạy. */
export function followPose(t: FollowTarget, zoom = 1, aspect = 16 / 9, far = 1, prof: FollowProfile = FOLLOW): DirectorPose {
  const lead = t.moving ? prof.lead : 0;
  // camera đứng ở phía −(sin yaw, cos yaw) của tâm nhìn: dời tâm về phía đó thì người chơi lên cao hơn trên màn hình
  let drop = prof.drop + prof.portraitDrop * portraitK(aspect);
  let side = 0;
  let pull = 1;
  const f = t.focus;
  if (f && prof.focusW > 0) {
    // phần kéo về Ải Chủ, chiếu lên trục camera (về phía camera = +) và trục ngang màn hình
    const dx = (f.x - t.x) * prof.focusW;
    const dz = (f.z - t.z) * prof.focusW;
    const toward = -(dx * Math.sin(prof.yaw) + dz * Math.cos(prof.yaw));
    const across = dx * Math.cos(prof.yaw) - dz * Math.sin(prof.yaw);
    drop += Math.min(prof.focusNear, Math.max(-prof.focusFar, toward));
    side = Math.min(prof.focusSide, Math.max(-prof.focusSide, across));
    pull = prof.focusPull;
  }
  return {
    tx: t.x + Math.sin(t.yaw) * lead - Math.sin(prof.yaw) * drop + Math.cos(prof.yaw) * side,
    ty: prof.ty,
    tz: t.z + Math.cos(t.yaw) * lead - Math.cos(prof.yaw) * drop - Math.sin(prof.yaw) * side,
    dist: prof.dist * portraitMul(aspect, prof) * followZoom(zoom, prof) * far * pull,
    yaw: prof.yaw,
    pitch: prof.pitch,
    fov: followFov(aspect, prof),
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
  /** Hệ số lùi khung boss đang hiển thị (1 = không có quái cao), trượt về đích bằng `stepTallMul`. */
  private tallK = 1;
  /** Tỉ lệ khung hiện tại (rộng/cao), sân khấu cập nhật mỗi khung. */
  aspect = 16 / 9;
  /** Nhân khoảng cách (cờ thử `?zoom=`, khung xa của Biển Quái); 1 = mặc định. */
  far = 1;

  /** Bộ số đang dùng; đổi bằng `setProfile` (trận Biển Quái ↔ trận chơi tay thường ở Diễn Võ). */
  private prof: FollowProfile;

  constructor(start: { x: number; z: number } = { x: 0, z: 0 }, prof: FollowProfile = FOLLOW) {
    this.prof = prof;
    this.pose = followPose({ ...start, yaw: 0, moving: false }, 1, 16 / 9, 1, prof);
  }

  get profile(): FollowProfile {
    return this.prof;
  }
  /** Đổi bộ số (kẹp lại zoom theo bộ mới); lò xo tự đưa khung về chỗ mới, `snap` nếu muốn nhảy thẳng. */
  setProfile(prof: FollowProfile): void {
    if (prof === this.prof) return;
    this.prof = prof;
    this.zoomTo = followZoom(this.zoomTo, prof);
  }

  get zoom(): number {
    return this.zoomTo;
  }
  /** Hệ số lùi khung boss đang hiển thị (1 = không có quái cao); test / `__action` đọc. */
  get tallMul(): number {
    return this.tallK;
  }
  setZoom(z: number, instant = false): void {
    this.zoomTo = followZoom(z, this.prof);
    // chỉ khoảng cách gốc (không `focusPull` Ải Chủ): gọi lúc dựng sân khấu / trước trận; trong trận lò xo tự đưa về đích có kéo Ải Chủ
    if (instant) this.pose.dist = this.prof.dist * portraitMul(this.aspect, this.prof) * this.zoomTo * this.far;
  }

  /** Nhảy thẳng tới mục tiêu (đầu trận, đổi trận): không trượt từ chỗ cũ. */
  snap(t: FollowTarget): void {
    const zk = followZoom(this.zoomTo, this.prof);
    this.pose = followPose(t, this.zoomTo, this.aspect, this.far, this.prof);
    this.tallK = followTallMul(this.pose, t, zk);
    applyTall(this.pose, this.tallK, zk);
    this.vx = this.vz = this.vd = 0;
    this.started = true;
  }

  update(dt: number, t: FollowTarget): DirectorPose {
    if (!this.started) this.snap(t);
    const F = this.prof;
    const goal = followPose(t, this.zoomTo, this.aspect, this.far, F);
    const zk = followZoom(this.zoomTo, F);
    this.tallK = stepTallMul(this.tallK, followTallMul(goal, t, zk), dt);
    applyTall(goal, this.tallK, zk);
    const p = this.pose;
    p.ty = goal.ty;
    [p.tx, this.vx] = critSpring(p.tx, this.vx, goal.tx, F.omega, dt);
    [p.tz, this.vz] = critSpring(p.tz, this.vz, goal.tz, F.omega, dt);
    this.pullT = Math.max(0, this.pullT - dt);
    const pull = this.pullT > 0 ? Math.sin((this.pullT / F.pullSec) * Math.PI) * F.pullDist : 0;
    this.punchAmp *= Math.exp(-dt * F.punchDecay);
    let d: number;
    [d, this.vd] = critSpring(p.dist, this.vd, goal.dist + pull, F.omegaDist, dt);
    p.dist = d;
    // góc nghiêng và FOV theo bộ số / tỉ lệ khung (xoay máy, đổi chế độ ở Diễn Võ): trượt nhanh về đích, không nhảy
    const k = Math.min(1, dt * 6);
    p.pitch += (goal.pitch - p.pitch) * k;
    p.fov += (goal.fov - p.fov) * k;
    return { ...p, dist: Math.max(4, d - this.punchAmp) };
  }

  // ---- StageCam ----
  closeup(): boolean {
    return false;
  }
  wavePull(): void {
    this.pullT = this.prof.pullSec;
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
