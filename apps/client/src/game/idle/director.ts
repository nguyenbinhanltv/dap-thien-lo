// Camera đạo diễn cho trận idle (P3 sân khấu). Hàm thuần, không THREE: nhận các điểm cần khung hình + cue, trả tư thế camera.
// Nguyên tắc chống chóng mặt: góc nhìn (hướng + độ nghiêng) KHÔNG đổi theo đòn đánh; chỉ tâm, khoảng cách và FOV trượt mượt
// với tốc độ trần; cận cảnh nghỉ ≥ 0,35 s vào/ra, không quá 1 lần mỗi 2,5 s, không lắc, không xoay quanh.
import type { Cue } from './replay';
import { FRAME_FULL, type StageFrame } from './stageFrame';
import type { Pt } from './stageLayout';
import { stepTallMul, tallLift, tallMul, type TallFoe } from '../camera/bossFrame';
import { tunables } from '../../base/tune';

export interface DirectorPose {
  /** Điểm nhìn (mét, thế giới). */
  tx: number;
  ty: number;
  tz: number;
  /** Khoảng cách camera tới điểm nhìn. */
  dist: number;
  /** Hướng camera nhìn (yaw, quy ước game) và độ nghiêng xuống (rad). */
  yaw: number;
  pitch: number;
  fov: number;
}

export interface DirectorOpts {
  /** Hướng nhìn mặc định: camera đứng phía nam (+z) nhìn về bắc (−z) = yaw π (nhìn về −z). */
  yaw: number;
  pitch: number;
  fov: number;
  baseDist: number;
  minDist: number;
  maxDist: number;
}

/**
 * Núm camera Phát lại (Diễn Võ Trường, mô-đun Trận, phòng camera DV2-6b): góc nghiêng / FOV / khoảng cách gốc + kẹp của khung đạo diễn
 * `DIRECTOR_DEFAULT`. Giá trị gốc = số của game; ngoài phòng tập và ở bản build là object hằng.
 */
export const CAM_REPLAY = tunables('cam.replay', {
  dist: { v: 20, min: 6, max: 60, step: 0.5, unit: 'm', label: 'dienvo.knob.camReplay.dist' },
  minDist: { v: 13.6, min: 2, max: 60, step: 0.1, unit: 'm', label: 'dienvo.knob.camReplay.minDist' },
  maxDist: { v: 27.2, min: 4, max: 80, step: 0.1, unit: 'm', label: 'dienvo.knob.camReplay.maxDist' },
  pitch: { v: 0.4, min: 0.1, max: 1.5, step: 0.01, unit: 'rad', label: 'dienvo.knob.camReplay.pitch' },
  fov: { v: 40, min: 20, max: 80, step: 1, unit: '°', label: 'dienvo.knob.camReplay.fov' },
});

/**
 * Khung của chế độ `director` (mặc định 01/12): nghiêng 0,40 rad (≈ 23°), FOV 40°. Tia mép trên khung còn chúc xuống ~3° nên đường chân trời KHÔNG vào khung, nhưng dải trên của khung
 * thấy được ngoài mép bắc sân: sương và ba lớp núi mực của phông `stage` (`STAGE_RIDGES` ở `render/style/thuymac/envPaper.ts`, số đo chọn theo khung này).
 * Khoảng cách co lại theo FOV (25 → 20 m) để nhân vật giữ nguyên cỡ trên màn so với khung cũ.
 */
export const DIRECTOR_DEFAULT: DirectorOpts = {
  yaw: Math.PI,
  // đọc sống từ núm `cam.replay` (getter; Director đọc `opts` mỗi khung): ngoài phòng tập là hằng 0,4 / 40 / 20 / 13,6 / 27,2
  get pitch(): number {
    return CAM_REPLAY.pitch;
  },
  get fov(): number {
    return CAM_REPLAY.fov;
  },
  get baseDist(): number {
    return CAM_REPLAY.dist;
  },
  get minDist(): number {
    return CAM_REPLAY.minDist;
  },
  get maxDist(): number {
    return CAM_REPLAY.maxDist;
  },
};
export const DIRECTOR_TOP: DirectorOpts = { yaw: Math.PI, pitch: 0.6, fov: 32, baseDist: 25, minDist: 17, maxDist: 34 };

