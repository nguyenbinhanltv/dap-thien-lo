import type * as THREE from 'three/webgpu';
import { STAGE_LIGHT_PRESETS, type Dv2LightId } from '@dtl/shared';

/**
 * Ba mốc sáng của buồng sáng Sandbox v2 (sớm/trưa/chiều, đối chiếu f01–f03): chỉ đổi màu, cường độ và hướng của đèn mặt trời ở máy mình.
 * Màu trung tính, chiều ngả vàng kim xỉn (không đỏ/cam, Q9). `null` trả về ánh sáng mood gốc của phòng.
 */
export interface SunLike {
  sun: Pick<THREE.DirectionalLight, 'color' | 'intensity'>;
  sunDir?: THREE.Vector3;
}

/** Hướng nắng (vector người chơi → mặt trời) cho phương vị `az` độ (0 = từ phía nam, +z) và độ cao `el` độ, độ dài `len`. */
export function dv2SunVec(az: number, el: number, len: number): [number, number, number] {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a) * len, Math.sin(e) * len, Math.cos(e) * Math.cos(a) * len];
}

let base: { color: number; intensity: number; dir: [number, number, number] } | null = null;

/** Hủy ánh sáng đã nhớ (đổi level: mood mới tự đặt lại). */
export function resetDv2Light(): void {
  base = null;
}

export function applyDv2Light(env: SunLike, id: Dv2LightId | null): boolean {
  if (!base) base = { color: env.sun.color.getHex(), intensity: env.sun.intensity, dir: env.sunDir ? [env.sunDir.x, env.sunDir.y, env.sunDir.z] : [0, 1, 0] };
  if (id === null) {
    env.sun.color.setHex(base.color);
    env.sun.intensity = base.intensity;
    env.sunDir?.set(...base.dir);
    return true;
  }
  const p = STAGE_LIGHT_PRESETS.find((l) => l.id === id);
  if (!p) return false;
  env.sun.color.set(p.color);
  env.sun.intensity = base.intensity * p.intensity;
  env.sunDir?.set(...dv2SunVec(p.sun.az, p.sun.el, Math.hypot(...base.dir) || 260));
  return true;
}
