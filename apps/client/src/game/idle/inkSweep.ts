// Nét cọ quét khung khi phe ta ra tuyệt chiêu (khoảnh khắc "chữ ký" của tranh thủy mặc): một nét cọ khô lớn quét chéo qua khung, phía trên đầu nhân vật,
// lộ dần từ trái sang phải rồi tan. Chỉ là lớp hình (canvas DOM trong lớp phủ sân khấu, hòa kiểu nhân màu nên mực thấm vào giấy chứ không che);
// không đụng mô phỏng. Nét vẽ bằng `dryStroke` của nền Thủy Mặc (cùng bút với ranh sàn), màu mực + một nét mảnh theo màu hướng tu. Không đỏ/cam (HPL2).
import { THUYMAC } from '../../render/style/thuymac/env';
import { dryStroke } from '../../render/style/thuymac/envBrush';

/** Tổng thời lượng (ms) và các mốc (tỉ lệ 0..1): hết lộ nét, bắt đầu tan. Tổng ≤ 1,8 s (trần khoảnh khắc lớn của rubric). */
export const SWEEP_MS = 1050;
export const SWEEP_WIPE = 0.2;
export const SWEEP_HOLD = 0.52;
/** Cỡ canvas vẽ nét (co giãn theo khung bằng CSS; nét cọ mềm nên không cần nét hơn). */
export const SWEEP_W = 1024;
export const SWEEP_H = 576;
/** Bề dày nét chính và nét màu (px canvas). */
const MAIN_W = 78;
const ACCENT_W = 15;

type Pt = [number, number];

/**
 * Đường tâm của nét trong hệ canvas `w×h`: cung thoải đi từ ngoài mép trái (thấp) lên ngoài mép phải (cao), võng nhẹ xuống ở giữa như một nét phẩy.
 * Hai đầu nằm ngoài khung để nét đi "xuyên" khung, không thấy chỗ đặt bút.
 */
export function sweepPath(w: number, h: number, n = 90): Pt[] {
  const p0: Pt = [-0.06 * w, 0.66 * h];
  const p1: Pt = [0.42 * w, 0.62 * h];
  const p2: Pt = [1.06 * w, 0.2 * h];
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    out.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]);
  }
  return out;
}

/** Độ cao (0..1 theo chiều cao khung) của đường tâm nét tại hoành độ `fx` (0..1): để đặt nét phía trên đầu nhân vật. */
export function sweepYAt(fx: number): number {
  const pts = sweepPath(1, 1, 60);
  const x = Math.min(1, Math.max(0, fx));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    if (b[0] >= x) return a[1] + ((b[1] - a[1]) * (x - a[0])) / Math.max(1e-6, b[0] - a[0]);
  }
  return pts[pts.length - 1]![1];
}

/**
 * Độ dịch dọc (tỉ lệ chiều cao khung) để nét đi phía TRÊN điểm (`fx`, `fy`) một khoảng `gap`, kẹp sao cho thân nét vẫn nằm trong khung
 * (không trôi hết lên thanh HUD trên cùng, không tụt xuống thanh tab).
 */
export function sweepShift(fx: number, fy: number, gap = 0.17): number {
  return Math.min(0.2, Math.max(-0.3, fy - gap - sweepYAt(fx)));
}

const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0');