/** Cận cảnh: giữ bao lâu (giây) và nghỉ tối thiểu giữa hai lần. */
export const CLOSEUP_HOLD = 1.5;
export const CLOSEUP_GAP = 2.5;
/** Tốc độ trần: tâm (m/s), khoảng cách (m/s), FOV (độ/s). */
/** Thời gian nhịp lùi xa khi sang đợt (s), độ lùi tối đa (m) và hệ số tắt nảy mỗi giây. */
export const PULL_SEC = 0.9;
export const PULL_DIST = 3.5;
export const PUNCH_DECAY = 14;
export const RATE = { center: 14, dist: 9, fov: 14 };
/**
 * Khung NGANG (tỉ lệ ≥ `WIDE.aspect`, không có trang UI phủ): bề ngang dư nhiều nên camera vào gần hơn (`close` × khoảng cách) cho nhân vật to lên,
 * và trận đặt thấp xuống `down` (NDC) để bảng tên không chạm dải HUD phía trên, phần giấy trống phía dưới bớt đi, dải núi xa phía trên rộng ra.
 */
export const WIDE = { aspect: 1.3, close: 0.86, down: 0.09 } as const;
/** Độ cao điểm nhìn của khung đạo diễn so với mặt sân (m). */
const TY = 1.2;
/** Tư thế tạm cho phép tính khung boss (không cấp phát mỗi khung). */
const _tallPose = { tx: 0, ty: TY, tz: 0, yaw: 0, pitch: 0, fov: 40 };

export interface Subject extends Pt {
  /** Trọng số khi lấy trọng tâm (phe ta 2, địch 1, Ải Chủ 1,5). */
  w: number;
  /** Bán kính thân (m): Ải Chủ to nên khung phải chừa chỗ, không thì thân che cả màn hình. */
  r?: number;
  /** Đỉnh model (m so với mặt đất) của Ải Chủ cao (khung boss, camera/bossFrame.ts `tallTopOf`); vắng / 0 = không tính. */
  top?: number;
}

export type CloseupKind = 'boss' | 'ult' | 'bossDeath';

export interface V3 {
  x: number;
  y: number;
  z: number;
}

/** Cut-in camera 3D của demo v4 (`triggerCutIn`): bay tới `mid` (nhìn `midTgt`) trong 45% đầu, rồi về khung bình thường trong 55% sau. */
export interface Cutin3d {
  mid: V3;
  midTgt: V3;
  dur: number;
  age: number;
}

/** Chế độ camera sân khấu idle: `overview` = cố định, bao quát đấu trường (mặc định); `director` = camera đạo diễn (follow, zoom đòn, cận cảnh). */
export type IdleCamMode = 'overview' | 'director';
export const IDLE_CAM_MODES: readonly IdleCamMode[] = ['overview', 'director'];
/** Góc của chế độ toàn cảnh: nhìn về bắc, chúc 1,30 rad (không đặt 90° vì hướng "lên" của camera suy biến), FOV 36°. */
export const OVERVIEW = { yaw: Math.PI, pitch: 1.3, fov: 36, margin: 0.06, minDist: 8, maxDist: 160, ty: 1.2 } as const;
/** Thời gian chuyển mượt giữa hai tư thế (đổi chế độ, đổi đấu trường, xoay màn hình). */
export const BLEND_SEC = 0.4;
/**
 * Zoom của người chơi: hệ số nhân khoảng cách camera (1 = khung mặc định, nhỏ hơn = gần). Mỗi nấc (lăn chuột/phím) nhân/chia `step`.
 * Toàn cảnh khi zoom gần: tâm nhìn trượt từ khung cố định về phía nhân vật của mình (hết `ZOOM.min` thì tâm = nhân vật) để không mất nhân vật khỏi khung.
 */
export const ZOOM = { min: 0.3, max: 1.3, step: 1.12, rate: 10 } as const;
/** Kẹp hệ số zoom vào [`ZOOM.min`, `ZOOM.max`]; giá trị hỏng về 1. */
export function clampZoom(z: number): number {
  return Number.isFinite(z) ? Math.max(ZOOM.min, Math.min(ZOOM.max, z)) : 1;
}

/**
 * Vùng chiến đấu của một đấu trường: tập điểm mặt sàn (chỗ phe ta đứng, cung quái, lối quái tiến vào), độ cao thân + nhãn `h` (m, Ải Chủ cao hơn)
 * và bán kính thân `pad` (m) để nhân vật đứng sát mép vẫn lọt khung.
 */
export interface ArenaBounds {
  pts: readonly { x: number; z: number }[];
  h: number;
  pad: number;
}
/** Phần màn hình bị HUD che (0..1 chiều cao): dải trên và dải dưới. */
export interface SafeArea {
  top: number;
  bottom: number;
  /** Dải ngang còn thấy (NDC) khi trang UI che giữa màn (desktop): mặc định ±`SAFE_X`. */
  xLo?: number;
  xHi?: number;
}
/** Hình chữ nhật mặt sàn (m): camera toàn cảnh dịch tâm để cửa sổ nhìn không vượt ra ngoài sàn (không lộ mép giấy) khi vẫn giữ trọn vùng chiến đấu. */
export interface FloorRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
/** Lề ngang của vùng an toàn (NDC). */
export const SAFE_X = 0.97;

