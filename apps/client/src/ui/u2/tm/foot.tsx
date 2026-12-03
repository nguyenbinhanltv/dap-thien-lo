import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TmIcon } from './icons';
import { INK_EASE, MIST_EASE, TOP_GLINT_MS, TOP_ROLL_MS, play, topGlint, topNod, useValuePulse } from './topbar';
import { INK_IN_MS, inkMotionOff } from './veil';
import './foot.css';

/**
 * CHÂN TRANG "sống" (vòng tinh chỉnh #15): thanh Khoáng và toast nhắc việc ngay trên dock, cùng nhịp và cùng cơ chế với hàng trên cùng
 * (`topbar.tsx`: `useValuePulse`, vệt lá vàng `.tm-cur-glint` + `topGlint`, cú gật `topNod`) và bộ Vân Mực (`veil.css`: `tm-mist-rise` / `tm-mist-sink`).
 * - `ThanhKhoang`: Khoáng VỀ thì nét cọ kim DÂNG tới mức mới (mask của nét cọ nới ra: nét cọ được lộ dần chứ không bị kéo giãn), đầu nét có một
 *   giọt mực ướt chạy theo rồi khô, dâng quá tay một chút rồi lắng; con số nảy như viên tiền. Lần đầu chạm mức ĐỦ để luyện: một vệt lá vàng quét
 *   ngang thân thanh + quầng kim loãng nở ra rồi tan (một lần; Chấm Báo vẫn như cũ). Tiêu Khoáng: nét cọ rút êm, con số chìm.
 * - `TmToasts`: toast nổi lên từ sương, hết hạn / bị bấm thì CHÌM lại vào sương (giữ thêm đúng một nhịp "ra" rồi mới gỡ, không hẹn giờ: gỡ khi
 *   animation kết thúc), các toast còn lại trượt dồn chỗ.
 * Chỉ chạy KHI GIÁ TRỊ ĐỔI, bằng Web Animations / lớp CSS trên transform / opacity / filter / mask; React không vẽ lại theo khung.
 * Giảm chuyển động (`inkMotionOff`): không chạy gì, thanh và toast đổi thẳng.
 */

/** Nét cọ dâng + giọt mực đầu nét: cùng thời lượng với cú nảy của con số. */
export const ORE_RISE_MS = TOP_ROLL_MS;
/** Lóe kim + quầng kim khi vừa đủ: chờ nét cọ dâng gần tới nơi rồi mới lóe. */
export const ORE_READY_DELAY_MS = Math.round(ORE_RISE_MS * 0.55);
export const ORE_BLOOM_MS = INK_IN_MS * 3;
/** Mép mềm ở đầu nét cọ (px), khớp `--tm-ore-soft` ở foot.css. */
const SOFT = 5;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** Tỉ lệ lấp của thanh Khoáng (0–1). Thuần để test. */
export function oreFill(have: number, need: number): number {
  return need > 0 && Number.isFinite(have) ? clamp01(have / need) : 0;
}

/** `mask-size` của nét cọ ở tỉ lệ `f`: phần đặc dài đúng `f`, cộng mép mềm (cùng công thức với luật tĩnh ở foot.css). Thuần để test. */
export function oreSize(f: number): string {
  return `calc(${(f * 100).toFixed(2)}% + ${(f * SOFT).toFixed(2)}px) 100%`;
}

/** Quãng dâng quá tay (theo tỉ lệ thanh): càng dâng nhiều càng quá tay, tối đa 5%. */
const over = (from: number, to: number): number => Math.min(0.05, Math.max(0, to - from) * 0.3);

/**
 * Khung hình của nét cọ (thuộc tính `maskSize`). Nhận: dâng → quá tay một chút → lắng về đúng mức. Tiêu: rút êm một mạch. Thuần để test.
 */
