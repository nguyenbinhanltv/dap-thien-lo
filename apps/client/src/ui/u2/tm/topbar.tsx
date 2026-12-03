import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { countUpValue } from './countup';
import { TmIcon, type TmIconName } from './icons';
import { INK_IN_MS, inkMotionOff } from './veil';
import './topbar.css';

/**
 * HÀNG TRÊN CÙNG "đáp lại" (vòng tinh chỉnh #14), cùng nhịp và cùng ngôn ngữ với dock (`dock.tsx`) và Vân Mực (`veil.css`):
 * - Viên tiền tệ (`CurrencyPill`): số TĂNG thì một vệt lá vàng quét ngang thân nét mực (`.tm-cur-glint`), biểu tượng gật, con số được nhấc lên
 *   trong lúc đếm rồi "đáp" xuống có sức nặng khi đếm xong; số GIẢM (tiêu) thì con số chìm nhẹ, không lóe.
 * - Huy hiệu cấp (`RealmChip`): đổi cấp thì một vành mực loang ra từ huy hiệu rồi tan; sang cảnh giới mới thì vành ấy là kim tuyến và loang rộng hơn.
 * - `useValuePulse`: cùng cú nảy/chìm cho một con số bất kỳ (Lực chiến).
 * Mọi thứ chỉ chạy KHI GIÁ TRỊ ĐỔI (không có gì chạy mỗi khung lúc yên), bằng Web Animations trên transform/opacity/filter. Con số đang đếm được
 * ghi thẳng vào nút chữ theo đồng hồ của chính animation ấy: React KHÔNG vẽ lại theo khung, không hẹn giờ, và `pnpm shots idleui --motion 1`
 * dừng animation ở mốc nào thì con số đứng đúng mốc đó. Giảm chuyển động (`inkMotionOff`): không chạy gì, số nhảy thẳng tới đích.
 */

/** Thời lượng đếm + nhấc/đáp của con số, và của vệt lá vàng (= 2 nhịp đóa mực). */
export const TOP_ROLL_MS = 550;
export const TOP_GLINT_MS = INK_IN_MS * 2;
/** Vành mực loang của huy hiệu cấp: đổi cấp / sang cảnh giới mới. */
export const TOP_BLOOM_MS = INK_IN_MS * 2;
export const TOP_BLOOM_REALM_MS = INK_IN_MS * 3;
/** Hai đường cong của bộ Vân Mực cho Web Animations (= `--tm-ink-ease` / `--tm-mist-ease` ở veil.css). */
export const INK_EASE = 'cubic-bezier(0.4, 0.08, 0.3, 1)';
export const MIST_EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const EASE = INK_EASE;
const SETTLE = MIST_EASE;
const GOLD = 'sepia(1) saturate(1.5) hue-rotate(-8deg) brightness(0.9)'; // chữ ngà ngả kim (không màu cứng: lọc từ chính màu chữ)
const PLAIN = 'sepia(0) saturate(1) hue-rotate(0deg) brightness(1)';

/** Hướng đổi của một con số: tăng = nhận, giảm = tiêu, null = không đổi (hoặc không phải số hữu hạn). Thuần để test. */
export function topChange(from: number, to: number): 'gain' | 'spend' | null {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return null;
  return to > from ? 'gain' : 'spend';
}

/**
 * Khung hình của con số khi đổi. Nhận: lún lấy đà → nhấc lên, ngả kim trong lúc đếm → đáp xuống quá tay một chút rồi yên (đúng lúc đếm xong).
 * Tiêu: chìm + nhạt rồi về. Thuần để test.
 */
export function topBump(kind: 'gain' | 'spend'): Keyframe[] {
  if (kind === 'spend')
    return [
      { transform: 'translateY(0px) scale(1)', opacity: 1 },
      { offset: 0.3, transform: 'translateY(2px) scale(0.94)', opacity: 0.62 },
      { offset: 0.7, transform: 'translateY(0.5px) scale(0.99)', opacity: 0.9 },
      { transform: 'translateY(0px) scale(1)', opacity: 1 },
    ];
  return [
    { transform: 'translateY(0px) scale(1)', filter: PLAIN },
    { offset: 0.1, transform: 'translateY(1.5px) scale(0.95)', filter: PLAIN },
    { offset: 0.34, transform: 'translateY(-2.5px) scale(1.13)', filter: GOLD },
    { offset: 0.76, transform: 'translateY(-1.5px) scale(1.09)', filter: GOLD },
    { offset: 0.9, transform: 'translateY(1px) scale(0.97)', filter: PLAIN },
    { transform: 'translateY(0px) scale(1)', filter: PLAIN },
  ];
}

