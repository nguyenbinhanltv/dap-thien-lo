import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { ORE_BLOOM_MS, masked, oreBloom } from './foot';
import { INK_EASE, MIST_EASE, TOP_ROLL_MS, busy, play, topBump } from './topbar';
import { INK_IN_MS, inkMotionOff } from './veil';
import './side.css';

/**
 * CỤM NÚT "đáp lại" (vòng tinh chỉnh #16: cụm nút trang chủ ngay trên chân trang), cùng nhịp và cùng cơ chế với dock (`dock.tsx`), hàng trên cùng
 * (`topbar.tsx`: `play`, `busy`, `topBump`) và chân trang (`foot.tsx`: quầng kim `.tm-ore-bloom` + `oreBloom`, FLIP dồn chỗ của toast):
 * - `useSeatSlide`: cụm nút neo theo một khối khác (màn hẹp: neo ngay trên toast của dock) không còn NHẢY chỗ khi khối ấy cao lên / thấp xuống;
 *   bố cục đổi ngay, chỉ phần hình trượt về (FLIP) đúng nhịp dồn chỗ của toast.
 * - `BrushToggle`: nút cọ bật/tắt. BẬT thì kim tuyến LOANG từ trái sang phủ dần vệt mực (lớp `.tm-tog-wash` giữ hình trạng thái CŨ, mask rút dần),
 *   chữ đổi sắc đúng lúc kim lướt qua, quầng kim loãng nở ra rồi tan, nút nhún; TẮT thì kim rút về, nút chìm nhẹ.
 * - lớp `tm-weighty` (side.css): nút cọ trong cụm nhấn thì LÚN, rê chuột thì nhấc lên + vành kim sáng theo đúng mép vệt cọ.
 * Chỉ chạy KHI TRẠNG THÁI ĐỔI, bằng Web Animations trên transform / opacity / filter / mask; không hẹn giờ, React không vẽ lại theo khung.
 * Giảm chuyển động (`inkMotionOff`): không chạy gì, cụm nút và nút bật/tắt đổi thẳng.
 */

/** Trượt dồn chỗ: cùng thời lượng + đường cong với toast dồn chỗ ở `foot.tsx`. */
export const SEAT_MS = INK_IN_MS;
/** Kim loang / rút trên nút bật/tắt: một nhịp đóa mực. */
export const TOG_MS = INK_IN_MS;
/** Quầng kim lúc bật: chờ kim loang được nửa đường rồi mới nở. */
export const TOG_BLOOM_DELAY_MS = Math.round(TOG_MS * 0.4);
/** Mép mềm của vệt kim đang loang (px), khớp `--tm-tog-soft` ở side.css. */
const SOFT = 14;

/** Khung hình trượt dồn chỗ: từ chỗ cũ (lệch `dy` px so với chỗ mới) về chỗ mới. Thuần để test. */
export function seatSlide(dy: number): Keyframe[] {
  return [{ transform: `translateY(${dy.toFixed(1)}px)` }, { transform: 'translateY(0px)' }];
}

/**
 * Quãng lệch để bắt đầu trượt khi chỗ đứng đổi từ `old` sang `now` (px, theo `offsetTop`); `flying` = quãng còn lệch của cú trượt đang chạy dở
 * (đi tiếp từ chỗ đang đứng, không giật về). Dưới 1 px thì thôi (0). Thuần để test.
 */
export function seatDelta(old: number, now: number, flying = 0): number {
  const d = old - now;
  return Math.abs(d) < 1 ? 0 : d + flying;
}

/** Quãng còn lệch (px, dọc) của phần tử đang trượt dở. */
const flyingOf = (el: Element): number => {
  if (typeof DOMMatrixReadOnly === 'undefined') return 0;
  const t = getComputedStyle(el).transform;
  return t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0;
};

/**
 * Gắn `ref` trả về vào cụm nút: mỗi khi cây DOM của khối `watch(cụm nút)` đổi (toast thêm/bớt) mà chỗ đứng của cụm nút đổi theo, các CON của cụm
 * nút trượt từ chỗ cũ về chỗ mới (trừ con khớp `skip`: panel nổi `position: fixed` không được nằm trong tổ tiên đang có transform). Đổi cỡ cửa
 * sổ chỉ ghi lại chỗ đứng, không trượt.
 */
