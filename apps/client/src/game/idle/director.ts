// Camera đạo diễn cho trận idle (P3 sân khấu). Hàm thuần, không THREE: nhận các điểm cần khung hình + cue, trả tư thế camera.
// Nguyên tắc chống chóng mặt: góc nhìn (hướng + độ nghiêng) KHÔNG đổi theo đòn đánh; chỉ tâm, khoảng cách và FOV trượt mượt
// với tốc độ trần; cận cảnh nghỉ ≥ 0,35 s vào/ra, không quá 1 lần mỗi 2,5 s, không lắc, không xoay quanh.
import type { Cue } from './replay';
import { FRAME_FULL, type StageFrame } from './stageFrame';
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

/**
 * Khung mặc định (02/12): TOP-DOWN. Nhìn xuống 1,30 rad (≈ 74°), FOV 36°: gần như thẳng từ trên xuống nên cả sân + quái + Ải Chủ nằm trọn mặt sàn,
 * khoảng cách do `fitSafe` chọn (gần nhất `minDist` 11 m cho nhân vật to, xa nhất `maxDist`; khổ dọc tới 1,3 ×) sao cho mọi chiến binh nằm trong VÙNG AN TOÀN (`SAFE`),
 * không thấy chân trời (phông núi/sương `stage` gần như ẩn; xem `STAGE_RIDGES`). Không dùng đúng 90° vì hướng "lên" của camera bị suy biến và vạch/nhãn xoay lung tung.
 * Camera vẫn đứng phía nam nhìn về bắc (yaw π) nên "lên màn hình" = bắc, trái/phải của phe ta/địch giữ nguyên so với khung cũ.
 */
export const DIRECTOR_TOPDOWN: DirectorOpts = { yaw: Math.PI, pitch: 1.3, fov: 36, baseDist: 14.5, minDist: 11, maxDist: 34 };
export const DIRECTOR_DEFAULT: DirectorOpts = DIRECTOR_TOPDOWN;
/** Khung nghiêng 0,40 rad, FOV 40°, cách 20 m (mặc định 01/12 → 02/12, `?cam=old`): thấy dải xa của phông núi mực. Giữ để so ảnh. */
export const DIRECTOR_OLD: DirectorOpts = { yaw: Math.PI, pitch: 0.4, fov: 40, baseDist: 20, minDist: 13.6, maxDist: 27.2 };
/** Khung cũ nhất (`?idlecam=top`): nhìn chúc 0,6 rad, FOV 32°, cả khung là mặt sàn. Giữ để so ảnh. */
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

export interface Subject extends Pt {
  /** Trọng số khi lấy trọng tâm (phe ta 2, địch 1, Ải Chủ 1,5). */
  w: number;
  /** Bán kính thân (m): Ải Chủ to nên khung phải chừa chỗ, không thì thân che cả màn hình. */
  r?: number;
  /** Không bao giờ bị bỏ khỏi khung khi chật (nhân vật của mình, Ải Chủ). */
  keep?: boolean;
}

/** Vùng an toàn (NDC): lề ngang và dải dọc tránh HUD trên/dưới. Khổ dọc có dải HUD dưới cao hơn (nút + thanh + tab). */
export const SAFE = {
  // `hiC`: mép trên trong cột giữa |x| < `cx`, nơi HUD trận `.hh` (ribbon + thanh đợt + hai thanh máu + hàng nút, 64 → ~270 px) chiếm; ngoài cột đó dùng `hi`.
  wide: { x: 0.88, lo: -0.5, hi: 0.76, hiC: 0.22, cx: 0.45 },
  // Khổ dọc: HUD rộng hết màn nên một mép trên cho mọi x.
  tall: { x: 0.78, lo: -0.45, hi: 0.25, hiC: 0.25, cx: 2 },
} as const;
/** Mép trên cho phép tại hoành độ NDC `x`. */
export function safeTop(band: (typeof SAFE)['wide'] | (typeof SAFE)['tall'], x: number): number {
  return Math.abs(x) < band.cx ? band.hiC : band.hi;
}
/** Thân nhân vật dùng để dựng khung: bán kính (m) và độ cao đầu + nhãn (m). */
/** Khoảng cách tối đa của khung ngang (m): xa hơn thì nhân vật nhỏ quá, bỏ bớt quái xa khỏi khung thay vì lùi tiếp. */
const WIDE_CAP = 26;
const BODY_R = 0.6;
const BODY_H = 3;
const BOSS_H = 4.5;

