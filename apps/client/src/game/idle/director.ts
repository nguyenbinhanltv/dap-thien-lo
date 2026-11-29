// Camera đạo diễn cho trận idle (P3 sân khấu). Hàm thuần, không THREE: nhận các điểm cần khung hình + cue, trả tư thế camera.
// Nguyên tắc chống chóng mặt: góc nhìn (hướng + độ nghiêng) KHÔNG đổi theo đòn đánh; chỉ tâm, khoảng cách và FOV trượt mượt
// với tốc độ trần; cận cảnh nghỉ ≥ 0,35 s vào/ra, không quá 1 lần mỗi 2,5 s, không lắc, không xoay quanh.
import type { Cue } from './replay';
import type { Pt } from './stageLayout';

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

export const DIRECTOR_DEFAULT: DirectorOpts = { yaw: Math.PI, pitch: 0.62, fov: 32, baseDist: 17, minDist: 11, maxDist: 24 };

/** Cận cảnh: giữ bao lâu (giây) và nghỉ tối thiểu giữa hai lần. */
export const CLOSEUP_HOLD = 1.5;
export const CLOSEUP_GAP = 2.5;
/** Tốc độ trần: tâm (m/s), khoảng cách (m/s), FOV (độ/s). */
export const RATE = { center: 14, dist: 9, fov: 14 };

export interface Subject extends Pt {
  /** Trọng số khi lấy trọng tâm (phe ta 2, địch 1, Ải Chủ 1,5). */
  w: number;
}

export type CloseupKind = 'boss' | 'ult' | 'bossDeath';

export class Director {
  pose: DirectorPose;
  private closeT = -1;
  private closeFor: Pt | null = null;
  private closeKind: CloseupKind | null = null;
  private lastClose = -99;
  private clock = 0;
  /** Ghi nhật ký cận cảnh để test. */
  readonly closeups: CloseupKind[] = [];

  constructor(
    private readonly opts: DirectorOpts = DIRECTOR_DEFAULT,
    start?: Pt,
  ) {
    this.pose = { tx: start?.x ?? 0, ty: 1.2, tz: start?.z ?? 0, dist: opts.baseDist, yaw: opts.yaw, pitch: opts.pitch, fov: opts.fov };
  }

  /** Đang cận cảnh? */
  get closing(): boolean {
    return this.closeT >= 0;
  }

  /** Xin cận cảnh vào `at`. Trả false nếu bị từ chối (đang cận cảnh hoặc vừa xong; Ải Chủ xuất hiện luôn được ưu tiên). */
  closeup(kind: CloseupKind, at: Pt): boolean {
    const urgent = kind === 'boss' || kind === 'bossDeath';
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

  /** Tiến `dt` giây thật (không theo tốc độ phát lại: camera luôn mượt như nhau). */
  update(dt: number, subjects: readonly Subject[]): DirectorPose {
    dt = Math.max(0, Math.min(dt, 0.1));
    this.clock += dt;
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
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z);
      maxZ = Math.max(maxZ, s.z);
    }
    const o = this.opts;
    let gx = this.pose.tx;
    let gz = this.pose.tz;
    let gd = o.baseDist;
    if (sw > 0) {
      gx = sx / sw;
      gz = sz / sw;
      const span = Math.max(maxX - minX, (maxZ - minZ) * 1.4);
      gd = Math.max(o.minDist, Math.min(o.maxDist, o.baseDist * 0.55 + span * 0.85));
    }
    const k = this.closeAmount();
    let tx = gx;
    let tz = gz;
    let dist = gd;
    let fov = o.fov;
    if (k > 0 && this.closeFor) {
      const mix = this.closeKind === 'ult' ? 0.7 : 0.85;
      tx = gx + (this.closeFor.x - gx) * mix * k;
      tz = gz + (this.closeFor.z - gz) * mix * k;
      dist = gd + (Math.max(o.minDist * 0.62, gd * 0.55) - gd) * k;
      fov = o.fov - 4 * k;
    }
    const p = this.pose;
    p.tx = approach(p.tx, tx, RATE.center * dt, 6 * dt);
    p.tz = approach(p.tz, tz, RATE.center * dt, 6 * dt);
    p.dist = approach(p.dist, dist, RATE.dist * dt, 3 * dt);
    p.fov = approach(p.fov, fov, RATE.fov * dt, 3 * dt);
    p.yaw = o.yaw;
    p.pitch = o.pitch;
    return p;
  }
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
