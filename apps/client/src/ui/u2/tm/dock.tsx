import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TmIcon, type TmIconName } from './icons';
import { INK_IN_MS, inkMotionOff } from './veil';
import './dock.css';

/**
 * THANH DOCK "đáp cú bấm" (vòng tinh chỉnh #13), cùng nhịp đóa mực Vân Mực (`veil.css`):
 * - MỘT mảng ngà dùng chung (`.tm-tab-plate`, vẫn là ảnh `tab_sel` của kit) trượt sang tab mới, giữa đường kéo dài ra như nét mực rồi co lại;
 *   chỗ cũ để lại một bóng ngà nhòe tan (`.tm-tab-plate-ghost`).
 * - Các tab dồn chỗ bằng FLIP (bố cục đổi NGAY, phần hình trượt từ chỗ cũ về chỗ mới bằng transform), biểu tượng vừa bấm nhún xuống rồi nảy về,
 *   chữ/biểu tượng đổi sắc ĐÚNG lúc mảng ngà lướt tới hoặc rời đi (`dockInk`, đảo sắc bằng filter): không có khung nào chữ mực nằm trên dải mực
 *   hay chữ ngà nằm trên mảng ngà, kể cả các tab nằm giữa đường trượt.
 * - Tab khóa: lắc ngắn "mực không thấm" (không đỏ). Chấm Báo của tab vừa mở tan ra (`.tm-dot.is-gone`, dock.css).
 * Chỉ transform/opacity/filter qua Web Animations (nên `pnpm shots idleui --motion 1` dừng được đúng mốc); trạng thái thật đổi ngay trong cú bấm,
 * không hẹn giờ, không chặn thao tác. Giảm chuyển động (`inkMotionOff`): không chạy gì, mảng ngà chỉ đổi chỗ.
 */

/** Thời lượng trượt của mảng ngà = thời lượng đóa mực loang của trang (cùng nhịp). */
export const DOCK_MS = INK_IN_MS;
const EASE = 'cubic-bezier(0.4, 0.08, 0.3, 1)'; // = --tm-ink-ease
const SETTLE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'; // = --tm-mist-ease

export interface BrushTab {
  id: string;
  label: string;
  /** Dòng phụ dưới nhãn (vd. "Ải 3 · T4"). */
  sub?: string;
  icon: TmIconName;
  locked?: boolean;
  /** Lý do khóa (tooltip, đã i18n). */
  lockReason?: string;
  dot?: boolean;
  dotLabel?: string;
}

const cx = (...a: (string | false | undefined | null)[]): string => a.filter(Boolean).join(' ');

/** Khung hình của mảng ngà khi trượt `dx` px (từ chỗ cũ về 0) trên mảng rộng `w` px: giữa đường kéo dài theo quãng trượt (tối đa 22%) và dẹt nhẹ. Thuần để test. */
export function dockSlide(dx: number, w: number): Keyframe[] {
  const stretch = w > 0 ? Math.min(0.22, (Math.abs(dx) / w) * 0.11) : 0;
  const back = dx === 0 ? 0 : -Math.sign(dx) * 1.5;
  return [
    { transform: `translateX(${dx.toFixed(1)}px) scale(1, 1)` },
    { offset: 0.48, transform: `translateX(${(dx * 0.4).toFixed(1)}px) scale(${(1 + stretch).toFixed(3)}, 0.94)` },
    { offset: 0.84, transform: `translateX(${back}px) scale(1, 1.025)` },
    { transform: 'translateX(0px) scale(1, 1)' },
  ];
}

/** Tiến độ (0..1 của animation) lúc mảng ngà đi được phần `f` quãng đường: nghịch đảo các mốc của `dockSlide` (48% thời gian đi 60%, 84% tới nơi). */
const slideAt = (f: number): number => (f >= 1 ? 2 : f <= 0.6 ? (f / 0.6) * 0.48 : 0.48 + ((f - 0.6) / 0.4) * 0.36);
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * Đảo sắc ruột một tab theo mảng ngà đang trượt, để chữ luôn tương phản với nền ngay dưới nó. `c` = vị trí tâm tab trên quãng trượt
 * (0 = chỗ cũ của mảng ngà, 1 = chỗ mới), `h` = nửa bề rộng mảng ngà theo cùng đơn vị. `kind`: 'to' = tab vừa chọn (ruột đã là mực: đảo cho tới khi
 * mảng ngà tới), 'from' = tab vừa bỏ chọn và 'mid' = tab nằm giữa đường (ruột ngà: đảo trong lúc mảng ngà phủ lên). Thuần để test.
 */