/** Vệt lá vàng quét từ trái sang phải thân viên tiền (dải nghiêng rộng 46% thân): hiện nhanh, lướt, tan ở mép phải. Thuần để test. */
export function topGlint(): Keyframe[] {
  return [
    { transform: 'translateX(-110%) skewX(-18deg)', opacity: 0 },
    { offset: 0.16, transform: 'translateX(-60%) skewX(-18deg)', opacity: 1 },
    { offset: 0.8, transform: 'translateX(190%) skewX(-18deg)', opacity: 0.85 },
    { transform: 'translateX(240%) skewX(-18deg)', opacity: 0 },
  ];
}

/** Vành mực loang ra từ huy hiệu cấp rồi tan (`realm` = sang cảnh giới mới: loang rộng hơn). Thuần để test. */
export function topBloom(realm: boolean): Keyframe[] {
  const end = realm ? 2.7 : 1.9;
  return [
    { transform: 'scale(0.82)', opacity: 0, filter: 'blur(0px)' },
    { offset: 0.14, transform: 'scale(1)', opacity: realm ? 1 : 0.85, filter: 'blur(0px)' },
    { offset: 0.6, transform: `scale(${(1 + (end - 1) * 0.72).toFixed(2)})`, opacity: realm ? 0.62 : 0.48, filter: 'blur(0.8px)' },
    { transform: `scale(${end})`, opacity: 0, filter: 'blur(3px)' },
  ];
}

/** Biểu tượng gật một cái khi nhận (viên tiền, thanh Khoáng). Thuần để test. */
export function topNod(): Keyframe[] {
  return [{ transform: 'rotate(0deg) scale(1)' }, { offset: 0.3, transform: 'rotate(-9deg) scale(1.16)' }, { offset: 0.7, transform: 'rotate(4deg) scale(1.04)' }, { transform: 'rotate(0deg) scale(1)' }];
}

/** Phát một Web Animation (null = không có phần tử / môi trường không hỗ trợ). Dùng chung cho hàng trên cùng và chân trang (`foot.tsx`). */
export const play = (el: Element | null | undefined, frames: Keyframe[], duration: number, easing: string = EASE, delay = 0): Animation | null =>
  el && typeof el.animate === 'function' ? el.animate(frames, { duration, easing, delay }) : null;
/** Animation còn đang chạy (chưa xong, chưa hủy). */
export const busy = (a: Animation | null): boolean => !!a && a.playState !== 'finished' && a.playState !== 'idle';

/**
 * Cú nảy (tăng) / chìm (giảm) của phần tử `ref` mỗi khi `value` đổi; lần dựng đầu không chạy. `onChange` được gọi cùng lúc với hướng đổi và
 * animation vừa phát (null = không phát được). Trả về chính `ref` để gắn vào phần tử.
 */
export function useValuePulse<T extends HTMLElement>(value: number, onChange?: (kind: 'gain' | 'spend', from: number, anim: Animation | null) => (() => void) | void): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const last = useRef(value);
  const cb = useRef(onChange);
  cb.current = onChange;
  useLayoutEffect(() => {
    const from = last.current;
    last.current = value;
    const kind = topChange(from, value);
    if (!kind || inkMotionOff()) return;
    const anim = play(ref.current, topBump(kind), TOP_ROLL_MS, 'linear');
    return cb.current?.(kind, from, anim) ?? undefined;
  }, [value]);
  return ref;
}

/** Thanh tiền tệ: vệt cọ + biểu tượng + nhãn + số + nút ＋ ("Cách Lấy"). Có `amount` + `format` thì số đếm và viên tiền "đáp" khi đổi. */
export function CurrencyPill({ icon, label, value, amount, format, onPlus, plusLabel }: { icon: TmIconName; label: string; value: string; amount?: number; format?: (n: number) => string; onPlus?: () => void; plusLabel: string }) {
  return (
    <span className="tm tm-cur">
      {amount !== undefined && format ? (
        <LiveAmount icon={icon} label={label} amount={amount} format={format} />
      ) : (
        <>
          <span className="tm-cur-i"><TmIcon name={icon} size={16} /></span>
          <span className="tm-cur-l">{label}</span>
          <b className="tm-cur-v">{value}</b>
        </>
      )}
      {onPlus && (
        <button type="button" className="tm-cur-p" onClick={onPlus} aria-label={plusLabel} title={plusLabel}>
          <TmIcon name="plus" size={14} />
        </button>
      )}
    </span>
  );
}