export interface NdcPoint {
  x: number;
  y: number;
}

/** Chiếu điểm thế giới (x,y,z) lên NDC cho camera của `pose` (hàm thuần, cùng quy ước `cameraPosition`). */
export function projectNdc(pose: DirectorPose, aspect: number, x: number, y: number, z: number): NdcPoint {
  const c = cameraPosition(pose);
  let fx = pose.tx - c.x;
  let fy = pose.ty - c.y;
  let fz = pose.tz - c.z;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  // right = F × Y
  let rx = -fz;
  let rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  // up = R × F
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const vx = x - c.x;
  const vy = y - c.y;
  const vz = z - c.z;
  const zc = vx * fx + vy * fy + vz * fz;
  const tanH = Math.tan((pose.fov * Math.PI) / 360);
  const k = 1 / Math.max(zc, 0.05);
  return { x: (vx * rx + vz * rz) * k / (tanH * aspect), y: (vx * ux + vy * uy + vz * uz) * k / tanH };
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
  /** Ghi nhật ký cận cảnh để test. */
  readonly closeups: CloseupKind[] = [];

  constructor(
    private readonly opts: DirectorOpts = DIRECTOR_DEFAULT,
    start?: Pt,
  ) {
    this.base = { tx: start?.x ?? 0, ty: 1.2, tz: start?.z ?? 0, dist: opts.baseDist, yaw: opts.yaw, pitch: opts.pitch, fov: opts.fov };
    this.pose = { ...this.base };
  }

  /** Đặt khung theo trang UI phủ (xem `frameFor`) và tỉ lệ khung hình `w/h`. Chuyển khung trượt mượt, không giật. */
  setFrame(frame: StageFrame, aspect: number): void {
    this.frame = frame;
    if (aspect > 0.2 && aspect < 10) this.aspect = aspect;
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
    if (amp >= this.punchAmp * this.punchK) {
      this.punchAmp = amp;
      this.punchK = 1;
    }
  }

  /** Sang đợt mới: lùi camera ra rồi về (chuyển cảnh giữa đợt), ~0,9 s. */
  wavePull(): void {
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
    const u = p < 0.45 ? easeOut(p / 0.45) : 1 - easeOut((p - 0.45) / 0.55);
    const lerp = (a: V3, b: V3): V3 => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
    Object.assign(this.pose, poseFromCamera(lerp(nowCam, c.mid), lerp(nowTgt, c.midTgt), this.pose));
    if (p >= 1) this.cut = null;
  }

  /**
   * Khung toàn cảnh (không có trang UI phủ): chọn khoảng cách GẦN NHẤT (≥ `minDist`) và tâm nhìn sao cho mọi chiến binh (chân → đầu + nhãn) nằm trong
   * vùng an toàn `SAFE` (trừ dải HUD trên/dưới). Chật quá (khổ dọc) thì bỏ dần chiến binh xa nhân vật của mình nhất (trừ `keep`) cho tới khi vừa ở khoảng cách tối đa.
   */
  private fitSafe(subjects: readonly Subject[], cx: number, cz: number): { tx: number; tz: number; dist: number } {
    const o = this.opts;
    const band = this.aspect < 1 ? SAFE.tall : SAFE.wide;
    const cap = this.aspect < 1 ? o.maxDist * 1.3 : WIDE_CAP;
    // ưu tiên: mình + Ải Chủ, rồi quái GẦN NHÂN VẬT CỦA MÌNH nhất (mục tiêu hiện tại); quái xa nhất bị bỏ trước
    const hero = subjects.find((s) => s.keep && !s.r) ?? subjects.find((s) => s.keep);
    const ax = hero?.x ?? cx;
    const az = hero?.z ?? cz;
    const order = subjects.map((s, i) => ({ s, i, d: Math.hypot(s.x - ax, s.z - az) })).sort((p, q) => Number(!!q.s.keep) - Number(!!p.s.keep) || p.d - q.d);
    const tanH = Math.tan((o.fov * Math.PI) / 360);
    const sinP = Math.sin(o.pitch);
    const fhx = Math.sin(o.yaw);
    const fhz = Math.cos(o.yaw);
    const rhx = -Math.cos(o.yaw);
    const rhz = Math.sin(o.yaw);
    const cy = (band.lo + band.hiC) / 2; // tâm dải cột giữa (nơi HUD trận chiếm trên cao): nội dung dồn về phía dưới
    const trial = (list: readonly Subject[], d: number): { ok: boolean; tx: number; tz: number } => {
      let tx = cx;
      let tz = cz;
      let ok = false;
      for (let pass = 0; pass < 4; pass++) {
        const pose: DirectorPose = { tx, ty: 1.2, tz, dist: d, yaw: o.yaw, pitch: o.pitch, fov: o.fov };
        let x0 = Infinity;
        let x1 = -Infinity;
        let y0 = Infinity;
        let y1 = -Infinity;
        let bad = false;
        for (const s of list) {
          const r = s.r ?? BODY_R;
          const h = s.r ? BOSS_H : BODY_H;
          for (const dx of [-r, r]) {
            for (const dz of [-r, r]) {
              for (const y of [0, h]) {
                const p = projectNdc(pose, this.aspect, s.x + dx, y, s.z + dz);
                x0 = Math.min(x0, p.x);
                x1 = Math.max(x1, p.x);
                y0 = Math.min(y0, p.y);
                y1 = Math.max(y1, p.y);
                if (Math.abs(p.x) > band.x + 1e-3 || p.y < band.lo - 1e-3 || p.y > safeTop(band, p.x) + 1e-3) bad = true;
              }
            }
          }
        }
        ok = !bad;
        // đưa tâm hộp bao về giữa dải an toàn: nội dung cần lên (dy > 0) thì tâm nhìn lùi về phía camera, và ngược lại
        const dy = cy - (y0 + y1) / 2;
        const dxn = (x0 + x1) / 2;
        const my = (dy * tanH * d) / sinP;
        const mx = dxn * tanH * this.aspect * d;
        if (pass === 3) break;
        tx += -fhx * my + rhx * mx;
        tz += -fhz * my + rhz * mx;
      }
      return { ok, tx, tz };
    };
    for (let n = order.length; n >= 1; n--) {
      const list = order.slice(0, n).map((e) => e.s);
      if (!trial(list, cap).ok && n > 1) continue;
      let lo = o.minDist;
      let hi = cap;
      if (trial(list, lo).ok) hi = lo;
      else {
        for (let k = 0; k < 10; k++) {
          const mid = (lo + hi) / 2;
          if (trial(list, mid).ok) hi = mid;
          else lo = mid;
        }
      }
      const t = trial(list, hi);
      return { tx: t.tx, tz: t.tz, dist: hi };
    }
    return { tx: cx, tz: cz, dist: o.baseDist };
  }

  /**
   * Bảo đảm cuối: sau làm mượt, thân các `keep` (mình, Ải Chủ) vẫn nằm trong vùng an toàn; lệch ra ngoài (quái mới vào khung làm tâm nhảy, nhân vật lao tới)
   * thì dời tâm nhìn ngay đúng lượng thiếu, không chờ làm mượt. Chỉ dịch tâm, không đổi khoảng cách.
   */
  private clampKeep(p: DirectorPose, subjects: readonly Subject[]): void {
    const o = this.opts;
    const band = this.aspect < 1 ? SAFE.tall : SAFE.wide;
    const tanH = Math.tan((p.fov * Math.PI) / 360);
    const sinP = Math.sin(p.pitch);
    for (let pass = 0; pass < 2; pass++) {
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      let over = 0;
      for (const s of subjects) {
        if (!s.keep || s.r) continue; // Ải Chủ to chiếm khung riêng, chỉ ép nhân vật của mình
        for (const y of [0, BODY_H]) {
          const q = projectNdc(p, this.aspect, s.x, y, s.z);
          x0 = Math.min(x0, q.x);
          x1 = Math.max(x1, q.x);
          y0 = Math.min(y0, q.y);
          y1 = Math.max(y1, q.y);
          over = Math.max(over, q.y - safeTop(band, q.x));
        }
      }
      if (!Number.isFinite(x0)) return;
      // dy > 0: thân thấp hơn mép dưới → nội dung phải lên → tâm lùi về phía camera (−hướng nhìn)
      const dy = y0 < band.lo ? band.lo - y0 : over > 0 ? -over : 0;
      const dx = x0 < -band.x ? -band.x - x0 : x1 > band.x ? band.x - x1 : 0;
      if (!dy && !dx) return;
      const my = (dy * tanH * p.dist) / sinP;
      const mx = dx * tanH * this.aspect * p.dist;
      p.tx += -Math.sin(o.yaw) * my - -Math.cos(o.yaw) * mx;
      p.tz += -Math.cos(o.yaw) * my - Math.sin(o.yaw) * mx;
    }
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
      const r = s.r ?? 0;
      minX = Math.min(minX, s.x - r);
      maxX = Math.max(maxX, s.x + r);
      minZ = Math.min(minZ, s.z - r);
      maxZ = Math.max(maxZ, s.z + r);
    }
    const o = this.opts;
    const full = this.frame.half <= 0 && this.frame.up === 0;
    let gx = this.base.tx;
    let gz = this.base.tz;
    let gd = o.baseDist;
    if (sw > 0) {
      gx = sx / sw;
      gz = sz / sw;
      const span = Math.max(maxX - minX, (maxZ - minZ) * 1.4);
      gd = Math.max(o.minDist, Math.min(o.maxDist, o.baseDist * 0.6 + span * 0.9));
      if (full) {
        const f = this.fitSafe(subjects, gx, gz);
        gx = f.tx;
        gz = f.tz;
        gd = f.dist;
      }
    }
    // Khung có trang UI phủ: làm mượt (≈ 0,25 s, đồng hồ thực) rồi dãn/dịch khung toàn cảnh.
    const ease = 1 - Math.exp(-dt * 12);
    const on = this.frame.half > 0;
    // Khung ngang toàn cảnh: vào gần và đặt trận thấp xuống (trượt mượt cùng nhịp với khung trang).
    const wide = !on && this.frame.up === 0 && this.aspect >= WIDE.aspect ? 1 : 0;
    this.wideK += (wide - this.wideK) * ease;
    if (!full) gd *= 1 + (WIDE.close - 1) * this.wideK;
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
    const up = this.upCur - (full ? 0 : WIDE.down * this.wideK);
    if (Math.abs(up) > 0.001) {
      // Trận nằm ở phần trên (up > 0): tâm nhìn lùi về phía gần camera (đối tượng hiện lên trên giữa màn); up < 0 thì ngược lại.
      const shift = (up * tanH * gd) / Math.sin(o.pitch);
      gx -= Math.sin(o.yaw) * shift;
      gz -= Math.cos(o.yaw) * shift;
    }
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
    if (full && sw > 0) this.clampKeep(p, subjects);
    // nhịp nảy/lùi cộng thẳng vào tư thế hiển thị (không qua làm mượt: phải gắt mới thấy)
    Object.assign(this.pose, p);
    this.pose.dist = p.dist + pull - punch;
    this.pose.fov = p.fov - punch * 0.5;
    // Ép cứng cả sau nhịp nảy/lùi: zoom đòn hay lùi đợt làm nhân vật dạt ra mép nếu chỉ ép ở tư thế đã làm mượt.
    if (full && sw > 0) this.clampKeep(this.pose, subjects);
    if (this.cut) this.applyCut(dt);
    return this.pose;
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
