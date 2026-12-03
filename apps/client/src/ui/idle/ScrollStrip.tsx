import { useLayoutEffect, useRef, type RefObject } from 'react';
import { inkMotionOff } from '../u2/tm/veil';

/** Bề rộng mép sương của dải cuộn (px), khớp `--idle-strip-mist` ở shell.css: mục đang chọn được giữ cách mép ít nhất chừng này. */
export const STRIP_MIST = 28;

/** Dải còn nội dung khuất ở mép trái / phải không (mép nào còn thì mép ấy mới phủ sương). Thuần để test. */
export function stripEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): { l: boolean; r: boolean } {
  const max = scrollWidth - clientWidth;
  if (!(max > 1)) return { l: false, r: false };
  return { l: scrollLeft > 1, r: scrollLeft < max - 1 };
}

/**
 * Vị trí cuộn mới để mục [`left`, `left + width`] (toạ độ trong nội dung dải) nằm trọn trong tầm nhìn, cách mép sương `pad` px; `null` = đã nằm
 * trọn rồi (hoặc dải không tràn). Khi `center = true`, đưa tâm mục vào giữa khung (kẹp trong `[0, max]` để mục đầu / cuối sát mép không còn sương).
 * Mục đầu / cuối thì cuộn hẳn về đầu / cuối (không còn sương ở mép ấy). Thuần để test.
 */
export function stripTarget(left: number, width: number, scrollLeft: number, clientWidth: number, scrollWidth: number, pad = STRIP_MIST, center = false): number | null {
  const max = scrollWidth - clientWidth;
  if (!(max > 1)) return null;
  if (center) {
    const to = Math.min(max, Math.max(0, left + width / 2 - clientWidth / 2));
    return Math.abs(to - scrollLeft) < 1 ? null : Math.round(to);
  }
  const lo = Math.min(max, Math.max(0, left + width + pad - clientWidth)); // cuộn ít nhất chừng này thì mép phải của mục lọt vào
  const hi = Math.min(max, Math.max(0, left - pad)); // cuộn nhiều nhất chừng này thì mép trái của mục còn trong
  const to = lo > hi ? hi : Math.min(hi, Math.max(lo, scrollLeft)); // mục rộng hơn khung: ưu tiên mép trái
  return Math.abs(to - scrollLeft) < 1 ? null : Math.round(to);
}

/**
 * Dải cuộn ngang một dòng của vỏ idle (lớp `.idle-strip` ở shell.css; chỉ thành dải cuộn ở màn hẹp, màn rộng vẫn là hàng nút như cũ):
 * thanh tab con Thiên Thử, hàng chip cảnh giới của Chọn Ải, băng chuyền ô của Luyện Bảo (`center = true`). Ở đây chỉ làm hai việc, không vẽ lại React:
 *   - ghi `data-more-l` / `data-more-r` khi còn mục khuất ở mép ấy (CSS phủ sương đúng mép đó, hết thì thôi);
 *   - `key` (mục đang chọn) đổi thì cuộn mục `.is-sel` vào tầm nhìn (hoặc giữa dải khi `center = true`), chỉ cuộn CHÍNH dải (không `scrollIntoView`:
 *     trang không nhảy dọc); lần dựng đầu cuộn thẳng, về sau cuộn êm (giảm chuyển động thì cuộn thẳng).
 */
export function useScrollStrip<T extends HTMLElement>(ref: RefObject<T | null>, key: string, center = false): void {
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mark = (): void => {
      const e = stripEdges(el.scrollLeft, el.clientWidth, el.scrollWidth);
      el.toggleAttribute('data-more-l', e.l);
      el.toggleAttribute('data-more-r', e.r);
    };
    mark();
    el.addEventListener('scroll', mark, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mark);
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', mark);
      ro?.disconnect();
    };
  }, [ref]);
  useLayoutEffect(() => {
    const el = ref.current;
    const sel = el?.querySelector<HTMLElement>('.is-sel');
    const instant = first.current;
    first.current = false;
    if (!el || !sel) return;
    const a = (sel.parentElement ?? sel).getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const to = stripTarget(a.left - b.left + el.scrollLeft, a.width, el.scrollLeft, el.clientWidth, el.scrollWidth, STRIP_MIST, center);
    if (to == null) return;
    if (instant || inkMotionOff() || typeof el.scrollTo !== 'function') el.scrollLeft = to;
    else el.scrollTo({ left: to, behavior: 'smooth' });
  }, [ref, key, center]);
}