export function useSeatSlide<T extends HTMLElement>(watch: (el: T) => Element | null, skip?: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const w = useRef(watch);
  w.current = watch;
  useLayoutEffect(() => {
    const el = ref.current;
    const src = el && w.current(el);
    if (!el || !src || typeof MutationObserver === 'undefined') return;
    let seat = el.offsetTop; // offset* không dính transform đang chạy
    let anims: Animation[] = [];
    const check = (): void => {
      const now = el.offsetTop;
      const kids = [...el.children].filter((c) => !skip || !c.matches(skip));
      const first = kids[0];
      const dy = seatDelta(seat, now, first && anims.some(busy) ? flyingOf(first) : 0);
      seat = now;
      if (dy === 0) return;
      for (const a of anims) a.cancel();
      anims = inkMotionOff() ? [] : kids.flatMap((c) => play(c, seatSlide(dy), SEAT_MS, MIST_EASE) ?? []);
    };
    // callback của MutationObserver chạy trước lần vẽ kế: không có khung nào cụm nút đứng ở chỗ mới mà chưa có transform bù
    const mo = new MutationObserver(check);
    mo.observe(src, { childList: true, subtree: true });
    const onResize = (): void => {
      seat = el.offsetTop;
    };
    window.addEventListener('resize', onResize);
    return () => {
      mo.disconnect();
      window.removeEventListener('resize', onResize);
      for (const a of anims) a.cancel();
    };
  }, [skip]);
  return ref;
}

/**
 * Lớp giữ hình trạng thái CŨ rút dần (mask neo ở mép còn lại, `mask-size` co về 0): trạng thái mới lộ ra theo một vệt loang có mép mềm.
 * Cuối đường thì tan hẳn. Thuần để test.
 */
export function togWash(): Keyframe[] {
  return [
    { opacity: 1, maskSize: `calc(100% + ${SOFT}px) 100%`, easing: INK_EASE },
    { offset: 0.86, opacity: 1, maskSize: 'calc(6% + 0px) 100%' },
    { opacity: 0, maskSize: 'calc(0% + 0px) 100%' },
  ];
}

/** Chữ đổi sắc đúng lúc vệt loang lướt qua giữa nút (vệt đi nhanh ở đầu đường nên mốc đổi sớm hơn nửa thời lượng; đảo sắc bằng filter, như `dockInk`): không có khung nào chữ chìm vào nền. Thuần để test. */
export function togInk(): Keyframe[] {
  const f = (v: number): string => `grayscale(${v}) invert(${v})`;
  return [{ filter: f(1) }, { offset: 0.28, filter: f(1) }, { offset: 0.46, filter: f(0) }, { filter: f(0) }];
}

/** Nút chìm nhẹ lúc tắt: cú chìm "tiêu" của hàng trên cùng, bỏ phần nhạt đi (nút mờ trông như bị khóa). Thuần để test. */
export function togSink(): Keyframe[] {
  return topBump('spend').map(({ opacity: _o, ...k }) => k);
}

/** Nút nhún lúc bật: lún lấy đà → nở quá tay một chút → yên. Thuần để test. */
export function togSettle(): Keyframe[] {
  return [
    { transform: 'translateY(0px) scale(1)' },
    { offset: 0.18, transform: 'translateY(1.5px) scale(0.955)' },
    { offset: 0.6, transform: 'translateY(-0.5px) scale(1.035)' },
    { transform: 'translateY(0px) scale(1)' },
  ];
}

export interface BrushToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-pressed'> {
  on: boolean;
  size?: 's' | 'm' | 'l';
  children: ReactNode;
}

/** Nút cọ bật/tắt (vệt mực ↔ vệt kim tuyến, cùng hình với `BrushButton selected`), "đáp" khi `on` đổi. */
export function BrushToggle({ on, size = 's', className, children, ...rest }: BrushToggleProps) {
  const btn = useRef<HTMLButtonElement | null>(null);
  const wash = useRef<HTMLElement | null>(null);
  const txt = useRef<HTMLSpanElement | null>(null);
  const bloom = useRef<HTMLElement | null>(null);
  const last = useRef(on);
  useLayoutEffect(() => {
    if (last.current === on) return;
    last.current = on;
    if (inkMotionOff()) return;
    const a = [play(wash.current, masked(togWash()), TOG_MS, 'linear'), play(txt.current, togInk(), TOG_MS, 'linear')];
    if (on) {
      a.push(play(btn.current, togSettle(), TOG_MS, MIST_EASE));
      play(bloom.current, oreBloom(), ORE_BLOOM_MS, MIST_EASE, TOG_BLOOM_DELAY_MS); // để chạy hết kể cả khi tắt lại ngay
    } else a.push(play(btn.current, togSink(), TOP_ROLL_MS, 'linear'));
    return () => {
      for (const x of a) x?.cancel();
    };
  }, [on]);
  return (
    <span className={`tm-bw tm-bw-${size} tm-tog`}>
      <i ref={bloom} className="tm-ore-bloom" aria-hidden="true" />
      <button ref={btn} type="button" {...rest} className={['tm tm-brush tm-brush-ink', on && 'is-sel', className].filter(Boolean).join(' ')} aria-pressed={on}>
        <i ref={wash} className="tm-tog-wash" data-was={on ? 'off' : 'on'} aria-hidden="true" />
        <span ref={txt} className="tm-brush-t">{children}</span>
      </button>
    </span>
  );
}
