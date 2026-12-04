import { majorRealmOf } from '@dtl/shared';

/**
 * Logic thuần của màn Đột Phá (lát cắt Thủy Mặc sống, concept ns05): khi nào bật và hình xoáy mực.
 * Chỉ bật khi CẤP do server gửi vượt sang đại cảnh giới mới so với lần thấy trước trong phiên (lần nạp đầu không tính).
 */
export function dotPhaTriggered(prev: number | null, level: number): boolean {
  return prev !== null && level > prev && majorRealmOf(level) > majorRealmOf(prev);
}

/** Thời lượng màn (ms) trước khi tự ra: tụ mực → bùng kim tuyến → tên cảnh giới + ấn → căn cơ tăng + nút (vòng #C34: đủ lâu để đọc chỉ số). */
export const DOTPHA_MS = 6000;
/** Nhịp ra (ms, vòng #C34): nút lún + vành ấn kim đóng (150 ms) rồi cả màn tan vào sương (300 ms). Khớp `dotpha.css`. */
export const DOTPHA_OUT_MS = 450;

/** Một điểm trên trục dải mực tại tiến độ k (0 chân … 1 đỉnh). Nửa dưới xoáy rộng sát đất, nửa trên bốc thành cột khói uốn lượn hẹp dần. */
function axis(phase: number, k: number, reach: number): { x: number; y: number } {
  const kk = k * reach;
  const swirl = Math.min(1, kk / 0.42); // 0..1 trong đoạn xoáy
  const a = phase + swirl * 1.35 * Math.PI * 2 + Math.max(0, kk - 0.42) * 5;
  const r = kk < 0.42 ? 340 - 220 * Math.pow(swirl, 0.9) : 120 * (1 - (kk - 0.42) / 0.58) + 14;
  const x = 500 + Math.cos(a) * r + (kk > 0.42 ? Math.sin(kk * 11 + phase) * 26 * (1 - kk) : 0);
  const y = 880 - Math.pow(kk, 1.15) * 710 + Math.sin(a) * r * 0.3;
  return { x, y };
}

/**
 * Dải mực xoáy bốc lên dạng NÉT BÚT (hình kín, thót hai đầu) trong hệ SVG 0..1000; đỉnh ở (500, 170) là chỗ bùng kim tuyến.
 * `w`: bề dày tối đa; `reach` < 1 cho dải ngắn tan giữa chừng. Trả chuỗi `d` cho `<path>` tô kín.
 */
export function vortexPath(phase: number, w = 26, reach = 1, steps = 140): string {
  const L: string[] = [];
  const R: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const p = axis(phase, k, reach);
    const q = axis(phase, Math.min(1, k + 1 / steps), reach);
    const o = axis(phase, Math.max(0, k - 1 / steps), reach);
    let nx = -(q.y - o.y);
    let ny = q.x - o.x;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    // thót: dày dần từ chân, phình ở đoạn xoáy, mảnh dần lên đỉnh (nét bút nhấc)
    const half = (w / 2) * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.62)), 0.85) * (1 - 0.35 * k);
    L.push(`${(p.x + nx * half).toFixed(1)} ${(p.y + ny * half).toFixed(1)}`);
    R.push(`${(p.x - nx * half).toFixed(1)} ${(p.y - ny * half).toFixed(1)}`);
  }
  return `M${L.join(' L')} L${R.reverse().join(' L')} Z`;
}

/** Vảy kim tuyến rơi: vị trí/độ trễ/cỡ xác định (không Math.random, ảnh chụp ổn định). */
export function goldFlakes(n = 26): { x: number; delay: number; size: number; drift: number }[] {
  const out: { x: number; delay: number; size: number; drift: number }[] = [];
  for (let i = 0; i < n; i++) {
    const h = Math.sin(i * 12.9898) * 43758.5453;
    const f = h - Math.floor(h);
    const g = Math.sin(i * 78.233) * 12345.678;
    const e = g - Math.floor(g);
    out.push({ x: 28 + f * 44, delay: 1.15 + e * 1.4, size: 4 + ((i * 7) % 6), drift: (f - 0.5) * 18 });
  }
  return out;
}
