import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { ORE_BLOOM_MS, masked, oreBloom } from './foot';
import { INK_EASE, MIST_EASE, TOP_GLINT_MS, TOP_ROLL_MS, busy, play, topBump, topGlint, useValuePulse } from './topbar';
import { INK_IN_MS, INK_OUT_MS, inkMotionOff } from './veil';
import './side.css';

/**
 * CỤM NÚT "đáp lại" (vòng tinh chỉnh #16: cụm nút trang chủ ngay trên chân trang), cùng nhịp và cùng cơ chế với dock (`dock.tsx`), hàng trên cùng
 * (`topbar.tsx`: `play`, `busy`, `topBump`) và chân trang (`foot.tsx`: quầng kim `.tm-ore-bloom` + `oreBloom`, FLIP dồn chỗ của toast):
 * - `useSeatSlide`: cụm nút neo theo một khối khác (màn hẹp: neo ngay trên toast của dock) không còn NHẢY chỗ khi khối ấy cao lên / thấp xuống;
 *   bố cục đổi ngay, chỉ phần hình trượt về (FLIP) đúng nhịp dồn chỗ của toast.
 * - `BrushToggle`: nút cọ bật/tắt. BẬT thì kim tuyến LOANG từ trái sang phủ dần vệt mực (lớp `.tm-tog-wash` giữ hình trạng thái CŨ, mask rút dần),
 *   chữ đổi sắc đúng lúc kim lướt qua, quầng kim loãng nở ra rồi tan, nút nhún; TẮT thì kim rút về, nút chìm nhẹ.
 * - lớp `tm-weighty` (side.css): nút cọ / thẻ giấy trong cụm nhấn thì LÚN, rê chuột thì nhấc lên + vành kim sáng theo đúng mép vệt cọ.
 * Vòng #17 (trang Chọn Ải) nói cùng ngôn ngữ ấy:
 * - `JadeToggle`: công tắc hạt ngọc (`JadeSwitch`) "đáp": hạt ngọc TRƯỢT sang, kim tuyến loang theo trên nét mực đúng nhịp `BrushToggle`.
 * - `useSelectPulse`: thẻ vừa được chọn trong một hàng thẻ lún lấy đà rồi nở, vành kim lóe lên rồi lắng về vành kim tĩnh.
 * - `ClaimGlint`: phần thưởng vừa NHẬN: vệt lá vàng quét ngang nút kim cũ rồi nút ấy chìm vào sương, dấu đã nhận nổi lại mờ.
 * Vòng #18 (phần còn lại của trang Chọn Ải), vẫn không thêm cơ chế:
 * - `PulseText`: một con số nằm trong dòng chữ nảy (tăng) / chìm (giảm) bằng chính `useValuePulse` của hàng trên cùng (số Tầng, các số thưởng).
 * - `useSelectPulse(key, false)`: hàng chip chỉ nhún, không vành kim (chip đang chọn đã là vệt kim).
 * - side.css: hạt ngọc của thanh trượt `InkRange` viền kim khi rê / kéo; hàng thẻ đổi cảnh giới nổi lên từ sương bằng `tm-mist-rise` (lớp ở JSX).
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
export function togWash(soft: number = SOFT): Keyframe[] {
  return [
    { opacity: 1, maskSize: `calc(100% + ${soft}px) 100%`, easing: INK_EASE },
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

/** Phần chung của mọi nút bật/tắt: BẬT thì vỏ nhún + quầng kim nở (để chạy hết kể cả khi tắt lại ngay), TẮT thì vỏ chìm nhẹ. Trả animation của vỏ. */
const togBody = (on: boolean, box: Element | null, bloom: Element | null): Animation | null => {
  if (!on) return play(box, togSink(), TOP_ROLL_MS, 'linear');
  play(bloom, oreBloom(), ORE_BLOOM_MS, MIST_EASE, TOG_BLOOM_DELAY_MS);
  return play(box, togSettle(), TOG_MS, MIST_EASE);
};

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
    const a = [play(wash.current, masked(togWash()), TOG_MS, 'linear'), play(txt.current, togInk(), TOG_MS, 'linear'), togBody(on, btn.current, bloom.current)];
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

/** Quãng hạt ngọc trượt (px): bề rộng công tắc 56 − hạt 20 − lề 1 mỗi bên; khớp `--tm-jsw-go` ở side.css. */
export const JADE_GO = 34;
/** Mép mềm của vệt kim trên nét mực của công tắc (px), khớp `--tm-jsw-soft` ở side.css. */
export const JADE_SOFT = 8;

/** Vệt kim LOANG ra từ mép trái (mask nới dần, mép mềm), ngược với `togWash`. Thuần để test. */
export function togFlood(soft: number = SOFT): Keyframe[] {
  return [{ opacity: 1, maskSize: 'calc(0% + 0px) 100%', easing: INK_EASE }, { opacity: 1, maskSize: `calc(100% + ${soft}px) 100%` }];
}