/** Chiếu điểm thế giới lên NDC cho camera của `pose` (hàm thuần, cùng quy ước `cameraPosition`). */
export function projectNdc(pose: DirectorPose, aspect: number, x: number, y: number, z: number): { x: number; y: number } {
  const c = cameraPosition(pose);
  let fx = pose.tx - c.x;
  let fy = pose.ty - c.y;
  let fz = pose.tz - c.z;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  let rx = -fz; // right = F × Y
  let rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  const ux = -rz * fy; // up = R × F
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const vx = x - c.x;
  const vy = y - c.y;
  const vz = z - c.z;
  const k = 1 / Math.max(vx * fx + vy * fy + vz * fz, 0.05);
  const tanH = Math.tan((pose.fov * Math.PI) / 360);
  return { x: ((vx * rx + vz * rz) * k) / (tanH * aspect), y: ((vx * ux + vy * uy + vz * uz) * k) / tanH };
}

/** Tâm hộp bao mặt sàn của vùng chiến đấu. */
export function boundsCenter(b: ArenaBounds): { x: number; z: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const p of b.pts) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
}

/** Các điểm (x, y, z) cần lọt khung: mỗi điểm vùng chiến đấu nở `margin` quanh tâm hộp bao, cộng bán kính thân (4 góc) ở chân và ở đầu. */
export function boundsPoints(b: ArenaBounds, margin: number = OVERVIEW.margin): { x: number; y: number; z: number }[] {
  const c = boundsCenter(b);
  const out: { x: number; y: number; z: number }[] = [];
  for (const p of b.pts) {
    const x = c.x + (p.x - c.x) * (1 + margin);
    const z = c.z + (p.z - c.z) * (1 + margin);
    for (const dx of [-b.pad, b.pad]) for (const dz of [-b.pad, b.pad]) for (const y of [0, b.h]) out.push({ x: x + dx, y, z: z + dz });
  }
  return out;
}

/**
 * Tư thế camera CỐ ĐỊNH sao cho toàn bộ hình chiếu của đấu trường `b` (+ lề 6%) nằm trong VÙNG AN TOÀN: màn hình trừ dải HUD trên/dưới (`safe`, 0..1 chiều cao)
 * và lề ngang `SAFE_X`. Tâm nhìn là tâm vùng chiến đấu dời sao cho hộp bao nằm giữa vùng an toàn; khoảng cách là nhỏ nhất thỏa (khổ dọc tự fit theo bề ngang).
 * Hàm thuần: cùng đầu vào cho cùng tư thế (không phụ thuộc vị trí quái từng khung).
 */
export function fitOverview(b: ArenaBounds, aspect: number, safe: SafeArea, floor?: FloorRect): DirectorPose {
  const o = OVERVIEW;
  const lo = -1 + 2 * Math.max(0, safe.bottom);
  const hi = 1 - 2 * Math.max(0, safe.top);
  const xLo = safe.xLo ?? -SAFE_X;
  const xHi = safe.xHi ?? SAFE_X;
  const pts = boundsPoints(b);
  const ctr = boundsCenter(b);
  const tanH = Math.tan((o.fov * Math.PI) / 360);
  const sinP = Math.sin(o.pitch);
  const fhx = Math.sin(o.yaw);
  const fhz = Math.cos(o.yaw);
  const rhx = -Math.cos(o.yaw);
  const rhz = Math.sin(o.yaw);
  const trial = (d: number): { ok: boolean; tx: number; tz: number } => {
    let tx = ctr.x;
    let tz = ctr.z;
    let ok = false;
    for (let pass = 0; pass < 5; pass++) {
      const pose: DirectorPose = { tx, ty: o.ty, tz, dist: d, yaw: o.yaw, pitch: o.pitch, fov: o.fov };
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      for (const p of pts) {
        const q = projectNdc(pose, aspect, p.x, p.y, p.z);
        x0 = Math.min(x0, q.x);
        x1 = Math.max(x1, q.x);
        y0 = Math.min(y0, q.y);
        y1 = Math.max(y1, q.y);
      }
      ok = x0 >= xLo - 1e-4 && x1 <= xHi + 1e-4 && y0 >= lo - 1e-4 && y1 <= hi + 1e-4;
      if (pass === 4) break;
      // đưa tâm hộp bao về giữa vùng an toàn: nội dung cần lên (dy > 0) thì tâm nhìn lùi về phía camera
      const my = (((lo + hi) / 2 - (y0 + y1) / 2) * tanH * d) / sinP;
      const mx = ((x0 + x1) / 2 - (xLo + xHi) / 2) * tanH * aspect * d;
      tx += -fhx * my + rhx * mx;
      tz += -fhz * my + rhz * mx;
    }
    return { ok, tx, tz };
  };
  let dlo: number = o.minDist;
  let dhi: number = o.maxDist;
  if (trial(dlo).ok) dhi = dlo;
  else {
    for (let i = 0; i < 28; i++) {
      const mid = (dlo + dhi) / 2;
      if (trial(mid).ok) dhi = mid;
      else dlo = mid;
    }
  }
  const t = trial(dhi);
  let { tx, tz } = t;
  if (floor) {
    // dịch tâm để cửa sổ nhìn (ước lượng trên mặt sàn) nằm trong sàn; chỉ nhận nếu vùng chiến đấu vẫn lọt vùng an toàn
    const halfW = tanH * aspect * dhi;
    const halfZ = (tanH * dhi) / sinP;
    const lim = (v: number, lo: number, hi: number, half: number): number => (hi - lo > 2 * half ? Math.min(hi - half, Math.max(lo + half, v)) : (lo + hi) / 2);
    const nx = lim(tx, floor.x0, floor.x1, halfW);
    const nz = lim(tz, floor.z0, floor.z1, halfZ);
    const fits = (x: number, z: number): boolean => {
      const pose: DirectorPose = { tx: x, ty: o.ty, tz: z, dist: dhi, yaw: o.yaw, pitch: o.pitch, fov: o.fov };
      return pts.every((p) => {
        const q = projectNdc(pose, aspect, p.x, p.y, p.z);
        return q.x >= xLo - 1e-4 && q.x <= xHi + 1e-4 && q.y >= lo - 1e-4 && q.y <= hi + 1e-4;
      });
    };
    // thử dịch cả hai trục, rồi từng trục, rồi bước nhỏ dần về tâm cũ
    for (const k of [1, 0.75, 0.5, 0.25]) {
      const cx = tx + (nx - tx) * k;
      const cz = tz + (nz - tz) * k;
      if (fits(cx, cz)) {
        tx = cx;
        tz = cz;
        break;
      }
    }
  }
  return { tx, ty: o.ty, tz, dist: dhi, yaw: o.yaw, pitch: o.pitch, fov: o.fov };
}

