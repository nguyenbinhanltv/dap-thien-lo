import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { DV_CROWD_SIZES, type DvCrowd } from '../../game/dienvo/crowd';

/** Spike Biển Quái H0: núm cỡ bầy quái giả (vẽ bằng VAT, một draw call) + camera xa; dòng số đo của bầy. Chỉ ở client, chỉ bản dev. */
export function CrowdGroup({ crowd }: { crowd: DvCrowd }) {
  const [, bump] = useState(0);
  useEffect(() => crowd.onChange(() => bump((n) => n + 1)), [crowd]);
  const [st, setSt] = useState(() => crowd.stats());
  useEffect(() => {
    const id = window.setInterval(() => setSt(crowd.stats()), 500);
    return () => window.clearInterval(id);
  }, [crowd]);
  return (
    <section className="dv-group" data-testid="dienvo-crowd">
      <h4>{t('dienvo.crowd.title')}</h4>
      <label className="dv-field">
        <span>{t('dienvo.crowd.size')}</span>
        <span className="dv-row">
          {DV_CROWD_SIZES.map((n) => (
            <BrushButton key={n} size="s" variant="ink" selected={crowd.n === n} onClick={() => void crowd.set(n)} data-testid={`dienvo-crowd-${n}`}>
              {String(n)}
            </BrushButton>
          ))}
        </span>
      </label>
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={crowd.far} onClick={() => crowd.setFar(!crowd.far)} data-testid="dienvo-crowd-far">
          {t('dienvo.crowd.far')}
        </BrushButton>
      </div>
      {crowd.loading && <p className="dv-hint">{t('dienvo.crowd.loading')}</p>}
      {crowd.error && (
        <p className="dv-hint" data-testid="dienvo-crowd-error">
          {crowd.error}
        </p>
      )}
      {st && crowd.n > 0 && (
        <p className="dv-run" data-testid="dienvo-crowd-info">
          {t('dienvo.crowd.info', {
            n: st.n,
            lod: st.lod,
            tris: Math.round(st.triangles),
            w: st.vat.width,
            h: st.vat.height,
            mb: (st.vat.bytes / 1048576).toFixed(1),
            bake: Math.round(st.bakeMs),
            tick: st.tickMs.toFixed(2),
          })}
        </p>
      )}
      <p className="dv-hint">{t('dienvo.crowd.hint')}</p>
    </section>
  );
}