/**
 * Ruột "sống" của viên tiền: số đếm lên/xuống khi đổi (trình đọc màn hình luôn nghe số đích, không nghe số đang nhảy), lóe lá vàng khi tăng.
 * React chỉ vẽ lại khi `amount` đổi; trong lúc đếm, chữ được ghi thẳng vào nút chữ React đang giữ (`nodeValue`), tiến độ đọc từ `currentTime`
 * của animation nhấc/đáp nên hai thứ luôn khớp nhau và dừng được cùng nhau.
 */
function LiveAmount({ icon, label, amount, format }: { icon: TmIconName; label: string; amount: number; format: (n: number) => string }) {
  const glint = useRef<HTMLElement | null>(null);
  const ico = useRef<HTMLSpanElement | null>(null);
  const text = useRef<HTMLSpanElement | null>(null);
  const sweep = useRef<Animation | null>(null);
  /** Số đang hiện (giữa chừng một lần đếm thì lần sau đếm tiếp từ đây). */
  const shown = useRef(amount);
  const fmt = useRef(format);
  fmt.current = format;
  const num = useValuePulse<HTMLElement>(amount, (kind, _from, anim) => {
    const node = text.current?.firstChild;
    const from = shown.current;
    if (!anim || !node) {
      shown.current = amount;
      return;
    }
    if (kind === 'gain') {
      // đang quét dở thì để vệt ấy đi hết (tiền về dồn dập không làm viên tiền nháy liên hồi)
      if (!busy(sweep.current)) sweep.current = play(glint.current, topGlint(), TOP_GLINT_MS);
      play(ico.current?.firstElementChild, topNod(), TOP_ROLL_MS, SETTLE);
    }
    let raf = 0;
    const write = (): void => {
      const t = anim.playState === 'finished' ? TOP_ROLL_MS : Number(anim.currentTime ?? 0);
      shown.current = countUpValue(from, amount, t / TOP_ROLL_MS);
      const s = fmt.current(shown.current);
      if (node.nodeValue !== s) node.nodeValue = s;
      if (t < TOP_ROLL_MS) raf = requestAnimationFrame(write);
    };
    write(); // trước lần vẽ đầu: không lộ số đích rồi mới giật về số cũ
    return () => {
      cancelAnimationFrame(raf);
      anim.cancel();
    };
  });
  // Giảm chuyển động / không có Web Animations: không đếm, số hiện luôn là đích.
  useLayoutEffect(() => {
    if (inkMotionOff()) shown.current = amount;
  }, [amount]);
  return (
    <>
      <i className="tm-cur-glint" aria-hidden="true"><i ref={glint} /></i>
      <span ref={ico} className="tm-cur-i"><TmIcon name={icon} size={16} /></span>
      <span className="tm-cur-l">{label}</span>
      <b ref={num} className="tm-cur-v" aria-label={format(amount)}>
        <span ref={text} aria-hidden="true">{format(amount)}</span>
      </b>
    </>
  );
}

/**
 * Huy hiệu cấp ở hàng trên cùng (vòng mực như `InkRing`): đổi cấp thì vành mực loang ra rồi tan và con số nảy; `realm` (đại cảnh giới: tên hoặc số thứ tự) đổi cùng lúc
 * thì vành là kim tuyến, loang rộng hơn. Lần dựng đầu không chạy. `badge` (tùy chọn) = huy hiệu đại cảnh giới nhỏ ở góc dưới phải (tranh do bên gọi đưa).
 */
export function RealmChip({ level, realm, size = 44, badge }: { level: number; realm: string | number; size?: number; badge?: ReactNode }) {
  const bloom = useRef<HTMLElement | null>(null);
  const seen = useRef(realm);
  const num = useValuePulse<HTMLElement>(level, () => {
    const up = seen.current !== realm;
    const el = bloom.current;
    if (!el) return;
    el.classList.toggle('is-realm', up);
    play(el, topBloom(up), up ? TOP_BLOOM_REALM_MS : TOP_BLOOM_MS, SETTLE);
  });
  useLayoutEffect(() => {
    seen.current = realm; // sau effect của `useValuePulse` trong cùng lần vẽ: lần đổi cấp vừa rồi đã kịp so với cảnh giới cũ
  }, [realm]);
  return (
    <span className="tm tm-ring tm-chip" style={{ width: size, height: size }}>
      <i ref={bloom} className="tm-chip-bloom" aria-hidden="true" />
      <b ref={num}>{level}</b>
      {badge && <i className="tm-chip-badge" aria-hidden="true">{badge}</i>}
    </span>
  );
}
