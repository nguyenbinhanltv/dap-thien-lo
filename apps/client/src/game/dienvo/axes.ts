// Trục số mét dọc mép lưới của chế độ Soi (DV2-V, khớp concept dv2-1): vạch số chẵn (−6 … 6) nằm trên mặt sàn gần mép dưới ô sân (trục ngang
// màn hình, 0 = ngang đối tượng) và dọc mép phải (trục sâu, 0 = ngang đối tượng). Tính vị trí màn hình bằng cách bắn tia từ camera qua mép ô sân
// xuống mặt sàn rồi chiếu các điểm mét trở lại; UI vẽ bằng chữ DOM (0 draw call). Thuần toán, test được; không đụng cảnh.
import * as THREE from 'three/webgpu';

export interface AxisRect {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface AxisTick {
  /** Tọa độ trong ô sân (px, gốc trên-trái ô). */
  x: number;
  y: number;
  /** Số mét. */
  v: number;
  ax: 'x' | 'z';
}

/** Lề trong ô sân (px): trục ngang cách đáy, trục sâu cách mép phải; không vẽ số sát mép. */
export const AXIS_PAD = { bottom: 26, right: 30, edge: 18 } as const;
const STEP = 2;
const SPAN = 30;
/** Trục sâu chỉ tới ±12 m (xa hơn thì số dồn sát nhau ở chân trời). */
const SPAN_Z = 12;
/** Khoảng cách tối thiểu giữa hai số liền nhau trên một trục (px). */
const MIN_GAP = 24;

const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hit = new THREE.Vector3();
const _v = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _c0 = new THREE.Vector3();

/** Điểm sàn (độ cao `gy`) dưới điểm ảnh `(px, py)` của canvas; null khi tia không chạm sàn (nhìn ngang/lên). */
function groundUnder(cam: THREE.Camera, canvas: AxisRect, px: number, py: number, gy: number): THREE.Vector3 | null {
  _ndc.set(((px - canvas.left) / canvas.width) * 2 - 1, -(((py - canvas.top) / canvas.height) * 2 - 1));
  _ray.setFromCamera(_ndc, cam);
  _plane.constant = -gy;
  const p = _ray.ray.intersectPlane(_plane, _hit);
  return p ? p.clone() : null;
}

/** Chiếu điểm thế giới về điểm ảnh của canvas; null khi sau camera. */
function toScreen(cam: THREE.Camera, canvas: AxisRect, p: THREE.Vector3): { x: number; y: number } | null {
  _v.copy(p).project(cam);
  if (_v.z < -1 || _v.z > 1) return null;
  return { x: canvas.left + ((_v.x + 1) / 2) * canvas.width, y: canvas.top + ((1 - _v.y) / 2) * canvas.height };
}

/**
 * Vạch trục mét cho ô sân `cell` (cùng hệ tọa độ trang với `canvas`). `subject` = điểm 0 của cả hai trục (đối tượng soi), `gy` = độ cao sàn.
 * Trả rỗng khi camera không nhìn xuống sàn.
 */
export function axisTicks(cam: THREE.Camera, canvas: AxisRect, cell: AxisRect, gy: number, subject: { x: number; z: number }): AxisTick[] {
  if (canvas.width <= 0 || canvas.height <= 0 || cell.width < 120 || cell.height < 120) return [];
  cam.updateMatrixWorld();
  // trục phải màn hình và hướng nhìn, ép xuống mặt sàn
  const r = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).setY(0);
  const f = cam.getWorldDirection(new THREE.Vector3()).setY(0);
  if (r.lengthSq() < 1e-6 || f.lengthSq() < 1e-6) return [];
  r.normalize();
  f.normalize();
  const s = new THREE.Vector3(subject.x, gy, subject.z);
  const out: AxisTick[] = [];
  const inX = (x: number): boolean => x >= cell.left + AXIS_PAD.edge && x <= cell.left + cell.width - AXIS_PAD.edge;
  const inY = (y: number): boolean => y >= cell.top + AXIS_PAD.edge && y <= cell.top + cell.height - AXIS_PAD.edge;
  // trục ngang: đường sàn dưới mép đáy ô, gốc 0 ngang đối tượng
  const yb = cell.top + cell.height - AXIS_PAD.bottom;
  const p0 = groundUnder(cam, canvas, cell.left + cell.width / 2, yb, gy);
  if (p0) {
    const o = p0.clone().addScaledVector(r, _c0.subVectors(s, p0).dot(r));
    let last = -Infinity;
    for (let k = -SPAN; k <= SPAN; k += STEP) {
      const q = toScreen(cam, canvas, o.clone().addScaledVector(r, k));
      if (!q || !inX(q.x) || Math.abs(q.x - last) < MIN_GAP) continue;
      last = q.x;
      out.push({ x: q.x - cell.left, y: yb - cell.top, v: k, ax: 'x' });
    }
  }
  // trục sâu: đường sàn dưới mép phải ô, gốc 0 ngang đối tượng; chỉ phần trên trục ngang
  const xr = cell.left + cell.width - AXIS_PAD.right;
  const q0 = groundUnder(cam, canvas, xr, cell.top + cell.height / 2, gy);
  if (q0) {
    const o = q0.clone().addScaledVector(f, _c0.subVectors(s, q0).dot(f));
    let last = -Infinity;
    for (let k = -SPAN_Z; k <= SPAN_Z; k += STEP) {
      const q = toScreen(cam, canvas, o.clone().addScaledVector(f, k));
      if (!q || !inY(q.y) || q.y >= yb - 22 || Math.abs(q.y - last) < MIN_GAP) continue;
      last = q.y;
      out.push({ x: xr - cell.left, y: q.y - cell.top, v: k, ax: 'z' });
    }
  }
  return out;
}
