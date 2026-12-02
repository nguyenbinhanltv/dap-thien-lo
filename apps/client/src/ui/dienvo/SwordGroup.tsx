import { useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { LONG_UYEN_STYLE_KEYS, getLongUyenStyle, setLongUyenStyle, type LongUyenStyleKey } from '../../render/weapons/longUyen/sword';

const label = (k: LongUyenStyleKey): string => (k === 'thuymac' ? t('idle.set.sword.thuymac') : k === 'donghua' ? t('idle.set.sword.donghua') : k === 'khackim' ? t('idle.set.sword.khackim') : t('idle.set.sword.uminh'));

/** Phong cách kiếm Long Uyên của Kiếm tu (Đ3): đổi ngay trên sân, không ghi Thiết Lập đã lưu (tải lại trang thì về Cài đặt / `?swordStyle=`). */
export function SwordGroup() {
  const [cur, setCur] = useState<LongUyenStyleKey>(getLongUyenStyle);
  const pick = (k: LongUyenStyleKey): void => {
    setLongUyenStyle(k);
    setCur(k);
  };
  return (
    <section className="dv-group" data-testid="dienvo-sword">
      <h4>{t('dienvo.sword.title')}</h4>
      <div className="dv-row">
        {LONG_UYEN_STYLE_KEYS.map((k) => (
          <BrushButton key={k} size="s" variant="ink" selected={cur === k} onClick={() => pick(k)} data-testid={`dienvo-sword-${k}`}>
            {label(k)}
          </BrushButton>
        ))}
      </div>
    </section>
  );
}