const mixPose = (a: DirectorPose, b: DirectorPose, u: number): DirectorPose => {
  const m = (x: number, y: number) => x + (y - x) * u;
  return { tx: m(a.tx, b.tx), ty: m(a.ty, b.ty), tz: m(a.tz, b.tz), dist: m(a.dist, b.dist), yaw: m(a.yaw, b.yaw), pitch: m(a.pitch, b.pitch), fov: m(a.fov, b.fov) };
};
const samePose = (a: DirectorPose, b: DirectorPose): boolean =>
  Math.abs(a.tx - b.tx) + Math.abs(a.tz - b.tz) + Math.abs(a.dist - b.dist) + Math.abs(a.fov - b.fov) + Math.abs(a.pitch - b.pitch) < 1e-4;

const easeOut = (x: number): number => 1 - (1 - x) ** 3;

export class Director {
  /** Tư thế hiển thị (đã gồm nảy/lùi); `base` là tư thế đã làm mượt. */
  pose: DirectorPose;
  private base: DirectorPose;
  private closeT = -1;
  private closeFor: Pt | null = null;
  private closeKind: CloseupKind | null = null;
  private lastClose = -99;
  private clock = 0;
  /** Nhịp nảy theo đòn (0..1, tắt dần) và nhịp lùi xa khi sang đợt mới (giây còn lại). */
  private punchK = 0;
  private punchAmp = 0;
  private pullT = 0;
  /** Khung mong muốn (trang UI phủ lên), tỉ lệ khung hình, và mức đã làm mượt (0..1 cho dãn hai bên, NDC cho dịch lên). */
  private frame: StageFrame = FRAME_FULL;
  private aspect = 16 / 9;
  private sideK = 0;
  private cxCur = 0;
  private halfCur = 0;
  private upCur = 0;
  private wideK = 0;
  /** Cut-in 3D đang chạy (chiếm camera tạm thời, trả lại mượt về khung đạo diễn). */
  private cut: Cutin3d | null = null;
  /** Chế độ camera và tư thế cố định của chế độ `overview` (tính ở ngoài bằng `fitOverview`). */
  private mode: IdleCamMode = 'director';
  private ov: DirectorPose | null = null;
  /** Chuyển mượt (`BLEND_SEC`) từ tư thế cũ sang tư thế mới khi đổi chế độ/đấu trường/kích thước. */
  private blend: { from: DirectorPose; t: number } | null = null;
  /** Zoom người chơi: đích và mức đang hiển thị (trượt mượt tới đích). */
  private zoomTo = 1;
  private zoomCur = 1;
  /** Điểm zoom gần hướng tới ở Toàn cảnh (nhân vật của mình); null = giữ tâm khung cố định. */
  private focus: Pt | null = null;
  /** `focus` đã làm mượt (nhân vật đổi chỗ đầu trận không làm camera giật). */
  private focusCur: Pt | null = null;
  /** Ghi nhật ký cận cảnh để test. */
  readonly closeups: CloseupKind[] = [];
  /** Khung boss: hệ số lùi đang hiển thị (1 = không có Ải Chủ cao) + mảng quái cao tái dùng. */
  private tallK = 1;
  private readonly tallBuf: TallFoe[] = [];