export function oreRise(kind: 'gain' | 'spend', from: number, to: number): Keyframe[] {
  if (kind === 'spend') return [{ maskSize: oreSize(from), easing: INK_EASE }, { maskSize: oreSize(to) }];
  const o = over(from, to);
  return [
    { maskSize: oreSize(from), easing: INK_EASE },
    { offset: 0.66, maskSize: oreSize(to + o), easing: 'ease-out' },
    { offset: 0.86, maskSize: oreSize(to - o * 0.35), easing: 'ease-in-out' },
    { maskSize: oreSize(to) },
  ];
}

/** Giọt mực ướt ở đầu nét: hiện ra ở mức cũ, chạy theo đầu nét (cùng mốc với `oreRise`), tới nơi thì loang rộng + nhòe + khô. Thuần để test. */
export function oreTip(from: number, to: number): Keyframe[] {
  const o = over(from, to);
  const at = (f: number, s: number): string => `translateX(${(clamp01(f) * 100).toFixed(2)}%) scale(${s})`;
  return [
    { transform: at(from, 0.5), opacity: 0, filter: 'blur(0px)', easing: INK_EASE },
    { offset: 0.1, transform: at(from + (to - from) * 0.04, 1), opacity: 1, filter: 'blur(0px)', easing: INK_EASE },
    { offset: 0.66, transform: at(to + o, 1.15), opacity: 1, filter: 'blur(0px)', easing: 'ease-out' },
    { offset: 0.86, transform: at(to - o * 0.35, 1.3), opacity: 0.7, filter: 'blur(0.6px)' },
    { transform: at(to, 1.9), opacity: 0, filter: 'blur(2.5px)' },
  ];
}

/** Quầng kim loãng nở ra quanh thanh rồi tan (lúc vừa đủ Khoáng). Thuần để test. */
export function oreBloom(): Keyframe[] {
  return [
    { transform: 'scale(0.9, 0.55)', opacity: 0, filter: 'blur(3px)' },
    { offset: 0.24, transform: 'scale(1, 1)', opacity: 0.9, filter: 'blur(4px)' },
    { offset: 0.6, transform: 'scale(1.03, 1.22)', opacity: 0.45, filter: 'blur(5px)' },
    { transform: 'scale(1.06, 1.5)', opacity: 0, filter: 'blur(8px)' },
  ];
}

/** Trình duyệt chỉ có `-webkit-mask-size`: đổi khóa khung hình sang tên ấy. */
const maskKey = (): 'maskSize' | 'webkitMaskSize' => (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && !CSS.supports('mask-size', '1px') ? 'webkitMaskSize' : 'maskSize');
/** Khung hình có `maskSize` theo đúng tên thuộc tính trình duyệt hiểu (dùng chung với `side.tsx`). */
export const masked = (frames: Keyframe[]): Keyframe[] => {
  const k = maskKey();
  return k === 'maskSize' ? frames : frames.map(({ maskSize, ...rest }) => ({ ...rest, [k]: maskSize }));
};