export function dockInk(c: number, h: number, kind: 'to' | 'from' | 'mid'): Keyframe[] {
  const d = 0.07;
  const a = kind === 'from' ? -1 : slideAt(c - h);
  const b = kind === 'to' ? 2 : slideAt(c + h);
  return Array.from(Array(13), (_, i) => {
    const p = i / 12;
    const on = clamp01((p - (a - d)) / (2 * d)) * clamp01((b + d - p) / (2 * d));
    const v = (kind === 'to' ? 1 - on : on).toFixed(2);
    return { offset: p, filter: `grayscale(${v}) invert(${v})` };
  });
}

/** Tab vừa mở có Chấm Báo cần tan không: `before` = các tab đang có chấm ở lần vẽ trước (id nối bằng dấu phẩy). Thuần để test. */
export function dockDotGone(before: string, from: string, to: string): string | null {
  return from !== to && before.split(',').includes(to) ? to : null;
}

const play = (el: Element | null | undefined, frames: Keyframe[], duration: number, easing: string = EASE): void => {
  if (el && typeof el.animate === 'function') el.animate(frames, { duration, easing });
};
/** Biểu tượng nhún: chìm xuống rồi nảy về; `from` = tỉ lệ lúc đầu (tab vừa được chọn lớn lên từ cỡ 20 lên 24). */
const dip = (el: Element | null, from: number): void =>
  play(
    el,
    [
      { transform: `translateY(0px) scale(${from.toFixed(3)})` },
      { offset: 0.36, transform: `translateY(3px) scale(${Math.min(from + 0.05, 0.92).toFixed(3)})` },
      { offset: 0.72, transform: 'translateY(-1.5px) scale(1.07)' },
      { transform: 'translateY(0px) scale(1)' },
    ],
    DOCK_MS,
    SETTLE,
  );