  constructor(
    private readonly opts: DirectorOpts = DIRECTOR_DEFAULT,
    start?: Pt,
  ) {
    this.base = { tx: start?.x ?? 0, ty: TY, tz: start?.z ?? 0, dist: opts.baseDist, yaw: opts.yaw, pitch: opts.pitch, fov: opts.fov };
    this.pose = { ...this.base };
  }

  /** Đặt khung theo trang UI phủ (xem `frameFor`) và tỉ lệ khung hình `w/h`. Chuyển khung trượt mượt, không giật. */
  setFrame(frame: StageFrame, aspect: number): void {
    this.frame = frame;
    if (aspect > 0.2 && aspect < 10) this.aspect = aspect;
  }

  get camMode(): IdleCamMode {
    return this.mode;
  }

  /** Đổi chế độ camera; chuyển mượt 0,4 s từ tư thế đang hiển thị. Vào `overview` thì bỏ cận cảnh/nảy/lùi đang chạy (cut-in 3D vẫn chạy nốt). */
  setMode(m: IdleCamMode): void {
    if (m === this.mode) return;
    this.blend = { from: { ...this.pose }, t: 0 };
    this.mode = m;
    if (m === 'overview') {
      this.closeT = -1;
      this.closeFor = null;
      this.closeKind = null;
      this.punchK = 0;
      this.pullT = 0;
    }
  }

  /** Đặt tư thế cố định của `overview` (lần đầu: đặt thẳng; sau đó đổi đáng kể thì chuyển mượt 0,4 s). */
  setOverview(p: DirectorPose): void {
    if (!this.ov) {
      this.ov = { ...p };
      if (this.mode === 'overview') Object.assign(this.pose, p);
      return;
    }
    if (samePose(this.ov, p)) return;
    if (this.mode === 'overview') this.blend = { from: { ...this.pose }, t: 0 };
    this.ov = { ...p };
  }

  /** Đặt zoom (kẹp vào `ZOOM`); `instant` = nhảy thẳng, không trượt (nạp cài đặt lúc mở sân khấu). */
  setZoom(z: number, instant = false): void {
    this.zoomTo = clampZoom(z);
    if (instant) this.zoomCur = this.zoomTo;
  }

  /** Zoom đích hiện tại. */
  get zoom(): number {
    return this.zoomTo;
  }

  /** Điểm zoom gần hướng tới ở Toàn cảnh (gọi mỗi khung với vị trí nhân vật của mình; null khi không có). */
  setFocus(p: Pt | null): void {
    this.focus = p ? { x: p.x, z: p.z } : null;
    if (!this.focus) this.focusCur = null;
    else if (!this.focusCur) this.focusCur = { ...this.focus };
  }

  /** Đang ở tư thế cố định (overview, zoom 1, đã dừng trượt) và không cut-in/chuyển: camera đứng yên tuyệt đối. */
  get still(): boolean {
    return this.mode === 'overview' && !this.cut && !this.blend && this.zoomCur === 1 && this.zoomTo === 1;
  }

  /** Đang ở chế độ toàn cảnh? (không rung, không zoom theo đòn.) */
  get fixed(): boolean {
    return this.mode === 'overview';
  }

  /** Đang cận cảnh? */
  get closing(): boolean {
    return this.closeT >= 0 || this.cut !== null;
  }

  /** Đang cut-in 3D? */
  get cutting(): boolean {
    return this.cut !== null;
  }

  /**
   * Cut-in camera 3D (demo v4): chiếm camera trong `dur` giây rồi trả lại mượt. Từ chối (false) khi đang cut-in; cận cảnh `ult` đang chạy bị thay thế.
   * Chỉ đổi ĐIỂM nhìn/góc/khoảng cách của tư thế hiển thị; khung toàn cảnh (`base`) vẫn chạy ngầm nên khi trả lại không giật.
   */
  cutin3d(mid: V3, midTgt: V3, dur: number): boolean {
    if (this.cut) return false;
    this.cut = { mid: { ...mid }, midTgt: { ...midTgt }, dur, age: 0 };
    this.closeT = -1;
    this.closeFor = null;
    this.closeKind = null;
    return true;
  }

