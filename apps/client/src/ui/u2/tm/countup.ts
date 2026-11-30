import { useEffect, useRef, useState } from 'react';

/** Giá trị đang đếm tại tiến độ k ∈ [0,1] (ease-out cubic); làm tròn về số nguyên, k=1 trả đúng đích. */
export function countUpValue(from: number, to: number, k: number): number {
  if (k >= 1) return to;
  if (k <= 0) return from;
  const e = 1 - (1 - k) ** 3;
  return Math.round(from + (to - from) * e);
}

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Số đếm lên/xuống tới `target` trong `ms` mili giây. Lần dựng đầu hiện ngay đích (không đếm từ 0);
 * tôn trọng "giảm chuyển động" (nhảy thẳng tới đích); đổi đích giữa chừng thì đếm tiếp từ giá trị đang hiện.
 */
export function useCountUp(target: number, ms = 550): number {
  const [shown, setShown] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    const from = cur.current;
    if (from === target || reduced()) {
      cur.current = target;
      setShown(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number): void => {
      const k = Math.min(1, (t - t0) / ms);
      cur.current = countUpValue(from, target, k);
      setShown(cur.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return shown;
}
