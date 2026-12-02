import { useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { DEFAULT_SHOT, type DmgShot } from '../../game/dienvo/dmgShot';
import type { DvHud } from '../../game/dienvo/hud';

/** Nhóm HUD/khoảnh khắc: bắn số sát thương (đường ống thật), banner, cut-in, tới hết trận. */
export function HudGroup({ hud }: { hud: DvHud }) {
  const [shot, setShot] = useState<DmgShot>(DEFAULT_SHOT);
  const [err, setErr] = useState('');
  const up = (p: Partial<DmgShot>): void => setShot((s) => ({ ...s, ...p }));
  const fire = (): void => setErr(hud.fire(shot) ? '' : t('dienvo.hud.no_target'));
  const real = (): void => {
    const r = hud.realCutin();
    setErr(r === 'off' ? t('dienvo.hud.cutin_off') : r === 'none' ? t('dienvo.hud.cutin_none') : '');
  };
  return (
    <section className="dv-group" data-testid="dienvo-hud">
      <h4>{t('dienvo.hud.title')}</h4>
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={shot.target === 'foe'} onClick={() => up({ target: 'foe' })} data-testid="dienvo-dmg-foe">
          {t('dienvo.hud.to_foe')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={shot.target === 'me'} onClick={() => up({ target: 'me' })} data-testid="dienvo-dmg-me">
          {t('dienvo.hud.to_me')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={shot.crit} onClick={() => up({ crit: !shot.crit })} data-testid="dienvo-dmg-crit">
          {t('dienvo.hud.crit')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={shot.heal} onClick={() => up({ heal: !shot.heal })} data-testid="dienvo-dmg-heal">
          {t('dienvo.hud.heal')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={shot.ke === 1} onClick={() => up({ ke: shot.ke === 1 ? 0 : 1 })} data-testid="dienvo-dmg-ke">
          {t('dienvo.hud.ke')}
        </BrushButton>
      </div>
      <label className="dv-field">
        <span>{`${t('dienvo.hud.amount')} ${shot.n}`}</span>
        <input type="range" min={1} max={999999} step={1} value={Math.min(shot.n, 999999)} onChange={(e) => up({ n: Number(e.target.value) })} data-testid="dienvo-dmg-n" />
      </label>
      <label className="dv-field">
        <span>{`${t('dienvo.hud.tier')} ${shot.tr}`}</span>
        <input type="range" min={0} max={3} value={shot.tr} onChange={(e) => up({ tr: Number(e.target.value) as DmgShot['tr'] })} data-testid="dienvo-dmg-tr" />
      </label>
      <div className="dv-row">
        <BrushButton size="s" variant="gold" onClick={fire} data-testid="dienvo-dmg-fire">
          {t('dienvo.hud.fire')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => hud.burst(shot)} data-testid="dienvo-dmg-burst">
          {t('dienvo.hud.burst')}
        </BrushButton>
      </div>
      {err && (
        <p className="dv-err" role="alert">
          {err}
        </p>
      )}
      <div className="dv-row">
        <BrushButton size="s" variant="ink" onClick={() => hud.banner('wave')} data-testid="dienvo-banner-wave">
          {t('dienvo.hud.b_wave')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => hud.banner('boss')} data-testid="dienvo-banner-boss">
          {t('dienvo.hud.b_boss')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => hud.banner('win')} data-testid="dienvo-banner-win">
          {t('dienvo.hud.b_win')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => hud.banner('lose')} data-testid="dienvo-banner-lose">
          {t('dienvo.hud.b_lose')}
        </BrushButton>
      </div>
      <div className="dv-row">
        <BrushButton size="s" variant="ink" onClick={() => hud.cutin('full')} data-testid="dienvo-cutin-full">
          {t('dienvo.hud.cutin_full')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => hud.cutin('compact')} data-testid="dienvo-cutin-compact">
          {t('dienvo.hud.cutin_compact')}
        </BrushButton>
        {hud.replay && (
          <>
            <BrushButton size="s" variant="gold" onClick={real} data-testid="dienvo-cutin-real">
              {t('dienvo.hud.cutin_real')}
            </BrushButton>
            <BrushButton size="s" variant="ink" onClick={() => hud.finish()} data-testid="dienvo-finish">
              {t('dienvo.hud.finish')}
            </BrushButton>
          </>
        )}
      </div>
      <p className="dv-hint">{hud.replay ? t('dienvo.hud.hint') : t('dienvo.hud.hint_action')}</p>
    </section>
  );
}
