import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import type { DvCamMode } from '../../game/dienvo/camera';
import { DV_RATES, type Transport } from '../../game/dienvo/transport';
import type { DienVoCtx } from '../../game/dienvo/mount';

/** Nhóm Thời gian: tốc độ hình, dừng (Space), bước 1/5 khung (. và ,), lặp, phát lại. */
export function TimeGroup({ tr }: { tr: Transport }) {
  const [, bump] = useState(0);
  useEffect(() => tr.onChange(() => bump((n) => n + 1)), [tr]);
  return (
    <section className="dv-group" data-testid="dienvo-time">
      <h4>{t('dienvo.time.title')}</h4>
      <div className="dv-row">
        {DV_RATES.map((r) => (
          <BrushButton key={r} size="s" variant="ink" selected={tr.rate === r} onClick={() => tr.setRate(r)} data-testid={`dienvo-rate-${Math.round(r * 100)}`}>
            {`${Math.round(r * 100)}%`}
          </BrushButton>
        ))}
      </div>
      <div className="dv-row">
        <BrushButton size="s" variant="gold" selected={tr.paused} onClick={() => tr.toggle()} data-testid="dienvo-pause">
          {tr.paused ? t('dienvo.time.play') : t('dienvo.time.pause')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => tr.step(1)} data-testid="dienvo-step1">
          {t('dienvo.time.step1')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => tr.step(5)} data-testid="dienvo-step5">
          {t('dienvo.time.step5')}
        </BrushButton>
        {tr.hasLoop && (
          <BrushButton size="s" variant="ink" selected={tr.loop} onClick={() => tr.setLoop(!tr.loop)} data-testid="dienvo-loop">
            {t('dienvo.time.loop')}
          </BrushButton>
        )}
        {tr.restartable && (
          <BrushButton size="s" variant="text" onClick={() => void tr.restart()} data-testid="dienvo-restart">
            {t('dienvo.time.restart')}
          </BrushButton>
        )}
      </div>
      <p className="dv-hint">{t('dienvo.time.keys')}</p>
    </section>
  );
}

/** Nhóm Camera: Toàn cảnh / Đạo diễn (Director của game) / Tự do (chuột: kéo trái xoay, kéo phải dịch, lăn zoom). */
export function CameraGroup({ ctx }: { ctx: DienVoCtx }) {
  const [mode, setMode] = useState<DvCamMode | null>(ctx.cam.mode);
  useEffect(() => {
    const id = window.setInterval(() => setMode(ctx.cam.mode), 300);
    return () => window.clearInterval(id);
  }, [ctx]);
  const pick = (m: DvCamMode): void => {
    ctx.cam.set(m);
    setMode(m);
  };
  return (
    <section className="dv-group" data-testid="dienvo-cam">
      <h4>{t('dienvo.cam.title')}</h4>
      <div className="dv-row">
        {ctx.cam.modes.map((m) => (
          <BrushButton key={m} size="s" variant="ink" selected={mode === m} onClick={() => pick(m)} data-testid={`dienvo-cam-${m}`}>
            {t(`dienvo.cam.${m}`)}
          </BrushButton>
        ))}
        <BrushButton size="s" variant="text" onClick={() => { ctx.cam.reset(); setMode(ctx.cam.mode); }} data-testid="dienvo-cam-reset">
          {t('dienvo.cam.reset')}
        </BrushButton>
      </div>
      {mode === 'free' && <p className="dv-hint">{t('dienvo.cam.free_hint')}</p>}
    </section>
  );
}
