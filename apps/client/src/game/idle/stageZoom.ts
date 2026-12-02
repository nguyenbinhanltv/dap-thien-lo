// Zoom camera sân khấu idle do người chơi điều khiển: lăn chuột / bàn di chuột, phím − và =, chụm hai ngón; phím 0 hoặc nhấp đúp về khung mặc định.
// Chỉ đổi hệ số khoảng cách của `Director` (xem `ZOOM`); mức zoom lưu vào cài đặt idle (`camZoom`) để lần sau mở lại giữ nguyên.
import { clampZoom, ZOOM } from './director';
import { getIdleSettings, setIdleSettings } from '../../ui/idle/idleSettings';

export interface ZoomTarget {
  readonly zoom: number;
  setZoom(z: number, instant?: boolean): void;
}

/** Hệ số zoom mới sau một lần lăn `deltaY` (px; dương = lăn xuống = ra xa). Bàn di chuột gửi delta nhỏ nên zoom mịn theo tỉ lệ. */
export function zoomAfterWheel(z: number, deltaY: number, deltaMode = 0): number {
  const px = deltaMode === 1 ? deltaY * 33 : deltaMode === 2 ? deltaY * 400 : deltaY;
  const notches = Math.max(-3, Math.min(3, px / 100));
  return clampZoom(z * ZOOM.step ** notches);
}

/** Hệ số zoom khi chụm hai ngón: khoảng cách ngón tăng (dang ra) = vào gần. */
export function zoomAfterPinch(startZoom: number, startDist: number, dist: number): number {
  return startDist > 1 && dist > 1 ? clampZoom(startZoom * (startDist / dist)) : clampZoom(startZoom);
}

const typingIn = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * Gắn điều khiển zoom vào `el` (canvas sân khấu). `blocked()` = true thì bỏ qua (phòng tập dùng camera tự do riêng).
 * Trả hàm gỡ. Mức zoom lưu cài đặt sau 400 ms yên tay (không ghi localStorage mỗi nấc lăn).
 */
export function bindStageZoom(el: HTMLElement, cam: ZoomTarget, blocked: () => boolean): () => void {
  cam.setZoom(getIdleSettings().camZoom, true);
  let saveT: ReturnType<typeof setTimeout> | undefined;
  const apply = (z: number): void => {
    cam.setZoom(z);
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      if (getIdleSettings().camZoom !== cam.zoom) setIdleSettings({ camZoom: cam.zoom });
    }, 400);
  };
  const wheel = (e: WheelEvent): void => {
    if (blocked() || e.ctrlKey) return;
    e.preventDefault();
    apply(zoomAfterWheel(cam.zoom, e.deltaY, e.deltaMode));
  };
  const key = (e: KeyboardEvent): void => {
    if (blocked() || e.ctrlKey || e.metaKey || e.altKey || typingIn(e.target)) return;
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') apply(cam.zoom * ZOOM.step);
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') apply(cam.zoom / ZOOM.step);
    else if ((e.code === 'Digit0' || e.code === 'Numpad0') && !e.repeat) apply(1);
  };
  const dbl = (): void => {
    if (!blocked()) apply(1);
  };
  // chụm hai ngón (cảm ứng)
  const touches = new Map<number, { x: number; y: number }>();
  let pinch: { dist: number; zoom: number } | null = null;
  const spread = (): number => {
    const [a, b] = [...touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const down = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) pinch = { dist: spread(), zoom: cam.zoom };
  };
  const move = (e: PointerEvent): void => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2 && !blocked()) apply(zoomAfterPinch(pinch.zoom, pinch.dist, spread()));
  };
  const up = (e: PointerEvent): void => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
  };
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('dblclick', dbl);
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  window.addEventListener('keydown', key);
  return () => {
    clearTimeout(saveT);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('dblclick', dbl);
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    window.removeEventListener('keydown', key);
  };
}