/** Hạt ngọc trượt sang đầu kia: giữa đường dẹt + dài ra như giọt mực kéo, tới nơi quá tay 1,5 px rồi yên. Thuần để test. */
export function jadeSlide(on: boolean): Keyframe[] {
  const at = (x: number, sx = 1, sy = 1): string => `translateX(${x.toFixed(1)}px) scale(${sx}, ${sy})`;
  const [a, b, d] = on ? [0, JADE_GO, 1] : [JADE_GO, 0, -1];
  return [{ transform: at(a) }, { offset: 0.4, transform: at(a + (b - a) * 0.55, 1.16, 0.92) }, { offset: 0.78, transform: at(b + d * 1.5) }, { transform: at(b) }];
}

/** Sắc ngọc của hạt hiện dần lúc bật (giữa đường), nhạt dần lúc tắt. Thuần để test. */
export function jadeTint(on: boolean): Keyframe[] {
  const [a, b] = on ? [0, 1] : [1, 0];
  return [{ opacity: a }, { offset: 0.3, opacity: a }, { offset: 0.7, opacity: b }, { opacity: b }];
}

export interface JadeToggleProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'checked'> {
  checked: boolean;
}

/**
 * Công tắc hạt ngọc "đáp" (cùng `<input type="checkbox" role="switch">` và cùng hình tĩnh với `JadeSwitch`, thêm sợi kim tuyến trên nét mực lúc bật):
 * BẬT thì hạt ngọc trượt sang phải và ngả sắc ngọc, nét mực đậm + kim tuyến loang theo từ trái, quầng kim nở rồi tan, công tắc nhún;
 * TẮT thì hạt trượt về, kim rút về mép trái, công tắc chìm nhẹ. Cùng nhịp `TOG_MS` với `BrushToggle`.
 */
export function JadeToggle({ checked, className, ...rest }: JadeToggleProps) {
  const box = useRef<HTMLSpanElement | null>(null);
  const wash = useRef<HTMLElement | null>(null);
  const bead = useRef<HTMLElement | null>(null);
  const bloom = useRef<HTMLElement | null>(null);
  const last = useRef(checked);
  useLayoutEffect(() => {
    if (last.current === checked) return;
    last.current = checked;
    if (inkMotionOff()) return;
    const a = [
      play(bead.current, jadeSlide(checked), TOG_MS, INK_EASE),
      play(bead.current?.firstElementChild, jadeTint(checked), TOG_MS, 'linear'),
      play(wash.current, masked(checked ? togFlood(JADE_SOFT) : togWash(JADE_SOFT)), TOG_MS, 'linear'),
      togBody(checked, box.current, bloom.current),
    ];
    return () => {
      for (const x of a) x?.cancel();
    };
  }, [checked]);
  return (
    <span ref={box} className="tm-jsw" data-on={checked || undefined}>
      <i ref={bloom} className="tm-ore-bloom" aria-hidden="true" />
      <input type="checkbox" role="switch" {...rest} checked={checked} className={['tm-switch', className].filter(Boolean).join(' ')} />
      <i ref={wash} className="tm-jsw-wash" aria-hidden="true" />
      <i ref={bead} className="tm-jsw-bead" aria-hidden="true"><b /></i>
    </span>
  );
}

/** Vành kim của thẻ đang chọn (drop-shadow theo đúng mép giấy của thẻ): `rim(1, 4, 45)` = vành tĩnh ở side.css. */
const rim = (a: number, b: number, mix: number): string => `drop-shadow(0 0 ${a}px var(--u-tm-gold)) drop-shadow(0 0 ${b}px color-mix(in srgb, var(--u-tm-gold) ${mix}%, transparent))`;
/** Vành kim lóe lên quanh thẻ vừa chọn rồi lắng về vành tĩnh. Thuần để test. */
export function pickRim(): Keyframe[] {
  return [{ filter: rim(0, 0, 0) }, { offset: 0.4, filter: rim(2, 9, 85) }, { filter: rim(1, 4, 45) }];
}

/**
 * Gắn `ref` trả về vào hàng thẻ: mỗi khi `key` (thẻ đang chọn) đổi, thẻ mang `.is-sel` lún lấy đà rồi nở (`togSettle`) và vành kim lóe (`pickRim`; thẻ khóa thì không).
 * Lần dựng đầu không chạy. Animate ở vỏ `.tm-bw` của thẻ nên không tranh `transform` / `filter` với luật ảnh kit của chính thẻ.
 * `rim = false`: chỉ nhún (hàng chip nút cọ: mục đang chọn không có vành kim tĩnh để lắng về).
 */
export function useSelectPulse<T extends HTMLElement>(key: string, rim = true): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const last = useRef(key);
  useLayoutEffect(() => {
    if (last.current === key) return;
    last.current = key;
    const card = ref.current?.querySelector('.is-sel');
    const shell = card?.parentElement;
    if (!card || !shell || inkMotionOff()) return;
    // thẻ khóa vẫn chọn được (xem điều kiện mở) nhưng không mang vành kim: chỉ nhún
    const a = [play(shell, togSettle(), TOG_MS, MIST_EASE), !rim || card.classList.contains('is-lock') ? null : play(shell, pickRim(), TOG_MS * 2, MIST_EASE)];
    return () => {
      for (const x of a) x?.cancel();
    };
  }, [key, rim]);
  return ref;
}

