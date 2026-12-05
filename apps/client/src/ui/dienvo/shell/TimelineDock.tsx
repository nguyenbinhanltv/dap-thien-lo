import { t } from '@dtl/content';

/** Dải Thanh thời gian dưới sân (DV2-0a: khung rỗng). PR DV2-0c nối Transport (playhead, tốc độ, Dừng, Bước, Lặp); track là các PR sau. */
export function TimelineDock() {
  return (
    <section className="dv-dock dv-col" aria-label={t('dienvo.dock.title')} data-testid="dienvo-dock">
      <h3 className="dv-col-h">{t('dienvo.dock.title')}</h3>
      <div className="dv-col-body">
        <p className="dv-soon">{t('dienvo.dock.soon')}</p>
      </div>
    </section>
  );
}