/** Tab khóa: lắc tắt dần + ổ khóa nghiêng, "mực không thấm". */
const refuse = (btn: Element): void => {
  play(btn, [0, -6, 5, -3.5, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 260, 'ease-out');
  play(btn.querySelector('.tm-tab-i'), [0, -11, 8, -4, 0].map((r) => ({ transform: `rotate(${r}deg)` })), 260, 'ease-out');
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Thanh tab dải cọ: tab chọn phóng to trên mảng ngà xiên; tab khóa có ổ khóa; chấm báo. */
export function BrushTabBar({ tabs, value, onChange, label }: { tabs: BrushTab[]; value: string; onChange: (id: string) => void; label: string }) {
  const nav = useRef<HTMLElement | null>(null);
  const plate = useRef<HTMLElement | null>(null);
  const ghost = useRef<HTMLElement | null>(null);
  const box = useRef<Box | null>(null);
  const mids = useRef(new Map<string, number>());
  const last = useRef(value);
  const tap = useRef<string | null>(null);
  const [ready, setReady] = useState(false);

  // Chấm Báo của tab vừa mở: giữ lại để tan (tính ngay lúc render, như `usePresence`), tới lần đổi tab sau mới gỡ.
  const dotKey = tabs.filter((t) => t.dot && !t.locked && t.id !== value).map((t) => t.id).join(',');
  const [seen, setSeen] = useState<{ value: string; dotKey: string; gone: string | null }>({ value, dotKey, gone: null });
  if (seen.value !== value || seen.dotKey !== dotKey) setSeen({ value, dotKey, gone: seen.value !== value ? dockDotGone(seen.dotKey, seen.value, value) : seen.gone });

  /** Đặt mảng ngà đúng khung tab đang chọn (đo bằng offset*: không dính transform đang chạy). Trả khung mới, null = không có tab chọn. */
  const place = (): Box | null => {
    const n = nav.current;
    const btn = n?.querySelector<HTMLElement>('.tm-tab.is-sel');
    const wrap = btn?.parentElement;
    if (!n || !btn || !wrap) return null;
    const b = { x: wrap.offsetLeft + btn.offsetLeft, y: wrap.offsetTop + btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight };
    const o = box.current;
    if (o && o.x === b.x && o.y === b.y && o.w === b.w && o.h === b.h) return o; // không đổi: không ghi style
    for (const el of [plate.current, ghost.current]) {
      if (!el) continue;
      el.style.left = `${b.x}px`;
      el.style.top = `${b.y}px`;
      el.style.width = `${b.w}px`;
      el.style.height = `${b.h}px`;
    }
    return b;
  };
  const wraps = (): HTMLElement[] => [...(nav.current?.querySelectorAll<HTMLElement>('.tm-bw-tab') ?? [])];
  const remember = (): void => {
    for (const w of wraps()) mids.current.set(w.dataset.tab ?? '', w.offsetLeft + w.offsetWidth / 2);
  };

  useLayoutEffect(() => {
    const old = box.current;
    const now = place();
    box.current = now;
    if (now && !ready) setReady(true);
    const from = last.current;
    last.current = value;
    if (from !== value) tap.current = null; // cú bấm đã đổi tab: phần nhún do đoạn dưới lo
    if (from !== value && old && now && !inkMotionOff()) {
      const dx = old.x + old.w / 2 - (now.x + now.w / 2);
      play(plate.current, dockSlide(dx, now.w), DOCK_MS);
      play(
        ghost.current,
        [
          { opacity: 0.22, transform: `translateX(${dx.toFixed(1)}px) scaleX(1)`, filter: 'blur(0px)' },
          { opacity: 0, transform: `translateX(${(dx * 0.86).toFixed(1)}px) scaleX(1.12)`, filter: 'blur(5px)' },
        ],
        DOCK_MS - 40,
        'ease-out',
      );
      for (const w of wraps()) {
        const id = w.dataset.tab ?? '';
        const was = mids.current.get(id);
        const d = was === undefined ? 0 : was - (w.offsetLeft + w.offsetWidth / 2);
        if (Math.abs(d) > 0.5) play(w, [{ transform: `translateX(${d.toFixed(1)}px)` }, { transform: 'translateX(0px)' }], DOCK_MS);
        const btn = w.querySelector('.tm-tab');
        const mid = w.offsetLeft + w.offsetWidth / 2;
        const c = dx === 0 ? 1 : (mid - (old.x + old.w / 2)) / -dx;
        const h = dx === 0 ? 1 : now.w / 2 / Math.abs(dx);
        if (id === value) {
          dip(w.querySelector('.tm-tab-i'), 20 / 24);
          play(btn, dockInk(1, h, 'to'), DOCK_MS);
        } else if (id === from) {
          play(w.querySelector('.tm-tab-i'), [{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], DOCK_MS, SETTLE);
          play(btn, dockInk(0, h, 'from'), DOCK_MS);
        } else if (c > 0 && c < 1) play(btn, dockInk(c, h, 'mid'), DOCK_MS);
      }
    }
    remember();
  });

  // Đổi cỡ (xoay máy, ảnh kit vừa nạp làm thanh cao lên, dòng phụ dài ra): đặt lại mảng ngà, không chuyển động.
  useEffect(() => {
    const n = nav.current;
    if (!n || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      box.current = place();
      remember();
    });
    ro.observe(n);
    for (const b of n.querySelectorAll('.tm-tab')) ro.observe(b);
    return () => ro.disconnect();
    // `place`/`remember` chỉ đọc ref: chỉ cần gắn lại khi số tab đổi
  }, [tabs.length]);

  const onTap = (t: BrushTab, btn: HTMLElement): void => {
    if (inkMotionOff()) {
      if (!t.locked) onChange(t.id);
      return;
    }
    if (t.locked) return refuse(btn);
    tap.current = t.id;
    onChange(t.id);
    // Cú bấm không đổi tab (bấm lại tab trang chủ): vẫn nhún để thanh "đáp" lại. Đổi tab thì effect ở trên đã nhận `tap` trước microtask này.
    queueMicrotask(() => {
      if (tap.current !== t.id) return;
      tap.current = null;
      dip(btn.querySelector('.tm-tab-i'), 1);
    });
  };

  return (
    <nav ref={nav} className={cx('tm tm-tabbar', ready && 'has-plate')} aria-label={label}>
      {tabs.map((t) => {
        const on = t.id === value;
        const gone = on && seen.gone === t.id;
        const said = !gone && !!t.dotLabel;
        return (
          <span key={t.id} data-tab={t.id} className={cx('tm-bw tm-bw-tab', on && 'is-on')}>
            <button type="button" className={cx('tm-tab', on && 'is-sel', t.locked && 'is-lock')} aria-current={on ? 'page' : undefined} aria-disabled={t.locked || undefined} title={t.locked ? t.lockReason : undefined} onClick={(e) => onTap(t, e.currentTarget)}>
              <span className="tm-tab-i"><TmIcon name={t.locked ? 'lock' : t.icon} size={on ? 24 : 20} /></span>
              <span className="tm-tab-t">{t.label}</span>
              {t.sub && <small className="tm-tab-s">{t.sub}</small>}
            </button>
            {((t.dot && !t.locked && !on) || gone) && <i className={cx('tm-dot', gone && 'is-gone')} role={said ? 'img' : undefined} aria-label={said ? t.dotLabel : undefined} aria-hidden={said ? undefined : true} />}
          </span>
        );
      })}
      {/* mảng ngà nằm CUỐI (thứ tự tab trong DOM không đổi), vẽ dưới các tab nhờ z-index âm trong ngữ cảnh xếp lớp của thanh */}
      <i ref={ghost} className="tm-tab-plate tm-tab-plate-ghost" aria-hidden="true" />
      <i ref={plate} className="tm-tab-plate" aria-hidden="true" />
    </nav>
  );
}
