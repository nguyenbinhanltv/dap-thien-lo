import { Component, useEffect, useState, type ReactNode } from 'react';
import './veil.css';

/**
 * VÂN MỰC: phần React của chuyển cảnh dùng chung kit Thủy Mặc (lớp CSS ở `veil.css`).
 * - `usePresence`: giữ một thứ vừa đóng thêm `INK_OUT_MS` để lớp "ra" (`tm-ink-ebb`, `tm-mist-sink`, `tm-mist-lift`) kịp chạy.
 * - `InkSwap`: ruột đổi theo khóa `k`; ruột mới loang ra (`tm-ink-in`), ruột cũ để lại một BÓNG tĩnh bị đóa mực khoét dần (`tm-ink-out`).
 * Cả hai không làm chậm thao tác: trạng thái thật (trang nào đang mở, tiêu điểm, cú bấm) đổi NGAY, chỉ phần hình ở lại thêm vài khung.
 */

/** Thời lượng lớp "vào" / "ra" (ms); khớp `--tm-ink-in-ms` / `--tm-ink-out-ms` ở veil.css. */
export const INK_IN_MS = 280;
export const INK_OUT_MS = 180;

/** Giảm chuyển động: cờ của app (`data-reduce-motion` trên <html>, ui/u2/shell/motion.ts) thắng; chưa có cờ thì theo hệ điều hành. */
export function inkMotionOff(): boolean {
  if (typeof document === 'undefined') return true;
  const f = document.documentElement.dataset.reduceMotion;
  if (f === 'true' || f === '1') return true;
  if (f === 'false' || f === '0') return false;
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Thứ cần giữ lại để phát lớp "ra" khi giá trị đổi từ `last` sang `value` (null = không giữ gì). Thuần để dễ test. */
export function presenceGone<T>(last: T | null, value: T | null, motionOff: boolean): T | null {
  return value === null && last !== null && !motionOff ? last : null;
}

/**
 * Hiện diện có chuyển cảnh đóng: `value` khác null = đang mở. Khi `value` về null, `item` giữ giá trị cũ thêm `ms` với `leaving = true`
 * (vẽ với lớp "ra" + `inert`), rồi mới thành null. Đổi từ giá trị này sang giá trị khác (đổi tab) không có pha rời.
 * Trạng thái "đang rời" tính NGAY trong lúc render (không qua effect): chờ effect thì có một khung phần tử bị gỡ rồi hiện lại, nháy.
 * Giảm chuyển động: không có pha rời.
 */
export function usePresence<T>(value: T | null, ms: number = INK_OUT_MS): { item: T | null; leaving: boolean } {
  const [last, setLast] = useState<T | null>(value);
  const [gone, setGone] = useState<T | null>(null);
  if (value !== last) {
    setLast(value);
    setGone(presenceGone(last, value, inkMotionOff()));
  }
  useEffect(() => {
    if (gone === null) return;
    const id = window.setTimeout(() => setGone(null), ms);
    return () => window.clearTimeout(id);
  }, [gone, ms]);
  if (value !== null) return { item: value, leaving: false };
  // khung render mà `value` vừa về null: `gone` chưa kịp cập nhật (React render lại ngay sau đó), không trả giá trị rời cũ
  return value !== last ? { item: null, leaving: false } : { item: gone, leaving: gone !== null };
}

interface Snap {
  ghost: HTMLElement;
  left: number;
  top: number;
  width: number;
  height: number;
  scroll: number;
}

interface InkSwapProps {
  /** Khóa của ruột: đổi khóa = dựng lại ruột + chuyển cảnh. */
  k: string;
  className?: string;
  children?: ReactNode;
}

/**
 * Ruột đổi theo khóa có chuyển cảnh mực. Lần dựng đầu ruột chỉ nổi lên từ sương (`tm-mist-rise`: khung ngoài thường đang tự loang);
 * mỗi lần đổi khóa: ruột mới `tm-ink-in`, còn ruột cũ được CHỤP lại trước khi React gỡ (bản sao DOM tĩnh: `inert`, `aria-hidden`, bỏ
 * `data-testid`, không phát lại animation) và đặt chồng đúng chỗ cũ với `tm-ink-out` trong `INK_IN_MS` rồi gỡ. Bản sao không nhận chuột nên
 * cú bấm rơi ngay vào ruột mới. Kèm một lớp vành mực (`tm-ink-wash`) phủ khối chứa có định vị gần nhất (vd. `.idle-page`).
 * Ruột nên là khung cuộn có kích thước cố định (đóa mực tính theo hộp của nó), cha phải có `position`.
 */
export class InkSwap extends Component<InkSwapProps, { k0: string; moved: boolean }> {
  override state = { k0: this.props.k, moved: false };
  private el: HTMLDivElement | null = null;
  private ghost: HTMLElement | null = null;
  private timer = 0;
  private readonly setEl = (n: HTMLDivElement | null): void => {
    this.el = n;
  };

  static getDerivedStateFromProps(p: InkSwapProps, s: { k0: string; moved: boolean }): { moved: boolean } | null {
    return s.moved || p.k === s.k0 ? null : { moved: true };
  }

  override getSnapshotBeforeUpdate(prev: InkSwapProps): Snap | null {
    const el = this.el;
    if (prev.k === this.props.k || !el || inkMotionOff()) return null;
    return { ghost: el.cloneNode(true) as HTMLElement, left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight, scroll: el.scrollTop };
  }

  override componentDidUpdate(_p: InkSwapProps, _s: unknown, snap: Snap | null): void {
    const parent = this.el?.parentElement;
    if (!snap || !parent) return;
    this.dropGhost();
    const g = snap.ghost;
    g.className = [this.props.className, 'tm-ink-ghost tm-ink-out'].filter(Boolean).join(' ');
    g.setAttribute('aria-hidden', 'true');
    g.setAttribute('inert', '');
    g.removeAttribute('data-testid');
    for (const n of g.querySelectorAll('[data-testid]')) n.removeAttribute('data-testid');
    Object.assign(g.style, { left: `${snap.left}px`, top: `${snap.top}px`, width: `${snap.width}px`, height: `${snap.height}px` });
    parent.appendChild(g);
    g.scrollTop = snap.scroll;
    this.ghost = g;
    this.timer = window.setTimeout(this.dropGhost, INK_IN_MS);
  }

  override componentWillUnmount(): void {
    this.dropGhost();
  }

  private readonly dropGhost = (): void => {
    window.clearTimeout(this.timer);
    this.ghost?.remove();
    this.ghost = null;
  };

  override render(): ReactNode {
    const { k, className, children } = this.props;
    return (
      <>
        <div key={k} ref={this.setEl} className={[className, this.state.moved ? 'tm-ink-in' : 'tm-mist-rise'].filter(Boolean).join(' ')}>
          {children}
        </div>
        <i key={'wash-' + k} className="tm-ink-wash" aria-hidden="true" />
      </>
    );
  }
}