/** Thanh Khoáng luôn hiện trên thanh dưới ở mọi trang; bấm → Luyện Bảo. Chấm Báo khi đủ Khoáng để luyện. `icon` (tùy chọn) thay icon mực `ore` (tranh Khoáng theo bậc). */
export function ThanhKhoang({ name, have, need, ready, readyLabel, onClick, icon }: { name: string; have: number; need: number; ready?: boolean; readyLabel?: string; onClick?: () => void; icon?: ReactNode }) {
  const max = Math.max(1, need);
  const f = oreFill(have, max);
  const full = have >= max;
  const text = `${name} ${have}/${need}`;
  const fill = useRef<HTMLElement | null>(null);
  const tip = useRef<HTMLElement | null>(null);
  const glint = useRef<HTMLElement | null>(null);
  const bloom = useRef<HTMLElement | null>(null);
  const ico = useRef<HTMLSpanElement | null>(null);
  /** Mức + trạng thái "đủ" của lần vẽ trước (đọc trong effect của `useValuePulse`, ghi lại ngay sau đó). */
  const was = useRef({ f, full });
  const num = useValuePulse<HTMLElement>(have, (kind) => {
    const from = was.current.f;
    const rise = play(fill.current, masked(oreRise(kind, from, f)), ORE_RISE_MS, 'linear');
    if (kind === 'spend') return () => rise?.cancel();
    const bead = play(tip.current, oreTip(from, f), ORE_RISE_MS, 'linear');
    play(ico.current?.firstElementChild, topNod(), TOP_ROLL_MS, MIST_EASE);
    if (full && !was.current.full) {
      // vừa ĐỦ để luyện: lóe một lần (để chạy hết kể cả khi Khoáng về tiếp)
      play(glint.current, topGlint(), TOP_GLINT_MS, INK_EASE, ORE_READY_DELAY_MS);
      play(bloom.current, oreBloom(), ORE_BLOOM_MS, MIST_EASE, ORE_READY_DELAY_MS);
    }
    return () => {
      rise?.cancel();
      bead?.cancel();
    };
  });
  useLayoutEffect(() => {
    was.current = { f, full }; // sau effect của `useValuePulse` trong cùng lần vẽ
  }, [f, full]);
  const inner = (
    <>
      <i className="tm-cur-glint" aria-hidden="true"><i ref={glint} /></i>
      <span ref={ico} className="tm-ore-i">{icon ?? <TmIcon name="ore" size={16} />}</span>
      <span className="tm-ore-n">{name}</span>
      <div className="tm tm-bar tm-bar-gold tm-ore-bar" role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(have)} style={{ '--tm-ore-f': f.toFixed(4) } as CSSProperties}>
        <i ref={fill} />
        <em ref={tip} className="tm-ore-tip" aria-hidden="true" />
      </div>
      <b ref={num} className="tm-ore-v">{have}/{need}</b>
    </>
  );
  return (
    <span className="tm-bw tm-bw-ore">
      <i ref={bloom} className="tm-ore-bloom" aria-hidden="true" />
      {onClick ? (
        <button type="button" className="tm tm-ore" data-full={full || undefined} onClick={onClick} title={text}>{inner}</button>
      ) : (
        <div className="tm tm-ore" data-full={full || undefined}>{inner}</div>
      )}
      {ready && <i className="tm-dot" role={readyLabel ? 'img' : undefined} aria-label={readyLabel} aria-hidden={readyLabel ? undefined : true} />}
    </span>
  );
}

/** Toast đang rời: giữ lại chữ + chỗ đứng cũ (`at`) cho tới khi lớp "ra" chạy xong. */
export interface ToastGhost {
  key: string;
  text: string;
  at: number;
}
export interface ToastRow {
  key: string;
  text: string;
  leaving: boolean;
}
type ToastItem = { key: string; text: string };
const NONE: readonly ToastItem[] = [];

/**
 * Danh sách toast đang rời sau khi danh sách sống đổi từ `prev` sang `next`: cái vừa bị gỡ được giữ lại ở chỗ cũ, cái đang rời mà hiện lại
 * (cùng khóa) thì thôi rời. Giảm chuyển động: không giữ gì. Thuần để test.
 */
export function toastGone(prev: readonly ToastItem[], next: readonly ToastItem[], gone: readonly ToastGhost[], motionOff: boolean): ToastGhost[] {
  if (motionOff) return [];
  const live = new Set(next.map((t) => t.key));
  const kept = gone.filter((g) => !live.has(g.key));
  const left = prev.flatMap((t, at) => (live.has(t.key) || kept.some((g) => g.key === t.key) ? [] : [{ key: t.key, text: t.text, at }]));
  return [...kept, ...left];
}

