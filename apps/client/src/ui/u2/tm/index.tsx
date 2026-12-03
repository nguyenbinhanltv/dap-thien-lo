import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { TmIcon, type TmIconName } from './icons';
import { installTmKit } from './kit';
import { useCountUp } from './countup';
import './tm.css';
import './tm.img.css';

/**
 * Kit biến thể `tm` ("Thủy Mặc") của UI Kit 2.0 cho game idle (`?game=idle`). Cùng API cấp cao với `u2` (Button/Tabs/Bar/Toasts)
 * nhưng chất liệu vệt cọ/giấy xé/vòng mực; màu chỉ token `--u-tm-*` (Stylelint + `tokens.test.ts`). Không chuỗi cứng: nhãn do màn truyền (i18n).
 * Hình dạng là `clip-path` (không ảnh); Chấm Báo nằm ngoài phần bị cắt để không mất.
 */
export { TmIcon, type TmIconName } from './icons';
export { KIT, installTmKit, kitUrl, kitVars } from './kit';
export { countUpValue, useCountUp } from './countup';
export { MAX_TOASTS, TOAST_TTL_MS, dismissToast, expireToasts, pushToast, type TmToast, type ToastIn } from './toast';
export { INK_IN_MS, INK_OUT_MS, InkSwap, inkMotionOff, usePresence } from './veil';

// Nạp ảnh thật của kit một lần (trình duyệt); thất bại thì kit vẫn chạy bằng CSS thuần.
void installTmKit();

const cx = (...a: (string | false | undefined | null)[]): string => a.filter(Boolean).join(' ');

/** Chấm Báo: chấm chu sa nhỏ (`label` = chữ đọc cho trình đọc màn hình, đã i18n). `n` > 0 thì hiện số. */
export function ChamBao({ n, label }: { n?: number; label?: string }) {
  return (
    <i className={cx('tm-dot', !!n && 'tm-dot-n')} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {n ? (n > 9 ? '9+' : n) : null}
    </i>
  );
}

export interface BrushButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** ink = vệt mực; gold = kim tuyến (nút chính); text = chỉ chữ. */
  variant?: 'ink' | 'gold' | 'text';
  size?: 's' | 'm' | 'l';
  icon?: TmIconName;
  /** Chấm Báo (có quà). */
  dot?: boolean;
  dotLabel?: string;
  /** Khóa tiến trình (🔒, lý do ở `title`): khác `disabled` ở chỗ vẫn nhận hover/title. */
  locked?: boolean;
  selected?: boolean;
  children: ReactNode;
}

/** Nút vệt cọ (hình nút menu thủy mặc): thường · hover · nhấn · khóa · chọn · có quà. */
export function BrushButton({ variant = 'ink', size = 'm', icon, dot, dotLabel, locked, selected, disabled, className, children, onClick, ...rest }: BrushButtonProps) {
  return (
    <span className={cx('tm-bw', `tm-bw-${size}`)}>
      <button
        type="button"
        {...rest}
        className={cx('tm tm-brush', `tm-brush-${variant}`, selected && 'is-sel', locked && 'is-lock', className)}
        aria-disabled={locked || undefined}
        aria-pressed={selected}
        disabled={disabled}
        onClick={locked ? undefined : onClick}
      >
        {icon && <span className="tm-brush-ico"><TmIcon name={locked ? 'lock' : icon} size={size === 'l' ? 20 : 16} /></span>}
        <span className="tm-brush-t">{children}</span>
      </button>
      {dot && !locked && <ChamBao label={dotLabel} />}
    </span>
  );
}

/** Nút icon tròn mực (⚙, ＋, Nhật Khóa, kính lúp). */
export function InkIconButton({ icon, label, dot, dotLabel, size = 40, ...rest }: { icon: TmIconName; label: string; dot?: boolean; dotLabel?: string; size?: number } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'>) {
  return (
    <span className="tm-bw tm-bw-ico">
      <button type="button" {...rest} className={cx('tm tm-inkbtn', rest.className)} style={{ width: size, height: size }} aria-label={label} title={rest.title ?? label}>
        <TmIcon name={icon} size={Math.round(size * 0.5)} />
      </button>
      {dot && <ChamBao label={dotLabel} />}
    </span>
  );
}

/** Thanh nét cọ: một nét cọ lấp dần. `value`/`max` cho trình đọc màn hình. */
export function BrushBar({ value, max, label, tone = 'ink', text }: { value: number; max: number; label: string; tone?: 'ink' | 'gold' | 'jade'; text?: ReactNode }) {
  const f = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className={cx('tm tm-bar', `tm-bar-${tone}`)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
      <i style={{ width: `${f * 100}%` }} />
      {text != null && <span>{text}</span>}
    </div>
  );
}

/** Thanh đợt chia đoạn (Thí Luyện): `filled` / `total` đoạn; đoạn cuối là tinh anh nếu `lastElite`. */
export function WaveBar({ total, filled, label, lastElite }: { total: number; filled: number; label: string; lastElite?: boolean }) {
  return (
    <div className="tm tm-wave" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={filled}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={cx(i < filled && 'f', lastElite && i === total - 1 && 'e')} />
      ))}
    </div>
  );
}

/** Huy hiệu vòng mực (LC, %, `1/4`). */
export function InkRing({ children, size = 56, tone }: { children: ReactNode; size?: number; tone?: 'gold' }) {
  return (
    <span className={cx('tm tm-ring', tone === 'gold' && 'tm-ring-gold')} style={{ width: size, height: size }}>
      <b>{children}</b>
    </span>
  );
}