/** Vẽ nét lên canvas: nét mực chính, nét mảnh màu hướng tu chạy sát mép dưới, vài giọt mực văng ở cuối nét. */
export function paintSweep(ctx: CanvasRenderingContext2D, w: number, h: number, accent: number): void {
  ctx.clearRect(0, 0, w, h);
  const k = h / SWEEP_H;
  const pts = sweepPath(w, h);
  // Hai lượt: thân khô (sợi thưa, đứt nhiều) rồi lõi đẫm mực hẹp hơn, để giữa nét đen sâu còn hai mép vẫn xơ giấy.
  dryStroke(ctx, pts, { w: MAIN_W * k, color: THUYMAC.ink, alpha: 0.9, seed: 4101, dry: 0.5 });
  dryStroke(ctx, pts, { w: MAIN_W * 0.58 * k, color: THUYMAC.ink, alpha: 1, seed: 4103, dry: 0.18, hairs: Math.round(MAIN_W * 0.9) });
  dryStroke(ctx, pts.map(([x, y]): Pt => [x, y + MAIN_W * k * 0.62]), { w: ACCENT_W * k, color: hex(accent), alpha: 0.85, seed: 4102, dry: 0.55 });
  // Giọt văng theo hướng nét ở một phần ba cuối (tất định).
  let s = 97;
  const r = (): number => ((s = (s * 16807) % 2147483647) & 0xffff) / 0xffff;
  ctx.fillStyle = THUYMAC.ink;
  for (let i = 0; i < 14; i++) {
    const t = 0.62 + r() * 0.36;
    const [x, y] = pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))]!;
    const d = (r() < 0.5 ? -1 : 1) * (MAIN_W * 0.55 + r() * 46) * k;
    ctx.globalAlpha = 0.35 + r() * 0.45;
    ctx.beginPath();
    ctx.ellipse(x + r() * 30 * k, y + d, (2 + r() * 5) * k, (1.2 + r() * 2.6) * k, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Khung hình của hoạt họa (Web Animations): lộ nét trái → phải, giữ, tan. `reduced` (giảm chuyển động): chỉ hiện rồi mờ, không quét. */
export function sweepKeyframes(reduced: boolean): Keyframe[] {
  const open = 'inset(0 0 0 0)';
  if (reduced)
    return [
      { clipPath: open, opacity: 0, offset: 0 },
      { clipPath: open, opacity: 0.8, offset: SWEEP_WIPE },
      { clipPath: open, opacity: 0.8, offset: SWEEP_HOLD },
      { clipPath: open, opacity: 0, offset: 1 },
    ];
  return [
    { clipPath: 'inset(0 100% 0 0)', opacity: 0.92, offset: 0, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
    { clipPath: open, opacity: 0.92, offset: SWEEP_WIPE },
    { clipPath: open, opacity: 0.86, offset: SWEEP_HOLD, easing: 'ease-in' },
    { clipPath: open, opacity: 0, offset: 1 },
  ];
}

export class InkSweep {
  private readonly cv: HTMLCanvasElement;
  private accent = -1;
  private anim: Animation | null = null;

  constructor(parent: HTMLElement) {
    const cv = document.createElement('canvas');
    cv.width = SWEEP_W;
    cv.height = SWEEP_H;
    cv.setAttribute('aria-hidden', 'true');
    Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0', mixBlendMode: 'multiply' });
    this.cv = cv;
    parent.appendChild(cv);
  }

  /** Vẽ sẵn nét theo màu hướng tu (gọi lúc dựng trận: tới lúc ra chiêu không còn khựng vì vẽ). */
  prepare(accent: number): void {
    if (accent === this.accent) return;
    const ctx = this.cv.getContext('2d');
    if (!ctx) return;
    this.accent = accent;
    paintSweep(ctx, SWEEP_W, SWEEP_H, accent);
  }

  /** Quét một nét phía trên điểm (`fx`, `fy`) của khung (0..1; thường là đỉnh đầu nhân vật). Gọi lại khi đang chạy thì chạy lại từ đầu. */
  play(accent: number, fx: number, fy: number): void {
    this.prepare(accent);
    this.cv.style.transform = `translateY(${(sweepShift(fx, fy) * 100).toFixed(2)}%)`;
    this.anim?.cancel();
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.anim = this.cv.animate?.(sweepKeyframes(reduced), { duration: SWEEP_MS, fill: 'both' }) ?? null;
  }

  dispose(): void {
    this.anim?.cancel();
    this.cv.remove();
  }
}
