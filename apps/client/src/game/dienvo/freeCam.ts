// Camera tự do của phòng tập: xoay (kéo trái), tịnh tiến (kéo phải/giữa), zoom (lăn). Chỉ tính tư thế; nối vào `IdleStage.camOverride`.
import type { DirectorPose } from '../idle/director';

export const FREE_LIMITS = { pitchMin: 0.05, pitchMax: 1.5, distMin: 3, distMax: 70, fovMin: 20, fovMax: 70 } as const;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export class FreeCam {
  pose: DirectorPose;
  constructor(from: DirectorPose) {
    this.pose = { ...from };
  }

  /** Xoay quanh điểm nhìn: `dx`,`dy` là pixel kéo chuột. */
  orbit(dx: number, dy: number): void {
    const p = this.pose;
    p.yaw -= dx * 0.006;
    p.pitch = clamp(p.pitch + dy * 0.006, FREE_LIMITS.pitchMin, FREE_LIMITS.pitchMax);
  }

  /** Tịnh tiến điểm nhìn trên mặt sàn theo hướng màn hình; tốc độ tỉ lệ khoảng cách. */
  pan(dx: number, dy: number): void {
    const p = this.pose;
    const k = p.dist * 0.0014;
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    // phải = (−cos yaw, sin yaw) (yaw π nhìn về −z thì phải là +x); kéo chuột sang phải = cảnh trượt phải = điểm nhìn sang trái
    p.tx += (Math.cos(p.yaw) * dx + fx * dy) * k;
    p.tz += (-Math.sin(p.yaw) * dx + fz * dy) * k;
  }

  /** Lăn chuột: `delta` > 0 là lùi ra xa. */
  zoom(delta: number): void {
    this.pose.dist = clamp(this.pose.dist * Math.exp(delta * 0.0012), FREE_LIMITS.distMin, FREE_LIMITS.distMax);
  }

  setFov(fov: number): void {
    this.pose.fov = clamp(fov, FREE_LIMITS.fovMin, FREE_LIMITS.fovMax);
  }
}

/**
 * Gắn chuột lên phần tử; trả hàm gỡ. Chỉ nhận sự kiện bắt đầu trực tiếp trên `el` (không phải bảng/HUD phủ lên).
 * `leftPan()` true (nút Di chuyển ở góc ô sân, DV2-V): kéo trái cũng tịnh tiến; mặc định kéo trái xoay.
 */
export function bindFreeCam(el: HTMLElement, cam: () => FreeCam | null, leftPan: () => boolean = () => false): () => void {
  let drag: { x: number; y: number; pan: boolean } | null = null;
  const down = (e: PointerEvent): void => {
    if (!cam() || e.target !== el) return;
    drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || leftPan() };
    el.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent): void => {
    const c = cam();
    if (!drag || !c) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.pan) c.pan(dx, dy);
    else c.orbit(dx, dy);
  };
  const up = (e: PointerEvent): void => {
    drag = null;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  };
  const wheel = (e: WheelEvent): void => {
    const c = cam();
    if (!c || e.target !== el) return;
    e.preventDefault();
    c.zoom(e.deltaY);
  };
  const noMenu = (e: Event): void => {
    if (cam() && e.target === el) e.preventDefault();
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('contextmenu', noMenu);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('contextmenu', noMenu);
  };
}
