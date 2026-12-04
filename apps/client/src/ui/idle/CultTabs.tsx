import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { ChamBao } from '../u2/tm';
import { seekChoice } from './SettingsScreen';

export interface CultTabItem<T extends string> {
  id: T;
  label: string;
  /** Chấm Báo (vd. Linh Bạn có việc). */
  dot?: boolean;
}

/** id phần tử của tab / vùng ruột (để `aria-controls` / `aria-labelledby` khớp nhau). */
export const cultTabId = (id: string): string => 'cu-tab-' + id;
export const CULT_PANEL_ID = 'cu-panel';

/**
 * Dải "gáy sách" tab con của Tu Luyện (vòng #C24): chữ mực trên một nét mực khô chạy ngang; tab đang mở = nét cọ mực đậm có chỉ kim
 * vẽ ra dưới chữ (tab cũ nét rút về, khô đi), rê/tiêu điểm = mực loang nhạt quanh chữ + quầng kim, nhấn = lún. Thay hàng `BrushButton`
 * chữ: kit tô vệt mực đậm lúc rê lên nút chữ nên chữ mực chìm mất (nhất là màn chạm, rê "dính" sau khi chạm).
 * `role="tablist"` / `tab` + `aria-selected`, Tab dừng ở tab đang mở, ←→↑↓/Home/End mở luôn tab kế (`seekChoice`).
 */
export function CultTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  dotLabel,
}: {
  tabs: CultTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  dotLabel?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = seekChoice(e.key, i, tabs.length);
    if (n < 0) return;
    e.preventDefault();
    onChange(tabs[n]!.id);
    refs.current[n]?.focus();
  };
  return (
    <div className="cu-tabs" role="tablist" aria-label={label} style={{ '--cu-n': tabs.length } as CSSProperties}>
      {tabs.map((t, i) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={cultTabId(t.id)}
            className="cu-tab"
            aria-selected={on}
            aria-controls={on ? CULT_PANEL_ID : undefined}
            tabIndex={on ? 0 : -1}
            data-state={on ? 'on' : 'off'}
            data-testid={'idle-cult-' + t.id}
            style={{ '--cu-i': i } as CSSProperties}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className="cu-tab-t">{t.label}</span>
            {t.dot && <ChamBao label={dotLabel} />}
          </button>
        );
      })}
    </div>
  );
}