/**
 * Một con số nằm trong dòng chữ (số Tầng, số thưởng mỗi trận): `value` tăng thì nảy lên rồi đáp, giảm thì chìm nhẹ (`useValuePulse` + `topBump`,
 * cùng nhịp con số ở hàng trên cùng). Lần dựng đầu không chạy: đổi NGỮ CẢNH (Ải khác) thì đặt `key` để dựng lại, khỏi nảy nhầm.
 * Lớp `tm-pulse` (side.css) chỉ đặt `display: inline-block` cho transform có hiệu lực; chỗ chiếm của chữ không đổi.
 */
export function PulseText({ value, as: Tag = 'b', className, children, ...rest }: { value: number; as?: 'b' | 'span'; children: ReactNode } & Omit<HTMLAttributes<HTMLElement>, 'children'>) {
  const ref = useValuePulse<HTMLElement>(value);
  return (
    <Tag ref={ref} {...rest} className={['tm-pulse', className].filter(Boolean).join(' ')}>
      {children}
    </Tag>
  );
}

/** Nhận thưởng: vệt lá vàng quét hết (`TOP_GLINT_MS`) rồi chìm vào sương trong hai nhịp "ra" của Vân Mực. */
export const CLAIM_MS = TOP_GLINT_MS + INK_OUT_MS * 2;
/** Mốc (0–1) bắt đầu chìm: lúc vệt lá vàng đã lướt gần hết nút. */
const CLAIM_SINK_AT = Number(((TOP_GLINT_MS * 0.8) / CLAIM_MS).toFixed(3));
/** Đường cong chìm vào sương của `tm-mist-sink` (veil.css). */
const SINK_EASE = 'cubic-bezier(0.5, 0, 0.8, 0.4)';
const REST = { transform: 'translateY(0px) scale(1)', filter: 'blur(0px)' };

/** Bóng nút kim CŨ (lúc còn chờ nhận): đứng yên cho vệt lá vàng quét qua rồi chìm vào sương như `tm-mist-sink`. Thuần để test. */
export function claimGhost(): Keyframe[] {
  return [
    { opacity: 1, ...REST },
    { offset: CLAIM_SINK_AT, opacity: 1, ...REST, easing: SINK_EASE },
    { opacity: 0, transform: 'translateY(8px) scale(0.99)', filter: 'blur(4px)' },
  ];
}

/**
 * Nút thật (đã thành dấu "đã nhận"): rõ nét trên bóng kim lúc vệt lá vàng quét, chìm theo bóng, rồi nổi lại ở độ mờ tĩnh của nút đã nhận
 * (khung cuối không ghi `opacity`: về đúng giá trị CSS). Thuần để test.
 */
export function claimSink(): Keyframe[] {
  const deep = Number((CLAIM_SINK_AT + (1 - CLAIM_SINK_AT) * 0.6).toFixed(3));
  return [
    { opacity: 1, ...REST },
    { offset: CLAIM_SINK_AT, opacity: 1, ...REST, easing: SINK_EASE },
    { offset: deep, opacity: 0.12, transform: 'translateY(5px) scale(0.99)', filter: 'blur(2.5px)', easing: MIST_EASE },
    { ...REST },
  ];
}

/**
 * Bọc MỘT nút cọ nhận thưởng: khi `claimed` chuyển sang true (đang hiện), vệt lá vàng `.tm-cur-glint` quét ngang bóng nút kim cũ, rồi bóng + nút
 * chìm vào sương và dấu đã nhận nổi lại. Dựng sẵn ở trạng thái đã nhận thì không chạy gì.
 */
export function ClaimGlint({ claimed, children }: { claimed: boolean; children: ReactNode }) {
  const box = useRef<HTMLSpanElement | null>(null);
  const ghost = useRef<HTMLElement | null>(null);
  const glint = useRef<HTMLElement | null>(null);
  const last = useRef(claimed);
  useLayoutEffect(() => {
    if (last.current === claimed) return;
    last.current = claimed;
    if (!claimed || inkMotionOff()) return;
    const a = [
      play(ghost.current, claimGhost(), CLAIM_MS, 'linear'),
      play(glint.current, topGlint(), TOP_GLINT_MS, INK_EASE),
      play(box.current?.querySelector('.tm-brush'), claimSink(), CLAIM_MS, 'linear'),
    ];
    return () => {
      for (const x of a) x?.cancel();
    };
  }, [claimed]);
  return (
    <span ref={box} className="tm-claim">
      <i ref={ghost} className="tm-claim-ghost" aria-hidden="true"><i className="tm-cur-glint"><i ref={glint} /></i></i>
      {children}
    </span>
  );
}
