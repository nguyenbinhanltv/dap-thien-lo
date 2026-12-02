import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { DV_UI_SCREENS, uiScreenHint, uiScreenLabel, uiScreenUrl } from '../../game/dienvo/uiScreens';
import type { Scene } from '../../game/dienvo/scene';

/** Thẻ Màn UI (Đ3): mở các màn UI idle với dữ liệu giả ở tab mới (trang xem `?ui=idle&mute=1`, không đụng nhân vật thật). */
export function UiGroup({ scene }: { scene: Scene }) {
  return (
    <section className="dv-group" data-testid="dienvo-ui">
      <h4>{t('dienvo.ui.title')}</h4>
      <p className="dv-hint">{t('dienvo.ui.hint')}</p>
      <ul className="dv-links">
        {DV_UI_SCREENS.map((k) => (
          <li key={k}>
            <BrushButton size="s" variant="ink" onClick={() => window.open(uiScreenUrl(location.href, k, scene.s.level), '_blank', 'noopener')} data-testid={`dienvo-ui-${k}`}>
              {uiScreenLabel(k)}
            </BrushButton>
            {uiScreenHint(k) && <span className="dv-hint">{uiScreenHint(k)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
