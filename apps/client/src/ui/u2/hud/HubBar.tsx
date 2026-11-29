import { t } from '@dtl/content';
import { bagLow } from '../../itemInfo';
import { SysIcon, type SysIconName } from '../shell';
import { Tooltip } from '../win';
import { type Panel, togglePanel, useUI } from '../../store';
import { IconFrame } from '../Slot';
import { blurAfterPointer } from './common';

interface HubItem {
  id: string;
  icon: SysIconName;
  /** Khóa i18n tên. */
  name: string;
  key: string;
  panel: Panel;
}

/**
 * Năm mục của Ngọc Đái: Túi B, Nhân vật C, Công pháp K, Tổ đội P, Cài đặt O.
 */
const HUB_ITEMS: readonly HubItem[] = [
  { id: 'bag', icon: 'bag', name: 'ui.bag.short', key: 'B', panel: 'bag' },
  { id: 'char', icon: 'character', name: 'ui.char', key: 'C', panel: 'char' },
  { id: 'method', icon: 'method', name: 'ui.method.key', key: 'K', panel: 'method' },
  { id: 'party', icon: 'party', name: 'ui.party.key', key: 'P', panel: 'party' },
  { id: 'settings', icon: 'settings', name: 'ui.settings', key: 'O', panel: 'settings' },
];

/** Huy hiệu: chấm (túi sắp đầy), hoặc không có. */
function useBadges(): Record<string, string | undefined> {
  const inv = useUI((s) => s.inv);
  return { bag: bagLow(inv) !== null ? '' : undefined };
}

/** Hàng 7 icon góc phải trên: ô bát giác cùng hình với ô vật phẩm, huy hiệu đỏ, tooltip tên + phím. */
export function HubBar() {
  const badges = useBadges();
  const windows = useUI((s) => s.windows);
  return (
    <nav className="u2h-hub" aria-label={t('ui.hub.label')}>
      {HUB_ITEMS.map((it) => (
        <Tooltip key={it.id} content={<span className="u2h-tip">{`${t(it.name)} · ${it.key}`}</span>}>
          <button
            type="button"
            className="u2h-hubbtn"
            aria-pressed={windows.some((w) => w.id === it.panel) || undefined}
            aria-label={`${t(it.name)} (${it.key})`}
            data-testid={'hub-' + it.id}
            onClick={(e) => {
              togglePanel(it.panel);
              blurAfterPointer(e);
            }}
          >
            <IconFrame size="s">
              <SysIcon name={it.icon} size={22} />
            </IconFrame>
            {badges[it.id] !== undefined && (
              <span className="u2h-badge" data-dot={badges[it.id] === '' ? '1' : undefined}>
                {badges[it.id]}
              </span>
            )}
          </button>
        </Tooltip>
      ))}
    </nav>
  );
}