/** Hàng để vẽ: toast sống theo thứ tự, toast đang rời chen lại đúng chỗ cũ (không vượt cuối danh sách). Thuần để test. */
export function toastRows(live: readonly ToastItem[], gone: readonly ToastGhost[]): ToastRow[] {
  const rows: ToastRow[] = live.map((t) => ({ key: t.key, text: t.text, leaving: false }));
  for (const g of [...gone].sort((a, b) => a.at - b.at)) rows.splice(Math.min(g.at, rows.length), 0, { key: g.key, text: g.text, leaving: true });
  return rows;
}

/**
 * Danh sách toast (mép dưới): `onPick` khi bấm. Vùng `aria-live` lịch sự, không chặn thao tác. Toast mới nổi lên từ sương (`tm-mist-rise`), toast
 * bị gỡ chìm lại (`tm-mist-sink`, `inert`) rồi mới rời DOM, các toast còn lại trượt dồn chỗ. `off` = tạm không hiện ở chỗ này (toast đang hiện
 * chìm đi; hết thì không còn phần tử nào trong DOM): dùng khi cùng danh sách ấy đang hiện ở chỗ khác.
 */
export function TmToasts({ items, onPick, off }: { items: readonly ToastItem[]; onPick: (key: string) => void; off?: boolean }) {
  const live = off ? NONE : items;
  const sig = live.map((t) => t.key).join('\n');
  const [prev, setPrev] = useState({ sig, list: live });
  const [gone, setGone] = useState<ToastGhost[]>([]);
  // tính ngay trong lúc render (như `usePresence`): chờ effect thì toast bị gỡ mất một khung rồi mới hiện lại để chìm
  if (sig !== prev.sig) {
    setPrev({ sig, list: live });
    setGone(toastGone(prev.list, live, gone, inkMotionOff()));
  }
  const box = useRef<HTMLDivElement | null>(null);
  /** Khoảng cách từ đáy khung tới đáy từng toast sống ở lần vẽ trước (khung neo đáy: toast mới chen lên trên không làm các toast cũ "dời"). */
  const seats = useRef(new Map<string, number>());
  const layout = sig + '\n\n' + gone.map((g) => g.key).join('\n');
  useLayoutEffect(() => {
    const el = box.current;
    const now = new Map<string, number>();
    if (el) {
      for (const b of el.querySelectorAll<HTMLElement>('.tm-toast:not(.is-leaving)')) {
        const k = b.dataset.k ?? '';
        // offset* (không dính transform đang chạy); khung có thể là hoặc không là offsetParent của toast
        const seat = (b.offsetParent === el ? el.offsetHeight : el.offsetTop + el.offsetHeight) - (b.offsetTop + b.offsetHeight);
        now.set(k, seat);
        const old = seats.current.get(k);
        // dồn chỗ: bố cục đã đổi NGAY, chỉ phần hình trượt về (FLIP)
        if (old !== undefined && Math.abs(old - seat) >= 1 && !inkMotionOff()) play(b, [{ transform: `translateY(${(seat - old).toFixed(1)}px)` }, { transform: 'translateY(0px)' }], INK_IN_MS, MIST_EASE);
      }
    }
    seats.current = now;
  }, [layout]);
  const rows = toastRows(live, gone.length && inkMotionOff() ? [] : gone);
  if (off && rows.length === 0) return null;
  return (
    <div ref={box} className="tm tm-toasts" role="status" aria-live="polite">
      {rows.map((t, i) =>
        t.leaving ? (
          <button type="button" key={t.key} className="tm-toast tm-mist-sink is-leaving" tabIndex={-1} inert aria-hidden="true" onAnimationEnd={() => setGone((g) => g.filter((x) => x.key !== t.key))}>
            {t.text}
          </button>
        ) : (
          <button type="button" key={t.key} data-k={t.key} className="tm-toast tm-mist-rise" style={{ '--tm-toast-i': i } as CSSProperties} onClick={() => onPick(t.key)}>
            {t.text}
          </button>
        ),
      )}
    </div>
  );
}