/** Thẻ giấy xé: thường · chọn (viền kim) · khóa · có dấu (ĐÃ MUA). */
export function PaperCard({ selected, locked, stamp, dot, dotLabel, onClick, children, className, ...rest }: { selected?: boolean; locked?: boolean; stamp?: string; dot?: boolean; dotLabel?: string; onClick?: () => void; children: ReactNode; className?: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'onClick'>) {
  const body = (
    <>
      {children}
      {stamp && <span className="tm-stamp">{stamp}</span>}
    </>
  );
  return (
    <span className={cx('tm-bw tm-bw-card', className)}>
      {onClick ? (
        <button type="button" {...rest} className={cx('tm tm-card', selected && 'is-sel', locked && 'is-lock')} aria-pressed={selected} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className={cx('tm tm-card', selected && 'is-sel', locked && 'is-lock')}>{body}</div>
      )}
      {dot && <ChamBao label={dotLabel} />}
    </span>
  );
}

/** Thanh tiền tệ: vệt cọ + biểu tượng + nhãn + số + nút ＋ ("Cách Lấy"). */
export function CurrencyPill({ icon, label, value, amount, format, onPlus, plusLabel }: { icon: TmIconName; label: string; value: string; amount?: number; format?: (n: number) => string; onPlus?: () => void; plusLabel: string }) {
  return (
    <span className="tm tm-cur">
      <span className="tm-cur-i"><TmIcon name={icon} size={16} /></span>
      <span className="tm-cur-l">{label}</span>
      {amount !== undefined && format ? <CountValue amount={amount} format={format} /> : <b className="tm-cur-v">{value}</b>}
      {onPlus && (
        <button type="button" className="tm-cur-p" onClick={onPlus} aria-label={plusLabel} title={plusLabel}>
          <TmIcon name="plus" size={14} />
        </button>
      )}
    </span>
  );
}

/** Thanh Khoáng luôn hiện trên thanh dưới ở mọi trang; bấm → Luyện Bảo. Chấm Báo khi đủ Khoáng để luyện. */
export function ThanhKhoang({ name, have, need, ready, readyLabel, onClick }: { name: string; have: number; need: number; ready?: boolean; readyLabel?: string; onClick?: () => void }) {
  const text = `${name} ${have}/${need}`;
  const inner = (
    <>
      <span className="tm-ore-i"><TmIcon name="ore" size={16} /></span>
      <span className="tm-ore-n">{name}</span>
      <BrushBar value={have} max={Math.max(1, need)} label={text} tone="gold" />
      <b className="tm-ore-v">{have}/{need}</b>
    </>
  );
  return (
    <span className="tm-bw tm-bw-ore">
      {onClick ? (
        <button type="button" className="tm tm-ore" onClick={onClick} title={text}>{inner}</button>
      ) : (
        <div className="tm tm-ore">{inner}</div>
      )}
      {ready && <ChamBao label={readyLabel} />}
    </span>
  );
}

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

/** Thanh tab dải cọ: tab chọn phóng to trên mảng ngà xiên; tab khóa có ổ khóa; chấm báo. */
export function BrushTabBar({ tabs, value, onChange, label }: { tabs: BrushTab[]; value: string; onChange: (id: string) => void; label: string }) {
  return (
    <nav className="tm tm-tabbar" aria-label={label}>
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <span key={t.id} className={cx('tm-bw tm-bw-tab', on && 'is-on')}>
            <button type="button" className={cx('tm-tab', on && 'is-sel', t.locked && 'is-lock')} aria-current={on ? 'page' : undefined} aria-disabled={t.locked || undefined} title={t.locked ? t.lockReason : undefined} onClick={() => !t.locked && onChange(t.id)}>
              <span className="tm-tab-i"><TmIcon name={t.locked ? 'lock' : t.icon} size={on ? 24 : 20} /></span>
              <span className="tm-tab-t">{t.label}</span>
              {t.sub && <small className="tm-tab-s">{t.sub}</small>}
            </button>
            {t.dot && !t.locked && !on && <ChamBao label={t.dotLabel} />}
          </span>
        );
      })}
    </nav>
  );
}

/** Danh sách toast (mép dưới): `onPick` khi bấm. Vùng `aria-live` lịch sự, không chặn thao tác. */
export function TmToasts({ items, onPick }: { items: { key: string; text: string }[]; onPick: (key: string) => void }) {
  return (
    <div className="tm tm-toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <button type="button" key={t.key} className="tm-toast" onClick={() => onPick(t.key)}>
          {t.text}
        </button>
      ))}
    </div>
  );
}

/** Số tiền đếm lên/xuống khi đổi (hiệu ứng nhận/tiêu); trình đọc màn hình luôn nghe số đích, không nghe số đang nhảy. */
function CountValue({ amount, format }: { amount: number; format: (n: number) => string }) {
  const shown = useCountUp(amount);
  return (
    <b className="tm-cur-v" aria-label={format(amount)}>
      <span aria-hidden="true">{format(shown)}</span>
    </b>
  );
}

/** Thanh trượt nét mực, núm là hạt ngọc (concept ns07). Bọc `<input type="range">`; phần đã kéo tô mực theo biến `--tm-v`. */
export function InkRange({ value, min = 0, max = 100, className, style, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'min' | 'max'> & { value: number; min?: number; max?: number }) {
  const f = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  return <input type="range" min={min} max={max} value={value} {...rest} className={cx('tm-range', className)} style={{ ...style, ['--tm-v' as string]: `${(f * 100).toFixed(1)}%` }} />;
}

/** Công tắc hạt ngọc trên vệt mực (concept ns07): `<input type="checkbox" role="switch">`, bật thì hạt ngọc trượt sang phải trên nét mực đậm. */
export function JadeSwitch({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input type="checkbox" role="switch" {...rest} className={cx('tm-switch', className)} />;
}
