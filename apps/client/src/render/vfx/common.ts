import type * as THREE from 'three/webgpu';
import { dot, float, floor, fract, Fn, max, mix, pow, sin, smoothstep, vec2 } from 'three/tsl';

/** Kiểu node TSL dùng chung trong các builder hiệu ứng (giữ lỏng để ghép phép toán tự do). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any;

/** Lũy thừa an toàn WGSL/GLSL: tránh `pow(0, e)` hoặc cơ số âm sinh NaN làm hỏng MRT bloom HalfFloat. */
export const safePow = (x: N, e: N | number): N => pow(max(x, float(1e-5)), e);

/** `smoothstep` đảo biên (`hi > lo`) an toàn tuyệt đối trên WGSL (đặc tả WGSL cấm `edge0 >= edge1`). */
export const invSmooth = (hi: N | number, lo: N | number, x: N): N => float(1).sub(smoothstep(lo, hi, x));

/**
 * Uniform theo lưới của `FxMesh` (render/materials/vfx.ts) mà builder shader hiệu ứng đọc.
 * Truyền vào builder thay vì import để tránh vòng import với file material.
 */
export interface FxUniforms {
  /** Màu tuyến tính của lưới. */
  color: N;
  opacity: N;
  /** Tiến độ 0..1 của hiệu ứng (lõi nóng lúc đầu). */
  k: N;
  /** Tham số riêng theo kiểu (vec4), xem từng builder. */
  a: N;
  b: N;
  /** Đỉnh màu HDR một lớp. */
  maxHdr: number;
}

/** Hash 2D → 0..1 rẻ (sin), đủ cho hiệu ứng: đối số luôn nhỏ (< vài nghìn). */
export const hash21 = Fn(([p]: N[]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));

/** Nhiễu giá trị 2D mượt (0..1), 4 lần hash. Chạy như nhau trên WebGPU và WebGL2. */
export const vnoise = Fn(([p]: N[]) => {
  const i = floor(p);
  const f = fract(p);
  const w = f.mul(f).mul(f.mul(-2).add(3));
  const a = hash21(i);
  const b = hash21(i.add(vec2(1, 0)));
  const c = hash21(i.add(vec2(0, 1)));
  const d = hash21(i.add(vec2(1, 1)));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
});

/** RNG theo seed (mulberry32) cho hình có seed từ server (tia sét, mưa kiếm): dùng chung với `@dtl/shared`. */
export { mulberry32 as seededRandom } from '@dtl/shared';

/** Seed nhận từ mạng: số nguyên không âm hợp lệ thì dùng, không thì sinh ngẫu nhiên tại chỗ (server cũ). */
export function seedOr(sd: unknown): number {
  return typeof sd === 'number' && Number.isFinite(sd) ? Math.floor(Math.abs(sd)) >>> 0 : Math.floor(Math.random() * 0x7fffffff);
}

/** Một khoảng tải lên cố định cho mỗi thuộc tính instance (renderer chỉ đọc `start/count` lúc tải rồi `clearUpdateRanges`, không giữ đối tượng). */
const UPLOAD_RANGE = new WeakMap<THREE.BufferAttribute, { start: number; count: number }>();

/**
 * Như `clearUpdateRanges()` + `addUpdateRange(0, count)` + `needsUpdate = true`, nhưng dùng lại MỘT đối tượng khoảng cho mỗi thuộc tính
 * (`addUpdateRange` của three tạo `{ start, count }` mới mỗi lần gọi: rác mỗi khung trong vòng render VFX).
 */
export function markUpload(at: THREE.BufferAttribute, count: number): void {
  let r = UPLOAD_RANGE.get(at);
  if (!r) {
    r = { start: 0, count: 0 };
    UPLOAD_RANGE.set(at, r);
  }
  r.count = count;
  at.updateRanges.length = 0;
  at.updateRanges.push(r);
  at.needsUpdate = true;
}