  /** Xin cận cảnh vào `at`. Trả false nếu bị từ chối (đang cận cảnh hoặc vừa xong; Ải Chủ xuất hiện luôn được ưu tiên). */
  closeup(kind: CloseupKind, at: Pt): boolean {
    if (this.mode === 'overview') return false;
    const urgent = kind === 'boss' || kind === 'bossDeath';
    if (this.cut && !urgent) return false;
    if (this.closeT >= 0 && !urgent) return false;
    if (!urgent && this.clock - this.lastClose < CLOSEUP_GAP) return false;
    this.closeT = 0;
    this.closeFor = { x: at.x, z: at.z };
    this.closeKind = kind;
    this.lastClose = this.clock;
    this.closeups.push(kind);
    return true;
  }

  /** Cue → cận cảnh (cho engine gọi). `pos` tra vị trí thực thể. */
  onCue(c: Cue, pos: (idx: number) => Pt | undefined, ultIds?: ReadonlySet<string>): void {
    if (c.k === 'spawn') {
      const p = pos(c.idx);
      // chỉ Ải Chủ có `boss` ở engine; engine gọi `closeup('boss')` trực tiếp khi biết. Ở đây không đoán.
      void p;
    } else if (c.k === 'cast' && ultIds?.has(c.skill)) {
      const p = pos(c.idx);
      if (p) this.closeup('ult', p);
    } else if (c.k === 'death' && c.boss) {
      const p = pos(c.idx);
      if (p) this.closeup('bossDeath', p);
    }
  }

  /**
   * Nảy nhẹ khi đòn trúng: kéo vào `amp` mét và hẹp FOV theo cùng tỉ lệ, tắt dần trong ~0,25 s. KHÔNG xoay/lắc (giữ góc nhìn cố định).
   * Đòn bậc nặng gọi lớn hơn; nhiều đòn liên tiếp lấy mức lớn nhất, không cộng dồn.
   */
  punch(amp: number): void {
    if (this.mode === 'overview') return;
    if (amp >= this.punchAmp * this.punchK) {
      this.punchAmp = amp;
      this.punchK = 1;
    }
  }

  /** Sang đợt mới: lùi camera ra rồi về (chuyển cảnh giữa đợt), ~0,9 s. */
  wavePull(): void {
    if (this.mode === 'overview') return;
    this.pullT = PULL_SEC;
  }

  /** Cường độ cận cảnh 0..1 (nâng vào, giữ, hạ ra) cho thời điểm `closeT`. */
  closeAmount(): number {
    if (this.closeT < 0) return 0;
    const hold = this.closeKind === 'boss' ? CLOSEUP_HOLD * 1.4 : CLOSEUP_HOLD;
    const ease = 0.35;
    const t = this.closeT;
    const k = t < ease ? t / ease : t < ease + hold ? 1 : 1 - (t - ease - hold) / ease;
    const c = Math.max(0, Math.min(1, k));
    return c * c * (3 - 2 * c);
  }

  private applyCut(dt: number): void {
    const c = this.cut!;
    c.age += dt;
    const p = Math.min(1, c.age / c.dur);
    const nowCam = cameraPosition(this.pose);
    const nowTgt = { x: this.pose.tx, y: this.pose.ty, z: this.pose.tz };
    // overview: bay vào lâu hơn, trả về tư thế cố định trong ≤ 0,4 s; director: 45% / 55% như cũ
    const split = this.mode === 'overview' ? Math.max(0.45, 1 - BLEND_SEC / Math.max(c.dur, 0.01)) : 0.45;
    const u = p < split ? easeOut(p / split) : 1 - easeOut((p - split) / (1 - split));
    const lerp = (a: V3, b: V3): V3 => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
    Object.assign(this.pose, poseFromCamera(lerp(nowCam, c.mid), lerp(nowTgt, c.midTgt), this.pose));
    if (p >= 1) this.cut = null;
  }

