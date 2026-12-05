import { useState } from 'react';
import { t } from '@dtl/content';
import { moduleLabel, type DvModule } from '../../../game/dienvo/modules';

/**
 * Cột trái Thư viện (DV2-0a: khung rỗng). Ô tìm đã có (gõ ở đây không kích phím tắt của vỏ/thời gian); cây đối tượng,
 * tìm không dấu, ★ và gần đây là PR DV2-0b.
 */
export function Library({ mod }: { mod: DvModule }) {
  const [q, setQ] = useState('');
  return (
    <aside className="dv-lib dv-col" aria-label={t('dienvo.lib.title')} data-testid="dienvo-lib">
      <h3 className="dv-col-h">{t('dienvo.lib.title')}</h3>
      <input className="dv-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('dienvo.lib.search')} aria-label={t('dienvo.lib.search')} data-testid="dienvo-lib-search" />
      <div className="dv-col-body">
        <p className="dv-soon" data-testid="dienvo-lib-soon">
          {t('dienvo.lib.soon', { name: moduleLabel(mod) })}
        </p>
      </div>
    </aside>
  );
}
