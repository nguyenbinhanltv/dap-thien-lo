// Toán nhỏ cho chr-v4.ts (không kéo three vào pipeline): quaternion [x,y,z,w], vec3, FK theo cây xương.

export type Q = [number, number, number, number];
export type V = [number, number, number];

export const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qinv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
export function qrot(q: Q, v: V): V {
  const t: V = [
    2 * (q[1] * v[2] - q[2] * v[1]),
    2 * (q[2] * v[0] - q[0] * v[2]),
    2 * (q[0] * v[1] - q[1] * v[0]),
  ];
  return [
    v[0] + q[3] * t[0] + (q[1] * t[2] - q[2] * t[1]),
    v[1] + q[3] * t[1] + (q[2] * t[0] - q[0] * t[2]),
    v[2] + q[3] * t[2] + (q[0] * t[1] - q[1] * t[0]),
  ];
}
export const qnorm = (q: Q): Q => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
export function qslerp(a: Q, b: Q, t: number): Q {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb: Q = d < 0 ? [-b[0], -b[1], -b[2], -b[3]] : b;
  d = Math.abs(d);
  if (d > 0.9995) return qnorm([a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t, a[3] + (bb[3] - a[3]) * t]);
  const th = Math.acos(Math.min(1, d));
  const s = Math.sin(th);
  const wa = Math.sin((1 - t) * th) / s;
  const wb = Math.sin(t * th) / s;
  return [a[0] * wa + bb[0] * wb, a[1] * wa + bb[1] * wb, a[2] * wa + bb[2] * wb, a[3] * wa + bb[3] * wb];
}
/** Góc (độ) giữa hai quaternion. */
export const qangle = (a: Q, b: Q): number =>
  (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

export const vadd = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vsub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vlerp = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface Rig {
  names: string[];
  parent: number[];
  /** Quay/dịch cục bộ lúc nghỉ. */
  q: Q[];
  t: V[];
}

/** FK: quay và vị trí thế giới của từng xương (giả định scale 1, cha đứng trước con). */
export function forward(rig: Rig, q: Q[], t: V[]): { Wq: Q[]; Wp: V[] } {
  const Wq: Q[] = [];
  const Wp: V[] = [];
  for (let i = 0; i < rig.names.length; i++) {
    const p = rig.parent[i];
    if (p < 0) {
      Wq[i] = q[i];
      Wp[i] = t[i];
    } else {
      Wq[i] = qnorm(qmul(Wq[p], q[i]));
      Wp[i] = vadd(Wp[p], qrot(Wq[p], t[i]));
    }
  }
  return { Wq, Wp };
}

/** Ma trận nghịch đảo của phép dựng cứng (quay q, dịch p), cột-chính (column-major) 16 số như glTF. */
export function inverseRigid(q: Q, p: V): number[] {
  const [x, y, z, w] = q;
  // R (hàng): ma trận quay từ quaternion
  const r = [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
  // nghịch đảo: Rᵀ, −Rᵀp
  const tx = -(r[0][0] * p[0] + r[1][0] * p[1] + r[2][0] * p[2]);
  const ty = -(r[0][1] * p[0] + r[1][1] * p[1] + r[2][1] * p[2]);
  const tz = -(r[0][2] * p[0] + r[1][2] * p[1] + r[2][2] * p[2]);
  // Rᵀ[i][j] = r[j][i]; column-major: cột j = (Rᵀ[0][j], Rᵀ[1][j], Rᵀ[2][j]) = (r[j][0], r[j][1], r[j][2])
  return [r[0][0], r[0][1], r[0][2], 0, r[1][0], r[1][1], r[1][2], 0, r[2][0], r[2][1], r[2][2], 0, tx, ty, tz, 1];
}