  /** Tiến `dt` giây thật (không theo tốc độ phát lại: camera luôn mượt như nhau). */
  update(dt: number, subjects: readonly Subject[]): DirectorPose {
    dt = Math.max(0, Math.min(dt, 0.1));
    this.clock += dt;
    const zd = this.zoomTo - this.zoomCur;
    this.zoomCur = Math.abs(zd) < 1e-3 ? this.zoomTo : this.zoomCur + zd * (1 - Math.exp(-dt * ZOOM.rate));
    if (this.focus && this.focusCur) {
      const f = 1 - Math.exp(-dt * 6);
      this.focusCur.x += (this.focus.x - this.focusCur.x) * f;
      this.focusCur.z += (this.focus.z - this.focusCur.z) * f;
    }
    if (this.mode === 'overview' && this.ov) {
      // cố định: không phụ thuộc quái/nhân vật; chỉ có zoom người chơi, chuyển mượt và cut-in 3D
      Object.assign(this.pose, this.ov);
      this.applyZoom(this.pose);
      this.applyBlend(dt);
      if (this.cut) this.applyCut(dt);
      return this.pose;
    }
    if (this.closeT >= 0) {
      this.closeT += dt;
      const hold = this.closeKind === 'boss' ? CLOSEUP_HOLD * 1.4 : CLOSEUP_HOLD;
      if (this.closeT > 0.7 + hold) {
        this.closeT = -1;
        this.closeFor = null;
        this.closeKind = null;
      }
    }
    // khung toàn cảnh: trọng tâm có trọng số + dãn theo độ rộng bounding box
    let sx = 0;
    let sz = 0;
    let sw = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of subjects) {
      sx += s.x * s.w;
      sz += s.z * s.w;
      sw += s.w;
      const r = s.r ?? 0;
      minX = Math.min(minX, s.x - r);
      maxX = Math.max(maxX, s.x + r);
      minZ = Math.min(minZ, s.z - r);
      maxZ = Math.max(maxZ, s.z + r);
    }
    const o = this.opts;
    let gx = this.base.tx;
    let gz = this.base.tz;
    let gd = o.baseDist;
    if (sw > 0) {
      gx = sx / sw;
      gz = sz / sw;
      const span = Math.max(maxX - minX, (maxZ - minZ) * 1.4);
      gd = Math.max(o.minDist, Math.min(o.maxDist, o.baseDist * 0.6 + span * 0.9));
    }
    // Khung có trang UI phủ: làm mượt (≈ 0,25 s, đồng hồ thực) rồi dãn/dịch khung toàn cảnh.
    const ease = 1 - Math.exp(-dt * 12);
    const on = this.frame.half > 0;
    // Khung ngang toàn cảnh: vào gần và đặt trận thấp xuống (trượt mượt cùng nhịp với khung trang).
    const wide = !on && this.frame.up === 0 && this.aspect >= WIDE.aspect ? 1 : 0;
    this.wideK += (wide - this.wideK) * ease;
    gd *= 1 + (WIDE.close - 1) * this.wideK;
    this.sideK += ((on ? 1 : 0) - this.sideK) * ease;
    if (on) {
      this.cxCur += (this.frame.cx - this.cxCur) * ease;
      this.halfCur += (this.frame.half - this.halfCur) * ease;
    }
    this.upCur += (this.frame.up - this.upCur) * ease;
    const tanH = Math.tan((o.fov * Math.PI) / 360);
    const rx = -Math.cos(o.yaw);
    const rz = Math.sin(o.yaw);
    if (sw > 0 && this.sideK > 0.001 && this.halfCur > 0.01) {
      // Khung trận lấp vùng [cx − half, cx + half] (NDC ngang): phe ta ở mép trái, địch ở mép phải.
      let lo = Infinity;
      let hi = -Infinity;
      for (const s of subjects) {
        const l = s.x * rx + s.z * rz;
        lo = Math.min(lo, l - (s.r ?? 0));
        hi = Math.max(hi, l + (s.r ?? 0));
      }
      const fit = Math.max(o.minDist, Math.min(o.maxDist * 1.2, (hi - lo) / 2 / (this.halfCur * tanH * this.aspect)));
      gd += (fit - gd) * this.sideK;
      const halfW = tanH * gd * this.aspect;
      const shift = ((hi + lo) / 2 - this.cxCur * halfW - (gx * rx + gz * rz)) * this.sideK;
      gx += shift * rx;
      gz += shift * rz;
    }
    const up = this.upCur - WIDE.down * this.wideK;
    if (Math.abs(up) > 0.001) {
      // Trận nằm ở phần trên (up > 0): tâm nhìn lùi về phía gần camera (đối tượng hiện lên trên giữa màn); up < 0 thì ngược lại.
      const shift = (up * tanH * gd) / Math.sin(o.pitch);
      gx -= Math.sin(o.yaw) * shift;
      gz -= Math.cos(o.yaw) * shift;
    }
    // Khung boss (camera/bossFrame.ts): Ải Chủ cao thì lùi xa + nâng tâm nhìn đủ để đỉnh đầu nằm dưới mép trên (giải theo góc nghiêng 0,4 rad của khung này)
    let nt = 0;
    for (const s of subjects) {
      if (!(s.top && s.top > 0)) continue;
      const f = this.tallBuf[nt] ?? (this.tallBuf[nt] = { x: 0, z: 0, top: 0 });
      f.x = s.x;
      f.z = s.z;
      f.top = s.top;
      nt++;
    }
    const d0 = gd;
    const tp = _tallPose;
    tp.tx = gx;
    tp.tz = gz;
    tp.yaw = o.yaw;
    tp.pitch = o.pitch;
    tp.fov = o.fov;
    this.tallK = stepTallMul(this.tallK, tallMul(_tallPose, this.tallBuf, d0, nt), dt);
    gd *= this.tallK;
    const k = this.closeAmount();
    let tx = gx;
    let tz = gz;
    let dist = gd;
    let fov = o.fov;
    if (k > 0 && this.closeFor) {
      const bossy = this.closeKind !== 'ult';
      // Ải Chủ to: cận cảnh chỉ kéo vào vừa phải (thân che màn hình nếu vào sát), nghiêng tâm về phía nó
      const mix = bossy ? 0.55 : 0.7;
      tx = gx + (this.closeFor.x - gx) * mix * k;
      tz = gz + (this.closeFor.z - gz) * mix * k;
      dist = gd + (Math.max(o.minDist * 0.7, gd * (bossy ? 0.82 : 0.55)) - gd) * k;
      fov = o.fov - (bossy ? 2 : 4) * k;
    }
    let pull = 0;
    if (this.pullT > 0) {
      this.pullT = Math.max(0, this.pullT - dt);
      const u = 1 - this.pullT / PULL_SEC;
      pull = Math.sin(Math.PI * u) ** 2 * PULL_DIST;
    }
    const punch = this.punchAmp * this.punchK;
    this.punchK = Math.max(0, this.punchK - dt * PUNCH_DECAY * 0.3) * Math.exp(-dt * PUNCH_DECAY * 0.7);
    const p = this.base;
    p.tx = approach(p.tx, tx, RATE.center * dt, 6 * dt);
    p.tz = approach(p.tz, tz, RATE.center * dt, 6 * dt);
    p.dist = approach(p.dist, dist, RATE.dist * dt, 3 * dt);
    p.fov = approach(p.fov, fov, RATE.fov * dt, 3 * dt);
    p.yaw = o.yaw;
    p.pitch = o.pitch;
    p.ty = TY + tallLift(this.tallK, d0);
    // nhịp nảy/lùi cộng thẳng vào tư thế hiển thị (không qua làm mượt: phải gắt mới thấy)
    Object.assign(this.pose, p);
    this.pose.dist = p.dist + pull - punch;
    this.pose.fov = p.fov - punch * 0.5;
    this.pose.dist *= this.zoomCur;
    this.applyBlend(dt);
    if (this.cut) this.applyCut(dt);
    return this.pose;
  }

  /** Zoom Toàn cảnh: nhân khoảng cách, zoom gần thì kéo tâm nhìn về phía `focus` (tỉ lệ theo mức gần, tới `ZOOM.min` thì tâm = `focus`). */
  private applyZoom(p: DirectorPose): void {
    const z = this.zoomCur;
    p.dist *= z;
    const f = this.focusCur;
    if (z < 1 && f) {
      const k = Math.min(1, (1 - z) / (1 - ZOOM.min));
      p.tx += (f.x - p.tx) * k;
      p.tz += (f.z - p.tz) * k;
    }
  }

  private applyBlend(dt: number): void {
    const b = this.blend;
    if (!b) return;
    b.t += dt;
    const x = Math.min(1, b.t / BLEND_SEC);
    Object.assign(this.pose, mixPose(b.from, { ...this.pose }, x * x * (3 - 2 * x)));
    if (b.t >= BLEND_SEC) this.blend = null;
  }
}

