import { useEffect, useRef } from 'react';
import { joystick, JOY_RADIUS } from '../../../input/touchMode';
import { actionStore } from '../../../game/action/actionStore';
import { I } from '../common';

/**
 * Cần ảo của chế độ chơi tay (chỉ màn chạm): kéo trong vòng đế ở góc trái dưới để chạy. Ý định MÀN HÌNH (phải, lên) đi vào `actionStore.setStick`;
 * sân khấu đổi theo hướng camera (`intentToWorld`). Đầu cần dịch bằng `transform` trực tiếp, không render lại React. Thả tay = đứng lại.
 * Đang giữ cần thì gắn `data-held="1"` thẳng vào DOM (thuần hiển thị, vòng #C12: khối ấn trang chủ lùi sâu hơn ở `battleHud.css`).
 */
export function Joystick() {
  const root = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const finger = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });
  useEffect(() => () => actionStore.setStick(null), []);
  const move = (x: number, y: number): void => {
    const o = joystick(x - center.current.x, y - center.current.y, JOY_RADIUS);
    if (knob.current) knob.current.style.transform = `translate(${o.kx.toFixed(1)}px, ${o.ky.toFixed(1)}px)`;
    actionStore.setStick(o.mag > 0 ? { x: o.mx, y: o.mz } : { x: 0, y: 0 });
  };
  const release = (): void => {
    finger.current = null;
    delete root.current?.dataset.held;
    if (knob.current) knob.current.style.transform = '';
    actionStore.setStick(null);
  };
  return (
    <div
      ref={root}
      className="act-stick"
      role="group"
      aria-label={I('action.stick')}
      data-testid="act-stick"
      onPointerDown={(e) => {
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.dataset.held = '1';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* con trỏ đã nhả */
        }
        const r = e.currentTarget.getBoundingClientRect();
        center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        move(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === finger.current) move(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (e.pointerId === finger.current) release();
      }}
      onPointerCancel={(e) => {
        if (e.pointerId === finger.current) release();
      }}
      onLostPointerCapture={(e) => {
        if (e.pointerId === finger.current) release();
      }}
    >
      <span className="tm tm-ring act-stick-base" aria-hidden />
      <span ref={knob} className="tm tm-ring tm-ring-gold act-stick-knob" aria-hidden />
    </div>
  );
}
