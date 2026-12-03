import { useLayoutEffect, useRef, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';

/** Biến CSS mang chiều cao thật của chân trang dính, đặt lên khung cuộn `.idle-body` (shell.css dùng cho `scroll-padding-bottom`). */
export const FOOT_VAR = '--idle-foot-h';

/** Chiều cao (px nguyên, làm tròn lên) ghi vào `FOOT_VAR`; 0 / không hợp lệ = chưa đo được, để CSS dùng số dự phòng. Thuần để dễ test. */
export function footVar(h: number): string | null {
  return Number.isFinite(h) && h > 0 ? `${Math.ceil(h)}px` : null;
}

interface StickyFootProps extends HTMLAttributes<HTMLElement> {
  /** Thẻ ngữ nghĩa: thanh hành động là `footer`, thanh tab con là `nav`. */
  as?: 'footer' | 'nav' | 'div';
  children?: ReactNode;
}

/**
 * Chân trang dính của một trang trong vỏ idle: MỘT chỗ cho mọi trang (Chọn Ải, Tu Luyện, Luyện Bảo, Thiên Thử). Hình (phủ kín ba mép khung
 * cuộn, nền giấy + vệt loang, mép sương) là lớp `.idle-foot` ở shell.css; ở đây chỉ đo chiều cao thật của chân trang (nó đổi theo trang, theo
 * bề rộng màn: hàng nút xuống dòng, vùng chạm 44 px) và ghi vào `--idle-foot-h` trên khung cuộn, để tiêu điểm bàn phím / `scrollIntoView`
 * luôn đưa hàng lên TRÊN chân trang. Gỡ chân trang (đổi tab con, đổi trang) thì gỡ biến. Phải nằm ở cuối một cột rộng hết ruột trang.
 */
export function StickyFoot({ as: Tag = 'footer', className, children, ...rest }: StickyFootProps): ReactElement {
  const ref = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const body = el?.closest<HTMLElement>('.idle-body');
    if (!el || !body) return;
    const measure = (): void => {
      const v = footVar(el.offsetHeight);
      if (v) body.style.setProperty(FOOT_VAR, v);
      else body.style.removeProperty(FOOT_VAR);
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      body.style.removeProperty(FOOT_VAR);
    };
  }, []);
  return (
    <Tag ref={ref as never} className={className ? `idle-foot ${className}` : 'idle-foot'} {...rest}>
      {children}
    </Tag>
  );
}