/** Camera + điểm nhìn → trường tư thế (nghịch đảo của `cameraPosition`). */
export function poseFromCamera(cam: V3, tgt: V3, base: DirectorPose): DirectorPose {
  const dx = tgt.x - cam.x;
  const dy = tgt.y - cam.y;
  const dz = tgt.z - cam.z;
  const dist = Math.max(0.5, Math.hypot(dx, dy, dz));
  return { ...base, tx: tgt.x, ty: tgt.y, tz: tgt.z, dist, yaw: Math.atan2(dx, dz), pitch: Math.asin(Math.max(-1, Math.min(1, -dy / dist))) };
}

/** Tiến về `to` theo hàm mũ (hệ số `soft` mỗi khung) nhưng không quá `maxStep`. */
function approach(cur: number, to: number, maxStep: number, soft: number): number {
  const d = to - cur;
  const step = Math.abs(d) * Math.min(1, soft);
  return cur + Math.sign(d) * Math.min(Math.abs(d), maxStep, Math.max(step, 0));
}

/** Vị trí camera từ điểm nhìn + hướng/nghiêng/khoảng cách. Camera nằm SAU điểm nhìn theo hướng nhìn. */
export function cameraPosition(p: DirectorPose): { x: number; y: number; z: number } {
  const h = Math.cos(p.pitch) * p.dist;
  return { x: p.tx - Math.sin(p.yaw) * h, y: p.ty + Math.sin(p.pitch) * p.dist, z: p.tz - Math.cos(p.yaw) * h };
}
