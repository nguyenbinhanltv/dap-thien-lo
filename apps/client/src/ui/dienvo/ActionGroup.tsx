import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { DV_DENSITY, DV_HORDE_PRESETS, type DvAction } from '../../game/dienvo/action';
import type { Scene } from '../../game/dienvo/scene';

/**
 * Thẻ Chơi tay (Đ3). Ở sân khấu phát lại: nút vào đấu trường Chơi tay (tải lại trang với `?play=action`).
 * Ở đấu trường Chơi tay: núm dev chỉ ở client (bất tử, hồi chiêu, hạ hết quái/qua đợt, mật độ, từ đợt, Tự động, Tự lái).
 */
export function ActionGroup({ act, scene }: { act: DvAction | null; scene: Scene }) {
  if (!act) {
    return (
      <section className="dv-group" data-testid="dienvo-act">
        <h4>{t('dienvo.act.title')}</h4>
        <p className="dv-hint">{t('dienvo.act.enter_hint')}</p>
        <BrushButton size="s" variant="gold" onClick={() => void scene.set({ arena: 'action' })} data-testid="dienvo-act-enter">
          {t('dienvo.act.enter')}
        </BrushButton>
      </section>
    );
  }
  return <ActionKnobs act={act} scene={scene} />;
}

function ActionKnobs({ act, scene }: { act: DvAction; scene: Scene }) {
  const [, bump] = useState(0);
  useEffect(() => act.onChange(() => bump((n) => n + 1)), [act]);
  // dòng đợt/quái/giết đổi liên tục
  const [info, setInfo] = useState(() => act.info());
  const [sea, setSea] = useState(() => act.hordeInfo());
  useEffect(() => {
    const id = window.setInterval(() => {
      setInfo(act.info());
      setSea(act.hordeInfo());
    }, 300);
    return () => window.clearInterval(id);
  }, [act]);
  const cur = scene.s;
  const k = act.knobs;
  return (
    <section className="dv-group" data-testid="dienvo-act">
      <h4>{t('dienvo.act.title')}</h4>
      <p className="dv-run" data-testid="dienvo-act-info">
        {t('dienvo.act.info', { wave: info.wave, waves: info.waves, alive: info.alive, kills: info.kills, total: info.total })}
      </p>
      {sea && (
        <p className="dv-run" data-testid="dienvo-act-horde-info">
          {t('dienvo.act.horde_info', { sec: sea.sec, minions: sea.minions, peak: sea.peak, hp: sea.hp })}
        </p>
      )}
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={k.immortal} onClick={() => act.set({ immortal: !k.immortal })} data-testid="dienvo-act-immortal">
          {t('dienvo.act.immortal')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={k.instantCd} onClick={() => act.set({ instantCd: !k.instantCd })} data-testid="dienvo-act-instantcd">
          {t('dienvo.act.instant_cd')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => act.resetCd()} data-testid="dienvo-act-resetcd">
          {t('dienvo.act.reset_cd')}
        </BrushButton>
      </div>
      <div className="dv-row">
        <BrushButton size="s" variant="gold" onClick={() => act.killAll()} data-testid="dienvo-act-killall">
          {t('dienvo.act.kill_all')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => act.skipWave()} data-testid="dienvo-act-skipwave">
          {t('dienvo.act.skip_wave')}
        </BrushButton>
      </div>
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={act.auto} onClick={() => act.setAuto(!act.auto)} data-testid="dienvo-act-auto">
          {t('dienvo.act.auto')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={k.autopilot} onClick={() => act.set({ autopilot: !k.autopilot })} data-testid="dienvo-act-autopilot">
          {t('dienvo.act.autopilot')}
        </BrushButton>
      </div>
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={k.horde} onClick={() => act.set({ horde: !k.horde })} data-testid="dienvo-act-horde">
          {t('dienvo.act.horde')}
        </BrushButton>
      </div>
      {k.horde && (
        <label className="dv-field">
          <span>{t('dienvo.act.horde_preset')}</span>
          <span className="dv-row">
            {DV_HORDE_PRESETS.map((p) => (
              <BrushButton
                key={p.id}
                size="s"
                variant="ink"
                selected={cur.stage === p.stage && cur.tier === p.tier && cur.level === p.level}
                onClick={() => void scene.set({ stage: p.stage, tier: p.tier, level: p.level, actBoss: false })}
                data-testid={`dienvo-act-horde-${p.id}`}
              >
                {t(`dienvo.act.horde_preset.${p.id}`)}
              </BrushButton>
            ))}
          </span>
        </label>
      )}
      <label className="dv-field">
        <span>{t('dienvo.act.density')}</span>
        <span className="dv-row">
          {DV_DENSITY.map((d) => (
            <BrushButton key={d} size="s" variant="ink" selected={k.density === d} onClick={() => act.set({ density: d })} data-testid={`dienvo-act-density-${d}`}>
              {`×${d}`}
            </BrushButton>
          ))}
        </span>
      </label>
      <label className="dv-field">
        <span>{t('dienvo.act.from_wave')}</span>
        <input type="number" min={1} max={Math.max(1, info.waves + k.fromWave - 1)} value={k.fromWave} onChange={(e) => act.set({ fromWave: Math.max(1, Number(e.target.value) || 1) })} data-testid="dienvo-act-fromwave" />
      </label>
      <p className="dv-hint">{t('dienvo.act.keys')}</p>
    </section>
  );
}
